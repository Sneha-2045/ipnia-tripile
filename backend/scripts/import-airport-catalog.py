"""Build the discovery catalog from a downloaded OurAirports airports.csv.

Usage: python3 scripts/import-airport-catalog.py /path/to/airports.csv
Source and public-domain terms: https://ourairports.com/data/
"""
import csv
import json
import pathlib
import sys

airports = []
with open(sys.argv[1], encoding="utf-8", newline="") as source:
    for row in csv.DictReader(source):
        code = row["iata_code"].upper()
        if (row["scheduled_service"] != "yes"
                or row["type"] not in ("large_airport", "medium_airport", "small_airport")
                or len(code) != 3 or not code.isascii() or not code.isalpha()):
            continue
        try:
            lat, lon = float(row["latitude_deg"]), float(row["longitude_deg"])
        except ValueError:
            continue
        airports.append(dict(code=code, name=row["name"], city=row["municipality"] or row["name"],
                             country=row["iso_country"], continent=row["continent"],
                             lat=round(lat, 4), lon=round(lon, 4), size=row["type"].split("_")[0]))
airports.sort(key=lambda airport: airport["code"])
if len({airport["code"] for airport in airports}) != len(airports):
    raise ValueError("Duplicate IATA codes in source")
target = pathlib.Path(__file__).resolve().parent.parent / "src/data/scheduledAirports.json"
target.write_text(json.dumps(airports, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Wrote {len(airports)} airports to {target}")
