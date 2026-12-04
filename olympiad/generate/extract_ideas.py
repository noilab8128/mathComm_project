"""
Idea cards from new papers: send each new PDF in source_files to Claude, keep the cards that pass the checks below,
and save them in idea_cards (origin 'auto'). Same card rules as the hand-made ones (docs/PROBLEM_GENERATION.md §2):
ideas in our own words, never the wording; a problem whose solution is not understood is skipped.
"""

from __future__ import annotations

import base64
import json
import re
from datetime import datetime, timezone

from common import CODE_EXECUTION, ClaudeError, ask_claude, cached_system, tagged

AREAS = {"algebra", "combinatorics", "geometry", "number_theory"}
FITS = {"good", "fair", "poor"}
MAX_ATTEMPTS = 3
EST_COST_PER_FILE = 2.0  # USD, used to stop before the cost limit

SYSTEM = """You write idea cards for MathQuest, a site that teaches problem solving through "ladders": a hard problem
(the Challenge) whose solution is cut into short-answer steps. An idea card records the key idea of one competition
problem so that a new, different ladder can be built on it later. Cards are internal: students never see them.

You get one PDF from a folder of competition papers (IMO and other olympiads, AIME, AMC 8/10/12, MATHCOUNTS, Math
Kangaroo, and others). It may hold problems only, problems with solutions, an answer key only, or something else.

Rules
1. Ideas only, in your own words. Never copy or closely paraphrase a problem statement or a solution sentence. A card
   describes the idea (the reformulation, invariant, counting trick, symmetry, key lemma), not the problem's text.
2. Make a card only for a problem with an idea worth a ladder: something a student must notice, not a direct
   computation or one standard formula. For AMC, MATHCOUNTS and Kangaroo papers expect about 0 to 8 cards; for
   olympiad papers, most problems qualify. Put every problem you leave out in "skipped" with a short reason.
3. Solve every problem you make a card for. Use the code execution tool to check every number you can (brute force
   small cases, recompute the answer). If the paper includes an answer key or solutions, compare: if your answer
   disagrees, skip the problem. If you are not sure your solution is right, skip it. Never guess.
4. Proof problems (no numerical answer) are allowed: write "answer": "proof".
5. If the PDF is not a paper of problems (answer key only, solutions without the problems, notes, a scan you cannot
   read), return no cards and say so in "paper.kind".

Card fields
- problem: the problem's number in the paper, e.g. "17" (or "A3", "Day 2 Problem 1")
- area: one of algebra, combinatorics, geometry, number_theory
- title: a short name of the idea (not of the problem), e.g. "Pairing terms from both ends"
- key_idea: one or two sentences: the move that solves the problem
- surprise: why it is not obvious
- reformulation: a useful way to restate the problem
- techniques, prerequisites: short lists
- ladder_seeds: 3 to 5 easier problem ideas that build towards the idea, each {"level": "MATHCOUNTS" | "AMC 8" |
  "AMC 10" | "AMC 12" | "AIME", "idea": "..."}
- difficulty: 1 (easiest AMC 8) to 10 (hardest IMO)
- ladder_fit: "good" (a numerical Challenge and 4-6 steps follow naturally), "fair", or "poor" (proof-only, needs a
  picture, or the idea cannot be broken into steps)
- answer: the final answer as written in the paper's form, or "proof"
- answer_check: "answer key in the paper", "official solution in the paper", "computer check", or "own solution only"
- confidence: "high" or "medium" (skip the problem instead of writing "low")

Reply format: think and use the tool as much as you need, then end with exactly one block:
<cards_json>
{"paper": {"competition": "AMC 10A", "year": 2019, "label": "AMC10A-2019",
           "kind": "problems" | "problems and solutions" | "answer key only" | "other"},
 "cards": [ {...card fields...} ],
 "skipped": [ {"problem": "3", "reason": "routine computation"} ]}
</cards_json>
"label" is a short id for the paper: letters, digits and hyphens only."""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean_label(label: str, fallback: str) -> str:
    label = re.sub(r"[^A-Za-z0-9-]+", "-", label or "").strip("-")
    return label or re.sub(r"[^A-Za-z0-9-]+", "-", fallback.rsplit(".", 1)[0]).strip("-")


