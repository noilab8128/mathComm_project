"use client";
// "Report" for a Community post or comment (2026-12-20): a reason, optional details, one report per person.

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LIMITS, REPORT_REASONS } from "@/lib/communityShared";

export default function ReportButton({ postId, commentId = null, compact = false }: { postId: string; commentId?: string | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const what = commentId ? "comment" : "post";

  const send = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/community/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, commentId, reason, details }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok || res.status === 409) {
        setDone(true);
        setMessage({ ok: true, text: res.ok ? "Thank you. An admin will look at it." : data.error });
      } else {
        setMessage({ ok: false, text: data.error || "Could not send the report." });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {compact ? (
        <button type="button" onClick={() => setOpen(true)} disabled={done} className="flex items-center gap-1 hover:text-slate-900 disabled:opacity-60">
          <Flag className="h-3.5 w-3.5" />{done ? "Reported" : "Report"}
        </button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)} disabled={done} className="text-slate-500">
          <Flag className="mr-1 h-4 w-4" /> {done ? "Reported" : "Report"}
        </Button>
      )}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMessage(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report this {what}</DialogTitle>
            <DialogDescription>Only admins see reports. The writer is not told who reported.</DialogDescription>
          </DialogHeader>
          {done && message ? (
            <p className="text-sm text-slate-700">{message.text}</p>
          ) : (
            <div className="space-y-3">
              <fieldset className="space-y-1.5">
                <legend className="mb-1 text-sm font-medium text-slate-900">Why?</legend>
                {REPORT_REASONS.map((r) => (
                  <label key={r.key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                    <input type="radio" name={`reason-${commentId ?? postId}`} value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} />
                    {r.label}
                  </label>
                ))}
              </fieldset>
              <div>
                <label htmlFor={`report-details-${commentId ?? postId}`} className="mb-1 block text-sm font-medium text-slate-900">
                  Details <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <textarea id={`report-details-${commentId ?? postId}`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={LIMITS.reportDetails} rows={3}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none" />
              </div>
              {message && !message.ok && <p role="alert" className="text-sm text-red-600">{message.text}</p>}
            </div>
          )}
          <DialogFooter>
            {done ? (
              <Button onClick={() => setOpen(false)}>Close</Button>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
                <Button onClick={send} disabled={busy || !reason}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Send report</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
