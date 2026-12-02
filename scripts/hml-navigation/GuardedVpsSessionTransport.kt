package br.com.apois.navigation.lab

import android.os.Looper
import android.os.SystemClock
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.URI
import javax.net.ssl.HttpsURLConnection

// Candidate transport only. Fixed first-party HML origin, never accepts a URL
// or credential from JS. The navigation endpoints are not live yet.
internal enum class VpsNavigationEndpoint(val path:String,val maxBytes:Int,val deadlineMs:Long){
    TARGET("/navigation/v1/target",4096,5000L),
    ROUTE("/navigation/v1/route",2_100_000,12000L);
    fun uri():URI=URI("https://cartografia-hml.apoisbrasil.com.br"+path)
}
internal fun validVpsBearer(value:String):Boolean=
    value.length in 5..4096 && value.matches(Regex("^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$"))

internal fun parseVpsTarget(response:JSONObject,request:ConfirmedHostRequest):VpsNavigationGeneration?=runCatching{
    fun JSONObject.exact(vararg keys:String)=length()==keys.size&&keys.all(::has)
    fun JSONObject.string(k:String)=opt(k) as? String?:error("invalid target")
    check(request.valid())
    check(response.exact("ok","contract","target")&&response.opt("ok")==true&&response.opt("contract")=="generation-v1")
    val t=response.getJSONObject("target")
    check(t.exact("rideId","phase","generation","identity","evidence"))
    check(t.string("rideId")==request.rideId&&t.string("phase")==request.phase.name)
    val i=t.getJSONObject("identity")
    check(i.exact("authUserId","profileUserId","driverId"))
    val identity=RoutingIdentity(i.string("authUserId"),i.string("profileUserId"),i.string("driverId"))
    check(listOf(identity.authUserId,identity.profileUserId,identity.driverId).all(nativeRideUuid::matches))
    val e=t.getJSONObject("evidence")
    check(e.exact("id","version","source","point"))
    val source=when(e.opt("source")){
        "INDEPENDENT_OSM"->RoutingTargetSource.INDEPENDENT_OSM
        "CONFIRMED_PIN_OSM_ROUTE"->RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE
        else->error("invalid evidence source")
    }
    val version=(e.opt("version") as? Number)?.toDouble()?:error("invalid evidence")
    check(version.isFinite()&&version>=1&&version<=Int.MAX_VALUE&&version==version.toInt().toDouble())
    val p=e.getJSONObject("point")
    check(p.exact("lat","lon"))
    val target=ApprovedIndependentTarget(identity,request.rideId,request.phase,
        RegionalPoint((p.opt("lat") as Number).toDouble(),(p.opt("lon") as Number).toDouble()),source)
    VpsNavigationGeneration(target,t.string("generation"),e.string("id"),version.toInt()).also{
        check(it.usable()&&request.matches(it.target))
    }
}.getOrNull()

internal class GuardedVpsSessionTransport(private val backendHost:String){
    init{approvedReadBase("https://"+backendHost,backendHost)}
    private val stamp=NativeDriverReadSource.stamp()
    private var pending=false
    fun current():Boolean=stamp?.let{NativeDriverReadSource.current(it)}==true

    private suspend fun call(endpoint:VpsNavigationEndpoint,body:JSONObject):JSONObject?{
        check(Looper.myLooper()==Looper.getMainLooper())
        if(pending||!current())return null
        val capture=NativeDriverReadSource.capture()?:return null
        if(!validVpsBearer(capture.access))return null
        val bytes=body.toString().toByteArray(Charsets.UTF_8)
        if(bytes.isEmpty()||bytes.size>1024)return null
        if(runCatching{approvedReadBase(capture.base,backendHost)}.isFailure)return null
        pending=true
        try{
            val response=withTimeoutOrNull(endpoint.deadlineMs){runInterruptible(Dispatchers.IO){
                val conn=endpoint.uri().toURL().openConnection() as HttpsURLConnection
                val deadline=System.nanoTime()+endpoint.deadlineMs*1_000_000L
                try{
                    conn.instanceFollowRedirects=false
                    conn.connectTimeout=2000
                    conn.readTimeout=3000
                    conn.useCaches=false
                    conn.requestMethod="POST"
                    conn.doOutput=true
                    conn.setRequestProperty("Authorization","Bearer "+capture.access)
                    conn.setRequestProperty("Content-Type","application/json")
                    conn.setRequestProperty("Accept","application/json")
                    conn.setRequestProperty("Accept-Encoding","identity")
                    conn.setFixedLengthStreamingMode(bytes.size)
                    conn.outputStream.use{it.write(bytes)}
                    if(conn.responseCode!=200||conn.contentLength>endpoint.maxBytes||
                        conn.contentType?.substringBefore(';')?.trim()?.lowercase()!="application/json")return@runInterruptible null
                    conn.inputStream.use{input->
                        val output=ByteArrayOutputStream()
                        val chunk=ByteArray(8192)
                        while(true){
                            check(!Thread.currentThread().isInterrupted&&System.nanoTime()<deadline)
                            val n=input.read(chunk)
                            if(n<0)break
                            check(output.size()+n<=endpoint.maxBytes)
                            output.write(chunk,0,n)
                        }
                        output.toString("UTF-8")
                    }
                }finally{conn.disconnect()}
            }}?:return null
            currentCoroutineContext().ensureActive()
            if(!current()||!NativeDriverReadSource.current(capture))return null
            return JSONObject(response)
        }catch(e:CancellationException){throw e}
        catch(_:Exception){return null}
        finally{pending=false}
    }
    suspend fun target(request:ConfirmedHostRequest,previous:VpsNavigationGeneration?=null):VpsNavigationGeneration?{
        if(!request.valid()||previous?.let{!it.usable()||!request.matches(it.target)}==true)return null
        val began=SystemClock.elapsedRealtime()
        val body=JSONObject().put("action","target_generation").put("rideId",request.rideId).put("phase",request.phase.name)
        previous?.let{body.put("expectedGeneration",it.generation)}
        val next=parseVpsTarget(call(VpsNavigationEndpoint.TARGET,body)?:return null,request)?:return null
        if(!current()||SystemClock.elapsedRealtime()-began !in 0..4999L)return null
        return next.takeIf{previous==null||previous==next}
    }
    fun resolver(grant:VpsNavigationGeneration,authorityCurrent:()->Boolean):LiveRouteResolver{
        check(grant.usable()&&current()&&authorityCurrent())
        return GuardedVpsRouteResolver(grant,{current()&&authorityCurrent()},GuardedVpsTransport{body->
            check(current()&&authorityCurrent())
            checkNotNull(call(VpsNavigationEndpoint.ROUTE,body))
        })
    }
}
