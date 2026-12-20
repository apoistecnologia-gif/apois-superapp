// Node 24, no browser download or live driver session needed.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {patchMapSpace} from './driver-map-space.mjs';

// Only the input contracts, not a copy of the private safety implementation.
const route = `// APOIS_BHO964_DRIVER
  <main data-apois-driver-main-map-owner="true" data-apois-driver-clear-parent="v1" data-apois-fullscreen-navigation="true">
    <div data-apois-navigation-map-layer="true" />
    <div data-apois-driver-navigation-safety="v1"><SafetyCard key={active.id} role="driver" compactNavigation /></div>
    <button aria-label="Centralizar mapa" />
    <div data-apois-qa221-pickup-hud="true" />
    <div data-apois-qa221-trip-hud="true" />
    <div data-apois-navigation-floating-controls="true" />
    <div data-apois-navigation-floating-controls="true" />
  </main>`;
const card = `<section data-apois-safety-collapsed={collapsed}>
  <div><button aria-expanded={safetyExpanded}><span>Segurança APOIS</span><ChevronRight/></button></div>
  <div>
    <button aria-label="Abrir opções de emergência SOS" onClick={()=>{shareEpoch964.current++; setSharing(false); setSosOpen(true);}}>SOS</button>
    <button onClick={handleShare}>Compartilhar</button><button onClick={()=>setReportOpen(true);}>Reportar</button>
  </div>
  <p role="alert"/><Link to={contactsHref}/>
</section>`;
const css = '/* APOIS_BHO818_CLEAR_PARENT APOIS_BHO953_COLLAPSED_NAV_SAFETY APOIS_BHO886_SONNER_REGION APOIS_BHO964_SAFE_AREAS */';
export const sample = patchMapSpace(route,card,css);

test('one compact caption, unchanged callbacks, exact reapplication',()=>{
  const short = '<span data-apois-protection-short="true" style={{display:"none"}}>Proteção</span>';
  assert.equal(sample.card.split(short).length,2);
  assert.equal(sample.card.replace(short,''),card);
  assert.ok(sample.css.startsWith(css));
  assert.deepEqual(patchMapSpace(route,sample.card,sample.css),sample);
});

test('layout requires a collapsed active navigation with map controls, never an offer, rating or PIN',()=>{
  const c=sample.css.slice(css.length);
  for(const token of ['[data-apois-driver-main-map-owner]','[data-apois-fullscreen-navigation="true"]',
    '[data-apois-safety-collapsed=true]', '[data-apois-qa221-pickup-hud]', '[data-apois-qa221-trip-hud]',
    '[data-apois-driver-inline-pin]', '[data-apois-arrived-pin-reopen]', '[data-apois-driver-offer-card-v2]',
    '[data-apois-driver-rating-compact-v1]'])assert.ok(c.includes(token),token);
  assert.doesNotMatch(c,/position:\s*(fixed|absolute|sticky)|visibility:|[.]maplibregl|:disabled|::backdrop|\bdialog\b/);
  const hide=c.split('\n').filter(l=>l.includes('display:none'));
  assert.equal(hide.length,1);
  assert.ok(hide[0].includes('button[aria-expanded=false] > span:first-child'));
});

test('no SOS or recenter overlap with the map and no duplicate top inset during notices',()=>{
  const c=sample.css.slice(css.length);
  assert.match(c,/navigation-map-layer\] \{ grid-area:3 \/ 1 \/ 4 \/ -1/);
  assert.match(c,/navigation-safety="v1"\] \{\s*grid-area:4 \/ 1 \/ 5 \/ 2/);
  assert.match(c,/Centralizar mapa"\] \{\s*grid-area:4 \/ 2 \/ 5 \/ 3/);
  assert.match(c,/button:first-child \{ min-height:48px!important; min-width:76px/);
  assert.match(c,/body:has\(\[data-sonner-toaster\] \[data-sonner-toast\]\).*padding-top:0!important/);
  const landscape=c.slice(c.indexOf('@media (orientation:landscape)'));
  assert.match(landscape,/navigation-map-layer\] \{ grid-area:1 \/ 1 \/ -1 \/ 2/);
  assert.match(landscape,/navigation-safety="v1"\] \{ grid-area:3 \/ 2 \/ 4 \/ 3/);
  assert.match(landscape,/Centralizar mapa"\] \{ grid-area:3 \/ 3 \/ 4 \/ 4/);
});

test('fails closed on incomplete or drifted composition',()=>{
  for (const args of [
    [route,card,sample.css], [route,sample.card,css], [route,card+card,css],
    [route,card.replace('setSosOpen(true);',''),css],
    [route,card.replace('aria-expanded','aria-selected'),css],
    [route,card.replace('to={contactsHref}',''),css],
    [route,card.replace('role="alert"',''),css],
    [route,card,css.replace('APOIS_BHO964_SAFE_AREAS','')],
    [route.replace('Centralizar mapa','Deslocar'),card,css],
    [route.replace('data-apois-qa221-trip-hud',''),card,css],
    [route.replace('data-apois-navigation-floating-controls',''),card,css],
    [route,sample.card,sample.css.replace('min-width:76px','min-width:2px')]
  ])assert.throws(()=>patchMapSpace(...args),/map space/);
});
