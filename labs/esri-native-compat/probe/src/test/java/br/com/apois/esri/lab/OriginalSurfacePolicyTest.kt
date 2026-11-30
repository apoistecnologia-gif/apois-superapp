package br.com.apois.esri.lab
import org.junit.Assert.*
import org.junit.Test
class OriginalSurfacePolicyTest {
    @Test fun canceledRideNeverTrapsOriginalUi(){
        for(phase in Phase.entries)assertTrue(OriginalSurfacePolicy.mustDetach(phase,"cancelada"))
    }
    @Test fun confirmedPhaseTransitionReleasesPickup(){
        assertTrue(OriginalSurfacePolicy.mustDetach(Phase.TO_PICKUP,"em_viagem"))
        assertTrue(OriginalSurfacePolicy.mustDetach(Phase.TO_PICKUP,"finalizada"))
        assertFalse(OriginalSurfacePolicy.mustDetach(Phase.TO_PICKUP,"motorista_a_caminho"))
        assertFalse(OriginalSurfacePolicy.mustDetach(Phase.TO_PICKUP,"motorista_chegou"))
    }
    @Test fun tripKeepsOnlyItsOwnStageAndRatingHandoff(){
        assertFalse(OriginalSurfacePolicy.mustDetach(Phase.TO_DESTINATION,"em_viagem"))
        assertFalse(OriginalSurfacePolicy.mustDetach(Phase.TO_DESTINATION,"finalizada"))
        assertTrue(OriginalSurfacePolicy.mustDetach(Phase.TO_DESTINATION,"motorista_chegou"))
        assertTrue(OriginalSurfacePolicy.mustDetach(Phase.TO_DESTINATION,"pendente"))
    }
}
