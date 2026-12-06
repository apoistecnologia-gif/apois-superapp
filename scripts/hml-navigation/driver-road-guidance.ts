// Read-only visual guidance from real, validated Valhalla geometry. No ride authority.
type Point={lat:number;lng:number};
type Step=Point&{instruction:string};
export type DriverGuidance={instruction:string;distanceMeters:number;stepKey:string};
export type GuidanceRoute={points:readonly Point[];progress:readonly number[];steps:readonly {along:number;instruction:string;stepKey:string}[]};
const rad=Math.PI/180, earth=6371000;
const valid=(p:Point)=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
function delta(a:Point,b:Point){return {x:(b.lng-a.lng)*rad*earth*Math.cos((a.lat+b.lat)*rad/2),y:(b.lat-a.lat)*rad*earth};}
function distance(a:Point,b:Point){const {x,y}=delta(a,b);return Math.hypot(x,y);}
export function buildGuidanceRoute(points:readonly Point[],steps:readonly Step[]):GuidanceRoute|null{
 if(points.length<2||points.length>20000||!points.every(valid)||steps.length<1||steps.length>10000)return null;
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
 let best=Infinity,along=0;
 const hits:{offset:number;along:number}[]=[];
 for(let i=1;i<route.points.length;i++){
  const a=delta(p,route.points[i-1]!),b=delta(p,route.points[i]!);
  const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
  if(den<.01)continue;
  const t=Math.max(0,Math.min(1,-(a.x*dx+a.y*dy)/den));
  const offset=Math.hypot(a.x+t*dx,a.y+t*dy);
  const progress=route.progress[i-1]!+t*(route.progress[i]!-route.progress[i-1]!);
  if(offset<=45)hits.push({offset,along:progress});
  if(offset<best){best=offset;along=progress;}
 }
 if(best>Math.min(45,Math.max(18,accuracy+10)))return null;
 // Parallel roads, crossings, or loopbacks can be ambiguous without map matching.
 // Withhold instructions rather than choosing an unrelated maneuver.
 if(hits.some(h=>h.offset<=best+Math.max(6,accuracy*.5)&&Math.abs(h.along-along)>60))return null;
 const next=route.steps.find(s=>s.along>=along-7);
 return next?{instruction:next.instruction,distanceMeters:Math.max(0,next.along-along),stepKey:next.stepKey}:null;
}

// Spoken prompts use the real current maneuver only, never a fabricated distance.
// Dedup by provider maneuver/location, not by render or route refresh.
export function guidanceVoiceCue(guidance:DriverGuidance|null,ridePhase:string|null,visible:boolean):{text:string;key:string}|null{
 if(!visible||!ridePhase||!guidance||!Number.isFinite(guidance.distanceMeters)||guidance.distanceMeters<0||guidance.distanceMeters>180)return null;
 const now=guidance.distanceMeters<=30;
 const meters=Math.floor(guidance.distanceMeters/25)*25;
 return {text:now?guidance.instruction:"Em aproximadamente "+meters+" metros. "+guidance.instruction,key:JSON.stringify([ridePhase,guidance.stepKey,now?"now":"approach"])};
}
