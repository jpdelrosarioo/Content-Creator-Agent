import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import { NavShell } from "@/components/NavShell";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-brand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DBOT — Voice-First AI Agent for Content Creators",
  description:
    "Talk to your AI agent on Telegram to post numbered gallery videos across 6 social platforms with tailored captions, plus manage your calendar and reminders.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={spaceGrotesk.variable}>
      <body suppressHydrationWarning className="min-h-screen antialiased">
        <NavShell>{children}</NavShell>
      </body>
    </html>
  );
}
