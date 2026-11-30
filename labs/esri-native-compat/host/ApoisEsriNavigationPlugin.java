package br.com.apois.parceiro;

import br.com.apois.esri.lab.EsriOriginalHost;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;

// Same contract as the original controller, mutually exclusive registration.
// No synthetic methods or caller-provided coordinates, identity or credentials.
@CapacitorPlugin(name="ApoisConfirmedNavigation")
public class ApoisEsriNavigationPlugin extends Plugin {
    private EsriOriginalHost host;
    private EsriOriginalHost host() {
        if(host==null)host=new EsriOriginalHost(getActivity(),getBridge().getWebView());
        return host;
    }
    private ConfirmedNavigationRequest request(PluginCall call) {
        JSObject d=call.getData();
        if(d==null||d.length()!=3||!d.has("rideId")||!d.has("phase")||!d.has("revision"))
            throw new IllegalArgumentException("Invalid request");
        return ConfirmedNavigationRequest.validate(d.opt("rideId"),d.opt("phase"),d.opt("revision"));
    }
    @PluginMethod public void confirmedAvailability(PluginCall call) {
        getActivity().runOnUiThread(()->{
            if(call.getData()==null||call.getData().length()!=0){call.reject("Invalid capability request");return;}
            call.resolve(new JSObject().put("configured",host().available()));
        });
    }
    @PluginMethod public void openConfirmed(PluginCall call) {
        getActivity().runOnUiThread(()->{
            try{
                ConfirmedNavigationRequest req=request(call);
                if(!hasListeners("confirmedRideIntent")){call.resolve(new JSObject().put("state","unavailable"));return;}
                host().open(req.rideId,req.phase,req.revision,()->hasListeners("confirmedRideIntent"),
                    event->{try{notifyListeners("confirmedRideIntent",JSObject.fromJSONObject(event),false);}catch(Exception ignored){}},
                    id->{JSObject result=new JSObject().put("state",id==null?"unavailable":"opened");if(id!=null)result.put("sessionId",id);call.resolve(result);},
                    ()->call.reject("Confirmed navigation opening not acknowledged"));
            }catch(Exception e){call.reject("Confirmed navigation opening not acknowledged");}
        });
    }
    @PluginMethod public void cancelConfirmedPreparation(PluginCall call) {
        getActivity().runOnUiThread(()->{
            try{ConfirmedNavigationRequest req=request(call);host().cancelPending(req.rideId,req.phase,req.revision,
                cancelled->call.resolve(new JSObject().put("cancelled",cancelled)));}
            catch(Exception e){call.reject("Invalid preparation cancellation");}
        });
    }
    @PluginMethod public void closeConfirmed(PluginCall call) {
        getActivity().runOnUiThread(()->{
            try{
                JSObject d=call.getData();if(d==null||d.length()!=1||!d.has("sessionId"))throw new IllegalArgumentException();
                String id=ConfirmedNavigationRequest.sessionId(d.opt("sessionId"));
                host().closeAcknowledged(id,closed->call.resolve(new JSObject().put("closed",closed)));
            }catch(Exception e){call.reject("Invalid confirmed session");}
        });
    }
    @Override protected void handleOnDestroy(){
        getActivity().runOnUiThread(()->{if(host!=null){host.destroy();host=null;}});
    }
}
