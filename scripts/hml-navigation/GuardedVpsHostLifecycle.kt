package br.com.apois.navigation.lab

import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Looper
import java.lang.ref.WeakReference

/** Inactive candidate only. No JS-supplied host, URL, token or enable flag.
 * A stale Activity can never destroy another Activity's installed host. */
object GuardedVpsHostLifecycle {
    private const val BACKEND="tbbzkrfupmqdywnzgnms.supabase.co"

    class Attachment internal constructor():AutoCloseable {
        private var active=true
        private var config:NativeHostConfiguration?=null
        internal fun current()=active
        internal fun own(value:NativeHostConfiguration){
            if(active)config=value else NativeConfirmedHost.destroyOwned(value)
        }
        override fun close(){
            check(Looper.myLooper()==Looper.getMainLooper())
            if(!active)return
            active=false
            val previous=config
            config=null
            previous?.let(NativeConfirmedHost::destroyOwned)
        }
    }

    @JvmStatic fun attach(activity:Activity):Attachment=attach(activity,false)
    @JvmStatic fun attach(activity:Activity,enabled:Boolean):Attachment{
        check(Looper.myLooper()==Looper.getMainLooper())
        val result=Attachment()
        if(!enabled)return result
        val owner=WeakReference(activity)
        val app=activity.applicationContext
        fun current()=result.current()&&owner.get()?.let{!it.isFinishing&&!it.isDestroyed}==true
        fun online()=runCatching{
            val manager=app.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val caps=manager?.getNetworkCapabilities(manager.activeNetwork)
            caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)==true&&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        }.getOrDefault(false)
        // No speech until a verified handoff from the original voice service.
        installGuardedVpsHostCandidate(enabled,BACKEND,::online,::current,OfficialGuidanceHandoff::current,result::own)
        return result
    }
}
