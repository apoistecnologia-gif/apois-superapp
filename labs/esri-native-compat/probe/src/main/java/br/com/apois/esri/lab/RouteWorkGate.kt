package br.com.apois.esri.lab

// Exactly one initial solve per coordinator. No retry burst or overlapping
// replacement. Closing/pausing invalidates every in-flight callback.
internal class RouteWorkGate {
    internal data class Ticket(val serial:Long,val replacement:Boolean)
    private var serial=0L
    private var pending:Ticket?=null
    private var started=false
    private var initialReady=false
    private var initialConsumed=false
    private var closed=false
    @Synchronized fun beginInitial():Ticket? {
        if(closed||started||pending!=null)return null
        started=true
        return Ticket(++serial,false).also{pending=it}
    }
    @Synchronized fun beginReplacement():Ticket? {
        if(closed||!initialReady||!initialConsumed||pending!=null)return null
        return Ticket(++serial,true).also{pending=it}
    }
    @Synchronized fun consumeInitial():Boolean {
        if(closed||!initialReady||initialConsumed||pending!=null)return false
        initialConsumed=true;return true
    }
    @Synchronized fun current(t:Ticket):Boolean=!closed&&pending==t
    @Synchronized fun finish(t:Ticket,success:Boolean):Boolean {
        if(!current(t))return false
        pending=null
        if(!t.replacement)initialReady=success
        return true
    }
    @Synchronized fun cancel(){pending=null;serial++}
    @Synchronized fun close(){closed=true;initialReady=false;initialConsumed=false;cancel()}
}
