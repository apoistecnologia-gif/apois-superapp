package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class SpeechReadinessTest {
 @Test fun threadSafeSnapshotExpiresAndRejectsOldGeneration(){
    val s=SpeechReadiness();val a=SessionTicket(1);val b=SessionTicket(2)
    assertFalse(s.ready(a,1000))
    s.update(a,1000,true)
    assertTrue(s.ready(a,1000));assertFalse(s.ready(a,999));assertFalse(s.ready(b,1000))
    assertTrue(s.ready(a,6000));assertFalse(s.ready(a,6001))
    s.clear();assertFalse(s.ready(a,2000))
    s.update(b,3000,true);assertFalse(s.ready(a,3000));assertTrue(s.ready(b,3000))
    s.update(b,3000,false);assertFalse(s.ready(b,3000))
 }
}
