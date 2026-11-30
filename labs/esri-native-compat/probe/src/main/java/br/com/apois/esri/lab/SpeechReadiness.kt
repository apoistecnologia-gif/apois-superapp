package br.com.apois.esri.lab

// Immutable snapshot read by the SDK callback on any thread. It cannot call
// the host engine or access mutable Android/UI state; the main-thread speech
// offer still revalidates authority independently.
internal class SpeechReadiness {
    private data class Snapshot(val ticket:SessionTicket,val fixMs:Long)
    @Volatile private var snapshot:Snapshot?=null
    fun update(ticket:SessionTicket,fixMs:Long,ready:Boolean){
        snapshot=if(ready&&fixMs>=0)Snapshot(ticket,fixMs)else null
    }
    fun clear(){snapshot=null}
    fun ready(ticket:SessionTicket,nowMs:Long):Boolean {
        val s=snapshot?:return false
        return s.ticket==ticket&&nowMs>=s.fixMs&&nowMs-s.fixMs<=5000
    }
}
