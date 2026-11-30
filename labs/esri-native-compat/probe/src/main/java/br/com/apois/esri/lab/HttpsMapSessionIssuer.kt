package br.com.apois.esri.lab

import android.os.SystemClock
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.ByteArrayOutputStream
import java.net.Proxy
import java.net.URI
import java.util.UUID
import javax.net.ssl.HttpsURLConnection

internal object MapSessionWire {
    private val response=Regex("""\{\s*"session_token"\s*:\s*"([A-Za-z0-9._~+/-]{16,8192}={0,2})"\s*,\s*"max_age_ms"\s*:\s*([0-9]{1,8})\s*\}""")
    fun decode(raw:ByteArray,started:Long,now:Long):MapSession? {
        if(raw.size !in 1..8500||raw.any{it.toInt() !in 32..126}||started<0||now<started)return null
        val m=response.matchEntire(raw.toString(Charsets.US_ASCII))?:return null
        val token=m.groupValues[1]
        val ttl=m.groupValues[2].toLongOrNull()?:return null
        if(token.length>8192||ttl !in 1L..43200000L||started>Long.MAX_VALUE-ttl||now>=started+ttl)return null
        return MapSession(token,started+ttl)
    }
}

// Process-only session reuse, tied to the original authenticated account/session epoch.
// No global key, retries, persistence, ambient proxies or arbitrary host.
internal class HttpsMapSessionIssuer(
    private val capture:()->Capture?,
    private val current:(Capture)->Boolean,
    private val authority:(RouteIntent)->Boolean
){
    internal class Capture(val bearer:String,val sessionScope:String,val boundCurrent:()->Boolean={false}){
        override fun toString()="Capture(redacted)"
    }
    private val endpoint=URI("https://tbbzkrfupmqdywnzgnms.supabase.co/functions/v1/apois-esri-hml/map-session").toURL()
    private val currentEndpoint=URI("https://tbbzkrfupmqdywnzgnms.supabase.co/functions/v1/apois-esri-hml/map-current").toURL()
    private val instance=UUID.randomUUID().toString()
    private val mutex=Mutex()
    private var cached:Pair<String,MapSession>?=null
    private var closed=false
    private var attemptedScope:String?=null
    suspend fun issue(intent:RouteIntent):MapSession?=mutex.withLock {
        if(closed||intent.reroute!=null)return@withLock null
        val source=runCatching{capture()}.getOrNull()?:return@withLock null
        fun live()=runCatching{!closed&&current(source)&&authority(intent)}.getOrDefault(false)
        val started=SystemClock.elapsedRealtime()
        if(!live()||!GrantWire.validBearer(source.bearer)||source.sessionScope.isBlank())return@withLock null
        val body=GrantWire.body(intent,UUID.randomUUID().toString(),started)?:return@withLock null
        cached?.let{
            if(it.first==source.sessionScope&&it.second.valid(started)){
                // The same map token may be used on the next leg only after
                // server rechecks the ORIGINAL ride, session and map scope.
                // A failed read never falls through to another billed issue.
                val authorized=verifyCached(source,body,started,::live)
                if(authorized&&live()&&it.second.valid(SystemClock.elapsedRealtime()))return@withLock it.second
                cached=null
                return@withLock null
            }
        }
        cached=null
        // At most one attempted upstream request per account/session in this instance.
        if(attemptedScope==source.sessionScope)return@withLock null
        attemptedScope=source.sessionScope
        try{
            withTimeoutOrNull(12000L){
                val raw=runInterruptible(Dispatchers.IO){
                    val c=endpoint.openConnection(Proxy.NO_PROXY) as HttpsURLConnection
                    try{
                        c.instanceFollowRedirects=false;c.useCaches=false;c.connectTimeout=3000;c.readTimeout=9000
                        c.requestMethod="POST";c.doOutput=true
                        c.setRequestProperty("Authorization",source.bearer)
                        c.setRequestProperty("Content-Type","application/json")
                        c.setRequestProperty("Accept","application/json")
                        c.setRequestProperty("Accept-Encoding","identity")
                        c.setRequestProperty("Cache-Control","no-store")
                        c.setRequestProperty("X-APOIS-App-Instance",instance)
                        c.setFixedLengthStreamingMode(body.size)
                        c.outputStream.use{it.write(body)}
                        if(c.responseCode!=200||c.url.toExternalForm()!=endpoint.toExternalForm()||
                            c.contentType?.substringBefore(';')?.trim()?.lowercase()!="application/json"||
                            c.getHeaderField("Location")!=null||
                            c.getHeaderField("Content-Encoding")?.let{it!="identity"}==true||
                            c.getHeaderField("Cache-Control")?.contains("no-store",ignoreCase=true)!=true||
                            c.contentLength>8500)return@runInterruptible null
                        c.inputStream.use{input->
                            val out=ByteArrayOutputStream()
                            val buffer=ByteArray(512)
                            while(true){
                                if(Thread.currentThread().isInterrupted||SystemClock.elapsedRealtime()-started>=12000L)return@runInterruptible null
                                val n=input.read(buffer);if(n<0)break
                                if(out.size()+n>8500)return@runInterruptible null
                                out.write(buffer,0,n)
                            }
                            out.toByteArray()
                        }
                    }finally{c.disconnect()}
                }?:return@withTimeoutOrNull null
                currentCoroutineContext().ensureActive()
                if(!live())return@withTimeoutOrNull null
                MapSessionWire.decode(raw,started,SystemClock.elapsedRealtime())?.also{cached=source.sessionScope to it}
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    private suspend fun verifyCached(source:Capture,body:ByteArray,started:Long,live:()->Boolean):Boolean{
        return try{
            withTimeoutOrNull(4800L){
                val raw=runInterruptible(Dispatchers.IO){
                    val c=currentEndpoint.openConnection(Proxy.NO_PROXY) as HttpsURLConnection
                    try{
                        c.instanceFollowRedirects=false;c.useCaches=false;c.connectTimeout=1500;c.readTimeout=3000
                        c.requestMethod="POST";c.doOutput=true
                        c.setRequestProperty("Authorization",source.bearer)
                        c.setRequestProperty("Content-Type","application/json")
                        c.setRequestProperty("Accept","application/json")
                        c.setRequestProperty("Accept-Encoding","identity")
                        c.setRequestProperty("Cache-Control","no-store")
                        c.setRequestProperty("X-APOIS-App-Instance",instance)
                        c.setFixedLengthStreamingMode(body.size);c.outputStream.use{it.write(body)}
                        if(c.responseCode!=200||c.url.toExternalForm()!=currentEndpoint.toExternalForm()||
                            c.contentType?.substringBefore(';')?.trim()?.lowercase()!="application/json"||
                            c.getHeaderField("Location")!=null||
                            c.getHeaderField("Content-Encoding")?.let{it!="identity"}==true||
                            c.getHeaderField("Cache-Control")?.contains("no-store",ignoreCase=true)!=true||
                            c.contentLength>64)return@runInterruptible null
                        c.inputStream.use{input->
                            val out=ByteArrayOutputStream();val buffer=ByteArray(64)
                            while(true){
                                if(Thread.currentThread().isInterrupted||SystemClock.elapsedRealtime()-started>=4800L)return@runInterruptible null
                                val n=input.read(buffer);if(n<0)break
                                if(out.size()+n>64)return@runInterruptible null
                                out.write(buffer,0,n)
                            }
                            out.toByteArray()
                        }
                    }finally{c.disconnect()}
                }?:return@withTimeoutOrNull false
                currentCoroutineContext().ensureActive()
                live()&&raw.contentEquals("""{"current":true}""".toByteArray(Charsets.US_ASCII))
            }==true
        }catch(e:CancellationException){throw e}catch(_:Exception){false}
    }
    suspend fun close(){mutex.withLock{closed=true;cached=null}}
}
