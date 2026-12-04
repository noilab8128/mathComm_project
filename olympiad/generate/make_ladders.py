"""
Ladders from idea cards (docs/PROBLEM_GENERATION.md §10).

For each picked card, Claude writes one ladder in the LADDER_RULES_v2 format and a verify script. The ladder then
gets the same checks as a hand-made one, run here on the computer and not by the model:
  format (the importer's own parser and checks), lint_ladders.py (0 errors), hints (an Example, one per step, two for
  the Challenge, no answer inside a hint), and the verify script (run here: every answer must be recomputed).
A ladder that fails gets one chance to fix the listed problems. Ladders that pass are uploaded with source
"MathQuest Ladders auto"; new problems stay hidden from students until a reviewer approves them on /admin/reviews
(supabase/sql/problem_visibility.sql), and the upload is undone if they would be visible.

Local use (from olympiad/, no AI calls):
  python3 generate/make_ladders.py --check LADDER.md --verify VERIFY.py --key AU1 --category 109   # run the checks
  python3 generate/make_ladders.py --upload-draft AU3     # upload a draft from a test run, after reading it
"""

from __future__ import annotations

import argparse
import contextlib
import io
import json
import random
import re
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from fractions import Fraction
from pathlib import Path

from common import (AUTO_SOURCE, CODE_EXECUTION, LADDERS, ClaudeError, Supabase, ask_claude, cached_system,
                    tagged)

import import_ladders_v2 as v2  # noqa: E402  (olympiad/ladders, on sys.path via common)
import lint_ladders  # noqa: E402
import subdomains  # noqa: E402
from build_review_pdf import parse, section  # noqa: E402
from import_guides_hints import hint_items, leaks  # noqa: E402
from import_ladders import DIFFICULTY_BY_LEVEL  # noqa: E402

KEY_PREFIX = "AU"  # AU1, AU2, ... (hand-made ladders use 0, A-Z, AA, AB, P1-P41)
EST_COST_PER_LADDER = 3.0  # USD, used to stop before the cost limit
REPAIRS = 1
VERIFY_TIMEOUT = 300  # seconds


# ---- the prompt ---------------------------------------------------------------------------------------------------
def example_ladder() -> str:
    text = (LADDERS / "v2" / "LADDERS_v2_batch8.md").read_text(encoding="utf-8")
    start = text.index("### Ladder P37")
    return text[start:text.index("\n---", start)].strip()


LESSONS = """Lessons from the human review of the first 238 problems (follow them exactly):
1. On the site each step is shown with only the Setup and that step's own text. Never point to another step ("of
   Step 2", "in Step 2", "previous step", "the same list"). Repeat every condition the step needs. Write "the same
   triangle" (or list, board, ...) only when that object is defined in the Setup.
2. The Setup may contain an example, but the example must not be the answer or the question of any step.
3. One word has one meaning in the whole ladder (for example "sum" for the whole total and "partial sum" for a
   running total, explained in words). Say whether 0 counts, whether a number may be used twice, whether a case that
   already satisfies the condition counts, and every geometric condition (for example "the sides do not cross").
4. Write mathematics in Unicode: xₖ₊₁, x², ⌊x⌋, √2, ≤, ≠, ×, …. Never LaTeX (no x_{k+1}, x^a, \\frac, no dollar signs).
5. The Answer column holds one number: an integer or a fraction a/b in lowest terms. No units, no words, no decimals.
   The site adds "Answer with a single number, such as 42 or 3/8." to every problem: do not write it yourself.
6. Every fact a step gives comes with its reason in a sentence (rule 5.9). Never "It is known that" or "It turns out".
7. Level labels: exactly one of MATHCOUNTS, AMC 8, AMC 10, AMC 12, AIME (see the level guide). The Challenge is AMC 12
   or AIME.
8. Table cells must not contain the character "|". Do not put a line "---" inside the ladder block.
9. Hints, in a **Hints** section at the end of the block:
   - "- Example: ..." exactly one line: the Setup worked out with other numbers than every step and the Challenge. It
     is shown as the first hint of every problem of the ladder, so it must not reveal any answer.
   - "- Step 1: ...", one line per step, and two "- Challenge: ..." lines. A hint points to the next move and never
     contains the answer.
10. **Idea card:** names the card (internal, not shown). **Similar olympiad problems** cites the card's source problem
    (competition, year, number, one sentence in our words, marked *(Strong)* or *(Related)*); never quote it.
11. **Similar problems on our site** may name ladders from the list you are given; write "none yet" if none fits."""

