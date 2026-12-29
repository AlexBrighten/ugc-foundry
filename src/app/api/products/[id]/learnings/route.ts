import { NextResponse } from "next/server";
import { z } from "zod";
import { addLearning, getProduct, listLearnings, updateLearningStatus } from "@/lib/db/repository";

const createSchema = z.object({
  learning: z.string().min(4).max(500),
  evidence: z.string().min(2).max(300),
  appliesTo: z.string().optional(),
  status: z.enum(["active", "watch", "retired"]).optional(),
});

const patchSchema = z.object({
  learningId: z.string(),
  status: z.enum(["active", "watch", "retired"]),
  retireReason: z.string().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json({ learnings: listLearnings(product.id) });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid learning", details: parsed.error.flatten() }, { status: 400 });
  }
  const entry = addLearning({ productId: product.id, ...parsed.data });
  return NextResponse.json({ learning: entry }, { status: 201 });
}

export async function PATCH(req: Request) {
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update", details: parsed.error.flatten() }, { status: 400 });
  }
  const ok = updateLearningStatus(parsed.data.learningId, parsed.data.status, parsed.data.retireReason);
  return NextResponse.json({ updated: ok });
}
