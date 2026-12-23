"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Transaction, TxType } from "@/lib/supabase";

const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });
const compact = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("ko-KR");

// 그래프 좌표 (px). 너비는 실제 화면 폭을 따라가서 글자가 줄어들지 않게 한다.
const H = 220;
const PAD = { top: 30, right: 12, bottom: 24, left: 52 }; // 위쪽은 '최고' 표시 자리
const PLOT_H = H - PAD.top - PAD.bottom;

// 색은 앱의 수입·지출 색과 같다 (색약 구분 검사 통과: blue-600 / rose-600)
const SERIES: { key: TxType; label: string; color: string }[] = [
  { key: "income", label: "수입", color: "#2563eb" },
  { key: "expense", label: "지출", color: "#e11d48" },
];
const SURFACE = "#ffffff";

/** 최댓값을 덮는 깔끔한 눈금 (0, 5,000, 10,000 …) */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1000];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw)!;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/**
 * 카드 뒤에 옅게 까는 '달러 지폐 느낌' 장식 그림.
 * 실제 지폐를 베끼지 않으려고 인물·인장·발행 기관 이름·일련번호는 넣지 않고,
 * 회녹색 지폐 색, 겹테두리, 양쪽 꽃무늬, 가운데 큰 '$', 'DOLLAR' 띠로만 분위기를 낸다.
 * 왼쪽 위는 카드 제목 자리라 비워 둔다.
 */
function BillBackdrop() {
  const ink = "#2f5d3a";
  const paper = "#e3ebdc";
  const rosette = (cx: number, cy: number, r: number) => (
    <g>
      {[r, r * 0.75, r * 0.5].map((rr) => (
        <circle key={rr} cx={cx} cy={cy} r={rr} fill="none" stroke={ink} strokeWidth="0.6" />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse
          key={i}
          cx={cx}
          cy={cy}
          rx={r}
          ry={r * 0.3}
          fill="none"
          stroke={ink}
          strokeWidth="0.35"
          transform={`rotate(${i * 15} ${cx} ${cy})`}
        />
      ))}
    </g>
  );
  const corner = (x: number, y: number) => (
    <g>
      <circle cx={x} cy={y} r="11" fill={paper} stroke={ink} strokeWidth="0.8" />
      <text x={x} y={y + 5} fontSize="14" fontWeight="700" fill={ink} textAnchor="middle">
        $
      </text>
    </g>
  );
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 136"
      preserveAspectRatio="xMidYMid meet"
      className="pointer-events-none absolute inset-3 -z-10 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] opacity-20"
    >
      {/* 지폐 종이와 겹테두리 */}
      <rect x="2" y="2" width="316" height="132" rx="4" fill="#d3dccb" stroke={ink} strokeWidth="2.5" />
      <rect x="8" y="8" width="304" height="120" rx="3" fill="none" stroke={ink} strokeWidth="1" />
      <rect
        x="11"
        y="11"
        width="298"
        height="114"
        rx="2"
        fill="none"
        stroke={ink}
        strokeWidth="0.5"
        strokeDasharray="1.5 1.5"
      />

      {/* 양쪽 꽃무늬 */}
      {rosette(62, 78, 30)}
      {rosette(258, 78, 30)}

      {/* 가운데 타원과 큰 $ */}
      <ellipse cx="160" cy="68" rx="40" ry="46" fill={paper} stroke={ink} strokeWidth="1" />
      <ellipse cx="160" cy="68" rx="35" ry="41" fill="none" stroke={ink} strokeWidth="0.5" />
      <text x="160" y="88" fontSize="56" fontWeight="700" fill={ink} textAnchor="middle">
        $
      </text>

      {/* 아래 띠 글자 */}
      <rect x="110" y="112" width="100" height="14" rx="7" fill={paper} stroke={ink} strokeWidth="0.6" />
      <text x="160" y="123" fontSize="10" fontWeight="700" fill={ink} textAnchor="middle" letterSpacing="3">
        DOLLAR
      </text>

      {/* 모서리 $ (왼쪽 위는 제목 자리라 비움) */}
      {corner(296, 24)}
      {corner(24, 112)}
      {corner(296, 112)}
    </svg>
  );
}

type Day = { day: number; income: number; expense: number; incomeCount: number; expenseCount: number };

