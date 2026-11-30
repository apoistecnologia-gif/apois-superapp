package br.com.apois.esri.lab

import android.os.SystemClock
import com.arcgismaps.ApiKey
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.SpatialReference
import com.arcgismaps.tasks.networkanalysis.RouteTask
import com.arcgismaps.tasks.networkanalysis.Stop
import com.arcgismaps.tasks.networkanalysis.RouteResult
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull

// Not installed. No credential source, global API key, logging, storage,
// or default authorization. Future server authorization must validate exact
// identity, ride, endpoints, provider terms, quota, and short-lived scope.
internal fun interface RouteCredentialIssuer {
    suspend fun issue(intent:RouteIntent):ApiKey?
}
internal class EsriRouteCandidate(private val policy:GuidancePolicy,private val issuer:RouteCredentialIssuer,
    private val verifiedCurrent:(RouteIntent)->Boolean) {
    private val singleFlight=Mutex()
    private fun live(i:RouteIntent):Boolean = policy.accepts(i.lease)&&
        (i.reroute==null||policy.isPending(i.reroute))&&runCatching{verifiedCurrent(i)}.getOrDefault(false)
    private fun point(p:ValePoint)=Point(p.longitude,p.latitude,SpatialReference.wgs84())
    private fun stopPoint(s:Stop):ValePoint? {
        val p=s.geometry?:return null
        if(p.spatialReference?.wkid!=4326)return null
        return ValePoint(p.x,p.y).takeIf{it.inside()}
    }
    suspend fun solve(intent:RouteIntent):RouteResult?=singleFlight.withLock {
        // Explicitly disabled even if a caller supplies an issuer.
        if(!ONLINE_ENABLED||!intent.valid(SystemClock.elapsedRealtime())||!live(intent))return@withLock null
        try {
            withTimeoutOrNull(12000L){
                val key=issuer.issue(intent)?:return@withTimeoutOrNull null
                currentCoroutineContext().ensureActive()
                if(!live(intent)||!intent.valid(SystemClock.elapsedRealtime()))return@withTimeoutOrNull null
                val task=RouteTask(ROUTE_ENDPOINT)
                task.apiKey=key
                try {
                    val params=task.createDefaultParameters().getOrNull()?:return@withTimeoutOrNull null
                    if(!live(intent)||!intent.valid(SystemClock.elapsedRealtime()))return@withTimeoutOrNull null
                    val mode=task.getRouteTaskInfo().travelModes.singleOrNull{it.name=="Driving Time"}?:return@withTimeoutOrNull null
                    TrackerSurface(policy,intent.lease).configure(params)
                    params.travelMode=mode
                    params.outputSpatialReference=SpatialReference.wgs84()
                    params.findBestSequence=false
                    params.preserveFirstStop=true
                    params.preserveLastStop=true
                    params.setStops(listOf(Stop(point(intent.origin)),Stop(point(intent.target.point))))
                    val result=task.solveRoute(params).getOrNull()?:return@withTimeoutOrNull null
                    currentCoroutineContext().ensureActive()
                    if(!live(intent))return@withTimeoutOrNull null
                    val route=result.routes.singleOrNull()?:return@withTimeoutOrNull null
                    if(route.stops.size!=2||route.routeGeometry==null||route.directionManeuvers.isEmpty())return@withTimeoutOrNull null
                    val first=stopPoint(route.stops.first())?:return@withTimeoutOrNull null
                    val last=stopPoint(route.stops.last())?:return@withTimeoutOrNull null
                    result.takeIf{intent.matchesStops(first,last)}
                }finally{task.apiKey=null;task.cancelLoad()}
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    companion object {
        private const val ONLINE_ENABLED=false
        private const val ROUTE_ENDPOINT="https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World"
    }
}
