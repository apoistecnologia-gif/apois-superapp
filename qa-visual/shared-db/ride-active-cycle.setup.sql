\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database() <> 'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable database only'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE SCHEMA extensions;
CREATE SCHEMA navigation_candidate;
CREATE SCHEMA apois_rpc_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
CREATE FUNCTION public.fid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
CREATE TABLE public.users(id uuid PRIMARY KEY,auth_user_id uuid,deleted_at timestamptz,blocked_at timestamptz,suspended_at timestamptz,suspended_until timestamptz);
CREATE TABLE public.drivers(id uuid PRIMARY KEY,user_id uuid,current_lat numeric,current_lng numeric,last_location_at timestamptz,current_heading numeric,approval_status text,suspended_at timestamptz,blocked_at timestamptz,subscription_status text,is_online boolean,name text,photo_url text,phone text,vehicle_model text,vehicle_color text,vehicle_plate text,rating numeric);
CREATE TABLE public.rides(id uuid PRIMARY KEY,passenger_id uuid,driver_id uuid,accepted_driver_id uuid,status text,origin_lat numeric,origin_lng numeric,destination_lat numeric,destination_lng numeric,security_code text,driver_arrived_at timestamptz,started_at timestamptz,updated_at timestamptz,security_code_failed_attempts int DEFAULT 0,security_code_locked_until timestamptz,security_code_last_failed_at timestamptz,navigation_pilot boolean NOT NULL DEFAULT false,offered_driver_ids uuid[] DEFAULT '{}',candidate_driver_ids uuid[] DEFAULT '{}',rejected_driver_ids uuid[] DEFAULT '{}',request_expires_at timestamptz,search_expires_at timestamptz,current_offer_driver_id uuid,service_details jsonb DEFAULT '{}',payment_method text DEFAULT 'cash',payment_provider text,payment_status text DEFAULT 'pending',created_at timestamptz DEFAULT now(),accepted_at timestamptz,queued_after_ride_id uuid,queued_at timestamptz,driver_name text,driver_photo text,driver_phone text,driver_vehicle_model text,driver_vehicle_color text,driver_vehicle_plate text,driver_rating numeric,driver_latitude numeric,driver_longitude numeric,driver_heading numeric,cancellation_reason text,cancelled_by text,cancelled_at timestamptz,completed_at timestamptz,estimated_price numeric DEFAULT 12,final_price numeric);
CREATE TABLE public.ride_security_secrets(ride_id uuid PRIMARY KEY,security_code text,created_at timestamptz,updated_at timestamptz);
CREATE TABLE public.app_settings(key text PRIMARY KEY,value jsonb);
CREATE TABLE public.audit_logs(actor_id uuid,action text,entity_type text,entity_id text,metadata jsonb);
CREATE TABLE navigation_candidate.official_pilot(subject uuid,purpose text,valid_until timestamptz);
ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ride_security_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY deny_clients ON public.ride_security_secrets FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
GRANT SELECT ON public.ride_security_secrets TO authenticated,anon;
\ir ride-arrival-pin.snapshot.sql
\ir ride-active-cycle.snapshot.sql
\ir ride-arrival-pin.review.sql
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA apois_rpc_private FROM PUBLIC,anon,authenticated;
CREATE POLICY fixture_passenger_read ON public.rides FOR SELECT TO authenticated USING (passenger_id=public.mobility_user_id());
CREATE POLICY fixture_driver_read ON public.rides FOR SELECT TO authenticated USING (public.mobility_user_id()=ANY(offered_driver_ids) OR driver_id IN (SELECT id FROM public.drivers WHERE user_id=public.mobility_user_id()));
GRANT SELECT ON public.drivers,public.rides TO authenticated;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_driver_owner ON public.drivers FOR SELECT TO authenticated USING(user_id=public.mobility_user_id());
CREATE TRIGGER trg_apois_capture_ride_security_code BEFORE INSERT OR UPDATE OF security_code ON public.rides FOR EACH ROW EXECUTE FUNCTION public.apois_capture_ride_security_code();
CREATE TRIGGER trg_apois_cleanup_ride_security_secret AFTER UPDATE OF status ON public.rides FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION public.apois_cleanup_ride_security_secret();
CREATE TRIGGER trg_apois_ensure_ride_security_secret AFTER INSERT OR UPDATE OF status ON public.rides FOR EACH ROW EXECUTE FUNCTION public.apois_ensure_ride_security_secret();
\ir ride-active-cycle-stage.snapshot.sql
CREATE TRIGGER trg_rides_driver_operational_stage_gate BEFORE UPDATE OF status,driver_id ON public.rides FOR EACH ROW EXECUTE FUNCTION private.enforce_driver_operational_stage_transition();
CREATE TRIGGER trg_rides_state_machine BEFORE INSERT OR UPDATE OF status,driver_id,accepted_driver_id,queued_after_ride_id,accepted_at,driver_arrived_at,started_at,completed_at,cancelled_at,cancelled_by ON public.rides FOR EACH ROW EXECUTE FUNCTION private.enforce_ride_state_machine();
INSERT INTO public.users(id,auth_user_id) SELECT fid(n+20),fid(n) FROM generate_series(1,6) n;
INSERT INTO public.drivers(id,user_id,current_lat,current_lng,last_location_at,approval_status,subscription_status,is_online,name)
VALUES(fid(32),fid(22),-9.4,-40.5,clock_timestamp(),'aprovado','active',true,'QA A'),(fid(33),fid(23),-9.4,-40.5,clock_timestamp(),'aprovado','active',true,'QA B'),(fid(34),fid(24),-9.4,-40.5,clock_timestamp(),'aprovado','inactive',true,'QA C');
INSERT INTO public.rides(id,passenger_id,status,origin_lat,origin_lng,destination_lat,destination_lng,offered_driver_ids,request_expires_at)
VALUES(fid(41),fid(21),'procurar_motorista',-9.4,-40.5,-9.42,-40.51,ARRAY[fid(22),fid(23)],clock_timestamp()+interval '10 minutes'),
(fid(42),fid(25),'procurar_motorista',-9.42,-40.51,-9.43,-40.52,ARRAY[fid(22)],clock_timestamp()+interval '10 minutes'),
(fid(43),fid(26),'procurar_motorista',-9.4,-40.5,-9.42,-40.51,ARRAY[fid(24)],clock_timestamp()+interval '10 minutes');
CREATE FUNCTION public.assert_true(v boolean,label text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END $$;
CREATE FUNCTION public.deny_accept(r uuid,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 BEGIN PERFORM public.driver_accept_ride(r); RAISE EXCEPTION 'unexpected_success';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>expected THEN RAISE EXCEPTION 'expected %, got %',expected,SQLERRM; END IF; END;
END $$;
CREATE FUNCTION public.deny_cancel(r uuid,reason text,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 BEGIN PERFORM public.driver_cancel_ride(r,reason); RAISE EXCEPTION 'unexpected_success';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>expected THEN RAISE EXCEPTION 'expected %, got %',expected,SQLERRM; END IF; END;
END $$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',fid(4)::text,false);
SELECT deny_accept(fid(43),'driver_subscription_inactive');
SELECT set_config('request.jwt.claim.sub',fid(1)::text,false);
SELECT deny_accept(fid(41),'ride_offer_unavailable');
RESET ROLE;
