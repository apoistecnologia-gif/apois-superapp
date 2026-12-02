package br.com.apois.navigation.lab
import org.junit.Test
import org.junit.Assert.*
class EarlyFinishPolicyTest{
 @Test fun earlyDropOffIsAllowedOnlyDuringTrip(){
  for(phase in RidePhase.values())for(arrived in listOf(false,true))for(busy in listOf(false,true)){
   val expected=if(phase!=RidePhase.TRIP||busy)FinishPrompt.BLOCKED else if(arrived)FinishPrompt.READY else FinishPrompt.CONFIRM_EARLY
   assertEquals(expected,finishPrompt(phase,busy,arrived))
  }
 }
 @Test fun officialHostRemainsSoleCompletionAuthority(){
  assertEquals(RideAction.RETURN,finishAction(true))
  assertEquals(RideAction.FINISH,finishAction(false))
  val ride=RideSnapshot("fixture-ride",RidePhase.TRIP,1,"Destino",null,null)
  assertNotNull(ride.intent(RideAction.FINISH))
  assertNull(ride.copy(phase=RidePhase.PICKUP).intent(RideAction.FINISH))
  assertNull(ride.copy(busy=true).intent(RideAction.FINISH))
 }
}
