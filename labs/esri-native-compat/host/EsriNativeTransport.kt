package br.com.apois.esri.lab

import android.os.Looper
import br.com.apois.navigation.lab.NativeDriverReadSource
import br.com.apois.navigation.lab.approvedReadBase
import com.arcgismaps.mapping.ArcGISMap
import java.security.MessageDigest

// Host-only transport assembly. Reuse the original native service's session
// epoch, never obtain credentials from a new WebView bridge or global SDK key.
// This assembly is not registered and all runtime navigation gates stay closed.
internal class EsriNativeTransport(private val authority:(RouteIntent)->Boolean){
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    private fun original():NativeDriverReadSource.Capture?{
        main()
        val c=NativeDriverReadSource.capture()?:return null
        if(!GrantWire.validBearer("Bearer "+c.access))return null
        if(runCatching{approvedReadBase(c.base,HOST)}.isFailure)return null
        return c.takeIf{NativeDriverReadSource.current(it)}
    }
    val slot=ProxyGrantSlot(HOST)
    val routeIssuer=HttpsGrantIssuer(slot,{
        original()?.let{c->HttpsGrantIssuer.Capture("Bearer "+c.access){NativeDriverReadSource.current(c)}}
    },{it.boundCurrent()},authority)
    private val mapIssuer=HttpsMapSessionIssuer({
        original()?.let{c->
            val digest=MessageDigest.getInstance("SHA-256").digest((c.sourceId.toString()+":"+c.access).toByteArray(Charsets.UTF_8))
            val scope=digest.joinToString(""){"%02x".format(it.toInt() and 255)}
            HttpsMapSessionIssuer.Capture("Bearer "+c.access,scope){NativeDriverReadSource.current(c)}
        }
    },{it.boundCurrent()},authority)
    suspend fun map(intent:RouteIntent):ArcGISMap?{
        main()
        val stamp=NativeDriverReadSource.stamp()?:return null
        fun live()=NativeDriverReadSource.current(stamp)&&runCatching{authority(intent)}.getOrDefault(false)
        return RealBasemap(MapSessionIssuer{mapIssuer.issue(intent)},::live).open()
    }
    suspend fun close(){main();mapIssuer.close()}
    companion object {private const val HOST="tbbzkrfupmqdywnzgnms.supabase.co"}
}
