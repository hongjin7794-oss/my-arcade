"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Transaction } from "@/lib/supabase";

const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });
const compact = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("ko-KR");

// 그래프 좌표 (px). 너비는 실제 화면 폭을 따라가서 글자가 줄어들지 않게 한다.
const H = 200;
const PAD = { top: 12, right: 8, bottom: 24, left: 48 };
const PLOT_H = H - PAD.top - PAD.bottom;
const BAR = "#f43f5e"; // rose-500, 지출 색

/** 최댓값을 덮는 깔끔한 눈금 (0, 5,000, 10,000 …) */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1000];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw)!;
  const ticks = [];
  for (let v = 0; v <= max + step * 0.001 || ticks.length < 2; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export default function DailyExpenseChart({ items, month }: { items: Transaction[]; month: string }) {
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

  const days = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    const totals = Array.from({ length: last }, (_, i) => ({ day: i + 1, sum: 0, count: 0 }));
    for (const t of items) {
      if (t.type !== "expense") continue;
      const d = Number(t.occurred_on.slice(8, 10));
      if (totals[d - 1]) {
        totals[d - 1].sum += t.amount;
        totals[d - 1].count += 1;
      }
    }
    return totals;
  }, [items, month]);

  const max = Math.max(0, ...days.map((d) => d.sum));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const useCompact = top >= 10000;
  const fmtTick = (v: number) => (useCompact ? compact.format(v) : full.format(v));

  const band = PLOT_W / days.length;
  const barW = Math.min(24, band - 2); // 최대 24px, 이웃 막대와 2px 간격
  const yOf = (v: number) => PAD.top + PLOT_H - (v / top) * PLOT_H;

  const peak = days.reduce((a, b) => (b.sum > a.sum ? b : a), days[0]);
  const active = hover !== null ? days[hover] : null;
  const [, mm] = month.split("-");

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">{Number(mm)}월 일별 지출</h2>
      <p className="mb-3 text-sm text-slate-500">
        {max > 0 ? `가장 많이 쓴 날: ${peak.day}일 ${won.format(peak.sum)}` : "이번 달 지출이 아직 없어요."}
      </p>

      <div ref={boxRef} className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block w-full"
          role="img"
          aria-label={`${Number(mm)}월 일별 지출 막대그래프`}
          onMouseLeave={() => setHover(null)}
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

          {days.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            const y = yOf(d.sum);
            const h = PAD.top + PLOT_H - y;
            const r = Math.min(4, barW / 2, h);
            const x = cx - barW / 2;
            const base = PAD.top + PLOT_H;
            const showLabel = d.day === 1 || d.day % 5 === 0;
            return (
              <g key={d.day}>
                {d.sum > 0 && (
                  // 위쪽 모서리만 둥글게, 바닥은 직각
                  <path
                    d={`M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${base} Z`}
                    fill={BAR}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
                {showLabel && (
                  <text x={cx} y={H - 6} textAnchor="middle" fontSize={11} fill="#64748b">
                    {d.day}
                  </text>
                )}
                {/* 마우스가 닿는 영역은 막대보다 넓게 (날짜 칸 전체) */}
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={PLOT_H}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                />
              </g>
            );
          })}

          <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + PLOT_H} y2={PAD.top + PLOT_H} stroke="#cbd5e1" strokeWidth={1} />
        </svg>

        {active && hover !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
            style={{
              // 양 끝 날짜에서도 툴팁이 카드 밖으로 나가지 않게
              left: Math.min(Math.max(PAD.left + band * hover + band / 2, 56), W - 56),
              top: `${(Math.min(yOf(active.sum), PAD.top + PLOT_H - 4) / H) * 100}%`,
            }}
          >
            <div className="font-semibold">
              {Number(mm)}월 {active.day}일
            </div>
            <div>
              {won.format(active.sum)} · {active.count}건
            </div>
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-500">표로 보기</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-medium">날짜</th>
              <th className="py-1 text-right font-medium">지출</th>
              <th className="py-1 text-right font-medium">건수</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {days
              .filter((d) => d.sum > 0)
              .map((d) => (
                <tr key={d.day} className="border-t border-slate-100">
                  <td className="py-1">
                    {Number(mm)}월 {d.day}일
                  </td>
                  <td className="py-1 text-right">{won.format(d.sum)}</td>
                  <td className="py-1 text-right">{d.count}건</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
