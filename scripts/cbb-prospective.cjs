"use strict";
// Derived prospective research only. No market lines, raw box scores or wagers.
const VERSION=1, LEAD=30*60000, HORIZON=36*3600000, TIP_TOLERANCE=90*60000, LIMIT=10000;
const finite=v=>typeof v==="number"&&Number.isFinite(v), stamp=v=>typeof v==="string"&&Number.isFinite(Date.parse(v)), round=n=>Math.round(n*10)/10;
const idOf=v=>typeof v==="string"&&/^\d+$/.test(v)?v:null;
const sameName=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.trim().toLowerCase()===b.trim().toLowerCase();
function validGrade(g){return g&&finite(g.marginError)&&g.marginError>=0&&finite(g.totalError)&&g.totalError>=0&&["correct","incorrect","tie"].includes(g.winner)&&stamp(g.checkedAt);}
function validate(a,season){
 if(!a||a.version!==VERSION||a.season!==season||!stamp(a.startedAt)||!stamp(a.updatedAt)||!Array.isArray(a.receipts)||a.receipts.length>LIMIT)throw Error("Invalid research archive; refusing to reset it.");
 const seen=new Set();
 for(const r of a.receipts){
  if(!r||!idOf(r.id)||seen.has(r.id)||r.season!==season||!stamp(r.tip)||!stamp(r.capturedAt)||!stamp(r.generatedAt)||Date.parse(r.generatedAt)>Date.parse(r.capturedAt)||Date.parse(r.tip)-Date.parse(r.capturedAt)<LEAD||Date.parse(r.tip)-Date.parse(r.capturedAt)>HORIZON||typeof r.awayName!=="string"||!r.awayName||typeof r.homeName!=="string"||!r.homeName||typeof r.modelVersion!=="string"||typeof r.neutral!=="boolean"||!["poss","score"].includes(r.mode)||![r.away,r.home,r.margin,r.total].every(finite)||!["pending","graded","review"].includes(r.status)||!Array.isArray(r.gradeHistory)||r.gradeHistory.some(g=>!validGrade(g))||(r.grade!==null&&!validGrade(r.grade))||(r.status==="graded"&&!r.grade))throw Error("Invalid research receipt; refusing to overwrite archive.");
  seen.add(r.id);
 }
 return a;
}
function advance(previous,snapshot,rawRows,now){
 const ts=now.toISOString(),season=snapshot.season;
 if(!Number.isInteger(season)||typeof snapshot.version!=="string"||!stamp(snapshot.generatedAt)||Date.parse(snapshot.generatedAt)>+now||+now-Date.parse(snapshot.generatedAt)>15*60000||!Array.isArray(snapshot.forecasts)||!Array.isArray(rawRows))throw Error("Invalid or stale snapshot for recording.");
 const archive=previous?structuredClone(validate(previous,season)):{version:VERSION,season,startedAt:ts,updatedAt:ts,receipts:[]};
 if(Date.parse(archive.updatedAt)>+now)throw Error("Archive is newer than this run.");
 const source=new Map();
 for(const g of rawRows){
  const id=idOf(String(g?.id));if(!id||Number(g.season)!==season)continue;
  if(!source.has(id))source.set(id,[]);source.get(id).push(g);
 }
 const byId=new Map(archive.receipts.map(r=>[r.id,r]));
 // Grade only first-frozen receipts by unique provider ID, matching teams and tip.
 for(const r of archive.receipts){
  const hits=source.get(r.id)||[];
  if(!hits.length)continue; // Missing data is not a result or a loss.
  if(hits.length!==1){r.status="review";r.reviewReason="Duplicate provider game ID";continue;}
  const g=hits[0];
  if(!sameName(g.awayTeam,r.awayName)||!sameName(g.homeTeam,r.homeName)||!stamp(g.startDate)||g.startTimeTbd===true||Math.abs(Date.parse(g.startDate)-Date.parse(r.tip))>TIP_TOLERANCE||typeof g.neutralSite!=="boolean"||g.neutralSite!==r.neutral){
   r.status="review";r.reviewReason="Team, venue or scheduled tip changed; excluded from accuracy";continue;
  }
  if(g.status!=="final"){
   if(r.grade||!["scheduled","in_progress"].includes(g.status)){r.status="review";r.reviewReason="Provider game status is not a verified final";}
   else {r.status="pending";delete r.reviewReason;}
   continue;
  }
  if(Date.parse(g.startDate)>=+now||Date.parse(r.tip)>=+now||Date.parse(g.startDate)-Date.parse(r.capturedAt)<LEAD||!Number.isInteger(g.awayPoints)||!Number.isInteger(g.homePoints)||g.awayPoints<0||g.homePoints<0||g.awayPoints>250||g.homePoints>250||g.awayPoints===g.homePoints){
   r.status="review";r.reviewReason="Final result is incomplete or inconsistent";continue;
  }
  const margin=g.homePoints-g.awayPoints,total=g.homePoints+g.awayPoints,grade={marginError:round(Math.abs(r.margin-margin)),totalError:round(Math.abs(r.total-total)),winner:r.margin===0?"tie":Math.sign(r.margin)===Math.sign(margin)?"correct":"incorrect",checkedAt:ts};
  // Only store derived evaluation. Do not publish the provider's actual score pairs.
  if(!r.grade||["marginError","totalError","winner"].some(k=>r.grade[k]!==grade[k])){if(r.grade)r.gradeHistory.push(r.grade);r.grade=grade;}
  r.status="graded";delete r.reviewReason;
 }
 // Count duplicate snapshot forecasts as unsafe. Never backfill from past ratings.
 const counts=new Map();for(const f of snapshot.forecasts)counts.set(f.id,(counts.get(f.id)||0)+1);
 let added=0;
 for(const f of snapshot.forecasts){
  const id=idOf(f?.id),p=f?.projection,lead=Date.parse(f?.tip)-+now,hits=source.get(id)||[];
  if(!id||byId.has(id)||counts.get(id)!==1||!p||!["poss","score"].includes(p.mode)||![p.away,p.home,p.margin,p.total].every(finite)||!stamp(f.tip)||lead<LEAD||lead>HORIZON||typeof f.neutral!=="boolean"||hits.length!==1)continue;
  const g=hits[0];
  if(g.status!=="scheduled"||g.startTimeTbd===true||g.startDate!==f.tip||!sameName(g.awayTeam,f.awayName)||!sameName(g.homeTeam,f.homeName)||g.neutralSite!==f.neutral)continue;
  const r={id,season,modelVersion:snapshot.version,capturedAt:ts,generatedAt:snapshot.generatedAt,tip:f.tip,awayName:f.awayName,homeName:f.homeName,neutral:f.neutral,mode:p.mode,away:p.away,home:p.home,margin:p.margin,total:p.total,status:"pending",grade:null,gradeHistory:[]};
  archive.receipts.push(r);byId.set(id,r);added++;
 }
 archive.updatedAt=ts;
 validate(archive,season);
 return {archive,summary:summarize(archive,added)};
}
function metrics(rows){
 const scored=rows.filter(r=>r.status==="graded"),w=scored.filter(r=>r.grade.winner!=="tie"),n=scored.length;
 return {graded:n,winnerN:w.length,winnerCorrect:w.filter(r=>r.grade.winner==="correct").length,winnerAccuracy:w.length?round(100*w.filter(r=>r.grade.winner==="correct").length/w.length):null,marginMAE:n?round(scored.reduce((s,r)=>s+r.grade.marginError,0)/n):null,totalMAE:n?round(scored.reduce((s,r)=>s+r.grade.totalError,0)/n):null};
}
function summarize(a,added){
 const all=a.receipts,latest=[...all].sort((x,y)=>Date.parse(y.tip)-Date.parse(x.tip));
 const brief=r=>({id:r.id,tip:r.tip,capturedAt:r.capturedAt,awayName:r.awayName,homeName:r.homeName,away:r.away,home:r.home,margin:r.margin,total:r.total,mode:r.mode,status:r.status,grade:r.status==="graded"?r.grade:null,reviewReason:r.reviewReason,corrections:r.gradeHistory.length});
 return {version:VERSION,season:a.season,startedAt:a.startedAt,updatedAt:a.updatedAt,recorded:all.length,added,pending:all.filter(r=>r.status==="pending").length,review:all.filter(r=>r.status==="review").length,...metrics(all),byMode:{poss:metrics(all.filter(r=>r.mode==="poss")),score:metrics(all.filter(r=>r.mode==="score"))},recentGraded:latest.filter(r=>r.status==="graded").slice(0,20).map(brief),upcoming:latest.filter(r=>r.status==="pending").sort((x,y)=>Date.parse(x.tip)-Date.parse(y.tip)).slice(0,20).map(brief),recentReview:latest.filter(r=>r.status==="review").slice(0,10).map(brief)};
}
module.exports={advance,validate,summarize,LEAD,HORIZON};
