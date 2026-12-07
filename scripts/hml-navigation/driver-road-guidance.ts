// Read-only visual guidance from real, validated Valhalla geometry. No ride authority.
type Point={lat:number;lng:number};
type Step=Point&{instruction:string};
export type DriverGuidance={instruction:string;distanceMeters:number;stepKey:string;nextInstruction?:string;projectedPosition?:Point;remainingFraction?:number};
export type GuidanceRoute={points:readonly Point[];progress:readonly number[];steps:readonly {along:number;instruction:string;stepKey:string}[]};
const rad=Math.PI/180, earth=6371000;
const valid=(p:Point)=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
function delta(a:Point,b:Point){return {x:(b.lng-a.lng)*rad*earth*Math.cos((a.lat+b.lat)*rad/2),y:(b.lat-a.lat)*rad*earth};}
function distance(a:Point,b:Point){const {x,y}=delta(a,b);return Math.hypot(x,y);}
export function buildGuidanceRoute(points:readonly Point[],steps:readonly Step[]):GuidanceRoute|null{
 if(points.length<2||points.length>100000||!points.every(valid)||steps.length<1||steps.length>10000)return null;
 const progress=[0];
 for(let i=1;i<points.length;i++)progress.push(progress[i-1]!+distance(points[i-1]!,points[i]!));
 if(progress.at(-1)!<1)return null;
 let cursor=0;const result:{along:number;instruction:string;stepKey:string}[]=[];
 for(const step of steps){
  if(!valid(step)||typeof step.instruction!=="string"||!step.instruction.trim()||step.instruction.length>1000)return null;
  // Valhalla gives maneuver begin_shape_index coordinates; the web polyline is
  // rounded to precision 5. Match actual vertices in provider order, never invent a turn.
  while(cursor<points.length&&distance(points[cursor]!,step)>3)cursor++;
  if(cursor>=points.length)return null;
  const along=progress[cursor]!;
  if(result.length&&along<=result.at(-1)!.along&&step.instruction!==result.at(-1)!.instruction)return null;
  if(!result.length||along>result.at(-1)!.along)result.push({along,instruction:step.instruction.trim(),stepKey:JSON.stringify([step.lat.toFixed(4),step.lng.toFixed(4),step.instruction.trim()])});
 }
 return {points,progress,steps:result};
}
export function guidanceAtPosition(route:GuidanceRoute|null,p:Point|null,accuracy:number):DriverGuidance|null{
 if(!route||!p||!valid(p)||!Number.isFinite(accuracy)||accuracy<0||accuracy>35)return null;
 let best=Infinity,along=0,projectedPosition:Point|null=null;
 const hits:{offset:number;along:number}[]=[];
 for(let i=1;i<route.points.length;i++){
  const a=delta(p,route.points[i-1]!),b=delta(p,route.points[i]!);
  const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
  if(den<.01)continue;
  const t=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/den));
  const offset=Math.hypot(a.x+t*dx,a.y+t*dy);
  const progress=route.progress[i-1]!+t*(route.progress[i]!-route.progress[i-1]!);
  if(offset<=45)hits.push({offset,along:progress});
  if(offset<best){best=offset;along=progress;const start=route.points[i-1]!,end=route.points[i]!;projectedPosition={lat:start.lat+t*(end.lat-start.lat),lng:start.lng+t*(end.lng-start.lng)};}
 }
 if(best>Math.min(45,Math.max(18,accuracy+10)))return null;
 // Parallel roads, crossings, or loopbacks can be ambiguous without map matching.
 // Withhold instructions rather than choosing an unrelated maneuver.
 if(hits.some(h=>h.offset<=best+Math.max(6,accuracy*.5)&&Math.abs(h.along-along)>60))return null;
 const index=route.steps.findIndex(s=>s.along>=along-7),next=route.steps[index];
 return next?{instruction:next.instruction,distanceMeters:Math.max(0,next.along-along),stepKey:next.stepKey,remainingFraction:Math.max(0,Math.min(1,1-along/route.progress.at(-1)!)),...(route.steps[index+1]?{nextInstruction:route.steps[index+1]!.instruction}:{}),...(projectedPosition?{projectedPosition}:{})}:null;
}

// Spoken prompts use the real current maneuver only, never a fabricated distance.
// Dedup by provider maneuver/location, not by render or route refresh.
export function guidanceVoiceCue(guidance:DriverGuidance|null,ridePhase:string|null,visible:boolean):{text:string;key:string}|null{
 if(!visible||!ridePhase||!guidance||!Number.isFinite(guidance.distanceMeters)||guidance.distanceMeters<0||guidance.distanceMeters>180)return null;
 const now=guidance.distanceMeters<=30;
 const meters=Math.floor(guidance.distanceMeters/25)*25;
 return {text:now?guidance.instruction:"Em aproximadamente "+meters+" metros. "+guidance.instruction,key:JSON.stringify([ridePhase,guidance.stepKey,now?"now":"approach"])};
}


