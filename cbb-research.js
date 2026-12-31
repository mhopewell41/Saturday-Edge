/* Independent model board, automated public research and private manual receipts. */
(function(root){
"use strict";
const M=root.EdgeCbb,KEY="edgehope-cbb-research-v1",URL_DATA="https://raw.githubusercontent.com/mhopewell41/Saturday-Edge/edgehope-cbb-data/ratings.json";
let snapshot=null,loading=null,lastAttempt=0,origin="",error="";
const $=id=>document.getElementById(id), txt=(id,v)=>{const e=$(id);if(e)e.textContent=v}, esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),fmt=v=>v===null||v===undefined?"—":Number(v).toFixed(1),line=v=>v===null||v===undefined?"—":(v>0?"+":"")+fmt(v);
function get(){try{const x=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(x)?x:[]}catch{return[]}}
function save(x){localStorage.setItem(KEY,JSON.stringify(x))}
function valid(x){const numeric=v=>typeof v==="number"&&Number.isFinite(v),rating=r=>r&&["games","off","def","sos"].every(k=>numeric(r[k]));
 return x&&x.version===M.VERSION&&Array.isArray(x.forecasts)&&Number.isFinite(Date.parse(x.generatedAt))&&x.forecasts.length<=1000&&numeric(x.trainingGames)&&numeric(x.possGames)&&x.forecasts.every(f=>f&&typeof f.id==="string"&&typeof f.awayName==="string"&&typeof f.homeName==="string"&&Number.isFinite(Date.parse(f.tip))&&(f.projection===null||(["poss","score"].includes(f.projection?.mode)&&["away","home","margin","total","homeAdv","leagueMean"].every(k=>numeric(f.projection[k]))&&rating(f.projection.awayRating)&&rating(f.projection.homeRating))));}
function setSnapshot(x,src){if(!valid(x))throw Error("This file is not an EdgeHope CBB v1.0 ratings snapshot.");snapshot=x;origin=src;error="";renderSummary();}
async function load(force=false){
 if(loading)return loading;if(!force&&Date.now()-lastAttempt<5*60000)return;lastAttempt=Date.now();
 loading=(async()=>{try{const r=await fetch(URL_DATA,{cache:"no-store"});if(!r.ok)throw Error("Daily ratings have not been activated (HTTP "+r.status+").");setSnapshot(await r.json(),"Daily feed");}catch(e){error=String(e.message||e);renderSummary();}finally{loading=null}})();return loading;
}
function result(g){
 if(g.modelLinkAmbiguous)return {state:"AMBIGUOUS"};
 if(g.modelId){
  const now=Date.now();if(!snapshot||now-Date.parse(snapshot.generatedAt)>M.MAX_AGE||Date.parse(snapshot.generatedAt)>now+60000||Date.parse(g.kickoff)<=now+5*60000)return {state:"UNAVAILABLE"};
  const hits=snapshot.forecasts.filter(f=>f.id===g.modelId&&Date.parse(f.tip)>now+5*60000&&Math.abs(Date.parse(f.tip)-Date.parse(g.kickoff))<=90*60000&&M.compatible(f.awayName,g.away)&&M.compatible(f.homeName,g.home));
  if(hits.length!==1)return {state:hits.length?"AMBIGUOUS":"UNMATCHED"};
  return hits[0].projection?{state:"RESEARCH",forecast:hits[0]}:{state:"INSUFFICIENT"};
 }
 if(g.coverageType)return {state:!snapshot||Date.now()-Date.parse(snapshot.generatedAt)>M.MAX_AGE||Date.parse(snapshot.generatedAt)>Date.now()+60000||Date.parse(g.kickoff)<=Date.now()+5*60000?"UNAVAILABLE":"UNMATCHED"};
 return M.match(snapshot,g);
}
function coverage(market,limited){return root.EdgeCbbCoverage.build(market,limited,snapshot);}
function renderAutomatic(){
 const r=origin==="Daily feed"?snapshot?.research:null;
 const count=v=>Number.isInteger(v)&&v>=0;
 const valid=r&&r.version===1&&Number.isInteger(r.season)&&r.season>=2000&&r.season<2200&&r.season===snapshot.season&&Number.isFinite(Date.parse(r.updatedAt))&&Number.isFinite(Date.parse(r.startedAt))&&[r.recorded,r.added,r.pending,r.review,r.graded,r.winnerN,r.winnerCorrect].every(count)&&r.recorded===r.pending+r.review+r.graded&&r.winnerCorrect<=r.winnerN&&r.winnerN<=r.graded&&[r.upcoming,r.recentGraded,r.recentReview].every(x=>Array.isArray(x)&&x.length<=20);
 if(!valid){
  txt("cbbAutoStatus","Automatic research awaits a successful Beta 3 daily ratings run.");
  for(const id of ["cbbAutoStats","cbbAutoAccuracy","cbbAutoUpcoming","cbbAutoGraded","cbbAutoReview","cbbAutoArchive"])txt(id,"");return;
 }
 const date=v=>new Date(v).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short"});
 const stat=(label,val)=>'<article class="cbb-summary-card"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong></article>';
 txt("cbbAutoStatus","Active since "+date(r.startedAt)+" • last evaluated "+date(r.updatedAt)+" • "+r.added+" newly frozen this run"+(error?" • refresh unavailable; showing last published research":""));
 const stats=$("cbbAutoStats");if(stats)stats.innerHTML=stat("Frozen forecasts",r.recorded)+stat("Graded",r.graded)+stat("Pending",r.pending)+stat("Review / excluded",r.review);
 txt("cbbAutoAccuracy",r.graded?"Prospective margin MAE "+fmt(r.marginMAE)+" pts • total MAE "+fmt(r.totalMAE)+" pts • straight-up winner accuracy "+(r.winnerN?fmt(r.winnerAccuracy)+"% ("+r.winnerCorrect+"/"+r.winnerN+")":"not yet available")+" • not ATS or profit.":"No graded forecasts yet. The next successful run after games finish will evaluate them.");
 const rows=(id,records)=>{const e=$(id);if(e)e.innerHTML=records.length?records.map(f=>'<div class="cbb-rule"><strong>'+esc(f.awayName)+' @ '+esc(f.homeName)+'</strong> • '+esc(date(f.tip))+'<br>Frozen '+fmt(f.away)+'–'+fmt(f.home)+' • total '+fmt(f.total)+' • recorded '+esc(date(f.capturedAt))+(f.grade?' • margin error '+fmt(f.grade.marginError)+' • total error '+fmt(f.grade.totalError)+' • winner '+esc(f.grade.winner)+(f.corrections?' • '+esc(f.corrections)+' corrections':''):f.reviewReason?' • '+esc(f.reviewReason):' • pending')+'</div>').join(""):"None yet.";};
 rows("cbbAutoUpcoming",r.upcoming);rows("cbbAutoGraded",r.recentGraded);rows("cbbAutoReview",r.recentReview);
 const archive=$("cbbAutoArchive");if(archive)archive.innerHTML='<a href="https://raw.githubusercontent.com/mhopewell41/Saturday-Edge/edgehope-cbb-data/research-'+r.season+'.json" target="_blank" rel="noopener noreferrer">Open full season research archive (JSON)</a>';
}
function renderSummary(){
 const e=$("cbbModelStatus");if(!e)return;renderAutomatic();const stale=!snapshot||Date.now()-Date.parse(snapshot.generatedAt)>M.MAX_AGE||Date.parse(snapshot.generatedAt)>Date.now()+60000;
 txt("cbbModelStatus",snapshot?origin+" • "+snapshot.asOf+" ET • "+snapshot.trainingGames+" score-model training games (no OT) • "+snapshot.possGames+" possession-model training games"+(stale?" • STALE — forecasts blocked":"")+(error?" • refresh unavailable":""):(error||"Waiting for the daily ratings snapshot. The existing Market Lab remains available."));
 const b=snapshot?.backtest;txt("cbbModelHistory",b&&b.n?"Historical replay — "+b.n+"/"+b.eligible+" games • margin MAE "+fmt(b.marginMAE)+" • total MAE "+fmt(b.totalMAE)+" • winner accuracy "+fmt(b.winnerAccuracy)+"% ("+b.winnerN+" non-ties). Not ATS or a prospective record.":"Historical replay unavailable until real results are imported.");
 const slate=$("cbbModelSlate");if(slate){const validRows=stale?[]:(snapshot?.forecasts||[]).filter(f=>f.projection&&Date.parse(f.tip)>Date.now()+5*60000);slate.innerHTML=validRows.length?validRows.map(f=>'<div class="cbb-rule"><strong>'+esc(f.awayName)+' @ '+esc(f.homeName)+'</strong> • '+esc(new Date(f.tip).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short"}))+'<br>Projected '+fmt(f.projection.away)+' – '+fmt(f.projection.home)+' • Home spread '+line(-f.projection.margin)+' • Total '+fmt(f.projection.total)+' • '+esc(f.projection.mode==="poss"?"efficiency model":"score-only fallback")+' <button type="button" class="small-btn" data-research-slate="'+esc(f.id)+'">Record forecast</button></div>').join(""):"No current verified independent forecasts.";}
 const rows=get(),settled=rows.filter(x=>x.grade),mae=settled.length?settled.reduce((s,x)=>s+Math.abs(x.margin-(x.grade.home-x.grade.away)),0)/settled.length:null,tae=settled.length?settled.reduce((s,x)=>s+Math.abs(x.total-x.grade.home-x.grade.away),0)/settled.length:null;
 txt("cbbModelReceipts",rows.length+" manual research receipts • "+settled.length+" scored • margin MAE "+fmt(mae)+" • total MAE "+fmt(tae)+" • this device only");
 const wrap=$("cbbModelReceiptList");if(wrap)wrap.innerHTML=rows.slice().reverse().map((r,i)=>'<div class="cbb-rule"><strong>'+esc(r.awayName)+' @ '+esc(r.homeName)+'</strong> • '+esc(r.capturedAt)+'<br>Forecast '+fmt(r.away)+'–'+fmt(r.home)+' • total '+fmt(r.total)+(r.grade?' • final '+r.grade.away+'–'+r.grade.home+' • margin error '+fmt(Math.abs(r.margin-(r.grade.home-r.grade.away))):' • pending')+' <button type="button" class="small-btn" data-research-grade="'+esc(r.id)+'">'+(r.grade?'Correct score':'Enter final score')+'</button></div>').join("");
}
function card(g,quoteFresh=false){
 const r=result(g);if(r.state!=="RESEARCH")return '<div class="cbb-rule">Independent model: '+esc(({UNAVAILABLE:"ratings unavailable or stale",UNMATCHED:"no verified matchup",AMBIGUOUS:"ambiguous matchup — no forecast",INSUFFICIENT:"insufficient team history",INVALID:"invalid projection"})[r.state]||"unavailable")+'</div>';
 const f=r.forecast,p=f.projection,d=quoteFresh&&root.EdgeIntegrity?.freshStamp(g.betmgmLastUpdate)?M.marketDifference(f,g):null;
 return '<div class="cbb-rule"><strong>Independent forecast • RESEARCH ONLY</strong><div class="cbb-market-grid"><div><span>Projected score</span><strong>'+fmt(p.away)+' – '+fmt(p.home)+'</strong><small>Away – Home</small></div><div><span>Model home spread</span><strong>'+line(-p.margin)+'</strong></div><div><span>Projected total</span><strong>'+fmt(p.total)+'</strong></div></div><span>'+ (p.mode==="poss"?"Opponent-adjusted efficiency • "+fmt(p.pace)+" projected possessions":"Score-based fallback • no tempo estimate")+' • home advantage '+fmt(p.homeAdv)+' pts • '+p.awayRating.games+'/'+p.homeRating.games+' games</span>'+(d?'<br>Model line for listed BetMGM side '+line(d.modelLine)+' • spread difference '+line(d.edge)+' pts (not a calibrated probability).':'')+'<br><button type="button" class="small-btn" data-research-record="'+esc(g.id)+'">Record model forecast</button></div>';
}
function why(g,quoteFresh=false){
 const r=result(g);if(r.state!=="RESEARCH")return card(g,quoteFresh);
 const f=r.forecast,p=f.projection,unit=p.mode==="poss"?"points per 100 possessions":"points per game",a=p.awayRating,h=p.homeRating;
 const matchup=(off,def)=>off+def-p.leagueMean;
 const neutral=Number(p.margin)-Number(p.homeAdv),fav=neutral>0?g.home:g.away;
 const venue=p.homeAdv===0?"Neutral court: no home adjustment.":"The provisional "+fmt(p.homeAdv)+"-point home-court adjustment increases the projected home margin.";
 return card(g,quoteFresh)+'<div class="pick5-why"><div class="pick5-why-block"><span>WHY THE MODEL PROJECTS THIS SCORE</span><p>Combining each team’s adjusted scoring and opponent’s adjusted defense gives '+esc(g.away)+' '+fmt(matchup(a.off,h.def))+' and '+esc(g.home)+' '+fmt(matchup(h.off,a.def))+' '+unit+' before the venue adjustment'+(p.mode==="poss"?'; expected tempo is '+fmt(p.pace)+' possessions':'; no reliable possession estimate is available')+'. On a neutral floor the model '+(Math.abs(neutral)<0.05?'projects an even margin':'would favor '+esc(fav)+' by about '+fmt(Math.abs(neutral))+' points')+'. '+venue+'</p></div>'
 +'<div class="why-grid"><div class="why-stat"><span>'+esc(g.away)+' • offense / defense</span><strong>'+fmt(a.off)+' / '+fmt(a.def)+'</strong><small>'+a.games+' games • opponent net rating '+line(a.sos)+'</small></div><div class="why-stat"><span>'+esc(g.home)+' • offense / defense</span><strong>'+fmt(h.off)+' / '+fmt(h.def)+'</strong><small>'+h.games+' games • opponent net rating '+line(h.sos)+'</small></div></div>'
 +'<div class="pick5-why-block caution"><span>MODEL LIMITATIONS</span><p>League baseline '+fmt(p.leagueMean)+' '+unit+'. Lower defensive rating is better. Opponent net rating is the schedule-strength measure. The model has no injury, rotation, rest or travel inputs and no calibrated cover probability. Forecasts are for research only.</p></div>'
 +'<div class="cbb-rule"><strong>Model evidence</strong><br>CollegeBasketballData.com • '+esc(snapshot.asOf)+' ET • generated '+esc(new Date(snapshot.generatedAt).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short"}))+' • matched '+esc(f.awayName)+' @ '+esc(f.homeName)+' • '+esc(new Date(f.tip).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short"}))+'<br>Independent ratings use no sportsbook odds.</div></div>';
}

function record(g){
 const r=result(g);if(r.state!=="RESEARCH")return "No fresh verified model forecast.";return recordForecast(r.forecast);
}
function recordForecast(f){if(!snapshot||!f?.projection||Date.now()-Date.parse(snapshot.generatedAt)>M.MAX_AGE||Date.parse(snapshot.generatedAt)>Date.now()+60000||Date.parse(f.tip)<=Date.now()+5*60000)return "No fresh verified model forecast.";const p=f.projection,rows=get();
 if(rows.some(x=>x.id===f.id))return "Forecast already recorded; original receipt preserved.";
 rows.push({id:f.id,modelVersion:M.VERSION,capturedAt:new Date().toISOString(),dataAsOf:snapshot.asOf,generatedAt:snapshot.generatedAt,tip:f.tip,awayName:f.awayName,homeName:f.homeName,mode:p.mode,away:p.away,home:p.home,margin:p.margin,total:p.total,homeAdv:p.homeAdv,pace:p.pace,grade:null,gradeHistory:[]});
 save(rows);renderSummary();return "Research forecast recorded (no wager).";
}
function grade(id){const rows=get(),r=rows.find(x=>String(x.id)===String(id));if(!r)return;if(Date.parse(r.tip)>Date.now()){alert("Game has not started.");return;}const a=prompt("Verified final away score ("+r.awayName+")",r.grade?.away??"");if(a===null)return;const h=prompt("Verified final home score ("+r.homeName+")",r.grade?.home??"");if(h===null)return;if(!/^\d+$/.test(a.trim())||!/^\d+$/.test(h.trim())||+a===+h||+a>250||+h>250){alert("Enter valid final scores.");return;}if(r.grade&&r.grade.away===+a&&r.grade.home===+h)return;if(r.grade)r.gradeHistory.push(r.grade);r.grade={away:+a,home:+h,gradedAt:new Date().toISOString(),source:"manual verified final"};save(rows);renderSummary();}
function bind(getGames,rerender){
 const refresh=$("cbbModelRefresh"),input=$("cbbModelImport"),exportBtn=$("cbbModelExport");
 if(refresh)refresh.addEventListener("click",async()=>{await load(true);rerender()});
 if(input)input.addEventListener("change",async()=>{try{setSnapshot(JSON.parse(await input.files[0].text()),"Local imported snapshot");rerender();}catch(e){alert(e.message)}finally{input.value=""}});
 if(exportBtn)exportBtn.addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(get(),null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="edgehope-cbb-research-receipts.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
 document.addEventListener("click",e=>{const rec=e.target.closest?.("[data-research-record]"),slate=e.target.closest?.("[data-research-slate]"),gr=e.target.closest?.("[data-research-grade]");if(rec){const g=getGames().find(x=>String(x.id)===rec.dataset.researchRecord);if(g)alert(record(g))}if(slate){const f=snapshot?.forecasts.find(x=>String(x.id)===slate.dataset.researchSlate);if(f)alert(recordForecast(f))}if(gr)grade(gr.dataset.researchGrade)});renderSummary();
}
root.EdgeCbbResearch={load,card,why,bind,renderSummary,coverage};
})(globalThis);
