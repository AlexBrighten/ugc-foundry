import { exportProductMarketingMarkdown, getProduct } from "@/lib/db/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const product = getProduct(id);
  if (!product) {
    return new Response("Product not found", { status: 404 });
  }
  const md = exportProductMarketingMarkdown(product.id);
  return new Response(md ?? "", {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${product.slug}-product-marketing.md"`,
    },
  });
}