REPLY_FORMAT = """Reply format. Work as long as you need: solve the Challenge yourself, then use the code execution tool
to run your verify script and fix everything that fails. Then end your reply with exactly these three blocks:

<ladder_markdown>
### Ladder KEY — Name
(the whole ladder block in the format of the example: Idea card, Setup, the table, Problem analysis, Logic flow, Our
full solution, Short solutions, Similar olympiad problems, Similar problems on our site, Explore, Proof problem
(optional), Research field, Hints)
</ladder_markdown>
<category>the level-3 category id, a number from the list</category>
<verify_python>
(a Python 3 script, standard library only: no files, no network, no input; it must finish in under two minutes)
- Recompute every answer from scratch (brute force where possible, and the Challenge two ways when possible) and
  every number in the analysis, the flow, the solutions and the Example hint.
- Use check(name, got, want) for each claim, printing "ok" or "FAIL", like the example below.
- The last line it prints must be: ANSWERS_JSON: {"Step 1": "8", "Step 2": "144", ..., "Challenge": "199"} with the
  values the code computed (never typed in), in the same form as the Answer column.
- Exit with status 1 if any check fails.
</verify_python>

Example verify script style:
```python
checks = []
def check(name, got, want):
    checks.append(got == want)
    print(f"{'ok ' if got == want else 'FAIL'} {name}: got {got}, want {want}")
```"""


def system_prompt() -> str:
    rules = (LADDERS / "LADDER_RULES_v2.md").read_text(encoding="utf-8")
    levels = (LADDERS / "LEVEL_GUIDE.md").read_text(encoding="utf-8")
    return (
        "You write ladders for MathQuest, a site that teaches problem solving. A ladder is one hard problem (the "
        "Challenge) whose solution is cut into short-answer steps. You get one idea card and write one complete, "
        "new ladder built on its idea. Never copy the source problem; write everything in your own words.\n\n"
        f"# The ladder rules\n\n{rules}\n\n# How a step gets its level label\n\n{levels}\n\n# {LESSONS}\n\n"
        f"# Example of a finished ladder (reviewed and live on the site)\n\n{example_ladder()}\n\n# {REPLY_FORMAT}")


def level3_categories() -> dict:
    """{id: "Level 1 > Level 2 > Level 3"} for every subdomain a ladder may take."""
    names, parent = subdomains._names(), subdomains._parent()
    out = {}
    for cid in names:
        if cid in parent and parent[cid] in parent and parent[parent[cid]] not in parent:
            out[cid] = " > ".join(n for _, n in subdomains.category_chain(cid))
    return dict(sorted(out.items(), key=lambda kv: kv[1]))


def user_prompt(card: dict, key: str, categories: dict, names: list) -> str:
    seeds = "\n".join(f"  - {s.get('level', '')}: {s.get('idea', '')}" for s in card.get("ladder_seeds") or [])
    cats = "\n".join(f"{cid}: {path}" for cid, path in categories.items())
    return (
        f"Ladder key: {key}\n\n"
        f"Idea card {card['source_ref']} ({card.get('competition') or 'source not recorded'}), area {card['area']}, "
        f"difficulty {card.get('difficulty')}:\n"
        f"- Title: {card['title']}\n- Key idea: {card['key_idea']}\n- Surprise: {card.get('surprise') or '-'}\n"
        f"- Reformulation: {card.get('reformulation') or '-'}\n"
        f"- Techniques: {', '.join(card.get('techniques') or []) or '-'}\n"
        f"- Prerequisites: {', '.join(card.get('prerequisites') or []) or '-'}\n- Ladder seeds:\n{seeds or '  -'}\n\n"
        f"Level-3 categories (choose one id for <category>):\n{cats}\n\n"
        f"Ladders already on the site (do not reuse a name; cite related ones under Similar problems on our site):\n"
        f"{'; '.join(names)}")


