DO $$ BEGIN IF current_database() <> 'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable database only'; END IF; END $$;
-- REVIEW ONLY: a lock wait must not extend an expired offer.
CREATE OR REPLACE FUNCTION apois_rpc_private.driver_accept_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'apois_rpc_private'
AS $function$
declare
  v_profile_id uuid;
  v_result jsonb;
  v_payment_flow text;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  v_profile_id := public.mobility_user_id();
  -- Lock in the same driver-before-ride order as the operational RPCs.
  -- Check the authoritative offer only after both lock acquisitions.
  perform 1 from public.drivers where user_id=v_profile_id for update;
  if not found then raise exception 'driver_profile_missing'; end if;
  perform 1 from public.rides where id=_ride_id for update;
  if not found then raise exception 'ride_offer_unavailable'; end if;

  if not exists (
    select 1
    from public.rides r
    where r.id = _ride_id
      and r.status = 'procurar_motorista'
      and r.driver_id is null
      and r.accepted_driver_id is null
      and navigation_candidate.driver_allowed(r.navigation_pilot,r.passenger_id,v_profile_id)
      and v_profile_id = any(coalesce(r.offered_driver_ids, '{}'::uuid[]))
      and not (v_profile_id = any(coalesce(r.rejected_driver_ids, '{}'::uuid[])))
      and (r.request_expires_at is null or r.request_expires_at > clock_timestamp())
      and (r.search_expires_at is null or r.search_expires_at > clock_timestamp())
  ) then
    raise exception 'ride_offer_unavailable';
  end if;

  update public.rides
  set candidate_driver_ids = case
    when v_profile_id = any(coalesce(candidate_driver_ids, '{}'::uuid[]))
      then candidate_driver_ids
    else array_append(coalesce(candidate_driver_ids, '{}'::uuid[]), v_profile_id)
  end
  where id = _ride_id;

  select coalesce(r.service_details->>'payment_flow','')
    into v_payment_flow
  from public.rides r
  where r.id = _ride_id;

  v_result := apois_rpc_private.driver_accept_ride_candidate_legacy(_ride_id);

  if v_payment_flow in ('safe2pay_marketplace','mercadopago_marketplace') then
    update public.rides
    set payment_method = 'pix',
        payment_provider = case
          when v_payment_flow = 'safe2pay_marketplace' then 'safe2pay'
          else 'mercadopago'
        end,
        payment_status = case when payment_status = 'paid' then 'paid' else 'pending' end,
        updated_at = now()
    where id = _ride_id
    returning to_jsonb(rides.*) into v_result;
  end if;

  return v_result;
