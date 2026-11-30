import sys,sqlite3
from cnefe_street_candidate import SCHEMA,build,finish,FIELDS
with sqlite3.connect(sys.argv[1]) as db:
    db.executescript(SCHEMA)
    for code,lat,lng in (("2611101",-9.4,-40.5),("2208007",-7.08,-41.46)):
        rows=[]
        for i in range(6):
            r=dict.fromkeys(FIELDS,"")
            r.update(COD_MUNICIPIO=code,NOM_TIPO_SEGLOGR="RUA",NOM_SEGLOGR="EXEMPLO NORTE",DSC_LOCALIDADE="BAIRRO EXEMPLO",CEP="12345678",LATITUDE=str(lat+i*.00015),LONGITUDE=str(lng),NV_GEO_COORD="1")
            rows.append(r)
        build(db,code,rows)
    finish(db)
