/* EdgeHope integrity helpers: no provider credentials or external dependencies. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.EdgeIntegrity=api;})(globalThis,function(){
  const MAX_AGE=15*60*1000, ET="America/New_York";
  const number=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
  function easternDay(value){
    const d=new Date(value);if(!Number.isFinite(d.getTime()))return null;
    const p=new Intl.DateTimeFormat("en-US",{timeZone:ET,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
    const f=t=>p.find(x=>x.type===t).value;return f("year")+"-"+f("month")+"-"+f("day");
  }
  function freshStamp(value,now=Date.now(),limit=MAX_AGE){
    const t=Date.parse(value);return Number.isFinite(t)&&t<=now+60000&&now-t<=limit;
  }
  function freshness(payload,game,now=Date.now()){
    if(!payload||payload.cache?.stale||payload.stale||game?.stale||game?.liveModel?.signal==="STALE_MARKET")return false;
    const stamp=game?.betmgmLastUpdate??game?.betmgm?.lastUpdate??game?.betmgm?.last_update??game?.marketLastUpdate??game?.marketConsensus?.betmgmLastUpdate;
    return freshStamp(stamp,now);
  }
  function createRequester(storage,fetcher){
    const key="edgehope-retired-endpoints-v1", pending=new Map();let retired={};
    try{retired=JSON.parse(storage.getItem(key)||"{}")||{};}catch{}
    function isRetired(url){return Object.hasOwn(retired,url);}
    async function request(url,options={}){
      if(isRetired(url)){const e=new Error("Provider endpoint retired (410). Update its URL in Settings.");e.status=410;throw e;}
      const method=String(options.method||"GET").toUpperCase();
      const run=async()=>{
        const res=await fetcher(url,{...options,cache:"no-store"});
        const upstreamRetired=res.status===500&&/Odds API returned 410:|Odds API request failed \(410\)/i.test((await res.clone().json().catch(()=>({})))?.error??"");
        if(res.status===410||upstreamRetired){retired[url]=new Date().toISOString();try{storage.setItem(key,JSON.stringify(retired));}catch{}const e=new Error("Provider endpoint retired (410). Update its URL in Settings.");e.status=410;throw e;}
        return res;
      };
      if(method!=="GET")return run();
      if(pending.has(url))return (await pending.get(url)).clone();
      const promise=run();pending.set(url,promise);try{return (await promise).clone();}finally{pending.delete(url);}
    }
    return {request,isRetired};
  }
  const clean=v=>String(v??"").toLowerCase().replace(/[^a-z0-9]/g,"");
  function sameTeam(a,b){return !!clean(a)&&clean(a)===clean(b);}
  function receipt(b){return {recordedAt:b.createdAt??null,sport:b.sport,gameId:b.gameId,away:b.away,home:b.home,kickoff:b.kickoff,market:b.market||"SPREAD",team:b.team,line:b.line,price:b.price,projectedLine:b.projectedLine??null,classification:b.classification??null,consensusLine:b.consensusLine??null,marketObservedAt:b.marketObservedAt??null,modelVersion:b.modelVersion??null,modelKind:b.modelKind??null};}
  function capture(b){if(!b.originalReceipt)b.originalReceipt=receipt(b);return b;}
  function preserveReceipt(winner,other){if(other?.originalReceipt&&(!winner.originalReceipt||winner.originalReceipt.legacyBaseline&&!other.originalReceipt.legacyBaseline||Date.parse(other.originalReceipt.recordedAt)<Date.parse(winner.originalReceipt.recordedAt)))winner.originalReceipt=other.originalReceipt;const history=[...(winner.gradeHistory||[]),...(other?.gradeHistory||[])];if(history.length)winner.gradeHistory=[...new Map(history.map(x=>[JSON.stringify(x),x])).values()];return winner;}
  function latestQuote(b,rows,payload,now=Date.now()){
    const g=rows.find(g=>String(g.id)===String(b.gameId)&&sameTeam(g.away,b.away)&&sameTeam(g.home,b.home));
    if(!g||!freshness(payload,g,now)||!sameTeam(g.recommendedTeam,b.team)||!number(g.betmgmLine)||!number(g.betmgmPrice))return null;
    return {line:Number(g.betmgmLine),price:Number(g.betmgmPrice),observedAt:g.betmgmLastUpdate};
  }
  function grade(b,away,home){
    if(!number(away)||!number(home)||!number(b.line)||!Number.isInteger(Number(away))||!Number.isInteger(Number(home))||away<0||home<0)throw Error("Enter valid final scores.");
    if(!number(b.price)||Math.abs(Number(b.price))<100||!number(b.units)||Number(b.units)<=0)throw Error("Check recorded odds and units.");
    let margin;if(b.market==="TOTAL"){const t=String(b.team).toUpperCase();if(!["OVER","UNDER"].includes(t))throw Error("Total side must be Over or Under.");margin=(Number(away)+Number(home)-Number(b.line))*(t==="OVER"?1:-1);}
    else if(!b.market||b.market==="SPREAD"){const a=sameTeam(b.team,b.away),h=sameTeam(b.team,b.home);if(a===h)throw Error("Bet side does not uniquely match the recorded teams.");margin=(a?Number(away)-Number(home):Number(home)-Number(away))+Number(b.line);}
    else throw Error("Unsupported market for score grading.");
    const result=Math.abs(margin)<1e-8?"PUSH":margin>0?"WIN":"LOSS";
    const profit=r=>result==="WIN"?r*(b.price>0?b.price/100:100/Math.abs(b.price)):result==="LOSS"?-r:0;
    return {result,atsMargin:margin,unitsProfit:profit(Number(b.units)),dollarsProfit:Number(b.stake)>0?profit(Number(b.stake)):null};
  }
  function rememberGrade(b){if(!["WIN","LOSS","PUSH"].includes(b.result))return;const row={result:b.result,finalScore:b.finalScore??null,atsMargin:b.atsMargin??null,unitsProfit:b.unitsProfit??null,dollarsProfit:b.dollarsProfit??null,gradedAt:b.gradedAt??null,gradeSource:b.gradeSource??null};b.gradeHistory=Array.isArray(b.gradeHistory)?b.gradeHistory:[];if(!b.gradeHistory.some(x=>JSON.stringify(x)===JSON.stringify(row)))b.gradeHistory.push(row);}
  function activePlayers(rows){return (rows||[]).filter(p=>p&&p.deleted!==true&&p.isDeleted!==true&&p.deletedAt==null&&p.deleted_at==null&&String(p.status||"").toLowerCase()!=="deleted");}
  function validation(rows){const eligible=rows.filter(b=>b.sport==="CBB"&&b.originalReceipt?.modelKind==="MARKET_ONLY"&&b.originalReceipt?.marketObservedAt&&b.originalReceipt?.recordedAt&&freshStamp(b.originalReceipt.marketObservedAt,Date.parse(b.originalReceipt.recordedAt))&&Date.parse(b.originalReceipt.recordedAt)<Date.parse(b.originalReceipt.kickoff)&&b.line===b.originalReceipt.line&&b.team===b.originalReceipt.team&&b.market===b.originalReceipt.market&&b.price===b.originalReceipt.price&&b.away===b.originalReceipt.away&&b.home===b.originalReceipt.home&&b.kickoff===b.originalReceipt.kickoff);const wins=eligible.filter(b=>b.result==="WIN").length,losses=eligible.filter(b=>b.result==="LOSS").length,pushes=eligible.filter(b=>b.result==="PUSH").length;return {recorded:eligible.length,wins,losses,pushes,pending:eligible.length-wins-losses-pushes};}
  return {MAX_AGE,ET,number,easternDay,freshStamp,freshness,createRequester,sameTeam,receipt,capture,preserveReceipt,latestQuote,grade,rememberGrade,activePlayers,validation};
});
