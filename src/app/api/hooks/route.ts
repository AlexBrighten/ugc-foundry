import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createHook,
  getAppSettings,
  getProduct,
  listGroundedInputs,
  listHooks,
  listLearnings,
} from "@/lib/db/repository";
import { generateHookBatch } from "@/lib/ai/claude-engine";

const generateSchema = z.object({
  productId: z.string(),
  count: z.number().int().min(1).max(8).optional(),
  platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
  preferredFormats: z.array(z.string()).optional(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  const status = url.searchParams.get("status") as Parameters<typeof listHooks>[1] | null;
  if (!productId) {
    return NextResponse.json({ error: "productId required" }, { status: 400 });
  }
  return NextResponse.json({ hooks: listHooks(productId, status || undefined) });
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = generateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid generation request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const product = getProduct(parsed.data.productId);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  const settings = getAppSettings();
  const inputs = listGroundedInputs(product.id);
  const learnings = listLearnings(product.id);
  const discardedHooks = listHooks(product.id, "discarded");

  const { hooks: drafts, engine } = await generateHookBatch({
    product,
    inputs,
    learnings,
    discardedHooks,
    count: parsed.data.count ?? 4,
    platform: parsed.data.platform ?? product.primaryPlatform,
    preferredFormats: parsed.data.preferredFormats,
    modelId: settings.claudeModel,
  });

  const created = drafts.map((d) => createHook(d));
  return NextResponse.json({ hooks: created, engine }, { status: 201 });
}
