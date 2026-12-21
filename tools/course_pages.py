"""Generates src/pages/courses--*.html from the course data below.

Edit the data here, then run:  python tools/course_pages.py && python tools/build.py
Eligibility is indicative: confirm every item against the current
Directorate General of Shipping notice and the institute's prospectus.
"""
from pathlib import Path

TBC = '<span class="tbc">to be confirmed</span>'

COURSES = [
    {
        "slug": "deck-officer", "key": "deck", "name": "Deck Officer",
        "title": "Deck Officer Courses: B.Sc Nautical Science and DNS",
        "description": "Become a Merchant Navy deck officer through B.Sc Nautical Science (3 years) or DNS (1 year) after 12th with PCM. Indicative eligibility, admission route and career path.",
        "hero": "officers-nav", "figure": "bridge",
        "lede": "Navigate the ship, manage cargo and lead the deck team, with a clear path towards command as Master.",
        "facts": [("Duration", "3 years (B.Sc) or 1 year (DNS)"), ("Entry level", "After 12th with PCM"),
                  ("Entrance", "IMU-CET and company tests"), ("Department", "Deck")],
        "overview": [
            "Deck officers are responsible for navigation, watchkeeping on the bridge, cargo operations, safety equipment and the deck crew. It is the route for students who want to command a ship one day.",
            "There are two common pre-sea routes after 12th: the three-year B.Sc Nautical Science degree and the one-year Diploma in Nautical Science (DNS). Both are followed by onboard training as a deck cadet before the first Certificate of Competency (CoC) exam.",
        ],
        "programmes": [
            ("B.Sc Nautical Science", "3 years", "Degree with pre-sea training, then sea time as a deck cadet."),
            ("Diploma in Nautical Science (DNS)", "1 year", "Pre-sea diploma, usually with company sponsorship, then sea time as a deck cadet."),
        ],
        "learn": ["Navigation and chartwork", "Ship stability and cargo work", "Bridge equipment and watchkeeping",
                  "Maritime law and safety", "Seamanship", "STCW basic safety training"],
        "eligibility": ["12th with Physics, Chemistry and Maths, with 60% average in PCM",
                        "At least 50% in English (10th or 12th)", "Age between 17 and 25 at the time of admission",
                        "Unmarried at the time of admission, for some institutes and sponsors",
                        "Medical and eyesight standards set by DG Shipping, including normal colour vision"],
        "admission": ["Appear for the IMU-CET entrance test", "Apply to approved institutes or for company sponsorship",
                      "Clear any company written test and interview", "Pass the DG-approved medical examination",
                      "Complete documents and join the course"],
        "ladder": ["Deck Cadet", "Third Officer", "Second Officer", "Chief Officer", "Master"],
    },
    {
        "slug": "marine-engineering", "key": "engine", "name": "Marine Engineering",
        "title": "Marine Engineering Courses: B.Tech and GME",
        "description": "Become a marine engineer through B.Tech Marine Engineering (4 years) after 12th with PCM, or GME (1 year) after a mechanical engineering degree.",
        "hero": "engine-pipes", "figure": "engine-wheel",
        "lede": "Run the main engine, generators and every system that keeps a ship moving, with a path to Chief Engineer.",
        "facts": [("Duration", "4 years (B.Tech) or 1 year (GME)"), ("Entry level", "After 12th with PCM, or mechanical graduates"),
                  ("Entrance", "IMU-CET and company tests"), ("Department", "Engine")],
        "overview": [
            "Marine engineers operate and maintain the ship's propulsion engine, power generation, pumps, boilers and all auxiliary machinery. It suits students who enjoy mechanics, problem-solving and hands-on technical work.",
            "Students join after 12th through the four-year B.Tech Marine Engineering degree. Graduates in mechanical engineering can take the one-year Graduate Marine Engineering (GME) course instead.",
        ],
        "programmes": [
            ("B.Tech Marine Engineering", "4 years", "Engineering degree after 12th with PCM, including workshop and simulator training."),
            ("Graduate Marine Engineering (GME)", "1 year", "Conversion course for B.E. or B.Tech Mechanical graduates. Eligibility details " + TBC + "."),
        ],
        "learn": ["Marine diesel engines", "Thermodynamics and heat engines", "Ship construction",
                  "Marine electrical systems", "Workshop practice and maintenance", "STCW basic safety training"],
        "eligibility": ["For B.Tech: 12th with Physics, Chemistry and Maths, with 60% average in PCM",
                        "At least 50% in English (10th or 12th)", "Age between 17 and 25 at the time of admission",
                        "For GME: degree in Mechanical engineering. Minimum marks and age limit " + TBC,
                        "Medical and eyesight standards set by DG Shipping"],
        "admission": ["Appear for the IMU-CET entrance test (for B.Tech)", "Apply to approved institutes or for company sponsorship",
                      "Clear any company written test and interview", "Pass the DG-approved medical examination",
                      "Complete documents and join the course"],
        "ladder": ["Trainee Marine Engineer", "Fourth Engineer", "Third Engineer", "Second Engineer", "Chief Engineer"],
    },
    {
        "slug": "eto", "key": "eto", "name": "Electro-Technical Officer",
        "title": "Electro-Technical Officer (ETO) Course",
        "description": "Join the Merchant Navy as an Electro-Technical Officer after a degree or diploma in Electrical or Electronics engineering. Course overview, indicative eligibility and career path.",
        "hero": "switchboard", "figure": "electrical",
        "lede": "Look after the ship's electrical power, electronics, automation and navigation equipment.",
        "facts": [("Duration", "About 4 months (pre-sea)"), ("Entry level", "Electrical or Electronics graduates"),
                  ("Entrance", "Institute or company selection"), ("Department", "Electrical")],
        "overview": [
            "The Electro-Technical Officer (ETO) is the ship's specialist for generators, switchboards, motors, control systems, automation and electronic equipment on the bridge and in the engine room.",
            "Entry is through a short pre-sea ETO course for students who already hold a degree or diploma in Electrical, Electronics or a related engineering branch.",
        ],
        "programmes": [
            ("Pre-sea ETO course", "About 4 months", "Course duration and structure vary by institute: " + TBC + "."),
        ],
        "learn": ["Marine power generation and distribution", "High-voltage safety", "Motors, drives and control systems",
                  "Automation and alarm systems", "Bridge and navigation electronics", "STCW basic safety training"],
        "eligibility": ["Degree or diploma in Electrical, Electronics or a related engineering branch",
                        "Minimum marks " + TBC, "Age limit " + TBC, "Medical and eyesight standards set by DG Shipping"],
        "admission": ["Shortlist approved institutes or sponsoring companies", "Clear the institute or company selection process",
                      "Pass the DG-approved medical examination", "Complete documents and join the course"],
        "ladder": ["Trainee ETO", "Electro-Technical Officer"],
    },
    {
        "slug": "gp-rating", "key": "gp", "name": "GP Rating",
        "title": "GP Rating Course After 10th",
        "description": "General Purpose Rating is a 6-month pre-sea course after 10th for work on deck and in the engine room. Indicative eligibility, admission route and career path.",
        "hero": "deck-crew", "figure": "crew-teal",
        "lede": "The quickest route to sea after 10th, working on deck and in the engine room as part of the ship's crew.",
        "facts": [("Duration", "6 months"), ("Entry level", "After 10th"),
                  ("Entrance", "Institute or company selection"), ("Department", "Deck and engine")],
        "overview": [
            "General Purpose (GP) Ratings are trained to work in both the deck and engine departments: mooring, maintenance, cargo work, watchkeeping support and engine room duties under the officers.",
            "It is a practical route for students who want to go to sea sooner, or who do not have 12th with PCM. Progression depends on sea service, experience and further certification.",
        ],
        "programmes": [
            ("General Purpose Rating", "6 months", "Pre-sea residential course covering deck and engine room basics."),
        ],
        "learn": ["Seamanship and mooring", "Deck and engine room maintenance", "Basic engineering and tools",
                  "Fire fighting and survival at sea", "Ship routines and safety", "STCW basic safety training"],
        "eligibility": ["10th pass with at least 40% marks", "At least 40% in English",
                        "Age between 17.5 and 25 at the time of admission", "Medical and eyesight standards set by DG Shipping"],
        "admission": ["Apply to approved institutes, some of which hold their own entrance test", "Clear the selection process",
                      "Pass the DG-approved medical examination", "Complete documents and join the course"],
        "ladder": ["Trainee Rating", "Ordinary Seaman or Wiper", "Able Seaman or Oiler", "Bosun or Fitter"],
    },
    {
        "slug": "catering", "key": "catering", "name": "Catering",
        "title": "Maritime Catering Course (CCMC)",
        "description": "Certificate Course in Maritime Catering (CCMC) prepares students after 10th for the ship's galley and catering department.",
        "hero": "galley", "figure": "crew-teal",
        "lede": "Feed and care for the crew from the ship's galley, in a role that every ship depends on.",
        "facts": [("Duration", "6 months"), ("Entry level", "After 10th"),
                  ("Entrance", "Institute selection"), ("Department", "Catering")],
        "overview": [
            "The catering department prepares meals for the whole crew, manages provisions and stores, and keeps the galley and accommodation clean and hygienic.",
            "The Certificate Course in Maritime Catering (CCMC) is the usual pre-sea route into this department.",
        ],
        "programmes": [
            ("Certificate Course in Maritime Catering (CCMC)", "6 months", "Pre-sea course in galley operations, hygiene and service."),
        ],
        "learn": ["Cooking and baking", "Food safety and hygiene", "Stores and provisions management",
                  "Galley operations at sea", "STCW basic safety training"],
        "eligibility": ["10th pass", "Minimum marks " + TBC, "Age limit " + TBC, "Medical standards set by DG Shipping"],
        "admission": ["Apply to approved institutes", "Clear the selection process",
                      "Pass the DG-approved medical examination", "Complete documents and join the course"],
        "ladder": ["Trainee Steward or Cook", "Messman or Steward", "Cook", "Chief Cook"],
    },
]


