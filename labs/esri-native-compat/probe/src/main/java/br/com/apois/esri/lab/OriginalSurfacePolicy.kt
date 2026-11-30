package br.com.apois.esri.lab

// A canceled ride never has an available PIN, finish or rating operation.
// A pickup overlay must release the original controller on a confirmed trip
// transition. A finalized trip can still expose the existing rating handoff.
internal object OriginalSurfacePolicy {
    fun mustDetach(phase:Phase,status:String):Boolean=when(status){
        "cancelada"->true
        "em_viagem"->phase==Phase.TO_PICKUP
        "motorista_a_caminho","motorista_chegou"->phase==Phase.TO_DESTINATION
        "finalizada"->phase==Phase.TO_PICKUP
        else->true
    }
}
