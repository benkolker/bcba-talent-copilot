import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/TopNav";
import { ToastProvider } from "@/components/ToastProvider";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-serif",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "BCBA Talent Copilot | RI & MA Clinical Recruiting",
  description:
    "Hiring operations for Board Certified Behavior Analysts across Rhode Island and Massachusetts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${ibmPlexSans.variable} ${sourceSerif.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F2942] antialiased">
        <ToastProvider>
          <TopNav />
          <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
