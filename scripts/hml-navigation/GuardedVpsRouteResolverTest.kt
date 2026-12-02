package br.com.apois.navigation.lab

import org.junit.Test
import org.junit.Assert.*

class GuardedVpsRouteResolverTest{
    private fun id(n:Int)="00000000-0000-4000-8000-"+n.toString().padStart(12,'0')
    private val target=ApprovedIndependentTarget(RoutingIdentity(id(1),id(2),id(3)),id(4),RidePhase.PICKUP,RegionalPoint(-9.4167,-40.5033),RoutingTargetSource.INDEPENDENT_OSM)
    private val grant=VpsNavigationGeneration(target,id(5),id(6),1)
    @Test fun acceptsOnlyIndependentCurrentGeneration(){
        assertTrue(grant.usable())
        assertTrue(grant.copy(target=target.copy(source=RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE)).usable())
        assertFalse(grant.copy(target=target.copy(source=RoutingTargetSource.GOOGLE)).usable())
        assertFalse(grant.copy(target=target.copy(source=RoutingTargetSource.UNKNOWN)).usable())
        assertFalse(grant.copy(generation="invalid").usable())
        assertFalse(grant.copy(evidenceVersion=0).usable())
        assertFalse(grant.copy(evidenceId="invalid").usable())
        assertFalse(grant.copy(target=target.copy(point=RegionalPoint(0.0,0.0))).usable())
    }
}