def li(items):
    return "\n".join(f"              <li>{i}</li>" for i in items)


def render(c):
    facts = "\n".join(f"        <div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in c["facts"])
    overview = "\n".join(f"            <p>{p}</p>" for p in c["overview"])
    rows = "\n".join(f"                <tr><td>{n}</td><td>{d}</td><td>{x}</td></tr>" for n, d, x in c["programmes"])
    ladder = "\n".join(f"              <li>{r}</li>" for r in c["ladder"])
    aside = "\n".join(f"              <div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in c["facts"][:3])
    return f"""---
title: {c['title']} | XYZ
description: {c['description']}
nav: courses
og_image: {c['hero']}
---
    <section class="page-hero page-hero--short" aria-labelledby="page-title">
      <div class="page-hero__media">{{{{photo:{c['hero']}|100vw|eager}}}}</div>
      <div class="container page-hero__content">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="{{{{root}}}}">Home</a><span aria-hidden="true">/</span><a href="{{{{root}}}}courses/">Courses</a><span aria-hidden="true">/</span><span aria-current="page">{c['name']}</span></nav>
        <h1 id="page-title">{c['name']}</h1>
        <p class="lede">{c['lede']}</p>
      </div>
    </section>

    <div class="container">
      <dl class="facts">
{facts}
      </dl>
    </div>

    <section class="section">
      <div class="container detail">
        <article class="prose">
          <h2>Overview</h2>
{overview}

          <h2>Programmes</h2>
          <div class="table-wrap">
            <table class="programmes">
              <thead><tr><th scope="col">Programme</th><th scope="col">Duration</th><th scope="col">About</th></tr></thead>
              <tbody>
{rows}
              </tbody>
            </table>
          </div>

          <h2>What you will learn</h2>
          <ul>
{li(c['learn'])}
          </ul>

          <figure>
            {{{{photo:{c['figure']}|(max-width: 1120px) 100vw, 60vw}}}}
          </figure>

          <h2>Indicative eligibility</h2>
          <ul>
{li(c['eligibility'])}
          </ul>
          <p class="note"><strong>Please note:</strong> these criteria are indicative. Final eligibility is decided by the Directorate General of Shipping, the Indian Maritime University and the institute, and can change each year.</p>

          <h2>Admission route</h2>
          <ul>
{li(c['admission'])}
          </ul>

          <h2>Career path</h2>
          <p>Progression depends on sea service, Certificate of Competency exams and the shipping company.</p>
          <ol class="ladder">
{ladder}
          </ol>
        </article>

        <aside class="aside-card" aria-labelledby="aside-title">
          <h2 id="aside-title">Talk to a counsellor</h2>
          <p>Get a free one-to-one session about the {c['name']} route and whether it suits you.</p>
          <a class="btn btn--gold" href="{{{{root}}}}contact/?course={c['key']}">Book free counselling</a>
          <a class="btn btn--outline-light" href="{{{{root}}}}eligibility/">Check your eligibility</a>
          <hr>
          <dl>
{aside}
          </dl>
        </aside>
      </div>
    </section>

{{{{include:cta}}}}
"""


if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "src" / "pages"
    for c in COURSES:
        (out / f"courses--{c['slug']}.html").write_text(render(c), encoding="utf-8")
        print("wrote", f"courses--{c['slug']}.html")
