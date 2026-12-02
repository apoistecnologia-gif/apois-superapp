package br.com.apois.navigation.lab

import android.os.Looper
import android.os.SystemClock

// Explicit trusted native composition only. No registration from JavaScript.
// The official backend/endpoint, real ride evidence and physical QA are gates.
internal fun interface NativeGuardedRouteFactory {
    fun open(target:ApprovedIndependentTarget,current:()->Boolean):LiveRouteResolver?
}
internal fun navigationModeMatches(localOnly:Boolean,guardedOnly:Boolean,local:Boolean,guarded:Boolean,issuer:Boolean):Boolean=
    if(guardedOnly) !localOnly&&!local&&guarded&&!issuer
    else !guarded&&nativeRoutingModeMatches(localOnly,local,issuer)

internal fun installGuardedVpsHostCandidate(enabled:Boolean=false,backendHost:String,
    online:()->Boolean,hostCurrent:()->Boolean,audioAuthorization:()->Boolean,
    onInstalled:(NativeHostConfiguration)->Unit={}):Boolean{
    if(!enabled)return false
    check(Looper.myLooper()==Looper.getMainLooper())
    val config=NativeHostConfiguration(
        approvedBackendHost=backendHost,routeEndpoint="",routeHost="",online=online,
        grant={request->
            val audioTicket=OfficialGuidanceHandoff.capture()
            val transport=GuardedVpsSessionTransport(backendHost)
            fun live()=transport.current()&&runCatching{hostCurrent()}.getOrDefault(false)
            if(!live())return@NativeHostConfiguration null
            val initial=transport.target(request)?:return@NativeHostConfiguration null
            if(!live())return@NativeHostConfiguration null
            NativeHostGrant(initial.target.identity,initial.target,::live,::live,null,
                audioAuthorization={live()&&audioAuthorization()&&OfficialGuidanceHandoff.current(audioTicket)},
                verifyEvidence={
                    val began=SystemClock.elapsedRealtime()
                    if(!live())null else {
                        val next=transport.target(request,initial)
                        if(next!=initial||!live())null else
                            routeEvidenceFromRead(NativeVerifiedRide(initial.target.identity,initial.target.rideId,
                                initial.target.phase,0,began,"carros"),initial.target,SystemClock.elapsedRealtime())
                    }
                },
                guardedFactory=NativeGuardedRouteFactory{target,current->
                    if(target!=initial.target||!live()||!current())null
                    else transport.resolver(initial){live()&&current()}
                }
            )
        },guardedVpsOnly=true,
        readyForOpening={runCatching{hostCurrent()&&online()&&NativeDriverReadSource.stamp()!=null}.getOrDefault(false)}
    )
    if(!NativeConfirmedHost.install(config))return false
    try{onInstalled(config)}catch(e:Exception){NativeConfirmedHost.destroyOwned(config);throw e}
    return true
}
