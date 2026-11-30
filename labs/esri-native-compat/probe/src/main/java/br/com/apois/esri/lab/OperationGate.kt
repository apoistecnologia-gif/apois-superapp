package br.com.apois.esri.lab

// Synthetic, host-supplied evidence only. A real host must authenticate and
// fetch it from the existing backend; no local action sets backend state.
internal enum class RideStage { PICKUP, BOARDING, TRIP, TERMINAL, UNKNOWN }
internal enum class Operation { OPEN_ORIGINAL_PIN, OPEN_ORIGINAL_FINISH, OPEN_ORIGINAL_RATING }
internal data class RideEvidence(val rideId: String, val status: String, val generation: Long)
internal class OperationGate(private val rideId: String) {
    private var current: RideEvidence? = null
    private var pending: Operation? = null
    private var closed = false
    private var terminal = false
    @Synchronized fun update(evidence: RideEvidence): Boolean {
        if (closed || (terminal && evidence.status != current?.status) || evidence.rideId != rideId || evidence.generation < 0 ||
            current?.let { evidence.generation <= it.generation } == true) return false
        // Only known authoritative states may advance an operation gate.
        if(evidence.status !in setOf("motorista_a_caminho","motorista_chegou","em_viagem","finalizada","cancelada"))return false
        val previousStage=stage()
        val previousOperation=operationForStage(previousStage)
        // A late backend snapshot must not move a confirmed trip back to pickup.
        if(previousStage==RideStage.TRIP && evidence.status in setOf("motorista_a_caminho","motorista_chegou"))return false
        if(previousStage==RideStage.BOARDING && evidence.status=="motorista_a_caminho")return false
        current = evidence
        terminal = evidence.status == "finalizada" || evidence.status == "cancelada"
        // A refresh of the same phase is not permission to issue another operation.
        if(previousOperation!=operationForStage(stage()))pending = null
        return true
    }
    @Synchronized fun stage(): RideStage = when(current?.status) {
        "motorista_a_caminho" -> RideStage.PICKUP
        "motorista_chegou" -> RideStage.BOARDING
        "em_viagem" -> RideStage.TRIP
        "finalizada" -> RideStage.TERMINAL
        else -> RideStage.UNKNOWN
    }
    @Synchronized fun operation(): Operation? {
        if (pending != null) return null
        return operationForStage(stage())
    }
    private fun operationForStage(stage:RideStage):Operation?=when(stage) {
        RideStage.PICKUP, RideStage.BOARDING -> Operation.OPEN_ORIGINAL_PIN
        RideStage.TRIP -> Operation.OPEN_ORIGINAL_FINISH
        RideStage.TERMINAL -> Operation.OPEN_ORIGINAL_RATING
        else -> null
    }
    @Synchronized fun request(operation: Operation): RideEvidence? {
        if (operation != operation()) return null
        pending = operation
        return current
    }
    @Synchronized fun dismiss() { closed = true; current = null; pending = null }
}
