package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class MapSessionTest {
    @Test fun boundedAndRedacted(){
        val token="a".repeat(32)
        assertTrue(MapSession(token,5000).valid(1000))
        assertFalse(MapSession(token,1000).valid(1000))
        assertFalse(MapSession(token,43201001).valid(1000))
        assertFalse(MapSession("short",5000).valid(1000))
        assertFalse(MapSession(token+"\n",5000).valid(1000))
        assertFalse(MapSession(token,5000).toString().contains(token))
    }
}
