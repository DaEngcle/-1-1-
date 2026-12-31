-- 영어 일기 기간 권한 (ALIVE 챌린지 등): 전화번호로 연결해서 가입 전에도 미리 넣어 둘 수 있다. 여러 번 실행해도 안전하다.
create table if not exists diary_passes (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^01[016789][0-9]{7,8}$'), -- 숫자만 (students.phone과 같은 모양)
  name text not null,
  label text not null, -- 예: ALIVE 챌린지 9기
  starts_on date not null, -- 한국 날짜, 이 날부터
  ends_on date not null, -- 한국 날짜, 이 날까지
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (phone, label)
);
alter table diary_passes enable row level security; -- 서버(service role)만 읽고 쓴다
