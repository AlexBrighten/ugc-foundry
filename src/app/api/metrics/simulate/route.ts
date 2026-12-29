import { NextResponse } from "next/server";
import { clearSimulatedMetrics, getProduct } from "@/lib/db/repository";
import { simulateFunnelMetricsForProduct } from "@/lib/simulator";

export async function POST(req: Request) {
  const body = (await req.json()) as { productId?: string; windowStart?: string; windowEnd?: string };
  if (!body.productId) return NextResponse.json({ error: "productId required" }, { status: 400 });
  const product = getProduct(body.productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const end = body.windowEnd || new Date().toISOString().slice(0, 10);
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 14);
  const start = body.windowStart || startDate.toISOString().slice(0, 10);

  const created = simulateFunnelMetricsForProduct({ product, windowStart: start, windowEnd: end });
  return NextResponse.json({ created: created.length, simulated: true }, { status: 201 });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });
  const removed = clearSimulatedMetrics(productId);
  return NextResponse.json({ removed });
}
