import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addGroundedInput,
  deleteGroundedInput,
  getProduct,
  listGroundedInputs,
} from "@/lib/db/repository";

const schema = z.object({
  kind: z.enum(["review", "ad_comment", "winning_ad", "organic_trend", "objection", "founder_note"]),
  sourceLabel: z.string().min(1).max(120),
  content: z.string().min(5).max(2000),
  tags: z.array(z.string()).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json({ inputs: listGroundedInputs(product.id) });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  }
  const input = addGroundedInput({ productId: product.id, ...parsed.data });
  return NextResponse.json({ input }, { status: 201 });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const inputId = url.searchParams.get("inputId");
  if (!inputId) return NextResponse.json({ error: "inputId required" }, { status: 400 });
  const deleted = deleteGroundedInput(inputId);
  return NextResponse.json({ deleted });
}
