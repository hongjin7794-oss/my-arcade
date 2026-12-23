import { ImageResponse } from "next/og";

// 앱 아이콘 (안드로이드 홈 화면·설치용). 상단 바의 ₩ 로고와 같은 색
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<Logo px={512} />, { ...size });
}

export function Logo({ px }: { px: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#4f46e5",
      }}
    >
      {/* ₩ 글자는 기본 글꼴에 없어서(빌드 때 글꼴 다운로드 실패) 선으로 직접 그림 */}
      <svg width={px * 0.62} height={px * 0.62} viewBox="0 0 100 100" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 22 L32 80 L50 34 L68 80 L86 22" strokeWidth="10" />
        <path d="M10 46 H90 M10 62 H90" strokeWidth="7" />
      </svg>
    </div>
  );
}
