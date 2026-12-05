import assert from "node:assert/strict";
import {test} from "node:test";
import {initialReadScope,observeReadOwner,retryReadScope,rideReadKey,createHistoryPageGate} from "./driver-ride-read-scope.ts";
test("no scope before authentication; same owner refresh does not reset",()=>{
 assert.equal(initialReadScope.owner,null);
 const a=observeReadOwner(initialReadScope,"synthetic-a");
 assert.equal(observeReadOwner(a,"synthetic-a"),a);
 assert.notEqual(rideReadKey(a,"ride-a"),rideReadKey(a,"ride-b"));
});
test("account change, logout, same account relogin and online recovery invalidate keys",()=>{
 const a=observeReadOwner(initialReadScope,"synthetic-a");
 const b=observeReadOwner(a,"synthetic-b");
 const out=observeReadOwner(b,null);
 const back=observeReadOwner(out,"synthetic-a");
 const retry=retryReadScope(back);
 assert.equal(out.owner,null);
 assert.equal(retryReadScope(out),out);
 assert.equal(new Set([a,b,out,back,retry].map(s=>rideReadKey(s,"ride-a"))).size,5);
});
test("late asynchronous response cannot match a new owner or ride key",async()=>{
 const a=observeReadOwner(initialReadScope,"synthetic-a");
 const old=rideReadKey(a,"ride-a");
 let release;
 const pending=new Promise(r=>{release=r});
 let displayed=null;
 const b=observeReadOwner(a,"synthetic-b");
 const current=rideReadKey(b,"ride-b");
 const work=pending.then(value=>{if(old===current)displayed=value;});
 release("old-private-record");await work;
 assert.equal(displayed,null);
});

test("filter switch abandons older page and double tap is single-flight",async()=>{
 const gate=createHistoryPageGate(),first=gate.start();
 assert.notEqual(first,null);
 assert.equal(gate.start(),null);
 let resolveOld;
 const old=new Promise(r=>{resolveOld=r});
 let accepted=[];
 const response=old.then(row=>{if(gate.current(first))accepted.push(row);gate.finish(first);});
 gate.invalidate();
 const second=gate.start();
 assert.notEqual(second,first);
 resolveOld("old-filter");await response;
 assert.deepEqual(accepted,[]);
 assert.equal(gate.current(second),true);
 assert.equal(gate.finish(second),true);
 assert.notEqual(gate.start(),second);
});
