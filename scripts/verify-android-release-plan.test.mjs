import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAndroidReleasePlan} from './verify-android-release-plan.mjs';
const paths=['scripts/android-release-plan.json','scripts/prepare-official-android-host.sh','.github/workflows/apois-driver-offer-premium-qa.yml'];
function fixture(t){const root=mkdtempSync(join(tmpdir(),'apois-plan-'));t.after(()=>rmSync(root,{recursive:true,force:true}));for(const p of paths){mkdirSync(join(root,p.substring(0,p.lastIndexOf('/'))),{recursive:true});cpSync(p,join(root,p));}return root;}
function mutate(root,fn){const p=join(root,paths[0]),obj=JSON.parse(readFileSync(p,'utf8'));fn(obj);writeFileSync(p,JSON.stringify(obj));}
test('candidate contract and actual release explicitly blocked',()=>{assert.equal(verifyAndroidReleasePlan().releaseEnabled,false);assert.throws(()=>verifyAndroidReleasePlan(process.cwd(),{requireRelease:true}),/Release blocked/);});
test('wrong package rejected',t=>{const r=fixture(t);mutate(r,p=>p.roles.driver.package='com.movvi.passenger');assert.throws(()=>verifyAndroidReleasePlan(r));});
test('missing signer verification rejected',t=>{const r=fixture(t);mutate(r,p=>{for(const s of p.roles.passenger.steps)s.script=s.script.replaceAll('verify --verbose','missing');});assert.throws(()=>verifyAndroidReleasePlan(r));});
test('competing workflow rejected',t=>{const r=fixture(t);writeFileSync(join(r,'.github/workflows/old.yml'),'name: old');assert.throws(()=>verifyAndroidReleasePlan(r));});
test('unsafe approval rejected',t=>{const r=fixture(t);mutate(r,p=>p.releaseEnabled=true);assert.throws(()=>verifyAndroidReleasePlan(r));});
test('old artifacts rejected',t=>{const r=fixture(t);mutate(r,p=>p.roles.driver.steps[0].script+='\nAPOIS-Motorista.apk');assert.throws(()=>verifyAndroidReleasePlan(r));});
