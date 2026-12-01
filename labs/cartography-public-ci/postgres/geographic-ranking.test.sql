-- Disposable fixture only. Run after schema.sql and geographic-ranking.sql.
BEGIN;
INSERT INTO apois_cnefe_lab.street(id,municipality_code,municipality,uf,label,locality,postcode,lat,lng,observations,source,label_key,search_key) VALUES
('cnefe2022:street:00000000000000000000000000000001','2611101','Petrolina','PE','RUA EXEMPLO','DISTRITO','56300000',-9.10,-40.50,100,'IBGE_CNEFE_2022','rua exemplo','rua exemplo'),
('cnefe2022:street:00000000000000000000000000000002','2611101','Petrolina','PE','RUA EXEMPLO','CENTRO','56300000',-9.39,-40.50,5,'IBGE_CNEFE_2022','rua exemplo','rua exemplo'),
('cnefe2022:street:00000000000000000000000000000003','2611101','Petrolina','PE','RUA EXEMPLO NOVO','CENTRO','56300000',-9.38,-40.50,50,'IBGE_CNEFE_2022','rua exemplo novo','rua exemplo novo'),
('cnefe2022:street:00000000000000000000000000000004','2918407','Juazeiro','BA','RUA EXEMPLO','CENTRO','56300000',-9.39,-40.50,500,'IBGE_CNEFE_2022','rua exemplo','rua exemplo');
DO $$
DECLARE r jsonb;
BEGIN
 SELECT x INTO r FROM apois_cnefe_lab.lookup_geographic('Rua Exemplo','2611101',1,-9.38,-40.50) x;
 IF r->>'locality' IS DISTINCT FROM 'CENTRO' OR r->>'label' IS DISTINCT FROM 'RUA EXEMPLO' OR r->>'municipality' IS DISTINCT FROM 'Petrolina' OR r->>'eligible_for_ride' IS DISTINCT FROM 'false' OR r->>'requires_confirmation' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'near exact candidate failed'; END IF;
 SELECT x INTO r FROM apois_cnefe_lab.lookup_geographic('Rua Exemplo','2611101',1,NULL,NULL) x;
 IF r->>'locality' IS DISTINCT FROM 'DISTRITO' THEN RAISE EXCEPTION 'no bias ordering changed'; END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup_geographic('Rua','2611101',20,-9.39,-40.50)) THEN RAISE EXCEPTION 'generic query accepted'; END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup_geographic('Rua Exemplo','2611101',20,-9.39,NULL)) THEN RAISE EXCEPTION 'partial bias accepted'; END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup_geographic('Rua Exemplo 42','2611101',20,-9.39,-40.50)) THEN RAISE EXCEPTION 'house number accepted'; END IF;
 IF EXISTS(SELECT 1 FROM apois_cnefe_lab.lookup_geographic('Rua Exemplo','2611101',20,'NaN',-40.50)) THEN RAISE EXCEPTION 'invalid bias accepted'; END IF;
 IF has_function_privilege('authenticated','apois_cnefe_lab.lookup_geographic(text,text,integer,double precision,double precision)','EXECUTE') OR has_function_privilege('anon','apois_cnefe_lab.lookup_geographic(text,text,integer,double precision,double precision)','EXECUTE') OR has_function_privilege('service_role','apois_cnefe_lab.lookup_geographic(text,text,integer,double precision,double precision)','EXECUTE') THEN RAISE EXCEPTION 'unmetered function exposed'; END IF;
END $$;
ROLLBACK;
