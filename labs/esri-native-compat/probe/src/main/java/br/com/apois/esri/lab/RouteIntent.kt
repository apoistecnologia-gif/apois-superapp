package br.com.apois.esri.lab

import kotlin.math.*

internal enum class TargetSource { USER_PIN, ESRI_STORED_AUTHORIZED, GOOGLE, UNKNOWN, ESRI_TEMPORARY }
internal data class ValePoint(val longitude:Double,val latitude:Double){
    fun inside():Boolean=longitude.isFinite()&&latitude.isFinite()&&longitude in -40.8..-40.2&&latitude in -9.65..-9.1
    fun distanceMeters(other:ValePoint):Double {
        val a=Math.toRadians(latitude);val b=Math.toRadians(other.latitude)
        val dl=Math.toRadians(other.longitude-longitude)
        val h=(sin((b-a)/2).pow(2)+cos(a)*cos(b)*sin(dl/2).pow(2)).coerceIn(0.0,1.0)
        return 12742000.0*asin(sqrt(h))
    }
}
// Synthetic contract only. Actual target authorization must be checked by
// the server; a local enum or Boolean does not establish licensed provenance.
internal data class ApprovedTarget(val lease:Lease,val point:ValePoint,val source:TargetSource)
internal data class RouteIntent(val lease:Lease,val origin:ValePoint,val target:ApprovedTarget,
    val fixElapsedMs:Long,val reroute:RerouteTicket?=null){
    fun valid(now:Long):Boolean = lease.rideId.isNotBlank()&&lease==target.lease&&
        origin.inside()&&target.point.inside()&&origin.distanceMeters(target.point)>=5.0&&
        target.source in setOf(TargetSource.USER_PIN,TargetSource.ESRI_STORED_AUTHORIZED)&&
        fixElapsedMs>=0&&now>=fixElapsedMs&&now-fixElapsedMs<=5000L&&
        (reroute==null||reroute.lease==lease)
    fun matchesStops(first:ValePoint,last:ValePoint):Boolean =
        first.inside()&&last.inside()&&origin.distanceMeters(first)<=150.0&&target.point.distanceMeters(last)<=150.0
}
