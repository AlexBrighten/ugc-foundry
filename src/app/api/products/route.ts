import { NextResponse } from "next/server";
import { connection } from "next/server";
import { z } from "zod";
import { createProduct, listProducts } from "@/lib/db/repository";

const createProductSchema = z.object({
  name: z.string().min(1).max(100),
  oneLiner: z.string().min(4).max(300),
  color: z.string().optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  productType: z.string().optional(),
  businessModel: z.string().optional(),
  price: z.number().min(0).optional(),
  aov: z.number().min(0).optional(),
  grossMarginPct: z.number().min(1).max(100).optional(),
  targetCpa: z.number().min(0).optional(),
  hardFloorCpa: z.number().min(0).optional(),
  targetRoas: z.number().min(0).optional(),
  hardFloorRoas: z.number().min(0).optional(),
  monthlyBudget: z.number().min(0).optional(),
  dailyBudget: z.number().min(0).optional(),
  primaryPlatform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
  landingPageUrl: z.string().optional(),
  approvedCta: z.string().optional(),
  accountState: z.enum(["exploration", "scaling"]).optional(),
  targetAudience: z.string().optional(),
  segments: z.array(z.string()).optional(),
  jtbd: z.array(z.string()).optional(),
  coreProblem: z.string().optional(),
  alternativesFallShort: z.array(z.string()).optional(),
  emotionalTension: z.string().optional(),
  differentiators: z.array(z.string()).optional(),
  directCompetitors: z.array(z.string()).optional(),
  antiPersona: z.string().optional(),
  objections: z.array(z.object({ objection: z.string(), response: z.string() })).optional(),
  customerPhrasesUse: z.array(z.string()).optional(),
  wordsToAvoid: z.array(z.string()).optional(),
  termsWeOwn: z.array(z.string()).optional(),
  toneSocial: z.string().optional(),
  complianceNotes: z.string().optional(),
  proofPoints: z.array(z.string()).optional(),
  conversionAction: z.string().optional(),
});

export async function GET() {
  await connection();
  return NextResponse.json({ products: listProducts() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid product payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const product = createProduct(parsed.data);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create product" },
      { status: 500 }
    );
  }
}
