package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class OperationGateTest {
 @Test fun noNavigationHintChangesRideState() {
  val g=OperationGate("r")
  assertNull(g.operation())
  assertTrue(g.update(RideEvidence("r","motorista_a_caminho",1)))
  assertNull(g.request(Operation.OPEN_ORIGINAL_FINISH))
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_PIN))
  assertNull(g.request(Operation.OPEN_ORIGINAL_PIN))
  assertFalse(g.update(RideEvidence("wrong","em_viagem",2)))
  assertFalse(g.update(RideEvidence("r","em_viagem",1)))
  assertEquals(RideStage.PICKUP,g.stage())
  assertTrue(g.update(RideEvidence("r","em_viagem",2)))
  assertEquals(Operation.OPEN_ORIGINAL_FINISH,g.operation())
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_FINISH))
  assertEquals(RideStage.TRIP,g.stage())
  assertNull(g.request(Operation.OPEN_ORIGINAL_RATING))
  assertTrue(g.update(RideEvidence("r","finalizada",3)))
  assertEquals(Operation.OPEN_ORIGINAL_RATING,g.operation())
  assertFalse(g.update(RideEvidence("r","em_viagem",4)))
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_RATING))
  assertNull(g.request(Operation.OPEN_ORIGINAL_RATING))
  assertTrue(g.update(RideEvidence("r","finalizada",5)))
  assertNull(g.request(Operation.OPEN_ORIGINAL_RATING))
 }
 @Test fun arrivalRefreshDoesNotReopenPendingPin() {
  val g=OperationGate("r")
  assertTrue(g.update(RideEvidence("r","motorista_a_caminho",1)))
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_PIN))
  assertTrue(g.update(RideEvidence("r","motorista_chegou",2)))
  assertNull(g.request(Operation.OPEN_ORIGINAL_PIN))
 }
 @Test fun repeatedProofAndRegressionCannotReopenOperation() {
  val g=OperationGate("r")
  assertTrue(g.update(RideEvidence("r","motorista_chegou",1)))
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_PIN))
  assertTrue(g.update(RideEvidence("r","motorista_chegou",2)))
  assertNull(g.request(Operation.OPEN_ORIGINAL_PIN))
  assertFalse(g.update(RideEvidence("r","motorista_a_caminho",3)))
  assertTrue(g.update(RideEvidence("r","em_viagem",4)))
  assertNotNull(g.request(Operation.OPEN_ORIGINAL_FINISH))
  assertFalse(g.update(RideEvidence("r","motorista_chegou",5)))
  assertTrue(g.update(RideEvidence("r","em_viagem",6)))
  assertNull(g.request(Operation.OPEN_ORIGINAL_FINISH))
 }
 @Test fun unknownAndCanceledFailClosed() {
  val g=OperationGate("r")
  assertFalse(g.update(RideEvidence("r","pendente",0)))
  assertTrue(g.update(RideEvidence("r","cancelada",1)))
  assertNull(g.operation())
  g.dismiss();assertNull(g.operation())
  assertFalse(g.update(RideEvidence("r","motorista_a_caminho",2)))
 }
}
