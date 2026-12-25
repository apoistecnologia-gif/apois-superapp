// BHO1243: run against two composed web bundles and LOCAL HML with valid TLS.
// Requires installed Playwright/Chromium and isolated synthetic storage-state files.
// Does not run automatically on PR, generate native packages or contact production.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

assert.equal(process.env.APOIS_DISPOSABLE_HML,'1');
const hml='https://cartografia-hml.apoisbrasil.com.br';
const fixture=JSON.parse(readFileSync(process.env.APOIS_BROWSER_FIXTURE,'utf8'));
for(const u of [fixture.paxUrl,fixture.driverUrl]){
  const url=new URL(u);assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.ok(url.port&&!url.username&&!url.password);
}
assert.ok(fixture.query&&fixture.label&&fixture.paxState&&fixture.driverState);
// Refuse unknown session-state files and non-HML tokens before opening Chromium.
for(const f of [fixture.paxState,fixture.driverState]){
  const state=JSON.parse(readFileSync(f,'utf8'));
  const tokens=[];
  function find(v){if(v&&typeof v==='object'){
    for(const [k,x] of Object.entries(v)){if(k==='access_token'&&typeof x==='string')tokens.push(x);else find(x);}
  }else if(typeof v==='string'&&v.startsWith('{')){try{find(JSON.parse(v))}catch{}}}
  find(state);
  assert.ok(tokens.length,'Missing synthetic auth in storage state');
  for(const token of tokens){
    const c=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
    assert.equal(c.iss,hml+'/auth/v1');assert.ok(c.email?.endsWith('@example.invalid'),'Synthetic session only');
  }
}
const browser=await chromium.launch({headless:true,args:[
  '--host-resolver-rules=MAP cartografia-hml.apoisbrasil.com.br 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
  '--disable-background-networking','--no-proxy-server'
]});
const ids=new Set();
const requests=[],driverRows=[],driverPayloads=[];
let holdReverse=false, releaseReverse;
const reverseWait=()=>new Promise(resolve=>{releaseReverse=resolve;});
let reverseBarrier=null;
function allowed(u){
  const url=new URL(u);
  return url.origin===hml || (['http:','ws:'].includes(url.protocol)&&url.hostname==='127.0.0.1');
}
async function context(state,role){
  const c=await browser.newContext({storageState:state,viewport:{width:390,height:844},isMobile:true,hasTouch:true,geolocation:{latitude:-9.3891,longitude:-40.5031},permissions:['geolocation'],ignoreHTTPSErrors:false,serviceWorkers:'block'});
  // Fail before navigation if this Playwright lacks WebSocket interception.
  await c.routeWebSocket('**/*', ws=>{
    const u=new URL(ws.url());
    if((u.protocol==='wss:'&&u.hostname==='cartografia-hml.apoisbrasil.com.br'&&(!u.port||u.port==='443'))||(u.protocol==='ws:'&&u.hostname==='127.0.0.1'))ws.connectToServer();
    else ws.close();
  });
  await c.route('**/*',async route=>{
    if(!allowed(route.request().url()))return route.abort();
    if(role==='passenger'&&holdReverse&&new URL(route.request().url()).pathname.includes('/reverse')){
      await Promise.race([reverseBarrier,new Promise(r=>setTimeout(r,20000))]);
    }
    await route.continue();
  });
  const p=await c.newPage();p.setDefaultTimeout(20000);
  p.on('request',r=>{
    if(role==='passenger'&&r.method()==='POST'&&/\/request-ride(?:-navigation-hml)?$/.test(new URL(r.url()).pathname)){
      try{let b=r.postDataJSON();if(['create','navigation_create'].includes(b.action))requests.push(b);}catch{}
    }
  });
  if(role==='driver')p.on('response',async r=>{
    try{
      if(new URL(r.url()).origin!==hml||!r.headers()['content-type']?.includes('json'))return;
      const data=await r.json();driverPayloads.push(data);
      const visit=v=>{if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object'){
        if(v.id&&v.destination_lat!=null&&v.destination_lng!=null)driverRows.push(v);
        Object.values(v).forEach(visit);
      }};visit(data);
    }catch{}
  });
  return {c,p};
}
async function press(p,name){
  const b=p.getByRole('button',{name}).first();
  await b.waitFor({state:'visible'});await b.scrollIntoViewIfNeeded();
  assert.ok(await b.isEnabled(),'Disabled critical action '+name);
  const slider=await b.evaluate(e=>!!e.closest('[data-apois-slide-action]'));
  if(!slider){await b.click();return;}
  const box=await b.boundingBox();assert.ok(box);
  const travel=await b.evaluate(e=>Math.max(1,e.closest('[data-apois-slide-action]').firstElementChild.getBoundingClientRect().width-54));
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();
  await p.mouse.move(box.x+box.width/2+travel,box.y+box.height/2,{steps:12});await p.mouse.up();
}
async function poll(fn,label,timeout=20000){
  const end=Date.now()+timeout;
  while(Date.now()<end){const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,200));}
  throw Error(label);
}
function leaks(v,pin){
  if(Array.isArray(v))return v.some(x=>leaks(x,pin));
  if(v&&typeof v==='object')return Object.entries(v).some(([k,x])=>/^(?:security_code|pin|passenger_pin)$/i.test(k)&&String(x)===pin||leaks(x,pin));
  return false;
}
try{
  const {p:pax}=await context(fixture.paxState,'passenger');
  const {p:driver}=await context(fixture.driverState,'driver');
  await Promise.all([pax.goto(fixture.paxUrl),driver.goto(fixture.driverUrl)]);
  for(let i=0;i<2;i++){
    await press(pax,/digite seu destino/i);
    const input=pax.getByPlaceholder(/para onde vamos|onde parar/i);
    assert.equal(await input.count(),1,'Only one destination input');
    await input.fill(fixture.query);
    holdReverse=true;reverseBarrier=reverseWait();
    await press(pax,new RegExp(fixture.label.replace(/[.*+?^$()|[\]\\]/g,'\\$&'),'i'));
    try{
      const confirm=pax.getByRole('button',{name:/^confirmar destino$/i}).first();
      await confirm.waitFor({state:'visible'});
      await poll(async()=>confirm.isEnabled(),'Confirm destination blocked by reverse geocoding',12000);
      await press(pax,/^confirmar destino$/i);
    }finally{holdReverse=false;releaseReverse?.();}
    await press(pax,/solicitar corrida|confirmar carro/i);
    await press(pax,/confirmar pontos e consultar preço/i);
    // UI must visibly show cash; actual outgoing request must be cash.
    await pax.getByText(/dinheiro/i).first().waitFor({state:'visible'});
    await press(pax,/confirmar corrida por/i);
    await press(driver,/aceitar corrida/i);
    const req=await poll(()=>requests[i],'Missing actual passenger create request');
    assert.equal(req.payment_method,'cash');
    const expected=req.destination;
    const row=await poll(()=>driverRows.find(r=>!ids.has(r.id)&&Number(r.destination_lat)===Number(expected.lat??expected.latitude)&&Number(r.destination_lng)===Number(expected.lng??expected.longitude)),'Driver lost confirmed destination');
    assert.ok(row.id);ids.add(row.id);
    await driver.getByText(/indo ao passageiro/i).first().waitFor({state:'visible'});
    // Fixture driver starts at boarding point; this action must be available before PIN.
    await press(driver,/digitar PIN e iniciar corrida/i);
    const pin=await poll(()=>pax.evaluate(()=>{
      const h=[...document.querySelectorAll('p,span,h2,h3,h4')].find(e=>/^pin de segurança$/i.test(e.innerText.trim())&&e.getClientRects().length);
      let p=h?.parentElement;
      for(let i=0;i<4&&p;i++,p=p.parentElement){const digits=[...p.querySelectorAll('span,div')].filter(e=>!e.childElementCount&&e.getClientRects().length&&/^\d$/.test(e.innerText.trim())).map(e=>e.innerText.trim());if(digits.length===4)return digits.join('');}
      return null;
    }),'Passenger PIN not displayed');
    assert.match(pin,/^\d{4}$/);
    assert.ok(!driverPayloads.some(x=>leaks(x,pin)),'PIN leaked to driver response');
    await driver.locator('input[data-apois-qa236-pin],input[aria-label="PIN de 4 dígitos"]').first().fill(pin);
    await press(driver,/confirmar PIN e iniciar corrida/i);
    await press(driver,/finalizar corrida/i);
    const confirm=driver.getByRole('button',{name:/confirmar finalização|confirmar encerramento/i}).first();
    if(await confirm.isVisible())await confirm.click();
    await pax.getByText(/finalizada|concluída|avali/i).first().waitFor({state:'visible'});
    assert.ok(!driverPayloads.some(x=>leaks(x,pin)),'PIN leaked after finish');
    if(i===0){
      await Promise.all([pax.goto(fixture.paxUrl),driver.goto(fixture.driverUrl)]);
    }
  }
  assert.equal(ids.size,2);
  console.log('BHO1243_TWO_CRITICAL_BROWSER_RIDES_OK');
}finally{releaseReverse?.();await browser.close();}
