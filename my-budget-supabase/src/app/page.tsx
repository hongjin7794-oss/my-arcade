import Budget from "./budget";

// 첫 화면(제목·요약·그래프 틀·입력 폼)은 서버에서 미리 HTML로 그린다.
// 오늘 날짜처럼 브라우저 시간대가 필요한 값만 budget.tsx에서 브라우저가 채운다.
export default function Home() {
  return <Budget />;
}
