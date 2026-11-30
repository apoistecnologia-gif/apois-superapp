#!/usr/bin/env python3
"""Concurrent quota reservations on disposable GitHub PostgreSQL, never hosted.
Use day quotas for deterministic contention tests even at a minute boundary."""
import concurrent.futures, os, subprocess, time, uuid

def sql(query):
    proc=subprocess.run(["psql","-X","-A","-t","-q","-v","ON_ERROR_STOP=1","-c",query],
                        capture_output=True,text=True,timeout=15,check=True)
    return proc.stdout.strip()

def require(condition,message):
    if not condition:
        raise RuntimeError(message)

require(os.environ.get("PGHOST")=="127.0.0.1" and os.environ.get("PGDATABASE")=="cnefe_lab",
        "disposable local database required")
require(sql("SELECT current_database()")=="cnefe_lab","database mismatch")
# Use synthetic, fixed UUIDs only. Never print queries or candidate data.
actors=[str(uuid.UUID(int=i+100)) for i in range(8)]
def reset(global_count,actor_count):
    sql("TRUNCATE apois_cnefe_lab.quota_global,apois_cnefe_lab.quota_actor;"
        "INSERT INTO apois_cnefe_lab.quota_global VALUES(true,date_trunc('minute',clock_timestamp()),"
        "(clock_timestamp() AT TIME ZONE 'UTC')::date,0,"+str(global_count)+");"
        "INSERT INTO apois_cnefe_lab.quota_actor SELECT a::uuid,date_trunc('minute',clock_timestamp()),"
        "(clock_timestamp() AT TIME ZONE 'UTC')::date,0,"+str(actor_count)+
        " FROM unnest(ARRAY["+",".join("'"+a+"'" for a in actors)+"]) a;")
def invoke(actor):
    # Only a synthetic actor from the fixed list can reach this statement.
    require(actor in actors,"actor mismatch")
    value=sql("SET ROLE service_role; SELECT public.apois_cnefe_lab_search_quota_v1('"+
              actor+"','Rua Exemplo','2611101',20)->>'allowed';")
    require(value in ("true","false"),"malformed quota response")
    return value=="true"
def exercise(items):
    started=time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        result=list(pool.map(invoke,items))
    return sum(result),round((time.monotonic()-started)*1000)

# Each phase is entirely within one UTC day. Retry in a fresh database run
# if the job crosses midnight, never silently report incorrect counts.
day=sql("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date")
reset(0,95)
accepted,ms=exercise([actors[0]]*32)
require(sql("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date")==day,"UTC day changed")
require(accepted==5,"actor daily limit exceeded or valid request lost")
require(sql("SELECT day_count FROM apois_cnefe_lab.quota_actor WHERE actor='"+actors[0]+"'")=="100","actor count mismatch")
require(sql("SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton")=="5","global count mismatch")
print(f"ACTOR_CONTENTION attempts=32 admitted={accepted} rejected={32-accepted} elapsed_ms={ms}")
reset(990,0)
accepted,ms=exercise([actors[i%len(actors)] for i in range(64)])
require(sql("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date")==day,"UTC day changed")
require(accepted==10,"global daily limit exceeded or valid request lost")
require(sql("SELECT day_count FROM apois_cnefe_lab.quota_global WHERE singleton")=="1000","global count mismatch")
require(sql("SELECT coalesce(sum(day_count),0) FROM apois_cnefe_lab.quota_actor")=="10","actor accounting mismatch")
print(f"GLOBAL_CONTENTION attempts=64 admitted={accepted} rejected={64-accepted} elapsed_ms={ms}")
print("POSTGRES_CNEFE_CONCURRENT_QUOTA_CONTRACT_OK")
