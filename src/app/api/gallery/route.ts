import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MediaItem } from "@/types/database";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      authenticated: false,
      items: [] as MediaItem[],
    });
  }

  const { data } = await supabase
    .from("media_items")
    .select("*")
    .eq("user_id", user.id)
    .order("gallery_number", { ascending: false });

  const activeItems = ((data as MediaItem[]) || []).filter(
    (item) => !item.is_archived
  );

  return NextResponse.json({
    authenticated: true,
    items: activeItems,
  });
}
