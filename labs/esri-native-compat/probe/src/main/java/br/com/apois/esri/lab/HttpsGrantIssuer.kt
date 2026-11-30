package br.com.apois.esri.lab

import android.os.SystemClock
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull
import java.io.ByteArrayOutputStream
import java.net.Proxy
import java.net.URI
import java.util.UUID
import javax.net.ssl.HttpsURLConnection

internal object GrantWire {
    private val uuid=Regex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
    private val jwt=Regex("Bearer [A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")
    private val response=Regex("""\{\s*"grant"\s*:\s*"([A-Za-z0-9_-]{43})"\s*,\s*"max_age_ms"\s*:\s*([0-9]{1,5})\s*\}""")
    fun validBearer(value:String)=value.length<=8192&&jwt.matches(value)
    fun body(i:RouteIntent,requestId:String,now:Long):ByteArray?{
        if(!uuid.matches(i.lease.rideId)||!uuid.matches(requestId)||!i.valid(now))return null
        val phase=if(i.lease.phase==Phase.TO_PICKUP)"PICKUP" else "TRIP"
        val kind=if(i.reroute==null)"INITIAL" else "REROUTE"
        val a=i.origin;val z=i.target.point
        return """{"ride":"${i.lease.rideId}","phase":"$phase","request_id":"$requestId","origin":[${a.longitude},${a.latitude}],"destination":[${z.longitude},${z.latitude}],"kind":"$kind"}""".toByteArray(Charsets.UTF_8)
    }
    fun credential(raw:ByteArray,bearer:String,started:Long,now:Long):ProxyGrantSlot.Credential?{
        if(raw.size !in 1..256||raw.any{it.toInt() !in 32..126}||!validBearer(bearer)||started<0||now<started)return null
        val m=response.matchEntire(raw.toString(Charsets.US_ASCII))?:return null
        val ttl=m.groupValues[2].toLongOrNull()?:return null
        if(ttl !in 1L..10000L||started>Long.MAX_VALUE-ttl||now>=started+ttl)return null
        return ProxyGrantSlot.Credential(bearer,m.groupValues[1],started+ttl)
    }
}

// Disabled host wiring; use existing verified service epoch only.
// No WebView credential source, redirect, ambient proxy or retry.
internal class HttpsGrantIssuer(
    private val slot:ProxyGrantSlot,
    private val capture:()->Capture?,
    private val current:(Capture)->Boolean,
    private val authority:(RouteIntent)->Boolean
):ProxyGrantIssuer {
    internal class Capture(val bearer:String){
        override fun toString()="Capture(redacted)"
    }
    private val endpoint=URI(slot.url).resolve("/apois/esri/v1/grant").toURL()
    override suspend fun issue(intent:RouteIntent):ProxyGrantSlot.Credential?{
        val started=SystemClock.elapsedRealtime()
        val source=runCatching{capture()}.getOrNull()?:return null
        fun live()=runCatching{current(source)&&authority(intent)}.getOrDefault(false)
        if(!live()||!GrantWire.validBearer(source.bearer))return null
        val body=GrantWire.body(intent,UUID.randomUUID().toString(),started)?:return null
        return try{
            withTimeoutOrNull(3500L){
                val raw=runInterruptible(Dispatchers.IO){
                    val c=endpoint.openConnection(Proxy.NO_PROXY) as HttpsURLConnection
                    try{
                        c.instanceFollowRedirects=false;c.useCaches=false
                        c.connectTimeout=1500;c.readTimeout=1500
                        c.requestMethod="POST";c.doOutput=true
                        c.setRequestProperty("Authorization",source.bearer)
                        c.setRequestProperty("Content-Type","application/json")
                        c.setRequestProperty("Accept","application/json")
                        c.setRequestProperty("Accept-Encoding","identity")
                        c.setRequestProperty("Cache-Control","no-store")
                        c.setFixedLengthStreamingMode(body.size)
                        c.outputStream.use{it.write(body)}
                        if(c.responseCode!=200||c.url.toExternalForm()!=endpoint.toExternalForm()||
                            c.contentType?.substringBefore(';')?.trim()?.lowercase()!="application/json"||
                            c.getHeaderField("Location")!=null||
                            c.getHeaderField("Content-Encoding")?.let{it!="identity"}==true||
                            c.getHeaderField("Cache-Control")?.contains("no-store",ignoreCase=true)!=true||
                            c.contentLength>256)return@runInterruptible null
                        c.inputStream.use{input->
                            val out=ByteArrayOutputStream()
                            val buffer=ByteArray(128)
                            while(true){
                                if(Thread.currentThread().isInterrupted||SystemClock.elapsedRealtime()-started>=3500L)return@runInterruptible null
                                val n=input.read(buffer)
                                if(n<0)break
                                if(out.size()+n>256)return@runInterruptible null
                                out.write(buffer,0,n)
                            }
                            out.toByteArray()
                        }
                    }finally{c.disconnect()}
                }?:return@withTimeoutOrNull null
                currentCoroutineContext().ensureActive()
                if(!live())return@withTimeoutOrNull null
                GrantWire.credential(raw,source.bearer,started,SystemClock.elapsedRealtime())
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
}
