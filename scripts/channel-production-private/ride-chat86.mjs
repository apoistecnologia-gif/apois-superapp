// Same module in both independently pinned web builds. Install only into the
// selected Corridas source tree; neither partner-shell nor Entregas is scanned.
import assert from 'node:assert/strict';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const view = readFileSync(new URL('RideChat86.tsx',import.meta.url),'utf8');
const add = 'import {RideChat86} from "@/components/RideChat86";';
function inject(source, anchor, html) {
  assert.equal(source.split(anchor).length, 2, 'CHAT86_UNEXPECTED_ROUTE');
  const target = html + '\n' + anchor;
  if (source.includes(add)) {
    assert.ok(source.includes(target) && source.split('<RideChat86 ').length===2,'CHAT86_DRIFT');
    return source;
  }
  assert.ok(!source.includes('RideChat86'));
  return add+'\n'+source.replace(anchor,()=>target);
}

export function passengerChat(route,trip) {
  assert.ok(route.includes('screenState === "active" && status === "em_viagem"') &&
    route.includes('<ApoisTripInProgressPremium') && route.includes('const scope1012=pendingAuth===') &&
    trip.includes('data-apois-trip-destination-premium-v1') && trip.includes('return <PassengerTripScene key={scope}'));
  return [inject(route, '          {share1092 && <PassengerShare1092 key={shareKey1092(share1092)} grant={share1092} compact/>}',
    `          {scope1012 && screenState === "active" && (
              <RideChat86 key={scope1012} rideId={ride.id}/>
            )}`),
    inject(trip,'        <button type="button" aria-label="Centralizar no motorista"',
      `        <div className="absolute bottom-[88px] right-4 z-20">
          <RideChat86 key={ride.id+":"+ride.driver_id} rideId={ride.id}/>
        </div>`)];
}

export function installChat(role, dir) {
  assert.ok(role==='passenger' || role==='driver');
  const passenger = role==='passenger';
  const root = realpathSync(dir);
  assert.equal(basename(root),passenger?'corridas':'partner-motorista');
  assert.equal(basename(dirname(root)),'.work');
  const src = join(root,'src');
  const files = passenger ? ['routes/_authenticated.corrida.$rideId.tsx','components/rides/active/ApoisTripInProgressPremium.tsx'] : ['routes/motorista.app.tsx'];
  const read = path => {
    const st = lstatSync(path);
    assert.ok(st.isFile() && st.nlink === 1 && st.size < 4*1024*1024 && realpathSync(path)===path);
    return readFileSync(path,'utf8');
  };
  const paths = files.map(name=>join(src,name));
  const contents = paths.map(read);
  const target = join(src,'components','RideChat86.tsx');
  assert.equal(realpathSync(dirname(target)),dirname(target));
  if (!passenger) assert.ok(contents[0].includes(add) && contents[0].includes('data-apois-driver-chat86') &&
    contents[0].includes('rideId={active.id}') && contents[0].split('<RideChat86 ').length===2);
  const updated = passenger ? passengerChat(...contents) : contents;
  if (existsSync(target)) assert.ok(read(target)===view,'CHAT86_UNEXPECTED_COMPONENT');
  else writeFileSync(target,view,{flag:'wx'});
  paths.forEach((path,i)=>{ if (contents[i]!==updated[i]) writeFileSync(path,updated[i]); });
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length,4);
  installChat(process.argv[2],process.argv[3]);
  console.log('BHO1186_RIDE_CHAT_BOUND',process.argv[2]);
}