# ---- checks (no AI) -------------------------------------------------------------------------------------------------
def as_fraction(s: str):
    s = re.sub(r"[\s,]", "", str(s)).replace("−", "-").strip("*")
    try:
        return Fraction(s)
    except (ValueError, ZeroDivisionError):
        return None


def run_verify(code: str) -> tuple[int, str]:
    """Run the verify script with no secrets: empty environment, temporary folder, time limit."""
    code = re.sub(r"^```(?:python)?\s*\n|\n```\s*$", "", code.strip())
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "verify.py"
        path.write_text(code, encoding="utf-8")
        try:
            r = subprocess.run([sys.executable, "-I", str(path)], cwd=tmp, capture_output=True, text=True,
                               timeout=VERIFY_TIMEOUT, env={"PATH": "/usr/bin:/bin", "PYTHONIOENCODING": "utf-8"})
        except subprocess.TimeoutExpired:
            return -1, f"timed out after {VERIFY_TIMEOUT} s"
    return r.returncode, (r.stdout + ("\n" + r.stderr if r.stderr else ""))[-6000:]


def check_ladder(md: str, verify_py: str, key: str, category, taken_names: set) -> tuple[list, list, dict]:
    """(errors, warnings, details). Errors block the upload; warnings are shown to the reviewer."""
    errors, warnings, details = [], [], {}
    blocks = re.split(r"^### Ladder ", md, flags=re.M)[1:]
    if len(blocks) != 1:
        return [f"expected exactly one '### Ladder {key} — Name' block, found {len(blocks)}"], warnings, details
    head = blocks[0].split("\n", 1)[0]
    if "—" not in head or head.split("—", 1)[0].strip() != key:
        return [f"the heading must be '### Ladder {key} — Name'"], warnings, details
    try:
        lad = parse(md)[0]
    except Exception as exc:  # noqa: BLE001
        return [f"cannot read the ladder: {exc}"], warnings, details
    details["name"] = lad["name"]

    # category, name, table
    try:
        category = int(category)
    except (TypeError, ValueError):
        category = None
    if category not in level3_categories():
        errors.append(f"category {category!r} is not a level-3 category id from the list")
    if lad["name"].strip().lower() in taken_names:
        errors.append(f"the name '{lad['name']}' is already used on the site")
    steps = [r for r in lad["rows"] if r["step"] != "Challenge"]
    if not any(r["step"] == "Challenge" for r in lad["rows"]):
        errors.append("no Challenge row")
    if not 3 <= len(steps) <= 8:
        errors.append(f"{len(steps)} steps; a ladder has 3 to 8")
    if [r["step"] for r in steps] != [str(i) for i in range(1, len(steps) + 1)]:
        errors.append("steps must be numbered 1, 2, 3, ... in order")
    for r in lad["rows"]:
        if r["level"].strip().lower() not in DIFFICULTY_BY_LEVEL:
            errors.append(f"{r['step']}: level '{r['level']}' is not one of MATHCOUNTS, AMC 8, AMC 10, AMC 12, AIME")
        if as_fraction(r["answer"]) is None:
            errors.append(f"{r['step']}: the answer is not a single number")
    if errors:
        return errors, warnings, details

    # the importer's own checks
    subdomains.LADDER_SUBDOMAIN[key] = category
    try:
        v2.check(v2.build(md, source=AUTO_SOURCE))
    except (AssertionError, KeyError, IndexError, StopIteration) as exc:
        errors.append(f"the importer rejects the ladder ({type(exc).__name__}: {exc})")

    # lint_ladders.py
    with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8") as f:
        f.write(md)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        lint_ladders.main([f.name])
    Path(f.name).unlink()
    details["lint"] = out.getvalue()
    for line in out.getvalue().splitlines():
        if line.startswith("ERROR"):
            errors.append("lint: " + " ".join(line[5:].split()))
        elif line.startswith("warn"):
            warnings.append("lint: " + " ".join(line[5:].split()))

    # hints
    body = blocks[0].split("\n", 1)[1]
    try:
        hints = hint_items(section(body, "Hints"))
    except SystemExit as exc:
        hints = {}
        errors.append(f"hints: {exc}")
    examples = hints.pop("Example", [])
    if len(examples) != 1:
        errors.append(f"hints: {len(examples)} Example lines; write exactly one")
    for r in lad["rows"]:
        label = "Challenge" if r["step"] == "Challenge" else f"Step {r['step']}"
        need = 2 if label == "Challenge" else 1
        got = hints.get(label, [])
        if len(got) < need:
            errors.append(f"hints: {label} has {len(got)} hint(s), needs {need}")
        answer = r["answer"].replace(" ", "").replace(",", "")
        if any(leaks(h, answer) for h in got):
            errors.append(f"hints: a {label} hint contains its answer")
        if any(leaks(h, answer) for h in examples):
            (errors if len(answer.lstrip("-")) > 1 else warnings).append(
                f"hints: the Example contains the answer of {label}")
    for label in hints:
        if label != "Challenge" and not any(label == f"Step {r['step']}" for r in steps):
            errors.append(f"hints: '{label}' is not a step of this ladder")

    # the verify script, run here
    if not (verify_py or "").strip():
        errors.append("no verify script")
        return errors, warnings, details
    code, output = run_verify(verify_py)
    details["verify_output"] = output
    if code != 0:
        errors.append(f"the verify script failed (exit {code}): " + " | ".join(
            line for line in output.splitlines() if line.startswith("FAIL") or "Error" in line)[:600])
    m = re.findall(r"^ANSWERS_JSON:\s*(\{.*\})\s*$", output, flags=re.M)
    if not m:
        errors.append("the verify script did not print ANSWERS_JSON")
    else:
        try:
            computed = json.loads(m[-1])
        except json.JSONDecodeError:
            computed = {}
            errors.append("ANSWERS_JSON is not valid JSON")
        for r in lad["rows"]:
            label = "Challenge" if r["step"] == "Challenge" else f"Step {r['step']}"
            if label not in computed:
                errors.append(f"verify: no computed answer for {label}")
            elif as_fraction(computed[label]) != as_fraction(r["answer"]):
                errors.append(f"verify: the computed answer of {label} differs from the table")
    details["checks_passed"] = sum(line.startswith("ok") for line in output.splitlines())
    return errors, warnings, details


