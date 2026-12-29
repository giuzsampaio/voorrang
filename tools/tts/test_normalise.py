import unittest

from normalise import LETTER_A, normalise


class NormaliseTest(unittest.TestCase):
    def check(self, source, expected):
        self.assertEqual(normalise(source), expected)

    def test_initialisms(self):
        self.check("The CBR exam.", "The C B R exam.")
        self.check("APK and ABS", f"{LETTER_A} P K and {LETTER_A} B S")
        self.check("ESC, RVV, WA", f"E S C, R V V, W {LETTER_A}")
        self.check("ADAS", "[ADAS](/ˈAdas/)")

    def test_numbers(self):
        self.check("Call 112.", "Call one one two.")
        self.check("0.5 or 1.6", "zero point five or one point six")
        self.check("3500 kilos", "three thousand five hundred kilos")
        self.check("3,500 kilos", "three thousand five hundred kilos")
        self.check("in 2023", "in twenty twenty-three")
        self.check("1st and 3rd", "first and third")
        self.check("10-15 metres", "ten to fifteen metres")

    def test_times(self):
        self.check("06:00", "six o'clock")
        self.check("14:00", "fourteen hundred")
        self.check("13:40 and 13:05", "thirteen forty and thirteen oh five")

    def test_roads_and_units(self):
        self.check("the A2", f"the {LETTER_A} two")
        self.check("N201", "N two hundred and one")
        self.check("50 km/h, 5 m, 2%", "fifty kilometres per hour, five metres, two per cent")

    def test_dutch(self):
        self.assertIn("[Sjoerd](/", normalise("Sjoerd waves."))
        self.assertIn("[erf](/", normalise("an erf, a verf"))
        self.assertNotIn("[verf]", normalise("an erf, a verf"))
        self.assertIn("[Haag](/", normalise("Den Haag"))

    def test_plain_text_untouched(self):
        self.check("You must give way.", "You must give way.")


if __name__ == "__main__":
    unittest.main()
