package br.com.apois.esri.lab
import br.com.apois.navigation.lab.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class EsriRideVerificationTest {
    private val user="10000000-0000-4000-8000-000000000001"
    private val driver="10000000-0000-4000-8000-000000000002"
    private val ride="10000000-0000-4000-8000-000000000003"
    private val other="10000000-0000-4000-8000-000000000004"
    private val identity=RoutingIdentity(user,user,driver)
    private fun row(status:String="motorista_a_caminho",owner:String?=driver,accepted:String?=driver,stops:Int?=0,category:String?="carros")=
        NativeRideRow(ride,status,owner,accepted,stops,category)
    private class Reads(val user:String,val profile:NativeDriverProfile,val row:NativeRideRow,val lastUser:String=user):NativeRideReads {
        var count=0
        override suspend fun userId():String { count++;return if(count==1)user else lastUser }
        override suspend fun profile()=profile
        override suspend fun ride(id:String)=row
    }
    private fun reads(row:NativeRideRow,lastUser:String=user)=Reads(user,NativeDriverProfile(driver,user),row,lastUser)
    @Test fun authenticatesOriginalStages()=runBlocking {
        for(status in listOf("motorista_a_caminho","motorista_chegou","em_viagem","finalizada","cancelada")){
            val proof=verifyEsriRideState(reads(row(status)),ride,identity,{true},{1000L})
            assertNotNull(proof);assertEquals(status,proof!!.status)
            assertTrue(proof.fresh(16000));assertFalse(proof.fresh(16001));assertFalse(proof.fresh(999))
        }
    }
    @Test fun wrongAssignmentCategoryAndMissingStopsRejected()=runBlocking {
        for(value in listOf(row(owner=other),row(accepted=other),row(owner=null,accepted=null),row(owner=null),row(accepted=null),row(stops=1),row(stops=null),row(category="motos"),row("pendente"))){
            assertNull(verifyEsriRideState(reads(value),ride,identity,{true},{1000L}))
        }
        assertNull(verifyEsriRideState(reads(row().copy(id=other)),ride,identity,{true},{1000L}))
        assertNull(verifyEsriRideState(reads(row()),ride,RoutingIdentity(other,other,driver),{true},{1000L}))
    }
    @Test fun changedAccountAndTimedOutReadsRejected()=runBlocking {
        assertNull(verifyEsriRideState(reads(row(),other),ride,identity,{true},{1000L}))
        var tick=0L
        assertNull(verifyEsriRideState(reads(row()),ride,identity,{true},{tick+=2000;tick}))
        var calls=0
        assertNull(verifyEsriRideState(reads(row()),ride,identity,{++calls<3},{1000L}))
    }
}
