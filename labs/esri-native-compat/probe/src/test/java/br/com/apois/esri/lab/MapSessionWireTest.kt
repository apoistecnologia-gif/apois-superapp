package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class MapSessionWireTest {
    @Test fun exactBoundedResponse(){
        val t="a".repeat(32)
        fun parse(s:String)=MapSessionWire.decode(s.toByteArray(),1000,2000)
        val good="""{"session_token":"$t","max_age_ms":43200000}"""
        assertEquals(43201000L,parse(good)?.deadlineElapsedMs)
        assertNull(parse(good.replace("43200000","43200001")))
        assertNull(parse(good.replace("43200000","1000")))
        assertNull(parse(good.replace(t,"short")))
        assertNull(parse(good.replace(t,"a".repeat(8193))))
        assertNull(parse(good.replace("\"max_age_ms\"","\"extra\":1,\"max_age_ms\"")))
        assertNull(parse(good.replace("session_token","access_token")))
        assertNull(parse(good.replace(t,"bad token with spaces")))
    }
}
