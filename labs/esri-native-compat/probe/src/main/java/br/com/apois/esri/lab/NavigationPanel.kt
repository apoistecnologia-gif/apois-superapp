package br.com.apois.esri.lab

import android.content.Context
import android.os.Looper
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.arcgismaps.mapping.ArcGISMap
import com.arcgismaps.mapping.view.MapView
import kotlin.math.ceil

// Isolated native view, no Activity/manifest registration, no default online map,
// no credentials, no network requests, no GPS start and no ride mutation.
// The host is responsible for lifecycle registration of mapView, authentication,
// approved map/route provenance and providing the existing operation callbacks.
internal class NavigationPanel(
    context: Context,
    private val policy: GuidancePolicy,
    private val lease: Lease,
    private val gate: OperationGate,
    private val openExisting: (Operation,RideEvidence)->Unit,
    private val requestExternal: ()->Unit,
) : LinearLayout(context) {
    val mapView = MapView(context)
    private val overlay = RouteOverlay(mapView,policy,lease)
    private val title = TextView(context)
    private val instruction = TextView(context)
    private val progress = TextView(context)
    private val action = Button(context)
    private val external = Button(context)
    private var closed = false
    init {
        orientation = VERTICAL
        title.textSize = 18f
        title.text = if (lease.phase == Phase.TO_PICKUP) "A caminho do embarque" else "A caminho do destino"
        instruction.textSize = 22f
        instruction.text = "Aguardando orientação"
        progress.textSize = 16f
        progress.text = "GPS: aguardando"
        addView(title);addView(instruction);addView(progress)
        addView(mapView,LayoutParams(LayoutParams.MATCH_PARENT,0,1f))
        addView(action,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT))
        external.text = "Abrir navegador externo"
        addView(external,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT))
        action.setOnClickListener {
            if (!closed) {
                val op=gate.operation()
                if (op != null && allowed(op)) {
                    val evidence=gate.request(op)
                    if (evidence != null) { refreshOperation(); openExisting(op,evidence) }
                }
            }
        }
        external.setOnClickListener { if (!closed && policy.accepts(lease)) requestExternal() }
        refreshOperation()
    }
    fun setApprovedMap(map: ArcGISMap): Boolean {
        mainThread()
        if (closed || !policy.accepts(lease)) return false
        mapView.map=map
        return overlay.attach()
    }
    fun render(frame: GuidanceFrame): Boolean {
        mainThread()
        if (closed || frame.lease != lease || !policy.accepts(lease)) return false
        if (!overlay.render(frame)) return false
        instruction.text=frame.maneuver ?: "Aguardando orientação"
        val eta=frame.etaMinutes?.takeIf { it <= 1440 }?.let { "${ceil(it).toInt()} min" } ?: "Tempo indisponível"
        progress.text=if (frame.onRoute) eta else "Fora da rota · confira o trajeto"
        // Arrival only a visual hint; never changes the operation gate.
        if (frame.arrivedHint) progress.text="Próximo ao ponto · confirme na corrida"
        return true
    }
    // Existing authenticated host proof only; the native tracker cannot create it.
    fun applyEvidence(evidence:RideEvidence):Boolean {
        mainThread()
        if(closed||evidence.rideId!=lease.rideId||!gate.update(evidence))return false
        refreshOperation()
        return true
    }
    fun stage():RideStage=gate.stage()
    fun clearGuidance(message:String) {
        mainThread()
        overlay.clearProgress()
        instruction.text=message
        progress.text=""
        refreshOperation()
    }
    fun refreshOperation() {
        mainThread()
        val op=gate.operation()
        action.text=when(op) {
            Operation.OPEN_ORIGINAL_PIN -> "Abrir confirmação de embarque"
            Operation.OPEN_ORIGINAL_FINISH -> "Abrir finalização da corrida"
            Operation.OPEN_ORIGINAL_RATING -> "Abrir avaliação"
            null -> "Aguardando confirmação"
        }
        action.isEnabled=!closed && op != null && allowed(op)
        external.isEnabled=!closed && policy.accepts(lease)
    }
    fun closePanel() {
        mainThread();closed=true;overlay.close();gate.dismiss()
        action.isEnabled=false;external.isEnabled=false
        instruction.text="Navegação encerrada";progress.text=""
    }
    private fun allowed(op: Operation): Boolean = when(op) {
        Operation.OPEN_ORIGINAL_PIN -> policy.accepts(lease) && lease.phase == Phase.TO_PICKUP
        Operation.OPEN_ORIGINAL_FINISH -> policy.accepts(lease) && lease.phase == Phase.TO_DESTINATION
        Operation.OPEN_ORIGINAL_RATING -> gate.stage() == RideStage.TERMINAL
    }
    private fun mainThread() { check(Looper.myLooper()==Looper.getMainLooper()) }
}
