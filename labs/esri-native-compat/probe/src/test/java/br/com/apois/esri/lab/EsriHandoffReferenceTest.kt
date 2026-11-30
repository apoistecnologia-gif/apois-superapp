package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class EsriHandoffReferenceTest {
 private val ride="00000000-0000-4000-8000-000000000001"
 private val session="00000000-0000-4000-8000-000000000002"
 private fun ref(phase:Phase)=EsriHandoffReference(session,ride,phase,0L)
 private fun e(status:String)=RideEvidence(ride,status,100L)
 @Test fun exactOriginalActionsNeverUseLegacyMutatingFinish(){
  val pickup=ref(Phase.TO_PICKUP)
  val trip=ref(Phase.TO_DESTINATION)
  val pin=pickup.event(Operation.OPEN_ORIGINAL_PIN,e("motorista_chegou"))!!
  assertEquals(setOf("sessionId","rideId","revision","action"),pin.keys)
  assertEquals("OPEN_PIN",pin["action"])
  assertEquals("ESRI_OPEN_FINISH",trip.event(Operation.OPEN_ORIGINAL_FINISH,e("em_viagem"))!!["action"])
  assertEquals("ESRI_OPEN_RATING",trip.event(Operation.OPEN_ORIGINAL_RATING,e("finalizada"))!!["action"])
  assertNull(trip.event(Operation.OPEN_ORIGINAL_PIN,e("motorista_chegou")))
  assertNull(pickup.event(Operation.OPEN_ORIGINAL_FINISH,e("em_viagem")))
  assertNull(trip.event(Operation.OPEN_ORIGINAL_RATING,e("em_viagem")))
 }
 @Test fun externalIsReturnOnlyAndRequiresExactRide(){
  val trip=ref(Phase.TO_DESTINATION)
  assertEquals("ESRI_RETURN_EXTERNAL",trip.external(e("em_viagem"))!!["action"])
  assertNull(trip.external(e("finalizada")));assertNull(trip.external(e("cancelada")))
  assertNull(trip.external(e("em_viagem").copy(rideId=session)))
  assertNull(trip.copy(sessionId="bad").external(e("em_viagem")))
  assertNull(trip.copy(revision=-1).external(e("em_viagem")))
 }
}
