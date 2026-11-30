package br.com.apois.esri.lab

import okhttp3.OkHttpClient
import okhttp3.FormBody
import okhttp3.RequestBody
import okhttp3.Authenticator
import okhttp3.CookieJar
import okio.BufferedSink
import java.io.IOException
import java.net.Proxy
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.io.ByteArrayOutputStream

// Independently testable HTTP engine. Only ControlledRouteTransport calls
// this from production-shaped code, after fixed HTTPS endpoint validation.
internal class RouteHttpClient {
    private class Exchange {val sent=AtomicBoolean(false)}
    private class OnceBody(private val form:FormBody):RequestBody(){
        override fun contentType()=form.contentType()
        override fun contentLength()=form.contentLength()
        override fun isOneShot()=true
        override fun writeTo(sink:BufferedSink)=form.writeTo(sink)
    }
    private val client=OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
        .proxy(Proxy.NO_PROXY).cookieJar(CookieJar.NO_COOKIES)
        .authenticator(Authenticator.NONE).proxyAuthenticator(Authenticator.NONE)
        .cache(null).connectTimeout(3,TimeUnit.SECONDS).readTimeout(8,TimeUnit.SECONDS)
        .writeTimeout(3,TimeUnit.SECONDS).callTimeout(9,TimeUnit.SECONDS)
        .addNetworkInterceptor{chain->
            val request=chain.request()
            val exchange=request.tag(Exchange::class.java)?:throw IOException("route exchange missing")
            if(!exchange.sent.compareAndSet(false,true))throw IOException("route replay denied")
            chain.proceed(request)
        }.build()
    fun post(url:String,form:FormBody,grant:String):ByteArray{
        if(form.contentLength() !in 1L..65536L||!grant.matches(Regex("[A-Za-z0-9_-]{43}")))
            throw IOException("route body denied")
        val outgoing=okhttp3.Request.Builder().url(url).post(OnceBody(form))
            .tag(Exchange::class.java,Exchange())
            .header("X-APOIS-Route-Grant",grant)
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
            return bytes
        }
    }
}
