const test=require('node:test'),assert=require('node:assert/strict'),P=require('../scripts/cbb-prospective.cjs');
const now=new Date('2026-12-30T12:00:00Z'),tip='2026-12-30T23:00:00Z',season=2027,projection={mode:'poss',away:74.9,home:76.3,margin:1.4,total:151.1};
const forecast=(id='1',t=tip,p=projection)=>({id,awayName:'East Tennessee State',homeName:'Mercer',tip:t,neutral:false,projection:p});
const row=(id=1,t=tip,extra={})=>({id,season,startDate:t,homeTeam:'Mercer',awayTeam:'East Tennessee State',neutralSite:false,status:'scheduled',...extra});
const snap=(n=now,forecasts=[forecast()])=>({season,version:'CBB Independent v1.0',generatedAt:n.toISOString(),forecasts});
const later=new Date('2026-12-31T12:00:00Z'),final=(extra={})=>row(1,tip,{status:'final',awayPoints:70,homePoints:80,...extra});
test('first frozen receipt is captured only prospectively and stays immutable on refresh',()=>{
 const first=P.advance(null,snap(),[row()],now);assert.equal(first.summary.recorded,1);assert.equal(first.summary.added,1);assert.equal(first.summary.graded,0);assert.equal(first.archive.receipts[0].capturedAt,now.toISOString());
 const next=new Date('2026-12-30T14:00:00Z'),r=P.advance(first.archive,snap(next,[forecast('1',tip,{...projection,margin:9,home:83.9})]),[row()],next);
 assert.equal(r.summary.added,0);assert.deepEqual(r.archive.receipts,first.archive.receipts);assert.equal(first.archive.updatedAt,now.toISOString());
});
test('reject late, far-future, already final, duplicate, missing, unknown venue, and null projections',()=>{
 const dates=['2026-12-30T11:00:00Z','2026-12-30T12:29:59Z','2027-01-01T00:00:01Z'];
 const fs=dates.map((t,i)=>forecast(String(i+1),t)),rs=dates.map((t,i)=>row(i+1,t));
 fs.push(forecast('4'),forecast('5'),forecast('5'),forecast('6'),forecast('7',tip,null),forecast('8'),{...forecast('9'),neutral:null});
 rs.push(row(4,tip,{status:'final'}),row(5),row(7),row(8),row(8),row(9,tip,{neutralSite:null}));
 assert.equal(P.advance(null,snap(now,fs),rs,now).summary.recorded,0);
});
test('no retroactive receipts: completed games never create a record',()=>{
 const r=P.advance(null,snap(later),[final()],later);assert.equal(r.summary.recorded,0);assert.equal(r.summary.graded,0);
});
test('automatically grade a verified finished game, calculate derived accuracy and retain originals',()=>{
 const first=P.advance(null,snap(),[row()],now),r=P.advance(first.archive,snap(later,[]),[final()],later),f=r.archive.receipts[0];
 assert.equal(f.status,'graded');assert.equal(f.margin,1.4);assert.equal(f.grade.marginError,8.6);assert.equal(f.grade.totalError,1.1);assert.equal(f.grade.winner,'correct');assert.equal(r.summary.winnerAccuracy,100);assert.equal(r.summary.marginMAE,8.6);assert.equal(r.summary.graded,1);assert.equal(r.summary.pending,0);assert.equal(r.summary.byMode.poss.graded,1);assert.equal(r.summary.byMode.score.graded,0);
 const serialized=JSON.stringify(r);assert(!serialized.includes('awayPoints'));assert(!serialized.includes('homePoints'));assert(!serialized.includes('betmgm'));
});
test('same final is idempotent; a changed result appends correction history once',()=>{
 const first=P.advance(null,snap(),[row()],now),graded=P.advance(first.archive,snap(later,[]),[final()],later);
 const n=new Date('2027-01-01T12:00:00Z'),same=P.advance(graded.archive,snap(n,[]),[final()],n);assert.deepEqual(same.archive.receipts[0],graded.archive.receipts[0]);
 const corrected=P.advance(same.archive,snap(n,[]),[final({awayPoints:85})],n),r=corrected.archive.receipts[0];assert.equal(r.gradeHistory.length,1);assert.equal(r.grade.winner,'incorrect');assert.equal(corrected.summary.winnerAccuracy,0);
 assert.equal(P.advance(corrected.archive,snap(n,[]),[final({awayPoints:85})],n).archive.receipts[0].gradeHistory.length,1);
});
test('missing/nonfinal/duplicate/conflicting game IDs or rescheduled tips are not graded',()=>{
 const a=P.advance(null,snap(),[row()],now).archive;
 for(const [rows,status] of [[[],'pending'],[[row()],'pending'],[[final(),final()],'review'],[[final({homeTeam:'Another'})],'review'],[[final({startDate:'2026-12-31T06:00:00Z'})],'review'],[[final({neutralSite:true})],'review'],[[final({awayPoints:80})],'review'],[[final({awayPoints:null})],'review'],[[row(1,tip,{status:'postponed'})],'review']]){
  const r=P.advance(a,snap(later,[]),rows,later);assert.equal(r.archive.receipts[0].status,status);assert.equal(r.summary.graded,0);
 }
});
test('a contradictory status after grading excludes the receipt, retaining its audit history',()=>{
 const a=P.advance(null,snap(),[row()],now).archive,g=P.advance(a,snap(later,[]),[final()],later);
 const r=P.advance(g.archive,snap(later,[]),[row(1,tip,{status:'canceled'})],later);assert.equal(r.summary.graded,0);assert.equal(r.summary.review,1);assert.deepEqual(r.archive.receipts[0].grade,g.archive.receipts[0].grade);
});
test('predicted ties excluded from winner denominator; still count absolute errors',()=>{
 const tied=P.advance(null,snap(now,[forecast('1',tip,{...projection,margin:0,home:74.9})]),[row()],now),r=P.advance(tied.archive,snap(later,[]),[final()],later);
 assert.equal(r.summary.graded,1);assert.equal(r.summary.winnerN,0);assert.equal(r.summary.winnerAccuracy,null);
});
test('corrupt, duplicate, wrong-season, or future archives fail closed',()=>{
 const a=P.advance(null,snap(),[row()],now).archive;
 for(const bad of [{...a,season:2026},{...a,receipts:[a.receipts[0],a.receipts[0]]},{...a,receipts:[{...a.receipts[0],capturedAt:tip}]},{...a,updatedAt:'2027-01-02T12:00:00Z'}])assert.throws(()=>P.advance(bad,snap(later,[]),[],later));
 assert.throws(()=>P.advance(a,snap(now),[],later),/stale/);
});
