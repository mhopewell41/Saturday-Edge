const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
const server=http.createServer((req,res)=>{const file=path.join(__dirname,'..',new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));try{res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end('missing')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
try{
const page=await browser.newPage({serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));const stamp=()=>new Date().toISOString();
let cbbStatus=200,line=3.5,cbbCalls=0;
const game=()=>({id:'fixture',away:'Tennessee',home:'Kentucky',recommendedTeam:'Tennessee',kickoff:new Date(Date.now()+3600000).toISOString(),betmgmLine:line,betmgmPrice:-110,marketValue:1,consensusLine:line-1,consensusBookCount:6,betmgmLastUpdate:stamp()});
await page.route('https://**/*',async route=>{
 const u=route.request().url();if(u.includes('cdn.jsdelivr.net'))return route.fulfill({status:200,contentType:'application/javascript',body:''});
 if(u.includes('edgehope-cbb')){cbbCalls++;return route.fulfill({status:cbbStatus,headers:{'access-control-allow-origin':'*'},json:cbbStatus===200?{generatedAt:stamp(),modelVersion:'fixture market lab',games:[game()]}:{error:'gone'}})}
 return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{generatedAt:stamp(),games:[]}});
});
await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>document.getElementById('statusText').textContent.includes('Live board'));
await page.locator('#cbbViewBtn').click();await page.locator('#cbbBoard .cbb-game-card').waitFor();await page.locator('#cbbBoard .bet').click();await page.locator('#betForm').evaluate(f=>f.requestSubmit());await page.waitForFunction(()=>!document.getElementById('betDialog').open);
const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('se-bets')));assert.equal(stored[0].originalReceipt.line,3.5);assert.equal(stored[0].originalReceipt.modelKind,'MARKET_ONLY');
line=5.5;await page.locator('#cbbRefreshBtn').click();await page.waitForFunction(()=>document.getElementById('cbbBoard').textContent.includes('+5.5'));assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('se-bets'))[0].originalReceipt.line),3.5);
assert.match(await page.locator('#betsTableWrap').textContent(),/Latest \+5\.5/);
cbbStatus=410;await page.locator('#cbbRefreshBtn').click();await page.waitForFunction(()=>document.getElementById('cbbStatus').textContent.includes('410'));assert.equal(await page.locator('#cbbBoard .cbb-game-card').count(),0);const before=cbbCalls;await page.locator('#cbbRefreshBtn').click();await page.waitForTimeout(100);assert.equal(cbbCalls,before);
assert.deepEqual(errors,[]);console.log('Browser smoke passed: launch, CBB tab, receipt capture, changed quote, 410, no retry, no uncaught errors.');
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
