"""Export only the already aggregated public street clusters to temporary CSV.
No source address records, credentials, logs or published artifacts."""
import csv,pathlib,sqlite3,sys
from cnefe_street_candidate import compact_alias,norm,CITIES
dbpath=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2])
with sqlite3.connect(dbpath.resolve().as_uri()+"?mode=ro&immutable=1",uri=True) as db:
    with (out/"street.csv").open("w",newline="",encoding="utf-8") as f:
        w=csv.writer(f,quoting=csv.QUOTE_ALL)
        for r in db.execute("select * from street order by id"):
            w.writerow([*r,norm(r[4]),norm(" ".join((r[4],r[5],r[2],r[3],r[6])))])
    with (out/"alias.csv").open("w",newline="",encoding="utf-8") as f:
        csv.writer(f,quoting=csv.QUOTE_ALL).writerows(db.execute("select municipality_code,compact,kind,label_key,label from street_alias order by municipality_code,compact,kind,label_key,label"))
    with (out/"samples.csv").open("w",newline="",encoding="utf-8") as f:
        w=csv.writer(f,quoting=csv.QUOTE_ALL)
        for code in CITIES:
            labels=[r[0] for r in db.execute("select distinct label from street where municipality_code=? order by label",(code,))]
            eligible=[v for v in labels if compact_alias(v)[1] and len(norm(v).split())>=3]
            for label in eligible[::max(1,len(eligible)//100)][:100]:
                kind,compact=compact_alias(label)
                for mode,q in (("exact",label),("joined",kind+" "+compact),("one_edit",kind+" "+compact[:-1])):
                    w.writerow([code,mode,q,norm(label)])
