// Node 24, offline. Compose the public modal over an in-memory route and a
// synthetic full-screen stylesheet. Never read a driver account or call an API.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {patchDriverConfirmationBho297} from '../apply-driver-confirmation-bho297.candidate.mjs';
import {patchEarlyFinish} from './driver-early-finish.mjs';

const full = 'dialog[data-apois-driver-confirmation][open]';
const original = patchDriverConfirmationBho297(`
// APOIS_BHO964_DRIVER
function DriverGuidanceBanner() {}
function askDriverEarlyFinish(ride:RideRow,message:string):"early_requested"|null{
  if(activeRef.current?.id!==ride.id||activeRef.current?.status!=="em_viagem")return null;
  const confirmed=window.confirm(message+" O passageiro solicitou desembarque neste local? Pare em um local seguro. Confirmar encerra a corrida; Cancelar mantém a viagem ativa.");
  return confirmed&&activeRef.current?.id===ride.id&&activeRef.current?.status==="em_viagem"?"early_requested":null;
}
function confirmDriverFinish(ride:RideRow):DriverFinishIntent|null{ return null; }
async function syntheticStop(){
  if(!window.confirm("Você já parou em segurança e o passageiro concluiu esta parada?"))return;
}
async function syntheticFinish(ride:RideRow){
  const finishIntent=confirmDriverFinish(active);
  const exceptional=askDriverEarlyFinish(ride,"server");
  if(!window.confirm("Cancelar esta corrida?"))return;
}
// onConfirm={handleComplete}
`, '');
original.route += `
async function syntheticAlternatives(ride:RideRow){
  if(!stopsDone)return await askDriverEarlyFinish(ride,"stops");
  if(!positionConfirmed)return await askDriverEarlyFinish(ride,"gps");
  return await confirmMotoristaAction("Finalização pendente","Repetir?","Repetir operação","Voltar");
}`;
original.css += `
/* APOIS_BHO826_NOTICES */
.notice{position:relative}
body:has(${full}) #map,body:has(${full}) #map > *{visibility:hidden!important;pointer-events:none!important}
${full}{width:100%!important;height:100dvh!important;border-radius:0!important}
${full}::backdrop{background:white!important}
/* APOIS_BHO964_SAFE_AREAS */
.other{display:block}
`;
export const sample = patchEarlyFinish(original.route, original.css);

test('composes once, preserving general dialogs, handlers and completion guards',()=>{
  assert.deepEqual(patchEarlyFinish(sample.route,sample.css),sample);
  assert.equal(sample.route.slice(sample.route.indexOf('return confirmed&&')),
               original.route.slice(original.route.indexOf('return confirmed&&')));
  assert.equal(sample.route.slice(sample.route.indexOf('let settled=false'),sample.route.indexOf('function DriverGuidanceBanner')),
               original.route.slice(original.route.indexOf('let settled=false'),original.route.indexOf('function DriverGuidanceBanner')));
  assert.ok(sample.css.startsWith(original.css.replaceAll(full,`${full}:where(:not([data-apois-early-finish]))`)));
  for (const token of ['env(safe-area-inset-top)','env(safe-area-inset-bottom)','100dvh','height:fit-content','min-height:48px',
    'button:focus-visible','prefers-color-scheme:dark','overflow:auto','overflow-wrap:anywhere']) assert.ok(sample.css.includes(token),token);
});

test('rejects partial, repeated, missing and out-of-order inputs',()=>{
  for(const [r,c] of [
    [original.route,sample.css],[sample.route,original.css],[original.route+original.route,original.css],
    [sample.route.replace('Manter viagem','Voltar'),sample.css],
    [sample.route,sample.css.replace('min-height:48px; padding:12px','padding:12px')],
    [original.route.replace('APOIS_BHO964_DRIVER',''),original.css],
    [original.route.replace('decline.focus();',''),original.css],
    [original.route.replace('await askDriverEarlyFinish','await somethingElse'),original.css],
    [original.route,original.css.replace('body:has(','body:not(')],
    [original.route,original.css.replace('APOIS_BHO964_SAFE_AREAS','')],
    [original.route,original.css+full+'{}']
  ]) assert.throws(()=>patchEarlyFinish(r,c),/early finish/);
});

