import { NextResponse } from "next/server";
import { z } from "zod";
import { buildEvolutionPlan, executeEvolutionCycle } from "@/lib/evolution";
import { getProduct, listEvolutionRuns, listHooks } from "@/lib/db/repository";

const postSchema = z.object({
  productId: z.string(),
  dryRun: z.boolean().optional(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });

  const product = getProduct(productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const plan = buildEvolutionPlan(product.id);
  const runs = listEvolutionRuns(product.id);
  const discarded = listHooks(product.id, "discarded");
  const allHooks = listHooks(product.id);
  const lineage = allHooks
    .filter((h) => h.generation > 1)
    .map((h) => ({
      hook: h,
      parentCaption: allHooks.find((p) => p.id === h.parentHookId)?.captionText ?? h.parentHookId,
    }));

  return NextResponse.json({ plan, runs, discarded, lineage });
}

export async function POST(req: Request) {
  const parsed = postSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    const result = await executeEvolutionCycle({
      productId: parsed.data.productId,
      dryRun: parsed.data.dryRun ?? true,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Evolution run failed" },
      { status: 400 }
    );
  }
}
