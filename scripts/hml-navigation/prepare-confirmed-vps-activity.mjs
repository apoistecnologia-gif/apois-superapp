// Compile the confirmed-only bridge and Activity attachment in disposable host.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [h,l]=process.argv.slice(2).map(value=>realpathSync(value));
assert.equal(h,join(realpathSync(process.env.RUNNER_TEMP),'apois-compat-host'));
assert.ok(l.endsWith('/pinned-navigation-lab/labs/apois-navigation'));
const {confirmedOnlyPlugin}=await import(pathToFileURL(join(l,'host-compat/confirmed-only-plugin.mjs')).href);
const app=join(h,'android/app/src/main'),root=join(app,'java/br/com/apois/navigation/compat/lab');
const original=readFileSync(join(root,'MainActivity.java'),'utf8');
const manifest=readFileSync(join(app,'AndroidManifest.xml'),'utf8');
const plugin=confirmedOnlyPlugin(readFileSync(join(l,'host-compat/ApoisNavigationLabPlugin.java'),'utf8'));
writeFileSync(join(root,'ApoisConfirmedNavigationPlugin.java'),plugin,{flag:'wx'});
// Compile a separate unregistered Activity. No lab plugin or synthetic replay
// in this candidate; actual QA307 Activity and manifest remain unchanged.
writeFileSync(join(root,'VpsConfirmedCandidateActivity.java'),`package br.com.apois.navigation.compat.lab;
public class VpsConfirmedCandidateActivity extends com.getcapacitor.BridgeActivity {
 private static final boolean ENABLED=false;
 private br.com.apois.navigation.lab.GuardedVpsHostLifecycle.Attachment navigation;
 @Override public void onCreate(android.os.Bundle state){
  if(ENABLED) registerPlugin(ApoisConfirmedNavigationPlugin.class);
  super.onCreate(state);
  navigation=br.com.apois.navigation.lab.GuardedVpsHostLifecycle.attach(this);
 }
 @Override public void onDestroy(){
  if(navigation!=null){navigation.close();navigation=null;}
  super.onDestroy();
 }
}
`,{flag:'wx'});
assert.equal(readFileSync(join(root,'MainActivity.java'),'utf8'),original);
assert.equal(readFileSync(join(app,'AndroidManifest.xml'),'utf8'),manifest);
assert.ok(!manifest.includes('VpsConfirmedCandidateActivity'));
assert.ok(!original.includes('ApoisConfirmedNavigationPlugin'));
console.log('CONFIRMED_ONLY_VPS_ACTIVITY_COMPILE_CANDIDATE_DISABLED');
