import { NextResponse } from "next/server";
import { latexToHtml } from "@/lib/latexHtml";

type PreviewPayload = {
  content?: unknown;
};

export async function POST(request: Request) {
  let body: PreviewPayload;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (typeof body.content !== "string") {
    return NextResponse.json({ error: "Request body must include a string `content` field." }, { status: 400 });
  }

  const normalized = body.content.trim();

  if (!normalized) {
    return NextResponse.json({ html: "", info: "empty" });
  }

  // Convert to HTML with LaTeX support
  const html = latexToHtml(body.content);
  return NextResponse.json({ html });
}
