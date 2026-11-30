package br.com.apois.esri.lab

import android.os.SystemClock
import com.arcgismaps.ApiKey
import com.arcgismaps.mapping.ArcGISMap
import com.arcgismaps.mapping.Basemap
import com.arcgismaps.mapping.BasemapStyle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull

// A basemap-only session token, issued by the authorized server for a
// single application instance. Never pass a routing token or API key here.
// No default issuer, no global ArcGISEnvironment.apiKey, no stored token.
internal class MapSession internal constructor(
    internal val token:String,internal val deadlineElapsedMs:Long
){
    override fun toString()="MapSession(redacted)"
    fun valid(now:Long):Boolean=now>=0&&deadlineElapsedMs>now&&
        deadlineElapsedMs-now<=43200000L&&token.length in 16..8192&&
        token.all{it.code in 33..126}
}
internal fun interface MapSessionIssuer {
    suspend fun issue():MapSession?
}
internal class RealBasemap(private val issuer:MapSessionIssuer,private val current:()->Boolean) {
    private fun live()=runCatching{current()}.getOrDefault(false)
    suspend fun open():ArcGISMap? {
        if(!live())return null
        return try {
            withTimeoutOrNull(20000L) {
                val session=issuer.issue()?:return@withTimeoutOrNull null
                currentCoroutineContext().ensureActive()
                if(!live()||!session.valid(SystemClock.elapsedRealtime()))return@withTimeoutOrNull null
                val key=ApiKey.create(session.token)?:return@withTimeoutOrNull null
                val basemap=Basemap(basemapStyle=BasemapStyle.ArcGISNavigation)
                basemap.apiKey=key
                val map=ArcGISMap(basemap=basemap)
                var delivered=false
                try {
                    if(map.load().isFailure||basemap.load().isFailure)return@withTimeoutOrNull null
                    currentCoroutineContext().ensureActive()
                    if(!live()||!session.valid(SystemClock.elapsedRealtime()))return@withTimeoutOrNull null
                    delivered=true
                    map
                }finally{
                    if(!delivered)releaseEsriMap(map)
                }
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
}
// This factory is not yet registered in the original host. Actual session
// token compatibility, display of tile attribution and expiry/close cleanup
// must be confirmed on a physical test device before operational enablement.

// Release only the map created by the dedicated Esri factory. The original
// WebView or its map is never passed here.
internal fun releaseEsriMap(map:ArcGISMap){
    runCatching{map.basemap.value?.apiKey=null}
    runCatching{map.basemap.value?.cancelLoad()}
    runCatching{map.cancelLoad()}
}
