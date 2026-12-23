import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(".env.local에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 설정하세요.");
}

export const supabase = createClient(url, key);

export type TxType = "income" | "expense";

export type Transaction = {
  id: number;
  type: TxType;
  amount: number;
  category: string;
  memo: string | null;
  occurred_on: string; // YYYY-MM-DD
  created_at: string;
};
