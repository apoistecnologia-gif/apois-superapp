package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class RouteIntentTest {
 private val lease=Lease("fixture",1,Phase.TO_PICKUP)
 private val origin=ValePoint(-40.50,-9.40)
 private val target=ValePoint(-40.48,-9.42)
 private fun request(source:TargetSource=TargetSource.USER_PIN)=RouteIntent(lease,origin,ApprovedTarget(lease,target,source),1000)
 @Test fun freshnessAndProvenance(){
  assertTrue(request().valid(1000));assertTrue(request().valid(6000))
  assertFalse(request().valid(6001));assertFalse(request().valid(999))
  for(source in listOf(TargetSource.GOOGLE,TargetSource.UNKNOWN,TargetSource.ESRI_TEMPORARY))assertFalse(request(source).valid(1000))
  assertTrue(request(TargetSource.ESRI_STORED_AUTHORIZED).valid(1000))
 }
 @Test fun rejectsWrongRidePhaseBoundsAndDegenerateRoute(){
  val a=request()
  assertFalse(a.copy(target=a.target.copy(lease=lease.copy(phase=Phase.TO_DESTINATION))).valid(1000))
  assertFalse(a.copy(reroute=RerouteTicket(lease.copy(generation=2),1)).valid(1000))
  assertFalse(a.copy(origin=ValePoint(Double.NaN,-9.4)).valid(1000))
  assertFalse(a.copy(origin=ValePoint(-43.0,-9.4)).valid(1000))
  assertFalse(a.copy(target=a.target.copy(point=origin)).valid(1000))
 }
 @Test fun rejectsMismatchedStops(){
  val a=request()
  assertTrue(a.matchesStops(origin,target))
  assertTrue(a.matchesStops(origin.copy(latitude=-9.4002),target))
  assertFalse(a.matchesStops(target,origin))
  assertFalse(a.matchesStops(origin,target.copy(latitude=-9.43)))
 }
}
