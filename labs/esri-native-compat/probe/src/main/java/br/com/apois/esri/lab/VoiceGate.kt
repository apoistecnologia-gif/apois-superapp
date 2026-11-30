package br.com.apois.esri.lab

// Independent speech gate; only permits an instruction to be offered to an existing
// host-owned engine. No second TTS instance. No queued old instruction across phases.
internal class VoiceGate(private val policy: GuidancePolicy, private val lease: Lease) {
    private var ready = false
    private var visible = false
    private var lastText: String? = null
    private var lastAt = -1L
    @Synchronized fun setEngineReady(value: Boolean) { ready = value }
    @Synchronized fun setVisible(value: Boolean) {
        visible = value
        if (!visible) { lastText = null; lastAt = -1 }
    }
    @Synchronized fun canOffer(): Boolean = visible && ready && policy.accepts(lease)
    @Synchronized fun offer(text: String, nowMs: Long): String? {
        if (!canOffer() || nowMs < 0 || (lastAt >= 0 && nowMs < lastAt)) return null
        val normalized = text.trim().replace(Regex("\\s+")," ")
        if (normalized.isBlank() || normalized.length > 500) return null
        if (normalized == lastText && nowMs - lastAt < 5000L) return null
        // The host must re-check canOffer on its serialized speech executor before speak.
        lastText = normalized
        lastAt = nowMs
        return normalized
    }
}
