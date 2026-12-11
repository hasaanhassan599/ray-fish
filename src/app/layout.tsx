import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ray International Fish Trader",
  description: "Ray International Fish Trader - Wholesale Business Management & Accounting System (Lahore, Pakistan)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
