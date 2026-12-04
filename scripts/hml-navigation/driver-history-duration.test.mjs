import assert from "node:assert/strict";
import {test} from "node:test";
import {forecastMinutes,formatForecast,recordedInterval,formatRecordedInterval,intervalNeedsCaution} from "./driver-history-duration.ts";
test("route forecast remains independent from recorded interval",()=>{
 const a="2026-12-04T18:00:00Z", b="2026-12-04T18:00:22Z";
 const seconds=recordedInterval("finalizada",a,b);
 assert.equal(formatForecast(15),"15 min");
 assert.equal(seconds,22);
 assert.equal(formatRecordedInterval(seconds),"22 s");
 assert.equal(intervalNeedsCaution(seconds,15),true);
});
test("missing invalid and nonterminal data is never synthesized",()=>{
 for(const v of [null,undefined,""," ",NaN,Infinity,-1,true,{},[]])assert.equal(forecastMinutes(v),null);
 assert.equal(formatForecast(null),"—");
 const a="2026-12-04T18:00:00Z", b="2026-12-04T18:12:30Z";
 assert.equal(recordedInterval("cancelada_passageiro",a,b),null);
 assert.equal(recordedInterval("finalizada",b,a),null);
 assert.equal(recordedInterval("finalizada",a,"bad"),null);
 assert.equal(formatRecordedInterval(null),"—");
 assert.equal(intervalNeedsCaution(null,10),true);
 assert.equal(formatRecordedInterval(recordedInterval("completed",a,b)),"12 min 30 s");
 assert.equal(intervalNeedsCaution(750,12),false);
 assert.equal(intervalNeedsCaution(600,30),true);
 assert.equal(intervalNeedsCaution(1800,10),true);
 assert.equal(formatForecast("0"),"0 min");
});
