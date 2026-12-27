import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Twiggy Genie · Allergy-Safe AI Food Ordering",
  description:
    "Order food from any AI assistant over Streamable HTTP MCP with code-enforced diet, allergen, budget, and prompt-injection guardrails.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${bricolage.variable}`}
    >
      <body className="min-h-screen bg-[#FDFBF7] font-sans text-slate-900 antialiased selection:bg-pink-200 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
