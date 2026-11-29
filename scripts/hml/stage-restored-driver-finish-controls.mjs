// Disposable HML copy only. Native UI emits an intent; only original web
// handler may finalize, and only the authenticated backend confirms success.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/superapp/partner-shell/android/navigation-probe'));
const base=join(root,'src/main/java/br/com/apois/navigation/lab');
const testBase=join(root,'src/test/java/br/com/apois/navigation/lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'native finish controls anchor: '+a);return s.replace(a,()=>b)};
const read=p=>readFileSync(join(base,p),'utf8'),write=(p,s)=>writeFileSync(join(base,p),s);
write('ConfirmedFinishIntentGate.kt',`package br.com.apois.navigation.lab

// Main-thread one-shot emitter. A renewal can update the visible revision;
// the transport still binds the original opening reference. Not a mutation.
internal data class ConfirmedFinishEvent(val sessionId:String,val rideId:String,val revision:Long)
internal class ConfirmedFinishIntentGate {
    private var emitted=false
    fun consume(sessionId:String,openingRevision:Long,ride:RideSnapshot,intent:RideIntent,
                current:Boolean,listenerAvailable:Boolean):ConfirmedFinishEvent? {
        if(emitted||!current||!listenerAvailable||sessionId.isBlank()||
            openingRevision<0||openingRevision>ride.revision||
            intent.action!=RideAction.FINISH||intent!=ride.intent(RideAction.FINISH))return null
        emitted=true
        return ConfirmedFinishEvent(sessionId,ride.rideId,openingRevision)
    }
}
`);
writeFileSync(join(testBase,'ConfirmedFinishIntentGateTest.kt'),`package br.com.apois.navigation.lab
import org.junit.Assert.*
import org.junit.Test
class ConfirmedFinishIntentGateTest {
    private val ride=RideSnapshot("ride",RidePhase.TRIP,3,"Destino",null,null)
    private val intent=RideIntent("ride",3,RideAction.FINISH)
    @Test fun exactCurrentTripEmitsOnceUsingOpeningRevision(){
        val gate=ConfirmedFinishIntentGate()
        assertEquals(ConfirmedFinishEvent("native", "ride", 0),gate.consume("native",0,ride,intent,true,true))
        assertNull(gate.consume("native",0,ride.copy(revision=4),intent.copy(revision=4),true,true))
    }
    @Test fun staleWrongRideOrWrongPhaseCannotEmit(){
        val gate=ConfirmedFinishIntentGate()
        assertNull(gate.consume("native",0,ride,intent,false,true))
        assertNull(gate.consume("native",0,ride,intent.copy(rideId="other"),true,true))
        assertNull(gate.consume("native",0,ride,intent.copy(revision=2),true,true))
        assertNull(gate.consume("native",0,ride.copy(phase=RidePhase.PICKUP),intent,true,true))
        assertNull(gate.consume("native",0,ride.copy(busy=true),intent,true,true))
        assertNull(gate.consume("native",0,ride,intent.copy(rating=5),true,true))
        assertNull(gate.consume("native",0,ride,intent.copy(action=RideAction.OPEN_PIN),true,true))
        assertNull(gate.consume("native",4,ride,intent,true,true))
        assertNotNull(gate.consume("native",0,ride,intent,true,true))
    }
    @Test fun missingListenerDoesNotConsumeAndNewOwnerHasSeparateGate(){
        val gate=ConfirmedFinishIntentGate()
        assertNull(gate.consume("native",0,ride,intent,true,false))
        assertNotNull(gate.consume("native",0,ride,intent,true,true))
        assertNotNull(ConfirmedFinishIntentGate().consume("other",0,ride,intent,true,true))
    }
}
`,{flag:'wx'});
let bridge=read('ConfirmedLiveNavigationBridge.kt');
bridge=once(bridge,'        val voice=ConfirmedSessionVoice()','        val voice=ConfirmedSessionVoice()\\n        val finishIntent=ConfirmedFinishIntentGate()'.replace('\\n','\n'));
bridge=once(bridge,'        // Operational intents remain blocked until original UI integration.',`        // The HML host receives only an exact FINISH event. It must freshly
        // verify Auth, assignment and phase, then reuse the existing handler.
        // Never close or mark complete because the gesture was accepted.
        val notify=callback?:return
        val event=s.owner.finishIntent.consume(id,s.openingRevision,s.ride,intent,
            accepts(id,s.token),true)?:return
        runCatching{notify.accept(JSONObject().put("sessionId",event.sessionId)
            .put("rideId",event.rideId).put("revision",event.revision).put("action","FINISH"))}
        // PIN and rating remain original host operations.`);
write('ConfirmedLiveNavigationBridge.kt',bridge);
let activity=read('ConfirmedLiveNavigationActivity.kt');
activity=once(activity,'onIntent={ConfirmedLiveNavigationBridge.submit(id,it)},','onIntent={if(it.action!=RideAction.FINISH||foreground)ConfirmedLiveNavigationBridge.submit(id,it)},');
write('ConfirmedLiveNavigationActivity.kt',activity);
let ui=read('ApoisNavigationScreen.kt');
ui=once(ui,'    val dispatch: (RideAction,Int?) -> Unit = { action,rating ->\n        if(!sent) ride.intent(action,rating)?.let { sent=true; onIntent(it) }\n    }',`    // Keep one finish attempt for this visible ride even across revisions.
    // Return/Back stays available when the server acknowledgement is unclear.
    var finishRequested by remember(ride.rideId,ride.phase) { mutableStateOf(false) }
    val dispatch: (RideAction,Int?) -> Unit = { action,rating ->
        if(hostOperationsOnly&&action==RideAction.FINISH){
            if(!sent&&!finishRequested)ride.intent(action,rating)?.let{finishRequested=true;onIntent(it)}
        }else if(!sent) ride.intent(action,rating)?.let { sent=true; onIntent(it) }
    }`);
ui=once(ui,'RidePanel(ride,ui,disabled,dispatch,Modifier.fillMaxWidth(),gpsQuality,routeNotice,true)','RidePanel(ride,ui,disabled,dispatch,Modifier.fillMaxWidth(),gpsQuality,routeNotice,true,finishRequested)');
ui=once(ui,'routeNotice: String?=null, hostOperationsOnly:Boolean=false) {','routeNotice: String?=null, hostOperationsOnly:Boolean=false, finishRequested:Boolean=false) {');
ui=once(ui,`                Text("PIN, finalização e demais ações permanecem na tela original do APOIS.",fontSize=12.sp,color=Muted)
                if(ride.phase==RidePhase.TRIP){
                    Button(onClick={dispatch(RideAction.RETURN,null)},enabled=!disabled,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){Text("Finalizar no APOIS")}
                }`,`                Text("PIN e avaliação permanecem na tela original do APOIS.",fontSize=12.sp,color=Muted)
                if(ride.phase==RidePhase.TRIP){
                    var slide by remember(ride.rideId,ride.revision,disabled,finishRequested){mutableFloatStateOf(0f)}
                    var confirm by remember(ride.rideId,ride.revision,disabled,finishRequested){mutableStateOf(false)}
                    if(finishRequested){
                        Text("Finalização solicitada. Confira a confirmação no APOIS.",fontSize=13.sp,color=Muted)
                    }else{
                        Text("Deslize para finalizar corrida",fontWeight=FontWeight.SemiBold)
                        Slider(value=slide,onValueChange={slide=it},enabled=!disabled,
                            onValueChangeFinished={val reached=slide>=0.97f;slide=0f;if(reached&&!disabled)confirm=true})
                        // Slider accessibility/tap can also reach the endpoint:
                        // always require an explicit second confirmation.
                        if(confirm&&!disabled) AlertDialog(
                            onDismissRequest={confirm=false},title={Text("Finalizar corrida?")},
                            text={Text("Confirme o encerramento desta corrida. A finalização depende do sistema.")},
                            confirmButton={TextButton(onClick={confirm=false;dispatch(RideAction.FINISH,null)}){Text("Confirmar")}},
                            dismissButton={TextButton(onClick={confirm=false}){Text("Voltar")}})
                    }
                }`);
write('ApoisNavigationScreen.kt',ui);
console.log('HML_NATIVE_FINISH_CONTROL_STAGED_ONE_SHOT_NO_BACKEND_MUTATION');
