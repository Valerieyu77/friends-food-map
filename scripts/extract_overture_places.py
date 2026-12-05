"""
Downloads the food and drink places Food Map searches, from Overture Maps' free places data, into
data/overture-food-places.jsonl (one place per line). Then `npm run import-places` loads them into the database.

Needs Python with DuckDB (`pip install duckdb`). Run again with a newer RELEASE to pick up new places:
the list of releases is at https://docs.overturemaps.org/release/latest/.
"""
import json
import sys
from pathlib import Path

import duckdb

RELEASE = "2026-11-18.0"
SOURCE = f"s3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*"

# Where the group eats: the Chicago area (city and suburbs) and Champaign-Urbana. West, east, south, north.
AREAS = {
    "chicago": (-88.45, -87.50, 41.60, 42.45),
    "champaign-urbana": (-88.35, -88.15, 40.04, 40.18),
}

# Overture's own score for how sure it is the place exists; below this, many are duplicates or long gone.
MIN_CONFIDENCE = 0.5

out = Path(sys.argv[1] if len(sys.argv) > 1 else "data/overture-food-places.jsonl")
out.parent.mkdir(parents=True, exist_ok=True)
con = duckdb.connect()
con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
columns = ["id", "name", "category", "address", "city", "postcode", "lat", "lon", "confidence", "website"]
rows = []
# One query per area: a single box lets DuckDB skip the files that cannot hold any of its places.
for area, (west, east, south, north) in AREAS.items():
    found = con.execute(f"""
      SELECT id, names.primary AS name, taxonomy.primary AS category, addresses[1].freeform AS address,
             addresses[1].locality AS city, addresses[1].postcode AS postcode, bbox.ymin AS lat, bbox.xmin AS lon,
             confidence, websites[1] AS website
      FROM read_parquet('{SOURCE}', hive_partitioning=1)
      WHERE bbox.xmin BETWEEN {west} AND {east} AND bbox.ymin BETWEEN {south} AND {north}
        AND list_contains(taxonomy.hierarchy, 'food_and_drink')
        AND confidence >= {MIN_CONFIDENCE}
        AND coalesce(operating_status, 'open') = 'open'
        AND names.primary IS NOT NULL
    """).fetchall()
    print(f"{area}: {len(found)} places")
    rows.extend(found)
with out.open("w", encoding="utf-8") as file:
    for row in rows:
        file.write(json.dumps(dict(zip(columns, row)), ensure_ascii=False) + "\n")
print(f"{len(rows)} places from Overture {RELEASE} written to {out}")
