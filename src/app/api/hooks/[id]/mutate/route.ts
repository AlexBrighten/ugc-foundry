import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createHook,
  getAppSettings,
  getHook,
  getProduct,
  listGroundedInputs,
  listHooks,
  listLearnings,
} from "@/lib/db/repository";
import { mutateWinningHook } from "@/lib/ai/claude-engine";

const schema = z.object({
  axis: z.enum([
    "visual_action",
    "spoken_line",
    "caption_text",
    "on_ramp",
    "opening_move",
    "format",
    "cta",
    "angle",
  ]),
  reason: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parent = getHook(id);
  if (!parent) return NextResponse.json({ error: "Hook not found" }, { status: 404 });
  const product = getProduct(parent.productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid mutation axis" }, { status: 400 });
  }
  const settings = getAppSettings();
  const { hook: draft, engine } = await mutateWinningHook({
    parent,
    product,
    inputs: listGroundedInputs(product.id),
    learnings: listLearnings(product.id),
    discardedHooks: listHooks(product.id, "discarded"),
    axis: parsed.data.axis,
    reason: parsed.data.reason?.trim() || `Manual single-variable mutation on ${parsed.data.axis}`,
    modelId: settings.claudeModel,
  });

  const saved = createHook({ ...draft, status: "staged" });
  return NextResponse.json({ hook: saved, engine }, { status: 201 });
}
