import unittest
from shapely.geometry import box
from municipal_evidence import assign
class MunicipalEvidenceTest(unittest.TestCase):
    def test_unique_interior_conflict_boundary_and_overlap(self):
        records=[("2611101","Petrolina","PE",box(0,0,1,1)),("2918407","Juazeiro","BA",box(1,0,2,1))]
        def row(lon,city=""):return {"lon":lon,"lat":.5,"city":city,"requires_confirmation":True}
        rows=assign([row(.5),row(1.5,"Petrolina"),row(1),row(3),row(.5,"Petrolina PE"),row(.5,"Recife")],records)
        self.assertEqual([x["municipalityStatus"] for x in rows],["ibge_polygon","conflict","unresolved","unresolved","ibge_polygon","conflict"])
        self.assertEqual(rows[0]["city"],"")
        self.assertEqual(rows[0]["municipality"]["code"],"2611101")
        self.assertEqual(rows[1]["city"],"Petrolina")
        self.assertTrue(all(x["requires_confirmation"] for x in rows))
        overlapping=records+[("2619999","Other","PE",box(.25,0,.75,1))]
        self.assertEqual(assign([row(.5)],overlapping)[0]["municipalityStatus"],"unresolved")
