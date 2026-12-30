const fs=require('node:fs'),C=require('../cbb-model.js');
const BASE='https://api.collegebasketballdata.com',DAY=86400000,MAX_CALLS=32;
async function collect(key,now=new Date(),fetcher=fetch){
 let calls=0,boxWarning=null;const season=C.season(now),start=Date.parse((season-1)+'-10-01T00:00:00Z'),end=+now+4*DAY;
 async function get(path,lo,hi){
  if(++calls>MAX_CALLS)throw Error('Daily CBBD request cap reached; no incomplete snapshot published.');
  const url=new URL(BASE+path);url.searchParams.set('season',String(season));url.searchParams.set('startDateRange',new Date(lo).toISOString());url.searchParams.set('endDateRange',new Date(hi).toISOString());
  const response=await fetcher(url,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(25000)});
  if(!response.ok){const e=Error('CBBD '+path+' returned HTTP '+response.status);e.status=response.status;throw e}
  const j=await response.json();if(!Array.isArray(j))throw Error('Unexpected CBBD '+path+' response shape');
  // Inclusive time intervals and documented result limit. Split at cap;
  // never silently fit a truncated season.
  if(j.length>=3000){if(hi-lo<DAY)throw Error('Provider day exceeds safe result limit');const mid=Math.floor((lo+hi)/2);return [...await get(path,lo,mid),...await get(path,mid+1,hi)]}
  return j;
 }
 async function windows(path,last){let data=[];for(let lo=start;lo<=last;){const hi=Math.min(lo+28*DAY-1,last);data.push(...await get(path,lo,hi));lo=hi+1;}return data}
 const games=await windows('/games',end);
 if(!games.length)throw Error('No CBBD games returned; preserve last good snapshot.');
 let boxes=[];
 try{boxes=await windows('/games/teams',+now)}catch(e){if([401,403,404,410].includes(e.status)){boxWarning='Possession feed unavailable; score-only fallback is labeled.';boxes=[];}else throw e;}
 const out=C.build(games,boxes,now);if(out.trainingGames<100)throw Error('Fewer than 100 verified completed games; no public predictions published.');
 out.dataHealth={requests:calls,boxWarning,trainingThrough:out.asOf,source:'CollegeBasketballData.com',scope:'Current season, two conference-identified teams only; completed prior Eastern dates'};
 return out;
}
if(require.main===module){
 const key=process.env.CBBD_API_KEY;if(!key){console.error('Missing CBBD_API_KEY repository secret. No requests sent.');process.exit(1)}
 collect(key).then(x=>{const target=process.argv[2];if(!target)throw Error('Specify snapshot output filename');fs.writeFileSync(target,JSON.stringify(x));console.log('Derived snapshot:',x.trainingGames,'score training games,',x.possGames,'possession games,',x.forecasts.length,'forecast matchups,',x.dataHealth.requests,'requests.');}).catch(e=>{console.error(e.message);process.exitCode=1});
}
module.exports={collect};
