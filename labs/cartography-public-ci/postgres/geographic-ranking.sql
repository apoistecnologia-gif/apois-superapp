-- Isolated candidate. Requires schema.sql. Do not install in production before CI and quota transport review.
-- No client grants; no storage of the reference coordinate; no route eligibility.
CREATE FUNCTION apois_cnefe_lab.coarse_distance(a double precision,b double precision,c double precision,d double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT 12742000*asin(sqrt(least(1.0,greatest(0.0,power(sin(radians((a-c)/2)),2)+cos(radians(c))*cos(radians(a))*power(sin(radians((b-d)/2)),2)))))
$$;
CREATE FUNCTION apois_cnefe_lab.lookup_geographic(p_query text,p_municipality text,p_limit integer,p_bias_lat double precision,p_bias_lng double precision)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,apois_cnefe_lab AS $$
DECLARE q text; q_alt text; parts text[]; ts text; street_kind text:=''; compact_name text; prefix text; alias_count int; best int; key_count int; keys text[]; selected_ids text[]; recovered boolean:=false;
BEGIN
 IF p_query IS NULL OR length(trim(p_query)) NOT BETWEEN 3 AND 120 OR p_query~'[[:cntrl:]]'
 OR p_municipality IS NULL OR p_municipality NOT IN ('2611101','2918407','2208007','2205003')
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN RETURN;END IF;
 IF (p_bias_lat IS NULL)<>(p_bias_lng IS NULL) OR (p_bias_lat IS NOT NULL AND NOT (p_bias_lat BETWEEN -18.6 AND -1 AND p_bias_lng BETWEEN -46.8 AND -34.5)) THEN RETURN;END IF;
 -- The caller supplies a coarse, optional map reference, never an authorization input.
 p_bias_lat:=round(p_bias_lat::numeric,2)::double precision;
 p_bias_lng:=round(p_bias_lng::numeric,2)::double precision;
 q:=apois_cnefe_lab.norm(p_query);
 q:=regexp_replace(q,'^r[.]?[ ]+','rua ');
 q:=regexp_replace(q,'^av[.]?[ ]+','avenida ');
 q:=regexp_replace(q,'^rod[.]?[ ]+','rodovia ');
 q:=regexp_replace(q,'^(trav|tv)[.]?[ ]+','travessa ');
 q:=regexp_replace(q,'^al[.]?[ ]+','alameda ');
 IF q~'^(rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|pça|ladeira)[.]?
  SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND postcode=replace(q,'-','') ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSIF q~'[[:digit:]]' THEN
  -- Only official numeric street names. Never interpret a house number.
  IF q!~'^(rua|avenida|travessa|alameda|estrada|rodovia|praca|ladeira) [0-9]{1,4}( de [a-z]+( [a-z]+)*)?$' THEN RETURN;END IF;
  q_alt:=CASE WHEN q~'^[a-z]+ [0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) ([0-9])','\1 0\2')
   WHEN q~'^[a-z]+ 0[0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) 0([0-9])','\1 \2') ELSE q END;
  SELECT array_agg(id ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(label_key=q_alt) AS alternate FROM apois_cnefe_lab.street
   WHERE municipality_code=p_municipality AND (label_key IN (q,q_alt) OR label_key LIKE q||' ou %' OR label_key LIKE q_alt||' ou %')
   ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSE
  SELECT array_agg(w ORDER BY n) INTO parts FROM regexp_split_to_table(q,'[^[:alnum:]]+') WITH ORDINALITY t(w,n) WHERE w<>'';
  IF coalesce(cardinality(parts),0) NOT BETWEEN 1 AND 12 THEN RETURN; END IF;
  SELECT string_agg(quote_literal(w)||CASE WHEN n=cardinality(parts) THEN ':*' ELSE '' END,' & ' ORDER BY n) INTO ts FROM unnest(parts) WITH ORDINALITY t(w,n);
  SELECT array_agg(id ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(left(label_key,length(q)+1)=q||' ') AS prefix_match,ts_rank(search_vector,to_tsquery('simple',ts)) AS rank FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND search_vector@@to_tsquery('simple',ts) ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id LIMIT p_limit) s;
  IF coalesce(cardinality(selected_ids),0)=0 THEN
   parts:=regexp_split_to_array(q,' ');
   IF parts[1] IN ('rua','avenida','rodovia','travessa','alameda','praca','estrada','ladeira') THEN street_kind:=parts[1];parts:=parts[2:cardinality(parts)]; END IF;
   IF coalesce(cardinality(parts),0)=0 OR EXISTS(SELECT 1 FROM unnest(parts) w WHERE w!~'^[[:alpha:]]+$') THEN RETURN;END IF;
   compact_name:=array_to_string(parts,'');
   IF length(compact_name) NOT BETWEEN 5 AND 60 THEN RETURN;END IF;
   prefix:=left(compact_name,2);
   SELECT count(*) INTO alias_count FROM (SELECT 1 FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) LIMIT 129) s;
   IF alias_count>128 OR alias_count=0 THEN RETURN;END IF;
   WITH candidates AS (SELECT a.label_key,apois_cnefe_lab.one_edit(compact_name,a.compact) d FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind))
   SELECT min(d) INTO best FROM candidates;
   IF best IS NULL OR best>1 THEN RETURN;END IF;
   SELECT count(DISTINCT a.label_key),array_agg(DISTINCT a.label_key) INTO key_count,keys FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) AND apois_cnefe_lab.one_edit(compact_name,a.compact)=best;
   IF key_count<>1 THEN RETURN;END IF;
   SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND label_key=ANY(keys) ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
   recovered:=true;
  END IF;
 END IF;
 RETURN QUERY SELECT jsonb_build_object('id',s.id,'source',s.source,'kind','street_cluster','label',s.label,'municipality',s.municipality,'uf',s.uf,'locality',s.locality,'postcode',s.postcode,'lat',s.lat,'lng',s.lng,'precision','approximate_street_cluster_2022','match_type',CASE WHEN recovered THEN 'recovered_street_name' ELSE 'indexed_search' END,'candidate',true,'eligible_for_ride',false,'requires_confirmation',true)
 FROM unnest(selected_ids) WITH ORDINALITY x(id,ord) JOIN apois_cnefe_lab.street s ON s.id=x.id ORDER BY x.ord;