function setup({mode='auto',failOpen=false}={}) {
  const window=new EventTarget(), activeRef={current:{id:'a',status:'em_viagem'}};
  const doc={body:{append(el){doc.modal=el;}},querySelector(){return doc.modal;}};
  window.localStorage={getItem(key){
    assert.equal(key,'apois.maps.appearance.v1');
    if(mode==='unavailable') throw Error('unavailable');
    return mode;
  }};
  doc.createElement=tag=>new class extends EventTarget {
    tag=tag; children=[]; attributes={};
    setAttribute(k,v){this.attributes[k]=v;}
    append(...elements){this.children.push(...elements);}
    showModal(){if(failOpen)throw Error('unavailable');this.open=true;}
    focus(){doc.active=this;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
    remove(){doc.modal=null;}
    click(){this.dispatchEvent(new Event('click'));}
  }();
  const api=runInNewContext(stripTypeScriptTypes(sample.route)+'\n;({askDriverEarlyFinish,confirmMotoristaAction})',
    {window,document:doc,activeRef},{timeout:1000});
  const ask=(reason='Posição não confirmada.')=>api.askDriverEarlyFinish({id:'a'},reason);
  return {doc,window,activeRef,ask,confirm:api.confirmMotoristaAction};
}

test('displays the actual reason as text; only affirmative action can request early finish',async()=>{
  const {ask,doc}=setup();
  const pending=ask('<no HTML>');
  const [title,body,actions]=doc.modal.children;
  assert.equal(title.textContent,'Encerrar a corrida aqui?');
  assert.equal(body.textContent,'<no HTML>');
  // BHO318 must find the real, visible question in the web and packaged JS.
  const question='O passageiro solicitou desembarque neste local?';
  assert.equal(body.children[0].textContent,question+' Só encerre com o veículo parado em segurança.');
  assert.equal(sample.route.split(question).length,2);
  assert.equal(doc.modal.attributes['aria-labelledby'],title.id);
  assert.equal(doc.modal.attributes['aria-describedby'],body.id);
  const [decline,accept]=actions.children;
  assert.equal(doc.active,decline);
  assert.equal(decline.textContent,'Manter viagem');
  assert.equal(accept.textContent,'Encerrar corrida');
  assert.equal(await ask(),null);
  accept.click(); accept.click();
  assert.equal(await pending,'early_requested');
  assert.equal(doc.modal,null);
});

test('decline, close, cancel, pagehide, changed trip/status and failed showModal never confirm',async()=>{
  for(const path of ['decline','close','cancel','pagehide','changed','completed','unavailable']){
    const {ask,doc,window,activeRef}=setup({failOpen:path==='unavailable'});
    const result=ask(), modal=doc.modal;
    if(modal){
      const [decline,accept]=modal.children[2].children;
      if(path==='decline')decline.click();
      if(path==='close')modal.close();
      if(path==='cancel')modal.dispatchEvent(new Event('cancel',{cancelable:true}));
      if(path==='pagehide')window.dispatchEvent(new Event('pagehide'));
      if(path==='changed')activeRef.current.id='b';
      if(path==='completed')activeRef.current.status='concluida';
      accept.click();
    }
    assert.equal(await result,null,path);
    assert.equal(doc.modal,null,path);
  }
});

test('honors the map theme and falls back to device without a preference',async()=>{
  for(const [mode,theme] of [['night','night'],['classic','day'],['drive','day'],['rural','day'],['auto','auto'],['unavailable','auto'],['other','auto']]){
    const {ask,doc}=setup({mode});
    const done=ask();
    assert.equal(doc.modal.attributes['data-apois-early-finish'],theme);
    doc.modal.close();
    assert.equal(await done,null);
  }
});

test('stop, cancellation and retry dialogs do not inherit the early-finish treatment',async()=>{
  const {confirm,doc}=setup();
  for(const name of ['Confirmar parada','Cancelar corrida?','Finalização pendente']){
    const done=confirm(name,'Mensagem','Confirmar','Voltar');
    assert.equal(doc.modal.attributes['data-apois-early-finish'],undefined);
    assert.equal(doc.modal.children[1].children.length,0);
    doc.modal.close();
    assert.equal(await done,false);
  }
});
