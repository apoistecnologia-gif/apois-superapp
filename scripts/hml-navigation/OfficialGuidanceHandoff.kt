package br.com.apois.navigation.lab

import android.os.Looper
import android.os.SystemClock

/** One-shot, acknowledged native stop for an explicitly opened confirmed ride.
 * No JS token, no engine, no audio permission, no persistent state. */
object OfficialGuidanceHandoff {
    class Ticket internal constructor()
    private var stoppedAt:Long?=null
    private var active:Ticket?=null
    private fun main()=check(Looper.myLooper()==Looper.getMainLooper())
    @JvmStatic fun acknowledgeStop(stopped:Boolean){
        main()
        active=null
        stoppedAt=if(stopped) SystemClock.elapsedRealtime() else null
    }
    @JvmStatic fun take():Ticket?{
        main()
        if(active!=null)return null
        val stamp=stoppedAt?:return null
        stoppedAt=null
        val age=SystemClock.elapsedRealtime()-stamp
        if(age !in 0L..8000L)return null
        return Ticket().also{active=it}
    }
    @JvmStatic fun current():Boolean{main();return active!=null}
    @JvmStatic fun release(ticket:Ticket?){main();if(active===ticket)active=null}
    @JvmStatic fun revoke(){main();active=null;stoppedAt=null}
}
