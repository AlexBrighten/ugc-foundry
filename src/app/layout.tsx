import { Suspense } from "react";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { AppShell } from "@/components/AppShell";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "UGC Foundry — Claude-Powered MCP Creative Engine",
  description:
    "Multi-product B2C UGC automation studio powered by Claude and MCP. Grounded hooks, diagnostic funnels, A/B experiments, and autonomous discard-and-improve evolution.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full dark antialiased`}
    >
      <body className="min-h-full bg-[#09090b] text-[#f4f4f5] font-sans">
        <WorkspaceProvider>
          <Suspense fallback={<div className="min-h-screen bg-[#09090b]" />}>
            <AppShell>{children}</AppShell>
          </Suspense>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
