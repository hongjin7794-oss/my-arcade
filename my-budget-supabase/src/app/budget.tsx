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

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">🎄 클라우드 가계부</h1>
          <p className="mt-1 text-sm text-amber-200">⭐ Merry Christmas! 즐거운 연말 보내세요 🎁</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-green-100">조회 월</span>
          <input
            id="month"
            name="month"
            type="month"
            value={month ?? ""}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          />
        </label>
      </header>

      {/* 월별 요약 */}
      <section aria-label="월별 요약" className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        <SummaryCard label="수입" value={summary.income} className="text-blue-600" />
        <SummaryCard label="지출" value={summary.expense} className="text-rose-600" />
        <SummaryCard
          label="잔액"
          value={summary.balance}
          className={summary.balance >= 0 ? "text-emerald-600" : "text-rose-600"}
        />
      </section>

      {/* 그래프는 불러오는 동안에도 같은 크기로 자리를 잡아 둔다 (화면 밀림 방지) */}
      <DailyExpenseChart items={loading ? [] : items} month={month} loading={loading} />

      {/* 입력 폼 */}
      <section className="rounded-2xl bg-white/75 backdrop-blur-sm p-5 shadow-sm">
        <h2 className="mb-4 font-semibold">내역 추가</h2>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="flex gap-2 sm:col-span-2">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => changeType(t)}
                className={`flex-1 rounded-lg py-2 font-medium ${
                  type === t
                    ? t === "income"
                      ? "bg-blue-600 text-white"
                      : "bg-rose-600 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {t === "income" ? "수입" : "지출"}
              </button>
            ))}
          </div>
          <Field label="금액 (₩)">
            <input
              id="amount"
              name="amount"
              inputMode="numeric"
              placeholder="예: 12,000"
              value={amount}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, "");
                setAmount(digits ? Number(digits).toLocaleString("ko-KR") : "");
              }}
              className="input"
              required
            />
          </Field>
          <Field label="날짜">
            <input id="date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" required />
          </Field>
          <Field label="분류">
            <select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES[type].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="메모">
            <input id="memo" name="memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택" className="input" maxLength={100} />
          </Field>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-red-700 py-2.5 font-semibold text-white hover:bg-red-800 disabled:opacity-50 sm:col-span-2"
          >
            {saving ? "저장 중…" : "🎁 추가하기"}
          </button>
        </form>
      </section>

      {/* 지출 분류는 항목 수에 따라 높이가 달라서, 입력 폼 아래에 둬 위쪽 화면을 밀지 않게 한다 */}
      {summary.categories.length > 0 && (
        <section className="rounded-2xl bg-white/75 backdrop-blur-sm p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">
            {monthLabel} 지출 분류
          </h2>
          <ul className="space-y-2">
            {summary.categories.map(([name, sum]) => {
              const pct = summary.expense ? (sum / summary.expense) * 100 : 0;
              return (
                <li key={name} className="text-sm">
                  <div className="flex justify-between">
                    <span>{name}</span>
                    <span className="tabular-nums">
                      {won.format(sum)} <span className="text-slate-400">({pct.toFixed(0)}%)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-rose-400" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {/* 목록 */}
      <section className="rounded-2xl bg-white/75 backdrop-blur-sm p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">
          {monthLabel} 내역 <span className="text-sm font-normal text-slate-400">{items.length}건</span>
        </h2>
        {loading ? (
          <p className="py-8 text-center text-slate-400">불러오는 중…</p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-slate-400">이 달의 내역이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                    t.type === "income" ? "bg-blue-50 text-blue-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {t.type === "income" ? "수입" : "지출"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {t.category}
                    {t.memo && <span className="ml-2 font-normal text-slate-500">{t.memo}</span>}
                  </p>
                  <p className="text-xs text-slate-400">{t.occurred_on}</p>
                </div>
                <span className={`tabular-nums font-semibold ${t.type === "income" ? "text-blue-600" : "text-rose-600"}`}>
                  {t.type === "income" ? "+" : "-"}
                  {won.format(t.amount)}
                </span>
                <button
                  onClick={() => remove(t)}
                  className="rounded-md px-2 py-1 text-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="삭제"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="pb-4 text-center text-sm text-green-100">🎅 올해도 수고 많았어요 ❄️</footer>
    </main>
  );
}

function SummaryCard({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    // 모바일: 한 줄에 이름 ↔ 금액, sm 이상: 세 칸 카드
    <div className="flex min-w-0 items-baseline justify-between gap-3 rounded-2xl bg-white/75 backdrop-blur-sm px-4 py-3 shadow-sm sm:block sm:p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`min-w-0 break-all text-lg font-bold tabular-nums sm:mt-1 sm:text-xl ${className}`}>
        {won.format(value)}
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-600">{label}</span>
      {children}
    </label>
  );
}
