package br.com.apois.navigation.lab

import android.location.Location
import android.os.Looper
import java.util.function.Supplier

/**
 * Passive driver-only integration candidate. No new location provider, session
 * storage, network request, permissions or operational action.
 * Source lifetime follows the existing service; credential refresh is read
 * from that service and never persisted by this adapter.
 */
object OfficialDriverGpsBinding {
    private const val BACKEND = "https://tbbzkrfupmqdywnzgnms.supabase.co"
    private var owner: Any? = null
    private var source = 0L
    private fun main() = check(Looper.myLooper() == Looper.getMainLooper())

    @JvmStatic fun start(service: Any, base: String?, key: String?, access: Supplier<String?>) {
        main()
        // Always invalidate the previous source on a new START, even for
        // the same Java service instance; queued fixes cannot reopen a leg.
        owner?.let { stop(it) }
        if (base != BACKEND || key.isNullOrBlank() || access.get().isNullOrBlank()) return
        val id = DriverGpsFeed.beginSource()
        try {
            if (!NativeDriverReadSource.bind(id, base, key, Supplier { access.get().orEmpty() })) {
                DriverGpsFeed.endSource(id)
                return
            }
            owner = service
            source = id
        } catch (_: Exception) {
            NativeDriverReadSource.unbind(id)
            DriverGpsFeed.endSource(id)
        }
    }

    @JvmStatic fun publish(service: Any, fix: Location?) {
        main()
        if (owner !== service || source == 0L || fix == null) return
        val id = source
        val consumer = DriverGpsFeed.consumerTicket(id)
        if (consumer != 0L) DriverGpsFeed.publish(id, consumer, fix)
    }

    @JvmStatic fun stop(service: Any) {
        main()
        if (owner !== service) return
        val id = source
        owner = null
        source = 0L
        NativeDriverReadSource.unbind(id)
        DriverGpsFeed.endSource(id)
        ConfirmedLiveNavigationBridge.revoke()
    }
}
