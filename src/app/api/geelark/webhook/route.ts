import { NextResponse } from "next/server";
import { getGeelarkTaskByExternalId, updateGeelarkTask } from "@/lib/db/repository";
import { mapGeelarkNumericStatus } from "@/lib/geelark/client";

function isWebhookAuthorized(req: Request): boolean {
  const expected = process.env.GEELARK_WEBHOOK_SECRET?.trim();
  if (!expected) return true;
  const auth = req.headers.get("authorization") ?? "";
  const headerSecret = req.headers.get("x-geelark-secret") ?? "";
  return auth === `Bearer ${expected}` || headerSecret === expected;
}

export async function POST(req: Request) {
  if (!isWebhookAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const data = (body.data && typeof body.data === "object"
    ? (body.data as Record<string, unknown>)
    : body) as Record<string, unknown>;
  const taskId = String(data.taskId ?? data.id ?? "").trim();
  if (!taskId) {
    return NextResponse.json({ ok: true, ignored: true, reason: "missing taskId" });
  }

  const existing = getGeelarkTaskByExternalId(taskId);
  if (!existing) {
    return NextResponse.json({ ok: true, ignored: true, reason: "unknown taskId" });
  }

  const status = mapGeelarkNumericStatus(data.status);
  const failCode = data.failCode ?? data.resultCode ?? null;
  const failDesc =
    typeof data.failDesc === "string"
      ? data.failDesc
      : typeof data.resultDesc === "string"
        ? data.resultDesc
        : null;
  const lastError = failDesc ? `${failCode ? `[${failCode}] ` : ""}${failDesc}` : null;

  const updated = updateGeelarkTask(existing.id, {
    status,
    lastError,
    rawResponse: body,
  });

  return NextResponse.json({ ok: true, task: updated });
}
