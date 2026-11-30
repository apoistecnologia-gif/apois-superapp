package br.com.apois.esri.lab

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.webkit.WebView
import br.com.apois.navigation.lab.NativeDriverReadSource
import br.com.apois.navigation.lab.WebVoiceProofLease
import org.json.JSONTokener
import java.net.URI

// Native observes only a read-only descriptor of the original local document.
// Fix the mode for each opening. A later mode change revokes the scope, so
// toggling mute never unexpectedly resumes speech on an old session.
internal class EsriLocalVoiceProof(private val web:WebView,private val rideId:String,private val phase:String,
    private val hostCurrent:()->Boolean):AutoCloseable {
    private val url=web.url
    private val stamp=NativeDriverReadSource.stamp()
    private val lease=WebVoiceProofLease(SystemClock::elapsedRealtime)
    private val main=Handler(Looper.getMainLooper())
    private var closed=false
    private var pending=false
    private var serial=0L
    private var voice:Boolean?=null
    private val tick=Runnable{probe()}
    private fun valid():Boolean{
        val parsed=runCatching{URI(url?:return false)}.getOrNull()?:return false
        return !closed&&parsed.scheme=="https"&&parsed.host=="localhost"&&parsed.rawUserInfo==null&&
            (parsed.port==-1||parsed.port==443)&&web.url==url&&web.isAttachedToWindow&&
            stamp?.let{NativeDriverReadSource.current(it)}==true&&runCatching{hostCurrent()}.getOrDefault(false)
    }
    fun start(){if(valid())probe() else close()}
    fun current():Boolean{
        if(!valid()){close();return false}
        return lease.current()
    }
    fun audible():Boolean=current()&&voice==true
    private fun probe(){
        if(!valid()||pending){close();return}
        val ticket=++serial
        val began=SystemClock.elapsedRealtime()
        pending=true
        main.postDelayed({if(!closed&&pending&&ticket==serial)close()},1000L)
        try{
            web.evaluateJavascript("(()=>{try{return location.origin==='https://localhost'&&typeof window.__apoisHmlEsriVoiceProof==='function'?window.__apoisHmlEsriVoiceProof():null}catch(e){return null}})()"){raw->
                if(closed||ticket!=serial||!pending)return@evaluateJavascript
                pending=false
                val value=runCatching{JSONTokener(raw).nextValue() as? String}.getOrNull()?.split('|')
                val mode=when(value?.getOrNull(3)){"VOICE"->true;"SILENT"->false;else->null}
                val id=value?.takeIf{it.size==4&&it[1]==rideId&&it[2]==phase}?.get(0)
                if(!valid()||mode==null||(voice!=null&&voice!=mode)||!lease.observe(id,began)){close();return@evaluateJavascript}
                voice=mode
                main.postDelayed(tick,500L)
            }
        }catch(_:Exception){close()}
    }
    override fun close(){
        if(closed)return
        closed=true;pending=false;serial++;voice=null;lease.revoke();main.removeCallbacks(tick)
    }
}
