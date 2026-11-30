package br.com.apois.esri.lab

// Synthetic, host-supplied evidence only. A real host must authenticate and
// fetch it from the existing backend; no local action sets backend state.
internal enum class RideStage { PICKUP, BOARDING, TRIP, TERMINAL, UNKNOWN }
internal enum class Operation { OPEN_ORIGINAL_PIN, OPEN_ORIGINAL_FINISH, OPEN_ORIGINAL_RATING }
internal data class RideEvidence(val rideId: String, val status: String, val generation: Long)
internal class OperationGate(private val rideId: String) {
    private var current: RideEvidence? = null
    private var pending: Operation? = null
    @Synchronized fun update(evidence: RideEvidence): Boolean {
        if (evidence.rideId != rideId || evidence.generation < 0 ||
            current?.let { evidence.generation <= it.generation } == true) return false
        current = evidence
        pending = null
        return true
    }
    @Synchronized fun stage(): RideStage = when(current?.status) {
        "motorista_a_caminho" -> RideStage.PICKUP
        "motorista_chegou" -> RideStage.BOARDING
        "em_andamento" -> RideStage.TRIP
        "finalizada" -> RideStage.TERMINAL
        else -> RideStage.UNKNOWN
    }
    @Synchronized fun operation(): Operation? {
        if (pending != null) return null
        return when(stage()) {
            RideStage.PICKUP, RideStage.BOARDING -> Operation.OPEN_ORIGINAL_PIN
            RideStage.TRIP -> Operation.OPEN_ORIGINAL_FINISH
            RideStage.TERMINAL -> Operation.OPEN_ORIGINAL_RATING
            else -> null
        }
    }
    @Synchronized fun request(operation: Operation): RideEvidence? {
        if (operation != operation()) return null
        pending = operation
        return current
    }
    @Synchronized fun dismiss() { current = null; pending = null }
}
