#!/usr/bin/env python3
"""Render a single atomic SQL candidate from verified public aggregate CSVs.
Never connects to a database. The generated SQL is deliberately not published."""
import csv, hashlib, json, pathlib, sys

src=pathlib.Path(__file__).resolve().parent
data=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
out.mkdir(mode=0o700,exist_ok=False)
def require(condition,message):
    if not condition: raise ValueError(message)
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def literal(value):
    require('\x00' not in value,'NUL in source')
    return "'"+value.replace("'","''")+"'"
def fragment(name):
    s=(src/name).read_text(encoding='utf-8')
    return '\n'.join(line for line in s.splitlines()
                     if line.strip() not in ('BEGIN;','COMMIT;')
                     and not line.startswith('\\echo '))
def emit_rows(handle, filename, table, columns, expected):
    with (data/filename).open(newline='',encoding='utf-8') as f:
        rows=list(csv.reader(f,strict=True))
    require(len(rows)==expected,'aggregate count mismatch')
    require(all(len(row)==len(columns) for row in rows),'aggregate width mismatch')
    for start in range(0,len(rows),300):
        batch=rows[start:start+300]
        handle.write('INSERT INTO apois_cnefe_lab.'+table+'('+','.join(columns)+') VALUES\n')
        handle.write(',\n'.join('('+','.join(map(literal,row))+')' for row in batch)+';\n')
sources=['schema.sql','service-rpc.sql','quota-rpc.sql','session-rpc.sql','revoke-unmetered-rpc.sql']
target=out/'migration-candidate.sql'
with target.open('x',encoding='utf-8',newline='\n') as f:
    f.write("-- HML CANDIDATE ONLY. Do not execute against production without separate approval.\nBEGIN;\nSET LOCAL standard_conforming_strings=on;\nSET LOCAL lock_timeout='5s';\nSET LOCAL statement_timeout='60s';\n")
    f.write(fragment('schema.sql')+'\n')
    emit_rows(f,'street.csv','street',['id','municipality_code','municipality','uf','label','locality','postcode','lat','lng','observations','source','label_key','search_key'],11112)
    emit_rows(f,'alias.csv','alias',['municipality_code','compact','kind','label_key','label'],4131)
    for name in sources[1:]:
        f.write(fragment(name)+'\n')
    f.write("""DO $verify$
BEGIN
 IF (SELECT count(*) FROM apois_cnefe_lab.street)<>11112 OR
 (SELECT count(*) FROM apois_cnefe_lab.alias)<>4131 THEN RAISE EXCEPTION 'incomplete index';END IF;
 IF has_schema_privilege('anon','apois_cnefe_lab','USAGE')
 OR has_schema_privilege('authenticated','apois_cnefe_lab','USAGE')
 OR has_function_privilege('authenticated','public.apois_cnefe_lab_search_quota_v1(uuid,text,text,integer)','EXECUTE')
 OR has_function_privilege('anon','public.apois_cnefe_lab_session_current_v1(uuid,uuid)','EXECUTE')
 OR has_function_privilege('service_role','public.apois_cnefe_lab_search_v1(text,text,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'unexpected grant';END IF;
END $verify$;
ANALYZE apois_cnefe_lab.street;
ANALYZE apois_cnefe_lab.alias;
COMMIT;
""")
manifest={"sql_sha256":digest(target),"sources":{name:digest(src/name) for name in sources},
          "aggregate_sha256":{name:digest(data/name) for name in ('street.csv','alias.csv')},
          "street_count":11112,"alias_count":4131,"sql_bytes":target.stat().st_size}
(out/'manifest.json').write_text(json.dumps(manifest,sort_keys=True,indent=2)+'\n',encoding='utf-8')
print("ATOMIC_CNEFE_MIGRATION_CANDIDATE_RENDERED")
