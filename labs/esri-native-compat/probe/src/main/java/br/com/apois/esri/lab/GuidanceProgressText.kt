package br.com.apois.esri.lab

import java.util.Locale
import kotlin.math.ceil

// Provider-tracked distance in meters and ETA in minutes. Never substitute
// zero for an unavailable value or show stale estimates off-route.
internal object GuidanceProgressText {
    private val locale=Locale.forLanguageTag("pt-BR")
    fun describe(meters:Double?,minutes:Double?):String {
        val distance=meters?.takeIf{it.isFinite()&&it>=0&&it<=1_000_000}?.let{
            if(it<1000) "${ceil(it).toInt()} m" else String.format(locale,"%.1f km",it/1000)
        } ?: "Distância indisponível"
        val eta=minutes?.takeIf{it.isFinite()&&it>=0&&it<=1440}?.let{"${ceil(it).toInt()} min"} ?: "Tempo indisponível"
        return "$distance · $eta"
    }
}
