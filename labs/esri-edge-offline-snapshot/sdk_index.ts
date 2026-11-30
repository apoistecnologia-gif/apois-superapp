import {makeHandler} from "./core.ts";
// Proposed separate SDK-only function. Never deploy this candidate automatically.
// Disabled readiness entrypoint has no DB, credentials or provider calls.
Deno.serve(makeHandler(null,null,Date.now,null,null,"sdk"));
