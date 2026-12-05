import test from "node:test";
import assert from "node:assert/strict";
import {registrationJournal,pendingMessage,storageMessage} from "./registration-journal.mjs";
const id="00000000-0000-4000-8000-000000000011",other="00000000-0000-4000-8000-000000000012",a="a".repeat(32),b="b".repeat(32);
function storage(){const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}}
test("pending registration survives new instance/restart",()=>{const s=storage();registrationJournal(s,id).begin(a);assert.throws(()=>registrationJournal(s,id).assertClear(),{message:pendingMessage});assert.equal(s.map.size,1);assert.deepEqual([...s.map.values()],[a])});
test("other account stays independent",()=>{const s=storage();registrationJournal(s,id).begin(a);registrationJournal(s,other).assertClear();registrationJournal(s,other).begin(b);assert.equal(s.map.size,2)});
test("only current attempt may clear",()=>{const s=storage();const j=registrationJournal(s,id);j.begin(a);assert.equal(j.finish(b),false);assert.throws(j.assertClear);assert.equal(j.finish(a),true);j.assertClear()});
test("concurrent same-device attempt cannot overwrite pending marker",()=>{const s=storage();const x=registrationJournal(s,id),y=registrationJournal(s,id);x.begin(a);assert.throws(()=>y.begin(b),{message:pendingMessage});assert.equal(x.finish(a),true)});
test("storage access failure blocks registration",()=>{const s=storage();s.getItem=()=>{throw Error("denied")};assert.throws(registrationJournal(s,id).assertClear,{message:storageMessage})});
test("storage write failure blocks submission",()=>{const s=storage();s.setItem=()=>{throw Error("quota")};assert.throws(()=>registrationJournal(s,id).begin(a),{message:storageMessage})});
test("silent storage write failure blocks submission",()=>{const s=storage();s.setItem=()=>{};assert.throws(()=>registrationJournal(s,id).begin(a),{message:storageMessage})});
test("corrupt existing marker fails closed",()=>{const s=storage();const j=registrationJournal(s,id);j.begin(a);s.map.set([...s.map.keys()][0],"bad");assert.throws(j.assertClear,{message:pendingMessage})});
test("invalid account and attempt rejected",()=>{assert.throws(()=>registrationJournal(storage(),"bad"),{message:storageMessage});assert.throws(()=>registrationJournal(storage(),id).begin("bad"),{message:storageMessage})});

test("dispatch requires the exact pending marker",()=>{const s=storage();const j=registrationJournal(s,id);j.begin(a);j.assertOwned(a);assert.throws(()=>j.assertOwned(b),{message:pendingMessage});s.map.clear();assert.throws(()=>j.assertOwned(a),{message:pendingMessage});});
