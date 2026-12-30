const test=require('node:test'),assert=require('node:assert/strict'),M=require('../cbb-model.js'),{collect,collectProspective}=require('../scripts/update-cbb-ratings.cjs');
const now=new Date('2026-12-29T15:00:00Z'),tip='2026-12-29T23:00:00Z',names=['Alpha','Beta','Gamma','Delta'],teams=['1','2','3','4'];
function game(id,date,h,a,hs,as,extra={}){return {id,season:2027,startDate:date,homeTeamId:+h,awayTeamId:+a,homeTeam:names[+h-1],awayTeam:names[+a-1],homeConference:'A',awayConference:'B',neutralSite:false,status:'final',homePoints:hs,awayPoints:as,...extra}}
function fixture(){const games=[],boxes=[];let id=0;for(let n=1;n<=17;n++){const date='2026-12-'+String(n).padStart(2,'0')+'T22:00:00Z';for(const [h,a,hs,as] of [[1,2,82,65],[3,4,75,63],[2,3,70,77],[4,1,62,81]]){const g=game(++id,date,h,a,hs,as);games.push(g);boxes.push({gameId:g.id,isHome:true,teamId:h,opponentId:a,teamStats:{possessions:70},opponentStats:{possessions:70},gameMinutes:40});}}games.push(game(++id,tip,1,4,null,null,{status:'scheduled'}));return {games,boxes}}
test('season and ET daily cutoff',()=>{assert.equal(M.season(now),2027);assert.equal(M.day('2026-12-29T04:59:00Z'),'2026-12-28');assert.equal(M.day('2026-12-29T05:00:00Z'),'2026-12-29')});
test('independent possession ratings separate offense and defense and forecast home advantage',()=>{const {games,boxes}=fixture(),s=M.build(games,boxes,now),f=s.forecasts[0].projection;assert.equal(f.mode,'poss');assert(f.home>f.away);assert.equal(f.homeAdv,3);assert.equal(f.pace,70);assert(f.homeRating.games>=5);assert(f.homeRating.net>f.awayRating.net);assert(Math.abs(f.home+f.away-f.total)<=0.11);assert(s.backtest.n>0);assert(s.backtest.marginMAE!==null)});
test('missing boxes falls back honestly, neutral removes home advantage',()=>{const {games}=fixture();games.at(-1).neutralSite=true;const f=M.build(games,[],now).forecasts[0].projection;assert.equal(f.mode,'score');assert.equal(f.pace,null);assert.equal(f.homeAdv,0)});
test('sparse or missing venue suppresses forecasts',()=>{const {games}=fixture();let f=M.build([games[0],games.at(-1)],[],now).forecasts[0];assert.equal(f.projection,null);games.at(-1).neutralSite=null;assert.equal(M.build(games,[],now).forecasts[0].projection,null)});
test('future and same-day finals cannot leak into as-of model',()=>{const {games,boxes}=fixture(),a=M.build(games,boxes,now).forecasts[0].projection;games.push(game(900,'2026-12-29T12:00:00Z',1,4,200,1));games.push(game(901,'2027-01-02T22:00:00Z',1,4,200,1));assert.deepEqual(M.build(games,boxes,now).forecasts[0].projection,a)});
test('duplicate, nonfinal, missing scores, non-D1 and tied finals excluded',()=>{const {games}=fixture();const rows=[games[0],games[0],game(100,'2026-12-01T20:00Z',1,2,null,55),game(101,'2026-12-01T20:00Z',1,2,50,50),game(102,'2026-12-01T20:00Z',1,2,80,50,{awayConference:null}),game(103,'2026-12-01T20:00Z',1,2,80,50,{status:'in_progress'})];assert.equal(M.rawGames(rows).length,1)});
test('wrong-team possession record ignored',()=>{const {games,boxes}=fixture();const g=games[0];assert.equal(M.rawGames([g],[{...boxes[0],teamId:99}])[0].poss,null)});
test('match both teams and tip, ambiguity and stale fail closed',()=>{const {games,boxes}=fixture(),s=M.build(games,boxes,now),g={away:'Delta Eagles',home:'Alpha Lions',kickoff:tip,recommendedTeam:'Alpha Lions',betmgmLine:-2};assert.equal(M.match(s,g,+now).state,'RESEARCH');assert.equal(M.match({...s,forecasts:[s.forecasts[0],s.forecasts[0]]},g,+now).state,'AMBIGUOUS');assert.equal(M.match(s,{...g,home:'Alpha State Lions'},+now).state,'UNMATCHED');assert.equal(M.match(s,g,+now+48*3600000).state,'UNAVAILABLE');assert.equal(M.match(s,{...g,kickoff:'2026-12-29T16:00:00Z'},+now).state,'UNMATCHED')});
test('line comparison preserves home and away spread sign, no odds fit',()=>{const {games,boxes}=fixture(),s=M.build(games,boxes,now),f=s.forecasts[0],g={away:'Delta Eagles',home:'Alpha Lions',recommendedTeam:'Alpha Lions',betmgmLine:-2};assert.equal(M.marketDifference(f,g).modelLine,-f.projection.margin);assert.equal(M.marketDifference(f,{...g,recommendedTeam:'Delta Eagles'}).modelLine,f.projection.margin);assert.equal(M.marketDifference(f,{...g,recommendedTeam:'Other'}),null)});
test('historical walk-forward only evaluates eligible priorday games',()=>{const {games,boxes}=fixture(),s=M.build(games,boxes,now);assert(s.backtest.n<s.backtest.eligible);assert.equal(s.backtest.n+s.backtest.excluded,s.backtest.eligible);assert.equal(s.backtest.n,s.backtest.poss+s.backtest.score)});
test('updater uses bearer privately; no partial snapshot when data insufficient',async()=>{let calls=0;await assert.rejects(collect('test-key',now,async(url,opt)=>{calls++;assert.equal(opt.headers.Authorization,'Bearer test-key');assert(!url.href.includes('test-key'));return new Response('[]')}),/No CBBD games/);assert(calls>0)});
test('updater preserves server errors and does not retry 429',async()=>{let calls=0;await assert.rejects(collect('test-key',now,async()=>{calls++;return new Response('{}',{status:429})}),/429/);assert.equal(calls,1)});
test('snapshot contains no raw games or credentials',()=>{const {games,boxes}=fixture(),s=M.build(games,boxes,now);assert(!('games' in s));assert(!('boxes' in s));assert(!JSON.stringify(s).includes('homeTeamId'));assert.equal(s.source,'CollegeBasketballData.com')});
test('verified ETSU alias resolves both the matchup and the listed market side',()=>{
 const f={id:'373306',awayName:'East Tennessee State',homeName:'Mercer',tip,projection:{away:74.9,home:76.3,margin:1.4,total:151.1}};
 const snap={version:M.VERSION,generatedAt:now.toISOString(),forecasts:[f]};
 const g={away:'East Tennessee St Buccaneers',home:'Mercer Bears',kickoff:tip,recommendedTeam:'East Tennessee St Buccaneers',betmgmLine:1.5};
 assert.equal(M.match(snap,g,+now).state,'RESEARCH');
 assert.equal(M.marketDifference(f,g).modelLine,1.4);
 assert.equal(M.match(snap,{...g,away:'Tennessee State Tigers'},+now).state,'UNMATCHED');
 assert.equal(M.match(snap,{...g,away:'Middle Tennessee St Blue Raiders'},+now).state,'UNMATCHED');
 assert.equal(M.match(snap,{...g,away:'East Tennessee St Buccaneers',home:'Mercer State Bears'},+now).state,'UNMATCHED');
 assert.equal(M.match({...snap,forecasts:[f,{...f,id:'duplicate'}]},g,+now).state,'AMBIGUOUS');
 assert.equal(M.match(snap,{...g,kickoff:'2026-12-29T19:00:00Z'},+now).state,'UNMATCHED');
 assert.equal(M.match(snap,{...g,away:g.home,home:g.away},+now).state,'UNMATCHED');
 assert(!M.compatible('St John’s','State John’s'));
 assert(!M.compatible('Mercer','Mercer County'));
 assert(!M.compatible('Duke','Duke State'));
 assert(M.compatible('Duke','Duke Blue Devils'));
 assert(M.compatible('Georgia Tech Yellow Jackets','Georgia Tech'));
});

