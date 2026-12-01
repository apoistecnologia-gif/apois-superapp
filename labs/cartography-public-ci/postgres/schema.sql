-- Disposable PostgreSQL 17 homologation candidate. Do not apply to production.
-- Private schema; no Data API, client privileges, trip writes or extensions.
CREATE SCHEMA apois_cnefe_lab;
REVOKE ALL ON SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated;
CREATE TABLE apois_cnefe_lab.street (
 id text PRIMARY KEY CHECK (id ~ '^cnefe2022:street:[a-f0-9]{32}$'),
 municipality_code text NOT NULL CHECK (municipality_code IN ('2611101','2918407','2208007','2205003')),
 municipality text NOT NULL, uf text NOT NULL, label text NOT NULL CHECK (length(label) BETWEEN 1 AND 160),
 locality text NOT NULL CHECK (length(locality)<=160), postcode text NOT NULL CHECK (postcode ~ '^([0-9]{8})?$'),
 lat double precision NOT NULL CHECK (lat BETWEEN -18.6 AND -1),
 lng double precision NOT NULL CHECK (lng BETWEEN -46.8 AND -34.5),
 observations integer NOT NULL CHECK (observations>=5),
 source text NOT NULL CHECK (source='IBGE_CNEFE_2022'),
 label_key text NOT NULL, search_key text NOT NULL,
 search_vector tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig,search_key)) STORED,
 CHECK ((municipality_code,municipality,uf) IN (('2611101','Petrolina','PE'),('2918407','Juazeiro','BA'),('2208007','Picos','PI'),('2205003','Itainópolis','PI')))
);
CREATE INDEX street_scope_label ON apois_cnefe_lab.street(municipality_code,label_key);
CREATE INDEX street_scope_cep ON apois_cnefe_lab.street(municipality_code,postcode);
CREATE INDEX street_fts ON apois_cnefe_lab.street USING gin(search_vector);
CREATE TABLE apois_cnefe_lab.alias (
 municipality_code text NOT NULL CHECK (municipality_code IN ('2611101','2918407','2208007','2205003')),
 compact text COLLATE "C" NOT NULL CHECK (length(compact) BETWEEN 5 AND 60),
 kind text NOT NULL, label_key text NOT NULL, label text NOT NULL,
 PRIMARY KEY(municipality_code,compact,kind,label_key,label)
);
ALTER TABLE apois_cnefe_lab.street ENABLE ROW LEVEL SECURITY;
ALTER TABLE apois_cnefe_lab.alias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated;
CREATE FUNCTION apois_cnefe_lab.norm(v text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT trim(regexp_replace(translate(lower(normalize(v,NFD)),U&'\0300\0301\0302\0303\0304\0306\0307\0308\030A\030B\030C\0327\0328',''),'[[:space:]]+',' ','g'))
$$;
CREATE FUNCTION apois_cnefe_lab.one_edit(a text,b text) RETURNS integer LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE i int:=1; d int:=0; t text;
BEGIN
 IF a=b THEN RETURN 0; END IF;
 IF abs(length(a)-length(b))>1 THEN RETURN 2; END IF;
 IF length(a)=length(b) THEN
  FOR i IN 1..length(a) LOOP IF substr(a,i,1)<>substr(b,i,1) THEN d:=d+1; END IF; IF d>1 THEN RETURN 2; END IF; END LOOP;
  RETURN d;
 END IF;
 IF length(a)>length(b) THEN t:=a;a:=b;b:=t;END IF;
 WHILE i<=length(a) AND substr(a,i,1)=substr(b,i,1) LOOP i:=i+1;END LOOP;
 IF substr(a,i)=substr(b,i+1) THEN RETURN 1;END IF;RETURN 2;
END $$;
CREATE FUNCTION apois_cnefe_lab.lookup(p_query text,p_municipality text,p_limit integer DEFAULT 20)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,apois_cnefe_lab AS $$
DECLARE q text; q_alt text; parts text[]; ts text; street_kind text:=''; compact_name text; prefix text; alias_count int; best int; key_count int; keys text[]; selected_ids text[]; recovered boolean:=false;
BEGIN
 IF p_query IS NULL OR length(trim(p_query)) NOT BETWEEN 3 AND 120 OR p_query~'[[:cntrl:]]'
 OR p_municipality IS NULL OR p_municipality NOT IN ('2611101','2918407','2208007','2205003')
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN RETURN;END IF;
 q:=apois_cnefe_lab.norm(p_query);
 q:=regexp_replace(q,'^r[.]?[ ]+','rua ');
 q:=regexp_replace(q,'^av[.]?[ ]+','avenida ');
 q:=regexp_replace(q,'^rod[.]?[ ]+','rodovia ');
 q:=regexp_replace(q,'^(trav|tv)[.]?[ ]+','travessa ');
 q:=regexp_replace(q,'^al[.]?[ ]+','alameda ');
 IF q~'^[0-9]{5}-?[0-9]{3}$' THEN
  SELECT array_agg(id ORDER BY observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND postcode=replace(q,'-','') ORDER BY observations DESC,id LIMIT p_limit) s;
 ELSIF q~'[[:digit:]]' THEN
  -- Only official numeric street names. Never interpret a house number.
  IF q!~'^(rua|avenida|travessa|alameda|estrada|rodovia|praca|ladeira) [0-9]{1,4}( de [a-z]+( [a-z]+)*)?$' THEN RETURN;END IF;
  q_alt:=CASE WHEN q~'^[a-z]+ [0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) ([0-9])','\1 0\2')
   WHEN q~'^[a-z]+ 0[0-9]( |$)' THEN regexp_replace(q,'^([a-z]+) 0([0-9])','\1 \2') ELSE q END;
  SELECT array_agg(id ORDER BY exact DESC,alternate DESC,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,(label_key=q) AS exact,(label_key=q_alt) AS alternate FROM apois_cnefe_lab.street
   WHERE municipality_code=p_municipality AND (label_key IN (q,q_alt) OR label_key LIKE q||' ou %' OR label_key LIKE q_alt||' ou %')
   ORDER BY exact DESC,alternate DESC,observations DESC,id LIMIT p_limit) s;
 ELSE
  SELECT array_agg(w ORDER BY n) INTO parts FROM regexp_split_to_table(q,'[^[:alnum:]]+') WITH ORDINALITY t(w,n) WHERE w<>'';
  IF coalesce(cardinality(parts),0) NOT BETWEEN 1 AND 12 THEN RETURN; END IF;
  SELECT string_agg(quote_literal(w)||CASE WHEN n=cardinality(parts) THEN ':*' ELSE '' END,' & ' ORDER BY n) INTO ts FROM unnest(parts) WITH ORDINALITY t(w,n);
  SELECT array_agg(id ORDER BY exact DESC,rank DESC,observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations,(label_key=q) AS exact,ts_rank(search_vector,to_tsquery('simple',ts)) AS rank FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND search_vector@@to_tsquery('simple',ts) ORDER BY exact DESC,rank DESC,observations DESC,id LIMIT p_limit) s;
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
   SELECT array_agg(id ORDER BY observations DESC,id) INTO selected_ids FROM
   (SELECT id,observations FROM apois_cnefe_lab.street WHERE municipality_code=p_municipality AND label_key=ANY(keys) ORDER BY observations DESC,id LIMIT p_limit) s;
   recovered:=true;
  END IF;
 END IF;
 RETURN QUERY SELECT jsonb_build_object('id',s.id,'source',s.source,'kind','street_cluster','label',s.label,'municipality',s.municipality,'uf',s.uf,'locality',s.locality,'postcode',s.postcode,'lat',s.lat,'lng',s.lng,'precision','approximate_street_cluster_2022','match_type',CASE WHEN recovered THEN 'recovered_street_name' ELSE 'indexed_search' END,'candidate',true,'eligible_for_ride',false,'requires_confirmation',true)
 FROM unnest(selected_ids) WITH ORDINALITY x(id,ord) JOIN apois_cnefe_lab.street s ON s.id=x.id ORDER BY x.ord;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA apois_cnefe_lab FROM PUBLIC, anon, authenticated;
