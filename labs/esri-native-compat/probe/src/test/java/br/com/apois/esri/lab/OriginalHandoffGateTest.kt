package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class OriginalHandoffGateTest{
 @Test fun requiresExactCloseAndNewProof(){
  val g=OriginalHandoffGate("ride")
  val a=g.begin(Operation.OPEN_ORIGINAL_PIN,RideEvidence("ride","motorista_chegou",1))!!
  assertNull(g.begin(Operation.OPEN_ORIGINAL_PIN,a.evidence))
  assertFalse(g.consume(a,RideEvidence("ride","motorista_chegou",2)))
  assertFalse(g.acknowledge(a,false));assertTrue(g.acknowledge(a,true))
  assertFalse(g.consume(a,RideEvidence("other","motorista_chegou",2)))
  assertFalse(g.consume(a,RideEvidence("ride","motorista_chegou",1)))
  assertFalse(g.consume(a,RideEvidence("ride","em_viagem",2)))
  assertTrue(g.consume(a,RideEvidence("ride","motorista_chegou",3)))
  assertFalse(g.consume(a,RideEvidence("ride","motorista_chegou",4)))
 }
 @Test fun onlyConfirmedFinishAndRating(){
  val g=OriginalHandoffGate("ride")
  assertNull(g.begin(Operation.OPEN_ORIGINAL_FINISH,RideEvidence("ride","motorista_chegou",1)))
  assertNull(g.begin(Operation.OPEN_ORIGINAL_RATING,RideEvidence("ride","em_viagem",2)))
  val a=g.begin(Operation.OPEN_ORIGINAL_FINISH,RideEvidence("ride","em_viagem",2))!!
  assertTrue(g.acknowledge(a,true))
  assertFalse(g.consume(a,RideEvidence("ride","finalizada",3)))
  g.close();assertFalse(g.consume(a,RideEvidence("ride","em_viagem",4)))
 }
}
