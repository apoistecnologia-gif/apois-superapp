package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class MotionInputTest {
    @Test fun missingMotionDoesNotBecomeZeroOrNorth(){
        assertFalse(MotionInput.usable(null,90.0))
        assertFalse(MotionInput.usable(0.0,null))
        assertFalse(MotionInput.usable(null,null))
        assertFalse(MotionInput.usable(Double.NaN,90.0))
        assertFalse(MotionInput.usable(2.0,Double.NaN))
    }
    @Test fun measuredStationaryAndMovingValues(){
        assertTrue(MotionInput.usable(0.0,0.0))
        assertTrue(MotionInput.usable(12.0,359.9))
        assertFalse(MotionInput.usable(-1.0,0.0))
        assertFalse(MotionInput.usable(1.0,-1.0))
        assertFalse(MotionInput.usable(1.0,360.0))
        assertFalse(MotionInput.usable(Double.POSITIVE_INFINITY,0.0))
    }
}
