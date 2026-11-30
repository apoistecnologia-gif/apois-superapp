package br.com.apois.esri.lab

import android.os.Looper
import android.view.ViewGroup
import android.widget.FrameLayout

// Only an explicitly supplied, dedicated and empty native container is used.
// Never replace the WebView, setContentView or remove unrelated views.
internal class EsriPanelMount(private val container:FrameLayout) {
    private var owned:NavigationPanel?=null
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    fun mount(panel:NavigationPanel):Boolean {
        main()
        if(owned!=null||container.childCount!=0||panel.parent!=null||!container.isAttachedToWindow)return false
        owned=panel
        return try{
            container.addView(panel,FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT))
            panel.parent===container&&panel.isAttachedToWindow
        }catch(_:Exception){false}
    }
    fun detach(panel:NavigationPanel):Boolean {
        main()
        if(owned!==panel)return panel.parent==null&&!panel.isAttachedToWindow
        if(panel.parent===container)container.removeView(panel)
        val detached=panel.parent==null&&!panel.isAttachedToWindow
        if(detached)owned=null
        return detached
    }
}
