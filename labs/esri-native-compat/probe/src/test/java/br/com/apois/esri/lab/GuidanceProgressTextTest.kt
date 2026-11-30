package br.com.apois.esri.lab

import org.junit.Assert.*
import org.junit.Test

class GuidanceProgressTextTest {
    @Test fun formatsMetersKilometersAndMinutes(){
        assertEquals("451 m · 5 min",GuidanceProgressText.describe(450.1,4.2))
        assertEquals("2,5 km · 8 min",GuidanceProgressText.describe(2500.0,8.0))
        assertEquals("0 m · 0 min",GuidanceProgressText.describe(0.0,0.0))
    }
    @Test fun rejectsInvalidMeasurementsWithoutInventingZero(){
        assertEquals("Distância indisponível · Tempo indisponível",GuidanceProgressText.describe(Double.NaN,-1.0))
        assertEquals("Distância indisponível · 3 min",GuidanceProgressText.describe(null,2.5))
        assertEquals("1,0 km · Tempo indisponível",GuidanceProgressText.describe(1000.0,Double.POSITIVE_INFINITY))
    }
}
