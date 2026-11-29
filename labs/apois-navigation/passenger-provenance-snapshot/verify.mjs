import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const root=new URL("./",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL("snapshot.json",root),"utf8"));
assert.equal(manifest.source,"apoistecnologia-gif/say-hello-buddy-23-84b5dcbf");
assert.equal(manifest.commit,"e294a96e25f468c4a4202a3bd83db7d549ccf369");
const expected=["experimental/apois-navigation/schema.sql","experimental/apois-navigation/fixture.sql","experimental/apois-navigation/test.sql","experimental/apois-navigation/import_catalog.py","experimental/apois-navigation/test_import_catalog.py","experimental/apois-navigation/client.test.mjs","src/services/navigation/independent-selection.ts","experimental/apois-navigation/ui/search.mjs","experimental/apois-navigation/ui/map-selection.mjs","experimental/apois-navigation/ui/passenger-flow.mjs","experimental/apois-navigation/ui/passenger-panel.mjs","experimental/apois-navigation/ui/passenger-panel-view.mjs","experimental/apois-navigation/ui/passenger-panel.test.mjs","experimental/apois-navigation/ui/README.md","experimental/apois-navigation/ui/request-review.mjs","experimental/apois-navigation/ui/request-review.test.mjs","experimental/apois-navigation/ui/REQUEST-REVIEW.md","experimental/apois-navigation/ui/ride-journal.mjs","experimental/apois-navigation/ui/durable-ride-host.mjs","experimental/apois-navigation/ui/durable-ride-host.test.mjs","experimental/apois-navigation/ui/ride-journal.browser.mjs","experimental/apois-navigation/ui/ride-journal.browser.html","experimental/apois-navigation/ui/DURABLE-RECOVERY.md","experimental/apois-navigation/ui/verified-host-transport.mjs","experimental/apois-navigation/ui/creation-interlock.mjs","experimental/apois-navigation/ui/durable-passenger-view.mjs","experimental/apois-navigation/ui/verified-host-transport.test.mjs","experimental/apois-navigation/ui/HOST-TRANSPORT.md","experimental/apois-navigation/ui/pilot-runtime.mjs","experimental/apois-navigation/ui/pilot-runtime.d.mts","experimental/apois-navigation/ui/durable-passenger-view.d.mts","experimental/apois-navigation/ui/pilot-runtime.test.mjs","experimental/apois-navigation/ui/catalog-validation.mjs","experimental/apois-navigation/ui/local-map.mjs","experimental/apois-navigation/ui/approved-map-provider.mjs","experimental/apois-navigation/ui/approved-map-provider.d.mts","experimental/apois-navigation/ui/approved-map-provider.test.mjs"];
assert.deepEqual(manifest.blobs.map(x=>x.path).sort(),expected.sort());
// The upstream snapshot is immutable. Locally reviewed overrides have a
// separate manifest; original bytes are retained and verified independently.
const overrides=JSON.parse(readFileSync(new URL("candidate-overrides.json",root),"utf8"));
assert.equal(overrides.format,"APOIS-PASSENGER-SNAPSHOT-OVERRIDES-v1");
assert.equal(overrides.upstreamCommit,manifest.commit);
const permitted=["experimental/apois-navigation/ui/verified-host-transport.mjs","experimental/apois-navigation/ui/verified-host-transport.test.mjs","experimental/apois-navigation/ui/pilot-runtime.mjs","experimental/apois-navigation/ui/pilot-runtime.test.mjs"];
assert.deepEqual(overrides.files.map(x=>x.path).sort(),permitted.sort());
const byPath=new Map(overrides.files.map(x=>[x.path,x]));
const hash=path=>execFileSync("git",["hash-object",fileURLToPath(new URL(path,root))],{encoding:"utf8"}).trim();
for(const {path,sha} of manifest.blobs){
  const override=byPath.get(path);
  if(override){
    assert.equal(override.upstreamSha,sha,path+" upstream identity");
    assert.match(override.candidateSha,/^[a-f0-9]{40}$/);
    assert.notEqual(override.candidateSha,sha);
    assert.equal(hash("upstream-baseline/"+path),sha,path+" upstream bytes");
    assert.equal(hash(path),override.candidateSha,path+" candidate bytes");
    continue;
  }
  assert.match(sha,/^[a-f0-9]{40}$/);
  const actual=execFileSync("git",["hash-object",fileURLToPath(new URL(path,root))],{encoding:"utf8"}).trim();
  assert.equal(actual,sha,path);
}
console.log("APOIS_PASSENGER_SNAPSHOT_OK",manifest.commit,manifest.blobs.length,"reviewed local overrides",overrides.files.length);
