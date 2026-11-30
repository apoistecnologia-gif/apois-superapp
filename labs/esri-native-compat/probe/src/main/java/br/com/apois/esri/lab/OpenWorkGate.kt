package br.com.apois.esri.lab

// No concurrent preparation, no opening after cancellation, no implicit retry
// after an ambiguous attachment. The owner controls reopening explicitly.
internal class OpenWorkGate {
    internal data class Ticket(val serial:Long)
    private var serial=0L
    private var pending:Ticket?=null
    private var attached:Ticket?=null
    private var closed=false
    @Synchronized fun begin():Ticket? {
        if(closed||pending!=null||attached!=null)return null
        return Ticket(++serial).also{pending=it}
    }
    @Synchronized fun current(t:Ticket):Boolean=!closed&&pending==t
    @Synchronized fun commit(t:Ticket):Boolean{
        if(!current(t))return false
        pending=null;attached=t;return true
    }
    @Synchronized fun finish(t:Ticket){if(pending==t)pending=null}
    @Synchronized fun release(t:Ticket){if(attached==t)attached=null}
    @Synchronized fun cancel(){pending=null;serial++}
    @Synchronized fun close(){closed=true;attached=null;cancel()}
}
