import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Privacy Policy & Privacy Letter (RA 10173) — DBOT",
  description:
    "DBOT Privacy Policy and Privacy Letter in compliance with Republic Act No. 10173 (Data Privacy Act of 2012 of the Republic of the Philippines).",
};

const DATA_SUBJECT_RIGHTS = [
  {
    title: "Right to Be Informed",
    detail:
      "You have the right to know whether your personal data is being collected, processed, stored, or shared, including the specific purpose and legal basis.",
  },
  {
    title: "Right to Access",
    detail:
      "You may request reasonable access to the personal information we hold about you, how it was obtained, and the third-party services connected to your account.",
  },
  {
    title: "Right to Object",
    detail:
      "You may object to the processing of your personal data, withdraw OAuth permissions, or unlink Telegram, Google, and social accounts at any time.",
  },
  {
    title: "Right to Erasure or Blocking",
    detail:
      "You may request the suspension, withdrawal, blocking, or permanent deletion of your account and stored tokens when data is no longer necessary or consent is withdrawn.",
  },
  {
    title: "Right to Rectification",
    detail:
      "You have the right to dispute and immediately correct any inaccuracy or error in your personal information or Brand Voice profile.",
  },
  {
    title: "Right to Data Portability",
    detail:
      "Where processing is carried out electronically, you may obtain a copy of your personal data in a structured, commonly used electronic format.",
  },
  {
    title: "Right to File a Complaint & Damages",
    detail:
      "If you believe your data privacy rights have been violated, you have the right to lodge a complaint with the National Privacy Commission (NPC) and seek indemnification as provided by law.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white text-[#1d1d1f]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[920px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="DBOT logo"
              width={26}
              height={26}
              className="object-contain"
            />
            <span className="font-brand text-[20px] font-bold uppercase tracking-[0.06em] text-[#1d1d1f]">
              DBOT
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/terms"
              className="text-[13px] font-medium text-[#6e6e73] transition-colors hover:text-[#1d1d1f]"
            >
              Terms &amp; Policy
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f5f5f7] px-3.5 py-1.5 text-[12.5px] font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.06]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[920px] px-5 py-14 sm:px-8 sm:py-20">
        {/* Top Badge & Title */}
        <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.07] bg-[#f5f5f7] px-3.5 py-1.5 text-[12px] font-medium text-[#515154]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Republic Act No. 10173 · Data Privacy Act of 2012 (Philippines)</span>
        </div>

        <h1 className="mt-5 text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#1d1d1f] sm:text-[46px]">
          Privacy Letter &amp; Data Privacy Policy
        </h1>
        <p className="mt-3 text-[14.5px] text-[#6e6e73]">
          Effective Date: December 2, 2026 · Jurisdiction: Republic of the
          Philippines
        </p>

        {/* Formal Privacy Letter Card */}
        <section className="mt-10 rounded-3xl border border-black/[0.08] bg-[#f5f5f7] p-7 sm:p-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#86868b]">
            Privacy Letter to Our Creators
          </p>
          <div className="mt-4 space-y-4 text-[15px] leading-[1.7] text-[#1d1d1f]">
            <p>Dear Creator,</p>
            <p>
              At <strong>DBOT</strong>, we recognize that your media library,
              voice notes, social accounts, and calendar schedules are personal
              and essential to your work. We are committed to protecting your
              fundamental right to privacy in strict compliance with{" "}
              <strong>
                Republic Act No. 10173 (Data Privacy Act of 2012)
              </strong>
              , its Implementing Rules and Regulations (IRR), and the issuances
              of the{" "}
              <strong>National Privacy Commission (NPC)</strong> of the
              Philippines.
            </p>
            <p>
              We collect and process only the minimum data required to operate
              your voice-first Telegram publishing agent, never sell your
              personal information, and give you complete control to review,
              revoke, or permanently delete your connected accounts at any time.
            </p>
            <p className="pt-2 text-[14px] font-medium text-[#515154]">
              Sincerely,
              <br />
              <span className="text-[#1d1d1f]">
                The DBOT Team &amp; Data Protection Officer
              </span>
            </p>
          </div>
        </section>

        {/* Policy Sections */}
        <div className="mt-12 space-y-10 text-[15px] leading-[1.7] text-[#515154]">
          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              1. Legal Basis &amp; Principles of Processing
            </h2>
            <p className="mt-3">
              In accordance with Section 11 and Section 12 of{" "}
              <strong className="text-[#1d1d1f]">RA 10173</strong>, DBOT adheres
              to the principles of{" "}
              <strong className="text-[#1d1d1f]">
                transparency, legitimate purpose, and proportionality
              </strong>
              . We process your personal data based on your explicit consent
              (when you create an account and authorize third-party integrations)
              and contractual necessity to deliver the automated publishing,
              media syncing, and reminder features you request.
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              2. Personal Data We Collect
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong className="text-[#1d1d1f]">Account Information:</strong>{" "}
                Your email address, full name, and authentication credentials
                managed securely via Supabase Auth.
              </li>
              <li>
                <strong className="text-[#1d1d1f]">
                  Telegram Bot Interactions:
                </strong>{" "}
                Your linked Telegram chat ID, text instructions, voice notes,
                and media uploaded to your Telegram Vault for captioning and
                publishing.
              </li>
              <li>
                <strong className="text-[#1d1d1f]">
                  Google Workspace Integrations:
                </strong>{" "}
                Permission-scoped Google Drive media folders (read/sync) and
                Google Calendar events strictly authorized through Google OAuth
                2.0.
              </li>
              <li>
                <strong className="text-[#1d1d1f]">
                  Social Media &amp; Brand Voice Data:
                </strong>{" "}
                Connected social profile tokens (Instagram, TikTok, YouTube,
                LinkedIn, X, Facebook), custom Brand Voice guidelines, and
                scheduled post drafts.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              3. How We Use &amp; Share Your Information
            </h2>
            <p className="mt-3">
              Your data is used strictly to analyze your selected media with AI
              to draft tailored captions, publish approved posts to your
              connected social channels, sync your numbered gallery, and send
              calendar reminders. We transmit media or prompts only to the
              essential sub-processors needed to fulfill your commands (such as
              Google Gemini AI, Supabase, Telegram, and the unified social
              publishing API).{" "}
              <strong className="text-[#1d1d1f]">
                We do not sell, rent, or trade your personal data to advertisers
                or third-party brokers.
              </strong>
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              4. Security Measures &amp; Data Retention
            </h2>
            <p className="mt-3">
              Pursuant to Section 20 of RA 10173, DBOT implements reasonable and
              appropriate organizational, physical, and technical security
              measures—including encrypted OAuth token storage, HTTPS/TLS
              transport encryption, and row-level access controls—to protect
              your data against unauthorized access, alteration, disclosure, or
              loss. Personal data and OAuth tokens are retained only while your
              account remains active or until you unlink a service or request
              account deletion.
            </p>
          </section>

          <section id="rights" className="scroll-mt-24">
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              5. Your Rights as a Data Subject (RA 10173, Chapter IV)
            </h2>
            <p className="mt-3">
              Under Philippine law, you are guaranteed the following rights over
              your personal data:
            </p>
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
              {DATA_SUBJECT_RIGHTS.map((right) => (
                <div
                  key={right.title}
                  className="rounded-2xl border border-black/[0.07] bg-[#f5f5f7]/75 p-5"
                >
                  <h3 className="text-[15px] font-semibold text-[#1d1d1f]">
                    {right.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.6] text-[#6e6e73]">
                    {right.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-black/[0.07] bg-white p-7 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.12)]">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              6. Data Protection Officer (DPO) &amp; Inquiries
            </h2>
            <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#6e6e73]">
              To exercise any of your rights under RA 10173, request data
              deletion, or report a privacy concern, please contact our Data
              Protection Officer:
            </p>
            <div className="mt-4 space-y-1 text-[14px] text-[#1d1d1f]">
              <p>
                <strong>Office of the Data Protection Officer — DBOT</strong>
              </p>
              <p className="text-[#6e6e73]">
                Email: privacy@dbot.app · Jurisdiction: Republic of the
                Philippines
              </p>
              <p className="text-[13px] text-[#86868b]">
                You may also reach the National Privacy Commission (NPC) at{" "}
                <span className="text-[#515154]">privacy.gov.ph</span>.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
