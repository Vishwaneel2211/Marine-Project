#!/usr/bin/env python3
"""
XYZ static site builder.

Each page body lives in src/pages/<name>.html. This script wraps every page in the
shared layout (head, navbar, footer), resolves placeholders and writes it to the
site root under the same name. Only the homepage is called index.html:

    src/pages/index.html         ->  /index.html
    src/pages/about.html         ->  /about.html
    src/pages/deck-officer.html  ->  /deck-officer.html

Run after editing anything in src/:   python tools/build.py

Placeholders available inside page files
    {{root}}                 path to the site root ("./", or "/" on the 404 page)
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
    # Values in [SQUARE BRACKETS] are placeholders. They are highlighted on the
    # site and listed in PLACEHOLDERS.md every time you build.
    "name": "[CONSULTANCY NAME]",
    "phone_display": "[PHONE NUMBER]",
    "phone_tel": "",                      # e.g. +919876543210 (leave empty until confirmed)
    "whatsapp": "",                       # country code + number, digits only, e.g. 919876543210
    "email": "[EMAIL ADDRESS]",
    "address": "[OFFICE ADDRESS]",
    "hours": "[BUSINESS HOURS]",
    "stories": "",                        # "yes" shows src/partials/seafarer-stories.html (real people only)
    "social": "",                         # official social profile links, once confirmed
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
    "officer-cap": ("1634475388370-b020e7135c23", "Ship officer's cap with a gold anchor badge, resting by a window over the water"),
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
    ("home", "Home", "index.html", None),
    ("about", "About Us", "about.html", None),
    ("help", "How We Help", "services.html", None),
    ("courses", "Courses", "courses.html", [
        ("All courses", "courses.html"),
        ("What you need to join", "eligibility.html"),
        ("GP Rating", "gp-rating.html"),
        ("DNS (Diploma in Nautical Science)", "dns.html"),
        ("B.Sc. Nautical Science", "bsc-nautical-science.html"),
        ("B.Tech Marine Engineering", "btech-marine-engineering.html"),
        ("ETO (Electro-Technical Officer)", "eto.html"),
        ("Catering (CCMC)", "catering.html"),
    ]),
    ("guides", "Guides", "knowledge-centre.html", None),
    ("faqs", "FAQs", "faqs.html", None),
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


def ph(text):
    """Highlight a placeholder so it is easy to spot before launch."""
    return f'<span class="ph">{text}</span>'


def site_value(key, show):
    v = SITE[key]
    return ph(v) if show and v.startswith("[") else v


def expand(text, root):
    for _ in range(5):  # allow includes inside includes
        text = re.sub(r"\{\{include:([\w-]+)\}\}",
                      lambda m: (SRC / "partials" / f"{m.group(1)}.html").read_text(encoding="utf-8"), text)
    # {{faqs:dns}} copies the questions of a page, so each answer is written only once
    text = re.sub(r"\{\{faqs:([\w-]+)\}\}", lambda m: "\n".join(
        re.sub(r"<details[^>]*>", '<details class="acc" data-faq>', d) for d in re.findall(
            r"<details.*?</details>", (SRC / "pages" / f"{m.group(1)}.html").read_text(encoding="utf-8"), re.S)), text)
    # {{if:key}} ... {{/if}} keeps the block only when SITE[key] is filled in;
    # {{ifnot:key}} ... {{/ifnot}} keeps it only while it is still empty.
    text = re.sub(r"\{\{if:(\w+)\}\}(.*?)\{\{/if\}\}", lambda m: m.group(2) if SITE[m.group(1)] else "", text, flags=re.S)
    text = re.sub(r"\{\{ifnot:(\w+)\}\}(.*?)\{\{/ifnot\}\}", lambda m: "" if SITE[m.group(1)] else m.group(2), text, flags=re.S)
    text = re.sub(r"\{\{photo:([\w-]+)(?:\|([^|}]*))?(?:\|(\w+))?\}\}",
                  lambda m: photo(m.group(1), m.group(2), m.group(3) or "lazy"), text)
    text = re.sub(r"\{\{img:([\w-]+):(\d+)\}\}", lambda m: img_url(m.group(1), int(m.group(2))), text)
    text = re.sub(r"\{\{show:(\w+)\}\}", lambda m: site_value(m.group(1), True), text)
    text = re.sub(r"\{\{site:(\w+)\}\}", lambda m: site_value(m.group(1), False), text)
    text = re.sub(r"\{\{ph:([^}]+)\}\}", lambda m: ph("[" + m.group(1) + "]"), text)
    text = re.sub(r"\{\{tbv\}\}", '<span class="tbv">To be verified</span>', text)
    return text.replace("{{root}}", root)


CHEVRON = '<svg class="nav-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'


def nav_items(active, root):
    out = []
    for key, label, href, children in NAV:
        cur = ' aria-current="page"' if key == active else ""
        if not children:
            out.append(f'<li><a href="{root}{href}"{cur}>{label}</a></li>')
            continue
        sub = "".join(f'<li><a href="{root}{h}">{l}</a></li>' for l, h in children)
        out.append(
            f'<li class="has-sub"><a href="{root}{href}"{cur}>{label}</a>'
            f'<button class="sub-toggle" type="button" aria-expanded="false" aria-controls="sub-{key}">'
            f'<span class="sr-only">Show {label} pages</span>{CHEVRON}</button>'
            f'<ul class="sub-menu" id="sub-{key}">{sub}</ul></li>'
        )
    return "\n          ".join(out)


def placeholder_report(pages):
    """Write PLACEHOLDERS.md: every [PLACEHOLDER] and 'To be verified' item, by page."""
    lines = ["# Placeholders and items to verify before launch", "",
             "Generated by tools/build.py. Fill in SITE values in tools/build.py and edit the",
             "page sources in src/pages/, then rebuild. Items marked *To be verified* need",
             "checking against current official sources (DGMA, IMU, the institute).", ""]
    for name, body in pages:
        found = sorted(set(re.findall(r"\[[A-Z][A-Z0-9 /&'().,-]{2,}\]", body)))
        tbv = body.count('class="tbv"')
        if found or tbv:
            lines.append(f"## {name}")
            if found:
                lines.append("Placeholders: " + ", ".join(found))
            if tbv:
                lines.append(f"Items marked 'To be verified': {tbv}")
            lines.append("")
    (ROOT / "PLACEHOLDERS.md").write_text("\n".join(lines), encoding="utf-8")


def wrap_long_cells(page):
    """Wrap long table cells so the CSS can keep their lines under 65 characters."""
    def cell(m):
        text = re.sub(r"<[^>]+>", "", html.unescape(m.group(2))).strip()
        if len(text) <= 60 or re.search(r"<(p|div|ul|ol|dl)\b", m.group(2)):
            return m.group(0)
        return f'{m.group(1)}<span class="cell">{m.group(2)}</span></td>'
    return re.sub(r"(<td\b[^>]*>)(.*?)</td>", cell, page, flags=re.S)


def build():
    layout = (SRC / "layout.html").read_text(encoding="utf-8")
    pages = sorted((SRC / "pages").glob("*.html"))
    written = []
    report = []
    for path in pages:
        name = path.stem
        meta, body = parse_page(path)
        out = ROOT / f"{name}.html"
        root = "/" if name == "404" else "./"  # 404 can be served from any URL
        page = layout
        page = page.replace("{{title}}", html.escape(meta.get("title", SITE["name"])))
        page = page.replace("{{description}}", html.escape(meta.get("description", "")))
        page = page.replace("{{og_image}}", img_url(meta.get("og_image", "hero"), 1200))
        page = page.replace("{{body_class}}", meta.get("body_class", ""))
        page = page.replace("{{nav}}", nav_items(meta.get("nav", ""), root))
        page = page.replace("{{breadcrumb}}", meta.get("crumb", ""))
        # Optional per-page extras: front matter "head_partial: home-head" pulls in
        # src/partials/home-head.html (also start_partial and end_partial).
        for slot in ("head_partial", "start_partial", "end_partial"):
            page = page.replace("{{" + slot + "}}", "{{include:" + meta[slot] + "}}" if meta.get(slot) else "")
        page = page.replace("{{content}}", body)
        page = expand(page, root)
        # Inline the 3D scene. Browsers refuse to load a module script file when a page is
        # opened straight from disk (file://), but an inline module still runs there.
        scene_tag = f'<script type="module" src="{root}assets/js/ship-scene.js"></script>'
        if scene_tag in page:
            scene = (ROOT / "assets/js/ship-scene.js").read_text(encoding="utf-8")
            assert "</script" not in scene.lower()
            page = page.replace(scene_tag, f'<script type="module">\n{scene}\n</script>')
        # The home page carries the same scene as plain text; site.js runs it when it is needed.
        code_tag = '<script type="text/plain" data-ship-code></script>'
        if code_tag in page:
            scene = (ROOT / "assets/js/ship-scene.js").read_text(encoding="utf-8")
            page = page.replace(code_tag, f'<script type="text/plain" data-ship-code>\n{scene}\n</script>')
        # Cache-bust CSS and JS so visitors always get the latest version.
        for asset in ("assets/css/site.css", "assets/js/site.js", "assets/js/ship-scene.js", "assets/js/hero-film.js", "assets/js/scroll-motion.js", "assets/js/more-than-cargo.js"):
            digest = hashlib.md5((ROOT / asset).read_bytes()).hexdigest()[:8]
            page = page.replace(f'{root}{asset}"', f'{root}{asset}?v={digest}"')
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(wrap_long_cells(page), encoding="utf-8")
        report.append((out.name, page))
        written.append(out.relative_to(ROOT).as_posix())
    placeholder_report(report)
    print("Built", len(written), "pages:")
    for w in written:
        print("  ", w)


if __name__ == "__main__":
    build()
