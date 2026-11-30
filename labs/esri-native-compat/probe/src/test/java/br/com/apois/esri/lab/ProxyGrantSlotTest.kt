package br.com.apois.esri.lab

import org.junit.Assert.*
import org.junit.Test
class ProxyGrantSlotTest{
    private val slot=ProxyGrantSlot("fixture.apois.invalid")
    private fun credential(expires:Long=11000)=ProxyGrantSlot.Credential("a".repeat(43),expires)
    @Test fun exactHostAndPaths(){
        val c=credential()
        assertTrue(slot.install(c,1000))
        for(p in listOf("", "/retrieveTravelModes","/solve"))assertSame(c,slot.authorize(slot.url+p,1000))
        for(url in listOf(slot.url+"/other",slot.url+"?f=json",slot.url+"#frag",slot.url.replace("https:","http:"),
            slot.url.replace("fixture.apois.invalid","fixture.apois.invalid.evil.invalid"),
            slot.url.replace("fixture.apois.invalid","fixture.apois.invalid@evil.invalid"),
            slot.url.replace("fixture.apois.invalid","fixture.apois.invalid:444"),
            "https://route-api.arcgis.com"+ProxyGrantSlot.ROOT))assertNull(slot.authorize(url,1000))
        assertFalse(slot.install(credential(),1000))
        slot.clear(credential());assertSame(c,slot.authorize(slot.url,1000))
        slot.clear(c);assertNull(slot.authorize(slot.url,1000))
    }
    @Test fun canonicalSupabasePaths(){
        val s=ProxyGrantSlot("tbbzkrfupmqdywnzgnms.supabase.co")
        assertEquals("https://tbbzkrfupmqdywnzgnms.supabase.co/functions/v1/apois-esri-sdk-hml/Route/NAServer/Route_World",s.url)
        assertEquals("/functions/v1/apois-esri-hml/grant",ProxyGrantSlot.ISSUE)
        assertEquals(ProxyGrantSlot.Match.DENIED,s.classify("https://tbbzkrfupmqdywnzgnms.supabase.co/apois/esri/v1/Route/NAServer/Route_World"))
        assertEquals(ProxyGrantSlot.Match.DENIED,s.classify("https://tbbzkrfupmqdywnzgnms.supabase.co"+ProxyGrantSlot.ISSUE))
        for(path in listOf("/grant","/target","/map-session","/map-current","/Route/NAServer/Route_World","/Route/NAServer/Route_World/solve")){
            assertEquals(ProxyGrantSlot.Match.DENIED,s.classify("https://tbbzkrfupmqdywnzgnms.supabase.co"+ProxyGrantSlot.CONTROL_PREFIX+path))
        }
        assertEquals(ProxyGrantSlot.Match.DENIED,s.classify("https://tbbzkrfupmqdywnzgnms.supabase.co"+ProxyGrantSlot.SDK_PREFIX+"/grant"))
    }
    @Test fun expiryAndShape(){
        assertFalse(slot.install(credential(11001),1000))
        assertFalse(slot.install(ProxyGrantSlot.Credential("wrong",11000),1000))
        assertTrue(slot.install(credential(),1000))
        assertNotNull(slot.authorize(slot.url,10999))
        assertNull(slot.authorize(slot.url,11000))
        assertNull(slot.authorize(slot.url,1000))
    }
    @Test fun dispatchBudgetIsConsumedBeforeResponseAndNotResetByRead(){
        val c=credential()
        assertTrue(slot.install(c,1000))
        repeat(4){assertSame(c,slot.dispatch(slot.url,1000))}
        assertNull(slot.dispatch(slot.url,1000))
        assertSame(c,slot.authorize(slot.url,1000))
        assertSame(c,slot.dispatch(slot.url+"/solve",1000))
        assertNull(slot.dispatch(slot.url+"/solve",1000))
        assertNull(slot.dispatch(slot.url,1000))
        slot.revoke()
        assertNull(slot.dispatch(slot.url+"/solve",1000))
        assertTrue(slot.install(credential(),1000))
        assertNotNull(slot.dispatch(slot.url,1000))
    }
}