END $$;
 THEN RETURN;END IF;
 IF q~'^[0-9]{5}-?[0-9]{3}
  SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND postcode=replace(q,'-','') ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSIF q~'[[:digit:]]' THEN
  -- Only official numeric street names. Never interpret a house number.
  IF q!~'^(rua|avenida|travessa|alameda|estrada|rodovia|praca|ladeira) [0-9]{1,4}( de [a-z]+( [a-z]+)*)?$' THEN RETURN;END IF;
  q_alt:=CASE WHEN q~'^[a-z]+ [0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) ([0-9])','\1 0\2')
   WHEN q~'^[a-z]+ 0[0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) 0([0-9])','\1 \2') ELSE q END;
  SELECT array_agg(id ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(label_key=q_alt) AS alternate FROM apois_cnefe_lab.street
   WHERE municipality_code=p_municipality AND (label_key IN (q,q_alt) OR label_key LIKE q||' ou %' OR label_key LIKE q_alt||' ou %')
   ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSE
  SELECT array_agg(w ORDER BY n) INTO parts FROM regexp_split_to_table(q,'[^[:alnum:]]+') WITH ORDINALITY t(w,n) WHERE w<>'';
  IF coalesce(cardinality(parts),0) NOT BETWEEN 1 AND 12 THEN RETURN; END IF;
  SELECT string_agg(quote_literal(w)||CASE WHEN n=cardinality(parts) THEN ':*' ELSE '' END,' & ' ORDER BY n) INTO ts FROM unnest(parts) WITH ORDINALITY t(w,n);
  SELECT array_agg(id ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(left(label_key,length(q)+1)=q||' ') AS prefix_match,ts_rank(search_vector,to_tsquery('simple',ts)) AS rank FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND search_vector@@to_tsquery('simple',ts) ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id LIMIT p_limit) s;
  IF coalesce(cardinality(selected_ids),0)=0 THEN
   parts:=regexp_split_to_array(q,' ');
   IF parts[1] IN ('rua','avenida','rodovia','travessa','alameda','praca','estrada','ladeira') THEN street_kind:=parts[1];parts:=parts[2:cardinality(parts)]; END IF;
   IF coalesce(cardinality(parts),0)=0 OR EXISTS(SELECT 1 FROM unnest(parts) w WHERE w!~'^[[:alpha:]]+$') THEN RETURN;END IF;
   compact_name:=array_to_string(parts,'');
   IF length(compact_name) NOT BETWEEN 5 AND 60 THEN RETURN;END IF;
   prefix:=left(compact_name,2);
   SELECT count(*) INTO alias_count FROM (SELECT 1 FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) LIMIT 129) s;
   IF alias_count>128 OR alias_count=0 THEN RETURN;END IF;
   WITH candidates AS (SELECT a.label_key,apois_cnefe_lab.one_edit(compact_name,a.compact) d FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind))
   SELECT min(d) INTO best FROM candidates;
   IF best IS NULL OR best>1 THEN RETURN;END IF;
   SELECT count(DISTINCT a.label_key),array_agg(DISTINCT a.label_key) INTO key_count,keys FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) AND apois_cnefe_lab.one_edit(compact_name,a.compact)=best;
   IF key_count<>1 THEN RETURN;END IF;
   SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND label_key=ANY(keys) ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
   recovered:=true;
  END IF;
 END IF;
 RETURN QUERY SELECT jsonb_build_object('id',s.id,'source',s.source,'kind','street_cluster','label',s.label,'municipality',s.municipality,'uf',s.uf,'locality',s.locality,'postcode',s.postcode,'lat',s.lat,'lng',s.lng,'precision','approximate_street_cluster_2022','match_type',CASE WHEN recovered THEN 'recovered_street_name' ELSE 'indexed_search' END,'candidate',true,'eligible_for_ride',false,'requires_confirmation',true)
 FROM unnest(selected_ids) WITH ORDINALITY x(id,ord) JOIN apois_cnefe_lab.street s ON s.id=x.id ORDER BY x.ord;
