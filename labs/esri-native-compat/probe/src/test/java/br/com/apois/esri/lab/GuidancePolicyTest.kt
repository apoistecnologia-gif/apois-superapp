package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class GuidancePolicyTest {
 private fun fix(seq:Long,ms:Long,on:Boolean=false,accuracy:Double=10.0)=Fix(seq,ms,accuracy,on)
 @Test fun minimumAndBackend() {
  val p=GuidancePolicy()
  assertNull(p.begin("r",Phase.TO_PICKUP,true,28))
  assertNull(p.begin("r",Phase.TO_PICKUP,false,36))
  assertNotNull(p.begin("r",Phase.TO_PICKUP,true,29))
 }
 @Test fun confirmedPhaseAndStaleCompletion() {
  val p=GuidancePolicy(); val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  assertNull(p.observe(a,fix(1,1000),1000))
  assertNull(p.observe(a,fix(2,2500),2500))
  val ticket=p.observe(a,fix(3,4000),4000)!!
  val b=p.begin("r",Phase.TO_DESTINATION,true,29)!!
  assertFalse(p.accepts(a)); assertTrue(p.accepts(b))
  assertFalse(p.complete(ticket)); p.revoke(); assertFalse(p.accepts(b))
 }
 @Test fun noiseAndStaleNeverRequest() {
  val p=GuidancePolicy();val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  assertNull(p.observe(a,fix(1,1000),8000))
  assertNull(p.observe(a,fix(2,9000,accuracy=100.0),9000))
  assertNull(p.observe(a,fix(3,10000),10000))
  assertNull(p.observe(a,fix(4,11500,on=true),11500))
  assertNull(p.observe(a,fix(5,13000),13000))
  assertNull(p.observe(a,fix(6,14500),14500))
  assertNull(p.observe(a,fix(6,16000),16000))
 }
 @Test fun sameRideBudgetSurvivesReopenAndInvalidTransition() {
  val p=GuidancePolicy();val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  p.observe(a,fix(1,1000),1000);p.observe(a,fix(2,2500),2500)
  val ticket=p.observe(a,fix(3,4000),4000)!!
  p.revoke()
  assertNull(p.begin("invalid",Phase.TO_PICKUP,false,29))
  val b=p.begin("r",Phase.TO_PICKUP,true,29)!!
  assertFalse(p.complete(ticket))
  p.observe(b,fix(1,5000),5000);p.observe(b,fix(2,6500),6500)
  assertNull(p.observe(b,fix(3,8000),8000))
 }
 @Test fun returningToRouteInvalidatesReplacement() {
  val p=GuidancePolicy();val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  p.observe(a,fix(1,1000),1000);p.observe(a,fix(2,2500),2500)
  val ticket=p.observe(a,fix(3,4000),4000)!!
  assertNull(p.observe(a,fix(4,5000,on=true),5000))
  assertFalse(p.complete(ticket))
 }
 @Test fun pauseInvalidatesRerouteWithoutRevokingNewPhase() {
  val p=GuidancePolicy();val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  p.observe(a,fix(1,1000),1000);p.observe(a,fix(2,2500),2500)
  val ticket=p.observe(a,fix(3,4000),4000)!!
  p.suspendTracking(a);assertFalse(p.complete(ticket));assertTrue(p.accepts(a))
  val b=p.begin("r",Phase.TO_DESTINATION,true,29)!!
  p.suspendTracking(a);p.revokeIfCurrent(a);assertTrue(p.accepts(b))
 }
 @Test fun singleFlightCooldownAndBound() {
  val p=GuidancePolicy();val a=p.begin("r",Phase.TO_PICKUP,true,29)!!
  var seq=0L
  fun sample(ms:Long)=p.observe(a,fix(++seq,ms),ms)
  sample(1000);sample(2500);val t=sample(4000)!!
  assertNull(sample(5500));assertTrue(p.complete(t))
  assertFalse(p.complete(t))
  sample(7000);sample(8500);assertNull(sample(10000))
  sample(34000);sample(35500);sample(37000);val t2=sample(38500)!!
  assertTrue(p.complete(t2))
  sample(68500);sample(70000);sample(71500);val t3=sample(73000)!!
  assertTrue(p.complete(t3))
  sample(103000);sample(104500);sample(106000);assertNull(sample(107500))
 }
}
