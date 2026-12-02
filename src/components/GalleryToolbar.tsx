"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderSync,
  ImagePlus,
  RefreshCw,
  Smartphone,
  Sparkles,
} from "lucide-react";

export function GalleryToolbar({ onMutate }: { onMutate?: () => void }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<"sync" | "upload" | "photos" | "scan" | null>(
    null
  );
  const [message, setMessage] = useState<string | null>(null);

  async function handleAiScan() {
    setBusy("scan");
    setMessage("AI Agent is scanning & scoring unindexed media...");
    try {
      const res = await fetch("/api/gallery/scan", { method: "POST" });
      const data = (await res.json()) as {
        indexedCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "AI scan failed");
      setMessage(
        data.indexedCount && data.indexedCount > 0
          ? `AI indexed & scored ${data.indexedCount} item(s).`
          : "All gallery items are already indexed!"
      );
      if (onMutate) onMutate();
      else router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "AI scan failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncDrive() {
    setBusy("sync");
    setMessage(null);
    try {
      const res = await fetch("/api/gallery/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        syncedCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setMessage(
        `Synced ${data.syncedCount ?? 0} new item(s) from Google Drive.`
      );
      if (onMutate) onMutate();
      else router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleGooglePhotosPicker() {
    setBusy("photos");
    setMessage("Opening Google Photos...");
    try {
      const res = await fetch("/api/gallery/photos-picker", { method: "POST" });
      const data = (await res.json()) as {
        sessionId?: string;
        pickerUri?: string;
        error?: string;
      };
      if (!res.ok || !data.sessionId || !data.pickerUri) {
        throw new Error(data.error || "Failed to open Google Photos Picker.");
      }

      window.open(data.pickerUri, "_blank", "noopener,noreferrer");
      setMessage("Select videos/photos in Google Photos, then click Done...");

      for (let attempt = 0; attempt < 120; attempt++) {
        await new Promise((r) => setTimeout(r, 2500));
        const pollRes = await fetch(
          `/api/gallery/photos-picker?sessionId=${encodeURIComponent(data.sessionId)}`
        );
        const pollData = (await pollRes.json()) as {
          ready?: boolean;
          importedCount?: number;
          error?: string;
        };
        if (!pollRes.ok) {
          throw new Error(pollData.error || "Google Photos import failed.");
        }
        if (pollData.ready) {
          setMessage(
            `Imported ${pollData.importedCount ?? 0} item(s) from Google Photos!`
          );
          if (onMutate) onMutate();
          else router.refresh();
          return;
        }
      }

      setMessage("Google Photos selection timed out. Try again when ready.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Google Photos error");
    } finally {
      setBusy(null);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    setBusy("upload");
    setMessage(
      files.length === 1
        ? `Uploading ${files[0].name}...`
        : `Uploading 1 of ${files.length} from Phone Gallery...`
    );

    let uploadedCount = 0;
    let skippedCount = 0;
    const savedNumbers: number[] = [];
    let lastError: string | null = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (files.length > 1) {
          setMessage(
            `Uploading ${i + 1} of ${files.length} from Phone Gallery...`
          );
        }

        const fd = new FormData();
        fd.append("file", file);
        if (file.lastModified) {
          fd.append("lastModified", String(file.lastModified));
        }
        const res = await fetch("/api/gallery/upload", {
          method: "POST",
          body: fd,
        });
        const data = (await res.json()) as {
          items?: Array<{ gallery_number: number; file_name: string }>;
          item?: { gallery_number: number; file_name: string } | null;
          skipped?: Array<{ galleryNumber: number }>;
          error?: string;
        };

        if (!res.ok) {
          lastError = data.error || `Failed to upload ${file.name}`;
          continue;
        }

        const uploaded = data.items ?? (data.item ? [data.item] : []);
        uploadedCount += uploaded.length;
        for (const item of uploaded) {
          savedNumbers.push(item.gallery_number);
        }
        skippedCount += data.skipped?.length ?? 0;
      }

      if (uploadedCount > 0) {
        const numSummary =
          savedNumbers.length <= 3
            ? savedNumbers.map((n) => `#${n}`).join(", ")
            : `#${savedNumbers[0]}–#${savedNumbers[savedNumbers.length - 1]}`;
        const skippedNote =
          skippedCount > 0 ? ` (${skippedCount} already in gallery)` : "";
        setMessage(
          `Saved ${uploadedCount} item(s) from Phone Gallery (${numSummary})${skippedNote}.`
        );
        if (onMutate) onMutate();
        else router.refresh();
      } else if (skippedCount > 0) {
        setMessage(
          `Already in gallery (${skippedCount} duplicate${skippedCount === 1 ? "" : "s"} skipped).`
        );
      } else {
        setMessage(lastError || "Upload failed");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.02] hover:bg-neutral-100 active:scale-[0.98] disabled:opacity-50"
        >
          {busy === "upload" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Smartphone className="h-3.5 w-3.5" />
          )}
          Phone Gallery
        </button>

        <button
          onClick={handleGooglePhotosPicker}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.02] hover:bg-neutral-100 active:scale-[0.98] disabled:opacity-50"
        >
          {busy === "photos" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5" />
          )}
          Google Photos
        </button>

        <button
          onClick={handleAiScan}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.02] hover:bg-neutral-100 active:scale-[0.98] disabled:opacity-50"
        >
          {busy === "scan" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          AI Scan
        </button>

        <button
          onClick={handleSyncDrive}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] px-4 py-2 text-[12.5px] font-semibold text-white transition-all duration-150 hover:scale-[1.02] hover:bg-black active:scale-[0.98] disabled:opacity-50"
        >
          {busy === "sync" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FolderSync className="h-3.5 w-3.5" />
          )}
          Sync Drive
        </button>
      </div>

      {message && <p className="text-xs text-[#6e6e73]">{message}</p>}
    </div>
  );
}
