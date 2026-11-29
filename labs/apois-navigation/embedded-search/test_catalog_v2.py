import pathlib,tempfile,unittest
from catalog_v2 import read_xml_v2,search_v2
class CandidateV2Test(unittest.TestCase):
    def read(self,xml):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/"test.osm";p.write_text(xml);return read_xml_v2(p)
    def test_poi_alias_address_way_and_unknown_city(self):
        rows=self.read("""<osm>
        <node id="1" lat="-9.4" lon="-40.5"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="alt_name" v="Hospital Central"/><tag k="addr:city" v="Petrolina"/></node>
        <node id="2" lat="-9.41" lon="-40.51"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="addr:city" v="Juazeiro"/></node>
        <node id="3" lat="-9.42" lon="-40.52"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/></node>
        <node id="4" lat="-9.43" lon="-40.53"/>
        <way id="5"><nd ref="1"/><nd ref="4"/><tag k="name" v="Mercado Teste"/><tag k="shop" v="supermarket"/><tag k="addr:street" v="Rua Teste"/><tag k="addr:housenumber" v="12"/><tag k="addr:city" v="Petrolina"/></way>
        <way id="6"><nd ref="1"/><nd ref="4"/><tag k="name" v="Rua Teste"/><tag k="highway" v="residential"/></way>
        <node id="7" lat="-9.42" lon="-40.52"><tag k="addr:street" v="Rua Teste"/><tag k="addr:housenumber" v="120"/></node>
        <node id="8" lat="-10" lon="-40.52"><tag k="name" v="Hospital Fora"/><tag k="amenity" v="hospital"/></node>
        </osm>""")
        self.assertEqual(len(search_v2(rows,"hospital teste")),3)
        self.assertEqual(len(search_v2(rows,"hospital teste",city="Petrolina")),1)
        self.assertEqual(len(search_v2(rows,"hospital teste",city="Juazeiro")),1)
        self.assertEqual(search_v2(rows,"hospital teste",city="Outra"),[])
        self.assertEqual(search_v2(rows,"Hospital Central")[0]["id"],"node:1:poi")
        self.assertEqual(search_v2(rows,"mercado teste")[0]["geometry"],"osm_way_vertex")
        self.assertEqual([r["number"] for r in search_v2(rows,"Rua Teste 12")],["12"])
        self.assertEqual([r["number"] for r in search_v2(rows,"Rua Teste 120")],["120"])
        self.assertEqual(search_v2(rows,"Rua Teste 1"),[])
        self.assertEqual(search_v2(rows,"Hospital Fora"),[])
        self.assertTrue(all(r["requires_confirmation"] for r in rows))
    def test_city_variants_are_explicit_and_no_cross_state_match(self):
        rows=self.read("""<osm>
        <node id="1" lat="-9.4" lon="-40.5"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="addr:city" v="Petrolina - PE"/></node>
        <node id="2" lat="-9.41" lon="-40.51"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="addr:city" v="Juazeiro - BA"/></node>
        <node id="3" lat="-9.42" lon="-40.52"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="addr:city" v="Juazeiro - CE"/></node>
        <node id="4" lat="-9.43" lon="-40.53"><tag k="name" v="Hospital Teste"/><tag k="amenity" v="hospital"/><tag k="addr:suburb" v="Petrolina"/></node>
        </osm>""")
        self.assertEqual([r["id"] for r in search_v2(rows,"Hospital Teste",city="Petrolina")],["node:1:poi"])
        self.assertEqual([r["id"] for r in search_v2(rows,"Hospital Teste",city="Juazeiro")],["node:2:poi"])
        self.assertEqual(search_v2(rows,"Hospital Teste",city="Juazeiro - CE"),[])
    def test_missing_way_geometry_fails(self):
        with self.assertRaises(ValueError):
            self.read('<osm><way id="1"><nd ref="9"/><tag k="name" v="Mercado Teste"/><tag k="shop" v="supermarket"/></way></osm>')
