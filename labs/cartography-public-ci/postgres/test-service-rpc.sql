-- Test the real role boundary with intentionally permissive public function defaults.
CREATE ROLE service_role NOLOGIN NOBYPASSRLS;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
\ir service-rpc.sql
DO $check$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_schema_privilege(r,'apois_cnefe_lab','USAGE')
   OR has_table_privilege(r,'apois_cnefe_lab.street','SELECT')
   OR has_table_privilege(r,'apois_cnefe_lab.alias','SELECT')
   OR has_function_privilege(r,'public.apois_cnefe_lab_search_v1(text,text,integer)','EXECUTE')
   OR has_function_privilege(r,'apois_cnefe_lab.lookup(text,text,integer)','EXECUTE')
   THEN RAISE EXCEPTION 'client role can reach index'; END IF;
 END LOOP;
 IF has_table_privilege('service_role','apois_cnefe_lab.street','INSERT,UPDATE,DELETE,TRUNCATE')
 OR has_table_privilege('service_role','apois_cnefe_lab.alias','INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'service may mutate index'; END IF;
 IF (SELECT prosecdef FROM pg_proc WHERE oid='public.apois_cnefe_lab_search_v1(text,text,integer)'::regprocedure) THEN RAISE EXCEPTION 'definer bypass'; END IF;
END $check$;
SET ROLE anon;
DO $check$
BEGIN
 BEGIN PERFORM public.apois_cnefe_lab_search_v1('Rua Exemplo','2611101',20); RAISE EXCEPTION 'anon executed RPC'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
RESET ROLE;
SET ROLE authenticated;
DO $check$
BEGIN
 BEGIN PERFORM public.apois_cnefe_lab_search_v1('Rua Exemplo','2611101',20); RAISE EXCEPTION 'client executed RPC'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM id FROM apois_cnefe_lab.street LIMIT 1; RAISE EXCEPTION 'client read table'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
RESET ROLE;
-- The service can read only public aggregate index data, never mutate it.
CREATE TEMP TABLE sample_rpc AS SELECT municipality_code,label AS q FROM apois_cnefe_lab.street WHERE label !~ '[[:digit:]]' AND length(label) BETWEEN 3 AND 120 ORDER BY id LIMIT 1;
GRANT SELECT ON sample_rpc TO service_role;
SET ROLE service_role;
DO $check$
DECLARE q text; c text; hits integer; valid boolean;
BEGIN
 SELECT s.q,s.municipality_code INTO q,c FROM sample_rpc s;
 SELECT count(*),bool_and(item->>'eligible_for_ride'='false' AND item->>'requires_confirmation'='true') INTO hits,valid FROM public.apois_cnefe_lab_search_v1(q,c,20) r(item);
 IF hits=0 OR valid IS DISTINCT FROM true THEN RAISE EXCEPTION 'service lookup failed';END IF;
 IF EXISTS(SELECT 1 FROM public.apois_cnefe_lab_search_v1(q,'unknown',20)) OR EXISTS(SELECT 1 FROM public.apois_cnefe_lab_search_v1(q||' 999999',c,20)) THEN RAISE EXCEPTION 'invalid query escaped';END IF;
 BEGIN UPDATE apois_cnefe_lab.street SET label='changed' WHERE false; RAISE EXCEPTION 'service wrote street table'; EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $check$;
RESET ROLE;
\echo POSTGRES_CNEFE_SERVER_ONLY_RPC_CONTRACT_OK
