import dotenv from "dotenv";
import os from "os";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import { createAdminClient } from "@/lib/supabase/admin";
import { generatePhoneSyncToken } from "@/lib/gallery/phone-ingest";

function getLanIp(): string {
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (!addrs) continue;
    if (/wsl|vethernet|docker|hyper-v/i.test(name)) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        return addr.address;
      }
    }
  }
  return "127.0.0.1";
}

async function main() {
  const supabase = createAdminClient();
  const { data: profile, error: pErr } = await supabase
    .from("profiles")
    .select("id")
    .limit(1)
    .single();

  if (pErr || !profile) {
    throw new Error(
      `No creator profile found in Supabase: ${pErr?.message || "empty"}`
    );
  }

  const { rawToken, tokenHash, tokenPrefix } = generatePhoneSyncToken();
  const nowIso = new Date().toISOString();

  const { error: upsertErr } = await supabase
    .from("phone_sync_tokens")
    .upsert(
      {
        user_id: profile.id,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        created_at: nowIso,
        last_used_at: null,
      },
      { onConflict: "user_id" }
    );

  if (upsertErr) {
    throw new Error(`Failed to save token: ${upsertErr.message}`);
  }

  const lanIp = getLanIp();
  const syncUrl = `http://${lanIp}:3000/api/gallery/phone-sync`;

  console.log("\n=== CreatorPilot Phone Sync Token Generated ===");
  console.log(`Token prefix: ${tokenPrefix}...`);
  console.log(`LAN Sync URL: ${syncUrl}\n`);
  console.log("Paste these into Termux on your Android phone:\n");
  console.log(`export CREATORPILOT_SYNC_URL="${syncUrl}"`);
  console.log(`export CREATORPILOT_SYNC_TOKEN="${rawToken}"`);
  console.log("\nThen run:");
  console.log("bash ~/android-termux-sync.sh --once --limit 10   # test first 10 photos");
  console.log("bash ~/android-termux-sync.sh --watch             # continuous auto-sync\n");
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
