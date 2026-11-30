package br.com.apois.esri.lab

import android.content.Context
import android.os.Looper
import com.arcgismaps.ArcGISEnvironment
import java.net.Proxy
import kotlin.time.Duration.Companion.seconds

// Shared process owner; no late installation from a plugin or per ride.
// Enabling any host flag alone does not activate SDK networking.
object EsriSdkNetwork {
    private const val APPROVED=false
    internal val slot=ProxyGrantSlot("tbbzkrfupmqdywnzgnms.supabase.co")
    private var attempted=false
    private var installed=false
    @JvmStatic fun install(context:Context):Boolean {
        check(Looper.myLooper()==Looper.getMainLooper())
        if(!APPROVED)return false
        if(attempted)return installed
        attempted=true
        installed=runCatching{
            ArcGISEnvironment.applicationContext=context.applicationContext
            ArcGISEnvironment.configureArcGISHttpClient {
                proxy(Proxy.NO_PROXY)
                connectTimeout(3.seconds)
                readTimeout(8.seconds)
                writeTimeout(3.seconds)
                interceptor(ProxyRouteInterceptor(slot))
            }
            true
        }.getOrDefault(false)
        return installed
    }
    internal fun ready():Boolean=installed
}