end;
$function$;
CREATE OR REPLACE FUNCTION apois_rpc_private.driver_accept_ride_candidate_legacy(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
declare
  v_profile_id uuid;
  v_driver public.drivers%rowtype;
  v_ride public.rides%rowtype;
  v_current public.rides%rowtype;
  v_radius_km numeric:=5;
  v_distance_km numeric;
  v_public_driver_name text;
  v_requires_marketplace_payment boolean;
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
  v_profile_id:=public.mobility_user_id();
  select * into v_driver from public.drivers where user_id=v_profile_id for update;
  if not found then raise exception 'driver_profile_missing'; end if;
  if v_driver.approval_status<>'aprovado' then raise exception 'driver_not_approved'; end if;
  if v_driver.suspended_at is not null then raise exception 'driver_suspended'; end if;
  if not private.driver_subscription_allows_rides(v_driver.subscription_status) then raise exception 'driver_subscription_inactive'; end if;
  if not v_driver.is_online then raise exception 'driver_offline'; end if;
  v_public_driver_name:=nullif(split_part(trim(coalesce(v_driver.name,'')),' ',1),'');
  select * into v_ride from public.rides where id=_ride_id for update;
  if not found or NOT navigation_candidate.driver_allowed(v_ride.navigation_pilot,v_ride.passenger_id,v_profile_id) or v_ride.status<>'procurar_motorista' or v_ride.driver_id is not null or not (v_profile_id=any(coalesce(v_ride.candidate_driver_ids,'{}'::uuid[]))) or (v_profile_id=any(coalesce(v_ride.rejected_driver_ids,'{}'::uuid[]))) or (v_ride.request_expires_at is not null and v_ride.request_expires_at<=clock_timestamp()) or (v_ride.search_expires_at is not null and v_ride.search_expires_at<=clock_timestamp()) then raise exception 'ride_offer_unavailable'; end if;
  v_requires_marketplace_payment :=
    (v_ride.payment_method='pix' and coalesce(v_ride.payment_status,'pending')<>'paid')
    or coalesce(v_ride.service_details->>'payment_flow','')='mercadopago_marketplace';
  select * into v_current from public.rides where driver_id=v_driver.id and status in ('motorista_a_caminho','motorista_chegou','em_viagem') and id<>_ride_id order by created_at desc limit 1 for update;
  if found and v_current.status in ('motorista_a_caminho','motorista_chegou') then raise exception 'driver_busy'; end if;
  if found and v_current.status='em_viagem' then
    if v_current.navigation_pilot IS DISTINCT FROM v_ride.navigation_pilot then raise exception 'pilot_queue_scope_violation'; end if;
    if exists(select 1 from public.rides q where q.driver_id=v_driver.id and q.status='procurar_motorista' and q.queued_after_ride_id is not null and q.id<>_ride_id) then raise exception 'next_ride_already_reserved'; end if;
    if v_current.destination_lat is null or v_current.destination_lng is null or v_ride.origin_lat is null or v_ride.origin_lng is null then raise exception 'next_ride_location_unavailable'; end if;
    begin select coalesce((value #>> '{}')::numeric,5) into v_radius_km from public.app_settings where key='ride.next_offer_max_distance_km'; exception when others then v_radius_km:=5; end;
    v_radius_km:=greatest(0.5,least(coalesce(v_radius_km,5),20));
    v_distance_km:=6371*acos(least(1,greatest(-1,cos(radians(v_ride.origin_lat::double precision))*cos(radians(v_current.destination_lat::double precision))*cos(radians(v_current.destination_lng::double precision)-radians(v_ride.origin_lng::double precision))+sin(radians(v_ride.origin_lat::double precision))*sin(radians(v_current.destination_lat::double precision)))));
    if v_distance_km>v_radius_km then raise exception 'next_ride_not_nearby'; end if;
    update public.rides set driver_id=v_driver.id,accepted_driver_id=v_driver.id,queued_after_ride_id=v_current.id,queued_at=now(),request_expires_at=null,search_expires_at=null,current_offer_driver_id=null,driver_name=v_public_driver_name,driver_photo=v_driver.photo_url,driver_phone=v_driver.phone,driver_vehicle_model=v_driver.vehicle_model,driver_vehicle_color=v_driver.vehicle_color,driver_vehicle_plate=v_driver.vehicle_plate,driver_rating=v_driver.rating,cancellation_reason=null,cancelled_by=null,cancelled_at=null,updated_at=now() where id=_ride_id and status='procurar_motorista' and driver_id is null returning * into v_ride;
    if not found then raise exception 'ride_offer_unavailable'; end if;
    return to_jsonb(v_ride);
  end if;
  update public.rides
  set status=case when v_requires_marketplace_payment then 'aguardando_pagamento' else 'motorista_a_caminho' end,
      driver_id=v_driver.id,
      accepted_driver_id=v_driver.id,
      accepted_at=now(),
      current_offer_driver_id=null,
      request_expires_at=null,
      search_expires_at=null,
      security_code=coalesce(security_code,lpad((floor(random()*10000))::int::text,4,'0')),
      driver_name=v_public_driver_name,
      driver_photo=v_driver.photo_url,
      driver_phone=v_driver.phone,
      driver_vehicle_model=v_driver.vehicle_model,
      driver_vehicle_color=v_driver.vehicle_color,
      driver_vehicle_plate=v_driver.vehicle_plate,
      driver_rating=v_driver.rating,
      driver_latitude=v_driver.current_lat,
      driver_longitude=v_driver.current_lng,
      driver_heading=v_driver.current_heading,
      cancellation_reason=null,
      cancelled_by=null,
      cancelled_at=null,
      updated_at=now()
  where id=_ride_id and status='procurar_motorista' and driver_id is null
  returning * into v_ride;
  if not found then raise exception 'ride_offer_unavailable'; end if;
  return to_jsonb(v_ride);
end;
$function$;
