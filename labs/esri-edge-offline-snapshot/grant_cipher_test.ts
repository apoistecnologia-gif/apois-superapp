import {grantCipher} from "./grant_cipher.ts";
import type {DurableGrant} from "./core.ts";
Deno.test("grant encryption bound to grant hash; tamper denied",async()=>{
 const c=await grantCipher("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
 const g:DurableGrant={q:{ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",origin:[-40.5,-9.4],destination:[-40.499,-9.4],phase:"PICKUP",kind:"INITIAL"},proof:{actor:"33333333-3333-3333-3333-333333333333",session:"44444444-4444-4444-4444-444444444444",driver:"55555555-5555-5555-5555-555555555555",ride:"11111111-1111-1111-1111-111111111111",phase:"PICKUP",evidence:"66666666-6666-6666-6666-666666666666",version:1,target:[-40.499,-9.4],source:"USER_PIN_APPROVED",verifiedMs:1000},expiresMs:11000};
 const hash="a".repeat(64),s=await c.seal(hash,g);
 if(s.includes(g.q.ride)||JSON.stringify(await c.open(hash,s))!==JSON.stringify(g)||await c.open("b".repeat(64),s)||await c.open(hash,s.slice(0,20)+(s[20]==="A"?"B":"A")+s.slice(21))||s===await c.seal(hash,g))throw Error("cipher");
});
