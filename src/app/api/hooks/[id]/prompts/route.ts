import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { getHook, getProduct } from "@/lib/db/repository";
import {
  generateVideoPromptBundle,
  type VideoPromptMode,
  type VideoPromptTarget,
} from "@/lib/ai/video-prompts";

const targetSchema = z.enum(["geelark_aigc", "kling", "seedance", "veo"]);
const modeSchema = z.enum(["text_to_video", "image_to_video"]);

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const hook = getHook(id);
  if (!hook) return NextResponse.json({ error: "Hook not found" }, { status: 404 });
  const product = getProduct(hook.productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const url = new URL(req.url);
  const rawTarget = url.searchParams.get("target") ?? "geelark_aigc";
  const rawMode = url.searchParams.get("mode") ?? "image_to_video";

  const target: VideoPromptTarget = targetSchema.safeParse(rawTarget).success
    ? (rawTarget as VideoPromptTarget)
    : "geelark_aigc";
  const mode: VideoPromptMode = modeSchema.safeParse(rawMode).success
    ? (rawMode as VideoPromptMode)
    : "image_to_video";

  return NextResponse.json(generateVideoPromptBundle({ hook, product, target, mode }));
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const hook = getHook(id);
  if (!hook) return NextResponse.json({ error: "Hook not found" }, { status: 404 });
  const product = getProduct(hook.productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const parsed = z
    .object({
      target: targetSchema.optional(),
      mode: modeSchema.optional(),
    })
    .safeParse(await req.json().catch(() => ({})));

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid prompt options", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  return NextResponse.json(
    generateVideoPromptBundle({
      hook,
      product,
      target: parsed.data.target ?? "geelark_aigc",
      mode: parsed.data.mode ?? "image_to_video",
    })
  );
}
