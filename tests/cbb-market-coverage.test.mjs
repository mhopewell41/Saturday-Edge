import test from 'node:test';import assert from 'node:assert/strict';import edge from '../supabase/functions/edgehope-cbb/index.ts';
test('coverage mode retains incomplete events without fabricating quotes or changing legacy output',async()=>{
 const time=new Date(Date.now()+3600000).toISOString(),book=(key,away,home,p=-110)=>({key,title:key,last_update:new Date().toISOString(),markets:[{key:'spreads',outcomes:[{name:away,price:p,point:2},{name:home,price:-110,point:-2}]}]});
 const ev=(id,books)=>({id,commence_time:time,away_team:'Away '+id,home_team:'Home '+id,bookmakers:books});
 const events=[ev('a',[book('betmgm','Away a','Home a'),book('peer','Away a','Home a')]),ev('b',[book('peer','Away b','Home b')]),ev('c',[book('betmgm','Away c','Home c')]),ev('d',[book('betmgm','Away d','Home d',null),book('peer','Away d','Home d')])];
 const previousFetch=globalThis.fetch,previousDeno=globalThis.Deno;let calls=0;globalThis.Deno={env:{get:()=> 'fixture-key'}};globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify(events));};
 try{
  const response=await edge.fetch(new Request('https://fixture.test?coverage=1&hours=72')),x=await response.json();assert.equal(response.status,200);assert.equal(calls,1);assert.equal(x.games.length,1);assert.equal(x.coverageRows.length,3);assert.equal(x.coverageRows.find(g=>g.id==='b').coverageReason,'NO_BETMGM');assert.equal(x.coverageRows.find(g=>g.id==='c').coverageReason,'NO_CONSENSUS');assert.equal(x.coverageRows.find(g=>g.id==='c').betmgmQuotes.length,2);assert.equal(x.coverageRows.find(g=>g.id==='d').betmgmQuotes.length,1);assert.equal(x.coverage.received,4);assert(!JSON.stringify(x).includes('fixture-key'));
  const old=await (await edge.fetch(new Request('https://fixture.test'))).json();assert.equal(old.coverageRows,undefined);assert.equal(old.games.find(g=>g.id==='a').betmgmPrice,x.games[0].betmgmPrice);assert.equal(calls,2);
 }finally{globalThis.fetch=previousFetch;globalThis.Deno=previousDeno;}
});
