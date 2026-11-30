package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class SessionBoundaryTest {
 @Test fun pauseAndResumeInvalidateOldWork(){
  val s=SessionBoundary();val a=s.resume()!!
  assertTrue(s.accepts(a));assertNull(s.resume())
  s.pause();assertFalse(s.accepts(a))
  val b=s.resume()!!;assertFalse(s.accepts(a));assertTrue(s.accepts(b))
  s.close();assertFalse(s.accepts(b));assertNull(s.resume())
 }
 @Test fun noReopenAfterClose(){
  val s=SessionBoundary();s.close();s.pause();assertNull(s.resume())
 }
}
