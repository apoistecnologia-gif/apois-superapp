package br.com.apois.esri.lab

import android.location.Location as AndroidLocation
import android.os.Build
import android.os.Looper
import android.os.SystemClock
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.SpatialReference
import com.arcgismaps.location.Location
import java.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

// In-process, navigation-only ingress. Existing service retains its presence
// and dispatch behavior. No API, location subscription, cache or credential.
object EsriHostIngress {
    private var epoch=0L
    private var source:Long?=null
    private var started=0L
    private var subscriber:Subscriber?=null
    private data class Subscriber(val id:Long,val source:Long,val started:Long,val current:()->Boolean,
        val submit:(HostFix)->Boolean,val revoke:()->Unit,var last:Long=-1L,var sequence:Long=0L)
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    @JvmStatic fun beginSource():Long {
        main();source=null;drop()
        started=SystemClock.elapsedRealtime()
        return (++epoch).also{source=it}
    }
    @JvmStatic fun endSource(id:Long){
        main();if(source!=id)return
        source=null;drop()
    }
    internal fun subscribe(current:()->Boolean,submit:(HostFix)->Boolean,revoke:()->Unit):Long? {
        main()
        val active=source?:return null
        if(subscriber!=null||!current())return null
        val id=++epoch
        subscriber=Subscriber(id,active,SystemClock.elapsedRealtime(),current,submit,revoke)
        return id
    }
    // A fresh fix only, acquired through the existing service. No disk cache,
    // second provider, old fix replay, or subscription left after cancellation.
    internal suspend fun awaitInitial(current:()->Boolean):HostFix? {
        main()
        val result=CompletableDeferred<HostFix?>()
        val id=subscribe(current,{fix->result.complete(fix);true},{result.complete(null)})?:return null
        return try{
            withTimeoutOrNull(5000L){result.await()}?.takeIf{runCatching{current()}.getOrDefault(false)}
        }finally{unsubscribe(id);result.cancel()}
    }
    internal fun unsubscribe(id:Long){main();if(subscriber?.id==id)subscriber=null}
    private fun drop(){val old=subscriber;subscriber=null;old?.let{runCatching{it.revoke()}}}
    @JvmStatic fun publish(id:Long,fix:AndroidLocation) {
        main()
        val s=subscriber?:return
        if(source!=id||s.source!=id)return
        if(!runCatching{s.current()}.getOrDefault(false)){drop();return}
        val ms=fix.elapsedRealtimeNanos/1_000_000L
        val now=SystemClock.elapsedRealtime()
        @Suppress("DEPRECATION")
        val mock=if(Build.VERSION.SDK_INT>=31)fix.isMock else fix.isFromMockProvider
        if(mock||ms<=0||ms<maxOf(started,s.started)||ms<=s.last||ms>now||now-ms>5000||
            !fix.latitude.isFinite()||!fix.longitude.isFinite()||fix.latitude !in -90.0..90.0||
            fix.longitude !in -180.0..180.0||!fix.hasAccuracy()||!fix.accuracy.isFinite()||
            fix.accuracy<=0f||fix.accuracy>30f||
            fix.time<=0||fix.time>System.currentTimeMillis()+5000||System.currentTimeMillis()-fix.time>30000)return
        if(s.last>=0&&ms-s.last<750)return
        val position=Point(fix.longitude,fix.latitude,SpatialReference.wgs84())
        // A stationary device can report a precise position without motion.
        // Do not manufacture north/zero speed or submit incomplete data to RouteTracker.
        val speed=fix.speed.toDouble().takeIf{fix.hasSpeed()}
        val course=fix.bearing.toDouble().takeIf{fix.hasBearing()}
        val converted=if(MotionInput.usable(speed,course)) Location.create(
            position=position,
            horizontalAccuracy=fix.accuracy.toDouble(),
            verticalAccuracy=if(fix.hasVerticalAccuracy())fix.verticalAccuracyMeters.toDouble() else Double.NaN,
            speed=checkNotNull(speed),course=checkNotNull(course),
            lastKnown=false,timestamp=Instant.ofEpochMilli(fix.time)) else null
        s.last=ms
        if(subscriber===s&&source==id&&runCatching{s.current()}.getOrDefault(false)){
            runCatching{s.submit(HostFix(position,converted,++s.sequence,ms))}.onFailure{drop()}
        }
    }
}
