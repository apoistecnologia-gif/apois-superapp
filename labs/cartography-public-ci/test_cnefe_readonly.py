import hashlib,pathlib,sqlite3,tempfile,unittest
from cnefe_street_candidate import SCHEMA,build,finish,FIELDS
from cnefe_readonly import checked_index,lookup
class ReadonlyTests(unittest.TestCase):
    def test_index_and_scope(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/"candidate.sqlite"
            with sqlite3.connect(p) as db:
                db.executescript(SCHEMA)
                rows=[]
                for i in range(6):
                    r=dict.fromkeys(FIELDS,"")
                    r.update(COD_MUNICIPIO="2611101",NOM_TIPO_SEGLOGR="RUA",NOM_SEGLOGR="EXEMPLO NORTE",DSC_LOCALIDADE="BAIRRO",CEP="12345678",LATITUDE=str(-9.401+i*.00015),LONGITUDE="-40.501",NV_GEO_COORD="1")
                    rows.append(r)
                build(db,"2611101",rows);finish(db)
            sha=hashlib.sha256(p.read_bytes()).hexdigest()
            verified=checked_index(p,sha)
            for q in ("Rua Exemplo Norte","Rua Exemplonorte","12345-678"):
                result=lookup(verified,q,"2611101")
                self.assertEqual(len(result),1)
                self.assertFalse(result[0]["eligible_for_ride"])
            self.assertEqual(lookup(verified,"Rua Exemplo Norte","2208007"),[])
            self.assertEqual(lookup(verified,"Rua Exemplo Norte 12","2611101"),[])
            for bad in ("bad",None,2611101):
                with self.assertRaises(ValueError):lookup(verified,"Rua Exemplo",bad)
            with self.assertRaises(ValueError):checked_index(p,"0"*64)
            link=pathlib.Path(d)/"link.sqlite";link.symlink_to(p)
            with self.assertRaises(ValueError):checked_index(link,sha)
            self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),sha)
if __name__=="__main__":unittest.main()
