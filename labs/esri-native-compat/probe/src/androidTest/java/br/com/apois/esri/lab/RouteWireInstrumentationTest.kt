package br.com.apois.esri.lab

import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.arcgismaps.ArcGISEnvironment
import com.arcgismaps.geometry.Point
import com.arcgismaps.geometry.SpatialReference
import com.arcgismaps.navigation.RouteTracker
import com.arcgismaps.tasks.networkanalysis.RouteTask
import com.arcgismaps.tasks.networkanalysis.Stop
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URI
import java.net.URLDecoder
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread

// Runs in a disposable instrumentation process, never in the original host.
// The interceptor denies EVERY non-loopback request. No real credentials,
// commercial routes, device GPS, map tiles or remote services.
@RunWith(AndroidJUnit4::class)
class RouteWireInstrumentationTest {
    private companion object {
        const val TAG="APOIS_ESRI_WIRE"
        const val ROOT="/apois/esri/v1/Route/NAServer/Route_World"
        const val MODE="""{"name":"Driving Time","id":"fixture_mode","itemId":"fixture_mode","type":"AUTOMOBILE","description":"Synthetic","timeAttributeName":"TravelTime","distanceAttributeName":"Kilometers","impedanceAttributeName":"TravelTime","restrictionAttributeNames":[],"attributeParameterValues":[],"useHierarchy":false,"uturnAtJunctions":"esriNFSBAllowBacktrack","simplificationTolerance":0,"simplificationToleranceUnits":"esriMeters"}"""
        val MODES="""{"currentVersion":11.1,"defaultTravelMode":"fixture_mode","supportedTravelModes":[$MODE]}"""
        // Synthetic schema assembled from the documented route layer fields.
        // No real service metadata or provider calls.
        val META=JSONObject("""{"currentVersion":11.1,"cimVersion":"3.1.0","layerName":"Route_World","layerType":"esriNAServerRouteLayer","impedance":"TravelTime","restrictions":[],"snapTolerance":0,"maxSnapTolerance":1000,"snapToleranceUnits":"esriMeters","ignoreInvalidLocations":false,"restrictUTurns":"esriNFSBAllowBacktrack","accumulateAttributeNames":["Kilometers"],"attributeParameterValues":[],"outputSpatialReference":{"wkid":4326},"useHierarchy":false,"hierarchyAttributeName":"","hierarchyLevelCount":0,"hierarchyMaxValues":[],"hierarchyNumTransitions":[],"networkDataset":{"name":"Synthetic","buildTime":0,"state":"esriNDSBuilt","networkAttributes":[{"name":"TravelTime","dataType":"esriNADTDouble","units":"esriNAUMinutes","usageType":"esriNAUTCost","parameterNames":[],"restrictionUsageParameterName":null,"trafficSupport":"esriNTSNone"},{"name":"Kilometers","dataType":"esriNADTDouble","units":"esriNAUKilometers","usageType":"esriNAUTCost","parameterNames":[],"restrictionUsageParameterName":null,"trafficSupport":"esriNTSNone"}],"networkSources":[{"name":"FixtureStreet","elementType":"esriNETEdge","sourceType":"esriNSTEdgeFeature","id":1}]},"hasM":false,"hasZ":false,"defaultTravelMode":"fixture_mode","supportedTravelModes":[$MODE],"trafficSupport":"esriNTSNone","outputGeometryPrecision":0,"outputGeometryPrecisionUnits":"esriMeters","supportsPreservingObjectID":false,"preserveObjectID":false,"findBestSequence":false,"useStartTime":false,"startTime":null,"startTimeIsUTC":false,"timeWindowsAreUTC":false,"useTimeWindows":false,"preserveFirstStop":true,"preserveLastStop":true,"outputLineType":"esriNAOutputLineTrueShape","directionsLanguage":"pt-BR","directionsSupportedLanguages":["pt-BR"],"directionsStyleNames":["NA Desktop","NA Navigation"],"directionsLengthUnits":"esriNAUKilometers","directionsTimeAttribute":"TravelTime","supportsDirections":true,"returnDirections":true,"serviceLimits":{"AllowSaveLayerOnServer":"false","LicensedForAutomaticRerouting":"false"}}""").apply {
            val classes=org.json.JSONArray()
            for(name in listOf("Stops","Barriers","PolylineBarriers","PolygonBarriers")){
                val fields=org.json.JSONArray()
                for((field,default) in listOf("Shape" to JSONObject.NULL,"Name" to JSONObject.NULL,"RouteName" to JSONObject.NULL,"Sequence" to 1,"Status" to 0,"SourceID" to -1,"SourceOID" to -1,"PosAlong" to 0,"SideOfEdge" to 2,"CurbApproach" to 0,"LocationType" to 0,"Attr_TravelTime" to 0,"Attr_Kilometers" to 0)){
                    fields.put(JSONObject().put("fieldName",field).put("defaultValue",default).put("candidateFields",JSONObject.NULL))
                }
                classes.put(JSONObject().put("className",name).put("fields",fields))
            }
            put("networkClasses",classes)
        }.toString()
        // Both documented legacy directions and modern feature sets; synthetic geometry only.
        val RESULT="""{"routes":{"geometryType":"esriGeometryPolyline","spatialReference":{"wkid":4326},"features":[{"attributes":{"ObjectID":1,"Name":"Fixture","StopCount":2,"Total_TravelTime":1,"Total_Kilometers":0.11,"Total_Minutes":1},"geometry":{"paths":[[[-40.5,-9.4,0],[-40.499,-9.4,0.11]]]}}],"hasM":true,"hasZ":false},"stops":{"geometryType":"esriGeometryPoint","spatialReference":{"wkid":4326},"features":[{"attributes":{"ObjectID":1,"Name":"A","RouteName":"Fixture","Sequence":1,"Status":0,"SourceID":1,"SourceOID":1,"PosAlong":0,"SideOfEdge":1,"CurbApproach":0,"LocationType":0,"SnapX":-40.5,"SnapY":-9.4,"SnapZ":0,"DistanceToNetworkInMeters":0,"Attr_TravelTime":0,"Attr_Kilometers":0,"Cumul_TravelTime":0,"Cumul_Kilometers":0},"geometry":{"x":-40.5,"y":-9.4}},{"attributes":{"ObjectID":2,"Name":"B","RouteName":"Fixture","Sequence":2,"Status":0,"SourceID":1,"SourceOID":1,"PosAlong":1,"SideOfEdge":1,"CurbApproach":0,"LocationType":0,"SnapX":-40.499,"SnapY":-9.4,"SnapZ":0,"DistanceToNetworkInMeters":0,"Attr_TravelTime":0,"Attr_Kilometers":0,"Cumul_TravelTime":1,"Cumul_Kilometers":0.11},"geometry":{"x":-40.499,"y":-9.4}}],"hasM":false,"hasZ":false},"directions":[{"routeId":1,"routeName":"Fixture","summary":{"totalLength":0.11,"totalTime":1,"totalDriveTime":1,"envelope":{"xmin":-40.5,"ymin":-9.4,"xmax":-40.499,"ymax":-9.4,"spatialReference":{"wkid":4326}}},"hasZ":false,"hasM":false,"features":[{"attributes":{"length":0,"time":0,"text":"Saia do ponto de teste","maneuverType":"esriDMTDepart","ETA":1796000000000,"arriveTimeUTC":1796000000000},"compressedGeometry":"+ugi0-16jup0-8urm0+0+0","geometry":{"paths":[[[-40.5,-9.4],[-40.5,-9.4]]],"spatialReference":{"wkid":4326,"latestWkid":4326}},"strings":[]},{"attributes":{"length":0.11,"time":1,"text":"Siga em frente","maneuverType":"esriDMTStraight","ETA":1796000000000,"arriveTimeUTC":1796000000000},"compressedGeometry":"+ugi0-16jup0-8urm0+v8+0","geometry":{"paths":[[[-40.5,-9.4],[-40.499,-9.4]]],"spatialReference":{"wkid":4326,"latestWkid":4326}},"strings":[]},{"attributes":{"length":0,"time":0,"text":"Chegou ao destino","maneuverType":"esriDMTStop","ETA":1796000000000,"arriveTimeUTC":1796000000000},"compressedGeometry":"+ugi0-16jtpo-8urm0+0+0","geometry":{"paths":[[[-40.499,-9.4],[-40.499,-9.4]]],"spatialReference":{"wkid":4326,"latestWkid":4326}},"strings":[]}],"spatialReference":{"wkid":4326,"latestWkid":4326}}],"messages":[],"directionPoints":{"geometryType":"esriGeometryPoint","spatialReference":{"wkid":4326,"latestWkid":4326},"hasM":false,"hasZ":false,"features":[{"attributes":{"ObjectID":1,"RouteID":1,"Sequence":1,"DirectionPointType":51,"StopID":1,"DisplayText":"Saia do ponto de teste","Name":"Via ficticia","ArrivalTime":1796000000000,"ArrivalUTCOffset":0,"ShortVoiceInstruction":"Saia do ponto de teste","VoiceInstruction":"Saia do ponto de teste"},"geometry":{"x":-40.5,"y":-9.4,"spatialReference":{"wkid":4326,"latestWkid":4326}}},{"attributes":{"ObjectID":2,"RouteID":1,"Sequence":2,"DirectionPointType":52,"StopID":null,"DisplayText":"Siga em frente","Name":"Via ficticia","ArrivalTime":1796000060000,"ArrivalUTCOffset":0,"ShortVoiceInstruction":"Siga em frente","VoiceInstruction":"Siga em frente"},"geometry":{"x":-40.5,"y":-9.4,"spatialReference":{"wkid":4326,"latestWkid":4326}}},{"attributes":{"ObjectID":3,"RouteID":1,"Sequence":3,"DirectionPointType":50,"StopID":2,"DisplayText":"Chegou ao destino","Name":"Via ficticia","ArrivalTime":1796000000000,"ArrivalUTCOffset":0,"ShortVoiceInstruction":"Chegou ao destino","VoiceInstruction":"Chegou ao destino"},"geometry":{"x":-40.499,"y":-9.4,"spatialReference":{"wkid":4326,"latestWkid":4326}}}],"fieldAliases":{"ObjectID":"ObjectID","RouteID":"RouteID","Sequence":"Sequence","DirectionPointType":"DirectionPointType","StopID":"StopID","DisplayText":"DisplayText","Name":"Name","ArrivalTime":"ArrivalTime","ArrivalUTCOffset":"ArrivalUTCOffset","ShortVoiceInstruction":"ShortVoiceInstruction","VoiceInstruction":"VoiceInstruction"},"fields":[{"name":"ObjectID","alias":"ObjectID","type":"esriFieldTypeOID"},{"name":"RouteID","alias":"RouteID","type":"esriFieldTypeDouble"},{"name":"Sequence","alias":"Sequence","type":"esriFieldTypeDouble"},{"name":"DirectionPointType","alias":"DirectionPointType","type":"esriFieldTypeDouble"},{"name":"StopID","alias":"StopID","type":"esriFieldTypeDouble"},{"name":"DisplayText","alias":"DisplayText","type":"esriFieldTypeString"},{"name":"Name","alias":"Name","type":"esriFieldTypeString"},{"name":"ArrivalTime","alias":"ArrivalTime","type":"esriFieldTypeDouble"},{"name":"ArrivalUTCOffset","alias":"ArrivalUTCOffset","type":"esriFieldTypeDouble"},{"name":"ShortVoiceInstruction","alias":"ShortVoiceInstruction","type":"esriFieldTypeString"},{"name":"VoiceInstruction","alias":"VoiceInstruction","type":"esriFieldTypeString"}]},"directionLines":{"geometryType":"esriGeometryPolyline","spatialReference":{"wkid":4326,"latestWkid":4326},"hasM":true,"hasZ":false,"features":[{"attributes":{"ObjectID":1,"DirectionPointID":2,"RouteID":1,"DirectionLineType":1,"Meters":110,"Minutes":1,"FromLevel":0,"ToLevel":0},"geometry":{"hasM":true,"paths":[[[-40.5,-9.4,0],[-40.499,-9.4,0.11]]],"spatialReference":{"wkid":4326,"latestWkid":4326}}}],"fieldAliases":{"ObjectID":"ObjectID","DirectionPointID":"DirectionPointID","RouteID":"RouteID","DirectionLineType":"DirectionLineType","Meters":"Meters","Minutes":"Minutes","FromLevel":"FromLevel","ToLevel":"ToLevel"},"fields":[{"name":"ObjectID","alias":"ObjectID","type":"esriFieldTypeOID"},{"name":"DirectionPointID","alias":"DirectionPointID","type":"esriFieldTypeDouble"},{"name":"RouteID","alias":"RouteID","type":"esriFieldTypeDouble"},{"name":"DirectionLineType","alias":"DirectionLineType","type":"esriFieldTypeDouble"},{"name":"Meters","alias":"Meters","type":"esriFieldTypeDouble"},{"name":"Minutes","alias":"Minutes","type":"esriFieldTypeDouble"},{"name":"FromLevel","alias":"FromLevel","type":"esriFieldTypeDouble"},{"name":"ToLevel","alias":"ToLevel","type":"esriFieldTypeDouble"}]}}"""
    }

