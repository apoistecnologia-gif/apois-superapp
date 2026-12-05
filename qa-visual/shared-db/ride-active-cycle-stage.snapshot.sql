DO $$ BEGIN IF current_database() <> 'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable database only'; END IF; END $$;
CREATE OR REPLACE FUNCTION private.enforce_driver_operational_stage_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_driver public.drivers%rowtype;
begin
  if new.status is not distinct from old.status or new.status not in ('motorista_a_caminho','motorista_chegou','em_viagem') then return new; end if;
  if new.driver_id is null then raise exception 'driver_required_for_ride_stage' using errcode='55000'; end if;
  select * into v_driver from public.drivers d where d.id=new.driver_id;
  if not found then raise exception 'driver_profile_missing' using errcode='55000'; end if;
  if v_driver.approval_status <> 'aprovado' then raise exception 'driver_not_approved' using errcode='55000'; end if;
  if v_driver.suspended_at is not null then raise exception 'driver_suspended' using errcode='55000'; end if;
  if not private.driver_subscription_allows_rides(v_driver.subscription_status) then raise exception 'driver_subscription_inactive' using errcode='55000'; end if;
  if v_driver.is_online is not true then raise exception 'driver_offline' using errcode='55000'; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.enforce_ride_state_machine()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_allowed boolean := false;
  v_marketplace boolean := coalesce(new.service_details->>'payment_flow','')
    in ('safe2pay_marketplace','mercadopago_marketplace');
begin
  if tg_op = 'INSERT' then
    if new.status not in ('agendada', 'aguardando_pagamento', 'procurar_motorista') then
      raise exception 'invalid_initial_ride_status:%', new.status using errcode = '23514';
    end if;
  elsif new.status is distinct from old.status then
    if old.status in ('finalizada', 'cancelada_passageiro', 'cancelada_motorista', 'expired') then
      raise exception 'terminal_ride_cannot_transition:%->%', old.status, new.status using errcode = '23514';
    end if;

    v_allowed := case old.status
      when 'agendada' then new.status in ('procurar_motorista', 'cancelada_passageiro', 'expired')
      when 'aguardando_pagamento' then new.status in ('procurar_motorista', 'motorista_a_caminho', 'cancelada_passageiro', 'expired')
      when 'procurar_motorista' then new.status in ('aguardando_pagamento', 'motorista_a_caminho', 'cancelada_passageiro', 'expired')
      when 'motorista_a_caminho' then new.status in ('motorista_chegou', 'procurar_motorista', 'cancelada_passageiro')
      when 'motorista_chegou' then new.status in ('em_viagem', 'procurar_motorista', 'cancelada_motorista')
      when 'em_viagem' then new.status = 'finalizada'
      else false
    end;

    if not v_allowed then
      raise exception 'invalid_ride_transition:%->%', old.status, new.status using errcode = '23514';
    end if;
  end if;

  if new.status = 'agendada' then
    if new.driver_id is not null or new.accepted_driver_id is not null then
      raise exception 'ride_stage_forbids_driver:%', new.status using errcode = '23514';
    end if;
  elsif new.status = 'aguardando_pagamento' then
    if v_marketplace then
      if new.driver_id is null
         or new.accepted_driver_id is distinct from new.driver_id
         or new.accepted_at is null
         or new.queued_after_ride_id is not null then
        raise exception 'marketplace_payment_wait_driver_metadata_inconsistent' using errcode = '23514';
      end if;
    elsif new.driver_id is not null or new.accepted_driver_id is not null then
      raise exception 'ride_stage_forbids_driver:%', new.status using errcode = '23514';
    end if;
  elsif new.status = 'procurar_motorista' then
    if new.driver_id is null then
      if new.accepted_driver_id is not null or new.queued_after_ride_id is not null then
        raise exception 'searching_ride_driver_metadata_inconsistent' using errcode = '23514';
      end if;
    else
      if new.accepted_driver_id is distinct from new.driver_id
         or new.queued_after_ride_id is null then
        raise exception 'queued_ride_driver_metadata_inconsistent' using errcode = '23514';
      end if;
    end if;
  elsif new.status = 'motorista_a_caminho' then
    if new.driver_id is null
       or new.accepted_driver_id is distinct from new.driver_id
       or new.accepted_at is null
       or new.queued_after_ride_id is not null then
      raise exception 'accepted_ride_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'motorista_chegou' then
    if new.driver_id is null
       or new.accepted_driver_id is distinct from new.driver_id
       or new.accepted_at is null
       or new.driver_arrived_at is null then
      raise exception 'arrived_ride_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'em_viagem' then
    if new.driver_id is null
       or new.accepted_driver_id is distinct from new.driver_id
       or new.accepted_at is null
       or new.driver_arrived_at is null
       or new.started_at is null then
      raise exception 'in_progress_ride_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'finalizada' then
    if new.driver_id is null
       or new.accepted_driver_id is distinct from new.driver_id
       or new.started_at is null
       or new.completed_at is null then
      raise exception 'completed_ride_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'cancelada_passageiro' then
    if new.cancelled_at is null or new.cancelled_by <> 'passenger' then
      raise exception 'passenger_cancel_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'cancelada_motorista' then
    if new.cancelled_at is null or new.cancelled_by <> 'driver' then
      raise exception 'driver_cancel_metadata_inconsistent' using errcode = '23514';
    end if;
  elsif new.status = 'expired' then
    if new.cancelled_at is null or new.cancelled_by <> 'system' then
      raise exception 'expired_ride_metadata_inconsistent' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$function$;
