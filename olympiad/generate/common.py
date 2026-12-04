"""
Shared pieces of the problem generator (docs/PROBLEM_GENERATION.md §10).

Settings come from environment variables (GitHub Actions secrets) and, for local runs, from olympiad/.env and
.env.local. Nothing here prints answers or problem text: the repository is public, so the Actions logs are too.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OLYMPIAD = HERE.parent
REPO = OLYMPIAD.parent
LADDERS = OLYMPIAD / "ladders"
sys.path.insert(0, str(LADDERS))

from import_ladders import Supabase as _FileSupabase  # noqa: E402  (olympiad/ladders)

AUTO_SOURCE = "MathQuest Ladders auto"  # problems.source of generated ladders (not "... Ladders v2": no markdown file)
DEFAULT_MODEL = "claude-opus-5-5"
FALLBACK_BETA = "server-side-fallback-2026-07-01"
CODE_EXECUTION = {"type": "code_execution_20260521", "name": "code_execution"}

# USD per million tokens (input, output). A model not listed is priced like the dearest, so the cost cap still holds.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-opus-5": (5.0, 25.0),
    "claude-opus-4-8": (5.0, 25.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-fable-5-2": (8.0, 40.0),
}


def _dotenv(path: Path) -> dict:
    env = {}
    if path.exists():
        for line in path.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def setting(name: str, default: str | None = None) -> str | None:
    """An environment variable, else the value in olympiad/.env or .env.local (local runs)."""
    if os.environ.get(name):
        return os.environ[name]
    for path in (OLYMPIAD / ".env", REPO / ".env.local"):
        value = _dotenv(path).get(name)
        if value:
            return value
    return default


class Supabase(_FileSupabase):
    """Service-role REST client. Reads SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or the local SUPABASE_SECRET_KEY)."""

    def __init__(self):
        import requests

        url = setting("SUPABASE_URL") or setting("NEXT_PUBLIC_SUPABASE_URL")
        key = setting("SUPABASE_SERVICE_ROLE_KEY") or setting("SUPABASE_SECRET_KEY")
        if not url or not key:
            sys.exit("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.")
        self.base = url.rstrip("/")
        self.url = self.base + "/rest/v1"
        self.http = requests.Session()
        self.http.headers.update({"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"})

    def select(self, table: str, **params) -> list:
        rows, start = [], 0
        while True:  # PostgREST returns at most 1000 rows per request
            r = self.http.get(f"{self.url}/{table}", params=params, timeout=60,
                              headers={"Range-Unit": "items", "Range": f"{start}-{start + 999}"})
            batch = self._check(r, f"read {table}").json()
            rows += batch
            if len(batch) < 1000:
                return rows
            start += 1000

    def upsert(self, table: str, rows: list, on_conflict: str, ignore_duplicates: bool = False):
        if not rows:
            return
        how = "ignore-duplicates" if ignore_duplicates else "merge-duplicates"
        for i in range(0, len(rows), 500):
            self._check(self.http.post(f"{self.url}/{table}", params={"on_conflict": on_conflict},
                                       data=json.dumps(rows[i:i + 500]),
                                       headers={"Prefer": f"resolution={how},return=minimal"}, timeout=60),
                        f"upsert {table}")

    def update(self, table: str, match: dict, values: dict):
        params = {k: f"eq.{v}" for k, v in match.items()}
        self._check(self.http.patch(f"{self.url}/{table}", params=params, data=json.dumps(values),
                                    headers={"Prefer": "return=minimal"}, timeout=60), f"update {table}")

    def missing_tables(self, *tables: str) -> list:
        return [t for t in tables
                if self.http.get(f"{self.url}/{t}", params={"select": "*", "limit": "1"}, timeout=30).status_code
                in (404, 400)]

    def visible_to_public(self, problem_id: str) -> bool:
        """What students would see: the visibility rule (supabase/sql/problem_visibility.sql) with the public key."""
        anon = setting("SUPABASE_ANON_KEY") or setting("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        if not anon:
            raise RuntimeError("Set SUPABASE_ANON_KEY so the generator can confirm new problems stay hidden.")
        r = self.http.post(f"{self.url}/rpc/problem_is_visible", data=json.dumps({"pid": problem_id}), timeout=30,
                           headers={"apikey": anon, "Authorization": f"Bearer {anon}"})
        self._check(r, "visibility check")
        return r.json() is True


class BudgetExceeded(Exception):
    pass


class Budget:
    """Estimated spend of this run, from the token counts of every response."""

    def __init__(self, limit_usd: float):
        self.limit = limit_usd
        self.spent = 0.0

    def add(self, model: str, usage) -> float:
        price_in, price_out = PRICES.get(model, (8.0, 40.0))
        written = getattr(usage, "cache_creation_input_tokens", 0) or 0
        read = getattr(usage, "cache_read_input_tokens", 0) or 0
        cost = (usage.input_tokens * price_in + written * price_in * 1.25 + read * price_in * 0.1
                + usage.output_tokens * price_out) / 1e6
        self.spent += cost
        return cost

    def can_afford(self, estimate: float) -> bool:
        return self.spent + estimate <= self.limit


class ClaudeError(Exception):
    pass


def ask_claude(client, *, model: str, effort: str, system: list, messages: list, budget: Budget,
               tools: list | None = None, max_tokens: int = 64000, max_continuations: int = 8):
    """
    One assistant turn, resuming `pause_turn` (server tools stop after 10 steps). Returns (text, history, cost):
    the text of the turn, the messages with the assistant turn appended (to ask for a fix), and its cost in USD.
    Refused requests are re-run on Anthropic's recommended fallback model (fallbacks="default").
    """
    history, text, cost, container = list(messages), [], 0.0, None
    for _ in range(max_continuations):
        kwargs = dict(model=model, max_tokens=max_tokens, system=system, messages=history,
                      output_config={"effort": effort}, betas=[FALLBACK_BETA])
        if tools:
            kwargs["tools"] = tools
        if container:
            kwargs["container"] = container
        try:
            with client.beta.messages.stream(**kwargs, fallbacks="default") as stream:
                msg = stream.get_final_message()
        except TypeError:  # an SDK release without the typed parameter: send the same field in the body
            with client.beta.messages.stream(**kwargs, extra_body={"fallbacks": "default"}) as stream:
                msg = stream.get_final_message()
        cost += budget.add(msg.model, msg.usage)
        if getattr(msg, "container", None):
            container = msg.container.id
        if msg.stop_reason == "refusal":
            raise ClaudeError("the model declined the request")
        history.append({"role": "assistant", "content": msg.content})
        text += [b.text for b in msg.content if b.type == "text"]
        if msg.stop_reason == "pause_turn":
            continue  # the server resumes from the trailing tool call
        if msg.stop_reason == "max_tokens":
            raise ClaudeError("the answer was cut off (max_tokens)")
        return "\n".join(text), history, cost
    raise ClaudeError("too many continuations")


def tagged(text: str, name: str) -> str | None:
    """The content of the last <name>...</name> in text."""
    found = re.findall(rf"<{name}>\s*(.*?)\s*</{name}>", text, flags=re.S)
    return found[-1] if found else None


def cached_system(text: str) -> list:
    """A system prompt that is the same for every request of a run: cache it."""
    return [{"type": "text", "text": text, "cache_control": {"type": "ephemeral"}}]
