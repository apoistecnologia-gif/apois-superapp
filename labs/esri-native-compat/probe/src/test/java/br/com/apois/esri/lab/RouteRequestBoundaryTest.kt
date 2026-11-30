package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class RouteRequestBoundaryTest {
 @Test fun routeMethodsAndMetadataAreExact(){
  val root=ProxyGrantSlot.Match.ROOT
  val solve=ProxyGrantSlot.Match.SOLVE
  assertTrue(RouteRequestBoundary.allowed(root,"GET",listOf("f" to "json")))
  assertTrue(RouteRequestBoundary.allowed(root,"POST",listOf("f" to "json")))
  assertFalse(RouteRequestBoundary.allowed(root,"GET",listOf("f" to "pjson")))
  assertFalse(RouteRequestBoundary.allowed(root,"GET",listOf("f" to "json","token" to "redacted")))
  assertFalse(RouteRequestBoundary.allowed(root,"HEAD",listOf("f" to "json")))
  assertTrue(RouteRequestBoundary.allowed(solve,"POST",listOf("f" to "json","stops" to "{}")))
  assertFalse(RouteRequestBoundary.allowed(solve,"GET",listOf("f" to "json")))
  assertFalse(RouteRequestBoundary.allowed(solve,"POST",listOf("f" to "json","f" to "json")))
  assertFalse(RouteRequestBoundary.allowed(solve,"POST",listOf("f" to "json","ApiKey" to "redacted")))
 }
 @Test fun headersAndDirectRouteAreDenied(){
  assertTrue(RouteRequestBoundary.safeHeader("Content-Type"))
  for(h in listOf("Authorization","Cookie","apikey","X-APOIS-Route-Grant","X-Other-Token"))assertFalse(RouteRequestBoundary.safeHeader(h))
  assertTrue(RouteRequestBoundary.directRoute("https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World"))
  assertTrue(RouteRequestBoundary.directRoute("https://route.arcgis.com/solve"))
  assertTrue(RouteRequestBoundary.directRoute("https://example.arcgis.com/arcgis/rest/services/Route/NAServer/Route_World"))
  assertFalse(RouteRequestBoundary.directRoute("https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/navigation"))
 }
}
