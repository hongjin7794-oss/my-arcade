import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "클라우드 가계부",
  description: "Supabase에 저장되는 원화 가계부",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
