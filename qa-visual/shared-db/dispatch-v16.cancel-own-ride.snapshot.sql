DO $$ BEGIN IF current_database()<>'apois_ride_lifecycle_qa' THEN RAISE EXCEPTION 'disposable only'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.cancel_own_ride(p_ride_id uuid)
 RETURNS TABLE(ok boolean, status text, cancellation_fee numeric, message text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_result jsonb;
begin
  v_result := public.service_cancel_passenger_ride(
    auth.uid(),
    p_ride_id,
    'Cancelada pelo passageiro'
  );

  return query
  select
    coalesce((v_result->>'ok')::boolean, false),
    coalesce(v_result->>'status', v_result->>'error_code', 'unknown'),
    coalesce((v_result->>'cancellation_fee')::numeric, 0),
    coalesce(v_result->>'message',
      case
        when coalesce((v_result->>'ok')::boolean, false) then 'Corrida cancelada.'
        else 'Não foi possível cancelar a corrida.'
      end
    );
end;
$function$;
