import csv
import hashlib
from decimal import Decimal
import io
import json
import math
from pathlib import Path
import tempfile
import unittest

from scripts.prepare import COLUMNS, ROOT, pair_mass, parse, prepare


# Synthetic parser fixture only. Never used as application data.
SYNTHETIC = "17,23,G,5,3,0,4,3,1,0,1,T,5,-3,0,-4,3,-1,3,-1,10".split(",")


def fixture(rows, header=COLUMNS):
    out = io.StringIO()
    csv.writer(out).writerows([header, *rows])
    return out.getvalue()


class ParserTests(unittest.TestCase):
    def test_valid_and_duplicate(self):
        events, excluded, delta = parse(fixture([SYNTHETIC] * 2))
        self.assertEqual(events[0][:4], [2, "17", "23", "10"])
        self.assertEqual(excluded, {"duplicate identity": 1})
        self.assertEqual(delta, [0.0])

    def test_invalid_fields(self):
        for column, value in [(0, "1.5"), (1, ""), (2, "unknown"), (3, "-1"),
                              (4, "nan"), (5, "inf"), (6, "1e9999"), (7, "-3"),
                              (8, ""), (9, "no"), (10, "0"), (20, "-10")]:
            with self.subTest(column=column, value=value):
                row = SYNTHETIC.copy()
                row[column] = value
                valid, rejected, _ = parse(fixture([row, SYNTHETIC]))
                self.assertEqual(len(valid), 1)
                self.assertEqual(valid[0][0], 3)
                self.assertEqual(sum(rejected.values()), 1)

    def test_schema_width_empty_and_quotes(self):
        with self.assertRaisesRegex(ValueError, "schema"):
            parse(fixture([], ["Mass"]))
        self.assertEqual(parse(fixture([]))[0], [])
        self.assertEqual(parse(fixture([SYNTHETIC[:-1]]))[1], {"wrong field count": 1})
        with self.assertRaises(csv.Error):
            parse(fixture([]) + '"unterminated')

    def test_corrupt_source_before_write(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as folder:
            path = Path(folder)
            (path / "source").write_bytes(b"synthetic")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                prepare(path / "source", path / "out")
            self.assertFalse((path / "out").exists())


class MassTests(unittest.TestCase):
    def test_analytic_natural_units(self):
        self.assertEqual(pair_mass([1, 0, 0, 0], [2, 0, 0, 0]), 3)
        self.assertEqual(pair_mass([5, 3, 0, 4], [5, -3, 0, -4]), 10)
        self.assertEqual(pair_mass([5, 3, 0, 4], [5, 3, 0, 4]), 0)

    def test_roundoff_and_invalid(self):
        zero = [0] * 4
        self.assertEqual(pair_mass([1, math.nextafter(1, 2), 0, 0], zero), 0)
        for e, p in [(1, 1.01), (1e-12, 1.01e-12), (math.inf, 2), (1e308, 0)]:
            with self.assertRaises(ValueError):
                pair_mass([e, p, 0, 0], zero)

    def test_all_shipped_rows_against_decimal_reference(self):
        # Reference uses decimal input and the factored difference of squares.
        # Independently bound the effect of rounding each printed component
        # by half a unit in its last printed decimal place.
        base = ROOT / "public" / "data"
        manifest = json.loads((base / "manifest.json").read_text())
        differences = []
        keys = set()
        for name in ["starter.json", *(c["file"] for c in manifest["chunks"])]:
            for line, run, event, source, m1, m2 in json.loads((base / name).read_text()):
                a, b = [list(map(Decimal, m[1:])) for m in (m1, m2)]
                measured = Decimal(source)
                totals = [x + y for x, y in zip(a, b)]
                e, *p = totals
                norm = sum(x*x for x in p).sqrt()
                reference = ((e - norm) * (e + norm)).sqrt()
                actual = pair_mass(list(map(float, a)), list(map(float, b)))
                self.assertAlmostEqual(actual, float(reference), delta=1e-8)
                halves = [Decimal(10) ** x.as_tuple().exponent / 2 for x in [*a, *b, measured]]
                widths = [x + y for x, y in zip(halves[:4], halves[4:8])]
                bound = sum(h * (2 * abs(x) + h) for x, h in zip([*totals, measured], [*widths, halves[-1]]))
                self.assertLessEqual(abs(reference**2 - measured**2), bound, f"source line {line}")
                differences.append(abs(actual - float(measured)))
                keys.add((run, event))
        self.assertEqual(len(keys), manifest["valid"])
        self.assertEqual(len(differences), manifest["valid"])
        self.assertAlmostEqual(max(differences), manifest["absMassDifferenceGeV"]["max"])


class ShippedDataTests(unittest.TestCase):
    def test_only_verified_cern_extracts_ship(self):
        # Digests from independent rebuilds of the checksum-pinned CERN sources.
        # Run offline even on a checkout without the original archive or CSV.
        public = ROOT / "public"
        data = public / "data"
        manifest = json.loads((data / "manifest.json").read_text())
        self.assertEqual(manifest["source"], "https://opendata.cern.ch/record/700/files/MuRun2010B_0.csv")
        chunks = [data / "starter.json", *(data / f"events-{i:02}.json" for i in range(10))]
        self.assertEqual([c["file"] for c in manifest["chunks"]], [p.name for p in chunks[1:]])
        display = public / "exhibits" / "four-muon.json"
        self.assertEqual(set(public.rglob("*.json")), {*chunks, data / "manifest.json", display})
        dimuon_hash = hashlib.sha256()
        for path in chunks:
            dimuon_hash.update(path.read_bytes())
        self.assertEqual(dimuon_hash.hexdigest(), "726c5ba2fac1c33a1a33130545bbb071fb572f8094938f02b54bc6f74c048ff4")
        self.assertEqual(hashlib.sha256(display.read_bytes()).hexdigest(),
                         "aa235d37e96514882c47bdf659e70e4ac742330ebcb1654e41c84e699ba63d7a")


if __name__ == "__main__":
    unittest.main()
