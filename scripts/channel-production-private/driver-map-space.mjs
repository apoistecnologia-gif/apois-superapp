// Presentation only, after the private driver's safety and reliability passes.
// Preserve the same mounted map, safety card, SOS button and recenter callback.
import assert from 'node:assert/strict';
import {lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const marker = 'data-apois-protection-short';
const originalTitle = '>Segurança APOIS</span><ChevronRight';
const compactTitle = `>Segurança APOIS</span><span ${marker}="true" style={{display:"none"}}>Proteção</span><ChevronRight`;
const map = '[data-apois-navigation-map-layer]';
const hud = ':is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud])';
const controls = '[data-apois-navigation-floating-controls]';
const recenter = 'button[aria-label="Centralizar mapa"]';
const safety = '[data-apois-driver-navigation-safety="v1"]';
const compact = 'section[data-apois-safety-compact=true][data-apois-safety-collapsed=true]';
const queue = '[data-apois-driver-clear-queued-notice]';
const except = ':is([data-apois-driver-inline-pin],[data-apois-arrived-pin-reopen],[data-apois-driver-offer-card-v2],[data-apois-driver-rating-compact-v1])';
// Only change the normal navigation layout. On expansion the original card,
// keyboard order, alerts, contacts, disclosures and sharing remain in flow.
const owner = '[data-apois-driver-main-map-owner][data-apois-driver-clear-parent="v1"][data-apois-fullscreen-navigation="true"]';
const active = `${owner}:has(> ${safety} > ${compact}):has(> ${hud}):has(> ${recenter}):has(> ${controls}):not(:has(> ${except}))`;
const tool = `${active} > ${safety} > ${compact}`;
const toggle = `${tool} > div:first-child button[aria-expanded=false]`;
const sos = `${tool} > div:nth-child(2) > button:first-child`;
const rules = `
/* APOIS_DRIVER_MAP_SPACE: no absolute tools on the interactive map. */
${active} {
  --apois-center-space:max(68px,calc(env(safe-area-inset-right,0px) + 60px));
  display:grid!important; grid-template-columns:minmax(0,1fr) var(--apois-center-space)!important;
  grid-template-rows:auto auto minmax(180px,1fr) auto auto!important;
  align-items:stretch!important; gap:0!important;
}
${active} > ${hud} { grid-area:1 / 1 / 2 / -1!important; }
${active} > ${queue} { grid-area:2 / 1 / 3 / -1!important; }
${active} > ${map} { grid-area:3 / 1 / 4 / -1!important; min-width:0!important; }
${active} > ${safety} {
  grid-area:4 / 1 / 5 / 2!important; align-self:center!important;
  padding:4px 0 4px max(8px,env(safe-area-inset-left))!important;
}
${active} > ${recenter} {
  grid-area:4 / 2 / 5 / 3!important; align-self:center!important; justify-self:start!important;
  width:48px!important; height:48px!important; margin:4px 0 4px 12px!important;
  color:#1f2937!important; background:#f2f4f7!important; box-shadow:none!important;
}
${active} > ${controls} { grid-area:5 / 1 / 6 / -1!important; min-width:0!important; }
${tool} {
  background:transparent!important; border:0!important; border-radius:0!important;
  padding:0!important; box-shadow:none!important;
  grid-template-columns:minmax(0,1fr) minmax(76px,auto)!important;
}
${toggle} {
  min-height:48px!important; min-width:48px!important; width:fit-content!important;
  max-width:100%!important; padding:4px 10px!important; border-radius:14px!important;
  color:#334155!important; background:#f2f4f7!important; font-size:14px!important;
}
${toggle} > span:first-child { display:none!important; }
${toggle} > [${marker}] { display:inline!important; overflow-wrap:anywhere; }
${sos} { min-height:48px!important; min-width:76px!important; border-radius:14px!important; }
${sos} > span { font-size:14px!important; line-height:1.2!important; }
${owner} > ${safety} > section[data-apois-safety-compact=true] > div:nth-child(2) > button[aria-label="Abrir opções de emergência SOS"] {
  min-height:48px!important; min-width:48px!important;
}
${toggle}:focus-visible, ${sos}:focus-visible, ${active} > ${recenter}:focus-visible {
  outline:3px solid #2563eb!important; outline-offset:1px!important;
}
/* A visible Sonner region already reserves the system inset. Without a
   notice keep the original top safe area, including the Android fallback. */
body:has([data-sonner-toaster] [data-sonner-toast]) ${active} > ${hud} { padding-top:0!important; }
@media (orientation:landscape) and (min-width:560px) and (max-height:500px) {
  ${active} {
    grid-template-columns:minmax(200px,1fr) max(232px,calc(42% - var(--apois-center-space))) var(--apois-center-space)!important;
    grid-template-rows:auto auto auto minmax(76px,1fr)!important;
  }
  ${active} > ${map} { grid-area:1 / 1 / -1 / 2!important; min-height:180px!important; }
  ${active} > ${hud} { grid-area:1 / 2 / 2 / -1!important; }
  ${active} > ${queue} { grid-area:2 / 2 / 3 / -1!important; }
  ${active} > ${safety} { grid-area:3 / 2 / 4 / 3!important; padding-left:8px!important; }
  ${active} > ${recenter} { grid-area:3 / 3 / 4 / 4!important; }
  ${active} > ${controls} {
    grid-area:4 / 2 / 5 / -1!important; min-height:0!important; max-height:none!important;
    overflow-y:auto!important; pointer-events:auto!important;
  }
}
`;

export function patchMapSpace(route, card, css) {
  const unique = (text,token) => assert.equal(text.split(token).length,2,'map space: changed anchor '+token);
  for(const token of ['APOIS_BHO964_DRIVER','data-apois-driver-main-map-owner="true"',
    'data-apois-driver-clear-parent="v1"','data-apois-fullscreen-navigation="true"',
    'data-apois-navigation-map-layer="true"','data-apois-driver-navigation-safety="v1"',
    '<SafetyCard key={active.id} role="driver" compactNavigation', 'aria-label="Centralizar mapa"',
    'data-apois-qa221-pickup-hud="true"','data-apois-qa221-trip-hud="true"']) unique(route,token);
  assert.equal(route.split('data-apois-navigation-floating-controls="true"').length,3,'map space: both footers required');
  for (const token of ['data-apois-safety-collapsed=', 'aria-expanded={safetyExpanded}',
    'aria-label="Abrir opções de emergência SOS"', 'setSosOpen(true);', 'setReportOpen(true);',
    'shareEpoch964.current++; setSharing(false);','to={contactsHref}', 'role="alert"']) unique(card,token);
  for (const token of ['APOIS_BHO818_CLEAR_PARENT','APOIS_BHO953_COLLAPSED_NAV_SAFETY',
    'APOIS_BHO886_SONNER_REGION','APOIS_BHO964_SAFE_AREAS']) unique(css,token);
  if (card.includes(marker) || css.includes(marker) || css.includes('APOIS_DRIVER_MAP_SPACE')) {
    unique(card, compactTitle);
    unique(css,rules);
    return {card,css};
  }
  unique(card,originalTitle);
  return {card:card.replace(originalTitle,compactTitle),css:css+rules};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length,3);
  const root=realpathSync(process.argv[2]);
  assert.ok(basename(root)==='partner-motorista' && basename(dirname(root))==='.work');
  const files=['routes/motorista.app.tsx','components/safety/SafetyCard.tsx','styles.css'].map(relative=>{
    const path=join(root,'src',relative), stat=lstatSync(path);
    assert.ok(stat.isFile() && stat.nlink===1 && stat.size<4*1024*1024 && realpathSync(path)===path);
    return path;
  });
  const inputs=files.map(path=>readFileSync(path,'utf8'));
  const {card,css}=patchMapSpace(...inputs);
  if(card!==inputs[1])writeFileSync(files[1],card);
  if(css!==inputs[2])writeFileSync(files[2],css);
  console.log('APOIS_DRIVER_MAP_SPACE_OK');
}
