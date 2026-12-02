import { Suspense } from "react";
import {
  ConnectionsClient,
  ConnectionsSkeleton,
} from "@/components/ConnectionsClient";

export default function ConnectionsPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#6e6e73]">
          Setup Hub
        </p>
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#1d1d1f]">
          Connections
        </h1>
        <p className="max-w-xl text-[14.5px] leading-relaxed text-[#6e6e73]">
          Link Telegram, your live Gallery folder, and your social channels.
          Once connected, command everything directly from Telegram.
        </p>
      </header>
      <Suspense fallback={<ConnectionsSkeleton />}>
        <ConnectionsClient />
      </Suspense>
    </div>
  );
}
