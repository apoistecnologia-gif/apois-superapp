package br.com.apois.esri.lab

import android.content.Context
import android.os.Looper
import android.os.Handler
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import br.com.apois.navigation.lab.NativeSupabaseRideReader
import android.os.SystemClock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Job
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.CoroutineStart
import com.arcgismaps.mapping.ArcGISMap

// Compile-only native binding. Not registered as a plugin/Activity. The verified
// original ride controller must eventually supply evidence, a current account
// predicate, approved Esri route/map, and stopped-Web-Speech acknowledgement.
// No login, credentials, provider calls or ride mutations here.
internal class EsriHostAttachment private constructor(
    private val owner:LifecycleOwner,
    val panel:NavigationPanel,
    private val policy:GuidancePolicy,
    private val lease:Lease,
    private val speech:EsriSharedSpeech,
    private val session:NavigationSession,
    private val authority:()->Boolean,
    initialProof:EsriAuthenticatedProof,
    private val reader:NativeSupabaseRideReader,
    private val routes:EsriRouteCoordinator,
    private val mount:EsriPanelMount
):DefaultLifecycleObserver {
    private var proof=initialProof
    private var sourceSubscription:Long?=null
    private var closed=false
    private var detached=false
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    fun isDetached():Boolean {main();return closed&&detached}
    private fun current():Boolean = !closed&&runCatching{proof.current()&&authority()}.getOrDefault(false)
    internal fun authenticatedProof():EsriAuthenticatedProof? {main();return proof.takeIf{current()}}
    internal fun authorizedForRoute():Boolean {main();return current()&&policy.accepts(lease)&&owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)}
    private val handler=Handler(Looper.getMainLooper())
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private val renewals=ProofRefreshGate()
    private var refreshJob:Job?=null
    private var routeJob:Job?=null
    private var routeEpoch=0L
    private val heartbeat=object:Runnable {
        override fun run(){
            if(!current()){close();return}
            if(owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)){
                val ticket=renewals.begin(SystemClock.elapsedRealtime(),proof.state.verifiedAt)
                if(ticket!=null){
                    val previous=proof
                    refreshJob=scope.launch(start=CoroutineStart.LAZY){
                        try {
                            val next=EsriAuthenticatedProof.read(reader,previous.state.rideId,previous.state.identity)
                            if(next!=null&&renewals.accepts(ticket)&&current()&&proof===previous){
                                if(!applyEvidence(next))close()
                            }
                        } catch(e:CancellationException){throw e} catch(_:Exception){
                            // No retry burst; the existing proof expires closed.
                        } finally {
                            if(renewals.finish(ticket))refreshJob=null
                        }
                    }
                    refreshJob?.start()
                }
            }
            handler.postDelayed(this,1000)
        }
    }
    fun applyEvidence(next:EsriAuthenticatedProof):Boolean {
        main()
        if(!current()){close();return false}
        if(!next.current()||!proof.sameScope(next)||next.state.verifiedAt<=proof.state.verifiedAt)return false
        if(!session.applyEvidence(next.evidence()))return false
        proof=next
        // Cancellation or a pickup-to-trip transition observed from the
        // backend must never leave an inert navigation overlay over the
        // original UI. The original controller owns the next operation.
        if(OriginalSurfacePolicy.mustDetach(lease.phase,next.state.status)){
            close()
            return true
        }
        if(!policy.accepts(lease)){
            sourceSubscription?.let(EsriHostIngress::unsubscribe)
            sourceSubscription=null
            cancelReroute();routes.close();speech.close()
            // Preserve terminal panel for original rating UI, but no GPS/voice.
        }
        return true
    }
    private fun requestReroute(ticket:RerouteTicket,fix:HostFix){
        main()
        if(!current()||routeJob!=null||!policy.isPending(ticket)){
            session.rejectRoute(ticket);return
        }
        val epoch=++routeEpoch
        routeJob=scope.launch(start=CoroutineStart.LAZY){
            try{
                val result=routes.replacement(ticket,fix)
                if(epoch!=routeEpoch)return@launch
                if(current()&&result!=null&&policy.isPending(ticket))session.replaceRoute(ticket,result)
                else session.rejectRoute(ticket)
            }catch(e:CancellationException){throw e}
            catch(_:Exception){if(epoch==routeEpoch)session.rejectRoute(ticket)}
            finally{if(epoch==routeEpoch)routeJob=null}
        }
        routeJob?.start()
    }
    private fun cancelReroute(){
        routeEpoch++;routes.cancelReplacement();routeJob?.cancel();routeJob=null
    }
    fun close():Boolean{
        main()
        // Retry ONLY physical removal after an earlier failed detach.
        // Never revive the closed session, GPS, speech or route.
        if(closed){
            if(!detached)detached=runCatching{mount.detach(panel)}.getOrDefault(false)
            return detached
        }
        closed=true
        handler.removeCallbacks(heartbeat)
        renewals.close();refreshJob?.cancel();refreshJob=null;cancelReroute();routes.close();scope.cancel()
        sourceSubscription?.let(EsriHostIngress::unsubscribe);sourceSubscription=null
        owner.lifecycle.removeObserver(this)
        try{session.close()}finally{try{speech.close()}finally{detached=runCatching{mount.detach(panel)}.getOrDefault(false)}}
        return detached
    }
    override fun onPause(owner:LifecycleOwner){
        main();renewals.pause();refreshJob?.cancel();refreshJob=null;cancelReroute()
    }
    override fun onDestroy(owner:LifecycleOwner){close()}
    companion object {
        // Independent fail-closed gate. No caller or flag can enable this prototype.
        private const val ATTACHMENT_ENABLED=false
        fun open(context:Context,owner:LifecycleOwner,policy:GuidancePolicy,lease:Lease,
                 initialProof:EsriAuthenticatedProof,reader:NativeSupabaseRideReader,approvedMap:ArcGISMap,
                 routes:EsriRouteCoordinator,prepared:EsriRouteCoordinator.Prepared,mount:EsriPanelMount,
                 webSpeechStopped:Boolean,voiceEnabled:Boolean,authority:()->Boolean,
                 openExisting:(Operation,RideEvidence)->Unit,external:()->Unit):EsriHostAttachment? {
            check(Looper.myLooper()==Looper.getMainLooper())
            if(!ATTACHMENT_ENABLED||owner.lifecycle.currentState==Lifecycle.State.DESTROYED||
                !policy.accepts(lease)||!initialProof.current()||initialProof.state.rideId!=lease.rideId||
                !runCatching{authority()}.getOrDefault(false))return null
            val initialEvidence=initialProof.evidence()
            val stageMatches=when(lease.phase){
                Phase.TO_PICKUP -> initialEvidence.status in setOf("motorista_a_caminho","motorista_chegou")
                Phase.TO_DESTINATION -> initialEvidence.status=="em_viagem"
            }
            if(!stageMatches)return null
            var candidate:EsriHostAttachment?=null
            fun verifiedCurrent():Boolean=runCatching{candidate?.current()?: (initialProof.current()&&authority())}.getOrDefault(false)
            if(!verifiedCurrent())return null
            val approvedRoute=routes.consumeInitial(prepared,lease)?:return null
            val tracker=runCatching{TrackerSurface(policy,lease).create(approvedRoute)}.getOrNull()?:run{routes.close();return null}
            val speech=EsriSharedSpeech.acquire(lease,webSpeechStopped,voiceEnabled){policy.accepts(lease)&&verifiedCurrent()}?:run{routes.close();return null}
            try{
                val gate=OperationGate(lease.rideId)
                val panel=NavigationPanel(context,policy,lease,gate,{op,proof->
                    if(verifiedCurrent())openExisting(op,proof)
                },{if(verifiedCurrent())external()})
                val geometry=checkNotNull(approvedRoute.routes.single().routeGeometry)
                val session=NavigationSession(owner,panel,policy,lease,tracker,geometry,speech){ticket,fix->
                    if(verifiedCurrent())candidate?.requestReroute(ticket,fix)
                }
                val attachment=EsriHostAttachment(owner,panel,policy,lease,speech,session,authority,initialProof,reader,routes,mount)
                candidate=attachment
                check(panel.applyEvidence(initialEvidence))
                check(panel.setApprovedMap(approvedMap))
                attachment.sourceSubscription=EsriHostIngress.subscribe(
                    {attachment.current()&&policy.accepts(lease)},session::submitFix,{attachment.close()})
                check(attachment.sourceSubscription!=null)
                check(mount.mount(panel))
                check(session.attach())
                owner.lifecycle.addObserver(attachment)
                attachment.handler.post(attachment.heartbeat)
                return attachment
            }catch(_:Exception){
                if(candidate!=null)candidate.close() else {routes.close();speech.close()}
                return null
            }
        }
    }
}
