import { NextResponse, connection } from "next/server";
import { z } from "zod";
import {
  deleteGeelarkProfile,
  getProduct,
  listGeelarkProfiles,
  upsertGeelarkProfile,
} from "@/lib/db/repository";
import {
  GeelarkApiError,
  getGeelarkConfigStatus,
  listGeelarkPhones,
} from "@/lib/geelark/client";
import { isFfprobeAvailable } from "@/lib/geelark/media-check";

const bindSchema = z.object({
  productId: z.string().min(1),
  platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]),
  phoneId: z.string().min(1),
  phoneName: z.string().optional(),
  proxyRegion: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: Request) {
  await connection();
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId") || undefined;
  const refresh = url.searchParams.get("refresh") === "1";

  const config = getGeelarkConfigStatus();
  const ffprobeAvailable = await isFfprobeAvailable();
  const mappings = listGeelarkProfiles(productId);

  if (!refresh) {
    return NextResponse.json({
      config,
      ffprobeAvailable,
      mappings,
      livePhones: null,
      liveError: null,
    });
  }

  try {
    const live = await listGeelarkPhones({ page: 1, pageSize: 100 });
    return NextResponse.json({
      config,
      ffprobeAvailable,
      mappings,
      livePhones: live.items,
      total: live.total,
      traceId: live.traceId,
      liveError: null,
    });
  } catch (err) {
    if (err instanceof GeelarkApiError) {
      return NextResponse.json(
        {
          config,
          ffprobeAvailable,
          mappings,
          livePhones: [],
          liveError: {
            message: err.message,
            code: err.code,
            traceId: err.traceId,
            hint: err.hint,
          },
        },
        { status: err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502 }
      );
    }
    return NextResponse.json(
      {
        config,
        ffprobeAvailable,
        mappings,
        livePhones: [],
        liveError: { message: err instanceof Error ? err.message : "Failed to sync phones" },
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const parsed = bindSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid phone binding", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const product = getProduct(parsed.data.productId);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  const mapping = upsertGeelarkProfile(parsed.data);
  return NextResponse.json({ mapping }, { status: 201 });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const phoneId = url.searchParams.get("phoneId");
  if (!phoneId) {
    return NextResponse.json({ error: "phoneId query param required" }, { status: 400 });
  }
  return NextResponse.json({ deleted: deleteGeelarkProfile(phoneId) });
}
