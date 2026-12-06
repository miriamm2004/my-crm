"""
Synthetic data generator for the Lumora Skin CRM project.

Everything here is invented: names are combined at random from common Spanish
first names and surnames, emails use reserved example domains
(example.com / example.org / example.net / *.example), and phone numbers
are random 9-digit strings. No real person's data is used.

The generator injects data-quality defects ON PURPOSE and writes:
  data/web_orders.csv      (online shop orders)
  data/popup_sales.csv     (sales at pop-up stands, no email)
  data/skin_quiz.csv       (online skin quiz, prospects, no phone)
  data/ground_truth.csv    (which true person each source row belongs to)
  data/DEFECTS.md          (exact list and count of injected defects)

Run:  python3 data/generator/generate.py      (seeded, reproducible)
"""
import csv
import random
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path

SEED = 2026
rng = random.Random(SEED)
OUT = Path(__file__).resolve().parent.parent
SNAPSHOT = date(2026, 12, 5)  # last day of data in the extract
START = date(2024, 1, 8)

FIRST = ["María", "Lucía", "Sofía", "Martina", "Paula", "Julia", "Valeria", "Alba",
         "Carmen", "Ana", "Laura", "Marta", "Elena", "Irene", "Sara", "Claudia",
         "Noelia", "Raquel", "Nuria", "Cristina", "Beatriz", "Patricia", "Andrea",
         "Inés", "Rocío", "Ángela", "Lorena", "Silvia", "Eva", "Mónica", "Pilar",
         "Teresa", "Celia", "Ainhoa", "Leire", "Nerea", "Olga", "Rebeca", "Miriam",
         "Daniel", "Pablo", "Javier", "Álvaro", "Sergio", "Adrián", "Hugo", "Diego",
         "Iván", "Rubén", "Óscar", "Marcos", "Jorge", "Mario", "Víctor", "Raúl"]
LAST = ["García", "Fernández", "González", "Rodríguez", "López", "Martínez",
        "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández",
        "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Alonso", "Gutiérrez",
        "Navarro", "Torres", "Domínguez", "Vázquez", "Ramos", "Gil", "Ramírez",
        "Serrano", "Blanco", "Molina", "Morales", "Suárez", "Ortega", "Delgado",
        "Castro", "Ortiz", "Rubio", "Marín", "Sanz", "Iglesias", "Núñez", "Medina",
        "Garrido", "Cortés", "Castillo", "Santos", "Lozano", "Guerrero", "Cano",
        "Prieto", "Méndez", "Cruz", "Calvo", "Gallego", "Vidal", "León", "Herrera"]
CITIES = ["Madrid"] * 5 + ["Barcelona"] * 4 + ["Valencia"] * 2 + ["Sevilla"] * 2 + \
         ["Bilbao", "Málaga", "Zaragoza"]
DOMAINS = ["example.com", "example.org", "example.net", "mail.example", "correo.example"]
SKIN = ["dry", "oily", "combination", "sensitive", "normal"]
CONCERN = ["acne", "pigmentation", "ageing", "redness", "dehydration"]

# sku, name, category, price, replenish_days (None = not replenishable)
PRODUCTS = [
    ("CLN-01", "Gentle Gel Cleanser 150ml", "cleanser", 19.90, 60),
    ("SER-01", "Vitamin C Serum 30ml", "serum", 34.90, 45),
    ("SER-02", "Niacinamide 10% Serum 30ml", "serum", 29.90, 45),
    ("MOI-01", "Barrier Repair Moisturiser 50ml", "moisturiser", 27.90, 60),
    ("SPF-01", "Daily Fluid SPF50 50ml", "sunscreen", 22.90, 40),
    ("MSK-01", "Green Clay Mask 75ml", "mask", 24.90, 90),
    ("KIT-01", "Discovery Kit (5 minis)", "kit", 39.00, None),
    ("ACC-01", "Konjac Sponge", "accessory", 8.50, None),
]
PROD_W = [16, 14, 14, 16, 18, 8, 9, 5]

