"""Extract the supplied editorial PDF using Poppler's font-aware XML output."""
import html
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

source = sys.argv[1]
xml = subprocess.check_output(["pdftohtml", "-xml", "-hidden", "-i", "-stdout", source])
root = ET.fromstring(xml)
articles = []
for page in root.findall("page"):
    nodes = page.findall("text")
    def value(node):
        return "".join(node.itertext()).strip()
    title = " ".join(value(n) for n in nodes if n.get("font") == "2")
    byline = next(value(n) for n in nodes if n.get("font") == "3")
    author, date, country, _ = [part.strip() for part in byline.split("|")]
    sections = []
    for node in nodes:
        font = node.get("font")
        if font == "4":
            sections.append({"heading": value(node), "lines": []})
        elif font == "5" and sections:
            sections[-1]["lines"].append(value(node))
    metadata = {}
    key = None
    for node in nodes:
        if node.get("font") not in ("6", "7"):
            continue
        line = value(node)
        match = re.match(r"^(SEO title|Meta description|Suggested slug|Keywords|Category|Suggested internal link|Further reading):\s*(.*)", line)
        if match:
            key, line = match.groups()
            metadata[key] = line
        elif key:
            metadata[key] += " " + line
    content = "\n\n".join("## " + section["heading"] + "\n\n" + " ".join(section["lines"]) for section in sections)
    slug = metadata["Suggested slug"]
    published = datetime.strptime(date, "%d %B %Y").strftime("%Y-%m-%dT00:00:00.000Z")
    articles.append({
        "_id": "editorial-" + slug, "title": title, "slug": slug,
        "content": content, "excerpt": metadata["Meta description"],
        "category": metadata["Category"], "country": country, "author": author,
        "metaTitle": metadata["SEO title"], "metaDescription": metadata["Meta description"],
        "keywords": [k.strip() for k in metadata["Keywords"].split(",")],
        "primaryKeyword": metadata["Keywords"].split(",")[0].strip(),
        "suggestedLink": re.sub(r"\s*\(after publication\)$", "", metadata["Suggested internal link"]),
        "furtherReading": metadata.get("Further reading", ""),
        "publishedAt": published, "createdAt": published,
        "updatedAt": published, "status": "published",
        "wordCount": len(re.findall(r"\b[\w]+(?:['’][\w]+)*\b", content)),
        "tags": [country], "faqs": [], "sources": [], "internalLinks": [], "featured": False,
    })
assert len(articles) == 10 and len({a["slug"] for a in articles}) == 10
alts = [
    "Wat Arun temple beside the Chao Phraya River in Bangkok",
    "Limestone cliffs and beach on the Krabi coast",
    "Golden chedi and umbrella at Doi Suthep temple in Chiang Mai",
    "Petronas Twin Towers above the Kuala Lumpur skyline",
    "Mangrove waterways in Langkawi",
    "Cruise boats among limestone islands in Ha Long Bay",
    "Colourful lanterns at a shop in Hoi An",
    "Ho Chi Minh City skyline beside the Saigon River",
    "The Great Wall winding across mountain ridges",
    "Shanghai's illuminated Pudong skyline across the Huangpu River",
]
for article, alt in zip(articles, alts):
    linked = next(item for item in articles if item["metaTitle"] == article["suggestedLink"])
    article["internalLinks"] = [{"label": article["suggestedLink"], "path": "/blog/" + linked["slug"]}]
    article["featuredImage"] = "/assets/blog/destinations/" + article["slug"] + ".webp"
    article["imageAlt"] = alt
destination = Path("backend/src/data/editorialBlogs.json")
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(articles, ensure_ascii=False, indent=2) + "\n")
