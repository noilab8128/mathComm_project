"""
Problem generation every two weeks (docs/PROBLEM_GENERATION.md §10), run by .github/workflows/generate-problems.yml:

  1. Drive    list the PDFs in the materials folder; record new or changed ones in source_files
  2. Ideas    up to --max-files new papers -> idea cards (idea_cards, origin 'auto')
  3. Ladders  --ladders random unused cards ('good' fit first) -> ladders -> checks -> upload (hidden until approved)

Every run is recorded in generation_runs and shown on /admin/generation. The run stops starting new work when the
estimated cost reaches --max-cost. The logs show counts and ladder keys only (the repository and its logs are public).

Settings (GitHub secrets / variables, or olympiad/.env and .env.local for local runs):
  ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, GOOGLE_SERVICE_ACCOUNT_JSON,
  DRIVE_FOLDER_ID

Run (from the repository root):
  python3 olympiad/generate/run_daily.py --dry-run          # everything except the upload (ladders kept as drafts)
  python3 olympiad/generate/run_daily.py --skip-drive       # ladders only
"""

from __future__ import annotations

import argparse
import os
import random
import sys
from datetime import datetime, timezone

from common import DEFAULT_MODEL, Budget, Supabase, setting

TABLES = ("source_files", "generation_runs", "generated_ladders")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ladders", type=int, default=int(setting("GEN_LADDERS", "3")))
    ap.add_argument("--max-files", type=int, default=int(setting("GEN_MAX_FILES", "3")))
    ap.add_argument("--max-cost", type=float, default=float(setting("GEN_MAX_COST", "15")))
    ap.add_argument("--model", default=setting("GEN_MODEL", DEFAULT_MODEL))
    ap.add_argument("--effort", default=setting("GEN_EFFORT", "high"), choices=["medium", "high", "xhigh", "max"])
    ap.add_argument("--dry-run", action="store_true", help="do not upload ladders (they are saved as drafts)")
    ap.add_argument("--skip-drive", action="store_true", help="do not read Drive or make new idea cards")
    ap.add_argument("--skip-ladders", action="store_true", help="do not write ladders")
    args = ap.parse_args()

    db = Supabase()
    missing = db.missing_tables(*TABLES)
    if missing:
        sys.exit(f"Missing tables {', '.join(missing)}: run supabase/sql/problem_generation.sql in Supabase first.")
    if not setting("ANTHROPIC_API_KEY"):
        sys.exit("Set ANTHROPIC_API_KEY.")
    import anthropic

    client = anthropic.Anthropic(api_key=setting("ANTHROPIC_API_KEY"), max_retries=4)
    budget = Budget(args.max_cost)
    url = None
    if os.environ.get("GITHUB_RUN_ID"):
        url = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    run = db.insert("generation_runs", {"trigger": os.environ.get("GITHUB_EVENT_NAME", "local"),
                                        "dry_run": args.dry_run, "model": args.model, "github_run_url": url})
    totals, problems, status = {}, [], "ok"
    print(f"Run {run['id'][:8]}: up to {args.max_files} papers and {args.ladders} ladders, cost limit ${args.max_cost}"
          f"{' (dry run: no upload)' if args.dry_run else ''}")
    try:
        if not args.skip_drive:
            folder = setting("DRIVE_FOLDER_ID")
            if not folder:
                raise RuntimeError("Set DRIVE_FOLDER_ID (the id of the materials folder in Google Drive).")
            from drive import Drive, sync
            from extract_ideas import process_new_files

            drive = Drive()
            print("1. Drive")
            found = sync(db, drive, folder)
            totals.update(files_found=found["found"], files_new=found["new"])
            print(f"  {found['found']} PDFs, {found['new']} new or changed")
            print("2. Idea cards")
            totals.update(process_new_files(db, drive, client, budget, model=args.model, effort=args.effort,
                                            max_files=args.max_files))
        if not args.skip_ladders and args.ladders > 0:
            from make_ladders import make_ladders

            print("3. Ladders")
            totals.update(make_ladders(db, client, budget, count=args.ladders, model=args.model, effort=args.effort,
                                       dry_run=args.dry_run, run_id=run["id"], rng=random.Random()))
            if totals.get("ladders_failed"):
                status = "partial"
                problems.append(f"{totals['ladders_failed']} ladder(s) failed the checks")
    except Exception as exc:  # recorded, then the job fails so the run shows red in GitHub
        status = "failed"
        problems.append(f"{type(exc).__name__}: {exc}"[:800])
    finally:
        db.update("generation_runs", {"id": run["id"]}, {
            **totals, "status": status, "cost_usd": round(budget.spent, 4), "note": "; ".join(problems) or None,
            "finished_at": datetime.now(timezone.utc).isoformat()})
    print(f"Done: {status}. Estimated cost ${budget.spent:.2f}. "
          + ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in totals.items()))
    if status == "failed":
        print("Error:", problems[-1])
        sys.exit(1)


if __name__ == "__main__":
    main()
