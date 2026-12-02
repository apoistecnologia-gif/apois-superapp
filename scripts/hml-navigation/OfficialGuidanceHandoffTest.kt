package br.com.apois.navigation.lab

import org.junit.Test
import org.junit.Assert.*

class OfficialGuidanceHandoffTest {
    @Test fun freshStopIsOneShotAndCannotTransferBetweenSessions(){
        var now=100L
        val s=GuidanceHandoffState{now}
        assertNull(s.take())
        s.acknowledgeStop(true)
        val old=s.take()
        assertNotNull(old)
        assertTrue(s.current(old))
        assertNull(s.take())
        s.acknowledgeStop(true)
        assertFalse(s.current(old))
        val fresh=s.take()
        assertNotSame(old,fresh)
        assertTrue(s.current(fresh))
        s.release(old)
        assertTrue(s.current(fresh))
        s.revoke()
        assertFalse(s.current(fresh))
        assertNull(s.take())
    }
    @Test fun failureAndExpiredOrBackwardsClockCannotAuthorize(){
        var now=100L
        val s=GuidanceHandoffState{now}
        s.acknowledgeStop(false)
        assertNull(s.take())
        s.acknowledgeStop(true)
        now=8101L
        assertNull(s.take())
        s.acknowledgeStop(true)
        now=8100L
        assertNull(s.take())
    }
}
