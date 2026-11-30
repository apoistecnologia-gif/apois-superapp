package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class RouteWorkGateTest {
 @Test fun initialOnceAndOnlyOneReplacement(){
    val g=RouteWorkGate()
    assertNull(g.beginReplacement())
    val a=g.beginInitial()!!
    assertNull(g.beginInitial());assertNull(g.beginReplacement())
    assertTrue(g.finish(a,true))
    assertNull(g.beginReplacement())
    assertTrue(g.consumeInitial());assertFalse(g.consumeInitial())
    assertNull(g.beginInitial())
    val b=g.beginReplacement()!!
    assertNull(g.beginReplacement())
    assertFalse(g.finish(a,true))
    assertTrue(g.finish(b,false))
    assertNotNull(g.beginReplacement())
 }
 @Test fun staleResultsCannotReopen(){
    val g=RouteWorkGate()
    val a=g.beginInitial()!!
    g.cancel()
    assertFalse(g.finish(a,true))
    assertNull(g.beginReplacement());assertNull(g.beginInitial())
    val h=RouteWorkGate();val i=h.beginInitial()!!
    assertTrue(h.finish(i,true));assertTrue(h.consumeInitial())
    val b=h.beginReplacement()!!
    h.cancel();assertFalse(h.finish(b,true))
    val c=h.beginReplacement()!!
    h.close();assertFalse(h.finish(c,true));assertNull(h.beginReplacement())
 }
}