// Only an unambiguous provider instruction earns a directional glyph.
export function instructionGlyph(instruction:string):string{
 const s=instruction.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 if(/\b(retorno|retorne|inverta|u-turn)\b/.test(s))return "↶";
 if(/\b(rotatoria|roundabout)\b/.test(s))return "⟳";
 if(/\b(destino|chegou|arrival|arrive)\b/.test(s)&&!/\b(direita|esquerda|left|right)\b/.test(s))return "●";
 const left=/\b(esquerda|left)\b/.test(s),right=/\b(direita|right)\b/.test(s);
 if(left&&!right)return "↰";
 if(right&&!left)return "↱";
 if(!left&&!right&&/\b(siga|continue|straight|head)\b/.test(s))return "↑";
 return "•";
}
// The normal finish radius is a conservative UI policy, not measured trip length.
export function finishProximity(p:Point|null,fix:{lat:number;lng:number;at:number;accuracy:number}|null,target:Point,now:number):"near"|"far"|"unverified"{
 if(!p||!fix||!valid(p)||!valid(target)||p.lat!==fix.lat||p.lng!==fix.lng||
 !Number.isFinite(now)||!Number.isFinite(fix.at)||now<fix.at||now-fix.at>=15000||
 !Number.isFinite(fix.accuracy)||fix.accuracy<0||fix.accuracy>35)return "unverified";
 return distance(p,target)+fix.accuracy<=100?"near":"far";
}

/** Estimate remaining road metrics only from a current, unambiguous route match.
 * Time is a proportional estimate between actual provider refreshes, not live traffic.
 * The contracted fare, route distance and raw GPS are never modified. */
export function remainingRoadMetrics(g:DriverGuidance|null,km:number|null,seconds:number|null):{km:number|null;seconds:number|null}{
 const fraction=g?.remainingFraction;
 if(typeof fraction!=="number"||!Number.isFinite(fraction)||fraction<0||fraction>1)return {km:null,seconds:null};
 return {km:typeof km==="number"&&Number.isFinite(km)&&km>0?km*fraction:null,
 seconds:typeof seconds==="number"&&Number.isFinite(seconds)&&seconds>0?seconds*fraction:null};
}

export function orderedDriverStops(raw:unknown):Point[]|null{
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>3)return null;
 const points:Point[]=[];
 for(const p of raw){
  if(!p||typeof p!=="object"||!valid(p)||p.lat< -34||p.lat>6||p.lng< -74||p.lng> -32)return null;
  points.push({lat:p.lat,lng:p.lng});
 }
 return points;
}
export function parseDriverStopProgress(raw:unknown,rideId:string,expected:Point[]):number|null{
 if(!raw||typeof raw!=="object")return null;
 const v=raw as Record<string,unknown>,n=v.completed_count;
 if(v.ride_id!==rideId||v.total_stops!==expected.length||typeof n!=="number"||!Number.isInteger(n)||n<0||n>expected.length||!Array.isArray(v.remaining_stops))return null;
 const remaining=orderedDriverStops(v.remaining_stops);
 if(!remaining||remaining.length!==expected.length-n||!remaining.every((p,i)=>p.lat===expected[n+i]!.lat&&p.lng===expected[n+i]!.lng))return null;
 return n;
}
export function nextDriverStopTarget(stops:Point[]|null,completed:number|null,destination:Point):Point|null{
 if(!stops||!valid(destination))return null;
 if(!stops.length)return destination;
 if(completed===null||!Number.isInteger(completed)||completed<0||completed>stops.length)return null;
 return completed===stops.length?destination:stops[completed]!;
}

/** A provider's arrival instruction at an intermediate leg is not the trip end. */
export function stopGuidance(g:DriverGuidance|null,index:number|null):DriverGuidance|null{
 if(!g||index===null)return g;
 const replace=(s:string)=>s.replace(/\bao destino(?: final)?\b/gi,"à parada "+(index+1)).replace(/\bseu destino(?: final)?\b/gi,"sua parada "+(index+1)).replace(/\bdestino(?: final)?\b/gi,"parada "+(index+1));
 return {...g,instruction:replace(g.instruction),...(g.nextInstruction?{nextInstruction:replace(g.nextInstruction)}:{})};
}
export function normalFinishStopsComplete(stops:Point[]|null,completed:number|null):boolean{
 return stops!==null&&(stops.length===0||completed===stops.length);
}
