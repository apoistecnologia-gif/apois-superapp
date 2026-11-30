package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class OpenWorkGateTest {
 @Test fun singleFlightAndExactRelease(){
    val g=OpenWorkGate();val a=g.begin()!!
    assertNull(g.begin());assertTrue(g.commit(a));assertNull(g.begin())
    g.finish(a);assertNull(g.begin())
    g.release(OpenWorkGate.Ticket(999));assertNull(g.begin())
    g.release(a);val b=g.begin()!!;assertFalse(g.commit(a));assertTrue(g.commit(b))
 }
 @Test fun cancelAndCloseInvalidateOldPreparation(){
    val g=OpenWorkGate();val a=g.begin()!!
    g.cancel();assertFalse(g.commit(a));val b=g.begin()!!
    g.finish(a);assertTrue(g.current(b));g.close()
    assertFalse(g.commit(b));assertNull(g.begin())
 }
}
