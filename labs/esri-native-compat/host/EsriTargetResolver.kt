package br.com.apois.esri.lab

import android.os.SystemClock
import br.com.apois.navigation.lab.NativeDriverReadSource
import br.com.apois.navigation.lab.approvedReadBase
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import java.net.Proxy
import java.net.URI
import java.io.ByteArrayOutputStream
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

// No geocoder, local inference, WebView coordinate input or provider call.
// The private gateway returns only operator-approved original ride coordinates.
internal class EsriTargetResolver {
    suspend fun resolve(proof:EsriAuthenticatedProof,phase:Phase):EsriTargetGrant? {
        if(!proof.current())return null
        val capture=NativeDriverReadSource.capture()?:return null
        val stamp=NativeDriverReadSource.stamp()?:return null
        val ride=proof.state.rideId
        val driver=proof.state.identity.driverId
        val leg=if(phase==Phase.TO_PICKUP)"PICKUP" else "TRIP"
        val started=SystemClock.elapsedRealtime()
        fun live()=NativeDriverReadSource.current(stamp)&&NativeDriverReadSource.current(capture)&&proof.current()
        return try {
            val base=approvedReadBase(capture.base,"tbbzkrfupmqdywnzgnms.supabase.co")
            val endpoint=base.resolve("/functions/v1/apois-esri-hml/target").toURL()
            if(!live()||!GrantWire.validBearer("Bearer "+capture.access))return null
            val body="""{"ride":"$ride","phase":"$leg"}""".toByteArray(Charsets.UTF_8)
            val raw=withTimeoutOrNull(4800L){
                runInterruptible(Dispatchers.IO){
                    val c=endpoint.openConnection(Proxy.NO_PROXY) as HttpsURLConnection
                    try{
                        c.instanceFollowRedirects=false;c.useCaches=false;c.connectTimeout=1500;c.readTimeout=3000
                        c.requestMethod="POST";c.doOutput=true
                        c.setRequestProperty("Authorization","Bearer "+capture.access)
                        c.setRequestProperty("apikey",capture.key)
                        c.setRequestProperty("Content-Type","application/json")
                        c.setRequestProperty("Accept","application/json")
                        c.setRequestProperty("Accept-Encoding","identity")
                        c.setFixedLengthStreamingMode(body.size);c.outputStream.use{it.write(body)}
                        if(c.responseCode!=200||c.url!=endpoint||c.contentType?.substringBefore(';')?.trim()?.lowercase()!="application/json"||
                            c.getHeaderField("Cache-Control")?.contains("no-store",ignoreCase=true)!=true||
                            c.getHeaderField("Location")!=null||c.getHeaderField("Content-Encoding")?.let{it!="identity"}==true||
                            c.contentLength>1024)return@runInterruptible null
                        c.inputStream.use{input->
                            val out=ByteArrayOutputStream();val buffer=ByteArray(256)
                            while(true){
                                if(Thread.currentThread().isInterrupted||SystemClock.elapsedRealtime()-started>=4800L)return@runInterruptible null
                                val n=input.read(buffer);if(n<0)break
                                if(out.size()+n>1024)return@runInterruptible null
                                out.write(buffer,0,n)
                            }
                            out.toString("UTF-8")
                        }
                    }finally{c.disconnect()}
                }
            }?:return null
            currentCoroutineContext().ensureActive()
            if(!live())return null
            val json=JSONObject(raw)
            if(json.keys().asSequence().toSet()!=setOf("ride","phase","driver","longitude","latitude","source")||
                json.opt("ride")!=ride||json.opt("phase")!=leg||json.opt("driver")!=driver)return null
            val lng=(json.opt("longitude") as? Number)?.toDouble()?:return null
            val lat=(json.opt("latitude") as? Number)?.toDouble()?:return null
            val point=ValePoint(lng,lat)
            val source=when(json.opt("source")){
                "USER_PIN_APPROVED"->TargetSource.USER_PIN
                "ESRI_STORED_AUTHORIZED"->TargetSource.ESRI_STORED_AUTHORIZED
                else->return null
            }
            if(!point.inside())return null
            // No longer retain the initial proof's 15-second freshness: each
            // paid map/route call revalidates server proof and native session.
            EsriTargetGrant(point,source){NativeDriverReadSource.current(stamp)}
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
}
