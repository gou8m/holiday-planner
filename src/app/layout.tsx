import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { LiquidBackground } from "@/components/Liquid";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "HolidayWise – smart leave planner",
  description: "Plan annual leave around the holidays that actually apply to you, and get the longest breaks for the fewest leave days.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full"><LiquidBackground />{children}</body>
    </html>
  );
}
