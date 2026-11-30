\ir quota-rpc.sql
DO $check$
BEGIN
 IF has_function_privilege('anon','public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer)','EXECUTE') OR has_function_privilege('authenticated','public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer)','EXECUTE') OR has_table_privilege('authenticated','apois_cnefe_lab.quota_actor','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'quota access exposed'; END IF;
 IF has_table_privilege('service_role','apois_cnefe_lab.quota_actor','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'unnecessary destructive grant';END IF;
END $check$;
SET ROLE service_role;
DO $check$
DECLARE actor1 uuid:='11111111-1111-4111-8111-111111111111'; actor2 uuid:='22222222-2222-4222-8222-222222222222'; r jsonb; n integer;
BEGIN
 -- The enclosing transaction makes the 12 reservations immediate.
 FOR n IN 1..12 LOOP
  r:=public.apois_cnefe_lab_search_quota_v1(actor1,'Rua Exemplo','2611101',20);
  IF r->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'valid reservation denied';END IF;
 END LOOP;
 r:=public.apois_cnefe_lab_search_quota_v1(actor1,'Rua Exemplo','2611101',20);
 IF r->>'reason' IS DISTINCT FROM 'rate_limited' OR r->'rows' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'actor quota bypass';END IF;
 r:=public.apois_cnefe_lab_search_quota_v1(actor2,'Rua Exemplo','2611101',20);
 IF r->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'actors not isolated';END IF;
 IF (SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton)<>13 THEN RAISE EXCEPTION 'global accounting mismatch';END IF;
 r:=public.apois_cnefe_lab_search_quota_v1(actor2,'Rua Exemplo','unknown',20);
 IF r->>'reason' IS DISTINCT FROM 'invalid_query' THEN RAISE EXCEPTION 'invalid input accepted';END IF;
 IF (SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton)<>13 THEN RAISE EXCEPTION 'invalid query charged';END IF;
END $check$;
RESET ROLE;
UPDATE apois_cnefe_lab.quota_actor SET day_count=100,minute_count=0 WHERE actor='11111111-1111-4111-8111-111111111111';
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_search_quota_v1('11111111-1111-4111-8111-111111111111','Rua Exemplo','2611101',20)->>'reason' IS DISTINCT FROM 'rate_limited' THEN RAISE EXCEPTION 'daily actor quota bypass';END IF;
END $check$;
RESET ROLE;
UPDATE apois_cnefe_lab.quota_global SET day_count=1000,minute_count=0 WHERE singleton;
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_search_quota_v1('22222222-2222-4222-8222-222222222222','Rua Exemplo','2611101',20)->>'reason' IS DISTINCT FROM 'rate_limited' THEN RAISE EXCEPTION 'daily global quota bypass';END IF;
END $check$;
RESET ROLE;
UPDATE apois_cnefe_lab.quota_global SET minute_bucket=date_trunc('minute',clock_timestamp())-interval '1 day',day_bucket=(clock_timestamp() AT TIME ZONE 'UTC')::date-1;
UPDATE apois_cnefe_lab.quota_actor SET minute_bucket=date_trunc('minute',clock_timestamp())-interval '1 day',day_bucket=(clock_timestamp() AT TIME ZONE 'UTC')::date-1;
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_search_quota_v1('11111111-1111-4111-8111-111111111111','Rua Exemplo','2611101',20)->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'quota failed to reset';END IF;
 IF (SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton)<>1 THEN RAISE EXCEPTION 'day rollover accounting';END IF;
END $check$;
RESET ROLE;
\echo POSTGRES_CNEFE_DURABLE_QUOTA_CONTRACT_OK
