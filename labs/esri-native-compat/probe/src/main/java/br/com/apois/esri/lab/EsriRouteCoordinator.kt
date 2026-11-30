package br.com.apois.esri.lab

import android.os.SystemClock
import com.arcgismaps.tasks.networkanalysis.RouteResult
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

// One instance per approved leg. A trusted host must establish the target
// provenance and server authorization; no provider or credential installed.
internal class EsriRouteCoordinator(
    private val policy:GuidancePolicy,
    private val target:ApprovedTarget,
    slot:ProxyGrantSlot,
    issuer:ProxyGrantIssuer,
    private val authority:(RouteIntent)->Boolean
){
    internal class Prepared internal constructor(internal val result:RouteResult,internal val at:Long,internal val intent:RouteIntent)
    private val work=RouteWorkGate()
    private var issued:Prepared?=null
    private var consumed=false
    private var closed=false
    private var inFlight:RouteWorkGate.Ticket?=null
    private fun live(i:RouteIntent):Boolean = !closed&&i.target==target&&policy.accepts(target.lease)&&
        (i.reroute==null||policy.isPending(i.reroute))&&runCatching{authority(i)}.getOrDefault(false)
    private val solver=ProxyRouteCandidate(policy,slot,issuer,::live)
    private fun intent(fix:HostFix,ticket:RerouteTicket?):RouteIntent? {
        // Initial route requires a verified fresh position, not motion.
        // Reroutes still require a complete tracker-grade fix.
        if(ticket!=null&&fix.location?.let{TrackerSurface(policy,target.lease).validFix(it)}!=true)return null
        val p=fix.position
        if(p.spatialReference?.wkid!=4326)return null
        return RouteIntent(target.lease,ValePoint(p.x,p.y),target,fix.elapsedMs,ticket)
            .takeIf{it.valid(SystemClock.elapsedRealtime())&&live(it)}
    }
    suspend fun prepareInitial(fix:HostFix):Prepared? {
        val i=intent(fix,null)?:return null
        val t=work.beginInitial()?:return null
        inFlight=t
        var success=false
        try{
            val result=solver.solve(i)?:return null
            currentCoroutineContext().ensureActive()
            if(!work.current(t)||!live(i))return null
            val p=Prepared(result,SystemClock.elapsedRealtime(),i)
            issued=p;success=true
            return p
        }finally{
            work.finish(t,success)
            if(inFlight==t)inFlight=null
        }
    }
    // Reference identity ties the result to this coordinator's own solve.
    // This is not a cryptographic/provider authorization or a persistence grant.
    fun consumeInitial(p:Prepared,lease:Lease):RouteResult? {
        val now=SystemClock.elapsedRealtime()
        if(closed||consumed||issued!==p||target.lease!=lease||!policy.accepts(lease)||
            now<p.at||now-p.at>5000L||!live(p.intent)){issued=null;return null}
        if(!work.consumeInitial())return null
        consumed=true;issued=null
        return p.result
    }
    suspend fun replacement(ticket:RerouteTicket,fix:HostFix):RouteResult? {
        if(!consumed||ticket.lease!=target.lease)return null
        val i=intent(fix,ticket)?:return null
        val t=work.beginReplacement()?:return null
        inFlight=t
        try{
            val result=solver.solve(i)?:return null
            currentCoroutineContext().ensureActive()
            return result.takeIf{work.current(t)&&live(i)}
        }catch(e:CancellationException){throw e}
        finally{
            work.finish(t,false)
            if(inFlight==t)inFlight=null
        }
    }
    fun cancelReplacement(){if(inFlight?.replacement==true)work.cancel()}
    fun close(){closed=true;issued=null;work.close()}
}
