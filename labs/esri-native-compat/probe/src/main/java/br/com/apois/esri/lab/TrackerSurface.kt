package br.com.apois.esri.lab

import com.arcgismaps.location.Location
import com.arcgismaps.navigation.RouteTracker
import com.arcgismaps.tasks.networkanalysis.RouteParameters
import com.arcgismaps.tasks.networkanalysis.RouteResult
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

// Compile-only SDK surface. No registration, credential, route solve, GPS subscription,
// speech engine or backend call. A future lifecycle owner must cancel collectors and
// atomically gate all callbacks, and submit replacement routes through the server.
internal class TrackerSurface(private val policy: GuidancePolicy, private val lease: Lease) {
    private val trackingLock = Mutex()
    fun configure(parameters: RouteParameters) {
        check(policy.accepts(lease))
        parameters.returnDirections = true
        parameters.returnRoutes = true
        parameters.returnStops = true
        parameters.directionsLanguage = "pt-BR"
    }
    fun create(result: RouteResult): RouteTracker {
        check(policy.accepts(lease))
        require(result.routes.size == 1 && result.routes.first().directionManeuvers.isNotEmpty() && result.routes.first().stops.size >= 2 && result.routes.first().routeGeometry != null)
        return RouteTracker(routeResult = result, routeIndex = 0, skipCoincidentStops = true)
    }
    fun validFix(location:Location):Boolean = !location.lastKnown &&
        location.horizontalAccuracy.isFinite() && location.horizontalAccuracy > 0.0 && location.horizontalAccuracy <= 30.0 &&
        location.speed.isFinite() && location.speed >= 0 && location.course.isFinite() && location.course >= 0.0 && location.course < 360.0
    suspend fun track(tracker: RouteTracker, location: Location): Boolean = trackingLock.withLock {
        if (!policy.accepts(lease) || !validFix(location)) return@withLock false
        tracker.trackLocation(location).isSuccess && policy.accepts(lease)
    }
    fun audioReady(tracker: RouteTracker, ready: () -> Boolean) {
        tracker.setSpeechEngineReadyCallback { policy.accepts(lease) && ready() }
    }
    suspend fun observeVoice(tracker: RouteTracker, offer: (Lease,String) -> Unit) {
        tracker.newVoiceGuidance.collect { event ->
            if (policy.accepts(lease) && event.text.isNotBlank()) offer(lease,event.text)
        }
    }
    suspend fun observeProgress(tracker: RouteTracker, offer: (Lease,Boolean) -> Unit) {
        tracker.trackingStatus.collect { status ->
            if (status != null && policy.accepts(lease)) offer(lease,status.isOnRoute)
        }
    }
}
