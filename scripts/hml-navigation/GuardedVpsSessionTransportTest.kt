package br.com.apois.navigation.lab
import org.junit.Test
import org.junit.Assert.*
class GuardedVpsSessionTransportTest{
 @Test fun endpointsAreFixedHttpsAndBounded(){
  for(e in VpsNavigationEndpoint.values()){
   assertEquals("https",e.uri().scheme)
   assertEquals("cartografia-hml.apoisbrasil.com.br",e.uri().host)
   assertNull(e.uri().userInfo);assertNull(e.uri().query);assertNull(e.uri().fragment)
   assertEquals(e.path,e.uri().path)
  }
  assertEquals("/navigation/v1/target",VpsNavigationEndpoint.TARGET.path)
  assertEquals("/navigation/v1/route",VpsNavigationEndpoint.ROUTE.path)
 }
 @Test fun tokenCannotInjectHeaders(){
  assertTrue(validVpsBearer("synthetic.header.signature"))
  for(v in listOf("", "abc", "Bearer a.b.c","a.b.c\r\nX:bad","a.b.c.d","a.b."+"x".repeat(4096)))assertFalse(validVpsBearer(v))
 }
}
