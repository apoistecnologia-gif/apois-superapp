-- Disposable CI database only; never execute in production.
CREATE TEMP TABLE samples(sample_id bigint GENERATED ALWAYS AS IDENTITY,municipality_code text,mode text,q text,expected text);
\copy samples(municipality_code,mode,q,expected) FROM 'samples.csv' WITH (FORMAT csv)
DO $check$
BEGIN
 IF has_schema_privilege('anon','apois_cnefe_lab','USAGE') OR has_schema_privilege('authenticated','apois_cnefe_lab','USAGE')
 OR has_table_privilege('authenticated','apois_cnefe_lab.street','SELECT')
 OR has_function_privilege('authenticated','apois_cnefe_lab.lookup(text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'client access exposed';END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo 12','2611101',20)) OR EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo','unknown',20)) OR EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo','2611101',21)) THEN RAISE EXCEPTION 'invalid input accepted';END IF;
 IF NOT EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Avenida 3','2611101',20)) THEN RAISE EXCEPTION 'numeric street missing';END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Avenida 3','2611101',20) r WHERE r->>'label' NOT IN ('AVENIDA 03','AVENIDA 3','AVENIDA 3 OU AVENIDA DO PETROLEO') OR r->>'municipality'<>'Petrolina' OR r->>'eligible_for_ride'<>'false' OR r->>'requires_confirmation'<>'true') THEN RAISE EXCEPTION 'unsafe numeric street';END IF;
 IF NOT EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Av. 7 de Setembro','2611101',20)) OR EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Avenida 7 de Setembro 12','2611101',20)) THEN RAISE EXCEPTION 'numeric street / house distinction';END IF;
 IF (SELECT count(*) FROM apois_cnefe_lab.street)<>11112 THEN RAISE EXCEPTION 'unexpected aggregate count';END IF;
 IF NOT EXISTS(SELECT 1 FROM apois_cnefe_lab.alias WHERE kind='') THEN RAISE EXCEPTION 'empty street type lost';END IF;
 IF (SELECT count(*) FROM samples)<>1200 THEN RAISE EXCEPTION 'sample incomplete';END IF;
END $check$;
\timing on
CREATE TEMP TABLE all_candidates AS
SELECT s.sample_id,s.municipality_code,r.item,r.ord
FROM samples s CROSS JOIN LATERAL apois_cnefe_lab.lookup(s.q,s.municipality_code,20) WITH ORDINALITY AS r(item,ord);
\timing off
DO $check$
BEGIN
 IF EXISTS(SELECT 1 FROM all_candidates WHERE
 item->>'municipality' IS DISTINCT FROM CASE municipality_code WHEN '2611101' THEN 'Petrolina' WHEN '2918407' THEN 'Juazeiro' WHEN '2208007' THEN 'Picos' WHEN '2205003' THEN 'Itainópolis' END
 OR item->>'eligible_for_ride' IS DISTINCT FROM 'false' OR item->>'requires_confirmation' IS DISTINCT FROM 'true'
 OR item->>'source' IS DISTINCT FROM 'IBGE_CNEFE_2022' OR item->>'precision' IS DISTINCT FROM 'approximate_street_cluster_2022'
 OR coalesce(item->>'id','') !~ '^cnefe2022:street:[a-f0-9]{32}$') THEN RAISE EXCEPTION 'unsafe result'; END IF;
END $check$;
SELECT count(*) AS validated_candidates FROM all_candidates;
CREATE TEMP TABLE measured AS
SELECT s.municipality_code,s.mode,s.expected,c.item AS first_result
FROM samples s LEFT JOIN all_candidates c ON c.sample_id=s.sample_id AND c.ord=1;
SELECT municipality_code,mode,count(*) AS tested,count(*) FILTER(WHERE apois_cnefe_lab.norm(first_result->>'label')=expected) AS recovered FROM measured GROUP BY 1,2 ORDER BY 1,2;
SELECT pg_total_relation_size('apois_cnefe_lab.street')+pg_total_relation_size('apois_cnefe_lab.alias') AS postgres_index_bytes;
DO $check$
BEGIN
 IF (SELECT count(*) FROM measured WHERE mode='exact')<>400 THEN RAISE EXCEPTION 'sample incomplete';END IF;
 IF EXISTS(SELECT 1 FROM measured WHERE mode='exact' AND apois_cnefe_lab.norm(first_result->>'label') IS DISTINCT FROM expected) THEN RAISE EXCEPTION 'exact ranking regression';END IF;
END $check$;
\echo POSTGRES_CNEFE_REAL_DATA_PRIVATE_SCHEMA_CONTRACT_OK
