DO $$ BEGIN IF current_database()<>'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable only'; END IF; END $$;
TRUNCATE public.rides,public.ride_security_secrets;
ALTER TABLE public.rides ADD COLUMN category text,ADD COLUMN origin jsonb,ADD COLUMN destination jsonb,ADD COLUMN origin_name text,ADD COLUMN destination_name text,ADD COLUMN encoded_polyline text,ADD COLUMN fare_amount_cents int,ADD COLUMN distance_km numeric,ADD COLUMN duration_min numeric,ADD COLUMN provider_payment_id text,ADD COLUMN intermediates jsonb,ADD COLUMN request_key uuid,ADD COLUMN pickup_label text,ADD COLUMN pickup_short_label text,ADD COLUMN pickup_address text,ADD COLUMN pickup_place_id text,ADD COLUMN pickup_source text,ADD COLUMN dispatch_attempts int NOT NULL DEFAULT 0;
ALTER TABLE public.rides ALTER COLUMN id SET DEFAULT gen_random_uuid(),ALTER COLUMN updated_at SET DEFAULT clock_timestamp();
ALTER TABLE public.drivers ADD COLUMN category text DEFAULT 'carros';
CREATE UNIQUE INDEX rides_one_active_per_passenger_idx ON public.rides(passenger_id) WHERE status IN ('procurar_motorista','motorista_a_caminho','motorista_chegou','em_viagem');
CREATE UNIQUE INDEX rides_request_key_key ON public.rides(request_key);
CREATE ROLE service_role NOLOGIN;
GRANT USAGE ON SCHEMA navigation_candidate TO service_role;
GRANT SELECT ON public.rides TO service_role;
CREATE OR REPLACE FUNCTION navigation_candidate.dispatch_scope(_ride uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT jsonb_build_object('pilot',r.navigation_pilot,
 'active',NOT r.navigation_pilot OR navigation_candidate.passenger_active(r.passenger_id),
 'registered',coalesce((SELECT jsonb_agg(DISTINCT u.id) FROM public.users u JOIN navigation_candidate.official_pilot p
 ON p.subject=u.auth_user_id),'[]'::jsonb),
 'allowed',coalesce((SELECT jsonb_agg(DISTINCT u.id) FROM public.users u JOIN navigation_candidate.official_pilot p
 ON p.subject=u.auth_user_id WHERE p.purpose='driver' AND navigation_candidate.driver_allowed(true,r.passenger_id,u.id)),'[]'::jsonb))
 FROM public.rides r WHERE r.id=_ride
$function$;
CREATE OR REPLACE FUNCTION public.apois_hml_dispatch_scope(_ride uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN current_setting('role',true)='service_role' THEN navigation_candidate.dispatch_scope(_ride) ELSE NULL END
$function$;

REVOKE ALL ON FUNCTION public.apois_hml_dispatch_scope(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apois_hml_dispatch_scope(uuid) TO service_role;
REVOKE ALL ON FUNCTION navigation_candidate.dispatch_scope(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigation_candidate.dispatch_scope(uuid) TO service_role;
\ir ride-offer-rotation.review.sql

-- Replay the installed v27 cancellation route without altering any fee rule.
ALTER TABLE public.rides ADD COLUMN cancellation_fee numeric,ADD COLUMN driver_approach_distance_km numeric,ADD COLUMN share_token text,ADD COLUMN share_revoked_at timestamptz;
CREATE TABLE public.ride_pix_payments(ride_id uuid,status text,provider_payment_id text,provider text,attempt_number int,updated_at timestamptz);
CREATE TABLE public.cancellation_fees(ride_id uuid,passenger_id uuid,amount numeric,reason text,status text,is_paid boolean,paid_at timestamptz,beneficiary_driver_id uuid,application_fee_cents integer,updated_at timestamptz);
CREATE UNIQUE INDEX fixture_fee_ride ON public.cancellation_fees(ride_id) WHERE ride_id IS NOT NULL;
CREATE TABLE public.passenger_wallets(passenger_id uuid PRIMARY KEY,is_blocked boolean,blocked_reason text,updated_at timestamptz);
\ir ride-passenger-cancel.snapshot.sql
\ir dispatch-v16.cancel-own-ride.snapshot.sql
REVOKE ALL ON FUNCTION public.service_cancel_passenger_ride(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_cancel_passenger_ride(uuid,uuid,text) TO service_role;
CREATE TRIGGER trg_rides_revoke_share_on_terminal_state BEFORE UPDATE OF status ON public.rides FOR EACH ROW EXECUTE FUNCTION private.revoke_share_token_when_ride_not_active();
