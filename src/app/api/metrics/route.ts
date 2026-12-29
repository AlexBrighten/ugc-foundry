import { NextResponse } from "next/server";
import { z } from "zod";
import { addMetricSnapshot, getHook, getProduct } from "@/lib/db/repository";

const singleMetricSchema = z.object({
  productId: z.string(),
  hookId: z.string(),
  windowStart: z.string().min(8),
  windowEnd: z.string().min(8),
  platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
  spend: z.number().min(0),
  impressions: z.number().int().min(0),
  reach: z.number().int().min(0).optional(),
  views3s: z.number().int().min(0),
  views15s: z.number().int().min(0),
  clicks: z.number().int().min(0),
  landingViews: z.number().int().min(0),
  addToCarts: z.number().int().min(0).optional(),
  purchases: z.number().int().min(0),
  revenue: z.number().min(0),
  refunds: z.number().min(0).optional(),
  frequency: z.number().min(0).optional(),
  isSimulated: z.boolean().optional(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  const body = await req.json();
  const items = Array.isArray(body.rows) ? body.rows : [body];
  const created = [];

  for (const item of items) {
    const parsed = singleMetricSchema.safeParse(item);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid metric row", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const product = getProduct(parsed.data.productId);
    const hook = getHook(parsed.data.hookId);
    if (!product || !hook) {
      return NextResponse.json({ error: "Product or hook not found" }, { status: 404 });
    }
    const snap = addMetricSnapshot({
      productId: product.id,
      hookId: hook.id,
      windowStart: parsed.data.windowStart,
      windowEnd: parsed.data.windowEnd,
      platform: parsed.data.platform ?? hook.platform,
      spend: parsed.data.spend,
      impressions: parsed.data.impressions,
      reach: parsed.data.reach ?? Math.max(1, Math.round(parsed.data.impressions / (parsed.data.frequency || 1.4))),
      views3s: parsed.data.views3s,
      views15s: parsed.data.views15s,
      clicks: parsed.data.clicks,
      landingViews: parsed.data.landingViews,
      addToCarts: parsed.data.addToCarts ?? 0,
      purchases: parsed.data.purchases,
      revenue: parsed.data.revenue,
      refunds: parsed.data.refunds ?? 0,
      frequency: parsed.data.frequency ?? 0,
      isSimulated: parsed.data.isSimulated ?? false,
      notes: parsed.data.notes ?? "",
    });
    created.push(snap);
  }

  return NextResponse.json({ snapshots: created }, { status: 201 });
}
