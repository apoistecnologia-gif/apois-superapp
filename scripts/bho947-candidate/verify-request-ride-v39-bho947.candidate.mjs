// BHO947: read-only verification of the request-ride v39 candidate prepared for
// the owner. Nothing is deployed by this script. It proves that the candidate is
// the official v36 source with exactly one behavioural change: the passenger
// cancel writes cancelled_by = "passenger", as the ride state machine requires.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const base=readFileSync(join(here,'request-ride-v36-bho946.ts'),'utf8');
assert.equal(createHash('sha256').update(base).digest('hex'),'ab9ccd8a32e8a7d34ddb4f83dfdb1916605528facf7a44f3a6cc8042e3c66553','BHO947_EDGE_BASE_SHA');
const importLine='import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";\n';
const header='\n// BHO947 candidate (NOT DEPLOYED): official v36 plus the passenger cancel fix.\n// The ride state machine requires cancelled_by = \'passenger\' on the transition to\n// cancelada_passageiro; v36/v38 wrote the user id and the update was rejected.\n';
assert.equal(base.split(importLine).length,2,'BHO947_EDGE_IMPORT_ANCHOR');
assert.equal(base.split('          cancelled_by: String(userRow.id),').length,2,'BHO947_EDGE_CANCEL_ANCHOR');
const expected=base
 .replace(importLine,importLine+header)
 .replace('          cancelled_by: String(userRow.id),','          cancelled_by: "passenger",');
const candidate=readFileSync(join(here,'request-ride-v39-bho947.ts'),'utf8');
assert.equal(candidate,expected,'BHO947_EDGE_MINIMAL_DIFF');
assert.ok(!candidate.includes('cancelled_by: String(userRow.id)'),'BHO947_EDGE_NO_USER_ID_CANCEL');
for(const marker of ['"Access-Control-Allow-Origin": "*"','apois_passenger_request_terminal_v1','body?.action==="recover"||body?.action==="close_pending"','verifyOfficialQuote','payment_status:"pending"'])assert.ok(candidate.includes(marker),'BHO947_EDGE_MARKER '+marker);
console.log('BHO947_EDGE_V39_SOURCE_OK');
