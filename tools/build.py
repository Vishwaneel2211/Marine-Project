#!/usr/bin/env python3
"""
XYZ static site builder.

Each page body lives in src/pages/<name>.html. This script wraps every page in the
shared layout (head, navbar, footer), resolves placeholders and writes it to its
own folder so every page has a clean URL:

    src/pages/index.html                 ->  /index.html               (/)
    src/pages/about.html                 ->  /about/index.html         (/about/)
    src/pages/courses--deck-officer.html ->  /courses/deck-officer/index.html

Run after editing anything in src/:   python tools/build.py

Placeholders available inside page files
    {{root}}                 relative path to the site root, e.g. "../"
    {{site:key}}             a value from SITE below (phone, email ...)
    {{photo:key|sizes|eager}} a responsive <img> for an image in IMAGES
    {{img:key:width}}        a single image URL
    {{include:name}}         the contents of src/partials/name.html
"""
import hashlib
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

# ---------------------------------------------------------------------------
# Business details. Replace the placeholders with real information.
# ---------------------------------------------------------------------------
SITE = {
    "name": "XYZ Maritime Careers",
    "phone_display": "+91 00000 00000",
    "phone_tel": "+910000000000",
    "whatsapp": "910000000000",           # country code + number, digits only
    "email": "hello@xyz.example",
    "address": "Office address to be added<br>City, State PIN",
    "hours": "Monday to Saturday, 10 am to 6 pm",
}

# ---------------------------------------------------------------------------
# Photography: Unsplash (free to use under the Unsplash License).
# key: (Unsplash CDN id, alt text)
# ---------------------------------------------------------------------------
IMAGES = {
    "hero":         ("1585713181935-d5f622cc2415", "Aerial view of a large container ship sailing across deep blue ocean"),
    "ship-aerial":  ("1613690399151-65ea69478674", "Container ship loaded with cargo, seen from above on the open sea"),
    "ship-topdown": ("1758900348926-cd1ccbc15fef", "Top-down view of a cargo vessel cutting through dark water"),
    "ship-wake":    ("1699589080655-f00497141852", "A large ship far out on deep blue water leaving a long white wake"),
    "bridge":       ("1797328660167-e34fcda986a8", "Ship's bridge with radar screens and navigation controls overlooking the sea"),
    "officers-nav": ("1561377916-e87f02d85b43", "Officers working together at the chart table on a ship's bridge"),
    "bridge-crew":  ("1566995956590-7731f4b389ee", "Crew members at the navigation consoles on a ship's bridge"),
    "engine-wheel": ("1729997309928-4aaf8bd833a4", "Red valve handwheel and machinery in a ship's engine room"),
    "engine-pipes": ("1660543228631-3f2341090afe", "Pipework and machinery inside an engine room"),
    "deck-crew":    ("1797329983009-2cdf97e4ec4c", "Two crew members in high-visibility vests on the deck of a ship"),
    "deck-rope":    ("1591892232802-19d1bbd80f2b", "Seafarer in a life jacket handling mooring equipment on deck"),
    "deck-sunset":  ("1780587427328-06fbc1ec4b97", "Crew member working on a ship's deck at sunset"),
    "crew-teal":    ("1776661616822-ba34fe4e5638", "Workers on a ship's deck overlooking the ocean"),
    "officers":     ("1587728409203-97f284c580fe", "Four officers in white uniforms standing at a ship's rail"),
    "electrical":   ("1780034766462-e8af5f2c9e22", "Open electrical control panel with wiring and components"),
    "switchboard":  ("1544724569-5f546fd6f2b5", "Electrical switchboard with circuit breakers and wiring"),
    "galley":       ("1655184128397-5009b5a40ea6", "Stainless steel professional galley kitchen with ladles and pans"),
    "sunset-ship":  ("1600099085077-d27d56c1c25e", "Cargo ship sailing at sunset under an orange and pink sky"),
    "sunset-sea":   ("1533960056888-5166859c1b1d", "Container ship on the horizon at dusk under a pink and violet sky"),
    "horizon":      ("1604506522146-316c8bedd874", "Cargo ship on the horizon under a soft evening sky"),
    "port-aerial":  ("1769144256227-5185141c3aca", "Aerial view of stacked shipping containers at a port"),
    "port-ships":   ("1724364552281-dbed323c4633", "Aerial view of a busy container port with ships alongside"),
}
CDN = "https://images.unsplash.com/photo-{id}?auto=format&fit=crop&w={w}&q=72"
WIDTHS = (640, 1024, 1600, 2200)

