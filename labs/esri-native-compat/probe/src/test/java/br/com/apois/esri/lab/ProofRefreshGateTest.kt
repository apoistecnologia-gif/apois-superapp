package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class ProofRefreshGateTest {
 @Test fun singleFlightAndCooldown(){
  val g=ProofRefreshGate()
  assertNull(g.begin(7999,0))
  val a=g.begin(8000,0)!!
  assertTrue(g.accepts(a));assertNull(g.begin(9000,0))
  assertTrue(g.finish(a));assertFalse(g.finish(a));assertNull(g.begin(10000,0))
  assertNull(g.begin(16000,0))
  val b=g.begin(18000,10000)!!
  assertTrue(g.accepts(b));assertFalse(g.accepts(a))
 }
 @Test fun pauseAndCloseRevokePending(){
  val g=ProofRefreshGate();val a=g.begin(8000,0)!!
  g.pause();assertFalse(g.accepts(a));assertFalse(g.finish(a))
  assertNull(g.begin(9000,0))
  val b=g.begin(18000,10000)!!
  g.close();assertFalse(g.accepts(b));assertNull(g.begin(26000,18000))
 }
}