export default function DailyChart({
  items,
  month,
  loading = false,
}: {
  items: Transaction[];
  /** "2026-12" 형식. 서버에서 미리 그릴 때는 아직 몰라서 null (31일짜리 빈 틀로 그림) */
  month: string | null;
  loading?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(240, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const PLOT_W = W - PAD.left - PAD.right;

  const days = useMemo<Day[]>(() => {
    let last = 31;
    if (month) {
      const [y, m] = month.split("-").map(Number);
      last = new Date(y, m, 0).getDate();
    }
    const totals = Array.from({ length: last }, (_, i) => ({
      day: i + 1,
      income: 0,
      expense: 0,
      incomeCount: 0,
      expenseCount: 0,
    }));
    for (const t of items) {
      const d = totals[Number(t.occurred_on.slice(8, 10)) - 1];
      if (!d) continue;
      d[t.type] += t.amount;
      if (t.type === "income") d.incomeCount += 1;
      else d.expenseCount += 1;
    }
    return totals;
  }, [items, month]);

  // 제일 큰 금액: 수입·지출을 통틀어 하루 합계가 가장 큰 점
  const peak = useMemo(() => {
    let best: { i: number; key: TxType; value: number } | null = null;
    days.forEach((d, i) => {
      for (const s of SERIES) {
        if (d[s.key] > 0 && (!best || d[s.key] > best.value)) best = { i, key: s.key, value: d[s.key] };
      }
    });
    return best as { i: number; key: TxType; value: number } | null;
  }, [days]);

  const ticks = niceTicks(peak?.value ?? 0);
  const top = ticks[ticks.length - 1];
  const useCompact = top >= 10000;
  const fmtTick = (v: number) => (useCompact ? compact.format(v) : full.format(v));

  const step = days.length > 1 ? PLOT_W / (days.length - 1) : 0;
  const xOf = (i: number) => PAD.left + step * i;
  const yOf = (v: number) => PAD.top + PLOT_H - (v / top) * PLOT_H;
  const base = PAD.top + PLOT_H;

  const mon = month ? Number(month.slice(5, 7)) : null;
  const monLabel = mon ? `${mon}월` : "이번 달";
  const active = hover !== null ? days[hover] : null;
  const peakSeries = peak ? SERIES.find((s) => s.key === peak.key)! : null;

  // '최고' 글자가 오른쪽·왼쪽 끝에서 잘리지 않게 정렬 방향을 바꾼다
  const peakX = peak ? xOf(peak.i) : 0;
  const peakAnchor = peakX > W - 120 ? "end" : peakX < PAD.left + 80 ? "start" : "middle";

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * PLOT_W;
    setHover(Math.max(0, Math.min(days.length - 1, Math.round(x / step))));
  }

  return (
    // isolate: 지폐 그림(-z-10)을 카드 배경 위, 그래프 내용 아래에 둔다
    <section className="relative isolate overflow-hidden rounded-2xl bg-white/75 backdrop-blur-sm p-5 shadow-sm">
      <BillBackdrop />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{monLabel} 전체 내역 추이</h2>
          <p className="text-sm text-slate-500">
            {loading
              ? "불러오는 중…"
              : peak && peakSeries
                ? `제일 큰 금액: ${peak.i + 1}일 ${peakSeries.label} ${won.format(peak.value)}`
                : "이번 달 내역이 아직 없어요."}
          </p>
        </div>
        {/* 범례: 선 모양 견본 + 이름 */}
        <ul className="flex gap-3 text-sm text-slate-600">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <svg width="18" height="10" aria-hidden>
                <line x1="1" x2="17" y1="5" y2="5" stroke={s.color} strokeWidth="2" strokeLinecap="round" />
                <circle cx="9" cy="5" r="3" fill={s.color} />
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      <div ref={boxRef} className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block w-full"
          role="img"
          aria-label={`${monLabel} 일별 수입·지출 꺾은선 그래프${
            peak && peakSeries ? `, 제일 큰 금액 ${peak.i + 1}일 ${peakSeries.label} ${won.format(peak.value)}` : ""
          }`}
        >
          {/* 가로 눈금선 + 금액 */}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={yOf(v)} y2={yOf(v)} stroke="#e2e8f0" strokeWidth={1} />
              <text
                x={PAD.left - 6}
                y={yOf(v)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={11}
                fill="#64748b"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {fmtTick(v)}
              </text>
            </g>
          ))}

          {/* 날짜 눈금 */}
          {days.map((d, i) =>
            d.day === 1 || d.day % 5 === 0 ? (
              <text key={d.day} x={xOf(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="#64748b">
                {d.day}
              </text>
            ) : null,
          )}

          {/* 마우스가 있는 날짜의 세로선 */}
          {hover !== null && (
            <line x1={xOf(hover)} x2={xOf(hover)} y1={PAD.top} y2={base} stroke="#94a3b8" strokeWidth={1} />
          )}

          {/* 꺾은선 + 금액이 있는 날의 점 */}
          {SERIES.map((s) => (
            <g key={s.key}>
              <polyline
                points={days.map((d, i) => `${xOf(i)},${yOf(d[s.key])}`).join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {days.map((d, i) =>
                d[s.key] > 0 ? (
                  <circle
                    key={d.day}
                    cx={xOf(i)}
                    cy={yOf(d[s.key])}
                    r={hover === i ? 5 : 4}
                    fill={s.color}
                    stroke={SURFACE}
                    strokeWidth={2}
                  />
                ) : null,
              )}
            </g>
          ))}

          {/* 제일 큰 금액 강조: 큰 점 + 금액 글씨 */}
          {peak && peakSeries && (
            <g>
              <circle cx={peakX} cy={yOf(peak.value)} r={8} fill="none" stroke={peakSeries.color} strokeWidth={2} />
              <text
                x={peakX}
                y={yOf(peak.value) - 14}
                textAnchor={peakAnchor}
                fontSize={12}
                fontWeight={700}
                fill="#0f172a"
              >
                👑 최고 {won.format(peak.value)}
              </text>
            </g>
          )}

          <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} stroke="#cbd5e1" strokeWidth={1} />

          {/* 마우스·터치를 받는 투명 판 (그래프 전체) */}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={PLOT_W}
            height={PLOT_H}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {active && hover !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
            style={{ left: Math.min(Math.max(xOf(hover), 64), W - 64), top: 0 }}
          >
            <div className="mb-1 font-semibold">
              {mon}월 {active.day}일
            </div>
            {SERIES.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label} {won.format(active[s.key])}
                <span className="text-slate-400">
                  {" "}
                  · {s.key === "income" ? active.incomeCount : active.expenseCount}건
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-500">표로 보기</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-medium">날짜</th>
              <th className="py-1 text-right font-medium">수입</th>
              <th className="py-1 text-right font-medium">지출</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {days
              .filter((d) => d.income > 0 || d.expense > 0)
              .map((d) => (
                <tr key={d.day} className="border-t border-slate-100">
                  <td className="py-1">
                    {mon}월 {d.day}일
                  </td>
                  <td className="py-1 text-right">{won.format(d.income)}</td>
                  <td className="py-1 text-right">{won.format(d.expense)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
