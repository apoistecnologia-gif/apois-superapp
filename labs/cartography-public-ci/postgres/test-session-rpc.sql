-- Create ONLY synthetic auth fixtures inside the disposable local CI database.
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean NOT NULL);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
GRANT USAGE ON SCHEMA auth TO service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO auth.users VALUES
 ('11111111-1111-4111-8111-111111111111',NULL,NULL,false),
 ('22222222-2222-4222-8222-222222222222',NULL,NULL,false),
 ('33333333-3333-4333-8333-333333333333',clock_timestamp()+interval '1 day',NULL,false),
 ('44444444-4444-4444-8444-444444444444',NULL,clock_timestamp(),false),
 ('55555555-5555-4555-8555-555555555555',NULL,NULL,true);
INSERT INTO auth.sessions VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',NULL),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111',clock_timestamp()-interval '1 day'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','33333333-3333-4333-8333-333333333333',NULL),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','44444444-4444-4444-8444-444444444444',NULL),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','55555555-5555-4555-8555-555555555555',NULL);
\ir session-rpc.sql
DO $check$
BEGIN
 IF has_table_privilege('service_role','auth.sessions','SELECT') OR has_table_privilege('service_role','auth.users','SELECT')
 OR has_function_privilege('authenticated','public.apois_cnefe_lab_session_current_v1(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.apois_cnefe_lab_session_current_v1(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','apois_cnefe_lab.session_current(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'privilege expansion';END IF;
END $check$;
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_session_current_v1('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') IS DISTINCT FROM true THEN RAISE EXCEPTION 'valid session rejected';END IF;
 IF public.apois_cnefe_lab_session_current_v1('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') OR
 public.apois_cnefe_lab_session_current_v1('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') OR
 public.apois_cnefe_lab_session_current_v1('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-cccccccccccc') OR
 public.apois_cnefe_lab_session_current_v1('44444444-4444-4444-8444-444444444444','dddddddd-dddd-4ddd-8ddd-dddddddddddd') OR
 public.apois_cnefe_lab_session_current_v1('55555555-5555-4555-8555-555555555555','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') THEN RAISE EXCEPTION 'invalid session accepted';END IF;
 BEGIN PERFORM id FROM auth.sessions LIMIT 1;RAISE EXCEPTION 'raw sessions exposed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $check$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE service_role;
DO $check$
BEGIN
 IF public.apois_cnefe_lab_session_current_v1('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') IS DISTINCT FROM false THEN RAISE EXCEPTION 'revoked session accepted';END IF;
END $check$;
RESET ROLE;
\echo POSTGRES_CNEFE_SESSION_REVOCATION_CONTRACT_OK
