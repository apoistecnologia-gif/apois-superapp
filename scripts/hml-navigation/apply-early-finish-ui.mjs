// Disposable pinned lab only, no operational registration.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]??'');
if(!root.endsWith('/pinned-navigation-lab/labs/apois-navigation/android'))throw Error('disposable lab required');
const p=resolve(root,'probe/src/main/java/br/com/apois/navigation/lab/ApoisNavigationScreen.kt');
let s=readFileSync(p,'utf8');
const once=(a,b)=>{if(s.split(a).length!==2)throw Error('anchor drift '+a);s=s.replace(a,()=>b)};
once('    val arrived=ui.tripState is TripState.Complete',[
'    val arrived=ui.tripState is TripState.Complete',
'    var confirmEarly by remember(ride.rideId,ride.revision,ride.phase,disabled) { mutableStateOf(false) }',
'    val action=finishAction(hostOperationsOnly)',
'    fun requestFinish(){',
'        when(finishPrompt(ride.phase,disabled,arrived)){',
'            FinishPrompt.BLOCKED -> Unit',
'            FinishPrompt.CONFIRM_EARLY -> confirmEarly=true',
'            FinishPrompt.READY -> dispatch(action,null)',
'        }',
'    }',
'    if(confirmEarly && finishPrompt(ride.phase,disabled,arrived)!=FinishPrompt.BLOCKED){',
'        AlertDialog(onDismissRequest={confirmEarly=false},',
'            title={Text("Desembarque antes do destino")},',
'            text={Text(if(hostOperationsOnly) "O passageiro solicitou desembarque neste local? Pare em um local seguro antes de confirmar. Continue para confirmar o encerramento na tela oficial do APOIS." else "O passageiro solicitou desembarque neste local? Pare em um local seguro antes de confirmar. A finalização depende do sistema.")},',
'            confirmButton={TextButton(onClick={confirmEarly=false; if(finishPrompt(ride.phase,disabled,arrived)!=FinishPrompt.BLOCKED)dispatch(action,null)}){Text(if(hostOperationsOnly)"Continuar no APOIS" else "Confirmar encerramento")}},',
'            dismissButton={TextButton(onClick={confirmEarly=false}){Text("Continuar viagem")}})',
'    }'].join('\n'));
once('Button(onClick={dispatch(RideAction.RETURN,null)},enabled=!disabled,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){Text("Finalizar no APOIS")}','Button(onClick={requestFinish()},enabled=!disabled,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)){Text(if(arrived)"Finalizar no APOIS" else "Encerrar antes do destino")}');
once('onValueChangeFinished={val confirm=slide>=0.97f;slide=0f;if(confirm)dispatch(RideAction.FINISH,null)})','onValueChangeFinished={val confirm=slide>=0.97f;slide=0f;if(confirm)requestFinish()})');
writeFileSync(p,s);
console.log('EARLY_FINISH_UI_DISPOSABLE_ONLY');
