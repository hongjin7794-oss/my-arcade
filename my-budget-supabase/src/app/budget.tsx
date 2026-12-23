"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { supabase, type Transaction, type TxType } from "@/lib/supabase";
import DailyExpenseChart from "./daily-chart";

const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });

const CATEGORIES: Record<TxType, string[]> = {
  income: ["월급", "용돈", "부수입", "이자", "기타"],
  expense: ["식비", "교통", "주거", "통신", "쇼핑", "문화", "의료", "기타"],
};

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 오늘 날짜는 사용자 브라우저 시간대 기준이어야 해서 서버에서는 알 수 없다.
// 서버에서 미리 그릴 때와 첫 hydration 때는 null(빈 칸)로 그리고, 브라우저에서 바로 오늘 날짜로 채운다.
const noSubscribe = () => () => {};
function useToday() {
  return useSyncExternalStore(noSubscribe, today, () => null);
}

function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}

export default function Budget() {
  const todayStr = useToday();
  // 사용자가 고른 달. 고르기 전에는 이번 달.
  const [pickedMonth, setMonth] = useState<string | null>(null);
  const month = pickedMonth ?? todayStr?.slice(0, 7) ?? null;
  const [items, setItems] = useState<Transaction[]>([]);
  // 마지막으로 불러온 월. month와 다르면 아직 불러오는 중.
  const [loadedMonth, setLoadedMonth] = useState<string | null>(null);
  const loading = month === null || loadedMonth !== month;
  // 추가 후 같은 달을 다시 불러오기 위한 카운터
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState<TxType>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(CATEGORIES.expense[0]);
  const [memo, setMemo] = useState("");
  const [pickedDate, setDate] = useState<string | null>(null);
  const date = pickedDate ?? todayStr ?? "";
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!month) return;
    let cancelled = false;
    const { from, to } = monthRange(month);
    supabase
      .from("transactions")
      .select("*")
      .gte("occurred_on", from)
      .lte("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(`불러오기 실패: ${error.message}`);
          setItems([]);
        } else {
          setError(null);
          setItems(data as Transaction[]);
        }
        setLoadedMonth(month);
      });
    return () => {
      cancelled = true;
    };
  }, [month, reloadKey]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCategory = new Map<string, number>();
    for (const t of items) {
      if (t.type === "income") income += t.amount;
      else {
        expense += t.amount;
        byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
      }
    }
    const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
    return { income, expense, balance: income - expense, categories };
  }, [items]);

  function changeType(t: TxType) {
    setType(t);
    setCategory(CATEGORIES[t][0]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(/[^0-9]/g, ""));
    if (!value || value <= 0) {
      setError("금액을 1원 이상 입력하세요.");
      return;
    }
    setSaving(true);
    setError(null);
    const { error } = await supabase.from("transactions").insert({
      type,
      amount: value,
      category,
      memo: memo.trim() || null,
      occurred_on: date,
    });
    setSaving(false);
    if (error) {
      setError(`저장 실패: ${error.message}`);
      return;
    }
    setAmount("");
    setMemo("");
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
    else setReloadKey((k) => k + 1);
  }

  async function remove(t: Transaction) {
    if (!confirm(`${t.occurred_on} ${t.category} ${won.format(t.amount)} 내역을 삭제할까요?`)) return;
    const { error } = await supabase.from("transactions").delete().eq("id", t.id);
    if (error) setError(`삭제 실패: ${error.message}`);
    else setItems((prev) => prev.filter((x) => x.id !== t.id));
  }

  const monthLabel = month ? `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월` : "이번 달";

  // 날짜별로 묶은 내역 (items는 이미 최신 날짜 순)
  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of items) {
      const list = map.get(t.occurred_on) ?? [];
      list.push(t);
      map.set(t.occurred_on, list);
    }
    return [...map.entries()];
  }, [items]);

  return (
    <div className="min-h-full">
      {/* 상단 바: 스크롤해도 위에 붙어 있음 */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b0d13]/70 text-white backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              ₩
            </span>
            <h1 className="whitespace-nowrap text-[17px] font-semibold tracking-tight">
              {/* 좁은 화면에서는 달 선택 칸 자리를 위해 짧게 */}
              <span className="hidden sm:inline">클라우드 </span>가계부
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <IconButton label="이전 달" disabled={!month} onClick={() => month && setMonth(shiftMonth(month, -1))}>
              <path d="M15 18l-6-6 6-6" />
            </IconButton>
            <label htmlFor="month" className="sr-only">
              조회 월
            </label>
            <input
              id="month"
              name="month"
              type="month"
              value={month ?? ""}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="h-9 rounded-lg border border-white/10 bg-white/5 px-2.5 text-sm font-medium tabular-nums text-white outline-none [color-scheme:dark] hover:bg-white/10 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20"
            />
            <IconButton label="다음 달" disabled={!month} onClick={() => month && setMonth(shiftMonth(month, 1))}>
              <path d="M9 18l6-6-6-6" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* 모바일: 한 줄로 요약 → 입력 → 그래프 → 분류 → 내역 (order)
          넓은 화면: 왼쪽(요약·그래프·내역) + 오른쪽(입력·분류) 두 칸 */}
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6 lg:py-8">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          {/* 월별 요약 */}
          <section aria-label="월별 요약" className="card order-1 p-5 sm:p-6">
            <p className="text-sm font-medium text-slate-500">{monthLabel} 잔액</p>
            <p
              className={`mt-1 break-all text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
                summary.balance >= 0 ? "text-slate-900" : "text-rose-600"
              }`}
            >
              {won.format(summary.balance)}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
              <Stat label="수입" value={summary.income} dot="bg-blue-600" sign="+" />
              <Stat label="지출" value={summary.expense} dot="bg-rose-600" sign="-" />
            </div>
          </section>

          {/* 그래프는 불러오는 동안에도 같은 크기로 자리를 잡아 둔다 (화면 밀림 방지) */}
          <div className="order-3">
            <DailyExpenseChart items={loading ? [] : items} month={month} loading={loading} />
          </div>

          {/* 내역 목록 */}
          <section className="card order-5 p-5 sm:p-6">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-base font-semibold">{monthLabel} 내역</h2>
              <span className="text-sm text-slate-400 tabular-nums">{items.length}건</span>
            </div>
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-400">불러오는 중…</p>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">이 달의 내역이 없어요.</p>
            ) : (
              <div className="space-y-4">
                {groups.map(([day, list]) => (
                  <div key={day}>
                    <h3 className="mb-1 text-xs font-medium text-slate-400">{dayLabel(day)}</h3>
                    <ul className="divide-y divide-slate-100">
                      {list.map((t) => (
                        <li key={t.id} className="group flex items-center gap-3 py-2.5">
                          <span
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg ${
                              t.type === "income" ? "bg-blue-50" : "bg-rose-50"
                            }`}
                            aria-hidden
                          >
                            {ICONS[t.category] ?? "📦"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-medium">{t.memo || t.category}</p>
                            <p className="text-xs text-slate-400">
                              {/* 메모가 없으면 제목이 이미 분류라 종류만 */}
                              {t.memo ? `${t.category} · ` : ""}
                              {t.type === "income" ? "수입" : "지출"}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-[15px] font-semibold tabular-nums ${
                              t.type === "income" ? "text-blue-600" : "text-slate-900"
                            }`}
                          >
                            {t.type === "income" ? "+" : "-"}
                            {won.format(t.amount)}
                          </span>
                          <button
                            onClick={() => remove(t)}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:text-rose-600"
                            aria-label={`${t.category} ${won.format(t.amount)} 삭제`}
                            title="삭제"
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                            </svg>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="contents lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-6">
          {/* 입력 폼 */}
          <section className="card order-2 p-5 sm:p-6">
            <h2 className="mb-4 text-base font-semibold">내역 추가</h2>
            <form onSubmit={submit} className="space-y-3.5">
              {/* 지출/수입 전환 (세그먼트) */}
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="group" aria-label="종류">
                {(["expense", "income"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => changeType(t)}
                    aria-pressed={type === t}
                    className={`h-9 rounded-lg text-sm font-semibold transition ${
                      type === t
                        ? `bg-white shadow-sm ${t === "income" ? "text-blue-600" : "text-rose-600"}`
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {t === "income" ? "수입" : "지출"}
                  </button>
                ))}
              </div>
              <Field label="금액">
                <div className="relative">
                  <input
                    id="amount"
                    name="amount"
                    inputMode="numeric"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, "");
                      setAmount(digits ? Number(digits).toLocaleString("ko-KR") : "");
                    }}
                    className="input pr-9 text-right text-lg font-semibold tabular-nums"
                    required
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    원
                  </span>
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="날짜">
                  <input id="date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" required />
                </Field>
                <Field label="분류">
                  <select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="input">
                    {CATEGORIES[type].map((c) => (
                      <option key={c} value={c}>
                        {ICONS[c]} {c}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="메모">
                <input id="memo" name="memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택 입력" className="input" maxLength={100} />
              </Field>
              {error && <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={saving}
                className="h-11 w-full rounded-xl bg-indigo-600 text-[15px] font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:opacity-50"
              >
                {saving ? "저장 중…" : "추가하기"}
              </button>
            </form>
          </section>

          {/* 지출 분류: 항목 수에 따라 높이가 달라서 입력 폼 아래에 둬 위쪽 화면을 밀지 않게 한다 */}
          {summary.categories.length > 0 && (
            <section className="card order-4 p-5 sm:p-6">
              <h2 className="mb-4 text-base font-semibold">지출 분류</h2>
              <ul className="space-y-3.5">
                {summary.categories.map(([name, sum]) => {
                  const pct = summary.expense ? (sum / summary.expense) * 100 : 0;
                  return (
                    <li key={name} className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-medium">
                          <span aria-hidden>{ICONS[name] ?? "📦"}</span>
                          {name}
                        </span>
                        <span className="tabular-nums text-slate-600">
                          {won.format(sum)} <span className="text-slate-400">· {pct.toFixed(0)}%</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-slate-100">
                        <div className="h-1.5 rounded-full bg-rose-500" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}

const ICONS: Record<string, string> = {
  식비: "🍚",
  교통: "🚌",
  주거: "🏠",
  통신: "📱",
  쇼핑: "🛍️",
  문화: "🎬",
  의료: "💊",
  기타: "📦",
  월급: "💼",
  용돈: "🎁",
  부수입: "💡",
  이자: "🏦",
};

/** "2026-12" 에서 delta 달만큼 이동 */
function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12-23" → "12월 23일 (수)" */
function dayLabel(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const w = "일월화수목금토"[new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${w})`;
}

function Stat({ label, value, dot, sign }: { label: string; value: number; dot: string; sign: string }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-sm text-slate-500">
        <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
        {label}
      </p>
      <p className="mt-0.5 break-all text-lg font-semibold tabular-nums">
        {value > 0 ? sign : ""}
        {won.format(value)}
      </p>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}
