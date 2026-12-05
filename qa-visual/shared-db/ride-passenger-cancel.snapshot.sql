DO $$ BEGIN IF current_database() <> 'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable database only'; END IF; END $$;
CREATE OR REPLACE FUNCTION private.revoke_share_token_when_ride_not_active()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status is distinct from old.status
     and new.share_token is not null
     and new.status not in ('motorista_a_caminho','motorista_chegou','em_viagem') then
    new.share_revoked_at := coalesce(new.share_revoked_at, pg_catalog.now());
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apois_lock_passenger_ride_financial_gate(_passenger_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if _passenger_id is null then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('apois:ride-financial-gate:' || _passenger_id::text, 0));
end;
$function$;

CREATE OR REPLACE FUNCTION public.service_cancel_passenger_ride(_auth_user_id uuid, _ride_id uuid, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_passenger_id uuid;
  v_ride public.rides%rowtype;
  v_reason text;
  v_free_minutes numeric := 2;
  v_base_fee numeric := 5;
  v_per_km numeric := 1;
  v_max_fee numeric := 15;
  v_arrived_fee numeric := 15;
  v_elapsed_minutes numeric := 0;
  v_fee numeric := 0;
  v_pix_reversal_status text := null;
  v_next_payment_status text := null;
  v_beneficiary_driver_id uuid := null;
begin
  if _auth_user_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'unauthorized');
  end if;
  if _ride_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'invalid_ride_id');
  end if;

  select u.id into v_passenger_id
  from public.users u
  where u.auth_user_id = _auth_user_id and u.deleted_at is null
  limit 1;
  if v_passenger_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'passenger_profile_missing');
  end if;

  perform public.apois_lock_passenger_ride_financial_gate(v_passenger_id);

  select * into v_ride
  from public.rides r
  where r.id = _ride_id and r.passenger_id = v_passenger_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'ride_not_found', 'message', 'Corrida nÃ£o encontrada.');
  end if;

  if v_ride.status in ('finalizada','cancelada_passageiro','cancelada_motorista','expired') then
    return jsonb_build_object('ok', true, 'status', v_ride.status, 'cancellation_fee', coalesce(v_ride.cancellation_fee,0), 'message', 'A corrida jÃ¡ estÃ¡ encerrada.');
  end if;

  -- Regra oficial APOIS: depois de iniciar a viagem, cancelamento pelo passageiro nÃ£o existe.
  if v_ride.status = 'em_viagem' then
    return jsonb_build_object('ok', false, 'error_code', 'cancellation_not_allowed', 'status', v_ride.status, 'message', 'NÃ£o Ã© possÃ­vel cancelar depois que a corrida foi iniciada.');
  end if;

  if v_ride.status not in ('aguardando_pagamento','procurar_motorista','motorista_a_caminho','motorista_chegou','agendada') then
    return jsonb_build_object('ok', false, 'error_code', 'invalid_ride_status', 'status', v_ride.status);
  end if;

  if lower(coalesce(v_ride.payment_method,'')) = 'pix' and v_ride.payment_status = 'paid' then
    select p.status into v_pix_reversal_status
    from public.ride_pix_payments p
    where p.ride_id = v_ride.id
      and (v_ride.provider_payment_id is null or p.provider_payment_id = v_ride.provider_payment_id)
      and (v_ride.payment_provider is null or lower(p.provider) = lower(v_ride.payment_provider))
    order by p.attempt_number desc, p.updated_at desc
    limit 1;

    if coalesce(v_pix_reversal_status,'') not in ('refunded','cancelled') then
      return jsonb_build_object('ok', false, 'error_code', 'paid_pix_cancellation_policy_required', 'status', v_ride.status, 'message', 'O Pix precisa ser estornado ou cancelado no provedor antes de encerrar a corrida.');
    end if;
    v_next_payment_status := case when v_pix_reversal_status='refunded' then 'refunded' else 'failed' end;
  end if;

  select
    coalesce(max(case when key='ride.cancellation_free_minutes' then (value #>> '{}')::numeric end),2),
    coalesce(max(case when key='ride.cancellation_fee_base' then (value #>> '{}')::numeric end),5),
    coalesce(max(case when key='ride.cancellation_fee_per_km' then (value #>> '{}')::numeric end),1),
    coalesce(max(case when key='ride.cancellation_fee_max' then (value #>> '{}')::numeric end),15),
    coalesce(max(case when key='ride.cancellation_fee_arrived' then (value #>> '{}')::numeric end),15)
  into v_free_minutes, v_base_fee, v_per_km, v_max_fee, v_arrived_fee
  from public.app_settings
  where key in ('ride.cancellation_free_minutes','ride.cancellation_fee_base','ride.cancellation_fee_per_km','ride.cancellation_fee_max','ride.cancellation_fee_arrived');

  if v_ride.status = 'motorista_a_caminho' then
    v_elapsed_minutes := greatest(0, extract(epoch from (clock_timestamp() - coalesce(v_ride.accepted_at,v_ride.created_at))) / 60.0);
    if v_elapsed_minutes > v_free_minutes then
      v_fee := round(least(greatest(v_max_fee,0), greatest(v_base_fee,0) + greatest(v_per_km,0) * greatest(coalesce(v_ride.driver_approach_distance_km,0),0)), 2);
    end if;
  elsif v_ride.status = 'motorista_chegou' then
    v_fee := round(greatest(v_arrived_fee,0),2);
  end if;

  -- A dedicated pilot is a simulation, never a source of real passenger debt.
  if v_ride.navigation_pilot then v_fee := 0; end if;
  v_reason := left(trim(coalesce(_reason,'')),500);
  if v_reason = '' then v_reason := 'Cancelada pelo passageiro'; end if;
  v_beneficiary_driver_id := coalesce(v_ride.accepted_driver_id, v_ride.driver_id);

  update public.rides
  set status='cancelada_passageiro', cancelled_by='passenger', cancellation_reason=v_reason,
      cancellation_fee=v_fee, payment_status=coalesce(v_next_payment_status,payment_status),
      cancelled_at=clock_timestamp(), updated_at=clock_timestamp()
  where id=v_ride.id;

  if v_fee > 0 then
    insert into public.cancellation_fees(
      ride_id, passenger_id, amount, reason, status, is_paid, paid_at,
      beneficiary_driver_id, application_fee_cents, updated_at
    ) values (
      v_ride.id, v_passenger_id, v_fee, v_reason, 'pending', false, null,
      v_beneficiary_driver_id, 0, clock_timestamp()
    )
    on conflict (ride_id) where ride_id is not null do update
      set amount=excluded.amount,
          reason=excluded.reason,
          beneficiary_driver_id=excluded.beneficiary_driver_id,
          application_fee_cents=0,
          updated_at=excluded.updated_at
      where public.cancellation_fees.is_paid=false;

    insert into public.passenger_wallets(passenger_id,is_blocked,blocked_reason,updated_at)
    values(v_passenger_id,true,'HÃ¡ taxa de cancelamento pendente.',clock_timestamp())
    on conflict(passenger_id) do update
      set is_blocked=true, blocked_reason='HÃ¡ taxa de cancelamento pendente.', updated_at=excluded.updated_at;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'cancelada_passageiro',
    'cancellation_fee', v_fee,
    'driver_approach_distance_km', round(coalesce(v_ride.driver_approach_distance_km,0),3),
    'payment_status', coalesce(v_next_payment_status,v_ride.payment_status),
    'message', case when v_fee > 0 then format('Corrida cancelada. Foi aplicada uma taxa de R$ %s.', replace(to_char(v_fee,'FM999999990.00'),'.',',')) else 'Corrida cancelada sem taxa.' end
  );
end;
$function$;
