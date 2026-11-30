package br.com.apois.esri.lab

import android.os.Looper
import android.os.SystemClock
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.arcgismaps.location.Location
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.Polyline
import com.arcgismaps.navigation.RouteTracker
import com.arcgismaps.tasks.networkanalysis.RouteResult
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch

// Host-owned engine: must serialize with legacy speech and implement its own
// final authorization check immediately before native speak. No new TTS engine.
internal interface HostSpeech {
    fun ready():Boolean
    fun offer(lease:Lease,text:String,stillCurrent:()->Boolean)
    fun stop(lease:Lease)
}
internal data class HostFix(val position:Point,val location:Location?,val sequence:Long,val elapsedMs:Long)
internal class NavigationSession(
    private val owner:LifecycleOwner,
    private val panel:NavigationPanel,
    private val policy:GuidancePolicy,
    private val lease:Lease,
    initialTracker:RouteTracker,
    initialGeometry:Polyline,
    private val speech:HostSpeech,
    private val onRerouteRequested:(RerouteTicket,HostFix)->Unit
):DefaultLifecycleObserver {
    private var tracker=initialTracker
    private var routeGeometry=initialGeometry
    private val boundary=SessionBoundary()
    private val surface=TrackerSurface(policy,lease)
    private val voice=VoiceGate(policy,lease)
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private val fixes=MutableSharedFlow<Pair<SessionTicket,HostFix>>(replay=0,extraBufferCapacity=1,onBufferOverflow=BufferOverflow.DROP_OLDEST)
    private var current:SessionTicket?=null
    private var foreground:Job?=null
    private var attached=false
    private var closed=false
    private var lastSequence=-1L
    private var lastFixMs=-1L
    private var freshFixMs=-1L
    private var positionFixMs=-1L
    private var gpsLostShown=false
    private val engineReadiness=SpeechReadiness()
    private fun mainThread(){check(Looper.myLooper()==Looper.getMainLooper())}
    fun attach():Boolean {
        mainThread()
        if(closed||attached||!policy.accepts(lease))return false
        attached=true
        owner.lifecycle.addObserver(panel.mapView)
        owner.lifecycle.addObserver(this)
        return true
    }
    private fun accepts(t:SessionTicket):Boolean=boundary.accepts(t)&&policy.accepts(lease)
    private fun fresh():Boolean = freshFixMs>=0 && SystemClock.elapsedRealtime()-freshFixMs in 0L..5000L
    override fun onResume(owner:LifecycleOwner) {
        mainThread()
        if(closed||!policy.accepts(lease))return
        val ticket=boundary.resume()?:return
        current=ticket
        freshFixMs=-1;positionFixMs=-1;gpsLostShown=false
        val sessionTracker=tracker
        voice.setVisible(true)
        // The SDK may ask readiness from a different thread. Never touch the main-thread-only host audio permit there.
        surface.audioReady(sessionTracker){engineReadiness.ready(ticket,SystemClock.elapsedRealtime())}
        foreground=scope.launch {
            launch {
                while(accepts(ticket)){
                    delay(1000)
                    if(!accepts(ticket))break
                    if((positionFixMs<0||SystemClock.elapsedRealtime()-positionFixMs !in 0L..5000L)&&!gpsLostShown){
                        gpsLostShown=true
                        voice.setEngineReady(false)
                        engineReadiness.clear()
                        policy.suspendTracking(lease)
                        speech.stop(lease)
                        panel.clearGuidance("GPS indisponível · aguardando sinal")
                    }
                }
            }
            launch {
                observeGuidance(sessionTracker,policy,lease){frame->
                    if(accepts(ticket)&&fresh())panel.render(frame)
                }
            }
            launch {
                surface.observeVoice(sessionTracker){_,text->
                    if(accepts(ticket)&&fresh()){
                        voice.setEngineReady(speech.ready())
                        voice.offer(text,SystemClock.elapsedRealtime())?.let { approved->
                            speech.offer(lease,approved){accepts(ticket)&&fresh()&&voice.canOffer()}
                        }
                    }
                }
            }
            launch {
                fixes.collect {(source,fix)->
                    if(source!=ticket||!accepts(ticket))return@collect
                    val now=SystemClock.elapsedRealtime()
                    if(fix.sequence<=lastSequence||fix.elapsedMs<=lastFixMs||
                        fix.elapsedMs<0||fix.elapsedMs>now||now-fix.elapsedMs>5000)return@collect
                    lastSequence=fix.sequence;lastFixMs=fix.elapsedMs
                    positionFixMs=fix.elapsedMs;gpsLostShown=false
                    val location=fix.location
                    if(location==null||!surface.validFix(location)){
                        // Display the observed position and approved route, but no stale ETA,
                        // snap, voice, arrival hint or reroute until motion is available.
                        freshFixMs=-1;engineReadiness.clear();voice.setEngineReady(false)
                        policy.suspendTracking(lease);speech.stop(lease)
                        panel.showPositionOnly(fix.position,routeGeometry)
                        return@collect
                    }
                    // A validated first fix must make speech ready before trackLocation emits a maneuver.
                    val ready=speech.ready()
                    voice.setEngineReady(ready)
                    freshFixMs=fix.elapsedMs;gpsLostShown=false
                    engineReadiness.update(ticket,fix.elapsedMs,ready)
                    if(!surface.track(sessionTracker,location)){
                        if(accepts(ticket)){
                            freshFixMs=-1;engineReadiness.clear();voice.setEngineReady(false)
                            policy.suspendTracking(lease);speech.stop(lease)
                            panel.clearGuidance("GPS indisponível · aguardando sinal")
                        }
                        return@collect
                    }
                    if(!accepts(ticket)||!fresh())return@collect
                    val status=sessionTracker.trackingStatus.value?:return@collect
                    policy.observe(lease,Fix(fix.sequence,fix.elapsedMs,location.horizontalAccuracy,status.isOnRoute),SystemClock.elapsedRealtime())?.let { request->
                        if(accepts(ticket))onRerouteRequested(request,fix)
                    }
                }
            }
        }
    }
    // Existing host's authenticated backend proof is required. This does not
    // fetch or mutate a ride. Terminal or new-phase evidence revokes this session,
    // but preserves the operation panel for the host-owned PIN/rating handoff.
    fun applyEvidence(evidence:RideEvidence):Boolean {
        mainThread()
        if(closed||!panel.applyEvidence(evidence))return false
        val stage=panel.stage()
        val compatible=when(lease.phase){
            Phase.TO_PICKUP -> stage==RideStage.PICKUP||stage==RideStage.BOARDING
            Phase.TO_DESTINATION -> stage==RideStage.TRIP
        }
        if(!compatible){
            pause()
            policy.revokeIfCurrent(lease)
            panel.clearGuidance(if(stage==RideStage.TERMINAL)"Viagem encerrada" else "Confira a etapa da corrida")
        }
        return true
    }
    // Existing host GPS service feeds this; no second location subscription.
    fun submitFix(fix:HostFix):Boolean {
        mainThread()
        val ticket=current?:return false
        if(!accepts(ticket))return false
        return fixes.tryEmit(ticket to fix)
    }
    // The host must obtain a route from the approved Esri transport for this
    // precise ticket, ride and phase. No service call is made by this module.
    // Invalid, expired or returned-to-route replies cannot swap the tracker.
    fun replaceRoute(ticket:RerouteTicket,result:RouteResult):Boolean {
        mainThread()
        val session=current?:return false
        if(!accepts(session)||ticket.lease!=lease||!policy.isPending(ticket))return false
        val geometry=result.routes.singleOrNull()?.routeGeometry?:run{policy.complete(ticket);return false}
        val replacement=try { surface.create(result) } catch(_:Exception) {
            policy.complete(ticket)
            return false
        }
        if(!policy.complete(ticket))return false
        // Invalidate old collectors and queued speech before installing the new tracker.
        pause()
        tracker=replacement;routeGeometry=geometry
        panel.clearGuidance("Rota atualizada · aguardando GPS")
        onResume(owner)
        return current!=null
    }
    fun rejectRoute(ticket:RerouteTicket):Boolean {
        mainThread()
        val session=current?:return false
        return accepts(session)&&ticket.lease==lease&&policy.complete(ticket)
    }
    override fun onPause(owner:LifecycleOwner){pause()}
    override fun onStop(owner:LifecycleOwner){pause()}
    private fun pause(){
        mainThread()
        val wasActive=current!=null
        boundary.pause();current=null;freshFixMs=-1;positionFixMs=-1;gpsLostShown=false
        engineReadiness.clear()
        voice.setVisible(false);voice.setEngineReady(false)
        foreground?.cancel();foreground=null
        tracker.setSpeechEngineReadyCallback { false }
        policy.suspendTracking(lease)
        if(wasActive){speech.stop(lease);panel.clearGuidance("Navegação pausada")}
    }
    // Arrival hints never invoke this. The host calls it after authenticated
    // confirmation of terminal state/phase change or explicit fallback.
    fun close(){
        mainThread()
        if(closed)return
        closed=true
        pause();boundary.close()
        policy.revokeIfCurrent(lease)
        scope.cancel()
        panel.closePanel()
        if(attached){
            owner.lifecycle.removeObserver(this)
            owner.lifecycle.removeObserver(panel.mapView)
            attached=false
        }
        panel.mapView.onDestroy(owner)
    }
    override fun onDestroy(owner:LifecycleOwner){close()}
}
