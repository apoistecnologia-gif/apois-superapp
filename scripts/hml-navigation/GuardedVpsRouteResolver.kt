package br.com.apois.navigation.lab

import org.json.JSONObject
import uniffi.ferrostar.Route
import uniffi.ferrostar.RouteAdapter
import uniffi.ferrostar.WellKnownRouteProvider
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

// Candidate inside the native laboratory module only. No URL, token or
// coordinates accepted from Capacitor. Transport remains an injected trusted
// native dependency. Never register this resolver in the official APK yet.
internal data class VpsNavigationGeneration(
    val target:ApprovedIndependentTarget,
    val generation:String,
    val evidenceId:String,
    val evidenceVersion:Int
){
    fun usable():Boolean=target.usable()&&target.source in setOf(RoutingTargetSource.INDEPENDENT_OSM,RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE)&&
        nativeRideUuid.matches(generation)&&nativeRideUuid.matches(evidenceId)&&evidenceVersion>0
}

internal fun vpsRouteBody(grant:VpsNavigationGeneration,origin:RegionalPoint,destination:RegionalPoint):JSONObject{
    require(grant.usable()&&origin.valid()&&destination==grant.target.point)
    return JSONObject().put("rideId",grant.target.rideId).put("phase",grant.target.phase.name)
        .put("expectedGeneration",grant.generation)
        .put("origin",JSONObject().put("lat",origin.lat).put("lng",origin.lng))
}
internal fun vpsRouteResponse(grant:VpsNavigationGeneration,response:JSONObject):ByteArray{
    check(grant.usable())
    check(response.length()==6&&listOf("ok","contract","rideId","phase","generation","route").all(response::has))
    check(response.opt("ok")==true&&response.opt("contract")=="ferrostar-osrm-v1"&&
        response.opt("rideId")==grant.target.rideId&&response.opt("phase")==grant.target.phase.name&&
        response.opt("generation")==grant.generation)
    val route=checkNotNull(response.optJSONObject("route"))
    check(route.opt("code")=="Ok"&&route.optJSONArray("routes")?.length()==1)
    return route.toString().toByteArray(Charsets.UTF_8).also{check(it.size<=2_000_000)}
}

internal fun interface GuardedVpsTransport {
    suspend fun route(body:JSONObject):JSONObject
}

internal class GuardedVpsRouteResolver(
    private val grant:VpsNavigationGeneration,
    private val current:()->Boolean,
    private val transport:GuardedVpsTransport
):LiveRouteResolver{
    private fun authorized(origin:RegionalPoint,destination:RegionalPoint)=
        grant.usable()&&origin.valid()&&destination==grant.target.point&&runCatching{current()}.getOrDefault(false)
    override suspend fun resolve(origin:RegionalPoint,destination:RegionalPoint):Route{
        check(authorized(origin,destination))
        val response=transport.route(vpsRouteBody(grant,origin,destination))
        currentCoroutineContext().ensureActive()
        check(authorized(origin,destination))
        val bytes=vpsRouteResponse(grant,response)
        // The URL below is a parser identifier only. The SDK adapter is never
        // allowed to issue the request; actual transport is the injected gate.
        val adapter=RouteAdapter.fromWellKnownRouteProvider(
            WellKnownRouteProvider.Valhalla("https://cartografia-hml.apoisbrasil.com.br/navigation/v1/route","auto"))
        val route=adapter.parseResponse(bytes).single()
        check(routeEndpointsMatch(route.geometry.map{RegionalPoint(it.lat,it.lng)},origin,destination))
        check(authorized(origin,destination))
        return route
    }
}
