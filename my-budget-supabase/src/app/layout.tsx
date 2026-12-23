import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "클라우드 가계부",
  description: "Supabase에 저장되는 원화 가계부",
  // 아이폰 '홈 화면에 추가' 시 주소창 없이 앱처럼 열기
  appleWebApp: {
    title: "가계부",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0d13", // 휴대폰 상단 상태바·주소창 색을 배경과 맞춤
  viewportFit: "cover", // 노치·둥근 화면 끝까지 채우고, 가릴 곳은 safe-area로 비켜 감
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full text-slate-900">{children}</body>
    </html>
  );
}
