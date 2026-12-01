BEGIN;
DO $$ BEGIN
 IF has_function_privilege('anon','public.apois_cnefe_lab_search_geo_quota_v2(uuid,text,text,integer,double precision,double precision)','EXECUTE') OR has_function_privilege('authenticated','public.apois_cnefe_lab_search_geo_quota_v2(uuid,text,text,integer,double precision,double precision)','EXECUTE') OR NOT has_function_privilege('service_role','public.apois_cnefe_lab_search_geo_quota_v2(uuid,text,text,integer,double precision,double precision)','EXECUTE') THEN RAISE EXCEPTION 'incorrect grants'; END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE a uuid:='11111111-1111-4111-8111-111111111111'; r jsonb;
BEGIN
 r:=public.apois_cnefe_lab_search_geo_quota_v2(a,'Rua Exemplo','2611101',20,-9.39,NULL);
 IF r->>'reason' IS DISTINCT FROM 'invalid_query' THEN RAISE EXCEPTION 'partial bias accepted'; END IF;
 FOR i IN 1..6 LOOP
  r:=public.apois_cnefe_lab_search_quota_v1(a,'Rua Exemplo','2611101',20);
  IF r->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'v1 reservation failed'; END IF;
 END LOOP;
 FOR i IN 1..6 LOOP
  r:=public.apois_cnefe_lab_search_geo_quota_v2(a,'Rua Exemplo','2611101',20,-9.39,-40.50);
  IF r->>'allowed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'v2 reservation failed'; END IF;
 END LOOP;
 r:=public.apois_cnefe_lab_search_geo_quota_v2(a,'Rua Exemplo','2611101',20,-9.39,-40.50);
 IF r->>'reason' IS DISTINCT FROM 'rate_limited' THEN RAISE EXCEPTION 'v1/v2 shared actor quota bypassed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton) IS DISTINCT FROM 12 THEN RAISE EXCEPTION 'global count mismatch'; END IF;
END $$;
ROLLBACK;
