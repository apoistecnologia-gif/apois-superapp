import {makeHandler} from "./core.ts";
// Readiness checks completed. No diagnostic, OAuth, map or route requests.
// Do not activate until reviewed pilot admission and budget are approved.
Deno.serve(makeHandler(null,null));
