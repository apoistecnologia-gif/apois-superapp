package br.com.apois.esri.lab

import br.com.apois.navigation.lab.NativeRideReads
import br.com.apois.navigation.lab.RoutingIdentity
import br.com.apois.navigation.lab.nativeRideUuid
import br.com.apois.navigation.lab.NativeDriverReadSource
import br.com.apois.navigation.lab.NativeSupabaseRideReader
import android.os.SystemClock

// Shared original authenticated reader; no PIN, passenger data, coordinates,
// tokens, writes, or new endpoints. Only car rides with no intermediate stops.
internal data class EsriVerifiedState(val identity:RoutingIdentity,val rideId:String,val status:String,val verifiedAt:Long){
    fun fresh(now:Long):Boolean=verifiedAt>=0&&now>=verifiedAt&&now-verifiedAt<=15000L
}
internal suspend fun verifyEsriRideState(
    reads:NativeRideReads,rideId:String,expected:RoutingIdentity,current:()->Boolean,clock:()->Long
):EsriVerifiedState? {
    if(!nativeRideUuid.matches(rideId))return null
    val began=clock()
    fun live():Boolean {
        val now=clock()
        return began>=0&&now>=began&&now-began<=5000L&&runCatching{current()}.getOrDefault(false)
    }
    if(!live())return null
    val auth=reads.userId()?.takeIf{nativeRideUuid.matches(it)}?:return null
    if(!live())return null
    val profile=reads.profile()?:return null
    if(!live()||!nativeRideUuid.matches(profile.driverId)||!nativeRideUuid.matches(profile.profileUserId))return null
    val identity=RoutingIdentity(auth,profile.profileUserId,profile.driverId)
    if(identity!=expected)return null
    val row=reads.ride(rideId)?:return null
    if(!live()||row.id!=rideId||row.category!="carros"||row.intermediateStops!=0)return null
    // Match the exact server pilot_proof predicate. A partially assigned
    // ride is not sufficient to authorize a native route or original UI action.
    if(row.driverId!=profile.driverId||row.acceptedDriverId!=profile.driverId)return null
    if(row.status !in setOf("motorista_a_caminho","motorista_chegou","em_viagem","finalizada","cancelada"))return null
    if(reads.userId()!=auth||!live())return null
    return EsriVerifiedState(identity,rideId,row.status,clock())
}

// Private construction; only a successful read through the original reader
// may create host authority. No caller-provided raw status accepted by host.
internal class EsriAuthenticatedProof private constructor(
    val state:EsriVerifiedState,private val stamp:NativeDriverReadSource.Stamp
) {
    fun current():Boolean=state.fresh(SystemClock.elapsedRealtime())&&NativeDriverReadSource.current(stamp)
    fun sameScope(other:EsriAuthenticatedProof):Boolean=stamp.matches(other.stamp)&&
        state.identity==other.state.identity&&state.rideId==other.state.rideId
    fun evidence()=RideEvidence(state.rideId,state.status,state.verifiedAt)
    companion object {
        suspend fun read(reader:NativeSupabaseRideReader,rideId:String,expected:RoutingIdentity):EsriAuthenticatedProof? {
            val stamp=NativeDriverReadSource.stamp()?:return null
            val state=reader.verifyEsriState(rideId,expected,stamp)?:return null
            return EsriAuthenticatedProof(state,stamp).takeIf{it.current()}
        }
    }
}
