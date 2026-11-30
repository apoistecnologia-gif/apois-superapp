import {createCnefeEdgeFromEnv} from './bootstrap.mjs';
Deno.serve(createCnefeEdgeFromEnv(name=>Deno.env.get(name)));
