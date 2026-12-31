const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),I=require('../integrity.js');
test('actual app script renders CBB fresh/stale cards, validation and receipts with DOM stub',async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8'),nodes={};const storage=new Map;
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes[m[1]]={textContent:'',innerHTML:'',value:'',classList:{add(){},remove(){},toggle(){}},addEventListener(){},querySelectorAll(){return[]},showModal(){},close(){}};
 const context=vm.createContext({EdgeCbb:require('../cbb-model.js'),EdgeCbbCoverage:require('../cbb-coverage.js'),EdgeIntegrity:I,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},document:{getElementById:k=>nodes[k]??null,querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},navigator:{},console,Intl,Date,URL,fetch:async()=>new Response('{}'),setTimeout(){},clearTimeout(){},setInterval(){},clearInterval(){}});
 const source=fs.readFileSync(require.resolve('../app.js'),'utf8');const end=source.lastIndexOf('(async()=>{');vm.runInContext(source.slice(0,end),context);
 const stamp=new Date().toISOString(),kickoff=new Date(Date.now()+3600000).toISOString();
 context.fixture={id:'fixture',away:'Tennessee',home:'Kentucky',recommendedTeam:'Tennessee',kickoff,betmgmLine:3.5,betmgmPrice:-110,marketValue:1,consensusLine:2.5,consensusBookCount:6,betmgmLastUpdate:stamp};
 vm.runInContext('cbbGames=[fixture];cbbPayload={generatedAt:fixture.betmgmLastUpdate};renderCbb();',context);
 assert.match(nodes.cbbBoard.innerHTML,/SPREAD ADVANTAGE/);assert.match(nodes.cbbBoard.innerHTML,/Bet Placed/);
 vm.runInContext('cbbGames=[{...fixture,betmgmLastUpdate:null}];renderCbb();',context);
 assert.match(nodes.cbbBoard.innerHTML,/STALE \/ UNVERIFIED/);assert.match(nodes.cbbBoard.innerHTML,/Quote unavailable/);
 vm.runInContext('cbbGames=[fixture];cbbPayload={generatedAt:fixture.betmgmLastUpdate};const receipt=integrity.capture({sport:"CBB",gameId:fixture.id,away:fixture.away,home:fixture.home,team:fixture.recommendedTeam,market:"SPREAD",line:2.5,price:-110,createdAt:fixture.betmgmLastUpdate,kickoff:fixture.kickoff,marketObservedAt:fixture.betmgmLastUpdate,modelKind:"MARKET_ONLY",result:"PENDING",id:"bet",units:1});localStorage.setItem("se-bets",JSON.stringify([receipt]));renderBets();',context);
 assert.match(nodes.betsTableWrap.innerHTML,/Recorded \+2\.5/);assert.match(nodes.betsTableWrap.innerHTML,/Latest \+3\.5/);assert.match(nodes.cbbValidation.textContent,/receipts: 1/);
 const rating={games:13,off:109.4,def:109.5,sos:-0.7};
 const snapshot={version:'CBB Independent v1.0',generatedAt:stamp,asOf:'2026-12-30',trainingGames:100,possGames:105,forecasts:[{id:'373306',awayName:'East Tennessee State',homeName:'Mercer',tip:kickoff,neutral:false,projection:{mode:'poss',away:74.9,home:76.3,margin:1.4,total:151.1,pace:69.2,homeAdv:3,leagueMean:108,awayRating:rating,homeRating:rating}}]};
 context.fetch=async()=>new Response(JSON.stringify(snapshot));vm.runInContext(fs.readFileSync(require.resolve('../cbb-research.js'),'utf8'),context);await context.EdgeCbbResearch.load(true);
 vm.runInContext('cbbGames=[{...fixture,away:"East Tennessee St Buccaneers",home:"Mercer Bears",recommendedTeam:"Mercer Bears"}];renderCbb();openCbbWhy("fixture");',context);
 assert.match(nodes.cbbBoard.innerHTML,/74.9/);assert.match(nodes.dialogBody.innerHTML,/74.9/);assert.match(nodes.dialogBody.innerHTML,/Model evidence/);assert(nodes.dialogBody.innerHTML.indexOf('WHY THE MODEL PROJECTS THIS SCORE')<nodes.dialogBody.innerHTML.indexOf('MARKET ANALYSIS'));assert.match(nodes.dialogBody.innerHTML,/Evidence trail/);
 vm.runInContext('cbbGames=[];cbbPayload=null;renderCbb();openCbbWhy("model:373306");',context);
 assert.match(nodes.cbbBoard.innerHTML,/East Tennessee State/);assert.match(nodes.cbbBoard.innerHTML,/74.9/);assert.doesNotMatch(nodes.cbbBoard.innerHTML,/Bet Placed/);assert.match(nodes.dialogBody.innerHTML,/No sportsbook comparison or price advantage/);assert.doesNotMatch(nodes.dialogBody.innerHTML,/-110/);
 nodes.cbbTeamSearch.value='Mercer';vm.runInContext('renderCbb()',context);assert.match(nodes.cbbBoard.innerHTML,/Mercer/);
 nodes.cbbTeamSearch.value='missing team';vm.runInContext('renderCbb()',context);assert.equal(nodes.cbbBoard.innerHTML,'');

});
