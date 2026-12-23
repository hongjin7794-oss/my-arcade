# 클라우드 가계부 (Next.js + Supabase)

원화(₩) 수입·지출을 Supabase에 저장하는 가계부입니다. 입력, 월별 목록, 월별 요약(수입·지출·잔액, 지출 분류), 삭제를 지원합니다.

## 실행

```bash
npm install
npm run dev   # http://localhost:3000
```

`.env.local`에 다음 두 값이 필요합니다 (Supabase 대시보드 → Project Settings → API).

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

## 데이터베이스

테이블 정의는 `supabase/migrations/`에 있습니다 (`public.transactions`).

> ⚠️ 지금은 로그인 없이 공개되어 있어, 주소와 공개 키를 아는 누구나 내역을 보고, 추가하고, 삭제할 수 있습니다.
> 로그인을 도입할 때 `user_id` 컬럼을 추가하고 RLS 정책을 `auth.uid() = user_id`로 바꾸세요.
