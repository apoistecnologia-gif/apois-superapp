import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAndroidReleasePlan} from './verify-android-release-plan.mjs';
function fixture(t){const r=mkdtempSync(join(tmpdir(),'apois-hml-plan-'));t.after(()=>rmSync(r,{recursive:true,force:true}));for(const p of ['scripts/android-release-plan.json','scripts/prepare-official-android-host.sh','docs/build-center-workflow-inventory.json','.github/workflows']){mkdirSync(join(r,p.slice(0,p.lastIndexOf('/'))),{recursive:true});cpSync(p,join(r,p),{recursive:true});}return r;}
function mutate(r,fn){const p=join(r,'scripts/android-release-plan.json'),o=JSON.parse(readFileSync(p));fn(o);writeFileSync(p,JSON.stringify(o));}
test('candidate passes; release prohibited',()=>{assert.equal(verifyAndroidReleasePlan().releaseEnabled,false);assert.throws(()=>verifyAndroidReleasePlan(process.cwd(),{requireRelease:true}),/Release blocked/);});
test('wrong package rejected',t=>{const r=fixture(t);mutate(r,p=>p.roles.driver.package='com.movvi.passenger');assert.throws(()=>verifyAndroidReleasePlan(r));});
test('missing version and signature check rejected',t=>{const r=fixture(t);mutate(r,p=>{for(const s of p.roles.passenger.steps)s.script=s.script.replaceAll('verify-android-apk-badging-v1.mjs','removed');});assert.throws(()=>verifyAndroidReleasePlan(r));});
test('missing current sprite guard rejected',t=>{const r=fixture(t);mutate(r,p=>{for(const s of p.roles.passenger.steps)s.script=s.script.replaceAll('APOIS_CATEGORY_VEHICLE_SPRITE_V6','removed');});assert.throws(()=>verifyAndroidReleasePlan(r));});
test('wrong brand rejected',t=>{const r=fixture(t);mutate(r,p=>{for(const s of p.roles.driver.steps)s.script=s.script.replaceAll('#E51B23','#F6BE1C');});assert.throws(()=>verifyAndroidReleasePlan(r));});
test('competing workflow rejected',t=>{const r=fixture(t);writeFileSync(join(r,'.github/workflows/old.yml'),'name: old');assert.throws(()=>verifyAndroidReleasePlan(r));});
test('approval cannot be bypassed',t=>{const r=fixture(t);mutate(r,p=>p.releaseEnabled=true);assert.throws(()=>verifyAndroidReleasePlan(r));});
