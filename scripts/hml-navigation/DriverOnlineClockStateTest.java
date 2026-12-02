package br.com.apois.parceiro;
public final class DriverOnlineClockStateTest {
    private static void check(long actual,long expected) {
        if(actual!=expected)throw new AssertionError("expected "+expected+" got "+actual);
    }
    public static void main(String[] args) {
        check(DriverOnlineClockState.nextStart(-1,-1,1000,false),1000);
        check(DriverOnlineClockState.nextStart(1000,16000,31000,true),1000);
        check(DriverOnlineClockState.elapsed(1000,31000,41000,true),40000);
        check(DriverOnlineClockState.elapsed(1000,31000,151001,true),-1);
        check(DriverOnlineClockState.nextStart(1000,31000,151001,true),151001);
        check(DriverOnlineClockState.nextStart(1000,31000,41000,false),41000);
        check(DriverOnlineClockState.elapsed(1000,31000,41000,false),-1);
        check(DriverOnlineClockState.elapsed(1000,31000,500,true),-1);
        System.out.println("DRIVER_ONLINE_CLOCK_STATE_8_ASSERTIONS_OK");
    }
}
