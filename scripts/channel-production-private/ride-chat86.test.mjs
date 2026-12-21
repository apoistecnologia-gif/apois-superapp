import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {passengerChat} from './ride-chat86.mjs';

const share='          {share1092 && <PassengerShare1092 key={shareKey1092(share1092)} grant={share1092} compact/>}';
const route=['const scope1012=pendingAuth===','screenState === "active" && status === "em_viagem"',
  '<ApoisTripInProgressPremium',share].join('\n');
const trip=['return <PassengerTripScene key={scope}', 'data-apois-trip-destination-premium-v1',
  '        <button type="button" aria-label="Centralizar no motorista"'].join('\n');

test('chat só no escopo comprovado da corrida; compartilhar e centralizar permanecem disponíveis',()=>{
  const [before,ride]=passengerChat(route,trip);
  assert.match(before,/scope1012 && screenState === "active"/);
  assert.ok(before.includes(share) && before.indexOf('<RideChat86') < before.indexOf(share));
  assert.ok(ride.includes('Centralizar no motorista') && ride.indexOf('<RideChat86')>ride.indexOf('return <PassengerTripScene'));
  for(const file of [before,ride])assert.equal(file.split('<RideChat86 ').length,2);
  assert.deepEqual(passengerChat(before,ride),[before,ride]);
});
test('rejeita telas sem prova de continuidade, sem controle correto ou duplicadas',()=>{
  assert.throws(()=>passengerChat(route.replace('scope1012','outro'),trip));
  assert.throws(()=>passengerChat(route+share,trip));
  assert.throws(()=>passengerChat(route,trip.replace('key={scope}','')));
  assert.throws(()=>passengerChat(route,trip.replace('Centralizar','Outro')));
});
test('a conversa usa o cliente do próprio aplicativo, sem outros transportes ou persistência local',()=>{
  const view=readFileSync(new URL('RideChat86.tsx',import.meta.url),'utf8');
  assert.match(view,/supabase.rpc\('apois_ride_chat_v1_with_names'/);
  assert.match(view,/_scope: scope/);
  assert.ok(view.includes("firstName(result['peer_name']"));
  assert.ok(view.includes("firstName(result['self_name']"));
  assert.match(view,/m\.mine \? names\?\.self : names\?\.peer/);
  assert.doesNotMatch(view,/driver_name|full_name|auth_user_id|user_metadata/);
  assert.doesNotMatch(view,/localStorage|sessionStorage|https?:|service_role|dangerouslySetInnerHTML|console\.|fetch\(/i);
});
