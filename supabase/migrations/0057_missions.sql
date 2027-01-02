-- 오늘의 미션: student_id가 비어 있으면 모든 학생 공통(선생님이 관리), 있으면 그 학생이 직접 추가한 것. 여러 번 실행해도 안전하다.
create table if not exists missions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade,
  kind text not null check (kind in ('news', 'lesson', 'diary', 'shadowing', 'custom')),
  label text check (char_length(label) <= 40),       -- 비우면 기본 이름 (custom은 꼭 있어야 한다)
  hour smallint not null check (hour between 6 and 23), -- 한국 시간, 알림 나가는 시각
  created_at timestamptz not null default now(),
  check (kind <> 'custom' or label is not null)
);
create index if not exists missions_student_idx on missions (student_id);
alter table missions enable row level security;

-- 직접 체크하는 미션(custom)을 그날 했는지
create table if not exists mission_checks (
  mission_id uuid not null references missions(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  day date not null,
  primary key (mission_id, student_id, day)
);
create index if not exists mission_checks_student_idx on mission_checks (student_id, day);
alter table mission_checks enable row level security;

insert into missions (kind, hour)
select v.kind, v.hour from (values ('news', 9), ('lesson', 12), ('diary', 21)) as v(kind, hour)
where not exists (select 1 from missions where student_id is null);
notify pgrst, 'reload schema';
