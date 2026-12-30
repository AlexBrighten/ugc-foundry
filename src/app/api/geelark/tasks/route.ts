import { NextResponse, connection } from "next/server";
import { listGeelarkTasks, updateGeelarkTask } from "@/lib/db/repository";
import { GeelarkApiError, queryGeelarkTasks } from "@/lib/geelark/client";

export async function GET(req: Request) {
  await connection();
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId") || undefined;
  const hookId = url.searchParams.get("hookId") || undefined;
  const refresh = url.searchParams.get("refresh") === "1";

  let tasks = listGeelarkTasks({ productId, hookId, limit: 100 });
  if (!refresh) {
    return NextResponse.json({ tasks, refreshedCount: 0, refreshError: null });
  }

  const pollable = tasks.filter(
    (t) =>
      !t.dryRun &&
      Boolean(t.taskId) &&
      (t.status === "waiting" || t.status === "executing" || t.status === "uploading")
  );
  if (pollable.length === 0) {
    return NextResponse.json({ tasks, refreshedCount: 0, refreshError: null });
  }

  try {
    const ids = pollable.map((t) => t.taskId!);
    const { items, traceId } = await queryGeelarkTasks(ids);
    let updatedCount = 0;
    for (const remote of items) {
      const local = pollable.find((t) => t.taskId === remote.taskId);
      if (!local) continue;
      const errText = remote.failDesc
        ? `${remote.failCode ? `[${remote.failCode}] ` : ""}${remote.failDesc}`
        : null;
      updateGeelarkTask(local.id, {
        status: remote.status,
        lastError: errText,
        rawResponse: remote.raw,
      });
      updatedCount++;
    }
    tasks = listGeelarkTasks({ productId, hookId, limit: 100 });
    return NextResponse.json({ tasks, refreshedCount: updatedCount, traceId, refreshError: null });
  } catch (err) {
    if (err instanceof GeelarkApiError) {
      return NextResponse.json(
        {
          tasks,
          refreshedCount: 0,
          refreshError: {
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
        tasks,
        refreshedCount: 0,
        refreshError: { message: err instanceof Error ? err.message : "Failed to refresh tasks" },
      },
      { status: 500 }
    );
  }
}
