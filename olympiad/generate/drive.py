"""
Google Drive: list every PDF in the materials folder and record new or changed ones in source_files.

Access: a Google Cloud service account with the Drive API enabled; the materials folder is shared with the service
account's e-mail address as Viewer. Settings: GOOGLE_SERVICE_ACCOUNT_JSON (the key file's JSON) and DRIVE_FOLDER_ID.
"""

from __future__ import annotations

import json
import re
import sys
from collections import deque

from common import setting

SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]
API = "https://www.googleapis.com/drive/v3"
FOLDER = "application/vnd.google-apps.folder"
PDF = "application/pdf"
MAX_BYTES = 25_000_000  # a request to Claude may be at most 32 MB, and base64 adds a third

# Folders of tools, split copies and pictures: no papers to read. "split" covers IMO/Split PDFs (one PDF per
# problem, cut from the papers in IMO/Single PDFs), split_imo and olympiad_splitter.
SKIP_FOLDERS = re.compile(r"split|pictures|pythoncode|egg-info|__pycache__|byhands", re.I)
# IMO Shortlist 2006-2024: carded by hand before the automation (olympiad/data/idea_cards).
CARDED_BEFORE = re.compile(r"^IMO20(0[6-9]|1\d|2[0-4])SL\.pdf$", re.I)


class Drive:
    def __init__(self):
        info = setting("GOOGLE_SERVICE_ACCOUNT_JSON")
        if not info:
            sys.exit("Set GOOGLE_SERVICE_ACCOUNT_JSON (the service account key) to read Google Drive.")
        from google.auth.transport.requests import AuthorizedSession
        from google.oauth2 import service_account

        creds = service_account.Credentials.from_service_account_info(json.loads(info), scopes=SCOPES)
        self.http = AuthorizedSession(creds)

    def children(self, folder_id: str) -> list:
        out, token = [], None
        while True:
            params = {
                "q": f"'{folder_id}' in parents and trashed = false",
                "fields": "nextPageToken, files(id, name, mimeType, md5Checksum, modifiedTime, size)",
                "pageSize": 1000, "supportsAllDrives": "true", "includeItemsFromAllDrives": "true",
            }
            if token:
                params["pageToken"] = token
            r = self.http.get(f"{API}/files", params=params, timeout=60)
            if r.status_code >= 300:
                raise RuntimeError(f"Drive list failed: HTTP {r.status_code}. Is the folder shared with the "
                                   f"service account?")
            data = r.json()
            out += data.get("files", [])
            token = data.get("nextPageToken")
            if not token:
                return out

    def walk(self, root_id: str):
        """(file, folder path) for every non-folder item under root_id; skipped folders are not opened."""
        queue = deque([(root_id, "")])
        while queue:
            folder_id, path = queue.popleft()
            for f in self.children(folder_id):
                if f["mimeType"] == FOLDER:
                    sub = f"{path}/{f['name']}" if path else f["name"]
                    if not SKIP_FOLDERS.search(f["name"]):
                        queue.append((f["id"], sub))
                else:
                    yield f, path

    def download(self, file_id: str) -> bytes:
        r = self.http.get(f"{API}/files/{file_id}", params={"alt": "media", "supportsAllDrives": "true"}, timeout=300)
        if r.status_code >= 300:
            raise RuntimeError(f"Drive download failed: HTTP {r.status_code}")
        return r.content


def sync(db, drive: Drive, root_id: str) -> dict:
    """Record the folder's PDFs in source_files. Returns {"found", "new"} counts (new = new or changed files)."""
    known = {r["drive_file_id"]: r for r in db.select("source_files", select="drive_file_id,md5,status")}
    md5_seen = {r["md5"] for r in known.values() if r.get("md5")}
    new_rows, changed, found = [], [], 0
    for f, path in drive.walk(root_id):
        if f["mimeType"] != PDF:
            continue
        found += 1
        size = int(f.get("size") or 0)
        md5 = f.get("md5Checksum")
        old = known.get(f["id"])
        if old:
            # A paper that was replaced by a new version is read again (its cards are matched by source_ref).
            if md5 and old.get("md5") and md5 != old["md5"] and old["status"] in ("done", "failed"):
                changed.append((f["id"], md5, f.get("modifiedTime")))
            continue
        status, note = "new", None
        if CARDED_BEFORE.match(f["name"]):
            status, note = "done", "Carded by hand before the automation (IMO Shortlist 2006-2024)"
        elif size > MAX_BYTES:
            status, note = "skipped", "File too large to send"
        elif md5 and md5 in md5_seen:
            status, note = "duplicate", "Same file as another one in the folder"
        if md5:
            md5_seen.add(md5)
        new_rows.append({
            "drive_file_id": f["id"], "name": f["name"], "path": path or "/",
            "competition": (path.split("/")[0] if path else None), "md5": md5, "size_bytes": size,
            "modified_time": f.get("modifiedTime"), "status": status, "note": note,
        })
    db.upsert("source_files", new_rows, on_conflict="drive_file_id", ignore_duplicates=True)
    for file_id, md5, modified in changed:
        db.update("source_files", {"drive_file_id": file_id},
                  {"md5": md5, "modified_time": modified, "status": "new", "attempts": 0, "note": "File changed"})
    return {"found": found, "new": sum(r["status"] == "new" for r in new_rows) + len(changed)}