EVENTS = [  # popup events: (date, name, city)
    (date(2024, 3, 16), "Pop-up Malasaña", "Madrid"),
    (date(2024, 5, 25), "Mercat Born Market", "Barcelona"),
    (date(2024, 9, 21), "Pop-up Ruzafa", "Valencia"),
    (date(2024, 11, 30), "Christmas Market Chamberí", "Madrid"),
    (date(2025, 3, 8), "Beauty Fair Sevilla", "Sevilla"),
    (date(2025, 4, 26), "Pop-up Gràcia", "Barcelona"),
    (date(2025, 6, 14), "Summer Market Bilbao", "Bilbao"),
    (date(2025, 10, 18), "Pop-up Malasaña", "Madrid"),
    (date(2025, 12, 13), "Christmas Market Chamberí", "Madrid"),
    (date(2026, 3, 21), "Pop-up Gràcia", "Barcelona"),
    (date(2026, 5, 16), "Pop-up Ruzafa", "Valencia"),
    (date(2026, 6, 20), "Beauty Fair Málaga", "Málaga"),
    (date(2026, 10, 3), "Pop-up Malasaña", "Madrid"),
    (date(2026, 11, 28), "Christmas Market Chamberí", "Madrid"),
]


def ascii_fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def rand_date(a, b):
    return a + timedelta(days=rng.randint(0, (b - a).days))


# ---------------------------------------------------------------- persons
used_names, used_phones, used_emails = set(), set(), set()


def new_phone():
    while True:
        p = rng.choice("67") + "".join(rng.choice("0123456789") for _ in range(8))
        if p not in used_phones:
            used_phones.add(p)
            return p


def new_email(first, last):
    while True:
        local = ascii_fold(f"{first}.{last}").lower()
        if rng.random() < 0.5:
            local += str(rng.randint(1, 99))
        e = f"{local}@{rng.choice(DOMAINS)}"
        if e not in used_emails:
            used_emails.add(e)
            return e


def new_person(pid, group, first=None, last=None, city=None):
    while first is None:
        f, l = rng.choice(FIRST), rng.choice(LAST)
        if (f, l) not in used_names:
            used_names.add((f, l))
            first, last = f, l
    city = city or rng.choice(CITIES)
    return {"pid": pid, "group": group, "first": first, "last": last, "city": city,
            "email": new_email(first, last), "phone": new_phone(),
            "skin": rng.choice(SKIN), "concern": rng.choice(CONCERN)}


persons = []


def add(group, n):
    out = []
    for _ in range(n):
        p = new_person(f"P{len(persons) + 1:04d}", group)
        persons.append(p)
        out.append(p)
    return out


A = add("web_only", 172)
households = []  # 4 pairs: different people, same phone + surname + city
for _ in range(4):
    a = new_person(f"P{len(persons) + 1:04d}", "web_only_household"); persons.append(a)
    while True:
        f = rng.choice(FIRST)
        if f != a["first"] and (f, a["last"]) not in used_names:
            used_names.add((f, a["last"]))
            break
    b = new_person(f"P{len(persons) + 1:04d}", "web_only_household", f, a["last"], a["city"])
    b["phone"] = a["phone"]
    persons.append(b)
    households += [a, b]
A += households                                 # 180 web-only people
B = add("popup_only", 58)
C = add("quiz_only", 70)
D1 = add("web+quiz", 35)
D2 = add("web+popup", 35)
D3 = add("quiz+popup", 10)
D4 = add("web+quiz+popup", 10)
# 2 homonyms: different people with the same full name and city as a web customer
homonyms = []
for target in rng.sample([p for p in A if p["group"] == "web_only"], 2):
    h = new_person(f"P{len(persons) + 1:04d}", "popup_only_homonym",
                   target["first"], target["last"], target["city"])
    persons.append(h); homonyms.append((h, target))
B += [h for h, _ in homonyms]
# 2 anonymous walk-ins at a pop-up: gave a name and city only
walkins = add("popup_walkin_no_phone", 2)

# 12 web customers who use two different emails with the same phone
two_email = rng.sample([p for p in A if p["group"] == "web_only"], 12)
for p in two_email:
    p["email2"] = new_email(p["first"], p["last"])
    p["group"] = "web_only_two_emails"

