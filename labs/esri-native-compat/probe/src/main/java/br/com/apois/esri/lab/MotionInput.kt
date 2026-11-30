package br.com.apois.esri.lab

// RouteTracker needs both measured values. Missing speed is not zero and
// missing course is not north. Position-only fixes never enter RouteTracker.
internal object MotionInput {
    fun usable(speed:Double?,course:Double?):Boolean =
        speed!=null&&course!=null&&speed.isFinite()&&speed>=0.0&&
        course.isFinite()&&course>=0.0&&course<360.0
}
