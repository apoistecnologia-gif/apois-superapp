package br.com.apois.esri.lab

import android.os.SystemClock
import com.arcgismaps.httpcore.Interceptor
import com.arcgismaps.httpcore.Chain
import com.arcgismaps.httpcore.Response
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.SpatialReference
import com.arcgismaps.tasks.networkanalysis.RouteTask
import com.arcgismaps.tasks.networkanalysis.RouteResult
import com.arcgismaps.tasks.networkanalysis.Stop
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.IOException

// Candidate only: SDK interceptor is NOT registered. It does not attach a
// commercial token. It must not be activated until redirect/header/cache
// semantics and actual SDK form/output compatibility are demonstrated.
internal class ProxyRouteInterceptor(private val slot:ProxyGrantSlot):Interceptor {
    override fun intercept(chain:Chain):Response {
        val req=chain.request()
        val match=slot.classify(req.url)
        if(match==ProxyGrantSlot.Match.UNRELATED)return chain.proceed(req)
        val credential=slot.authorize(req.url,SystemClock.elapsedRealtime())
            ?:throw IOException("route authorization unavailable")
        // Never share the original session with the SDK. Strip ambient credentials
        // on the gateway route; redirect behavior still requires physical proof.
        val builder=req.newBuilder()
        for(h in req.headers)if(h.name.equals("Authorization",true)||h.name.equals("Cookie",true)||h.name.equals("Proxy-Authorization",true)||h.name.equals("X-APOIS-Route-Grant",true))builder.removeHeader(h.name)
        for(p in req.parameters)if(p.name.equals("token",true)||p.name.equals("access_token",true)||p.name.equals("api_key",true)||p.name.equals("apikey",true))builder.removeParameter(p.name)
        val changed=builder
            .setHeader("X-APOIS-Route-Grant",credential.grant)
            .setHeader("Cache-Control","no-store")
            .build()
        return chain.proceed(changed)
    }
}
internal fun interface ProxyGrantIssuer {
    suspend fun issue(intent:RouteIntent):ProxyGrantSlot.Credential?
}
internal class ProxyRouteCandidate(
    private val policy:GuidancePolicy,private val slot:ProxyGrantSlot,
    private val issuer:ProxyGrantIssuer,private val verifiedCurrent:(RouteIntent)->Boolean
){
    private val singleFlight=Mutex()
    private fun live(i:RouteIntent):Boolean=policy.accepts(i.lease)&&
        (i.reroute==null||policy.isPending(i.reroute))&&runCatching{verifiedCurrent(i)}.getOrDefault(false)
    private fun point(p:ValePoint)=Point(p.longitude,p.latitude,SpatialReference.wgs84())
    private fun stopPoint(s:Stop):ValePoint?{
        val p=s.geometry?:return null
        if(p.spatialReference?.wkid!=4326)return null
        return ValePoint(p.x,p.y).takeIf{it.inside()}
    }
    suspend fun solve(intent:RouteIntent):RouteResult?=singleFlight.withLock {
        if(!ENABLED||!intent.valid(SystemClock.elapsedRealtime())||!live(intent))return@withLock null
        try{
            withTimeoutOrNull(12000L){
                val credential=issuer.issue(intent)?:return@withTimeoutOrNull null
                currentCoroutineContext().ensureActive()
                if(!live(intent)||!intent.valid(SystemClock.elapsedRealtime())||!slot.install(credential,SystemClock.elapsedRealtime()))return@withTimeoutOrNull null
                try{
                    val task=RouteTask(slot.url)
                    try{
                        val params=task.createDefaultParameters().getOrNull()?:return@withTimeoutOrNull null
                        if(!live(intent)||slot.authorize(slot.url,SystemClock.elapsedRealtime())==null)return@withTimeoutOrNull null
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
                        if(!live(intent)||!result.directionsLanguage.equals("pt-BR",ignoreCase=true))return@withTimeoutOrNull null
                        val route=result.routes.singleOrNull()?:return@withTimeoutOrNull null
                        if(route.stops.size!=2||route.routeGeometry==null||route.directionManeuvers.isEmpty())return@withTimeoutOrNull null
                        val first=stopPoint(route.stops.first())?:return@withTimeoutOrNull null
                        val last=stopPoint(route.stops.last())?:return@withTimeoutOrNull null
                        result.takeIf{intent.matchesStops(first,last)}
                    }finally{task.cancelLoad()}
                }finally{slot.clear(credential)}
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    companion object {private const val ENABLED=false}
}
