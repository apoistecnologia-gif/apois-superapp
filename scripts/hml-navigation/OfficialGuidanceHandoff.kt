package br.com.apois.navigation.lab

import android.os.Looper
import android.os.SystemClock

// A one-shot state machine, independent of the Android clock for JVM testing.
internal class GuidanceHandoffState(private val now:()->Long) {
    class Ticket internal constructor()
    private var stoppedAt:Long?=null
    private var active:Ticket?=null
    fun acknowledgeStop(stopped:Boolean){
        active=null
        stoppedAt=if(stopped) now() else null
    }
    fun take():Ticket?{
        if(active!=null)return null
        val stamp=stoppedAt?:return null
        stoppedAt=null
        if(now()-stamp !in 0L..8000L)return null
        return Ticket().also{active=it}
    }
    fun capture():Ticket?=active
    fun current(ticket:Ticket?):Boolean=ticket!=null&&active===ticket
    fun release(ticket:Ticket?){if(active===ticket)active=null}
    fun revoke(){active=null;stoppedAt=null}
}

/** One-shot, acknowledged native stop for an explicitly opened confirmed ride.
 * No JS token, no engine, no audio permission, no persistent state. */
object OfficialGuidanceHandoff {
    class Ticket internal constructor(internal val state:GuidanceHandoffState.Ticket)
    private val state=GuidanceHandoffState(SystemClock::elapsedRealtime)
    private fun main()=check(Looper.myLooper()==Looper.getMainLooper())
    @JvmStatic fun acknowledgeStop(stopped:Boolean){main();state.acknowledgeStop(stopped)}
    @JvmStatic fun take():Ticket?{main();return state.take()?.let(::Ticket)}
    internal fun capture():GuidanceHandoffState.Ticket?{main();return state.capture()}
    internal fun current(ticket:GuidanceHandoffState.Ticket?):Boolean{main();return state.current(ticket)}
    @JvmStatic fun release(ticket:Ticket?){main();state.release(ticket?.state)}
    @JvmStatic fun revoke(){main();state.revoke()}
}
