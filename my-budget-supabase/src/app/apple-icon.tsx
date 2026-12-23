import { ImageResponse } from "next/og";
import { Logo } from "./icon";

// 아이폰 '홈 화면에 추가' 아이콘 (iOS가 모서리를 알아서 둥글게 깎음)
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<Logo px={180} />, { ...size });
}
