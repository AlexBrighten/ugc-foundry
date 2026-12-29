import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteHook, getHook, updateHookStatus } from "@/lib/db/repository";

const patchSchema = z.object({
  status: z.enum(["draft", "staged", "testing", "winner", "scaled", "discarded"]).optional(),
  discardReason: z.string().nullable().optional(),
  failureStage: z
    .enum([
      "delivery",
      "stop_visual",
      "stay_onramp",
      "click_offer",
      "convert_lp",
      "cost_efficiency",
      "fatigue",
      "manual",
    ])
    .nullable()
    .optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const hook = getHook(id);
  if (!hook) return NextResponse.json({ error: "Hook not found" }, { status: 404 });
  return NextResponse.json({ hook });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid patch", details: parsed.error.flatten() }, { status: 400 });
  }
  const updated = updateHookStatus(id, parsed.data);
  if (!updated) return NextResponse.json({ error: "Hook not found" }, { status: 404 });
  return NextResponse.json({ hook: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return NextResponse.json({ deleted: deleteHook(id) });
}
