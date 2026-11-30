package br.com.apois.esri.lab

import android.content.Context
import android.os.Looper
import android.os.Handler
import br.com.apois.navigation.lab.NativeDriverReadSource
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.arcgismaps.mapping.ArcGISMap
import com.arcgismaps.tasks.networkanalysis.RouteResult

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
    private val sessionStamp:NativeDriverReadSource.Stamp
):DefaultLifecycleObserver {
    private var sourceSubscription:Long?=null
    private var closed=false
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    private fun current():Boolean = !closed&&runCatching{NativeDriverReadSource.current(sessionStamp)&&authority()}.getOrDefault(false)
    private val handler=Handler(Looper.getMainLooper())
    private val heartbeat=object:Runnable {
        override fun run(){
            if(!current()){close();return}
            handler.postDelayed(this,1000)
        }
    }
    fun applyEvidence(proof:RideEvidence):Boolean {
        main()
        if(!current()){close();return false}
        if(!session.applyEvidence(proof))return false
        if(!policy.accepts(lease)){
            sourceSubscription?.let(EsriHostIngress::unsubscribe)
            sourceSubscription=null
            speech.close()
            // Preserve terminal panel for original rating UI, but no GPS/voice.
        }
        return true
    }
    fun replaceRoute(ticket:RerouteTicket,result:RouteResult):Boolean {
        main();if(!current()){close();return false}
        return session.replaceRoute(ticket,result)
    }
    fun rejectRoute(ticket:RerouteTicket):Boolean {
        main();if(!current()){close();return false}
        return session.rejectRoute(ticket)
    }
    fun close(){
        main();if(closed)return
        closed=true
        handler.removeCallbacks(heartbeat)
        sourceSubscription?.let(EsriHostIngress::unsubscribe);sourceSubscription=null
        owner.lifecycle.removeObserver(this)
        try{session.close()}finally{speech.close()}
    }
    override fun onDestroy(owner:LifecycleOwner){close()}
    companion object {
        // Independent fail-closed gate. No caller or flag can enable this prototype.
        private const val ATTACHMENT_ENABLED=false
        fun open(context:Context,owner:LifecycleOwner,policy:GuidancePolicy,lease:Lease,
                 initialEvidence:RideEvidence,approvedMap:ArcGISMap,approvedRoute:RouteResult,
                 webSpeechStopped:Boolean,authority:()->Boolean,
                 openExisting:(Operation,RideEvidence)->Unit,external:()->Unit,
                 reroute:(RerouteTicket,HostFix)->Unit):EsriHostAttachment? {
            check(Looper.myLooper()==Looper.getMainLooper())
            if(!ATTACHMENT_ENABLED||owner.lifecycle.currentState==Lifecycle.State.DESTROYED||
                !policy.accepts(lease)||initialEvidence.rideId!=lease.rideId||
                !runCatching{authority()}.getOrDefault(false))return null
            val stageMatches=when(lease.phase){
                Phase.TO_PICKUP -> initialEvidence.status in setOf("motorista_a_caminho","motorista_chegou")
                Phase.TO_DESTINATION -> initialEvidence.status=="em_viagem"
            }
            if(!stageMatches)return null
            val stamp=NativeDriverReadSource.stamp()?:return null
            fun verifiedCurrent():Boolean=runCatching{NativeDriverReadSource.current(stamp)&&authority()}.getOrDefault(false)
            if(!verifiedCurrent())return null
            val tracker=runCatching{TrackerSurface(policy,lease).create(approvedRoute)}.getOrNull()?:return null
            val speech=EsriSharedSpeech.acquire(lease,webSpeechStopped){policy.accepts(lease)&&verifiedCurrent()}?:return null
            var candidate:EsriHostAttachment?=null
            try{
                val gate=OperationGate(lease.rideId)
                val panel=NavigationPanel(context,policy,lease,gate,{op,proof->
                    if(verifiedCurrent())openExisting(op,proof)
                },{if(verifiedCurrent())external()})
                val session=NavigationSession(owner,panel,policy,lease,tracker,speech){ticket,fix->
                    if(verifiedCurrent())reroute(ticket,fix)
                }
                val attachment=EsriHostAttachment(owner,panel,policy,lease,speech,session,authority,stamp)
                candidate=attachment
                check(panel.applyEvidence(initialEvidence))
                check(panel.setApprovedMap(approvedMap))
                attachment.sourceSubscription=EsriHostIngress.subscribe(
                    {attachment.current()&&policy.accepts(lease)},session::submitFix,attachment::close)
                check(attachment.sourceSubscription!=null)
                check(session.attach())
                owner.lifecycle.addObserver(attachment)
                attachment.handler.post(attachment.heartbeat)
                return attachment
            }catch(_:Exception){
                if(candidate!=null)candidate.close() else speech.close()
                return null
            }
        }
    }
}
