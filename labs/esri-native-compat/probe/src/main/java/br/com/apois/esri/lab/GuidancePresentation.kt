package br.com.apois.esri.lab

import android.os.Looper
import com.arcgismaps.Color
import com.arcgismaps.geometry.Polyline
import com.arcgismaps.geometry.Point
import com.arcgismaps.location.Location
import com.arcgismaps.mapping.symbology.SimpleLineSymbol
import com.arcgismaps.mapping.symbology.SimpleLineSymbolStyle
import com.arcgismaps.mapping.symbology.SimpleMarkerSymbol
import com.arcgismaps.mapping.symbology.SimpleMarkerSymbolStyle
import com.arcgismaps.mapping.view.Graphic
import com.arcgismaps.mapping.view.GraphicsOverlay
import com.arcgismaps.mapping.view.MapView
import com.arcgismaps.navigation.DestinationStatus
import com.arcgismaps.navigation.TrackingStatus
import com.arcgismaps.navigation.RouteTracker
import kotlinx.coroutines.flow.collect

// Transient UI snapshot. Never persisted, logged or exported to another provider.
internal class GuidanceFrame(
    val lease: Lease, val remaining: Polyline, val traveled: Polyline,
    val displayLocation: Location, val maneuver: String?,
    val etaMinutes: Double?, val remainingMeters: Double?, val onRoute: Boolean, val arrivedHint: Boolean
)
internal suspend fun observeGuidance(tracker: RouteTracker, policy: GuidancePolicy,
    lease: Lease, deliver: (GuidanceFrame) -> Unit) {
    tracker.trackingStatus.collect { status ->
        if (status != null && policy.accepts(lease)) {
            val route = status.routeResult.routes.singleOrNull() ?: return@collect
            val maneuver = route.directionManeuvers.getOrNull(status.currentManeuverIndex)
            val progress = status.routeProgress
            val eta = status.destinationProgress.remainingTime.takeIf { it.isFinite() && it >= 0.0 }
            val meters = status.destinationProgress.remainingDistance.distance.takeIf { it.isFinite() && it >= 0.0 }
            deliver(GuidanceFrame(lease,progress.remainingGeometry,progress.traversedGeometry,
                status.displayLocation,maneuver?.directionText?.takeIf { it.isNotBlank() },eta,meters,status.isOnRoute,
                status.destinationStatus == DestinationStatus.Reached))
        }
    }
}

// Only updates an overlay owned by this surface. UI callbacks run on main;
// no changes to base map, other overlays, GPS provider, or ride state.
internal class RouteOverlay(private val mapView: MapView, private val policy: GuidancePolicy,
    private val lease: Lease) {
    private val overlay = GraphicsOverlay()
    private val remaining = Graphic(symbol = SimpleLineSymbol(SimpleLineSymbolStyle.Solid,Color.fromRgba(26,98,210),7f))
    private val traveled = Graphic(symbol = SimpleLineSymbol(SimpleLineSymbolStyle.Solid,Color.fromRgba(120,130,140),5f))
    private val vehicle=Graphic(symbol=SimpleMarkerSymbol(SimpleMarkerSymbolStyle.Circle,Color.fromRgba(26,98,210),18f))
    private var attached = false
    private var closed = false
    fun attach(): Boolean {
        check(Looper.myLooper() == Looper.getMainLooper())
        if (closed || !policy.accepts(lease)) return false
        if (!attached) {
            overlay.graphics.addAll(listOf(traveled,remaining,vehicle))
            mapView.graphicsOverlays.add(overlay)
            attached = true
        }
        return true
    }
    fun render(frame: GuidanceFrame): Boolean {
        check(Looper.myLooper() == Looper.getMainLooper())
        if (closed || !attached || frame.lease != lease || !policy.accepts(lease)) return false
        remaining.geometry = frame.remaining
        traveled.geometry = frame.traveled
        vehicle.geometry=frame.displayLocation.position
        return true
    }
    fun preview(point:Point,route:Polyline):Boolean {
        check(Looper.myLooper()==Looper.getMainLooper())
        if(closed||!attached||!policy.accepts(lease))return false
        remaining.geometry=route;traveled.geometry=null;vehicle.geometry=point
        return true
    }
    fun clearProgress() {
        check(Looper.myLooper() == Looper.getMainLooper())
        remaining.geometry=null;traveled.geometry=null;vehicle.geometry=null
    }
    fun close() {
        check(Looper.myLooper() == Looper.getMainLooper())
        closed = true
        if (attached) mapView.graphicsOverlays.remove(overlay)
        overlay.graphics.clear()
        remaining.geometry = null
        traveled.geometry = null
        vehicle.geometry = null
        attached = false
    }
}
