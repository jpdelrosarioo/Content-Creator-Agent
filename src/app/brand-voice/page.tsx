import { BrandVoiceForm } from "@/components/BrandVoiceForm";

export default function BrandVoicePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#6e6e73]">
          Preferences
        </p>
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#1d1d1f]">
          Agent Settings
        </h1>
        <p className="max-w-xl text-[14.5px] leading-relaxed text-[#6e6e73]">
          Configure your creator voice, language, hands-free auto-posting, and
          daily Telegram briefings. Changes apply immediately on your next
          Telegram message.
        </p>
      </header>
      <div className="rounded-3xl border border-black/[0.07] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)]">
        <BrandVoiceForm />
      </div>
    </div>
  );
}