END $$;
 THEN
  SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND postcode=replace(q,'-','') ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSIF q~'[[:digit:]]' THEN
  -- Only official numeric street names. Never interpret a house number.
  IF q!~'^(rua|avenida|travessa|alameda|estrada|rodovia|praca|ladeira) [0-9]{1,4}( de [a-z]+( [a-z]+)*)?$' THEN RETURN;END IF;
  q_alt:=CASE WHEN q~'^[a-z]+ [0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) ([0-9])','\1 0\2')
   WHEN q~'^[a-z]+ 0[0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) 0([0-9])','\1 \2') ELSE q END;
  SELECT array_agg(id ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(label_key=q_alt) AS alternate FROM apois_cnefe_lab.street
   WHERE municipality_code=p_municipality AND (label_key IN (q,q_alt) OR label_key LIKE q||' ou %' OR label_key LIKE q_alt||' ou %')
   ORDER BY exact DESC,alternate DESC,proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
 ELSE
  SELECT array_agg(w ORDER BY n) INTO parts FROM regexp_split_to_table(q,'[^[:alnum:]]+') WITH ORDINALITY t(w,n) WHERE w<>'';
  IF coalesce(cardinality(parts),0) NOT BETWEEN 1 AND 12 THEN RETURN; END IF;
  SELECT string_agg(quote_literal(w)||CASE WHEN n=cardinality(parts) THEN ':*' ELSE '' END,' & ' ORDER BY n) INTO ts FROM unnest(parts) WITH ORDINALITY t(w,n);
  SELECT array_agg(id ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity,(label_key=q) AS exact,(left(label_key,length(q)+1)=q||' ') AS prefix_match,ts_rank(search_vector,to_tsquery('simple',ts)) AS rank FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND search_vector@@to_tsquery('simple',ts) ORDER BY exact DESC,prefix_match DESC,proximity ASC NULLS LAST,rank DESC,observations DESC,id LIMIT p_limit) s;
  IF coalesce(cardinality(selected_ids),0)=0 THEN
   parts:=regexp_split_to_array(q,' ');
   IF parts[1] IN ('rua','avenida','rodovia','travessa','alameda','praca','estrada','ladeira') THEN street_kind:=parts[1];parts:=parts[2:cardinality(parts)]; END IF;
   IF coalesce(cardinality(parts),0)=0 OR EXISTS(SELECT 1 FROM unnest(parts) w WHERE w!~'^[[:alpha:]]+$') THEN RETURN;END IF;
   compact_name:=array_to_string(parts,'');
   IF length(compact_name) NOT BETWEEN 5 AND 60 THEN RETURN;END IF;
   prefix:=left(compact_name,2);
   SELECT count(*) INTO alias_count FROM (SELECT 1 FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) LIMIT 129) s;
   IF alias_count>128 OR alias_count=0 THEN RETURN;END IF;
   WITH candidates AS (SELECT a.label_key,apois_cnefe_lab.one_edit(compact_name,a.compact) d FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind))
   SELECT min(d) INTO best FROM candidates;
   IF best IS NULL OR best>1 THEN RETURN;END IF;
   SELECT count(DISTINCT a.label_key),array_agg(DISTINCT a.label_key) INTO key_count,keys FROM apois_cnefe_lab.alias a WHERE a.municipality_code=p_municipality AND a.compact LIKE prefix||'%' AND length(a.compact) BETWEEN length(compact_name)-1 AND length(compact_name)+1 AND (street_kind='' OR a.kind=street_kind) AND apois_cnefe_lab.one_edit(compact_name,a.compact)=best;
   IF key_count<>1 THEN RETURN;END IF;
   SELECT array_agg(id ORDER BY proximity ASC NULLS LAST,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,apois_cnefe_lab.coarse_distance(lat,lng,p_bias_lat,p_bias_lng) AS proximity FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND label_key=ANY(keys) ORDER BY proximity ASC NULLS LAST,observations DESC,id LIMIT p_limit) s;
   recovered:=true;
  END IF;
 END IF;
 RETURN QUERY SELECT jsonb_build_object('id',s.id,'source',s.source,'kind','street_cluster','label',s.label,'municipality',s.municipality,'uf',s.uf,'locality',s.locality,'postcode',s.postcode,'lat',s.lat,'lng',s.lng,'precision','approximate_street_cluster_2022','match_type',CASE WHEN recovered THEN 'recovered_street_name' ELSE 'indexed_search' END,'candidate',true,'eligible_for_ride',false,'requires_confirmation',true)
 FROM unnest(selected_ids) WITH ORDINALITY x(id,ord) JOIN apois_cnefe_lab.street s ON s.id=x.id ORDER BY x.ord;
END $$;
REVOKE ALL ON FUNCTION apois_cnefe_lab.coarse_distance(double precision,double precision,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION apois_cnefe_lab.lookup_geographic(text,text,integer,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
