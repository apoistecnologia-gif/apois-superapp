-- Offline quota candidate. All callers must be authenticated and pilot-authorized
-- by the Edge gateway BEFORE this server-only RPC. No trip or payment access.
-- Pilot limits are conservative lab defaults, not approved commercial capacity.
BEGIN;
CREATE TABLE apois_cnefe_lab.quota_global (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 minute_bucket timestamptz NOT NULL, day_bucket date NOT NULL,
 minute_count integer NOT NULL CHECK(minute_count BETWEEN 0 AND 60),
 day_count integer NOT NULL CHECK(day_count BETWEEN 0 AND 1000)
);
CREATE TABLE apois_cnefe_lab.quota_actor (
 actor uuid PRIMARY KEY, minute_bucket timestamptz NOT NULL, day_bucket date NOT NULL,
 minute_count integer NOT NULL CHECK(minute_count BETWEEN 0 AND 12),
 day_count integer NOT NULL CHECK(day_count BETWEEN 0 AND 100)
);
ALTER TABLE apois_cnefe_lab.quota_global ENABLE ROW LEVEL SECURITY;
ALTER TABLE apois_cnefe_lab.quota_actor ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON apois_cnefe_lab.quota_global,apois_cnefe_lab.quota_actor FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON apois_cnefe_lab.quota_global,apois_cnefe_lab.quota_actor TO service_role;
CREATE POLICY quota_global_server ON apois_cnefe_lab.quota_global FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE POLICY quota_actor_server ON apois_cnefe_lab.quota_actor FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE FUNCTION public.apois_cnefe_lab_search_quota_v1(p_actor uuid,p_query text,p_municipality text,p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,apois_cnefe_lab AS $rpc$
DECLARE
 m timestamptz; d date; g apois_cnefe_lab.quota_global%ROWTYPE; a apois_cnefe_lab.quota_actor%ROWTYPE;
 gm integer; gd integer; am integer; ad integer; result_rows jsonb;
BEGIN
 IF p_actor IS NULL OR p_query IS NULL OR length(trim(p_query)) NOT BETWEEN 3 AND 120 OR p_query~'[[:cntrl:]]' OR p_municipality IS NULL OR p_municipality NOT IN ('2611101','2918407','2208007','2205003') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN
  RETURN jsonb_build_object('allowed',false,'reason','invalid_query','rows','[]'::jsonb);
 END IF;
 -- Serialize quota reservations across all instances. No caller-controlled time.
 -- Acquire global before actor lock consistently; reject requests do not increment.
 INSERT INTO apois_cnefe_lab.quota_global VALUES(true,date_trunc('minute',clock_timestamp()),(clock_timestamp() AT TIME ZONE 'UTC')::date,0,0) ON CONFLICT DO NOTHING;
 SELECT * INTO STRICT g FROM apois_cnefe_lab.quota_global WHERE singleton FOR UPDATE;
 m:=date_trunc('minute',clock_timestamp());d:=(m AT TIME ZONE 'UTC')::date;
 -- Fail closed on a backward clock jump, rather than opening fresh quota.
 IF g.minute_bucket>m OR g.day_bucket>d THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited','rows','[]'::jsonb);END IF;
 gm:=CASE WHEN g.minute_bucket=m THEN g.minute_count ELSE 0 END;
 gd:=CASE WHEN g.day_bucket=d THEN g.day_count ELSE 0 END;
 IF gm>=60 OR gd>=1000 THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited','rows','[]'::jsonb);END IF;
 INSERT INTO apois_cnefe_lab.quota_actor VALUES(p_actor,m,d,0,0) ON CONFLICT DO NOTHING;
 SELECT * INTO STRICT a FROM apois_cnefe_lab.quota_actor WHERE actor=p_actor FOR UPDATE;
 IF a.minute_bucket>m OR a.day_bucket>d THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited','rows','[]'::jsonb);END IF;
 am:=CASE WHEN a.minute_bucket=m THEN a.minute_count ELSE 0 END;
 ad:=CASE WHEN a.day_bucket=d THEN a.day_count ELSE 0 END;
 IF am>=12 OR ad>=100 THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limited','rows','[]'::jsonb);END IF;
 UPDATE apois_cnefe_lab.quota_global SET minute_bucket=m,day_bucket=d,minute_count=gm+1,day_count=gd+1 WHERE singleton;
 UPDATE apois_cnefe_lab.quota_actor SET minute_bucket=m,day_bucket=d,minute_count=am+1,day_count=ad+1 WHERE actor=p_actor;
 SELECT coalesce(jsonb_agg(r.item ORDER BY r.ord),'[]'::jsonb) INTO result_rows FROM apois_cnefe_lab.lookup(p_query,p_municipality,p_limit) WITH ORDINALITY r(item,ord);
 RETURN jsonb_build_object('allowed',true,'rows',result_rows);
END $rpc$;
REVOKE ALL ON FUNCTION public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer) TO service_role;
COMMIT;
