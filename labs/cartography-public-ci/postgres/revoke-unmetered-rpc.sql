-- Apply only to the isolated quota candidate after baseline RPC tests.
REVOKE ALL ON FUNCTION public.apois_cnefe_lab_search_v1(text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
DO $check$
BEGIN
 IF has_function_privilege('service_role','public.apois_cnefe_lab_search_v1(text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'old RPC still callable'; END IF;
 IF NOT has_function_privilege('service_role','public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'quota RPC missing'; END IF;
END $check$;
\echo POSTGRES_CNEFE_OLD_RPC_REVOKED
