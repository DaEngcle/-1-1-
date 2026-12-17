-- 영어 일기: 학생이 쓰고 AI가 바로 첨삭, 선생님이 필요하면 코멘트. 여러 번 실행해도 안전하다.
create table if not exists diaries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  day date not null, -- 한국 날짜
  content text not null,
  status text not null default 'pending', -- pending | done | failed
  feedback jsonb,
  teacher_comment text,
  teacher_commented_at timestamptz,
  created_at timestamptz not null default now()
);
alter table diaries enable row level security;
create index if not exists diaries_student_day on diaries (student_id, day desc);
create index if not exists diaries_created on diaries (created_at desc);
-- 하루 1편 (동시에 두 번 눌러도 한 편만). 체험생 주 1편은 코드에서 본다
create unique index if not exists diaries_one_per_day on diaries (student_id, day);
