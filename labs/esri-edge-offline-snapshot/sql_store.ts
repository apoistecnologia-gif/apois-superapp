// Narrow SQL interface; caller must provide a single acknowledged SQL
// transaction with a dedicated login. Every argument is parameterized.
import type {Transaction,DurableStore} from "./authority.ts";
import type {Proof,RouteRequest,TargetRequest} from "./core.ts";
import type {ProofReader} from "./identity.ts";
import type {MapGate} from "./map_session.ts";
type Row=Record<string,unknown>;
export interface SqlTx {query(sql:string,args:readonly (string|number|boolean)[]):Promise<Row[]>}
export interface SqlConnection {transaction<T>(fn:(sql:SqlTx)=>Promise<T>):Promise<T>}
const one=(rows:Row[])=>rows.length===1?rows[0]:null;
const yes=(rows:Row[])=>one(rows)?.ok===true;
async function readProof(tx:SqlTx,actor:string,session:string,q:RouteRequest):Promise<Proof|null>{
 const row=one(await tx.query("SELECT * FROM apois_esri_private.pilot_proof($1::uuid,$2::uuid,$3::uuid,$4::text,$5::numeric,$6::numeric)",[actor,session,q.ride,q.phase,q.destination[0],q.destination[1]]));
 if(!row||row.actor!==actor||row.session_id!==session||row.ride!==q.ride||row.phase!==q.phase||typeof row.driver!=="string"||typeof row.evidence!=="string"||
 !["USER_PIN_APPROVED","ESRI_STORED_AUTHORIZED"].includes(String(row.source)))return null;
 const verifiedMs=Number(row.verified_ms),version=Number(row.version);
 if(!Number.isSafeInteger(verifiedMs)||!Number.isSafeInteger(version)||version<=0)return null;
 return {actor,session,ride:q.ride,phase:q.phase,driver:row.driver,evidence:row.evidence,source:row.source as Proof["source"],version,verifiedMs,target:q.destination};
}
function same(a:Proof|null,b:Proof){return !!a&&a.actor===b.actor&&a.session===b.session&&a.driver===b.driver&&a.ride===b.ride&&a.phase===b.phase&&a.evidence===b.evidence&&a.version===b.version&&a.source===b.source&&a.target.every((x,i)=>x===b.target[i])}
export class PrivateSqlStore implements DurableStore,ProofReader,MapGate{
 constructor(private db:SqlConnection){}
 async read(actor:string,session:string,q:RouteRequest){return this.db.transaction(tx=>readProof(tx,actor,session,q))}
 async target(actor:string,session:string,q:TargetRequest):Promise<Proof|null>{
  return this.db.transaction(async tx=>{
   const row=one(await tx.query("SELECT * FROM apois_esri_private.pilot_target($1::uuid,$2::uuid,$3::uuid,$4::text)",[actor,session,q.ride,q.phase]));
   if(!row||row.actor!==actor||row.session_id!==session||row.ride!==q.ride||row.phase!==q.phase||typeof row.driver!=="string"||typeof row.evidence!=="string"||
     !["USER_PIN_APPROVED","ESRI_STORED_AUTHORIZED"].includes(String(row.source)))return null;
   const version=Number(row.version),verifiedMs=Number(row.verified_ms),lng=Number(row.lng),lat=Number(row.lat);
   if(row.lng===null||row.lat===null||!Number.isFinite(lng)||!Number.isFinite(lat)||!Number.isSafeInteger(version)||version<=0||!Number.isSafeInteger(verifiedMs))return null;
   return {actor,session,ride:q.ride,phase:q.phase,driver:row.driver,evidence:row.evidence,source:row.source as Proof["source"],version,verifiedMs,target:[lng,lat]};
  });
 }
 // Same transaction binds the debit to the current original proof.
 async reserve(q:RouteRequest,p:Proof,actorHash:string,instanceHash:string){
  return this.db.transaction(async tx=>same(await readProof(tx,p.actor,p.session,q),p)&&yes(await tx.query("SELECT apois_esri_private.reserve_map($1::text,$2::text,$3::bigint) AS ok",[actorHash,instanceHash,p.verifiedMs])));
 }
 async current(q:RouteRequest,p:Proof,actorHash:string,instanceHash:string){return this.db.transaction(async tx=>same(await readProof(tx,p.actor,p.session,q),p)&&yes(await tx.query("SELECT apois_esri_private.map_scope_current($1::text,$2::text) AS ok",[actorHash,instanceHash])))}
 async transaction<T>(work:(t:Transaction)=>Promise<T>):Promise<T>{
  return this.db.transaction(tx=>work({
   verifyLive:async(q,p)=>same(await readProof(tx,p.actor,p.session,q),p),
   put:async(hash,scope,sealed,expires)=>yes(await tx.query("SELECT apois_esri_private.grant_put($1::text,$2::text,$3::text,$4::bigint) AS ok",[hash,scope,sealed,expires])),
   peek:async(hash)=>{const r=one(await tx.query("SELECT * FROM apois_esri_private.grant_peek($1::text)",[hash]));if(!r||typeof r.sealed!=="string"||!Number.isSafeInteger(Number(r.expires_ms)))return null;return {sealed:r.sealed,expiresMs:Number(r.expires_ms)}},
   take:async(hash,sealed,solve)=>yes(await tx.query("SELECT apois_esri_private.grant_take($1::text,$2::text,$3::boolean) AS ok",[hash,sealed,solve])),
   reserve:async(a,b,phase,kind,verifiedMs)=>yes(await tx.query("SELECT apois_esri_private.reserve_route($1::text,$2::text,$3::text,$4::text,$5::bigint) AS ok",[a,b,phase,kind,verifiedMs]))
  }))
 }
}