# onboarding cohort: 25 web-only customers whose first and only order is recent
cohort = rng.sample([p for p in A if p["group"] == "web_only"], 25)
for p in cohort:
    p["cohort"] = True

# ------------------------------------------------------------- variants
def name_variant(p, messy):
    full = f"{p['first']} {p['last']}"
    if not messy:
        return full
    r = rng.random()
    if r < 0.25:
        return full.upper()
    if r < 0.45:
        return ascii_fold(full).lower()
    if r < 0.6:
        return f" {p['first']}  {p['last']} "
    if r < 0.75:
        return ascii_fold(full).upper()
    return full


def email_variant(e, messy):
    if not messy:
        return e
    r = rng.random()
    if r < 0.3:
        return e.upper()
    if r < 0.55:
        return e[0].upper() + e[1:]
    if r < 0.8:
        return e + "  "
    return " " + e


def phone_variant(ph):
    r = rng.random()
    if r < 0.3:
        return ph
    if r < 0.5:
        return f"+34 {ph[:3]} {ph[3:6]} {ph[6:]}"
    if r < 0.65:
        return f"{ph[:3]}-{ph[3:6]}-{ph[6:]}"
    if r < 0.8:
        return f"0034{ph}"
    if r < 0.9:
        return f"(+34) {ph[:3]} {ph[3:5]} {ph[5:7]} {ph[7:]}"
    return f"{ph[:3]} {ph[3:5]} {ph[5:7]} {ph[7:]}"


OPTIN_YES = ["yes", "Y", "1", "true", "Yes"]
OPTIN_NO = ["no", "N", "0", "false"]


def optin(p, channel, at):
    """A person has a stable intent per channel; ~8% of later rows revoke it."""
    key = f"intent_{channel}"
    if key not in p:
        base = {"email": 0.62, "sms": 0.45}[channel]
        p[key] = rng.random() < base
    if rng.random() < 0.12:
        return ""  # unknown: field left empty
    yes = p[key]
    if yes and at > date(2025, 6, 1) and rng.random() < 0.08:
        p[key] = False  # revoked later
        yes = False
    return rng.choice(OPTIN_YES if yes else OPTIN_NO)


# --------------------------------------------------------------- rows
web, popup, quiz, truth = [], [], [], []


def pick_product():
    return rng.choices(PRODUCTS, weights=PROD_W)[0]


def order_dates(p, n):
    if p.get("cohort"):
        return [rand_date(date(2026, 10, 24), date(2026, 11, 12))]
    first = p.get("first_date") or rand_date(START, date(2026, 10, 1))
    out = [first]
    lapsed = rng.random() < 0.3
    for _ in range(n - 1):
        nxt = out[-1] + timedelta(days=rng.randint(30, 110))
        if nxt > SNAPSHOT or (lapsed and nxt > date(2025, 9, 1)):
            break
        out.append(nxt)
    return out


def n_orders():
    return rng.choices([1, 2, 3, 4, 5, 6], weights=[40, 24, 16, 10, 6, 4])[0]


web_people = A + D1 + D2 + D4
plan = {}
for p in web_people:
    plan[p["pid"]] = order_dates(p, 1 if p.get("cohort") else n_orders())
    while "email2" in p and len(plan[p["pid"]]) < 2:  # two-email people need 2+ orders
        p["first_date"] = rand_date(START, date(2025, 6, 1))
        plan[p["pid"]] = order_dates(p, rng.randint(2, 5))
# top up to exactly 420 web orders by extending repeat customers
while sum(len(v) for v in plan.values()) < 420:
    p = rng.choice([q for q in web_people if not q.get("cohort")])
    last = plan[p["pid"]][-1] + timedelta(days=rng.randint(35, 70))
    if last <= SNAPSHOT:
        plan[p["pid"]].append(last)
while sum(len(v) for v in plan.values()) > 420:
    p = rng.choice([q for q in web_people if len(plan[q["pid"]]) > 2])
    plan[p["pid"]].pop()

