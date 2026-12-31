/* Join the two feeds without inventing sportsbook quotes. */
(function(root,factory){const api=factory(typeof module==="object"&&module.exports?require("./cbb-model.js"):root.EdgeCbb);if(typeof module==="object"&&module.exports)module.exports=api;else root.EdgeCbbCoverage=api;})(globalThis,function(M){
"use strict";
const REASONS={NO_BETMGM:"Odds provider did not return a BetMGM bookmaker for this event.",INCOMPLETE_SPREAD:"BetMGM spread or price is incomplete in the feed.",NO_CONSENSUS:"BetMGM quote available; no valid comparison-book sample.",MODEL_ONLY:"No matching market row was returned. The exact provider-side reason is unknown.",AMBIGUOUS:"More than one possible cross-feed match. No automatic link."};
const upcoming=(v,now)=>Number.isFinite(Date.parse(v))&&Date.parse(v)>now;
function build(market,limited,snapshot,now=Date.now()){
 const rows=[],seen=new Set();
 for(const [type,list] of [["market",market],["limited",limited]])for(const g of Array.isArray(list)?list:[]){
  if(!g||typeof g.id!=="string"||!g.id||typeof g.away!=="string"||!g.away||typeof g.home!=="string"||!g.home||!upcoming(g.kickoff,now)||seen.has(g.id))continue;
  seen.add(g.id);rows.push({...g,coverageType:type});
 }
 const fresh=!!(snapshot&&snapshot.version===M.VERSION&&Number.isFinite(Date.parse(snapshot.generatedAt))&&now-Date.parse(snapshot.generatedAt)<=M.MAX_AGE&&Date.parse(snapshot.generatedAt)<=now+60000);
 const counts=new Map(),fs=fresh&&Array.isArray(snapshot.forecasts)?snapshot.forecasts.filter(f=>f&&typeof f.id==="string"&&typeof f.awayName==="string"&&typeof f.homeName==="string"&&upcoming(f.tip,now)):[];
 for(const f of fs)counts.set(f.id,(counts.get(f.id)||0)+1);
 // Require a unique match in both directions. No fuzzy team guessing.
 const candidates=rows.map(g=>fs.filter(f=>counts.get(f.id)===1&&Math.abs(Date.parse(f.tip)-Date.parse(g.kickoff))<=90*60000&&M.compatible(f.awayName,g.away)&&M.compatible(f.homeName,g.home)));
 const reverse=new Map();for(const cs of candidates)for(const f of cs)reverse.set(f.id,(reverse.get(f.id)||0)+1);
 const linked=new Set();
 rows.forEach((g,i)=>{const cs=candidates[i];if(cs.length===1&&reverse.get(cs[0].id)===1){const f=cs[0];g.modelId=f.id;g.modelAway=f.awayName;g.modelHome=f.homeName;g.hasProjection=!!f.projection&&Date.parse(f.tip)>now+5*60000;linked.add(f.id);}else if(cs.length){g.modelLinkAmbiguous=true;}});
 for(const f of fs){if(linked.has(f.id)||counts.get(f.id)!==1)continue;let id="model:"+f.id;while(seen.has(id))id="model:"+id;seen.add(id);rows.push({id,kickoff:f.tip,away:f.awayName,home:f.homeName,modelId:f.id,hasProjection:!!f.projection&&Date.parse(f.tip)>now+5*60000,coverageType:"model",coverageReason:reverse.has(f.id)?"AMBIGUOUS":"MODEL_ONLY"});}
 rows.sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff)||a.away.localeCompare(b.away)||a.id.localeCompare(b.id));
 return {rows,fresh,counts:{total:rows.length,compared:rows.filter(g=>g.coverageType==="market").length,limited:rows.filter(g=>g.coverageType==="limited").length,modelOnly:rows.filter(g=>g.coverageType==="model").length,projected:rows.filter(g=>g.hasProjection).length,linked:rows.filter(g=>g.coverageType!=="model"&&g.hasProjection).length,ambiguous:rows.filter(g=>g.modelLinkAmbiguous||g.coverageReason==="AMBIGUOUS").length}};
}
function filter(rows,range,query,now=Date.now()){
 const today=M.day(now),tomorrow=new Date(Date.parse(today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 return rows.filter(g=>(range==="today"?M.day(g.kickoff)===today:range==="tomorrow"?M.day(g.kickoff)===tomorrow:true)&&M.searchNames(g,query));
}
function reason(g){return REASONS[g.coverageReason]||"No verified market comparison available.";}
return {build,filter,reason};
});
