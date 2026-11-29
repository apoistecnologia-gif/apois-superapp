import unittest
from cnefe_coverage import positive_number
class AddressNumberTest(unittest.TestCase):
    def test_positive_only(self):
        for value in ["1","42","00012"," 13 "]:self.assertTrue(positive_number(value),value)
        for value in ["","0","0000","S/N","SN","0.0","12A","-1","1/2","9999999999999",None]:self.assertFalse(positive_number(value),value)
