"""Rebuild the local exhibit from one checksum-pinned CERN CSV (no network)."""

import argparse
from collections import Counter
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import statistics
import tempfile


ROOT = Path(__file__).resolve().parents[1]
NAME = "MuRun2010B_0.csv"
SHA256 = "7af9206099dca53393c4ef4696be70f29da3bfecdc881b0d5f5bb48e9d612628"
FIELDS = ["Type", "E", "px", "py", "pz", "pt", "eta", "phi", "Q"]
COLUMNS = ["Run", "Event"] + [f + s for s in ("1", "2") for f in FIELDS] + ["M"]
NUMBER = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")


def finite(raw):
    if not NUMBER.fullmatch(raw) or not math.isfinite(float(raw)):
        raise ValueError("missing or non-finite numeric field")
    return float(raw)


def pair_mass(first, second):
    """Natural units. Inputs ordered E, px, py, pz."""
    e, x, y, z = (a + b for a, b in zip(first, second))
    e2, p2 = e * e, x * x + y * y + z * z
    mass2 = e2 - p2
    # Each sum/product introduces a few binary64 ulps at this squared scale.
    tolerance = 16 * math.ulp(1.0) * max(e2, p2)
    if not math.isfinite(mass2) or mass2 < -tolerance:
        raise ValueError("invalid mass squared")
    return math.sqrt(max(mass2, 0.0))


def parse(text):
    reader = csv.reader(io.StringIO(text), strict=True)
    if [name.strip() for name in next(reader, [])] != COLUMNS:
        raise ValueError("unexpected CSV schema")
    seen, events, excluded, differences = set(), [], Counter(), []
    for fields in reader:
        try:
            if len(fields) != len(COLUMNS):
                raise ValueError("wrong field count")
            row = dict(zip(COLUMNS, fields))
            key = row["Run"], row["Event"]
            if not all(re.fullmatch(r"[0-9]+", id_) for id_ in key):
                raise ValueError("invalid identity")
            if key in seen:
                raise ValueError("duplicate identity")
            vectors, muons = [], []
            for suffix in ("1", "2"):
                if row["Type" + suffix] not in ("G", "T") or row["Q" + suffix] not in ("1", "-1"):
                    raise ValueError("invalid type or charge")
                values = {f: finite(row[f + suffix]) for f in FIELDS[1:]}
                if values["E"] <= 0 or values["pt"] < 0:
                    raise ValueError("invalid energy or transverse momentum")
                vector = [values[f] for f in ("E", "px", "py", "pz")]
                if not any(vector[1:]):
                    raise ValueError("undefined momentum direction")
                vectors.append(vector)
                muons.append([row[f + suffix] for f in ("Q", "E", "px", "py", "pz")])
            mass = finite(row["M"])
            if mass < 0:
                raise ValueError("negative source mass")
            difference = abs(pair_mass(*vectors) - mass)
        except ValueError as exc:
            excluded[str(exc)] += 1
            continue
        seen.add(key)
        differences.append(difference)
        # Keep published numeric strings, including significant trailing digits.
        events.append([reader.line_num, *key, row["M"], *muons])
    return events, excluded, differences


def write_json(path, value):
    # Concurrent identical rebuilds and interrupted writes must not expose a
    # half-written chunk to the local viewer.
    content = json.dumps(value, separators=(",", ":"), allow_nan=False) + "\n"
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as pending:
        temp = Path(pending.name)
    try:
        temp.write_text(content, encoding="ascii")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def prepare(source, output):
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("source SHA-256 mismatch; existing output untouched")
    rows, excluded, differences = parse(data.decode("ascii"))
    if not rows:
        raise ValueError("empty validated sample")
    output.mkdir(parents=True, exist_ok=True)
    starter = rows[:32]
    write_json(output / "starter.json", starter)
    chunks = []
    for start in range(len(starter), len(rows), 1000):
        name = f"events-{len(chunks):02d}.json"
        chunk = rows[start:start + 1000]
        write_json(output / name, chunk)
        chunks.append({"file": name, "count": len(chunk)})
    ordered = sorted(differences)
    manifest = {
        "version": 1, "doi": "10.7483/OPENDATA.CMS.CB8H.MFFA",
        "source": "https://opendata.cern.ch/record/700/files/" + NAME,
        "retrieved": "2026-12-01", "license": "CC0-1.0",
        "sourceBytes": len(data), "sha256": SHA256,
        "sourceRows": len(rows) + sum(excluded.values()), "valid": len(rows),
        "excluded": dict(excluded), "starter": len(starter), "chunks": chunks,
        "absMassDifferenceGeV": {
            "median": statistics.median(ordered),
            "p99NearestRank": ordered[math.ceil(0.99 * len(ordered)) - 1],
            "max": ordered[-1], "maxAtLine": rows[differences.index(ordered[-1])][0],
        },
    }
    write_json(output / "manifest.json", manifest)
    return manifest


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("--out", type=Path, default=ROOT / "public" / "data")
    args = cli.parse_args()
    print(json.dumps(prepare(args.source, args.out), indent=2))
