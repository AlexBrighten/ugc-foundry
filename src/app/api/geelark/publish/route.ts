import { NextResponse } from "next/server";
import { z } from "zod";
import { GeelarkApiError } from "@/lib/geelark/client";
import { publishHookToGeelark } from "@/lib/geelark/publish-service";

const jsonSchema = z.object({
  productId: z.string().min(1),
  hookId: z.string().min(1),
  phoneId: z.string().optional(),
  platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
  videoUrl: z.string().optional(),
  captionOverride: z.string().optional(),
  scheduledAtIso: z.string().optional(),
  dryRun: z.boolean().optional(),
  approved: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const fileBytes =
        file && typeof file === "object" && "arrayBuffer" in file
          ? new Uint8Array(await (file as File).arrayBuffer())
          : undefined;
      const fileName =
        file && typeof file === "object" && "name" in file ? String((file as File).name) : undefined;

      const parsed = jsonSchema.safeParse({
        productId: String(form.get("productId") ?? ""),
        hookId: String(form.get("hookId") ?? ""),
        phoneId: form.get("phoneId") ? String(form.get("phoneId")) : undefined,
        platform: form.get("platform") ? String(form.get("platform")) : undefined,
        videoUrl: form.get("videoUrl") ? String(form.get("videoUrl")) : undefined,
        captionOverride: form.get("captionOverride") ? String(form.get("captionOverride")) : undefined,
        scheduledAtIso: form.get("scheduledAtIso") ? String(form.get("scheduledAtIso")) : undefined,
        dryRun: form.get("dryRun") === "false" ? false : true,
        approved: form.get("approved") === "true",
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid publish request", details: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const result = await publishHookToGeelark({
        ...parsed.data,
        fileBytes,
        fileName,
      });
      return NextResponse.json(result, { status: 201 });
    }

    const parsed = jsonSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid publish request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await publishHookToGeelark({
      ...parsed.data,
      dryRun: parsed.data.dryRun !== false,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof GeelarkApiError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          traceId: err.traceId,
          hint: err.hint,
        },
        { status: err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "GeeLark publish failed" },
      { status: 400 }
    );
  }
}
