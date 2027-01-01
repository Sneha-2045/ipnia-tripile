"""Download freely licensed Wikimedia Commons photos and record attribution."""
import json
import re
import time
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image
from io import BytesIO

QUERIES = {
    "bangkok-travel-guide": "Wat Arun",
    "phuket-krabi-holiday-guide": "Railay|Krabi Province|Phuket",
    "chiang-mai-travel-guide": "Wat Phra That Doi Suthep|Doi Suthep",
    "kuala-lumpur-holiday-guide": "Petronas Twin Towers|Petronas Towers",
    "langkawi-island-holiday": "Kilim Karst Geoforest Park|Langkawi",
    "hanoi-ha-long-bay-travel-guide": "Hạ Long Bay|Ha Long Bay",
    "da-nang-hoi-an-holiday": "Hội An|Hoi An",
    "ho-chi-minh-city-mekong-delta": "Ho Chi Minh City|Saigon",
    "beijing-travel-guide": "Jinshanling|Great Wall of China",
    "shanghai-travel-guide": "The Bund|Bund, Shanghai",
}
ROOT = Path("public/assets/blog/destinations")
ROOT.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = Path("backend/src/data/editorialPhotoCredits.json")
manifest = json.loads(MANIFEST_PATH.read_text()) if MANIFEST_PATH.exists() else {}
SELECTED = {
    "bangkok-travel-guide": "Wat Arun on the sunset.jpg",
    "phuket-krabi-holiday-guide": "Railay beach, Krabi province, Thailand 2018 5.jpg",
    "chiang-mai-travel-guide": "Doi Suthep Temple Chiang Mai Thailand 9.jpg",
    "kuala-lumpur-holiday-guide": "Kuala Lumpur, Malaysia, Petronas Towers, late evening.jpg",
    "hanoi-ha-long-bay-travel-guide": "Ha Long Bay - Halong1407.jpg",
    "da-nang-hoi-an-holiday": "A lantern shop in Hoi An (3415884304).jpg",
    "ho-chi-minh-city-mekong-delta": "Ho Chi Minh City Skyline.jpg",
    "shanghai-travel-guide": "2014.11.15.190915 View Night Pudong Bund Shanghai.jpg",
}

def get(url):
    for attempt in range(4):
        try:
            return subprocess.check_output(["curl", "-fsSL", "--max-time", "45", "-A", "IPNIAEditorial/1.0 (travel editorial content)", url])
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))

for slug, query in QUERIES.items():
    if (ROOT / (slug + ".webp")).exists() and slug in manifest:
        if slug not in SELECTED or manifest[slug]["title"].replace("_", " ") == "File:" + SELECTED[slug]:
            continue
    categories = query.split("|") if slug not in SELECTED else [None]
    for category in categories:
        params = urllib.parse.urlencode({
            "action": "query", "format": "json",
            **({"generator": "categorymembers", "gcmtitle": "Category:" + category, "gcmtype": "file", "gcmlimit": 10} if category else {"titles": "File:" + SELECTED[slug]}),
            "prop": "imageinfo", "iiprop": "url|size|extmetadata", "iiurlwidth": 1280,
        })
        result = json.loads(get("https://commons.wikimedia.org/w/api.php?" + params))
        if result.get("query", {}).get("pages"):
            break
    pages = result.get("query", {}).get("pages", {})
    choices = []
    for page in pages.values():
        info = page.get("imageinfo", [{}])[0]
        meta = info.get("extmetadata", {})
        license_name = meta.get("LicenseShortName", {}).get("value", "")
        if not re.match(r"^(CC BY(?:-SA)? [1-4]\.0|CC0|Public domain|Public Domain)", license_name, re.I):
            continue
        if not info.get("mime", "").startswith("image/jpeg") and not info.get("url", "").split("?")[0].lower().endswith((".jpg", ".jpeg")):
            continue
        if info.get("width", 0) < 900:
            continue
        choices.append((int(info.get("width", 0) < info.get("height", 0)), page, info, license_name))
    if not choices:
        print("Category response:", result.get("error") or [(p.get("title"), p.get("imageinfo", [{}])[0].get("url"), p.get("imageinfo", [{}])[0].get("extmetadata", {}).get("LicenseShortName", {}).get("value")) for p in list(pages.values())[:3]], flush=True)
        raise RuntimeError("No suitable licensed photo for " + slug)
    _, page, info, license_name = sorted(choices, key=lambda item: item[0])[0]
    image = Image.open(BytesIO(get(info.get("thumburl", info["url"]).split("?")[0]))).convert("RGB")
    image.thumbnail((1600, 1000))
    image.save(str(ROOT / (slug + ".webp")), "WEBP", quality=82, method=6)
    meta = info.get("extmetadata", {})
    manifest[slug] = {
        "file": "/assets/blog/destinations/" + slug + ".webp",
        "source": info.get("descriptionurl") or "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(page["title"]),
        "license": license_name,
        "licenseUrl": re.sub("<[^>]*>", "", meta.get("LicenseUrl", {}).get("value", "")),
        "creator": re.sub("<[^>]*>", "", meta.get("Artist", {}).get("value", "Unknown")),
        "title": page["title"],
    }
    print(slug, page["title"], license_name, flush=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    time.sleep(1)