# ---------------------------------------------------------------------------
# Navigation and pages
# ---------------------------------------------------------------------------
NAV = [
    ("home", "Home", ""),
    ("about", "About Us", "about/"),
    ("courses", "Courses", "courses/"),
    ("process", "Admission Process", "process/"),
    ("careers", "Career Opportunities", "careers/"),
    ("fees", "Fees", "fees/"),
    ("sponsorship", "Sponsorship", "sponsorship/"),
    ("eligibility", "Eligibility", "eligibility/"),
]


def img_url(key, w):
    return CDN.format(id=IMAGES[key][0], w=w)


def photo(key, sizes="100vw", loading="lazy"):
    if key not in IMAGES:
        raise KeyError(f"Unknown image key: {key}")
    srcset = ", ".join(f"{img_url(key, w)} {w}w" for w in WIDTHS)
    eager = loading == "eager"
    priority = ' fetchpriority="high"' if eager else ""
    load = "eager" if eager else "lazy"
    alt = html.escape(IMAGES[key][1])
    return (
        f'<img src="{img_url(key, 1600)}" srcset="{srcset}" sizes="{sizes or "100vw"}" '
        f'alt="{alt}" loading="{load}" decoding="async"{priority}>'
    )


def parse_page(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
        text = text[m.end():]
    return meta, text


def expand(text, root):
    for _ in range(5):  # allow includes inside includes
        text = re.sub(r"\{\{include:([\w-]+)\}\}",
                      lambda m: (SRC / "partials" / f"{m.group(1)}.html").read_text(encoding="utf-8"), text)
    text = re.sub(r"\{\{photo:([\w-]+)(?:\|([^|}]*))?(?:\|(\w+))?\}\}",
                  lambda m: photo(m.group(1), m.group(2), m.group(3) or "lazy"), text)
    text = re.sub(r"\{\{img:([\w-]+):(\d+)\}\}", lambda m: img_url(m.group(1), int(m.group(2))), text)
    text = re.sub(r"\{\{site:(\w+)\}\}", lambda m: SITE[m.group(1)], text)
    return text.replace("{{root}}", root)


def nav_items(active, root):
    out = []
    for key, label, href in NAV:
        cur = ' aria-current="page"' if key == active else ""
        out.append(f'<li><a href="{root}{href}"{cur}>{label}</a></li>')
    return "\n          ".join(out)


def build():
    layout = (SRC / "layout.html").read_text(encoding="utf-8")
    pages = sorted((SRC / "pages").glob("*.html"))
    written = []
    for path in pages:
        name = path.stem
        if name == "index":
            parts = []
        elif name == "404":
            parts = None
        else:
            parts = name.split("--")
        meta, body = parse_page(path)
        if parts is None:
            out = ROOT / "404.html"
            root = "/"  # served from any depth, so use absolute links
        else:
            out = ROOT.joinpath(*parts, "index.html")
            root = "../" * len(parts) if parts else "./"
        page = layout
        page = page.replace("{{title}}", html.escape(meta.get("title", SITE["name"])))
        page = page.replace("{{description}}", html.escape(meta.get("description", "")))
        page = page.replace("{{og_image}}", img_url(meta.get("og_image", "hero"), 1200))
        page = page.replace("{{body_class}}", meta.get("body_class", ""))
        page = page.replace("{{nav}}", nav_items(meta.get("nav", ""), root))
        page = page.replace("{{content}}", body)
        page = expand(page, root)
        # Cache-bust CSS and JS so visitors always get the latest version.
        for asset in ("assets/css/site.css", "assets/js/site.js", "assets/js/ship-scene.js"):
            digest = hashlib.md5((ROOT / asset).read_bytes()).hexdigest()[:8]
            page = page.replace(f'{root}{asset}"', f'{root}{asset}?v={digest}"')
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
        written.append(out.relative_to(ROOT).as_posix())
    print("Built", len(written), "pages:")
    for w in written:
        print("  ", w)


if __name__ == "__main__":
    build()
