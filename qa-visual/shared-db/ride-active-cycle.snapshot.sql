DO $$ BEGIN IF current_database() <> 'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable database only'; END IF; END $$;
CREATE OR REPLACE FUNCTION private.driver_subscription_allows_rides(_status text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select lower(coalesce(_status,'')) in ('active','ativa','teste');
$function$;

CREATE OR REPLACE FUNCTION navigation_candidate.passenger_active(_profile uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM public.users u JOIN navigation_candidate.official_pilot p ON p.subject=u.auth_user_id
 WHERE u.id=_profile AND p.purpose='passenger' AND p.valid_until>statement_timestamp()
 AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND u.suspended_at IS NULL
 AND (u.suspended_until IS NULL OR u.suspended_until<=statement_timestamp()))
$function$;

CREATE OR REPLACE FUNCTION navigation_candidate.driver_allowed(_pilot boolean, _passenger uuid, _profile uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN _pilot THEN
 navigation_candidate.passenger_active(_passenger) AND EXISTS(
 SELECT 1 FROM public.users u JOIN navigation_candidate.official_pilot p ON p.subject=u.auth_user_id
 JOIN public.drivers d ON d.user_id=u.id
 WHERE u.id=_profile AND p.purpose='driver' AND p.valid_until>statement_timestamp()
 AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND u.suspended_at IS NULL
 AND (u.suspended_until IS NULL OR u.suspended_until<=statement_timestamp())
 AND d.approval_status='aprovado' AND d.blocked_at IS NULL AND d.suspended_at IS NULL)
 ELSE NOT EXISTS(SELECT 1 FROM public.users u JOIN navigation_candidate.official_pilot p ON p.subject=u.auth_user_id
 WHERE u.id=_profile) END
$function$;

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
      and (r.request_expires_at is null or r.request_expires_at > now())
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
  if not found or NOT navigation_candidate.driver_allowed(v_ride.navigation_pilot,v_ride.passenger_id,v_profile_id) or v_ride.status<>'procurar_motorista' or v_ride.driver_id is not null or not (v_profile_id=any(coalesce(v_ride.candidate_driver_ids,'{}'::uuid[]))) or (v_profile_id=any(coalesce(v_ride.rejected_driver_ids,'{}'::uuid[]))) or (v_ride.request_expires_at is not null and v_ride.request_expires_at<=now()) then raise exception 'ride_offer_unavailable'; end if;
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

CREATE OR REPLACE FUNCTION apois_rpc_private.driver_cancel_ride(_ride_id uuid, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'apois_rpc_private'
AS $function$
declare
  v_auth_user_id uuid:=auth.uid();
  v_profile_id uuid;
  v_driver public.drivers%rowtype;
  v_ride public.rides%rowtype;
  v_reason text;
  v_reason_norm text;
  v_is_no_show boolean:=false;
  v_no_show_wait_minutes numeric:=2;
begin
  if v_auth_user_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  v_profile_id:=public.mobility_user_id();
  if v_profile_id is null then raise exception 'unauthorized' using errcode='42501'; end if;

  select * into v_driver from public.drivers where user_id=v_profile_id for update;
  if not found then raise exception 'driver_profile_missing'; end if;

  v_reason:=left(trim(coalesce(_reason,'')),500);
  if length(v_reason)<3 then raise exception 'driver_cancel_reason_required'; end if;
  -- Explicit coded protocol: keep a readable reason in cancellation_reason.
  -- Older clients still use localized/legacy text until all app versions migrate.
  if left(v_reason, length('APOIS_NO_SHOW_V1:'))='APOIS_NO_SHOW_V1:' then
    v_reason:=btrim(substr(v_reason, length('APOIS_NO_SHOW_V1:')+1));
    if length(v_reason)<3 then raise exception 'driver_cancel_reason_required'; end if;
    v_is_no_show:=true;
  else
    v_reason_norm:=lower(v_reason);
    v_is_no_show:=v_reason_norm like '%não apareceu%'
      or v_reason_norm like '%não compareceu%'
      or v_reason_norm like '%nao apareceu%'
      or v_reason_norm like '%nao compareceu%'
      or v_reason_norm like '%nÃ£o apareceu%'
      or v_reason_norm like '%nÃ£o compareceu%'
      or v_reason_norm like '%nã£o apareceu%'
      or v_reason_norm like '%nã£o compareceu%'
      or v_reason_norm like '%no-show%'
      or v_reason_norm like '%no show%';
  end if;

  select * into v_ride from public.rides where id=_ride_id for update;
  if not found or v_ride.driver_id<>v_driver.id or v_ride.status not in ('motorista_a_caminho','motorista_chegou') then
    raise exception 'invalid_ride_transition';
  end if;

  if v_is_no_show then
    if v_ride.status<>'motorista_chegou' or v_ride.driver_arrived_at is null then
      raise exception 'no_show_requires_driver_arrival' using errcode='55000';
    end if;
    begin
      select greatest(0,least(coalesce((value #>> '{}')::numeric,2),30))
      into v_no_show_wait_minutes
      from public.app_settings
      where key='ride.driver_no_show_wait_minutes';
    exception when others then
      v_no_show_wait_minutes:=2;
    end;
    if now()<v_ride.driver_arrived_at+make_interval(secs=>ceil(v_no_show_wait_minutes*60)::integer) then
      raise exception 'driver_no_show_wait_not_elapsed' using errcode='55000';
    end if;

    update public.rides
    set status='cancelada_motorista',
        cancellation_reason=v_reason,
        cancelled_by='driver',
        cancelled_at=now(),
        updated_at=now()
    where id=_ride_id
    returning * into v_ride;

    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(
      v_auth_user_id,
      'ride.driver_no_show_cancelled',
      'ride',
      _ride_id::text,
      jsonb_build_object(
        'driver_id',v_driver.id,
        'driver_domain_user_id',v_profile_id,
        'payment_method',v_ride.payment_method,
        'payment_status',v_ride.payment_status,
        'reason',v_reason,
        'wait_minutes',v_no_show_wait_minutes,
        'arrived_at',v_ride.driver_arrived_at
      )
    );
    return to_jsonb(v_ride);
  end if;

  update public.rides
  set status='procurar_motorista',
      driver_id=null,
      accepted_driver_id=null,
      accepted_at=null,
      driver_arrived_at=null,
      current_offer_driver_id=null,
      driver_name=null,
      driver_photo=null,
      driver_phone=null,
      driver_vehicle_model=null,
      driver_vehicle_color=null,
      driver_vehicle_plate=null,
      driver_rating=null,
      driver_latitude=null,
      driver_longitude=null,
      driver_heading=null,
      security_code=null,
      security_code_failed_attempts=0,
      security_code_locked_until=null,
      security_code_last_failed_at=null,
      candidate_driver_ids=array_remove(coalesce(candidate_driver_ids,'{}'::uuid[]),v_profile_id),
      offered_driver_ids=array_remove(coalesce(offered_driver_ids,'{}'::uuid[]),v_profile_id),
      rejected_driver_ids=case
        when v_profile_id=any(coalesce(rejected_driver_ids,'{}'::uuid[])) then coalesce(rejected_driver_ids,'{}'::uuid[])
        else array_append(coalesce(rejected_driver_ids,'{}'::uuid[]),v_profile_id)
      end,
      request_expires_at=now(),
      search_expires_at=case
        when search_expires_at is null or search_expires_at<=now() then now()+interval '8 minutes'
        else search_expires_at
      end,
      cancellation_reason=null,
      cancelled_by=null,
      cancelled_at=null,
      updated_at=now()
  where id=_ride_id
  returning * into v_ride;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(
    v_auth_user_id,
    'ride.driver_cancelled_for_redispatch',
    'ride',
    _ride_id::text,
    jsonb_build_object(
      'driver_id',v_driver.id,
      'driver_domain_user_id',v_profile_id,
      'reason',v_reason,
      'new_status',v_ride.status
    )
  );
  return to_jsonb(v_ride);
end;
$function$;

CREATE OR REPLACE FUNCTION apois_rpc_private.driver_finish_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'apois_rpc_private'
AS $function$
declare
  v_auth_user_id uuid := auth.uid();
  v_profile_id uuid;
  v_driver public.drivers%rowtype;
  v_ride public.rides%rowtype;
  v_next public.rides%rowtype;
  v_driver_eligible boolean := false;
  v_released_next_id uuid := null;
  v_promoted_next_id uuid := null;
begin
  if v_auth_user_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  v_profile_id := public.mobility_user_id();
  if v_profile_id is null then raise exception 'driver_profile_missing'; end if;
  select * into v_driver from public.drivers where user_id = v_profile_id for update;
  if not found then raise exception 'driver_profile_missing'; end if;
  update public.rides
  set status='finalizada', final_price=coalesce(final_price,estimated_price), completed_at=now(), updated_at=now()
  where id=_ride_id and driver_id=v_driver.id and status='em_viagem'
  returning * into v_ride;
  if not found then raise exception 'invalid_ride_transition'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(v_auth_user_id,'ride.driver_finished','ride',v_ride.id::text,jsonb_build_object('driver_id',v_driver.id,'driver_domain_user_id',v_profile_id,'final_price',v_ride.final_price));
  select * into v_next from public.rides
  where driver_id=v_driver.id and accepted_driver_id=v_driver.id and queued_after_ride_id=_ride_id and status='procurar_motorista'
  order by queued_at asc nulls last,created_at asc limit 1 for update;
  if found then
    v_driver_eligible :=
      navigation_candidate.driver_allowed(v_next.navigation_pilot,v_next.passenger_id,v_profile_id)
      and v_next.navigation_pilot=v_ride.navigation_pilot
      and v_driver.approval_status='aprovado'
      and v_driver.suspended_at is null
      and private.driver_subscription_allows_rides(v_driver.subscription_status)
      and v_driver.is_online is true
      and v_driver.current_lat is not null and v_driver.current_lng is not null
      and v_driver.current_lat between -34 and 6
      and v_driver.current_lng between -74 and -32
      and v_driver.last_location_at is not null
      and v_driver.last_location_at >= now() - interval '120 seconds'
      and v_driver.last_location_at <= now() + interval '30 seconds';
    if v_driver_eligible then
      update public.rides set status='motorista_a_caminho',accepted_at=now(),queued_after_ride_id=null,queued_at=null,request_expires_at=null,search_expires_at=null,security_code=coalesce(security_code,lpad((floor(random()*10000))::int::text,4,'0')),driver_latitude=v_driver.current_lat,driver_longitude=v_driver.current_lng,driver_heading=v_driver.current_heading,updated_at=now() where id=v_next.id;
      v_promoted_next_id := v_next.id;
      insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(v_auth_user_id,'ride.queued_promoted','ride',v_next.id::text,jsonb_build_object('driver_id',v_driver.id,'driver_domain_user_id',v_profile_id,'previous_ride_id',_ride_id));
    else
      update public.rides
      set status='procurar_motorista',driver_id=null,accepted_driver_id=null,accepted_at=null,driver_arrived_at=null,started_at=null,current_offer_driver_id=null,driver_name=null,driver_photo=null,driver_phone=null,driver_vehicle_model=null,driver_vehicle_color=null,driver_vehicle_plate=null,driver_rating=null,driver_latitude=null,driver_longitude=null,driver_heading=null,security_code=null,security_code_failed_attempts=0,security_code_locked_until=null,security_code_last_failed_at=null,candidate_driver_ids=array_remove(coalesce(candidate_driver_ids,'{}'::uuid[]),v_profile_id),offered_driver_ids='{}'::uuid[],rejected_driver_ids=case when v_profile_id=any(coalesce(rejected_driver_ids,'{}'::uuid[])) then coalesce(rejected_driver_ids,'{}'::uuid[]) else array_append(coalesce(rejected_driver_ids,'{}'::uuid[]),v_profile_id) end,request_expires_at=null,search_expires_at=case when search_expires_at is null or search_expires_at<=now() then now()+interval '8 minutes' else search_expires_at end,queued_after_ride_id=null,queued_at=null,cancellation_reason=null,cancelled_by=null,cancelled_at=null,updated_at=now()
      where id=v_next.id;
      v_released_next_id := v_next.id;
      insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(v_auth_user_id,'ride.queued_released_ineligible_driver','ride',v_next.id::text,jsonb_build_object('driver_id',v_driver.id,'driver_domain_user_id',v_profile_id,'previous_ride_id',_ride_id,'approval_status',v_driver.approval_status,'subscription_status',v_driver.subscription_status,'suspended_at',v_driver.suspended_at,'is_online',v_driver.is_online,'last_location_at',v_driver.last_location_at));
    end if;
  end if;
  return to_jsonb(v_ride) || jsonb_build_object('released_queued_ride_id',v_released_next_id,'promoted_queued_ride_id',v_promoted_next_id);
end;
$function$;

CREATE OR REPLACE FUNCTION apois_rpc_private.driver_reject_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'apois_rpc_private'
AS $function$
declare
  v_profile_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  v_profile_id := public.mobility_user_id();

  if not exists (
    select 1
    from public.rides r
    where r.id = _ride_id
      and r.status = 'procurar_motorista'
      and r.driver_id is null
      and r.accepted_driver_id is null
      and v_profile_id = any(coalesce(r.offered_driver_ids, '{}'::uuid[]))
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

  v_result := apois_rpc_private.driver_reject_ride_candidate_legacy(_ride_id);
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION apois_rpc_private.driver_reject_ride_candidate_legacy(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE v_profile_id uuid; v_ride public.rides%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF; v_profile_id:=public.mobility_user_id();
  UPDATE public.rides SET rejected_driver_ids=array_append(array_remove(rejected_driver_ids,v_profile_id),v_profile_id),candidate_driver_ids=array_remove(candidate_driver_ids,v_profile_id),offered_driver_ids=array_remove(offered_driver_ids,v_profile_id),updated_at=now()
  WHERE id=_ride_id AND status='procurar_motorista' AND v_profile_id=ANY(candidate_driver_ids) RETURNING * INTO v_ride;
  IF NOT FOUND THEN RAISE EXCEPTION 'ride_offer_unavailable'; END IF; RETURN to_jsonb(v_ride);
END; $function$;

CREATE OR REPLACE FUNCTION public.apois_capture_ride_security_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.security_code is null or btrim(new.security_code) = '' then
    new.security_code := null;
    return new;
  end if;

  if new.security_code !~ '^[0-9]{4}$' then
    raise exception 'invalid_security_code_format' using errcode = '22023';
  end if;

  -- No marketplace Mercado Pago o motorista Ã© reservado antes do Pix.
  -- O PIN deve ser capturado jÃ¡ em aguardando_pagamento, mas sÃ³ Ã© revelado
  -- ao passageiro pelo RPC quando a corrida avanÃ§ar para motorista_a_caminho/chegou.
  if new.status in ('aguardando_pagamento', 'motorista_a_caminho', 'motorista_chegou') then
    insert into public.ride_security_secrets(ride_id, security_code, created_at, updated_at)
    values (new.id, new.security_code, now(), now())
    on conflict (ride_id) do update
      set security_code = excluded.security_code,
          updated_at = now();
  end if;

  new.security_code := null;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apois_cleanup_ride_security_secret()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status not in ('motorista_a_caminho', 'motorista_chegou') then
    delete from public.ride_security_secrets where ride_id = new.id;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apois_ensure_ride_security_secret()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_code text;
begin
  if new.status in ('motorista_a_caminho','motorista_chegou') then
    select security_code into v_code
    from public.ride_security_secrets
    where ride_id = new.id;

    if v_code is null then
      v_code := lpad((floor(random()*10000))::int::text,4,'0');
      insert into public.ride_security_secrets(ride_id,security_code,created_at,updated_at)
      values(new.id,v_code,now(),now())
      on conflict (ride_id) do nothing;
    end if;
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.driver_accept_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select apois_rpc_private.driver_accept_ride($1); $function$;

CREATE OR REPLACE FUNCTION public.driver_cancel_ride(_ride_id uuid, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select apois_rpc_private.driver_cancel_ride($1, $2); $function$;

CREATE OR REPLACE FUNCTION public.driver_finish_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select apois_rpc_private.driver_finish_ride($1);
$function$;

CREATE OR REPLACE FUNCTION public.driver_reject_ride(_ride_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select apois_rpc_private.driver_reject_ride($1); $function$;