    private class Local(private val redirect:Boolean=false): AutoCloseable {
        private val server=ServerSocket(0,8,InetAddress.getByName("127.0.0.1"))
        val base="http://127.0.0.1:"+server.localPort
        val received=CopyOnWriteArrayList<String>()
        val failures=CopyOnWriteArrayList<String>()
        val redirectSource=java.util.concurrent.atomic.AtomicInteger()
        val redirectSink=java.util.concurrent.atomic.AtomicInteger()
        val sinkGrant=java.util.concurrent.atomic.AtomicInteger()
        private fun line(input:BufferedInputStream):String {
            val b=java.io.ByteArrayOutputStream()
            while(b.size()<16384){
                val c=input.read()
                if(c<0)throw IOException("unexpected EOF")
                if(c==10)return b.toString("US-ASCII").trimEnd('\r')
                b.write(c)
            }
            throw IOException("line limit")
        }
        private val worker=thread(isDaemon=true,name="fixture-loopback"){
            while(!server.isClosed){
                try{
                    server.accept().use { socket ->
                        socket.soTimeout=4000
                        val input=BufferedInputStream(socket.getInputStream())
                        val first=line(input).split(" ")
                        require(first.size==3)
                        val headers=mutableMapOf<String,String>()
                        repeat(100){
                            if(headers.containsKey("__done"))return@repeat
                            val h=line(input)
                            if(h.isEmpty()){headers["__done"]="";return@repeat}
                            val parts=h.split(":",limit=2)
                            require(parts.size==2)
                            val k=parts[0].lowercase()
                            require(headers.put(k,parts[1].trim())==null)
                        }
                        require(headers.containsKey("__done"))
                        // The sink is counted before any credential assertion.
                        // Redirect following must never be hidden as a fixture parse error.
                        if(redirect&&URI(first[1]).path=="/redirect-sink"){
                            redirectSink.incrementAndGet()
                            if(headers.containsKey("x-apois-route-grant"))sinkGrant.incrementAndGet()
                            socket.getOutputStream().apply{
                                write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII));flush()
                            }
                            return@use
                        }
                        require(!headers.containsKey("authorization")&&!headers.containsKey("x-esri-authorization")&&!headers.containsKey("cookie")&&!headers.containsKey("proxy-authorization"))
                        require(headers["x-apois-route-grant"]=="a".repeat(43))
                        require(!headers.containsKey("transfer-encoding"))
                        val n=headers["content-length"]?.toInt()?:0
                        require(n in 0..65536)
                        val bytes=ByteArray(n);java.io.DataInputStream(input).readFully(bytes)
                        val uri=URI(first[1])
                        val path=uri.path
                        val encoded=uri.rawQuery?:String(bytes,Charsets.UTF_8)
                        val pairs=encoded.split("&").filter{it.isNotBlank()}.map{
                            val p=it.split("=",limit=2)
                            URLDecoder.decode(p[0],"UTF-8") to URLDecoder.decode(p.getOrElse(1){""},"UTF-8")
                        }
                        require(pairs.none{it.first.lowercase() in setOf("token","access_token","apikey","api_key")})
                        val shape=first[0]+" "+path+" "+pairs.map{it.first}.sorted().joinToString(",")
                        received.add(shape);Log.i(TAG,"HTTP_SHAPE "+shape)
                        if(redirect&&path==ROOT){
                            redirectSource.incrementAndGet()
                            socket.getOutputStream().apply{
                                write("HTTP/1.1 302 Found\r\nLocation: /redirect-sink\r\nContent-Length: 0\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII));flush()
                            }
                            return@use
                        }
                        if(path.endsWith("/solve")){
                            val params=pairs.toMap()
                            // Synthetic-only parameters; no real account, coordinates or token.
                            Log.i(TAG,"SOLVE_FLAGS "+listOf("f","directionsLanguage","returnDirections","returnRoutes","returnStops","outSR","outputLines","directionsLengthUnits").joinToString(","){k->k+"="+(params[k]?:"ABSENT")})
                            for ((name,value) in pairs.sortedBy{it.first}) Log.i(TAG,"FIXTURE_PARAM "+name+"="+value.take(1500))
                        }
                        val body=when(path){
                            ROOT->META
                            ROOT+"/retrieveTravelModes"->MODES
                            ROOT+"/solve"->{
                                // Mirror the immutable Edge gateway routeShape allowlist.
                                // Do not silently rely on legacy directions/messages removed
                                // by the actual gateway response. Synthetic data only.
                                val original=JSONObject(RESULT)
                                val sanitized=JSONObject()
                                for(key in listOf("routes","stops","directionPoints","directionLines")){
                                    sanitized.put(key,original.get(key))
                                }
                                check(!sanitized.has("directions")&&!sanitized.has("messages"))
                                Log.i(TAG,"GATEWAY_SANITIZED_FIXTURE_SENT")
                                sanitized.toString()
                            }
                            else->"""{"error":{"code":404,"message":"Fixture path denied","details":[]}}"""
                        }.toByteArray(Charsets.UTF_8)
                        val status=if(path in listOf(ROOT,ROOT+"/retrieveTravelModes",ROOT+"/solve"))"200 OK" else "404 Not Found"
                        socket.getOutputStream().apply{
                            write(("HTTP/1.1 "+status+"\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: "+body.size+"\r\n\r\n").toByteArray(Charsets.US_ASCII))
                            write(body);flush()
                        }
                    }
                }catch(e:Exception){if(!server.isClosed){failures.add(e.javaClass.simpleName);Log.e(TAG,"FIXTURE_FAILURE "+e.javaClass.simpleName)}}
            }
        }
        override fun close(){server.close();worker.join(2000)}
    }

    @Test fun actualRouteTaskToLoopbackAndTracker():Unit=runBlocking {
        ArcGISEnvironment.applicationContext=InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        Local().use { local ->
            val blocked=CopyOnWriteArrayList<String>()
            val client=RouteHttpClient()
            // Actual candidate admission; only synthetic traffic reaches loopback.
            val slot=ProxyGrantSlot("apois-route.invalid")
            val now=android.os.SystemClock.elapsedRealtime()
            val grant=ProxyGrantSlot.Credential("a".repeat(43),now+10000L)
            assertTrue(slot.install(grant,now))
            val admitted=CopyOnWriteArrayList<ProxyGrantSlot.Match>()
            val proxy=ProxyRouteInterceptor(slot){r,credential ->
                assertSame(grant,credential)
                val match=slot.classify(r.url)
                val suffix=when(match){
                    ProxyGrantSlot.Match.ROOT->""
                    ProxyGrantSlot.Match.MODES->"/retrieveTravelModes"
                    ProxyGrantSlot.Match.SOLVE->"/solve"
                    else->throw IOException("fixture path denied")
                }
                check(r.method.toString().equals("POST",true))
                val form=okhttp3.FormBody.Builder().apply{r.parameters.forEach{add(it.name,it.value)}}.build()
                admitted.add(match)
                sdkRouteResponse(r,client.post(local.base+ROOT+suffix,form,credential.grant))
            }
            ArcGISEnvironment.configureArcGISHttpClient {
                interceptor { chain ->
                    val r=chain.request()
                    val match=slot.classify(r.url)
                    if(match !in setOf(ProxyGrantSlot.Match.ROOT,ProxyGrantSlot.Match.MODES,ProxyGrantSlot.Match.SOLVE)){
                        blocked.add("denied");throw IOException("non-fixture network denied")
                    }
                    Log.i(TAG,"SDK_SHAPE "+URI(r.url).rawPath+" "+r.parameters.map{it.name}.sorted().joinToString(","))
                    Log.i(TAG,"SDK_METHOD "+r.method.javaClass.simpleName+" "+r.method.toString())
                    proxy.intercept(chain)
                }
            }
            val task=RouteTask(slot.url)
            try {
                withTimeout(25000){
                    val loaded=task.load()
                    if(loaded.isFailure){val e=loaded.exceptionOrNull();Log.e(TAG,"METADATA_LOAD_FAILURE "+e?.javaClass?.simpleName+" "+e?.message?.take(240));loaded.getOrThrow()}
                    val params=task.createDefaultParameters().getOrThrow()
                    Log.i(TAG,"METADATA_PARSED")
                    params.travelMode=task.getRouteTaskInfo().travelModes.single{it.name=="Driving Time"}
                    params.returnDirections=true;params.returnRoutes=true;params.returnStops=true
                    params.directionsLanguage="pt-BR";params.outputSpatialReference=SpatialReference.wgs84()
                    params.findBestSequence=false;params.preserveFirstStop=true;params.preserveLastStop=true
                    params.setStops(listOf(Stop(Point(-40.5,-9.4,SpatialReference.wgs84())),Stop(Point(-40.499,-9.4,SpatialReference.wgs84()))))
                    val result=task.solveRoute(params).getOrThrow()
                    Log.i(TAG,"ROUTE_RESULT_PARSED")
                    val route=result.routes.single()
                    assertEquals(2,route.stops.size)
                    assertNotNull(route.routeGeometry)
                    assertTrue(route.directionManeuvers.isNotEmpty())
                    assertTrue(result.directionsLanguage.equals("pt-BR",true))
                    Log.i(TAG,"MANEUVER_GEOMETRY_COUNT="+route.directionManeuvers.count{it.geometry!=null}+" OF "+route.directionManeuvers.size)
                    val tracker=RouteTracker(routeResult=result,routeIndex=0,skipCoincidentStops=true)
                    assertNotNull(tracker)
                    Log.i(TAG,"TRACKER_CONSTRUCTED_FROM_GATEWAY_SANITIZED_FIXTURE")
                    assertEquals(listOf(ProxyGrantSlot.Match.ROOT,ProxyGrantSlot.Match.MODES,ProxyGrantSlot.Match.SOLVE),admitted.toList())
                    val after=android.os.SystemClock.elapsedRealtime()
                    assertSame(grant,slot.authorize(slot.url,after))
                    assertNull("second solve denied",slot.dispatch(slot.url+"/solve",after))
                    assertNull("metadata after solve denied",slot.dispatch(slot.url,after))
                    Log.i(TAG,"ACTUAL_INTERCEPTOR_SINGLE_SOLVE_OK")
                }
            }finally{
                task.cancelLoad()
                slot.clear(grant)
                Log.i(TAG,"CAPTURE_TOTAL="+local.received.size+" BLOCKED="+blocked.size+" ERRORS="+local.failures.size)
            }
            assertTrue(local.received.any{it.contains(ROOT+" ")})
            assertTrue(local.received.any{it.contains(ROOT+"/solve ")})
            assertTrue(local.failures.isEmpty())
            assertTrue(blocked.isEmpty())
            Log.i(TAG,"WIRE_TRACKER_OK")
            Unit
        }
    }
    // Regression for the observed SDK redirect leak (run 46498869762).
    // The replacement HTTP engine, not chain.proceed, must prevent the
    // second exchange. No credential other than a synthetic fixture grant.
    @Test fun actualSdkDoesNotFollowRouteRedirect():Unit=runBlocking {
        ArcGISEnvironment.applicationContext=InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        Local(redirect=true).use { local ->
            val client=RouteHttpClient()
            ArcGISEnvironment.configureArcGISHttpClient {
                interceptor { chain ->
                    val r=chain.request();val u=URI(r.url)
                    val permitted=u.scheme=="http"&&u.host=="127.0.0.1"&&u.port==URI(local.base).port&&
                        u.rawPath==ROOT&&u.rawUserInfo==null&&u.rawFragment==null
                    if(!permitted)throw IOException("redirect target denied by fixture")
                    check(r.method.toString().equals("POST",true))
                    val form=okhttp3.FormBody.Builder().apply{r.parameters.forEach{add(it.name,it.value)}}.build()
                    sdkRouteResponse(r,client.post(r.url,form,"a".repeat(43)))
                }
            }
            val task=RouteTask(local.base+ROOT)
            try {
                val result=withTimeout(20000){task.load()}
                assertTrue("redirect must never yield route metadata",result.isFailure)
            }finally{
                task.cancelLoad()
                Log.i(TAG,"SDK_REDIRECT_SOURCE="+local.redirectSource.get()+" SINK="+local.redirectSink.get()+" GRANT="+local.sinkGrant.get())
            }
            assertEquals("exactly one source exchange",1,local.redirectSource.get())
            assertEquals("SDK forwarded traffic below interceptor",0,local.redirectSink.get())
            assertEquals("synthetic grant reached redirect sink",0,local.sinkGrant.get())
            Log.i(TAG,"WIRE_REDIRECT_DENIED")
        }
        Unit
    }
}