# ---- picking cards ------------------------------------------------------------------------------------------------
def used_in_repo() -> set:
    """Cards already used by the hand-made ladders (the **Idea card** lines of the markdown files)."""
    refs = set()
    for path in LADDERS.rglob("*.md"):
        for para in re.findall(r"\*\*Idea cards?:\*\*(.*?)(?:\n\s*\n|\Z)", path.read_text(encoding="utf-8"), re.S):
            refs |= set(re.findall(r"SL\d{4}-[ACGN]\d+", para))
    return refs


def card_fit(card: dict) -> str | None:
    if card.get("ladder_fit"):
        return card["ladder_fit"]
    m = re.search(r"Ladder fit: (good|fair|poor)", card.get("notes") or "")
    return m.group(1) if m else None


def pick_cards(db, n: int, rng: random.Random) -> list:
    """n random unused cards, 'good' fit first, spread over the four areas."""
    cards = db.select("idea_cards", select="id,source_ref,area,title,key_idea,surprise,reformulation,techniques,"
                                           "prerequisites,ladder_seeds,difficulty,ladder_fit,confidence,"
                                           "competition,notes", status="neq.used")
    made = db.select("generated_ladders", select="source_ref,status")
    taken = used_in_repo() | {g["source_ref"] for g in made if g["status"] in ("uploaded", "draft")}
    failed = Counter(g["source_ref"] for g in made if g["status"].startswith("failed"))
    taken |= {ref for ref, k in failed.items() if k >= 2}
    pool = [c for c in cards if c["source_ref"] not in taken]
    picked = []
    for fit in ("good", "fair"):
        by_area = defaultdict(list)
        for c in pool:
            if card_fit(c) == fit:
                by_area[c["area"]].append(c)
        for group in by_area.values():
            rng.shuffle(group)
        areas = list(by_area)
        rng.shuffle(areas)
        while len(picked) < n and any(by_area.values()):
            for area in areas:
                if by_area[area] and len(picked) < n:
                    picked.append(by_area[area].pop())
    return picked


