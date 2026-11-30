package br.com.apois.esri.lab

import android.app.Activity
import android.os.Build
import android.os.Looper
import android.os.SystemClock
import android.webkit.WebView
import android.view.View
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.OnBackPressedDispatcherOwner
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.Lifecycle
import br.com.apois.navigation.lab.NativeDriverReadSource
import br.com.apois.navigation.lab.NativeSupabaseRideReader
import kotlinx.coroutines.*
import org.json.JSONObject
import java.net.URI
import java.util.UUID
import java.util.function.BooleanSupplier
import java.util.function.Consumer

// One owner per original Capacitor plugin instance. No login, mutation or
// credential passed via JavaScript. All runtime gates remain hard disabled.
class EsriOriginalHost(private val activity:Activity,private val web:WebView) {
    private val owner=activity as? LifecycleOwner
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private val policy=GuidancePolicy()
    private val reader=NativeSupabaseRideReader("tbbzkrfupmqdywnzgnms.supabase.co")
    private var destroyed=false
    private var active:Session?=null
    private var lastClosed:String?=null
    private class Session(val ref:EsriHandoffReference,val url:String,val stamp:NativeDriverReadSource.Stamp,
        val listener:BooleanSupplier,val events:Consumer<JSONObject>,val container:FrameLayout){
        var opening:EsriHostOpening?=null
        var voice:EsriLocalVoiceProof?=null
        var job:Job?=null
        var watch:Job?=null
        var back:OnBackPressedCallback?=null
        var cancelled=false
        var announced=false
        var detachedAt:Long?=null
        var emitted=false
    }
    private val transport=EsriNativeTransport { i ->
        val s=active
        s!=null&&live(s)&&s.ref.rideId==i.lease.rideId&&s.ref.phase==i.lease.phase&&policy.accepts(i.lease)
    }
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    private fun localUrl():String?{
        val raw=web.url?:return null
        val u=runCatching{URI(raw)}.getOrNull()?:return null
        return raw.takeIf{u.scheme=="https"&&u.host=="localhost"&&u.rawUserInfo==null&&(u.port==-1||u.port==443)}
    }
    private fun live(s:Session):Boolean=active===s&&!destroyed&&!s.cancelled&&!activity.isFinishing&&!activity.isDestroyed&&
        web.isAttachedToWindow&&localUrl()==s.url&&NativeDriverReadSource.current(s.stamp)&&
        runCatching{s.listener.asBoolean}.getOrDefault(false)
    fun available():Boolean {
        main()
        return ENABLED&&EsriSdkNetwork.ready()&&!destroyed&&Build.VERSION.SDK_INT>=29&&active==null&&owner?.lifecycle?.currentState==Lifecycle.State.RESUMED&&
            web.isAttachedToWindow&&localUrl()!=null&&NativeDriverReadSource.stamp()!=null
    }
    private fun request(id:String,phase:String,revision:Long):EsriHandoffReference?{
        val leg=when(phase){"PICKUP"->Phase.TO_PICKUP;"TRIP"->Phase.TO_DESTINATION;else->return null}
        return EsriHandoffReference(UUID.randomUUID().toString(),id,leg,revision).takeIf{it.valid()}
    }
    fun open(id:String,phase:String,revision:Long,listener:BooleanSupplier,events:Consumer<JSONObject>,
             opened:Consumer<String?>,uncertain:Runnable){
        main()
        val ref=request(id,phase,revision)?:run{uncertain.run();return}
        if(active!=null){uncertain.run();return}
        if(!available()||!listener.asBoolean){opened.accept(null);return}
        val lifecycle=owner?:run{opened.accept(null);return}
        val dispatcher=(activity as? OnBackPressedDispatcherOwner)?.onBackPressedDispatcher?:run{opened.accept(null);return}
        val stamp=NativeDriverReadSource.stamp()?:run{opened.accept(null);return}
        val url=localUrl()?:run{opened.accept(null);return}
        val parent=activity.findViewById<FrameLayout>(android.R.id.content)?:run{opened.accept(null);return}
        val container=FrameLayout(activity).apply{visibility=View.INVISIBLE;isClickable=true;isFocusable=true}
        val s=Session(ref,url,stamp,listener,events,container)
        active=s
        s.job=scope.launch(start=CoroutineStart.LAZY){
            var success=false
            try{
                parent.addView(container,FrameLayout.LayoutParams(-1,-1))
                if(!live(s)||!container.isAttachedToWindow)return@launch
                val back=object:OnBackPressedCallback(true){
                    override fun handleOnBackPressed(){
                        // Back never starts, cancels or completes the ride. It
                        // closes only the exact native overlay, or cancels
                        // preparation while the original controller waits.
                        if(active!==s)return
                        if(s.announced)finish(s,true)
                        else {s.cancelled=true;s.job?.cancel()}
                    }
                }
                s.back=back;dispatcher.addCallback(lifecycle,back)
                val identity=reader.esriIdentity(stamp)?:return@launch
                if(!live(s))return@launch
                val voice=EsriLocalVoiceProof(web,id,phase){live(s)}
                s.voice=voice;voice.start()
                val acknowledged=withTimeoutOrNull(1500L){while(!voice.current()){if(!live(s))return@withTimeoutOrNull false;delay(50)};true}==true
                if(!acknowledged||!live(s))return@launch
                val opening=EsriHostOpening(lifecycle,policy,reader,transport.slot,transport.routeIssuer,
                    resolveMap=transport::map,hostCurrent={live(s)&&voice.current()},container=container)
                s.opening=opening
                val attachment=opening.openForOriginal(activity,ref,identity,true,voice.audible()){event->
                    if(live(s)&&s.announced&&!s.emitted&&opening.detached()){
                        s.emitted=true
                        runCatching{events.accept(JSONObject(event))}
                    }
                }
                ensureActive()
                if(attachment==null||!live(s)||!voice.current()||opening.detached())return@launch
                container.visibility=View.VISIBLE
                s.announced=true;success=true
                opened.accept(ref.sessionId)
                s.watch=scope.launch{
                    while(active===s){
                        delay(500)
                        if(!live(s)||!voice.current()){finish(s,true);break}
                        if(opening.detached()){
                            val now=SystemClock.elapsedRealtime()
                            val first=s.detachedAt?:now.also{s.detachedAt=it}
                            // Keep the logical session until original controller
                            // acknowledges an operation handoff. No second panel.
                            if(!opening.handoffPending()||now-first>=15000L){finish(s,true);break}
                        }
                    }
                }
            }catch(_:CancellationException){}catch(_:Exception){}
            finally{
                s.job=null
                if(!success){
                    if(finish(s,false))opened.accept(null) else uncertain.run()
                }
            }
        }
        s.job?.start()
    }
    fun cancelPending(id:String,phase:String,revision:Long,completion:Consumer<Boolean>){
        main()
        val s=active?:run{completion.accept(false);return}
        val leg=when(phase){"PICKUP"->Phase.TO_PICKUP;"TRIP"->Phase.TO_DESTINATION;else->{completion.accept(false);return}}
        if(s.announced||s.ref.rideId!=id||s.ref.phase!=leg||s.ref.revision!=revision){completion.accept(false);return}
        val job=s.job
        s.cancelled=true
        job?.cancel()
        // A cancellation request is NOT an acknowledgement of cleanup.
        // Wait for opening finally, then retry only physical detachment.
        scope.launch{
            val done=withTimeoutOrNull(1500L){job?.join();true}==true
            val ack=done&&when{
                active===s->finish(s,false)
                else->lastClosed==s.ref.sessionId
            }
            completion.accept(ack)
        }
    }
    fun closeAcknowledged(id:String,completion:Consumer<Boolean>){
        main()
        if(lastClosed==id){completion.accept(true);return}
        val s=active
        if(s==null||s.ref.sessionId!=id||!s.announced){completion.accept(false);return}
        completion.accept(finish(s,true))
    }
    // Only the exact owned overlay may be removed; failure retains ownership.
    private fun finish(s:Session,notify:Boolean):Boolean{
        main()
        if(active!==s)return lastClosed==s.ref.sessionId
        s.cancelled=true
        transport.slot.revoke()
        s.watch?.cancel();s.watch=null
        val ack=runCatching{s.opening?.closeAcknowledged()?:true}.getOrDefault(false)
        if(!ack)return false
        s.voice?.close();s.voice=null
        val parent=s.container.parent as? FrameLayout
        if(parent!=null)runCatching{parent.removeView(s.container)}
        if(s.container.parent!=null||s.container.isAttachedToWindow)return false
        s.back?.remove();s.back=null
        active=null;lastClosed=s.ref.sessionId
        if(notify&&s.announced)runCatching{s.events.accept(JSONObject(mapOf(
            "sessionId" to s.ref.sessionId,"rideId" to s.ref.rideId,"revision" to s.ref.revision,"action" to "SESSION_CLOSED")))}
        return true
    }
    fun destroy(){
        main();destroyed=true
        active?.let{s->s.cancelled=true;s.job?.cancel();finish(s,s.announced)}
        scope.launch{transport.close();scope.cancel()}
    }
    companion object{private const val ENABLED=false}
}
