import { NextResponse } from "next/server";
import {
  deleteProduct,
  getProduct,
  listChangelog,
  listGroundedInputs,
  listLearnings,
  updateProduct,
} from "@/lib/db/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json({
    product,
    inputs: listGroundedInputs(product.id),
    learnings: listLearnings(product.id),
    changelog: listChangelog(product.id),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const summary =
      typeof body.changeSummary === "string" && body.changeSummary.trim()
        ? body.changeSummary.trim()
        : "Updated product profile.";
    const { changeSummary: _ignored, ...patch } = body;
    void _ignored;
    const updated = updateProduct(id, patch, summary);
    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({ product: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ok = deleteProduct(id);
  if (!ok) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
