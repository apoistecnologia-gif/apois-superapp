// Compile-only native entry for existing PIN screen. Do not start a ride.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/superapp/partner-shell/android/navigation-probe'));
const base=join(root,'src/main/java/br/com/apois/navigation/lab');
const tests=join(root,'src/test/java/br/com/apois/navigation/lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'PIN native anchor: '+a);return s.replace(a,()=>b)};
const read=p=>readFileSync(join(base,p),'utf8'),write=(p,s)=>writeFileSync(join(base,p),s);
writeFileSync(join(base,'ConfirmedPinHandoffGate.kt'),`package br.com.apois.navigation.lab
// This exception to the lab's OPEN_PIN phase is only a request to display
// the original PIN UI, which owns proximity and authenticated validation.
internal class ConfirmedPinHandoffGate{
    private var emitted=false
    fun consume(ride:RideSnapshot,intent:RideIntent,current:Boolean,listener:Boolean):Boolean{
        if(emitted||!current||!listener||ride.busy||ride.phase!=RidePhase.PICKUP||
            intent!=RideIntent(ride.rideId,ride.revision,RideAction.OPEN_PIN))return false
        emitted=true
        return true
    }
}
`,{flag:'wx'});
writeFileSync(join(tests,'ConfirmedPinHandoffGateTest.kt'),`package br.com.apois.navigation.lab
import org.junit.Assert.*
import org.junit.Test
class ConfirmedPinHandoffGateTest{
    @Test fun pickupUiRequestOnceAndNeverFromOtherRideOrPhase(){
        val ride=RideSnapshot("ride",RidePhase.PICKUP,2,"Embarque",null,null)
        val intent=RideIntent("ride",2,RideAction.OPEN_PIN)
        val g=ConfirmedPinHandoffGate()
        assertFalse(g.consume(ride,intent,false,true))
        assertFalse(g.consume(ride,intent,true,false))
        assertFalse(g.consume(ride,intent.copy(rideId="other"),true,true))
        assertFalse(g.consume(ride,intent.copy(revision=1),true,true))
        assertFalse(g.consume(ride,intent.copy(rating=5),true,true))
        assertFalse(g.consume(ride.copy(busy=true),intent,true,true))
        for(p in RidePhase.entries.filter{it!=RidePhase.PICKUP})assertFalse(g.consume(ride.copy(phase=p),intent,true,true))
        assertTrue(g.consume(ride,intent,true,true))
        assertFalse(g.consume(ride,intent,true,true))
    }
}
`,{flag:'wx'});
let b=read('ConfirmedLiveNavigationBridge.kt');
b=once(b,'        val finishIntent=ConfirmedFinishIntentGate()','        val finishIntent=ConfirmedFinishIntentGate()\n        val pinHandoff=ConfirmedPinHandoffGate()');
b=once(b,'        if(s.id!=id||!accepts(id,s.token)||intent!=s.ride.intent(intent.action,intent.rating))return',`        if(s.id!=id||!accepts(id,s.token))return
        if(intent.action==RideAction.OPEN_PIN){
            val notify=callback?:return
            if(!s.owner.pinHandoff.consume(s.ride,intent,accepts(id,s.token),true))return
            runCatching{notify.accept(JSONObject().put("sessionId",id).put("rideId",s.ride.rideId)
                .put("revision",s.openingRevision).put("action","OPEN_PIN"))}
            return
        }
        if(intent!=s.ride.intent(intent.action,intent.rating))return`);
write('ConfirmedLiveNavigationBridge.kt',b);
let a=read('ConfirmedLiveNavigationActivity.kt');
a=once(a,'if(it.action!=RideAction.FINISH||foreground)','if(it.action !in setOf(RideAction.FINISH,RideAction.OPEN_PIN)||foreground)');
write('ConfirmedLiveNavigationActivity.kt',a);
let u=read('ApoisNavigationScreen.kt');
u=once(u,'    val dispatch: (RideAction,Int?) -> Unit = { action,rating ->','    var pinRequested by remember(ride.rideId,ride.phase){mutableStateOf(false)}\n    val dispatch: (RideAction,Int?) -> Unit = { action,rating ->');
u=once(u,'        if(hostOperationsOnly&&action==RideAction.FINISH){',`        if(hostOperationsOnly&&action==RideAction.OPEN_PIN&&ride.phase==RidePhase.PICKUP){
            if(!sent&&!pinRequested&&!ride.busy){pinRequested=true;onIntent(RideIntent(ride.rideId,ride.revision,RideAction.OPEN_PIN))}
        }else if(hostOperationsOnly&&action==RideAction.FINISH){`);
u=once(u,'routeNotice,true,finishRequested)','routeNotice,true,finishRequested,pinRequested)');
u=once(u,'finishRequested:Boolean=false) {','finishRequested:Boolean=false,pinRequested:Boolean=false) {');
u=once(u,'                Text("PIN e avaliação permanecem na tela original do APOIS.",fontSize=12.sp,color=Muted)',`                if(ride.phase==RidePhase.PICKUP){
                    Button(onClick={dispatch(RideAction.OPEN_PIN,null)},enabled=!disabled&&!pinRequested,
                        modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){
                        Text(if(pinRequested)"Abrindo PIN no APOIS…" else "Digitar PIN e iniciar corrida")
                    }
                    Text("O código e a proximidade serão verificados pelo APOIS.",fontSize=12.sp,color=Muted)
                }
                Text("A avaliação permanece na tela original do APOIS.",fontSize=12.sp,color=Muted)`);
write('ApoisNavigationScreen.kt',u);
console.log('HML_PIN_NATIVE_HANDOFF_STAGED_NO_PIN_PAYLOAD_OR_MUTATION');
