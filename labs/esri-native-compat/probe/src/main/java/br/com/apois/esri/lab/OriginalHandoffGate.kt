package br.com.apois.esri.lab

// No automatic mutations. A handoff is an explicit request to open an
// existing original UI only after close acknowledgement and fresh proof.
internal class OriginalHandoffGate(private val rideId:String){
    internal data class Ticket(val serial:Long,val operation:Operation,val evidence:RideEvidence)
    private var serial=0L
    private var pending:Ticket?=null
    private var closed=false
    private var detached=false
    fun begin(op:Operation,evidence:RideEvidence):Ticket? {
        if(closed||pending!=null||evidence.rideId!=rideId||!matches(op,evidence.status))return null
        return Ticket(++serial,op,evidence).also{pending=it;detached=false}
    }
    fun acknowledge(t:Ticket,ack:Boolean):Boolean{
        if(closed||pending!=t||!ack)return false
        detached=true;return true
    }
    fun consume(t:Ticket,next:RideEvidence):Boolean {
        if(closed||pending!=t||!detached||next.rideId!=rideId||
            next.generation<=t.evidence.generation||!matches(t.operation,next.status))return false
        pending=null;closed=true;return true
    }
    fun close(){closed=true;pending=null;detached=false}
    private fun matches(op:Operation,status:String)=when(op){
        Operation.OPEN_ORIGINAL_PIN -> status in setOf("motorista_a_caminho","motorista_chegou")
        Operation.OPEN_ORIGINAL_FINISH -> status=="em_viagem"
        Operation.OPEN_ORIGINAL_RATING -> status=="finalizada"
    }
}
