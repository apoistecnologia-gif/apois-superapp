import assert from 'node:assert/strict';
export function patchOnlineClockService(source){
 const start=source.indexOf('    private boolean syncPresence('),end=source.indexOf('    private boolean refreshSession(',start);
 assert.ok(start>=0&&end>start);
 let part=source.slice(start,end);
 function once(a,b){assert.equal(part.split(a).length,2,'clock service anchor '+a);part=part.replace(a,()=>b);}
 once('connection.setRequestProperty("Prefer", "return=minimal");','connection.setRequestProperty("Prefer", "return=representation");');
 once('            consumeResponse(connection, status);\n            if (status >= 200 && status < 300) {','            if (status >= 200 && status < 300) {\n                try {\n                    String presenceReply=readStream(connection.getInputStream());\n                    DriverOnlineClock.observe(this,new JSONObject(presenceReply),online);\n                } catch (Exception ignored) { /* No confirmation means no new clock evidence. */ }');
 // Preserve error-body consumption and the previous bounded token refresh path.
 once('            if ((status == 401 || status == 403) && allowRefresh','            consumeResponse(connection,status);\n            if ((status == 401 || status == 403) && allowRefresh');
 let next=source.slice(0,start)+part+source.slice(end);
 const stop='    private void stopFromDriverAction() {';
 assert.equal(next.split(stop).length,2);
 return next.replace(stop,stop+'\n        DriverOnlineClock.clear(this);');
}
export function patchOnlineClockPlugin(source){
 const stop='    @PluginMethod\n    public void stop(PluginCall call) {';
 assert.equal(source.split(stop).length,2);
 return source.replace(stop,`    @PluginMethod
    public void onlineClock(PluginCall call) {
        Long elapsed=DriverOnlineClock.elapsed(getContext(),call.getString("userId",""));
        JSObject result=new JSObject();
        result.put("elapsedMs",elapsed==null?org.json.JSONObject.NULL:elapsed);
        call.resolve(result);
    }

`+stop+'\n        DriverOnlineClock.clear(getContext());');
}
