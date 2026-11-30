package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class VoiceGateTest {
 @Test fun engineAndVisibilityRequired() {
  val p=GuidancePolicy();val l=p.begin("r",Phase.TO_PICKUP,true,29)!!
  val g=VoiceGate(p,l)
  assertNull(g.offer("Vire à direita",0))
  g.setEngineReady(true);assertNull(g.offer("Vire à direita",0))
  g.setVisible(true);assertEquals("Vire à direita",g.offer("Vire  à direita",0))
  assertNull(g.offer("Vire à direita",1000))
  assertEquals("Vire à direita",g.offer("Vire à direita",5000))
 }
 @Test fun oldPhaseAndBackgroundRejected() {
  val p=GuidancePolicy();val l=p.begin("r",Phase.TO_PICKUP,true,29)!!
  val g=VoiceGate(p,l);g.setEngineReady(true);g.setVisible(true)
  assertNotNull(g.offer("Siga em frente",1000))
  g.setVisible(false);assertNull(g.offer("Vire à esquerda",2000))
  g.setVisible(true);p.begin("r",Phase.TO_DESTINATION,true,29)
  assertFalse(g.canOffer());assertNull(g.offer("Siga em frente",3000))
 }
}
