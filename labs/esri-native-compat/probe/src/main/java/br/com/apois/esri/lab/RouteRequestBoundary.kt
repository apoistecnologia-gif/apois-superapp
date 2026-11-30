package br.com.apois.esri.lab

import java.net.URI
import java.util.Locale

internal object RouteRequestBoundary {
    private val blocked=setOf("token","access_token","api_key","apikey","authorization","grant","x-apois-route-grant","cookie","client_secret")
    fun safeHeader(name:String)=name.lowercase(Locale.ROOT) in setOf("accept","content-type","user-agent")
    fun directRoute(raw:String):Boolean{
        val u=runCatching{URI(raw)}.getOrNull()?:return true
        val host=u.host?.lowercase(Locale.ROOT)?:return true
        val path=u.rawPath.orEmpty().lowercase(Locale.ROOT)
        return host=="route-api.arcgis.com"||host=="route.arcgis.com"||
            (host.endsWith(".arcgis.com")&&(path.contains("/naserver/")||path.contains("/routing/")||path.contains("/solve")))
    }
    fun allowed(match:ProxyGrantSlot.Match,method:String,params:List<Pair<String,String>>):Boolean {
        val normalized=method.uppercase(Locale.ROOT)
        if(params.size !in 1..64||params.map{it.first}.distinct().size!=params.size||
            params.any{it.first.isBlank()||it.first.length>128||it.first.lowercase(Locale.ROOT) in blocked||it.second.length>65536}||
            params.sumOf{it.first.length.toLong()+it.second.length}>65536)return false
        return when(match){
            ProxyGrantSlot.Match.ROOT,ProxyGrantSlot.Match.MODES -> normalized in setOf("GET","POST")&&params==listOf("f" to "json")
            ProxyGrantSlot.Match.SOLVE -> normalized=="POST"&&params.any{it.first=="f"&&it.second=="json"}
            else->false
        }
    }
}
