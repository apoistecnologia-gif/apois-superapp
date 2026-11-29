"""Aggregate-only review of public CNEFE street coverage; no address rows exported."""
import collections,csv,hashlib,io,json,math,pathlib,re,sys,unicodedata,zipfile
CITIES={"2611101":"Petrolina","2918407":"Juazeiro"}
BASE="https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/"
FILES={"2611101":"26_PE/2611101_PETROLINA.zip","2918407":"29_BA/2918407_JUAZEIRO.zip"}
FIELDS={"COD_MUNICIPIO","NOM_SEGLOGR","NUM_ENDERECO","LATITUDE","LONGITUDE"}
SOURCE_PINS={"2611101":"0426bd37678cde46d5a9c24f01dab8037abd423d54d99f8abbb8770267f64684","2918407":"28e13cca9a58627f30ae6a72f3efa83723d57236a8da11e3cc4c9be1f4fa31b4"}
def positive_number(value):
    # A zero or missing-value sentinel is not evidence of a numbered property.
    v=(value or "").strip()
    return bool(re.fullmatch(r"[0-9]+",v) and len(v)<=12 and int(v)>0)

BOUNDS=(-40.8,-9.65,-40.2,-9.1)
def norm(s):
    return " ".join(re.findall(r"[a-z0-9]+","".join(c for c in unicodedata.normalize("NFKD",s.casefold()) if not unicodedata.combining(c))))
def digest(path):
    with path.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def inspect(path,code):
    source_digest=digest(path)
    if source_digest!=SOURCE_PINS[code]:raise ValueError("CNEFE source differs from reviewed snapshot")
    rows=valid=numbered=regional=zero_number=other_number=0
    street_counts=collections.Counter()
    regional_streets=collections.Counter()
    with zipfile.ZipFile(path) as z:
        members=[i for i in z.infolist() if i.filename.lower().endswith(".csv") and not i.is_dir()]
        if len(members)!=1 or members[0].file_size>150_000_000:raise ValueError("unexpected CNEFE archive")
        with z.open(members[0]) as raw,io.TextIOWrapper(raw,encoding="utf-8-sig",errors="strict",newline="") as f:
            reader=csv.DictReader(f,delimiter=";")
            if not FIELDS.issubset(reader.fieldnames or []):raise ValueError("unrecognized CNEFE field schema")
            for row in reader:
                if row["COD_MUNICIPIO"].strip()!=code:raise ValueError("municipality mismatch")
                rows+=1
                name=norm(row["NOM_SEGLOGR"] or "")
                if not name or name in {"sem nome","sem denominacao","nao informado","null","nan"}:continue
                street=norm(" ".join(row.get(k,"") or "" for k in ("NOM_TIPO_SEGLOGR","NOM_TITULO_SEGLOGR","NOM_SEGLOGR")))
                street_counts[street]+=1
                try:lat=float(row["LATITUDE"]);lon=float(row["LONGITUDE"])
                except (ValueError,TypeError):continue
                if not (math.isfinite(lat) and math.isfinite(lon) and -90<=lat<=90 and -180<=lon<=180):continue
                valid+=1
                if not (BOUNDS[0]<=lon<=BOUNDS[2] and BOUNDS[1]<=lat<=BOUNDS[3]):continue
                regional+=1;regional_streets[street]+=1
                number=(row["NUM_ENDERECO"] or "").strip()
                if positive_number(number):numbered+=1
                elif re.fullmatch(r"0+",number):zero_number+=1
                else:other_number+=1
    if not rows or not regional:raise ValueError("empty census coverage")
    return {"municipality":CITIES[code],"code":code,"source":BASE+FILES[code],"sourceSha256":source_digest,"rows":rows,
        "rowsWithStreetAndValidCoordinates":valid,"rowsWithNamedStreetInsideValeBounds":regional,
        "rowsWithPositiveNumericAddressInsideValeBounds":numbered,"rowsWithZeroNumberInsideValeBounds":zero_number,"rowsWithOtherNumberInsideValeBounds":other_number,"distinctNormalizedStreetLabelsMunicipality":len(street_counts),
        "distinctNormalizedStreetLabelsInsideValeBounds":len(regional_streets),
        "labelsWithAtLeastFiveRowsInsideValeBounds":sum(v>=5 for v in regional_streets.values())}
def main(pe,ba,out):
    report={"schema":1,"active":False,"operational":False,"source":"IBGE CNEFE Censo 2022",
        "municipalities":[inspect(pe,"2611101"),inspect(ba,"2918407")],
        "limits":"Source ZIP hashes pinned from previous aggregate audit. Positive integer house-number field is not proof of correctness. Counts are census records and normalized street labels, not unique buildings or validated pickup locations. No row, coordinate, household, name, establishment or exact address is exported. No source hashes independently pinned; no operational import, route or licensing approval."}
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print("APOIS_CNEFE_AGGREGATE_COVERAGE",json.dumps(report,ensure_ascii=False))
if __name__=="__main__":main(*map(pathlib.Path,sys.argv[1:]))