def valid_cards(data: dict, file_row: dict) -> tuple[list, list]:
    """(idea_cards rows, reasons for cards left out)."""
    paper = data.get("paper") or {}
    label = clean_label(str(paper.get("label") or ""), file_row["name"])
    competition = " ".join(str(x) for x in (paper.get("competition"), paper.get("year")) if x) or file_row["name"]
    rows, dropped = [], []
    for c in data.get("cards") or []:
        number = re.sub(r"[^A-Za-z0-9]+", "", str(c.get("problem") or ""))
        reason = None
        if not number:
            reason = "no problem number"
        elif c.get("area") not in AREAS:
            reason = f"area {c.get('area')!r}"
        elif c.get("ladder_fit") not in FITS:
            reason = f"ladder_fit {c.get('ladder_fit')!r}"
        elif c.get("confidence") not in ("high", "medium"):
            reason = f"confidence {c.get('confidence')!r}"
        elif not (str(c.get("title") or "").strip() and str(c.get("key_idea") or "").strip()):
            reason = "no title or key idea"
        if reason:
            dropped.append(f"{number or '?'}: {reason}")
            continue
        try:
            difficulty = min(10, max(1, int(c.get("difficulty") or 5)))
        except (TypeError, ValueError):
            difficulty = 5
        seeds = [s for s in (c.get("ladder_seeds") or []) if isinstance(s, dict) and s.get("idea")]
        rows.append({
            "source_ref": f"{label}-P{number}",
            "area": c["area"],
            "title": str(c["title"]).strip(),
            "key_idea": str(c["key_idea"]).strip(),
            "surprise": c.get("surprise") or None,
            "reformulation": c.get("reformulation") or None,
            "techniques": [str(t) for t in (c.get("techniques") or [])],
            "prerequisites": [str(t) for t in (c.get("prerequisites") or [])],
            "ladder_seeds": seeds,
            "difficulty": difficulty,
            "notes": (f"{competition}, problem {c.get('problem')}. Answer: {c.get('answer')} "
                      f"({c.get('answer_check') or 'not stated'}). Ladder fit: {c['ladder_fit']}. Auto card."),
            "origin": "auto",
            "competition": competition,
            "ladder_fit": c["ladder_fit"],
            "confidence": c["confidence"],
            "drive_file_id": file_row["drive_file_id"],
        })
    return rows, dropped


def cards_from_pdf(client, budget, model: str, effort: str, file_row: dict, pdf: bytes):
    """Ask Claude for the paper's idea cards. Returns (rows, dropped, paper kind, cost)."""
    messages = [{"role": "user", "content": [
        {"type": "document", "source": {"type": "base64", "media_type": "application/pdf",
                                        "data": base64.standard_b64encode(pdf).decode()}},
        {"type": "text", "text": f"File: {file_row['path']}/{file_row['name']}\nWrite the idea cards for this paper."},
    ]}]
    text, _, cost = ask_claude(client, model=model, effort=effort, system=cached_system(SYSTEM), messages=messages,
                               tools=[CODE_EXECUTION], budget=budget)
    raw = tagged(text, "cards_json")
    if not raw:
        raise ClaudeError("no <cards_json> block in the answer")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ClaudeError(f"cards_json is not valid JSON ({exc.msg})") from exc
    rows, dropped = valid_cards(data, file_row)
    return rows, dropped, str((data.get("paper") or {}).get("kind") or ""), cost


def process_new_files(db, drive, client, budget, *, model: str, effort: str, max_files: int) -> dict:
    """Extract cards from up to max_files new papers (newest first). Returns counts for the run record."""
    from drive import SKIP_FOLDERS

    todo = db.select("source_files", select="drive_file_id,name,path,attempts,status",
                     status="in.(new,failed)", attempts=f"lt.{MAX_ATTEMPTS}",
                     order="status.desc,modified_time.desc.nullslast")
    # Files recorded before their folder was added to SKIP_FOLDERS (e.g. split copies) are never read.
    todo = [r for r in todo if not SKIP_FOLDERS.search(r.get("path") or "")]
    processed = cards_added = 0
    for row in todo[:max_files]:
        if not budget.can_afford(EST_COST_PER_FILE):
            print("  cost limit reached: no more papers this run")
            break
        attempts = row["attempts"] + 1
        try:
            pdf = drive.download(row["drive_file_id"])
            rows, dropped, kind, cost = cards_from_pdf(client, budget, model, effort, row, pdf)
            db.upsert("idea_cards", rows, on_conflict="source_ref", ignore_duplicates=True)
            note = f"{kind}; {len(rows)} cards" + (f"; left out {len(dropped)}: {', '.join(dropped)[:300]}"
                                                   if dropped else "")
            db.update("source_files", {"drive_file_id": row["drive_file_id"]},
                      {"status": "done", "attempts": attempts, "cards_made": len(rows), "note": note[:1000],
                       "processed_at": now_iso()})
            processed += 1
            cards_added += len(rows)
            print(f"  paper {processed}: {len(rows)} cards (${cost:.2f})")
        except Exception as exc:  # one bad paper must not stop the run
            db.update("source_files", {"drive_file_id": row["drive_file_id"]},
                      {"status": "failed", "attempts": attempts, "note": f"{type(exc).__name__}: {exc}"[:1000]})
            print(f"  paper failed ({type(exc).__name__}); attempt {attempts} of {MAX_ATTEMPTS}")
    return {"files_processed": processed, "cards_added": cards_added}
