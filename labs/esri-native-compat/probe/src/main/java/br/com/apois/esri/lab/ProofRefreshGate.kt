package br.com.apois.esri.lab

// In-memory candidate: refresh no earlier than 8 seconds after last proof
// or previous attempt. One in flight. Pausing revokes all old callbacks.
internal class ProofRefreshGate {
    private var serial=0L
    private var pending:Long?=null
    private var lastAttempt:Long?=null
    private var closed=false
    @Synchronized fun begin(now:Long,verifiedAt:Long):Long? {
        if(closed||pending!=null||verifiedAt<0||now<verifiedAt||now-verifiedAt !in 8000L..15000L||
            lastAttempt?.let{now<it||now-it<8000L}==true)return null
        lastAttempt=now
        return (++serial).also{pending=it}
    }
    @Synchronized fun accepts(ticket:Long):Boolean=!closed&&pending==ticket
    @Synchronized fun finish(ticket:Long):Boolean{
        if(!accepts(ticket))return false
        pending=null;return true
    }
    @Synchronized fun pause(){pending=null;serial++}
    @Synchronized fun close(){closed=true;pause()}
}
