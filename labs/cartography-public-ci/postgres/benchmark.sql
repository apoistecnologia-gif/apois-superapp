-- Executed ONLY against disposable CI database.
CREATE TEMP TABLE samples(municipality_code text,mode text,q text,expected text);
\copy samples FROM 'samples.csv' WITH (FORMAT csv)
DO $$
BEGIN
 IF has_schema_privilege('anon','apois_cnefe_lab','USAGE') OR has_schema_privilege('authenticated','apois_cnefe_lab','USAGE')
 OR has_table_privilege('authenticated','apois_cnefe_lab.street','SELECT')
 OR has_function_privilege('authenticated','apois_cnefe_lab.lookup(text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'client access exposed';END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo 12','2611101',20)) OR EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo','unknown',20)) OR EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup('Rua Exemplo','2611101',21)) THEN RAISE EXCEPTION 'invalid input accepted';END IF;
END $$;
CREATE TEMP TABLE measured AS
SELECT s.municipality_code,s.mode,s.expected,(SELECT r FROM apois_cnefe_lab.lookup(s.q,s.municipality_code,20) r LIMIT 1) AS first_result
FROM samples s;
DO $$
BEGIN
 IF (SELECT count(*) FROM measured WHERE mode='exact')<>400 THEN RAISE EXCEPTION 'sample incomplete';END IF;
 IF EXISTS(SELECT 1 FROM measured WHERE first_result IS NOT NULL AND (first_result->>'eligible_for_ride'<>'false' OR first_result->>'requires_confirmation'<>'true' OR first_result->>'municipality'<>CASE municipality_code WHEN '2611101' THEN 'Petrolina' WHEN '2918407' THEN 'Juazeiro' WHEN '2208007' THEN 'Picos' WHEN '2205003' THEN 'Itainópolis' END)) THEN RAISE EXCEPTION 'unsafe candidate';END IF;
END $$;
SELECT municipality_code,mode,count(*) AS tested,count(*) FILTER(WHERE apois_cnefe_lab.norm(first_result->>'label')=expected) AS recovered FROM measured GROUP BY 1,2 ORDER BY 1,2;
SELECT pg_total_relation_size('apois_cnefe_lab.street')+pg_total_relation_size('apois_cnefe_lab.alias') AS postgres_index_bytes;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM measured WHERE mode='exact' AND apois_cnefe_lab.norm(first_result->>'label') IS DISTINCT FROM expected) THEN RAISE EXCEPTION 'exact ranking regression';END IF;END $$;
\echo POSTGRES_CNEFE_REAL_DATA_PRIVATE_SCHEMA_CONTRACT_OK
