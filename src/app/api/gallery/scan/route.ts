import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { analyzeUnindexedGalleryItems } from "@/lib/agent/media-analyzer";

export const runtime = "nodejs";

export async function POST() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const indexed = await analyzeUnindexedGalleryItems(user.id, 5);
    return NextResponse.json({
      indexedCount: indexed.length,
      items: indexed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI scan failed." },
      { status: 500 }
    );
  }
}
