package br.com.apois.esri.lab

import org.junit.Assert.*
import org.junit.Test
class ProxyGrantSlotTest{
    private val slot=ProxyGrantSlot("fixture.apois.invalid")
    private fun credential(expires:Long=11000)=ProxyGrantSlot.Credential("Bearer abc.def.ghi","a".repeat(43),expires)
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
    @Test fun expiryAndShape(){
        assertFalse(slot.install(credential(11001),1000))
        assertFalse(slot.install(ProxyGrantSlot.Credential("wrong","a".repeat(43),11000),1000))
        assertTrue(slot.install(credential(),1000))
        assertNotNull(slot.authorize(slot.url,10999))
        assertNull(slot.authorize(slot.url,11000))
        assertNull(slot.authorize(slot.url,1000))
    }
}
