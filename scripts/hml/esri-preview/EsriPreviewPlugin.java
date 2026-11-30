package br.com.apois.parceiro;
import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="EsriPreview")
public class EsriPreviewPlugin extends Plugin {
    @PluginMethod public void open(PluginCall call) {
        if (!getActivity().getApplicationInfo().packageName.equals("br.com.apois.parceiro")) {call.reject("QA only");return;}
        getActivity().runOnUiThread(() -> {
            try {
                Intent i=new Intent(getActivity(),br.com.apois.esri.preview.EsriPreviewActivity.class);
                getActivity().startActivity(i);
                call.resolve();
            } catch (RuntimeException e) {call.reject("Esri preview unavailable");}
        });
    }
}
