package br.com.apois.esri.preview

import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import com.arcgismaps.ArcGISEnvironment
import com.arcgismaps.Color
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.Polyline
import com.arcgismaps.geometry.SpatialReference
import com.arcgismaps.mapping.ArcGISMap
import com.arcgismaps.mapping.Viewpoint
import com.arcgismaps.mapping.symbology.SimpleLineSymbol
import com.arcgismaps.mapping.symbology.SimpleLineSymbolStyle
import com.arcgismaps.mapping.symbology.SimpleMarkerSymbol
import com.arcgismaps.mapping.symbology.SimpleMarkerSymbolStyle
import com.arcgismaps.mapping.view.Graphic
import com.arcgismaps.mapping.view.GraphicsOverlay
import com.arcgismaps.mapping.view.MapView
import java.io.IOException

/** Standalone, non-exported activity inside the original QA APK.
 * No real basemap, route service, GPS, auth, production records or API key.
 * Never a substitute for operational navigation. */
class EsriPreviewActivity : ComponentActivity() {
    private lateinit var mapView:MapView
    private lateinit var marker:Graphic
    private var step=0
    private val sr=SpatialReference.wgs84()
    private val points by lazy { listOf(Point(-40.5,-9.4,sr),Point(-40.499,-9.4,sr),Point(-40.499,-9.399,sr),Point(-40.498,-9.399,sr)) }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        ArcGISEnvironment.applicationContext=applicationContext
        // The preview APK contains no other Esri runtime. Every SDK HTTP request
        // is denied; the map has no remote layers or online basemap.
        ArcGISEnvironment.configureArcGISHttpClient { interceptor { throw IOException("Offline QA preview") } }
        val root=LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL
            setBackgroundColor(android.graphics.Color.WHITE)
            val pad=(12*resources.displayMetrics.density).toInt()
            setPadding(pad,pad,pad,pad)
        }
        val title=TextView(this).apply { text="APOIS Motorista · Esri HML";textSize=21f;setTextColor(android.graphics.Color.BLACK) }
        val notice=TextView(this).apply{
            text="SIMULAÇÃO OFFLINE — sem ruas reais, GPS ou corrida. Não use para dirigir."
            textSize=15f;setTextColor(android.graphics.Color.rgb(150,30,30))
        }
        val status=TextView(this).apply{text="Trecho 1 de 4 · posição fictícia";textSize=17f;setTextColor(android.graphics.Color.BLACK)}
        mapView=MapView(this)
        lifecycle.addObserver(mapView)
        val map=ArcGISMap(sr)
        mapView.map=map
        val overlay=GraphicsOverlay()
        val path=Graphic(geometry=Polyline(points,sr),symbol=SimpleLineSymbol(SimpleLineSymbolStyle.Solid,Color.fromRgba(26,98,210),8f))
        marker=Graphic(geometry=points.first(),symbol=SimpleMarkerSymbol(SimpleMarkerSymbolStyle.Circle,Color.fromRgba(229,27,35),19f))
        val end=Graphic(geometry=points.last(),symbol=SimpleMarkerSymbol(SimpleMarkerSymbolStyle.Diamond,Color.fromRgba(24,130,70),15f))
        overlay.graphics.addAll(listOf(path,end,marker));mapView.graphicsOverlays.add(overlay)
        mapView.setViewpoint(Viewpoint(points.first(),4500.0))
        val next=Button(this).apply{text="Avançar posição fictícia"}
        next.setOnClickListener {
            step=(step+1)%points.size
            marker.geometry=points[step]
            mapView.setViewpoint(Viewpoint(points[step],4500.0))
            status.text="Trecho "+(step+1)+" de "+points.size+" · posição fictícia"
        }
        val close=Button(this).apply{text="Voltar ao APOIS Motorista";setOnClickListener{finish()}}
        root.addView(title);root.addView(notice);root.addView(status)
        root.addView(mapView,LinearLayout.LayoutParams(-1,0,1f))
        root.addView(next);root.addView(close)
        setContentView(root)
    }
}
