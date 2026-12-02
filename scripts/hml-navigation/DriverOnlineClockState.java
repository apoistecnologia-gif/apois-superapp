package br.com.apois.parceiro;
final class DriverOnlineClockState {
    static final long MAX_GAP_MS=120_000L;
    static long nextStart(long start,long last,long now,boolean sameOwnerBoot) {
        if(now<0)return -1L;
        return sameOwnerBoot && start>=0 && last>=start && now>=last && now-last<=MAX_GAP_MS ? start : now;
    }
    static long elapsed(long start,long last,long now,boolean sameOwnerBoot) {
        return sameOwnerBoot && start>=0 && last>=start && now>=last && now-last<=MAX_GAP_MS ? now-start : -1L;
    }
}
