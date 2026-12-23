"use client";

import dynamic from "next/dynamic";

// 오늘 날짜·이번 달을 사용자 브라우저 시간대 기준으로 정하기 위해 브라우저에서만 렌더링.
const Budget = dynamic(() => import("./budget"), {
  ssr: false,
  loading: () => <p className="py-20 text-center text-green-100">불러오는 중…</p>,
});

export default function Home() {
  return <Budget />;
}
