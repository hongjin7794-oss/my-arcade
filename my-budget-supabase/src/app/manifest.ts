import type { MetadataRoute } from "next";

// 안드로이드 크롬 '홈 화면에 추가' / 앱 설치 시 정보
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "클라우드 가계부",
    short_name: "가계부",
    description: "Supabase에 저장되는 원화 가계부",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#07080c",
    theme_color: "#0b0d13",
    lang: "ko",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