def next_keys(db, n: int) -> list:
    made = db.select("generated_ladders", select="ladder_key")
    nums = [int(m.group(1)) for g in made if (m := re.fullmatch(rf"{KEY_PREFIX}(\d+)", g["ladder_key"]))]
    start = max(nums, default=0) + 1
    return [f"{KEY_PREFIX}{i}" for i in range(start, start + n)]


def names_on_site(db) -> list:
    titles = db.select("problems", select="title", title="like.* — Challenge")
    made = db.select("generated_ladders", select="name")
    return sorted({t["title"].rsplit(" — ", 1)[0] for t in titles} | {g["name"] for g in made if g.get("name")})


# ---- writing one ladder -----------------------------------------------------------------------------------------
def write_ladder(client, budget, *, model, effort, system, card, key, categories, names):
    """Ask for a ladder, check it, ask once for fixes. Returns a dict for generated_ladders (without run_id)."""
    taken = {n.lower() for n in names}
    messages = [{"role": "user", "content": user_prompt(card, key, categories, names)}]
    cost, md, py, cat, errors, warnings, details = 0.0, "", "", None, [], [], {}
    for attempt in range(1 + REPAIRS):
        text, history, c = ask_claude(client, model=model, effort=effort, system=system, messages=messages,
                                      tools=[CODE_EXECUTION], budget=budget)
        cost += c
        md, py, cat = (tagged(text, "ladder_markdown") or ""), (tagged(text, "verify_python") or ""), \
            tagged(text, "category")
        if not md:
            errors, warnings, details = ["no <ladder_markdown> block in the answer"], [], {}
        else:
            errors, warnings, details = check_ladder(md, py, key, cat, taken)
        details["attempts"] = attempt + 1
        if not errors or attempt == REPAIRS or not budget.can_afford(EST_COST_PER_LADDER / 2):
            break
        messages = history + [{"role": "user", "content": (
            "The automatic checks found these problems:\n" + "\n".join(f"- {e}" for e in errors)
            + "\n\nFix all of them (run the verify script again) and reply again with all three blocks in full.")}]
    return {
        "idea_card_id": card["id"], "source_ref": card["source_ref"], "ladder_key": key,
        "name": details.get("name"), "category_id": int(cat) if (cat or "").strip().isdigit() else None,
        "status": "failed_checks" if errors else "draft", "markdown": md, "verify_py": py,
        "checks": {"errors": errors, "warnings": warnings, **details}, "cost_usd": round(cost, 4),
    }


# ---- upload ---------------------------------------------------------------------------------------------------------
def upload(db, row: dict) -> str:
    """Upload a ladder that passed the checks; returns the Challenge's problem id. Problems stay hidden."""
    key, md = row["ladder_key"], row["markdown"]
    subdomains.LADDER_SUBDOMAIN[key] = row["category_id"]
    ladders = v2.build(md, source=AUTO_SOURCE)
    v2.check(ladders)
    try:
        ids = v2.apply(db, ladders, source=AUTO_SOURCE)[key]
    except SystemExit as exc:  # apply rolls back its own problems and exits
        raise RuntimeError(str(exc)) from exc
    created = list(ids.values())
    try:
        if db.visible_to_public(ids["Challenge"]):
            raise RuntimeError("new problems would be visible to students; check supabase/sql/problem_visibility.sql")
        body = re.split(r"^### Ladder ", md, flags=re.M)[1].split("\n", 1)[1]
        hints = hint_items(section(body, "Hints"))
        examples = [f"Example: {h}" for h in hints.pop("Example", [])]
        rows = [{"problem_id": pid, "hints": examples + hints.get("Challenge" if step == "Challenge" else f"Step {step}",
                                                                   [])}
                for step, pid in ids.items()]
        db.upsert("problem_hints", rows, on_conflict="problem_id")
    except Exception:
        db.delete_problems(created)  # hints, guide and extras go with them (ON DELETE CASCADE)
        raise
    db.update("idea_cards", {"id": row["idea_card_id"]}, {"status": "used"})
    return ids["Challenge"]


