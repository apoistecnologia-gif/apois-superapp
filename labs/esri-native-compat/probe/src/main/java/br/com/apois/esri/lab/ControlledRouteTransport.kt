package br.com.apois.esri.lab

import com.arcgismaps.httpcore.Request
import com.arcgismaps.httpcore.Response
import okhttp3.OkHttpClient
import okhttp3.FormBody
import okhttp3.Authenticator
import okhttp3.CookieJar
import java.io.IOException
import java.net.Proxy
import java.util.concurrent.TimeUnit
import java.io.ByteArrayOutputStream

// Fixed HTTPS gateway only. Independent network stack, default platform TLS,
// no SDK redirect/retry chain, proxy, cookies, authenticator or disk cache.
internal class ControlledRouteTransport {
    private val client=OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
        .proxy(Proxy.NO_PROXY).cookieJar(CookieJar.NO_COOKIES)
        .authenticator(Authenticator.NONE).proxyAuthenticator(Authenticator.NONE)
        .cache(null).connectTimeout(3,TimeUnit.SECONDS).readTimeout(8,TimeUnit.SECONDS)
        .writeTimeout(3,TimeUnit.SECONDS).callTimeout(9,TimeUnit.SECONDS).build()
    fun execute(request:Request,credential:ProxyGrantSlot.Credential):Response{
        val u=java.net.URI(request.url)
        if(u.scheme!="https"||u.host!="tbbzkrfupmqdywnzgnms.supabase.co"||u.port!=-1&&u.port!=443||
            u.rawUserInfo!=null||u.rawQuery!=null||u.rawFragment!=null||
            u.rawPath !in setOf(ProxyGrantSlot.ROOT,ProxyGrantSlot.ROOT+"/retrieveTravelModes",ProxyGrantSlot.ROOT+"/solve"))
            throw IOException("route endpoint denied")
        // Actual SDK capture for 200.8.3 showed POST for all three endpoints.
        if(!request.method.toString().equals("POST",true))throw IOException("route method denied")
        val form=FormBody.Builder().apply{request.parameters.forEach{add(it.name,it.value)}}.build()
        val bodyLength=form.contentLength()
        if(bodyLength !in 1L..65536L)throw IOException("route body denied")
        val outgoing=okhttp3.Request.Builder().url(request.url).post(form)
            .header("X-APOIS-Route-Grant",credential.grant)
            .header("Cache-Control","no-store").header("Accept","application/json")
            .header("Accept-Encoding","identity").build()
        client.newCall(outgoing).execute().use{reply->
            if(reply.code!=200||reply.header("Location")!=null||
                reply.header("Content-Encoding")?.let{!it.equals("identity",true)}==true)
                throw IOException("route gateway rejected")
            val type=reply.header("Content-Type")?.substringBefore(';')?.trim()
            if(!type.equals("application/json",true))throw IOException("route content denied")
            val body=reply.body?:throw IOException("empty route response")
            if(body.contentLength()>8_000_000L)throw IOException("route response too large")
            val bytes=body.byteStream().use{input->
                val output=ByteArrayOutputStream()
                val buffer=ByteArray(8192)
                while(true){val n=input.read(buffer);if(n<0)break
                    if(output.size()+n>8_000_000)throw IOException("route response too large")
                    output.write(buffer,0,n)
                }
                output.toByteArray()
            }
            if(bytes.isEmpty())throw IOException("empty route response")
            // Only validated response data goes back to the SDK; no request
            // credential, response cookies, Location or ambient headers.
            return Response.builder().request(request).code(200)
                .addHeader("Content-Type","application/json")
                .addHeader("Cache-Control","no-store")
                .body(Response.Body.builder().contentType("application/json").bytes(bytes).build())
                .build()
        }
    }
}