wid = 10000
for p in web_people:
    for i, d in enumerate(plan[p["pid"]]):
        wid += 1
        sku, pname, cat, price, _ = pick_product()
        email = p["email"]
        if "email2" in p and i % 2 == 1:
            email = p["email2"]
        messy = p["group"] != "web_only" or rng.random() < 0.25
        web.append({
            "order_id": f"W-{wid}", "customer_name": name_variant(p, messy),
            "email": email_variant(email, messy and rng.random() < 0.5),
            "phone": phone_variant(p["phone"]) if rng.random() < 0.93 or "email2" in p
            or p["group"] == "web_only_household" else "",
            "shipping_city": p["city"], "ordered_at": d.isoformat(),
            "sku": sku, "product_name": pname, "amount_eur": f"{price:.2f}",
            "marketing_optin": optin(p, "email", d), "_pid": p["pid"], "_d": d,
        })

# quiz rows: acquisition before first order for D1/D4; retakes for some
qid = 3000
quiz_people = C + D1 + D3 + D4
invalid_quiz = set(p["pid"] for p in rng.sample(C, 5))
quiz_plan = []
for p in quiz_people:
    if p["pid"] in plan:
        d0 = plan[p["pid"]][0] - timedelta(days=rng.randint(1, 40))
        d0 = max(d0, START)
    else:
        d0 = rand_date(START, SNAPSHOT)
    quiz_plan.append((p, d0))
retakers = rng.sample([p for p in quiz_people if p["pid"] not in invalid_quiz], 25)
for p in retakers:
    quiz_plan.append((p, rand_date(START, SNAPSHOT)))
quiz_plan.sort(key=lambda x: x[1])
for p, d in quiz_plan:
    qid += 1
    if p["pid"] in invalid_quiz:
        local, dom = p["email"].split("@")
        email = f"{local}@{dom.split('.')[0]}"  # missing TLD -> unusable
    else:
        email = email_variant(p["email"], rng.random() < 0.6)
    full_name = p in D3 or rng.random() < 0.7
    name = name_variant(p, rng.random() < 0.5) if full_name else p["first"]
    ts = datetime(d.year, d.month, d.day, rng.randint(8, 23), rng.randint(0, 59))
    quiz.append({
        "quiz_id": f"Q-{qid}", "name": name, "email": email, "city": p["city"],
        "skin_type": p["skin"], "main_concern": p["concern"],
        "completed_at": ts.strftime("%Y-%m-%dT%H:%M:%S"),
        "newsletter_consent": rng.choice(["true", "false"]) if rng.random() < 0.3
        else ("true" if p.setdefault("intent_email", rng.random() < 0.7) else "false"),
        "_pid": p["pid"], "_d": d,
    })

# popup rows
pid_ = 5000
popup_people = B + D2 + D3 + D4
pop_plan = []
for p in popup_people:
    local_events = [e for e in EVENTS if e[2] == p["city"]] or EVENTS
    k = 2 if rng.random() < 0.25 else 1
    for e in rng.sample(local_events, min(k, len(local_events))):
        pop_plan.append((p, e))
while len(pop_plan) < 144:  # top up: some people buy at more events
    p = rng.choice(popup_people)
    pop_plan.append((p, rng.choice(EVENTS)))
while len(pop_plan) > 144:  # trim only people who have 2+ rows
    counts = {}
    for q, _ in pop_plan:
        counts[q["pid"]] = counts.get(q["pid"], 0) + 1
    idx = next(i for i, (q, _) in enumerate(pop_plan) if counts[q["pid"]] > 1)
    pop_plan.pop(idx)
for w in walkins:
    pop_plan.append((w, rng.choice([e for e in EVENTS if e[2] == w["city"]] or EVENTS)))
# 4 rows where a known web customer bought at a pop-up but gave no phone
no_phone_known = rng.sample(D2 + D4, 4)
for p in no_phone_known:
    pop_plan.append((p, rng.choice([e for e in EVENTS if e[2] == p["city"]] or EVENTS), "nophone"))
