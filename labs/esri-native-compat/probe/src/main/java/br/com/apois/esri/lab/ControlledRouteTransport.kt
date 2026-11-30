package br.com.apois.esri.lab

import com.arcgismaps.httpcore.Request
import com.arcgismaps.httpcore.Response
import okhttp3.FormBody
import java.io.IOException
import java.net.URI
import java.io.ByteArrayInputStream
import java.util.concurrent.atomic.AtomicBoolean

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
        return Response.builder().request(request).code(200)
            .addHeader("Content-Type","application/json")
            .addHeader("Cache-Control","no-store")
            .body(BoundedSdkBody(bytes))
            .build()
    }
}
// Public SDK Body contract, rather than an undocumented builder setter.
// Content can be consumed once; peek does not grant another consumption.
internal class BoundedSdkBody(private val payload:ByteArray):Response.Body(){
    private val consumed=AtomicBoolean(false)
    private val closed=AtomicBoolean(false)
    private fun readable(){if(closed.get()||consumed.get())throw IOException("route body unavailable")}
    private fun take():ByteArray{
        if(closed.get()||!consumed.compareAndSet(false,true))throw IOException("route body unavailable")
        return payload
    }
    override fun contentLength():Long=payload.size.toLong()
    override fun contentType():String="application/json"
    override fun bytes():ByteArray=take().copyOf()
    override fun byteStream()=ByteArrayInputStream(take())
    override fun string():String=take().toString(Charsets.UTF_8)
    override fun peek():ByteArrayInputStream{readable();return ByteArrayInputStream(payload)}
    override fun close(){closed.set(true)}
}
