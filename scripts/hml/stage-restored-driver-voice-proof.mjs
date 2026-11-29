// Native reads the same local WebView; no bridge boolean or credential transfer.
// Installed only in the disposable original host, whose activation stays false.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
const root=realpathSync(process.argv[2]),temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(root,join(temp,'apois-qa290-web/superapp/partner-shell/android/navigation-probe'));
const base=join(root,'src/main/java/br/com/apois/navigation/lab'),tests=join(root,'src/test/java/br/com/apois/navigation/lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)};
writeFileSync(join(base,'WebVoiceProofLease.kt'),`package br.com.apois.navigation.lab
// Monotonic, one-owner, no resurrection after an invalid/late read.
internal class WebVoiceProofLease(private val clock:()->Long){
    private var scope:String?=null
    private var seenAt:Long?=null
    private var revoked=false
    private val startedAt=clock()
    fun observe(value:String?,began:Long):Boolean{
        val now=clock()
        if(revoked||value==null||!nativeRideUuid.matches(value)||began<startedAt||
            now<began||now-began>1000L||began<(seenAt?:began)||
            (scope!=null&&scope!=value)||(seenAt?.let{began-it>2000L}==true)){
            revoke();return false
        }
        scope=value;seenAt=began
        return true
    }
    fun current():Boolean{
        if(revoked)return false
        val last=seenAt?:return false
        val age=clock()-last
        if(age<0||age>2000L){revoke();return false}
        return true
    }
    fun revoke(){revoked=true;scope=null;seenAt=null}
}
`,{flag:'wx'});
writeFileSync(join(tests,'WebVoiceProofLeaseTest.kt'),`package br.com.apois.navigation.lab
import org.junit.Assert.*
import org.junit.Test
class WebVoiceProofLeaseTest {
    private val a="00000000-0000-4000-8000-000000000001"
    private val b="00000000-0000-4000-8000-000000000002"
    @Test fun requiresFirstFreshObservationAndExpires(){
        var now=10L;val g=WebVoiceProofLease{now}
        assertFalse(g.current());assertTrue(g.observe(a,10));assertTrue(g.current())
        now=1200;assertTrue(g.observe(a,1100));now=3101;assertFalse(g.current())
        assertFalse(g.observe(a,now))
    }
    @Test fun scopeChangeMuteAndExplicitRevokeNeverRevive(){
        var now=10L;val g=WebVoiceProofLease{now}
        assertTrue(g.observe(a,10));now=100;assertFalse(g.observe(b,100));assertFalse(g.observe(a,100))
        val muted=WebVoiceProofLease{now};assertFalse(muted.observe(null,100));assertFalse(muted.observe(a,100))
        val closed=WebVoiceProofLease{now};closed.revoke();assertFalse(closed.observe(a,100))
    }
    @Test fun lateFutureAndStaleReadsFailClosed(){
        var now=10L;val g=WebVoiceProofLease{now}
        now=1011;assertFalse(g.observe(a,10))
        val future=WebVoiceProofLease{now};assertFalse(future.observe(a,now+1))
        val stale=WebVoiceProofLease{now};assertTrue(stale.observe(a,now));now+=2100;assertFalse(stale.observe(a,now))
        val reordered=WebVoiceProofLease{now};assertTrue(reordered.observe(a,now));now+=10;assertTrue(reordered.observe(a,now));assertFalse(reordered.observe(a,now-5))
    }
}
`,{flag:'wx'});
writeFileSync(join(base,'LocalWebVoiceProof.kt'),`package br.com.apois.navigation.lab
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.webkit.WebView
import java.lang.ref.WeakReference
import java.net.URI
import org.json.JSONTokener

// One instance per native opening ticket. Never read another WebView, origin,
// account, scope or navigation document. Timeouts intentionally yield silence.
internal class LocalWebVoiceProof(view:WebView,private val rideId:String,private val phase:String,private val hostCurrent:()->Boolean,private val onRevoked:()->Unit):AutoCloseable{
    private val web=WeakReference(view)
    private val url=view.url
    private val stamp=NativeDriverReadSource.stamp()
    private val lease=WebVoiceProofLease(SystemClock::elapsedRealtime)
    private val main=Handler(Looper.getMainLooper())
    private var closed=false
    private var sequence=0L
    private var pending=false
    private val tick=Runnable{probe()}
    private fun valid():Boolean{
        val u=url?:return false
        val parsed=runCatching{URI(u)}.getOrNull()?:return false
        return !closed&&runCatching{hostCurrent()}.getOrDefault(false)&&parsed.scheme=="https"&&parsed.host=="localhost"&&
            parsed.rawUserInfo==null&&(parsed.port==-1||parsed.port==443)&&
            web.get()?.url==u&&stamp?.let{NativeDriverReadSource.current(it)}==true
    }
    fun start(){if(valid())probe() else close()}
    fun current():Boolean{
        if(!valid()){close();return false}
        return lease.current()
    }
    private fun probe(){
        if(!valid()||pending){close();return}
        val view=web.get()?:run{close();return}
        val ticket=++sequence
        val began=SystemClock.elapsedRealtime()
        pending=true
        main.postDelayed({if(!closed&&pending&&ticket==sequence)close()},1000L)
        try{
            view.evaluateJavascript("(()=>{try{return location.origin==='https://localhost'&&typeof window.__apoisHmlVoiceProof==='function'?window.__apoisHmlVoiceProof():null}catch(e){return null}})()"){raw->
                if(closed||ticket!=sequence||!pending)return@evaluateJavascript
                pending=false
                val value=runCatching{JSONTokener(raw).nextValue() as? String}.getOrNull()
                val parts=value?.split('|')
                val scope=parts?.takeIf{it.size==3&&it[1]==rideId&&it[2]==phase}?.get(0)
                if(!valid()||!lease.observe(scope,began)){close();return@evaluateJavascript}
                main.postDelayed(tick,500L)
            }
        }catch(_:Exception){close()}
    }
    override fun close(){
        if(closed)return
        closed=true;sequence++;pending=false
        main.removeCallbacks(tick);lease.revoke()
        runCatching{onRevoked()}
    }
}
`,{flag:'wx'});
const host=join(base,'NativeConfirmedHost.kt');let h=readFileSync(host,'utf8');
h=once(h,'    fun open(activity:Activity,id:String,phase:String,revision:Long,listener: BooleanSupplier,','    @JvmOverloads fun open(activity:Activity,id:String,phase:String,revision:Long,listener: BooleanSupplier,');
h=once(h,'events:Consumer<JSONObject>,opened:Consumer<String?>,uncertain:Runnable){','events:Consumer<JSONObject>,opened:Consumer<String?>,uncertain:Runnable,webView:android.webkit.WebView?=null){');
h=once(h,'            var unusedGrant:NativeHostGrant?=null','            var unusedGrant:NativeHostGrant?=null\\n            var voiceProof:LocalWebVoiceProof?=null'.replace('\\n','\n'));
h=once(h,'                if(!available())return@launch\n                // Verify map BEFORE','                if(!available())return@launch\n                voiceProof=webView?.let{LocalWebVoiceProof(it,req.rideId,req.phase.name,{configuration===config&&!activity.isFinishing&&!activity.isDestroyed&&runCatching{listener.asBoolean}.getOrDefault(false)}){session?.let(ConfirmedLiveNavigationBridge::checkVoice)}}\n                voiceProof?.start()\n                // Verify map BEFORE');
h=once(h,'config.online,grant.audioAuthorization,grant.verifyEvidence,grant.localFactory)','config.online,voiceProof?.let{proof->{proof.current()}}?:grant.audioAuthorization,grant.verifyEvidence,grant.localFactory)');
h=once(h,'session=ConfirmedLiveNavigationBridge.openPrepared(activity,id,phase,revision,events)','session=ConfirmedLiveNavigationBridge.openPrepared(activity,id,phase,revision,Consumer{event->\n                    if(event.optString("action")=="SESSION_CLOSED")voiceProof?.close()\n                    events.accept(event)\n                })');
h=once(h,'                if(ambiguous)uncertain.run() else opened.accept(session)','                if(session==null)voiceProof?.close()\n                if(ambiguous)uncertain.run() else opened.accept(session)');
writeFileSync(host,h);
console.log('HML_NATIVE_WEB_VOICE_PROOF_STAGED_NO_BRIDGE_GRANT');