pop_plan = [x if len(x) == 3 else (x[0], x[1], "") for x in pop_plan]
pop_plan.sort(key=lambda x: x[1][0])

for p, (d, ev, evcity), flag in pop_plan:
    pid_ += 1
    sku, pname, cat, price, _ = pick_product()
    phone = "" if (p in walkins or flag == "nophone") else phone_variant(p["phone"])
    popup.append({
        "sale_id": f"P-{pid_}", "buyer_name": name_variant(p, rng.random() < 0.6),
        "phone": phone, "city": p["city"], "sold_at": d.strftime("%d/%m/%Y"),
        "event": ev, "sku": sku, "product_name": pname,
        "amount_eur": f"{price * 0.9:.2f}", "sms_optin": optin(p, "sms", d),
        "_pid": p["pid"], "_d": d,
    })

# ---------------------------------------------------- inject row defects
# 25 web rows with empty email (person must have another row with email+phone,
# and must not be a two-email or household person)
multi = [r for r in web if sum(1 for x in web if x["_pid"] == r["_pid"]) >= 2
         and r["phone"] and not any(r["_pid"] == p["pid"] for p in two_email + households)]
seen_pid = {}
empty_email_rows = []
for r in rng.sample(multi, len(multi)):
    if len(empty_email_rows) == 25:
        break
    others = [x for x in web if x["_pid"] == r["_pid"] and x is not r and x["email"].strip()]
    if seen_pid.get(r["_pid"]) or not others:
        continue
    seen_pid[r["_pid"]] = True
    r["email"] = ""
    empty_email_rows.append(r)

# 8 web rows with the phone typed into the name field (phone field empty)
cands = [r for r in web if r["email"].strip() and r not in empty_email_rows and r["phone"]
         and not any(r["_pid"] == p["pid"] for p in households)]
phone_in_name = rng.sample(cands, 8)
for r in phone_in_name:
    r["customer_name"] = r["phone"]
    r["phone"] = ""

# 15 exact duplicate rows in web orders
dups = [dict(r) for r in rng.sample(web, 15)]
web_all = web + dups
rng.shuffle(web_all)
web_all.sort(key=lambda r: r["order_id"])


# ---------------------------------------------------------------- write
def write(name, rows, cols):
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


write("web_orders.csv", web_all, ["order_id", "customer_name", "email", "phone",
      "shipping_city", "ordered_at", "sku", "product_name", "amount_eur", "marketing_optin"])
write("popup_sales.csv", popup, ["sale_id", "buyer_name", "phone", "city", "sold_at",
      "event", "sku", "product_name", "amount_eur", "sms_optin"])
write("skin_quiz.csv", quiz, ["quiz_id", "name", "email", "city", "skin_type",
      "main_concern", "completed_at", "newsletter_consent"])

