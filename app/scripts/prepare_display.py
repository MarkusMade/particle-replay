"""Export the selected record-300 display event from its pinned public archive."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import re
import tempfile
import zipfile

MEMBER = "Events/Run_178424/Event_666626491"
SHA256 = "bfba7aefd9784a486f9c06381acb3993d771a081330235647695a72258b25a3c"
OUTPUT = Path(__file__).resolve().parents[1] / "public" / "exhibits" / "four-muon.json"


def extract(archive):
    raw = Path(archive).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Unexpected 4lepton.ig checksum")
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        text = z.read(MEMBER).decode("utf-8")
    # This pinned member has bare 'nan' in unrelated collections (e.g. taus).
    # Exported fields must be finite; never replace missing readings with zero.
    event = json.loads(re.sub(r"(?<=[,\[ ])nan(?=[,\]])", "null", text))
    collections = event["Collections"]
    names = list(collections)

    def field(name, key):
        return [col[0] for col in event["Types"][name]].index(key)

    def points(owners, positions, association):
        paths = [[] for _ in collections[owners]]
        source_id, target_id = names.index(owners), names.index(positions)
        pos = field(positions, "pos")
        for (src, i), (dst, j) in event["Associations"][association]:
            if src != source_id or dst != target_id or not (0 <= i < len(paths) and 0 <= j < len(collections[positions])):
                raise ValueError(f"Broken {association} reference")
            paths[i].append(collections[positions][j][pos])
        if any(len(path) < 2 for path in paths):
            raise ValueError(f"Incomplete {association} polyline")
        return paths

    run, number, *_ = collections["Event_V2"][0]
    if MEMBER != f"Events/Run_{run}/Event_{number}":
        raise ValueError("Event identity mismatch")
    tracks = points("Tracks_V2", "Hits_V1", "TrackHits_V1")
    global_muons = "GlobalMuons_V1"
    muons = [{"pt": row[field(global_muons, "pt")], "charge": row[field(global_muons, "charge")], "points": path}
             for row, path in zip(collections[global_muons],
                                  points(global_muons, "Points_V1", "MuonGlobalPoints_V1"))]
    cells = []
    for detector in ["EB", "EE", "HB", "HE"]:
        name = f"{detector}RecHits_V2"
        corners = [field(name, f"front_{n}") for n in range(1, 5)]
        energy = field(name, "energy")
        for row in collections[name]:
            cells.append([row[energy], *[row[i] for i in corners]])
    for path in [*tracks, *[m["points"] for m in muons], *[c[1:] for c in cells]]:
        if any(len(p) != 3 or not all(math.isfinite(x) for x in p) for p in path):
            raise ValueError("Invalid spatial coordinate")
    if not all(math.isfinite(c[0]) for c in cells):
        raise ValueError("Invalid cell energy")
    return {"run": run, "event": number, "tracks": tracks, "muons": muons, "cells": cells}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--out", type=Path, default=OUTPUT)
    args = parser.parse_args()
    data = extract(args.archive)
    encoded = json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=args.out.parent, mode="w", delete=False) as out:
        out.write(encoded)
    Path(out.name).replace(args.out)
    print(f'{data["run"]}:{data["event"]}, {len(data["tracks"])} tracks, '
          f'{len(data["muons"])} global muons, {len(data["cells"])} cells, {len(encoded)} bytes')


if __name__ == "__main__":
    main()
