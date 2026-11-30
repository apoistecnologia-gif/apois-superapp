package br.com.apois.esri.lab

import android.os.Looper
import android.os.SystemClock
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.arcgismaps.location.Location
import com.arcgismaps.navigation.RouteTracker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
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
internal data class HostFix(val location:Location,val sequence:Long,val elapsedMs:Long)
internal class NavigationSession(
    private val owner:LifecycleOwner,
    private val panel:NavigationPanel,
    private val policy:GuidancePolicy,
    private val lease:Lease,
    private val tracker:RouteTracker,
    private val speech:HostSpeech,
    private val onRerouteRequested:(RerouteTicket,HostFix)->Unit
):DefaultLifecycleObserver {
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
    override fun onResume(owner:LifecycleOwner) {
        mainThread()
        if(closed||!policy.accepts(lease))return
        val ticket=boundary.resume()?:return
        current=ticket
        voice.setVisible(true)
        surface.audioReady(tracker){accepts(ticket)&&voice.canOffer()&&speech.ready()}
        foreground=scope.launch {
            launch {
                observeGuidance(tracker,policy,lease){frame->
                    if(accepts(ticket))panel.render(frame)
                }
            }
            launch {
                surface.observeVoice(tracker){_,text->
                    if(accepts(ticket)){
                        voice.setEngineReady(speech.ready())
                        voice.offer(text,SystemClock.elapsedRealtime())?.let { approved->
                            speech.offer(lease,approved){accepts(ticket)&&voice.canOffer()}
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
                    // Check readiness before calling trackLocation, which may emit voice.
                    voice.setEngineReady(speech.ready())
                    if(!surface.track(tracker,fix.location)||!accepts(ticket))return@collect
                    val status=tracker.trackingStatus.value?:return@collect
                    policy.observe(lease,Fix(fix.sequence,fix.elapsedMs,fix.location.horizontalAccuracy,status.isOnRoute),SystemClock.elapsedRealtime())?.let { request->
                        if(accepts(ticket))onRerouteRequested(request,fix)
                    }
                }
            }
        }
    }
    // Existing host GPS service feeds this; no second location subscription.
    fun submitFix(fix:HostFix):Boolean {
        mainThread()
        val ticket=current?:return false
        if(!accepts(ticket))return false
        return fixes.tryEmit(ticket to fix)
    }
    override fun onPause(owner:LifecycleOwner){pause()}
    override fun onStop(owner:LifecycleOwner){pause()}
    private fun pause(){
        mainThread()
        boundary.pause();current=null
        voice.setVisible(false);voice.setEngineReady(false)
        foreground?.cancel();foreground=null
        tracker.setSpeechEngineReadyCallback { false }
        policy.suspendTracking(lease)
        speech.stop(lease)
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
            panel.mapView.onDestroy(owner)
            attached=false
        }
    }
    override fun onDestroy(owner:LifecycleOwner){close()}
}