with open(OUT / "ground_truth.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["source_name", "source_row_id", "true_person_id", "person_group"])
    grp = {p["pid"]: p["group"] for p in persons}
    for r in web:
        w.writerow(["web_orders", r["order_id"], r["_pid"], grp[r["_pid"]]])
    for r in popup:
        w.writerow(["popup_sales", r["sale_id"], r["_pid"], grp[r["_pid"]]])
    for r in quiz:
        w.writerow(["skin_quiz", r["quiz_id"], r["_pid"], grp[r["_pid"]]])

with open(OUT / "products.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["sku", "product_name", "category", "list_price_eur", "replenish_days"])
    for s, n, c, pr, rd in PRODUCTS:
        w.writerow([s, n, c, f"{pr:.2f}", rd if rd else ""])

# ------------------------------------------------------- defect report
src_of = {}
for name, rows in (("web", web), ("popup", popup), ("quiz", quiz)):
    for r in rows:
        src_of.setdefault(r["_pid"], set()).add(name)
multi_src = [k for k, v in src_of.items() if len(v) > 1]
empty_optin = sum(1 for r in web if r["marketing_optin"] == "") + \
              sum(1 for r in popup if r["sms_optin"] == "")
first_name_only = sum(1 for r in quiz if " " not in r["name"].strip())

report = f"""# Injected defects (ground truth)

Generated by `data/generator/generate.py` with seed {SEED}. Snapshot date of the
extract: {SNAPSHOT.isoformat()}. All data is invented.

## Row counts

| File | Rows | Of which exact duplicates |
|---|---|---|
| web_orders.csv | {len(web_all)} | {len(dups)} |
| popup_sales.csv | {len(popup)} | 0 |
| skin_quiz.csv | {len(quiz)} | 0 |
| **Total** | **{len(web_all) + len(popup) + len(quiz)}** | **{len(dups)}** |

True number of distinct people behind all rows: **{len(persons)}**.

## People by where they appear

| Group | People |
|---|---|
| Web orders only | {len(A)} (incl. {len(two_email)} with two emails and {len(households)} in 4 shared-phone households) |
| Pop-up only | {len(B)} (incl. {len(homonyms)} homonyms of a web customer) |
| Pop-up walk-ins with no phone | {len(walkins)} |
| Skin quiz only | {len(C)} |
| Web + quiz | {len(D1)} |
| Web + pop-up | {len(D2)} |
| Quiz + pop-up | {len(D3)} |
| Web + quiz + pop-up | {len(D4)} |
| **People in more than one file** | **{len(multi_src)}** |

## Defects injected on purpose

| # | Defect | Count | What the CRM should do |
|---|---|---|---|
| 1 | People appearing in more than one file, written inconsistently (case, accents, extra spaces, phone formats) | {len(multi_src)} people | Normalise, then link |
| 2 | Web customers who used two different emails with the same phone (same name) | {len(two_email)} people | Pass 3: merge and flag |
| 3 | Households: two different people sharing one phone, different first names and emails | 4 pairs ({len(households)} people) | Pass 3 safeguard: do NOT merge, send to review |
| 4 | Dates in three formats: `yyyy-mm-dd` (web), `dd/mm/yyyy` (pop-up), ISO timestamp (quiz) | all rows | Parse to one date type |
| 5 | Web orders with an empty email (phone present) | {len(empty_email_rows)} rows | Pass 2: resolve by phone |
| 6 | Web orders with the phone typed into the name field (phone field empty) | {len(phone_in_name)} rows | Name normalises to null; never guess the phone from it |
| 7 | Exact duplicate rows in web orders | {len(dups)} rows | Drop before resolution, count them |
| 8 | Pop-up sales with no phone from known web customers (name + city only) | {len(no_phone_known)} rows | Pass 4: review queue, not merged |
| 9 | Pop-up walk-ins with no phone and nobody to match | {len(walkins)} rows | Pass 5: own contact, unreachable |
| 10 | Homonyms: different people with the same full name and city | {len(homonyms)} people | Pass 4 proposes them; a reviewer must reject |
| 11 | Quiz + pop-up people with no shared email or phone | {len(D3)} people | Only name + city connects them: review queue |
| 12 | Quiz emails missing the domain ending (e.g. `name@example`) | {len(invalid_quiz)} rows | Email normalises to null |
| 13 | Quiz answers with only a first name | {first_name_only} rows | Name kept, cannot be used for pass 4 |
| 14 | Opt-in fields written inconsistently (`yes/Y/1/true`, `no/N/0/false`) or left empty | {empty_optin} empty | Empty = unknown = no consent |
| 15 | Phone formats: `612345678`, `+34 612 345 678`, `612-345-678`, `0034612345678`, `(+34) 612 34 56 78` | many | Normalise to `+34XXXXXXXXX` |

## What a perfect resolution would give

- {len(persons)} people.
- Expected result of the 5-pass rule: {len(persons)} + {len(D3)} (quiz+pop-up people split in two)
  + {len(no_phone_known)} (no-phone pop-up rows of known customers) = **{len(persons) + len(D3) + len(no_phone_known)} contacts**,
  with those {len(D3) + len(no_phone_known)} extra contacts waiting in the review queue.
  The rule is deliberately cautious: it prefers a known duplicate in a review queue
  to a wrong merge.
"""
(OUT / "DEFECTS.md").write_text(report, encoding="utf-8")
print(report)
