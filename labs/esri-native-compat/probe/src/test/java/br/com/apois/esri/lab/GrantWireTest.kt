package br.com.apois.esri.lab

import org.junit.Assert.*
import org.junit.Test
class GrantWireTest{
    private val ride="10000000-0000-4000-8000-000000000001"
    private val req="10000000-0000-4000-8000-000000000002"
    private val bearer="Bearer abc.def.ghi"
    private val g="a".repeat(43)
    private fun raw(ttl:Long=10000)=("""{"grant":"$g","max_age_ms":$ttl}""").toByteArray()
    @Test fun expiryMeasuredFromStart(){
        val c=GrantWire.credential(raw(),bearer,1000,3500)!!
        assertEquals(11000L,c.expiresMs)
        assertEquals(g,c.grant)
        assertNull(GrantWire.credential(raw(),bearer,1000,11000))
        assertNull(GrantWire.credential(raw(10001),bearer,1000,1001))
        assertNull(GrantWire.credential(raw(),bearer,1000,999))
        assertNull(GrantWire.credential(raw(),"wrong",1000,1001))
    }
    @Test fun strictResponse(){
        for(s in listOf("""{"grant":"$g","max_age_ms":10000,"token":"extra"}""",
            """{"grant":"$g","grant":"$g","max_age_ms":10000}""",
            """{"grant":"$g","max_age_ms":0}""","x"+String(raw())," ".repeat(257))){
            assertNull(GrantWire.credential(s.toByteArray(),bearer,1000,1001))
        }
    }
    @Test fun exactRideAndPhase(){
        val l=Lease(ride,1,Phase.TO_DESTINATION)
        val i=RouteIntent(l,ValePoint(-40.50,-9.40),ApprovedTarget(l,ValePoint(-40.48,-9.42),TargetSource.USER_PIN),1000)
        val body=String(GrantWire.body(i,req,1001)!!)
        assertTrue(body.contains("\"ride\":\"$ride\""))
        assertTrue(body.contains("\"phase\":\"TRIP\""))
        assertTrue(body.contains("\"kind\":\"INITIAL\""))
        assertFalse(body.contains("USER_PIN"))
        assertNull(GrantWire.body(i,"not-a-uuid",1001))
        assertNull(GrantWire.body(i,req,7000))
    }
}
