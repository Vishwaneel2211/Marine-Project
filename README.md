# XYZ Maritime Careers website

A static, multi-page site (plain HTML, CSS and JavaScript). Every page has its own URL:

| URL | Source file |
| --- | --- |
| `/` | `src/pages/index.html` |
| `/about/` | `src/pages/about.html` |
| `/courses/` | `src/pages/courses.html` |
| `/courses/deck-officer/`, `/courses/marine-engineering/`, `/courses/eto/`, `/courses/gp-rating/`, `/courses/catering/` | generated from `tools/course_pages.py` |
| `/process/`, `/careers/`, `/fees/`, `/sponsorship/`, `/eligibility/`, `/contact/` | `src/pages/<name>.html` |
| `/404.html` | `src/pages/404.html` |

## Editing

1. Edit files in `src/` (shared header and footer: `src/layout.html`; closing banner: `src/partials/cta.html`).
2. Course detail pages: edit the data in `tools/course_pages.py`, then run `python tools/course_pages.py`.
3. Rebuild: `python tools/build.py`. This writes the `index.html` files that get published. Do not edit those directly.

Styles live in `assets/css/site.css`. Behaviour (header, menu, forms, eligibility rules, course finder) lives in `assets/js/site.js`.

## Placeholders to replace before launch

- **Contact details**: the `SITE` settings at the top of `tools/build.py` (phone, WhatsApp number, email, address, hours).
- **Fees**: every `to be added` item in `src/pages/fees.html`, including refund terms.
- **Course criteria marked `to be confirmed`**: ETO, GME and CCMC marks and age limits in `tools/course_pages.py`, `src/pages/courses.html` and `src/pages/index.html`. The eligibility checker rules are in the `RULES` object in `assets/js/site.js`.
- All eligibility shown is indicative. Check it against the current DG Shipping notice and IMU-CET information each year.

## Forms

The contact and eligibility forms work in the browser only. The contact form shows a confirmation and offers to send the details on WhatsApp. To receive enquiries automatically, connect a form service or CRM where marked in `assets/js/site.js`.

## Preview

Folder-style links (`/about/`) need a web server, so double-clicking `index.html` will not work. To preview locally:

```
python -m http.server 5173
```

Then open http://localhost:5173. Any static host (Netlify, Vercel, GitHub Pages, cPanel) works for publishing.

## 3D ship voyage (home page)

The home page opens with a live 3D container ship (240 m, modelled in code at real scale) (`assets/js/ship-scene.js`, Three.js r165 loaded from jsDelivr). As visitors scroll, the camera tours five stops (bridge, funnel/engine room, radar, mooring deck, galley), and each stop links to its course page. The tour ends on an aerial shot.

- **Change a camera stop:** edit the `KEYS` list near the top of `ship-scene.js`. Each entry sets the target point, angle (`az`), distance, height, field of view and the label of its hotspot. `pm`/`pv` tune framing on phones.
- **Change the text:** edit the `voyage__step` cards in `src/pages/index.html`. Keep one card per `KEYS` entry.
- **Fallbacks:** if WebGL fails or the visitor has Data Saver on, the aerial photo poster stays in place. With reduced motion turned on, the ship stops moving and the camera cuts between stops instead of gliding.
- The hull lettering and funnel logo use the dummy "XYZ" brand. No real shipping line is shown.

## Photos

Photos are loaded from the Unsplash CDN under the free Unsplash License (credit in the footer). The image list and alt text are in the `IMAGES` setting in `tools/build.py`. Before launch, you can download them and host them yourself if you prefer.

## Homepage hero: the bridge ring

- The hero is a porthole into the 3D scene: `KEYS[0]` in `assets/js/ship-scene.js` is a camera on the bridge looking over the cargo to the bow. Scrolling to the "Tour the ship" stop opens the circle out to full screen (`irisUpdate` in `assets/js/site.js`).
- The compass dial ticks are generated in `site.js`; rotation speed is `.bridge-ring__dial` (720s per turn) and the sweep glow is `.bridge-ring__sweep` (9s) in `site.css`.
- The course console reads its numbers from `COURSES` in `site.js`, which uses the same course facts as the course pages. Keep them in sync if a course changes.
- The radar timeline (01–04) is in `src/pages/index.html`; the hover text is each step's `.radar__badge`.
- Fonts: Playfair Display (headings), JetBrains Mono (labels), Manrope (body).
- The mockup's "94.2% success rate", "Partner fleets: Global" and "DG Shipping aligned" were not used, because they are unverified claims. Add real figures only once they can be backed up.
