"""Read-only candidate for CNEFE street suggestions. No HTTP listener or deployment.
The caller supplies the verified artifact path and must authenticate the user.
"""
import hashlib, pathlib, re, sqlite3, time, unicodedata
from cnefe_street_candidate import CITIES, search

def checked_index(path,sha256):
    p=pathlib.Path(path)
    if not re.fullmatch(r"[a-f0-9]{64}",sha256) or p.is_symlink() or not p.is_file():
        raise ValueError("invalid index artifact")
    with p.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=sha256:
            raise ValueError("index digest mismatch")
    with sqlite3.connect(p.resolve().as_uri()+"?mode=ro&immutable=1",uri=True) as db:
        if db.execute("PRAGMA quick_check").fetchone()!=("ok",):
            raise ValueError("index integrity")
        tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"street","street_alias","fts"}<=tables:
            raise ValueError("index schema")
    return p.resolve()

def lookup(path,q,municipality,limit=20):
    if not isinstance(q,str) or not 3<=len(q.strip())<=120 or any(unicodedata.category(c).startswith("C") for c in q):
        raise ValueError("invalid query")
    if not isinstance(municipality,str) or municipality not in CITIES or type(limit)!=int or not 1<=limit<=20:
        raise ValueError("invalid scope")
    if any(c.isdigit() for c in q) and not re.fullmatch(r"\d{5}-?\d{3}",q.strip()):
        return []
    with sqlite3.connect(path.as_uri()+"?mode=ro&immutable=1",uri=True) as db:
        db.execute("PRAGMA query_only=ON")
        deadline=time.monotonic()+1.5
        db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
        rows=search(db,q,limit,municipality=municipality)
        if any(r["municipality"]!=CITIES[municipality][1] or r["eligible_for_ride"] is not False or r["requires_confirmation"] is not True for r in rows):
            raise ValueError("invalid candidate")
        return rows
