package br.com.apois.esri.lab

import com.arcgismaps.httpcore.Request
import com.arcgismaps.httpcore.Response
import okhttp3.FormBody
import java.io.IOException
import java.net.URI
import java.io.ByteArrayInputStream

// Only the fixed HTTPS gateway is accessible through this SDK adapter.
internal class ControlledRouteTransport {
    private val client=RouteHttpClient()
    fun execute(request:Request,credential:ProxyGrantSlot.Credential):Response{
        val u=URI(request.url)
        if(u.scheme!="https"||u.host!="tbbzkrfupmqdywnzgnms.supabase.co"||u.port!=-1&&u.port!=443||
            u.rawUserInfo!=null||u.rawQuery!=null||u.rawFragment!=null||
            u.rawPath !in setOf(ProxyGrantSlot.ROOT,ProxyGrantSlot.ROOT+"/retrieveTravelModes",ProxyGrantSlot.ROOT+"/solve"))
            throw IOException("route endpoint denied")
        if(!request.method.toString().equals("POST",true))throw IOException("route method denied")
        val form=FormBody.Builder().apply{request.parameters.forEach{add(it.name,it.value)}}.build()
        val bytes=client.post(request.url,form,credential.grant)
        return sdkRouteResponse(request,bytes)
    }
}
// Exact public builder signature verified with javap against 200.8.3.
// The SDK owns the resulting in-memory stream; never pass the network body.
internal fun sdkRouteResponse(request:Request,bytes:ByteArray):Response {
    require(bytes.isNotEmpty()&&bytes.size<=8_000_000)
    return Response.builder().request(request).code(200)
        .addHeader("Content-Type","application/json")
        .addHeader("Cache-Control","no-store")
        .body(Response.Body.builder().contentType("application/json")
            .data(ByteArrayInputStream(bytes),bytes.size.toLong()).build())
        .build()
}
