package br.com.apois.esri.lab

// Offline policy prototype only; no route service, credentials, or ride mutations.
internal enum class Phase { TO_PICKUP, TO_DESTINATION }
internal data class Lease(val rideId: String, val generation: Long, val phase: Phase)
internal data class Fix(val sequence: Long, val elapsedMs: Long, val accuracyMeters: Double, val onRoute: Boolean)
internal data class RerouteTicket(val lease: Lease, val serial: Long)
internal class GuidancePolicy {
    private var generation = 0L
    private var active: Lease? = null
    private var lastSequence = -1L
    private var lastFixMs = -1L
    private var firstOffMs = -1L
    private var offCount = 0
    private var lastRequestMs: Long? = null
    private var total = 0
    private var budgetRideId: String? = null
    private var serial = 0L
    private var pending: RerouteTicket? = null
    @Synchronized fun begin(rideId: String, phase: Phase, backendConfirmed: Boolean, sdkInt: Int): Lease? {
        active = null
        generation++
        pending = null
        lastSequence = -1
        lastFixMs = -1
        firstOffMs = -1
        offCount = 0
        if (!backendConfirmed || sdkInt < 29 || rideId.isBlank()) return null
        // Reopening or a rejected handoff cannot reset this ride's budget.
        // A new ride identity must be authorized by the future host.
        if (budgetRideId != rideId) { total = 0; lastRequestMs = null; budgetRideId = rideId }
        return Lease(rideId,generation,phase).also { active = it }
    }
    @Synchronized fun accepts(lease: Lease): Boolean = active == lease
    @Synchronized fun revoke() { active = null; pending = null; generation++ }
    @Synchronized fun revokeIfCurrent(lease:Lease) { if(accepts(lease))revoke() }
    @Synchronized fun suspendTracking(lease:Lease) {
        if(!accepts(lease))return
        pending=null;firstOffMs=-1;offCount=0
        // Keep monotonic GPS sequence and budget across foreground transitions.
    }
    @Synchronized fun observe(lease: Lease, fix: Fix, nowMs: Long): RerouteTicket? {
        if (!accepts(lease) || nowMs < 0 || fix.elapsedMs < 0 ||
            fix.elapsedMs > nowMs || nowMs - fix.elapsedMs > 5000 ||
            fix.sequence <= lastSequence || fix.elapsedMs <= lastFixMs) return null
        val gap = lastFixMs >= 0 && fix.elapsedMs - lastFixMs > 5000
        lastSequence = fix.sequence
        lastFixMs = fix.elapsedMs
        if (gap || fix.onRoute || !fix.accuracyMeters.isFinite() ||
            fix.accuracyMeters < 0 || fix.accuracyMeters > 30) {
            offCount = 0; firstOffMs = -1
            // A returned-to-route fix or unreliable continuity invalidates any pending replacement.
            pending = null
            return null
        }
        if (firstOffMs < 0) firstOffMs = fix.elapsedMs
        offCount++
        if (offCount < 3 || fix.elapsedMs - firstOffMs < 3000 ||
            pending != null || total >= 3 ||
            lastRequestMs?.let { nowMs - it < 30000 } == true) return null
        total++; lastRequestMs = nowMs
        return RerouteTicket(lease,++serial).also { pending = it }
    }
    @Synchronized fun isPending(ticket:RerouteTicket):Boolean = accepts(ticket.lease) && pending == ticket
    @Synchronized fun complete(ticket: RerouteTicket): Boolean {
        if (!accepts(ticket.lease) || pending != ticket) return false
        pending = null; firstOffMs = -1; offCount = 0
        return true
    }
}