test('prospective updater reuses existing data pulls, never returns raw provider rows',async()=>{
 const {games,boxes}=fixture();
 // Duplicate fixture season rows with new IDs to meet the real data gate.
 const extra=games.filter(g=>g.status==='final').map(g=>({...g,id:g.id+1000}));
 const extraBoxes=boxes.map(b=>({...b,gameId:b.gameId+1000}));
 const allGames=[...games,...extra],allBoxes=[...boxes,...extraBoxes];
 let calls=0;const fetcher=async(url)=>{calls++;const rows=url.pathname==='/games'?allGames:allBoxes;const dateById=new Map(allGames.map(g=>[g.id,g.startDate]));return new Response(JSON.stringify(rows.filter(g=>{const date=g.startDate||dateById.get(g.gameId);return date&&Date.parse(date)>=Date.parse(url.searchParams.get('startDateRange'))&&Date.parse(date)<=Date.parse(url.searchParams.get('endDateRange'))})));};
 const regular=await collect('test-key',now,fetcher),used=calls;calls=0;
 const result=await collectProspective('test-key',null,now,fetcher,()=>new Date(+now+1000));
 assert.equal(calls,used);assert.equal(result.snapshot.trainingGames,regular.trainingGames);assert.equal(result.snapshot.research.recorded,1);assert.equal(result.archive.receipts.length,1);assert(!JSON.stringify(result).includes('homePoints'));assert(!JSON.stringify(result).includes('teamStats'));
});
