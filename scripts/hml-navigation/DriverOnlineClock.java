package br.com.apois.parceiro;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.provider.Settings;
import org.json.JSONObject;
import java.util.UUID;

// Persist only confirmed driver availability, not credentials or location.
// A stale GPS/presence acknowledgement can never invent an online session.
final class DriverOnlineClock {
    private static final String PREFS="apois_driver_online_clock_hml_v1";
    private static final String PROCESS_BOOT="process:"+UUID.randomUUID();
    private static String boot(Context context) {
        try {
            int count=Settings.Global.getInt(context.getContentResolver(),"boot_count",-1);
            return count>=0?"boot:"+count:PROCESS_BOOT;
        } catch(RuntimeException ignored) { return PROCESS_BOOT; }
    }
    private static boolean running(Context context) {
        return context.getSharedPreferences("apois_partner_location_service_status",Context.MODE_PRIVATE).getBoolean("driver_running",false);
    }
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
    }
    private static boolean ownerValid(String owner) {
        return owner!=null && owner.matches("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$");
    }
    static synchronized void clear(Context context) { prefs(context).edit().clear().apply(); }
    static synchronized void observe(Context context,JSONObject row,boolean requestedOnline) {
        String owner=row.optString("user_id","");
        Object available=row.opt("is_online");
        if(!ownerValid(owner)||!(available instanceof Boolean))return;
        SharedPreferences p=prefs(context);
        if(!requestedOnline||!Boolean.TRUE.equals(available)){
            if(owner.equals(p.getString("owner","")))clear(context);
            return;
        }
        if(!running(context))return;
        String boot=boot(context);
        long now=SystemClock.elapsedRealtime();
        boolean same=owner.equals(p.getString("owner",""))&&boot.equals(p.getString("boot",""));
        long start=DriverOnlineClockState.nextStart(p.getLong("start",-1),p.getLong("last",-1),now,same);
        if(start>=0)p.edit().putString("owner",owner).putString("boot",boot).putLong("start",start).putLong("last",now).apply();
    }
    static synchronized Long elapsed(Context context,String owner) {
        if(!running(context)||!ownerValid(owner))return null;
        SharedPreferences p=prefs(context);
        boolean same=owner.equals(p.getString("owner",""))&&boot(context).equals(p.getString("boot",""));
        long value=DriverOnlineClockState.elapsed(p.getLong("start",-1),p.getLong("last",-1),SystemClock.elapsedRealtime(),same);
        return value>=0?value:null;
    }
}
