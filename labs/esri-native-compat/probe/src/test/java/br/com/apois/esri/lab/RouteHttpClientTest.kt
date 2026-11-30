package br.com.apois.esri.lab
import okhttp3.FormBody
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.MockResponse
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException

class RouteHttpClientTest {
    private val grant="a".repeat(43)
    private val form=FormBody.Builder().add("f","json").build()
    @Test fun rejectsRedirectBeforeSecondNetworkExchange(){
        MockWebServer().use{server->
            server.enqueue(MockResponse().setResponseCode(302).setHeader("Location","/sink"))
            server.enqueue(MockResponse().setBody("{}").setHeader("Content-Type","application/json"))
            assertThrows(IOException::class.java){RouteHttpClient().post(server.url("/route").toString(),form,grant)}
            assertEquals(1,server.requestCount)
            val request=server.takeRequest()
            assertEquals("/route",request.path)
            assertEquals(grant,request.getHeader("X-APOIS-Route-Grant"))
        }
    }
    @Test fun retryAfterZeroCannotReplay(){
        MockWebServer().use{server->
            server.enqueue(MockResponse().setResponseCode(503).setHeader("Retry-After","0"))
            server.enqueue(MockResponse().setBody("{}").setHeader("Content-Type","application/json"))
            assertThrows(IOException::class.java){RouteHttpClient().post(server.url("/route").toString(),form,grant)}
            assertEquals(1,server.requestCount)
        }
    }
    @Test fun acceptsBoundedJsonAndDoesNotSendAmbientCredentials(){
        MockWebServer().use{server->
            server.enqueue(MockResponse().setBody("{\"ok\":true}").setHeader("Content-Type","application/json"))
            assertEquals("{\"ok\":true}",RouteHttpClient().post(server.url("/route").toString(),form,grant).toString(Charsets.UTF_8))
            val request=server.takeRequest()
            assertEquals("POST",request.method)
            assertEquals("f=json",request.body.readUtf8())
            assertNull(request.getHeader("Authorization"))
            assertNull(request.getHeader("Cookie"))
        }
    }
}
