import { NextResponse } from "next/server";
import { z } from "zod";
import { concludeExperiment } from "@/lib/db/repository";

const schema = z.object({
  winningVariantId: z.string().nullable(),
  conclusionSummary: z.string().min(4).max(500),
  promoteToPlaybook: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const exp = concludeExperiment({ id, ...parsed.data });
  if (!exp) return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
  return NextResponse.json({ experiment: exp });
}
