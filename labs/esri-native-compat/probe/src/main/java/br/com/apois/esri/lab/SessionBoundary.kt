package br.com.apois.esri.lab

// Pure session boundary: a paused or revoked session cannot accept work already
// queued by a prior foreground generation, even if the same ride resumes.
internal data class SessionTicket(val epoch:Long)
internal class SessionBoundary {
    private var epoch=0L
    private var active=false
    private var closed=false
    @Synchronized fun resume():SessionTicket? {
        if(closed || active)return null
        active=true
        return SessionTicket(++epoch)
    }
    @Synchronized fun accepts(ticket:SessionTicket):Boolean = !closed && active && epoch==ticket.epoch
    @Synchronized fun pause() { active=false;epoch++ }
    @Synchronized fun close() { closed=true;active=false;epoch++ }
}
