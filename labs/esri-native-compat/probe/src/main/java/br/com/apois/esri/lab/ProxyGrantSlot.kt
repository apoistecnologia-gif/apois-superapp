package br.com.apois.esri.lab

import java.net.URI

// Never install this into a running global SDK HTTP client. The host must
// configure an approved interceptor at process initialization, with redirect
// and cache behavior proven before enabling the gateway.
internal class ProxyGrantSlot(private val host:String) {
    companion object {
        // The original JWT never enters the ArcGIS SDK. The control
        // function issues the grant; only the separate SDK slug consumes it.
        const val CONTROL_PREFIX="/functions/v1/apois-esri-hml"
        const val SDK_PREFIX="/functions/v1/apois-esri-sdk-hml"
        const val ROOT=SDK_PREFIX+"/Route/NAServer/Route_World"
        const val ISSUE=CONTROL_PREFIX+"/grant"
    }
    internal class Credential(val grant:String,val expiresMs:Long) {
        override fun toString()="Credential(redacted)"
    }
    internal enum class Match { UNRELATED, ROOT, MODES, SOLVE, DENIED }
    private var active:Credential?=null
    private var metadataReads=0
    private var solveSent=false
    init {
        require(host.matches(Regex("[a-z0-9.-]+"))&&host.contains('.')&&
            host.split('.').all{it.isNotBlank()&&!it.startsWith('-')&&!it.endsWith('-')}&&
            host!="route-api.arcgis.com")
    }
    val url:String get()="https://"+host+ROOT
    fun classify(raw:String):Match {
        val u=runCatching{URI(raw)}.getOrNull()?:return Match.DENIED
        if(!u.host.equals(host,ignoreCase=true))return Match.UNRELATED
        if(u.scheme!="https"||u.port!=-1&&u.port!=443||u.rawUserInfo!=null||
            u.rawQuery!=null||u.rawFragment!=null)return Match.DENIED
        return when(u.rawPath){
            ROOT->Match.ROOT
            ROOT+"/retrieveTravelModes"->Match.MODES
            ROOT+"/solve"->Match.SOLVE
            else->Match.DENIED
        }
    }
    @Synchronized fun install(c:Credential,now:Long):Boolean {
        if(active!=null||now<0||c.expiresMs<=now||c.expiresMs-now>10000L||
            !c.grant.matches(Regex("[A-Za-z0-9_-]{43}")))return false
        active=c;metadataReads=0;solveSent=false
        return true
    }
    @Synchronized fun authorize(raw:String,now:Long):Credential?{
        if(classify(raw) !in setOf(Match.ROOT,Match.MODES,Match.SOLVE))return null
        val a=active?:return null
        if(now<0||now>=a.expiresMs){active=null;return null}
        return a
    }
    // Distinct from read-only authorize(): this admission consumes the local
    // dispatch budget before the HTTP request, never on response success.
    @Synchronized fun dispatch(raw:String,now:Long):Credential?{
        val c=authorize(raw,now)?:return null
        if(solveSent)return null
        when(classify(raw)){
            Match.ROOT,Match.MODES->{if(metadataReads>=4)return null;metadataReads++}
            Match.SOLVE->solveSent=true
            else->return null
        }
        return c
    }
    @Synchronized fun clear(c:Credential){if(active===c){active=null;metadataReads=0;solveSent=false}}
    @Synchronized fun revoke(){active=null;metadataReads=0;solveSent=false}
}
