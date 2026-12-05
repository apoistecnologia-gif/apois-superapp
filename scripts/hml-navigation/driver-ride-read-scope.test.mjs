import assert from "node:assert/strict";
import {test} from "node:test";
import {initialReadScope,observeReadOwner,retryReadScope,rideReadKey} from "./driver-ride-read-scope.ts";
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
