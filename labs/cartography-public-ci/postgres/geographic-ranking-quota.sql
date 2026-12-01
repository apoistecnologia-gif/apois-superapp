-- Laboratory candidate only. Shares exactly the existing v1 quota tables and locking order.
-- Service-only RPC, not callable by anonymous or authenticated clients.
-- Definer is necessary to keep the unmetered geographic function private even from service_role.
-- Actor is supplied only by the Edge after remote Auth and active-session checks.
-- Install as the trusted schema owner, in one transaction with explicit grants.
BEGIN;
CREATE FUNCTION public.apois_cnefe_lab_search_geo_quota_v2(p_actor uuid, p_query text, p_municipality text, p_limit integer, p_bias_lat double precision, p_bias_lng double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'apois_cnefe_lab', 'pg_temp'
AS $function$
DECLARE
 m timestamptz; d date; g apois_cnefe_lab.quota_global%ROWTYPE; a apois_cnefe_lab.quota_actor%ROWTYPE;
 gm integer; gd integer; am integer; ad integer; result_rows jsonb;
BEGIN
 IF p_actor IS NULL OR p_query IS NULL OR length(trim(p_query)) NOT BETWEEN 3 AND 120 OR p_query~'[[:cntrl:]]' OR p_municipality IS NULL OR p_municipality NOT IN ('2611101','2918407','2208007','2205003') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN
  RETURN jsonb_build_object('allowed',false,'reason','invalid_query','rows','[]'::jsonb);
 END IF;
 IF (p_bias_lat IS NULL)<>(p_bias_lng IS NULL) OR (p_bias_lat IS NOT NULL AND NOT (p_bias_lat BETWEEN -18.6 AND -1 AND p_bias_lng BETWEEN -46.8 AND -34.5)) THEN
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
 SELECT coalesce(jsonb_agg(r.item ORDER BY r.ord),'[]'::jsonb) INTO result_rows FROM apois_cnefe_lab.lookup_geographic(p_query,p_municipality,p_limit,p_bias_lat,p_bias_lng) WITH ORDINALITY r(item,ord);
 RETURN jsonb_build_object('allowed',true,'rows',result_rows);
END $function$
;
REVOKE ALL ON FUNCTION public.apois_cnefe_lab_search_geo_quota_v2(uuid,text,text,integer,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apois_cnefe_lab_search_geo_quota_v2(uuid,text,text,integer,double precision,double precision) TO service_role;
COMMIT;
