"""Disposable read-only search subprocess. Configuration is operator-owned.
One request over stdin, no personal query in command line or logs.
"""
import json,sys
from cnefe_readonly import checked_index,lookup
def main():
    if len(sys.argv)!=3:raise ValueError("configuration")
    path=checked_index(sys.argv[1],sys.argv[2])
    raw=sys.stdin.buffer.read(4097)
    if len(raw)>4096:raise ValueError("request bound")
    q=json.loads(raw)
    if not isinstance(q,dict) or set(q)!={"q","municipality","limit"}:raise ValueError("shape")
    result=lookup(path,q["q"],q["municipality"],q["limit"])
    data=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode()
    if len(data)>65536:raise ValueError("response bound")
    sys.stdout.buffer.write(data)
if __name__=="__main__":
    try:main()
    except Exception:sys.exit(1)
