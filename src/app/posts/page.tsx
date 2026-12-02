import { Clock, CheckCircle2, FileEdit } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PostDraft } from "@/types/database";

export const dynamic = "force-dynamic";

type DraftWithMedia = PostDraft & {
  media_items?: { gallery_number: number; file_name: string } | null;
};

export default async function PostsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let drafts: DraftWithMedia[] = [];
  if (user) {
    const { data } = await supabase
      .from("post_drafts")
      .select("*, media_items(gallery_number, file_name)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    drafts = (data as DraftWithMedia[]) || [];
  }

  const columns = [
    {
      title: "Pending Approval",
      desc: "Drafts waiting for your 1-tap Approve & Post in Telegram.",
      icon: FileEdit,
      items: drafts.filter((d) => d.status === "pending_approval"),
    },
    {
      title: "Scheduled Queue",
      desc: "Posts queued for future publishing by the cron worker.",
      icon: Clock,
      items: drafts.filter(
        (d) => d.status === "scheduled" || d.status === "publishing"
      ),
    },
    {
      title: "Published History",
      desc: "Live multi-platform posts with direct links and status.",
      icon: CheckCircle2,
      items: drafts.filter(
        (d) => d.status === "published" || d.status === "failed"
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          Posts, Drafts &amp; Scheduled Queue
        </h1>
        <p className="text-sm text-zinc-400">
          Every draft created by your Telegram AI agent appears here alongside
          its per-platform customized captions and publish status.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {columns.map((col) => {
          const Icon = col.icon;
          return (
            <div
              key={col.title}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Icon className="h-4 w-4 text-indigo-400" />
                  {col.title}
                </div>
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                  {col.items.length}
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-400">{col.desc}</p>

              {col.items.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
                  No items yet — send a voice command in Telegram to create a
                  draft.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {col.items.map((draft) => {
                    const firstPlatform = draft.platforms?.[0];
                    const firstCaption = firstPlatform
                      ? draft.platform_payloads?.[firstPlatform]?.caption
                      : "";
                    return (
                      <div
                        key={draft.id}
                        className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-indigo-300">
                            {draft.media_items
                              ? `#${draft.media_items.gallery_number} ${draft.media_items.file_name}`
                              : "Media Item"}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              draft.status === "failed"
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-zinc-800 text-zinc-300"
                            }`}
                          >
                            {draft.status}
                          </span>
                        </div>

                        {firstCaption && (
                          <p className="mt-2 line-clamp-2 text-zinc-400">
                            {firstCaption}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {(draft.platforms || []).map((p) => (
                            <span
                              key={p}
                              className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
