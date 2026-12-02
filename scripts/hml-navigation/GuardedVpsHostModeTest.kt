package br.com.apois.navigation.lab
import org.junit.Test
import org.junit.Assert.*
class GuardedVpsHostModeTest{
 @Test fun requiresExactlyOneExplicitRoutingMode(){
  for(l in listOf(false,true))for(g in listOf(false,true))for(lf in listOf(false,true))for(gf in listOf(false,true))for(i in listOf(false,true)){
   val expected=(!l&&g&&!lf&&gf&&!i)||(l&&!g&&lf&&!gf&&!i)||(!l&&!g&&!lf&&!gf&&i)
   assertEquals(expected,navigationModeMatches(l,g,lf,gf,i))
  }
 }
 @Test fun remainsDisabledWithoutExplicitEnablement(){
  assertFalse(installGuardedVpsHostCandidate(false,"invalid",{false},{false},{false}))
 }
}
