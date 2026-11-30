-- Offline candidate, reviewed against actual auth schema metadata only.
-- A server-only boolean check: no grants on auth tables, no user records returned.
BEGIN;
CREATE FUNCTION apois_cnefe_lab.session_current(p_actor uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $check$
 SELECT coalesce(current_setting('role',true)='service_role',false)
 AND p_actor IS NOT NULL AND p_session IS NOT NULL AND EXISTS(
 SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
 WHERE s.id=p_session AND s.user_id=p_actor
 AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND u.deleted_at IS NULL AND NOT u.is_anonymous
 AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
 )
$check$;
REVOKE ALL ON FUNCTION apois_cnefe_lab.session_current(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION apois_cnefe_lab.session_current(uuid,uuid) TO service_role;
CREATE FUNCTION public.apois_cnefe_lab_session_current_v1(p_actor uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,apois_cnefe_lab AS $rpc$
 SELECT apois_cnefe_lab.session_current(p_actor,p_session)
$rpc$;
REVOKE ALL ON FUNCTION public.apois_cnefe_lab_session_current_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apois_cnefe_lab_session_current_v1(uuid,uuid) TO service_role;
COMMIT;
