const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),M=require('../cbb-model.js'),I=require('../integrity.js');
test('real model UI displays independent forecast and refuses stale quotes',async()=>{
 const now=Date.now(),stamp=new Date(now).toISOString(),tip=new Date(now+3600000).toISOString(),rating={games:8,off:108,def:99,sos:2},p={mode:'poss',away:71.5,home:75.5,margin:4,total:147,pace:70,homeAdv:3,leagueMean:102,awayRating:rating,homeRating:rating};
 const snapshot={version:M.VERSION,generatedAt:stamp,asOf:M.day(stamp),trainingGames:100,possGames:100,forecasts:[{id:'42',awayName:'Alpha',homeName:'Beta',tip,neutral:false,projection:p}],backtest:{n:20,eligible:22,marginMAE:8,totalMAE:12,winnerAccuracy:65,winnerN:20}};
 const nodes={};for(const id of ['cbbModelStatus','cbbModelHistory','cbbModelReceipts','cbbModelReceiptList','cbbModelSlate'])nodes[id]={textContent:'',innerHTML:''};
 const memory=new Map(),listeners={};let alertText='';
 const context=vm.createContext({EdgeCbb:M,EdgeIntegrity:I,document:{getElementById:id=>nodes[id]||null,addEventListener:(k,v)=>listeners[k]=v},localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},Date,URL,console,fetch:async()=>new Response(JSON.stringify(snapshot)),alert:x=>alertText=x});
 vm.runInContext(fs.readFileSync(require.resolve('../cbb-research.js'),'utf8'),context);
 const ui=context.EdgeCbbResearch,g={id:'market-42',away:'Alpha Eagles',home:'Beta Bears',kickoff:tip,recommendedTeam:'Beta Bears',betmgmLine:-2,betmgmLastUpdate:stamp};
 await ui.load();assert.match(nodes.cbbModelStatus.textContent,/100 verified/);assert.match(nodes.cbbModelHistory.textContent,/margin MAE 8.0/);
 assert.match(ui.card(g,true),/Independent forecast/);assert.match(ui.card(g,true),/spread difference \+2.0/);assert.doesNotMatch(ui.card(g,false),/spread difference/);assert.match(ui.why(g,true),/Model evidence/);
 ui.bind(()=>[g],()=>{});const click={target:{closest:q=>q==='[data-research-record]'?{dataset:{researchRecord:'market-42'}}:null}};listeners.click(click);assert.match(alertText,/recorded/);listeners.click(click);assert.match(alertText,/already recorded/);assert.equal(JSON.parse(memory.get('edgehope-cbb-research-v1')).length,1);
});
