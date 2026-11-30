package br.com.apois.esri.lab

// No credential, PIN, coordinates, amount, passenger or rating values cross
// the bridge. The caller must still own the exact native session and verify
// fresh authoritative evidence; this class only defines the transport shape.
internal data class EsriHandoffReference(val sessionId:String,val rideId:String,val phase:Phase,val revision:Long) {
    private val uuid=Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
    fun valid()=uuid.matches(sessionId)&&uuid.matches(rideId)&&revision in 0L..1000000000L
    fun event(operation:Operation,evidence:RideEvidence):Map<String,Any>? {
        if(!valid()||evidence.rideId!=rideId||evidence.generation<0)return null
        val action=when(operation){
            Operation.OPEN_ORIGINAL_PIN->"OPEN_PIN".takeIf{phase==Phase.TO_PICKUP&&evidence.status in setOf("motorista_a_caminho","motorista_chegou")}
            Operation.OPEN_ORIGINAL_FINISH->"ESRI_OPEN_FINISH".takeIf{phase==Phase.TO_DESTINATION&&evidence.status=="em_viagem"}
            Operation.OPEN_ORIGINAL_RATING->"ESRI_OPEN_RATING".takeIf{phase==Phase.TO_DESTINATION&&evidence.status=="finalizada"}
        }?:return null
        return payload(action)
    }
    fun external(evidence:RideEvidence):Map<String,Any>? {
        if(!valid()||evidence.rideId!=rideId||evidence.generation<0)return null
        val eligible=when(phase){
            Phase.TO_PICKUP->evidence.status in setOf("motorista_a_caminho","motorista_chegou")
            Phase.TO_DESTINATION->evidence.status=="em_viagem"
        }
        return if(eligible)payload("ESRI_RETURN_EXTERNAL") else null
    }
    private fun payload(action:String):Map<String,Any> = mapOf("sessionId" to sessionId,"rideId" to rideId,"revision" to revision,"action" to action)
}
