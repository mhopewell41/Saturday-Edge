const test=require('node:test'),assert=require('node:assert/strict'),C=require('../cbb-coverage.js'),M=require('../cbb-model.js');
const now=Date.parse('2026-12-30T17:00:00Z'),tip='2026-12-31T01:00:00Z';
const f=(id,awayName,homeName,t=tip,projection={away:70,home:71,margin:1,total:141})=>({id,awayName,homeName,tip:t,projection});
const g=(id,away,home,kickoff=tip)=>({id,away,home,kickoff});
const s=forecasts=>({version:M.VERSION,generatedAt:new Date(now).toISOString(),forecasts});
test('union includes model-only, market-only, limited, and combined rows without duplicating matched games',()=>{
 const x=C.build([g('a','VA Commonwealth Rams','St Bonaventure Bonnies'),g('b','Unlisted A','Unlisted B')],[{...g('c','Morehead St Eagles','Tenn Martin'),coverageReason:'NO_CONSENSUS'}],s([f('1','VCU','St. Bonaventure'),f('2','Morehead State','UT Martin'),f('3','Xavier','Georgetown')]),now);
 assert.equal(x.rows.length,4);assert.equal(x.counts.linked,2);assert.equal(x.counts.modelOnly,1);assert.equal(x.counts.limited,1);assert.equal(x.counts.projected,3);assert.equal(x.rows.find(r=>r.id==='a').modelId,'1');assert.equal(x.rows.find(r=>r.id==='c').modelId,'2');assert.equal(x.rows.find(r=>r.id==='model:3').betmgmLine,undefined);
});
test('explicit screenshot aliases avoid conflating different institutions',()=>{
 assert(M.compatible('Little Rock','Arkansas LR'));assert(M.compatible('UT Martin','Tenn Martin'));assert(M.compatible('Morehead State','Morehead St Eagles'));assert(M.compatible('SIU Edwardsville','Southern Illinois Edwardsville Cougars'));
 assert(!M.compatible('Little Rock','Arkansas State'));assert(!M.compatible('UT Martin','Tennessee State'));assert(!M.compatible('VCU','Virginia Tech'));assert(!M.compatible('SIU Edwardsville','Southern Illinois'));
});
test('ambiguous two-way matches are kept separate, not attached to a market price',()=>{
 const x=C.build([g('a','Xavier','Georgetown'),g('b','Xavier','Georgetown')],[],s([f('1','Xavier','Georgetown')]),now);
 assert.equal(x.rows.length,3);assert.equal(x.counts.linked,0);assert.equal(x.counts.ambiguous,3);assert(x.rows.filter(r=>r.coverageType==='market').every(r=>r.modelLinkAmbiguous&&!r.modelId));
});
test('no stale or started model forecasts and no duplicates of identical market IDs',()=>{
 const x=C.build([g('a','Xavier','Georgetown'),g('a','Xavier','Georgetown')],[],{...s([f('1','Xavier','Georgetown')]),generatedAt:'2026-12-28T00:00:00Z'},now);
 assert.equal(x.rows.length,1);assert.equal(x.fresh,false);assert.equal(x.counts.projected,0);
 const y=C.build([],[],s([f('2','Xavier','Georgetown','2026-12-30T16:00:00Z'),f('3','Duke','Mercer',tip,null)]),now);assert.equal(y.rows.length,1);assert.equal(y.counts.projected,0);
});
test('Eastern dates and alias search, including UTC midnight crossing',()=>{
 const x=C.build([],[],s([f('1','VCU','St. Bonaventure'),f('2','UT Martin','Morehead State','2026-12-31T23:00:00Z')]),now);
 assert.equal(C.filter(x.rows,'today','VA Commonwealth',now).length,1);assert.equal(C.filter(x.rows,'tomorrow','Tenn Martin',now).length,1);assert.equal(C.filter(x.rows,'all','Morehead St',now).length,1);assert.equal(C.filter(x.rows,'today','Morehead',now).length,0);
});
