package br.com.apois.esri.lab

import android.content.Context
import android.os.Build
import android.os.Looper
import android.widget.FrameLayout
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import br.com.apois.navigation.lab.NativeSupabaseRideReader
import br.com.apois.navigation.lab.RoutingIdentity
import com.arcgismaps.mapping.ArcGISMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

// In-process only. Never installed by this HML build, no JS/Intent entry,
// no global key, no fallback launch or real ride mutation. The supplied
// issuer and target verifier must be server-authorized before activation.
internal data class EsriTargetGrant(val point:ValePoint,val source:TargetSource,val current:()->Boolean)
internal class EsriHostOpening(
    private val owner:LifecycleOwner,
    private val policy:GuidancePolicy,
    private val reader:NativeSupabaseRideReader,
    private val slot:ProxyGrantSlot,
    private val issuer:ProxyGrantIssuer,
    private val resolveTarget:suspend (EsriAuthenticatedProof,Phase)->EsriTargetGrant?=EsriTargetResolver()::resolve,
    private val resolveMap:suspend (RouteIntent)->ArcGISMap?,
    private val hostCurrent:()->Boolean,
    private val container:FrameLayout
){
    private val work=OpenWorkGate()
    private var active:EsriHostAttachment?=null
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private var closed=false
    private var handoffStarted=false
    fun detached():Boolean {main();return active?.isDetached()?:true}
    fun handoffPending():Boolean {main();return handoffStarted}
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    // Transport adapter for the existing WebView controller. The session
    // reference is native-owned; no caller-supplied status or operation data.
    suspend fun openForOriginal(context:Context,reference:EsriHandoffReference,identity:RoutingIdentity,
        webSpeechStopped:Boolean,voiceEnabled:Boolean,emit:(Map<String,Any>)->Unit):EsriHostAttachment?{
        if(!reference.valid())return null
        return open(context,reference.rideId,reference.phase,identity,webSpeechStopped,voiceEnabled,
            {op,evidence->reference.event(op,evidence)?.let(emit)},
            {evidence->reference.external(evidence)?.let(emit)})
    }
    suspend fun open(context:Context,rideId:String,phase:Phase,identity:RoutingIdentity,
        webSpeechStopped:Boolean,voiceEnabled:Boolean,openExisting:(Operation,RideEvidence)->Unit,external:(RideEvidence)->Unit):EsriHostAttachment?{
        main()
        if(closed||!OPENING_ENABLED||Build.VERSION.SDK_INT<29||!webSpeechStopped)return null
        val ticket=work.begin()?:return null
        var coordinator:EsriRouteCoordinator?=null
        var lease:Lease?=null
        var candidate:EsriHostAttachment?=null
        var openedMap:ArcGISMap?=null
        var committed=false
        fun live()=work.current(ticket)&&owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)&&runCatching{hostCurrent()}.getOrDefault(false)
        try{
            if(!live())return null
            val first=EsriAuthenticatedProof.read(reader,rideId,identity)?:return null
            fun stageMatches(p:EsriAuthenticatedProof)=when(phase){
                Phase.TO_PICKUP -> p.state.status in setOf("motorista_a_caminho","motorista_chegou")
                Phase.TO_DESTINATION -> p.state.status=="em_viagem"
            }
            if(!live()||!stageMatches(first)||!first.current())return null
            val target=withTimeoutOrNull(5000L){resolveTarget(first,phase)}?:return null
            fun targetCurrent()=runCatching{target.current()&&hostCurrent()}.getOrDefault(false)
            if(!targetCurrent()||!target.point.inside()||target.source !in setOf(TargetSource.USER_PIN,TargetSource.ESRI_STORED_AUTHORIZED))return null
            if(!live()||!first.current()||!targetCurrent())return null
            val leg=policy.begin(rideId,phase,true,Build.VERSION.SDK_INT)?:return null
            lease=leg
            // Obtain a fresh original GPS fix before requesting a paid map session.
            val mapProof=EsriAuthenticatedProof.read(reader,rideId,identity)?:return null
            if(!live()||!first.sameScope(mapProof)||!mapProof.current()||!stageMatches(mapProof)||!targetCurrent())return null
            val mapFix=EsriHostIngress.awaitInitial{live()&&mapProof.current()&&targetCurrent()}?:return null
            val approved=ApprovedTarget(leg,target.point,target.source)
            val pos=mapFix.position
            if(pos.spatialReference?.wkid!=4326)return null
            val mapIntent=RouteIntent(leg,ValePoint(pos.x,pos.y),approved,mapFix.elapsedMs)
            if(!mapIntent.valid(android.os.SystemClock.elapsedRealtime()))return null
            val map=withTimeoutOrNull(22000L){resolveMap(mapIntent)}?:return null
            openedMap=map
            // Refresh server proof and GPS after map load; never route from a stale pre-map fix.
            val preSolve=EsriAuthenticatedProof.read(reader,rideId,identity)?:return null
            if(!live()||!first.sameScope(preSolve)||!preSolve.current()||!stageMatches(preSolve)||!targetCurrent())return null
            val origin=EsriHostIngress.awaitInitial{live()&&preSolve.current()&&targetCurrent()}?:return null
            val routes=EsriRouteCoordinator(policy,approved,slot,issuer){intent->
                intent.lease==leg&&targetCurrent()&&(candidate?.authorizedForRoute()?: (live()&&preSolve.current()))
            }
            coordinator=routes
            val prepared=routes.prepareInitial(origin)?:return null
            currentCoroutineContext().ensureActive()
            val finalProof=EsriAuthenticatedProof.read(reader,rideId,identity)?:return null
            if(!live()||!preSolve.sameScope(finalProof)||!finalProof.current()||!stageMatches(finalProof)||!targetCurrent())return null
            val handoff=OriginalHandoffGate(rideId)
            val mount=EsriPanelMount(container)
            val attachment=EsriHostAttachment.open(context,owner,policy,leg,finalProof,reader,map,routes,prepared,mount,
                webSpeechStopped,voiceEnabled,::targetCurrent,{op,evidence->
                    val current=active
                    val before=current?.authenticatedProof()
                    if(!closed&&current!=null&&current===candidate&&before!=null&&before.state.rideId==evidence.rideId){
                        val t=handoff.begin(op,evidence)
                        if(t!=null){
                            // Lock out opening of a new leg before closing this panel.
                            handoffStarted=true
                            work.close()
                            val ack=runCatching{current.close()}.getOrDefault(false)
                            if(ack)active=null
                            if(handoff.acknowledge(t,ack)){
                                scope.launch{
                                    try{
                                        val next=EsriAuthenticatedProof.read(reader,rideId,identity)
                                        if(!closed&&owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)&&next!=null&&before.sameScope(next)&&next.current()&&hostCurrent()&&
                                            handoff.consume(t,next.evidence()))openExisting(op,next.evidence())
                                    }catch(e:CancellationException){throw e}catch(_:Exception){handoff.close()}
                                }
                            }
                        }
                    }
                },{
                    val current=active
                    val before=current?.authenticatedProof()
                    if(!closed&&current===candidate&&current!=null&&before!=null&&targetCurrent()){
                        handoffStarted=true
                        work.close()
                        if(runCatching{current.close()}.getOrDefault(false)){
                            active=null
                            scope.launch{
                                val next=EsriAuthenticatedProof.read(reader,rideId,identity)
                                if(!closed&&owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)&&
                                    next!=null&&before.sameScope(next)&&next.current()&&stageMatches(next)&&hostCurrent()&&targetCurrent())external(next.evidence())
                            }
                        }
                    }
                })?:return null
            candidate=attachment
            if(!work.commit(ticket))return null
            active=attachment;committed=true
            return attachment
        }catch(e:CancellationException){throw e}catch(_:Exception){return null}
        finally{
            if(!committed){
                // Keep a failed-detach owner for explicit cleanup acknowledgement.
                candidate?.let{if(!runCatching{it.close()}.getOrDefault(false))active=it}
                coordinator?.close();lease?.let(policy::revokeIfCurrent)
                openedMap?.let(::releaseEsriMap)
                work.finish(ticket)
            }
        }
    }
    // The future host must detach the view and obtain explicit close
    // acknowledgement before external navigation or a new leg opens.
    fun closeAcknowledged():Boolean{
        main();closed=true;scope.cancel();work.close()
        val current=active?:return true
        val acknowledged=runCatching{current.close()}.getOrDefault(false)
        if(acknowledged)active=null
        return acknowledged
    }
    fun close(){closeAcknowledged()}
    companion object{private const val OPENING_ENABLED=false}
}
