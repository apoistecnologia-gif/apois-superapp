-- Disposable lab contract: service-only RPC, not an authorization endpoint.
-- Do not apply in production until the gateway, pilot access and quotas are homologated.
BEGIN;
REVOKE ALL ON SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA apois_cnefe_lab TO service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON apois_cnefe_lab.street, apois_cnefe_lab.alias TO service_role;
CREATE POLICY cnefe_server_read ON apois_cnefe_lab.street FOR SELECT TO service_role USING (true);
CREATE POLICY cnefe_server_alias_read ON apois_cnefe_lab.alias FOR SELECT TO service_role USING (true);
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION apois_cnefe_lab.lookup(text,text,integer), apois_cnefe_lab.norm(text), apois_cnefe_lab.one_edit(text,text) TO service_role;
CREATE FUNCTION public.apois_cnefe_lab_search_v1(p_query text,p_municipality text,p_limit integer DEFAULT 20)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,apois_cnefe_lab AS $rpc$
 SELECT * FROM apois_cnefe_lab.lookup(p_query,p_municipality,p_limit)
$rpc$;
REVOKE ALL ON FUNCTION public.apois_cnefe_lab_search_v1(text,text,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apois_cnefe_lab_search_v1(text,text,integer) TO service_role;
COMMIT;
