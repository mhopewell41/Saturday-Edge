/* EdgeHope CBB independent research model v1.0. No sportsbook input in fitting. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.EdgeCbb=api;})(globalThis,function(){
"use strict";
const VERSION="CBB Independent v1.0", TZ="America/New_York", DAY=86400000, MAX_AGE=36*3600000, HOME=3, MIN=5, RIDGE=5;
const finite=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v)), round=(n,k=1)=>Math.round(n*10**k)/10**k;
const name=v=>String(v??"").normalize("NFKD").toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim();
function day(v){const d=new Date(v);if(!Number.isFinite(d.getTime()))return null;const p=new Intl.DateTimeFormat("en-US",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);return ["year","month","day"].map(x=>p.find(y=>y.type===x).value).join("-");}
function season(v){const d=day(v);if(!d)return null;const y=Number(d.slice(0,4)),m=Number(d.slice(5,7));return y+(m>=10?1:0)}
function rawGames(rows,boxes=[]){
  const pairs=new Map();
  for(const x of boxes){if(!x||!finite(x.gameId)||x.isHome!==true||!finite(x.teamStats?.possessions)||!finite(x.opponentStats?.possessions)||!finite(x.gameMinutes))continue;
    const p=(Number(x.teamStats.possessions)+Number(x.opponentStats.possessions))/2,m=Number(x.gameMinutes);if(p>=35&&p<=140&&m>=40&&m<=65)pairs.set(String(x.gameId),{p,m,home:String(x.teamId),away:String(x.opponentId)});}
  const seen=new Set(),out=[];
  for(const g of rows){if(!g||!finite(g.id)||seen.has(String(g.id))||!finite(g.homeTeamId)||!finite(g.awayTeamId)||g.homeTeamId===g.awayTeamId||!g.homeTeam||!g.awayTeam||!day(g.startDate)||g.startTimeTbd===true||!["final","scheduled"].includes(g.status))continue;
    if(g.status==="final"&&(!finite(g.homePoints)||!finite(g.awayPoints)||g.homePoints<0||g.awayPoints<0||g.homePoints===g.awayPoints))continue;
    // Non-Division-I opponents without a conference are not included in this fit.
    if(!g.homeConference||!g.awayConference)continue;
    const box=pairs.get(String(g.id));const usable=box&&box.home===String(g.homeTeamId)&&box.away===String(g.awayTeamId);
    const ot=Array.isArray(g.homePeriodPoints)&&g.homePeriodPoints.length>2;
    const regHome=ot?g.homePeriodPoints.slice(0,2).reduce((a,b)=>a+b,0):g.homePoints;
    const regAway=ot&&Array.isArray(g.awayPeriodPoints)?g.awayPeriodPoints.slice(0,2).reduce((a,b)=>a+b,0):g.awayPoints;
    seen.add(String(g.id));out.push({id:String(g.id),season:Number(g.season),tip:g.startDate,day:day(g.startDate),home:String(g.homeTeamId),away:String(g.awayTeamId),homeName:g.homeTeam,awayName:g.awayTeam,neutral:typeof g.neutralSite==="boolean"?g.neutralSite:null,status:g.status,hs:g.homePoints,as:g.awayPoints,regHome,regAway,ot,poss:usable?box.p:null,pace:usable?box.p*40/box.m:null,minutes:usable?box.m:null});
  }return out.sort((a,b)=>Date.parse(a.tip)-Date.parse(b.tip));
}
// Fit offense/defense by regularized alternating least squares. Home effect is
// a fixed, explicit three-point differential; all results before as-of ET day.
function fit(games,asOf,mode="poss"){
  const set=games.filter(g=>g.status==="final"&&g.day<asOf&&g.neutral!==null&&(!g.ot||mode==="poss")&&(mode!=="poss"||(finite(g.poss)&&finite(g.pace)&&g.poss>0&&g.pace>0)));
  if(!set.length)return null;
  const by=new Map(), obs=[], weight=g=>Math.exp(-Math.max(0,(Date.parse(asOf)-Date.parse(g.day))/DAY)/65);
  let wTotal=0,yTotal=0,pTotal=0;
  for(const g of set){const w=weight(g),scale=mode==="poss"?100/g.poss:1;const h=HOME*(g.neutral?0:0.5)*scale;
    const home=g.hs*scale-h,away=g.as*scale+h;
    for(const [t,o,y] of [[g.home,g.away,home],[g.away,g.home,away]]){if(!by.has(t))by.set(t,{id:t,n:0,off:0,def:0,pace:0,pw:0,opps:[],last:""});const r=by.get(t);r.n++;r.opps.push(o);r.last=g.day>r.last?g.day:r.last;if(mode==="poss"){r.pace+=w*g.pace;r.pw+=w;}obs.push({t,o,y,w});wTotal+=w;yTotal+=w*y;}
    if(mode==="poss")pTotal+=2*w*g.pace;
  }
  const mean=yTotal/wTotal,pace=mode==="poss"?pTotal/wTotal:null;
  // Additive opponent adjustment. Defense represents points allowed above mean.
  for(let k=0;k<24;k++){const oSum=new Map(),dSum=new Map(),ow=new Map(),dw=new Map();
    for(const x of obs){const a=by.get(x.t),b=by.get(x.o);oSum.set(x.t,(oSum.get(x.t)||0)+x.w*(x.y-mean-b.def));ow.set(x.t,(ow.get(x.t)||0)+x.w);}
    for(const [t,r] of by)r.off=(oSum.get(t)||0)/(RIDGE+(ow.get(t)||0));
    for(const x of obs){const a=by.get(x.t);dSum.set(x.o,(dSum.get(x.o)||0)+x.w*(x.y-mean-a.off));dw.set(x.o,(dw.get(x.o)||0)+x.w);}
    for(const [t,r] of by)r.def=(dSum.get(t)||0)/(RIDGE+(dw.get(t)||0));
  }
  return {mode,mean,pace,by,n:set.length,asOf};
}
function model(games,asOf){return {poss:fit(games,asOf,"poss"),score:fit(games,asOf,"score")}}
function projected(g,models){
  if(g.neutral===null)return null;
  let m=models.poss,a=m?.by.get(g.away),h=m?.by.get(g.home);
  if(!a||!h||Math.min(a.n,h.n)<MIN){m=models.score;a=m?.by.get(g.away);h=m?.by.get(g.home);}
  if(!m||!a||!h||Math.min(a.n,h.n)<MIN)return null;
  const pace=m.mode==="poss"?((a.pace+RIDGE*m.pace)/(a.pw+RIDGE)+(h.pace+RIDGE*m.pace)/(h.pw+RIDGE))/2:null;
  const scale=pace===null?1:pace/100, homeAdv=g.neutral?0:HOME;
  const ap=(m.mean+a.off+h.def)*scale-homeAdv/2,hp=(m.mean+h.off+a.def)*scale+homeAdv/2;
  const detail=x=>({games:x.n,off:round(m.mean+x.off),def:round(m.mean+x.def),net:round(x.off-x.def),sos:round(x.opps.reduce((s,o)=>{const z=m.by.get(o);return s+(z?z.off-z.def:0)},0)/x.opps.length),lastGame:x.last});
  if(![ap,hp].every(x=>Number.isFinite(x)&&x>20&&x<150))return null;
  return {mode:m.mode,away:round(ap),home:round(hp),margin:round(hp-ap),total:round(ap+hp),pace:pace===null?null:round(pace),homeAdv,awayRating:detail(a),homeRating:detail(h),trainingGames:m.n,leagueMean:round(m.mean)};
}
function backtest(games,asOf,days=30){
  const eligible=games.filter(g=>g.status==="final"&&g.day<asOf&&Date.parse(asOf)-Date.parse(g.day)<=days*DAY&&g.neutral!==null);
  const groups=new Map();for(const g of eligible){if(!groups.has(g.day))groups.set(g.day,[]);groups.get(g.day).push(g)}
  const agg={n:0,marginError:0,totalError:0,winnerCorrect:0,winnerN:0,poss:0,score:0,eligible:eligible.length,excluded:0};
  for(const [d,rows] of groups){const m=model(games,d);for(const g of rows){const p=projected(g,m);if(!p)continue;agg.n++;agg[p.mode]++;agg.marginError+=Math.abs(p.margin-(g.hs-g.as));agg.totalError+=Math.abs(p.total-(g.hs+g.as));if(p.margin!==0){agg.winnerN++;if(Math.sign(p.margin)===Math.sign(g.hs-g.as))agg.winnerCorrect++;}}}
  agg.excluded=agg.eligible-agg.n;return {n:agg.n,eligible:agg.eligible,excluded:agg.excluded,poss:agg.poss,score:agg.score,marginMAE:agg.n?round(agg.marginError/agg.n):null,totalMAE:agg.n?round(agg.totalError/agg.n):null,winnerAccuracy:agg.winnerN?round(100*agg.winnerCorrect/agg.winnerN):null,winnerN:agg.winnerN,days,method:"Eastern-day walk-forward replay; corrected historical results, not timestamped prospective evidence"};
}
function build(rows,boxes,now=new Date()){
  const asOf=day(now),ss=season(now),games=rawGames(rows,boxes).filter(g=>g.season===ss),m=model(games,asOf),forecasts=[];
  for(const g of games){if(g.status!=="scheduled"||Date.parse(g.tip)<=+new Date(now)||Date.parse(g.tip)>+new Date(now)+4*DAY)continue;const p=projected(g,m);forecasts.push({id:g.id,awayName:g.awayName,homeName:g.homeName,tip:g.tip,neutral:g.neutral,projection:p});}
  return {version:VERSION,generatedAt:new Date(now).toISOString(),asOf,season:ss,source:"CollegeBasketballData.com",trainingGames:m.score?.n||0,possGames:m.poss?.n||0,backtest:backtest(games,asOf),forecasts};
}
// Explicit cross-provider aliases confirmed against the live slate. Never
// expand every "St" to State (it also means Saint); aliases do not fuzzy-match.
const TEAM_ALIASES=new Map([
  ["east tennessee state","east tennessee state"],
  ["east tennessee st buccaneers","east tennessee state"],
  ["east tennessee state buccaneers","east tennessee state"],
  ["east tennessee st","east tennessee state"],
  ["etsu","east tennessee state"],
  ["etsu buccaneers","east tennessee state"],
  ["mercer","mercer"],
  ["mercer bears","mercer"],
  ["duke","duke"],
  ["duke blue devils","duke"],
  ["georgia tech","georgia tech"],
  ["georgia tech yellow jackets","georgia tech"],
  ["vcu", "vcu"],
  ["vcu rams", "vcu"],
  ["va commonwealth", "vcu"],
  ["va commonwealth rams", "vcu"],
  ["virginia commonwealth", "vcu"],
  ["virginia commonwealth rams", "vcu"],
  ["little rock", "little rock"],
  ["little rock trojans", "little rock"],
  ["arkansas lr", "little rock"],
  ["arkansas little rock", "little rock"],
  ["arkansas little rock trojans", "little rock"],
  ["ualr", "little rock"],
  ["morehead state", "morehead state"],
  ["morehead state eagles", "morehead state"],
  ["morehead st", "morehead state"],
  ["morehead st eagles", "morehead state"],
  ["ut martin", "ut martin"],
  ["ut martin skyhawks", "ut martin"],
  ["tenn martin", "ut martin"],
  ["tenn martin skyhawks", "ut martin"],
  ["tennessee martin", "ut martin"],
  ["tennessee martin skyhawks", "ut martin"],
  ["tennessee at martin", "ut martin"],
  ["siu edwardsville", "siu edwardsville"],
  ["siu edwardsville cougars", "siu edwardsville"],
  ["southern illinois edwardsville", "siu edwardsville"],
  ["southern illinois edwardsville cougars", "siu edwardsville"],
  ["st bonaventure", "st bonaventure"],
  ["st bonaventure bonnies", "st bonaventure"],
  ["saint bonaventure", "st bonaventure"],
  ["saint bonaventure bonnies", "st bonaventure"],
]);
// Exact names or one-sided school + mascot prefix. Both sides and tip must match;
// more than one candidate means no automatic match. No fuzzy substring guessing.
function compatible(a,b){const x=name(a),y=name(b);if(!x||!y)return false;if(x===y)return true;const ax=TEAM_ALIASES.get(x),ay=TEAM_ALIASES.get(y);if(ax||ay)return (ax||x)===(ay||y);const short=x.length<y.length?x:y,long=x.length<y.length?y:x;if(!long.startsWith(short+" "))return false;
 const suffix=long.slice(short.length+1).split(" ")[0];return !["state","st","saint","oh","ohio","fl","florida","nc","north","south","tech","am","a","university","college","christian","international","western","eastern","central"].includes(suffix);
}
function match(snapshot,g,now=Date.now()){
  if(!snapshot||snapshot.version!==VERSION||!Array.isArray(snapshot.forecasts)||!finite(Date.parse(snapshot.generatedAt))||now-Date.parse(snapshot.generatedAt)>MAX_AGE||Date.parse(snapshot.generatedAt)>now+60000||Date.parse(g.kickoff)<=now+5*60000)return {state:"UNAVAILABLE"};
  const hits=snapshot.forecasts.filter(f=>Math.abs(Date.parse(f.tip)-Date.parse(g.kickoff))<=90*60000&&compatible(f.awayName,g.away)&&compatible(f.homeName,g.home));
  if(hits.length!==1)return {state:hits.length?"AMBIGUOUS":"UNMATCHED"};
  const f=hits[0];if(!f.projection)return {state:"INSUFFICIENT"};
  if(![f.projection.away,f.projection.home,f.projection.margin,f.projection.total].every(finite))return {state:"INVALID"};
  return {state:"RESEARCH",forecast:f};
}
function searchNames(g,query){
 const q=name(query);if(!q)return true;
 const labels=[g.away,g.home,g.modelAway,g.modelHome].filter(Boolean).map(name);
 for(const label of [...labels]){const canonical=TEAM_ALIASES.get(label);if(canonical)for(const [alias,school] of TEAM_ALIASES)if(canonical===school)labels.push(alias);}
 return q.split(" ").every(word=>labels.some(label=>label.includes(word)));
}
function marketDifference(f,g){const p=f.projection;let modelLine=null;if(compatible(g.recommendedTeam,g.home)&&!compatible(g.recommendedTeam,g.away))modelLine=-p.margin;else if(compatible(g.recommendedTeam,g.away)&&!compatible(g.recommendedTeam,g.home))modelLine=p.margin;return modelLine!==null&&finite(g.betmgmLine)?{modelLine:round(modelLine),edge:round(Number(g.betmgmLine)-modelLine)}:null;}
return {VERSION,MAX_AGE,day,season,rawGames,fit,model,projected,backtest,build,match,marketDifference,compatible,searchNames};
});
