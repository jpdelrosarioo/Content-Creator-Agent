import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata = {
  title: "Terms of Service & Usage Policy — DBOT",
  description:
    "DBOT Terms of Service and Platform Policy governed by the laws of the Republic of the Philippines.",
};

export default function TermsPage() {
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
              href="/privacy"
              className="text-[13px] font-medium text-[#6e6e73] transition-colors hover:text-[#1d1d1f]"
            >
              Privacy Letter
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
        <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.07] bg-[#f5f5f7] px-3.5 py-1.5 text-[12px] font-medium text-[#515154]">
          <FileText className="h-3.5 w-3.5 text-[#1d1d1f]" />
          <span>Governed by the Laws of the Republic of the Philippines</span>
        </div>

        <h1 className="mt-5 text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#1d1d1f] sm:text-[46px]">
          Terms of Service &amp; Usage Policy
        </h1>
        <p className="mt-3 text-[14.5px] text-[#6e6e73]">
          Effective Date: December 2, 2026 · Republic of the Philippines
        </p>

        <div className="mt-12 space-y-10 text-[15px] leading-[1.7] text-[#515154]">
          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              1. Acceptance of Terms
            </h2>
            <p className="mt-3">
              By accessing or using <strong className="text-[#1d1d1f]">DBOT</strong>{" "}
              (including our web dashboard, Telegram AI agent, and connected
              publishing integrations), you agree to be bound by these Terms of
              Service and our{" "}
              <Link
                href="/privacy"
                className="font-medium text-[#1d1d1f] underline underline-offset-4"
              >
                Privacy Letter &amp; Data Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              2. Creator Content Ownership &amp; Intellectual Property
            </h2>
            <p className="mt-3">
              You retain 100% ownership and copyright over all videos, images,
              voice notes, and captions you upload or publish through DBOT, in
              accordance with{" "}
              <strong className="text-[#1d1d1f]">
                Republic Act No. 8293 (Intellectual Property Code of the
                Philippines)
              </strong>
              . You grant DBOT only a limited, revocable license to process and
              transmit your selected media solely to execute your publishing and
              caption-generation commands.
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              3. Acceptable Use &amp; Cybercrime Compliance
            </h2>
            <p className="mt-3">
              You agree not to use DBOT to publish unlawful, defamatory,
              infringing, fraudulent, or malicious content, or to violate{" "}
              <strong className="text-[#1d1d1f]">
                Republic Act No. 10175 (Cybercrime Prevention Act of 2012)
              </strong>{" "}
              or the community guidelines of connected platforms (Instagram,
              TikTok, YouTube, LinkedIn, X, Facebook, Telegram, and Google). You
              are responsible for reviewing AI-generated captions before
              approving or enabling hands-free auto-posting.
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              4. Third-Party Platform Integrations
            </h2>
            <p className="mt-3">
              DBOT connects with third-party services through official OAuth and
              API protocols. Availability of publishing, syncing, or calendar
              scheduling depends on the continued operation and policies of
              those respective platforms. You may disconnect any integration at
              any time from your Connections page.
            </p>
          </section>

          <section>
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              5. Governing Law &amp; Venue
            </h2>
            <p className="mt-3">
              These Terms of Service and any dispute arising out of or relating
              to your use of DBOT shall be governed by and construed in
              accordance with the laws of the{" "}
              <strong className="text-[#1d1d1f]">
                Republic of the Philippines
              </strong>
              , without regard to conflict-of-law principles. Any legal action
              or proceeding shall be brought exclusively before the proper
              courts of the Philippines.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