def make_ladders(db, client, budget, *, count: int, model: str, effort: str, dry_run: bool, run_id, rng) -> dict:
    cards = pick_cards(db, count, rng)
    if not cards:
        print("  no unused idea cards left")
        return {"ladders_made": 0, "ladders_failed": 0}
    system = cached_system(system_prompt())
    categories, names = level3_categories(), names_on_site(db)
    made = failed = 0
    for card, key in zip(cards, next_keys(db, len(cards))):
        if not budget.can_afford(EST_COST_PER_LADDER):
            print("  cost limit reached: no more ladders this run")
            break
        try:
            row = write_ladder(client, budget, model=model, effort=effort, system=system, card=card, key=key,
                               categories=categories, names=names)
        except ClaudeError as exc:
            row = {"idea_card_id": card["id"], "source_ref": card["source_ref"], "ladder_key": key,
                   "status": "failed_checks", "checks": {"errors": [str(exc)]}, "cost_usd": 0}
        if row["status"] == "draft" and not dry_run:
            try:
                row["root_problem_id"] = upload(db, row)
                row["status"] = "uploaded"
            except Exception as exc:  # noqa: BLE001
                row["status"] = "failed_upload"
                row["checks"]["errors"] = [f"upload: {type(exc).__name__}: {exc}"[:600]]
        if row.get("name"):
            names.append(row["name"])
        db.insert("generated_ladders", {**row, "run_id": run_id})
        ok = row["status"] in ("uploaded", "draft")
        made += ok
        failed += not ok
        print(f"  ladder {key}: {row['status']} (${row['cost_usd']:.2f})")
    return {"ladders_made": made, "ladders_failed": failed}


# ---- command line -------------------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", metavar="LADDER.md", help="run the checks on a ladder file (no AI, no upload)")
    ap.add_argument("--verify", metavar="VERIFY.py")
    ap.add_argument("--key", default="AU0")
    ap.add_argument("--category", default="109")
    ap.add_argument("--upload-draft", metavar="KEY", help="upload a draft ladder from a test run")
    args = ap.parse_args()

    if args.check:
        md = Path(args.check).read_text(encoding="utf-8")
        py = Path(args.verify).read_text(encoding="utf-8") if args.verify else ""
        errors, warnings, details = check_ladder(md, py, args.key, args.category, set())
        for e in errors:
            print("ERROR", e)
        for w in warnings:
            print("warn ", w)
        print(f"{len(errors)} error(s), {len(warnings)} warning(s); verify checks passed: "
              f"{details.get('checks_passed', 0)}")
        sys.exit(1 if errors else 0)

    if args.upload_draft:
        db = Supabase()
        rows = db.select("generated_ladders", select="*", ladder_key=f"eq.{args.upload_draft}")
        if not rows or rows[0]["status"] != "draft":
            sys.exit(f"{args.upload_draft}: no draft with that key")
        row = rows[0]
        names = {n.lower() for n in names_on_site(db) if n != row["name"]}
        errors, _, _ = check_ladder(row["markdown"], row["verify_py"], row["ladder_key"], row["category_id"], names)
        if errors:
            sys.exit("The draft no longer passes the checks:\n" + "\n".join(errors))
        root = upload(db, row)
        db.update("generated_ladders", {"id": row["id"]}, {"status": "uploaded", "root_problem_id": root})
        print(f"Uploaded {row['ladder_key']}. Review it on /admin/reviews.")
        return
    ap.print_help()


if __name__ == "__main__":
    main()
