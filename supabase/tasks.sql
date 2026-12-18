-- 업무지시 관리 + 텔레그램 알림 (새 Supabase 프로젝트의 SQL Editor에서 실행)

-- 사용 가능한 사람 목록 (이 목록에 있는 이메일만 로그인 후 사용 가능)
create table if not exists public.team_members (
  email text primary key,
  name  text not null
);
alter table public.team_members enable row level security;

create or replace function public.is_member() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from team_members where email = auth.email());
$$;

create policy tm_select on public.team_members for select to authenticated using (public.is_member());

-- 최초 1회 직접 등록 (이메일/이름은 실제 값으로 수정)
-- insert into public.team_members(email, name) values
--   ('me@example.com', '나(과장)'), ('staff@example.com', '담당자');

create table if not exists public.work_tasks (
  id          bigint generated always as identity primary key,
  title       text not null,
  detail      text,
  directed_by text,                       -- 지시자 (예: 김상무)
  due_date    date,
  created_by  text not null default auth.email(),
  created_at  timestamptz not null default now()
);

create table if not exists public.work_task_assignees (
  task_id  bigint not null references public.work_tasks(id) on delete cascade,
  email    text   not null,
  done_at  timestamptz,
  primary key (task_id, email)
);

create table if not exists public.telegram_links (
  email      text primary key,
  chat_id    bigint,
  link_code  text,
  created_at timestamptz not null default now()
);

alter table public.work_tasks         enable row level security;
alter table public.work_task_assignees enable row level security;
alter table public.telegram_links      enable row level security;

-- RLS 순환 참조를 피하려고 security definer 헬퍼 사용
create or replace function public.task_is_owner(p_task bigint) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from work_tasks where id = p_task and created_by = auth.email());
$$;
create or replace function public.task_is_member(p_task bigint) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from work_task_assignees where task_id = p_task and email = auth.email());
$$;

create policy tasks_select on public.work_tasks for select to authenticated
  using (created_by = auth.email() or public.task_is_member(id));
create policy tasks_insert on public.work_tasks for insert to authenticated
  with check (created_by = auth.email() and public.is_member());
create policy tasks_update on public.work_tasks for update to authenticated
  using (created_by = auth.email());
create policy tasks_delete on public.work_tasks for delete to authenticated
  using (created_by = auth.email());

create policy asg_select on public.work_task_assignees for select to authenticated
  using (public.task_is_owner(task_id) or public.task_is_member(task_id));
create policy asg_insert on public.work_task_assignees for insert to authenticated
  with check (public.task_is_owner(task_id));
create policy asg_update on public.work_task_assignees for update to authenticated
  using (email = auth.email() or public.task_is_owner(task_id));
create policy asg_delete on public.work_task_assignees for delete to authenticated
  using (public.task_is_owner(task_id));

-- 텔레그램 연결은 본인 행만
create policy tg_select on public.telegram_links for select to authenticated using (email = auth.email());
create policy tg_insert on public.telegram_links for insert to authenticated with check (email = auth.email());
create policy tg_update on public.telegram_links for update to authenticated using (email = auth.email());

-- API 접근 권한 (Automatically expose new tables 를 끈 경우 필요)
grant select, insert, update, delete on public.work_tasks, public.work_task_assignees, public.telegram_links to authenticated;
grant select on public.team_members to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_member() to authenticated;

-- ===== 정기 독촉 알림 (Edge Function 배포 + 시크릿 설정 후 실행) =====
-- create extension if not exists pg_cron; create extension if not exists pg_net;
-- 평일 08:30 (KST) = 전날 UTC 23:30 → 일~목 UTC 이므로 요일이 0-4
-- select cron.schedule('task-remind', '30 23 * * 0-4', $$
--   select net.http_post(
--     url := 'https://neepcdiumutjjwuxzjyt.supabase.co/functions/v1/task-notify',
--     headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
--     body := '{}'::jsonb);
-- $$);

-- 로그인 전(anon) 호출 차단
revoke execute on function public.is_member(), public.task_is_owner(bigint), public.task_is_member(bigint) from public, anon;
grant execute on function public.is_member(), public.task_is_owner(bigint), public.task_is_member(bigint) to authenticated;

-- Edge Function(service_role)이 테이블을 읽고 쓰기 위한 권한 (Automatically expose new tables 를 끈 경우 필요)
grant select, insert, update, delete on public.work_tasks, public.work_task_assignees, public.telegram_links, public.team_members to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ===== 업무 유형(일반/대출진행) + 단계 =====
alter table public.work_tasks add column if not exists task_type text not null default 'general';

create table if not exists public.work_task_steps (
  task_id bigint   not null references public.work_tasks(id) on delete cascade,
  seq     smallint not null,
  name    text     not null,
  done_at timestamptz,
  done_by text,
  primary key (task_id, seq)
);
alter table public.work_task_steps enable row level security;

create policy steps_select on public.work_task_steps for select to authenticated
  using (public.task_is_owner(task_id) or public.task_is_member(task_id));
create policy steps_insert on public.work_task_steps for insert to authenticated
  with check (public.task_is_owner(task_id));
create policy steps_update on public.work_task_steps for update to authenticated
  using (public.task_is_owner(task_id) or public.task_is_member(task_id));

-- 단계는 순서대로만 완료/되돌리기 가능 (DB에서 강제)
create or replace function public.work_task_steps_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.done_at is not null and old.done_at is null then
    if exists (select 1 from work_task_steps where task_id = new.task_id and seq < new.seq and done_at is null) then
      raise exception '이전 단계를 먼저 완료해야 합니다.';
    end if;
    new.done_by := auth.email();
  elsif new.done_at is null and old.done_at is not null then
    if exists (select 1 from work_task_steps where task_id = new.task_id and seq > new.seq and done_at is not null) then
      raise exception '다음 단계가 이미 완료되어 되돌릴 수 없습니다.';
    end if;
    new.done_by := null;
  end if;
  return new;
end $$;

create trigger work_task_steps_guard_trg before update on public.work_task_steps
  for each row execute function public.work_task_steps_guard();

grant select, insert on public.work_task_steps to authenticated;
grant update (done_at) on public.work_task_steps to authenticated;
grant select, insert, update, delete on public.work_task_steps to service_role;

-- 등록자가 수정할 수 있는 컬럼만 허용 (task_type, created_by 변조 방지)
revoke update on public.work_tasks from authenticated;
grant update (title, detail, directed_by, due_date) on public.work_tasks to authenticated;

-- 업무 내용 수정은 등록자 + 담당자 모두 가능 (수정 가능한 컬럼은 위에서 4개로 제한)
drop policy if exists tasks_update on public.work_tasks;
create policy tasks_update on public.work_tasks for update to authenticated
  using (created_by = auth.email() or public.task_is_member(id))
  with check (created_by = auth.email() or public.task_is_member(id));

-- ===== 여신/수신 업무구분 + 담당자 권한 (적용 완료된 내용 기록) =====
-- team_members: perm_credit(여신), perm_deposit(수신), is_admin(관리자) 컬럼
-- work_tasks.division: 'credit'(여신, 기본값) | 'deposit'(수신)
-- 함수: has_div(text), is_admin(), task_div(bigint)  (security definer, 로그인 사용자만 실행)
-- 규칙: 조회는 전 담당자 가능 / 등록·수정·단계수정·완료체크는 해당 구분 권한 필요
--       담당자 구성 변경·삭제는 등록자 또는 관리자 / 담당자 목록 수정은 관리자만(admin-users 함수 경유)
-- 초기값: jaehoon.nfcf@gmail.com = 여신+수신+관리자, 01021280429a@gmail.com = 여신

-- ===== 프로필 사진 / 이름 변경 (적용 완료된 내용 기록) =====
-- team_members.avatar_v (bigint): 사진 버전, 없으면 null
-- Storage 버킷 'avatars' (비공개, 500KB 제한, JPEG): 파일명 = 이메일(@ → _at_) + '.jpg'
--   읽기: 로그인한 팀원 / 올리기·수정·삭제: 본인 파일 또는 관리자
-- 함수 update_my_profile(p_name, p_avatar_v, p_clear_avatar): 본인이 이름·사진만 바꾸는 전용 함수
--   (team_members 직접 수정 권한은 관리자에게만 있어 본인이 자기 권한을 바꿀 수 없음)

-- ===== 개인업무 + 고정업무(반복) (적용 완료된 내용 기록) =====
-- personal_tasks      : 개인 할 일 (owner_email, title, detail, due_date, lead_days, done_at, recurring_id)
-- personal_recurring  : 고정업무 규칙 (freq: weekdays/weekly/monthly, weekday, month_day(0=말일),
--                       every_months(1/3/6/12), anchor_month, weekend_rule(keep/before/after), lead_days, active)
-- RLS: owner_email = auth.email() 인 행만 조회/수정 (관리자 포함 다른 사람은 볼 수 없음)
-- gen_personal_occurrences(email): 고정업무의 앞으로 21일 이내 회차를 personal_tasks 로 생성 (중복 방지 unique index)
--   - 서버 정기 작업(task-notify, 평일 09:00/16:00)이 전원분 실행, ensure_my_personal() 로 본인 것은 화면 진입 시 즉시 생성
-- 알림: 기한 - lead_days 부터 기한 지난 뒤에도 완료할 때까지, 본인에게만 [개인]/[개인·고정] 표시로 전송

-- ===== 알림 시각 변경 (적용 완료) =====
-- 평일 08:30 KST : task-remind     '30 23 * * 0-4'  (UTC 일~목 23:30 = 한국 월~금 08:30)
-- 평일 15:30 KST : task-remind-pm  '30 6 * * 1-5'   (UTC 월~금 06:30 = 한국 월~금 15:30)
-- 두 작업은 같은 호출 내용(CRON_SECRET 포함)을 사용: cron.schedule('task-remind-pm', '30 6 * * 1-5', (select command from cron.job where jobname='task-remind'))

-- ===== 실시간 갱신 (적용 완료) =====
-- alter publication supabase_realtime add table public.work_tasks, public.work_task_assignees, public.work_task_steps, public.team_members;
-- 화면이 이 테이블의 변경을 구독해 새로고침 없이 갱신 (RLS 가 적용되어 볼 수 있는 행만 전달됨)

-- ===== 대출 미진행 (적용 완료된 내용 기록) =====
-- work_tasks: dropped_at, dropped_by, dropped_step(중단된 단계 seq), drop_reason
-- 함수 set_loan_dropped(p_task, p_drop, p_reason): 해당 구분 권한자만 처리/재개 (대출 업무만, 이미 처리된 건 거부)
-- 함수 task_active(p_task): 미진행 업무는 단계 변경 불가 (steps_update 정책에 반영)
-- 미진행 업무는 기본 목록(미완료)과 정기 알림에서 제외, 상태 필터 '미진행'에서 조회, '진행 재개'로 되돌림
-- 처리/재개 시 담당자 전원에게 텔레그램 알림

-- 본점/지점/통합 구분 (필수). 기존 업무는 모두 '본점'으로 처리
alter table public.work_tasks add column if not exists scope text not null default '본점';
alter table public.work_tasks add constraint work_tasks_scope_chk check (scope in ('본점','지점','통합'));
alter table public.work_tasks alter column scope drop default;
grant update (scope) on public.work_tasks to authenticated;

-- 감정평가 관리 (적용 완료). 상태 구분 없음: 의뢰 등록 → 평가기관별 가격 입력 → (선택) 채택
alter table public.team_members add column if not exists perm_appraisal boolean not null default false;
grant update (perm_appraisal) on public.team_members to authenticated;
-- has_appraisal(): 관리자 또는 perm_appraisal. appraisal_firms(관리자만 수정) / appraisal_cases / appraisal_properties /
-- appraisal_requests(건×평가기관) / appraisal_prices(의뢰×물건, 원 단위) — 조회는 팀원 전체, 쓰기는 has_appraisal(), 건 삭제는 등록자·관리자.
-- 평가기관 초기값: 대화, 통일, 나라, 삼창, 하나, 경일, 가온, 태평양, 중앙 (관리자 화면에서 추가·숨김)
-- 알림: task-notify 이벤트 appraisal_created / appraisal_priced / appraisal_chosen → 건의 notify_emails(체크한 사람)에게만
-- 감정평가는 본점/지점만 (통합 없음)
alter table public.appraisal_cases drop constraint appraisal_cases_scope_check;
alter table public.appraisal_cases add constraint appraisal_cases_scope_check check (scope in ('본점','지점'));

-- 감정평가: 기관별 총액만 입력(total_amount) + 특이사항(note)
alter table public.appraisal_requests add column if not exists total_amount bigint check (total_amount is null or total_amount >= 0);
alter table public.appraisal_requests add column if not exists note text;

-- 감정평가: 취급구분 (신규대출/기한연장/채권관리/기타+사유)
alter table public.appraisal_cases add column if not exists handling_type text check (handling_type in ('신규대출','기한연장','채권관리','기타'));
alter table public.appraisal_cases add column if not exists handling_note text;

-- 감정평가: 대출신청금액(원). 회신 예정일은 사용하지 않음(due_date 컬럼은 남아 있지만 화면에서 안 씀)
alter table public.appraisal_cases add column if not exists loan_amount bigint check (loan_amount is null or loan_amount >= 0);

-- 감정평가 물건: 건물일 때 대지면적(land_area) 함께 입력 (area = 건물면적)
alter table public.appraisal_properties add column if not exists land_area numeric(14,2) check (land_area is null or land_area > 0);

-- 감정평가 보관함: archived_at 이 있으면 보관함 (진행중 목록·배지에서 제외, 검색은 그대로)
alter table public.appraisal_cases add column if not exists archived_at timestamptz;
alter table public.appraisal_cases add column if not exists archived_by text;

-- 감정평가 의뢰서(팩스) 회신 연락처: 본점/지점별 (관리자만 수정, 팀원은 조회)
create table if not exists public.appraisal_settings (
  scope text primary key check (scope in ('본점','지점')),
  org_name text not null default '', staff_text text not null default '', contact_text text not null default '',
  updated_at timestamptz not null default now());
-- RLS: appraisal_settings select = is_member(), insert/update = is_admin()

-- 감정평가기관 팩스번호 (의뢰서 수신처에 표시). 의뢰번호는 DB 컬럼 없이 '요청연도-건번호(4자리)'로 계산
alter table public.appraisal_firms add column if not exists fax text not null default '';

-- 감정평가 지도: 물건 좌표 (주소 검색 결과의 좌표를 등록 시 저장, 기존 물건은 관리자 화면에서 채우기)
alter table public.appraisal_properties add column if not exists lat double precision;
alter table public.appraisal_properties add column if not exists lng double precision;

-- 감정평가 물건 '가격 묶음': group_no 가 같은 물건은 가격을 한 번에 받는다. 가격은 묶음의 첫 물건(appraisal_prices.property_id)에만 저장
alter table public.appraisal_properties add column if not exists group_no smallint check (group_no is null or group_no between 1 and 20);

-- 취급구분에 '추가대출' 추가
alter table public.appraisal_cases drop constraint appraisal_cases_handling_type_check;
alter table public.appraisal_cases add constraint appraisal_cases_handling_type_check check (handling_type in ('신규대출','추가대출','기한연장','채권관리','기타'));

-- 가격 묶음은 평가기관(의뢰)별 결과값: appraisal_requests.bundles = [[물건id, 물건id], …]. 묶음의 가격은 첫 물건 id 에 저장.
-- (앞서 추가했던 appraisal_properties.group_no 는 더 이상 사용하지 않음)
alter table public.appraisal_requests add column if not exists bundles jsonb not null default '[]'::jsonb;

-- 조합 주요일정(calendar_events): 여신·수신 화면 맨 위 2주 달력. 조회는 팀원 전체, 등록·수정·삭제는 관리자만.
-- columns: title, start_date, end_date(여러 날), event_time(선택), kind(조합행사/휴가/출장/외부행사/기타), created_by. realtime publication 포함.

-- 업무카드 댓글(work_task_comments): 여신/수신 업무 상세창 댓글. 조회는 팀원 전체, 작성은 업무 작성자·담당자·해당 구분 권한자, 삭제는 본인 또는 관리자.
create table if not exists public.work_task_comments (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.work_tasks(id) on delete cascade,
  author_email text not null default auth.email(),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.work_task_comments enable row level security;
create policy cmt_select on public.work_task_comments for select to authenticated using (public.is_member());
create policy cmt_insert on public.work_task_comments for insert to authenticated
  with check (author_email = auth.email() and (public.task_is_owner(task_id) or public.task_is_member(task_id) or public.has_div(public.task_div(task_id))));
create policy cmt_delete on public.work_task_comments for delete to authenticated using (author_email = auth.email() or public.is_admin());
grant select, insert, delete on public.work_task_comments to authenticated;
grant all on public.work_task_comments to service_role;
alter publication supabase_realtime add table public.work_task_comments;

-- 일정 종류 변경: 행사 → 조합행사 (출장·외부행사 추가)
alter table public.calendar_events drop constraint if exists calendar_events_kind_check;
update public.calendar_events set kind = '조합행사' where kind = '행사';
alter table public.calendar_events add constraint calendar_events_kind_check check (kind in ('조합행사','휴가','출장','외부행사','기타'));

-- 공휴일 종류 추가 (달력에만 표시, 텔레그램 일정 안내에는 포함하지 않음). 공휴일은 관리자가 일정으로 직접 입력.
alter table public.calendar_events drop constraint if exists calendar_events_kind_check;
alter table public.calendar_events add constraint calendar_events_kind_check check (kind in ('조합행사','휴가','출장','외부행사','공휴일','기타'));

-- 채권관리(debt_cases / debt_logs): 연체 채무자별 연체기준일(연체일수는 화면에서 자동 계산), 연락·방문 이력, 다음 조치 예정일.
-- 별도 권한 team_members.perm_debt(또는 관리자)만 조회·입력. 알림 없음(화면만).
alter table public.team_members add column if not exists perm_debt boolean not null default false;
grant update (perm_debt) on public.team_members to authenticated;
create or replace function public.has_debt() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where email = auth.email() and (is_admin or perm_debt))
$$;
create table if not exists public.debt_cases (
  id bigint generated always as identity primary key,
  debtor_name text not null check (char_length(debtor_name) between 1 and 100),
  scope text not null default '본점' check (scope in ('본점','지점')),
  overdue_since date not null,
  principal bigint check (principal is null or principal >= 0),
  assignee_email text,
  next_action_date date,
  next_action_note text check (next_action_note is null or char_length(next_action_note) <= 200),
  memo text check (memo is null or char_length(memo) <= 1000),
  status text not null default '진행중' check (status in ('진행중','종결')),
  closed_at timestamptz,
  created_by text not null default auth.email(),
  created_at timestamptz not null default now()
);
create table if not exists public.debt_logs (
  id bigint generated always as identity primary key,
  case_id bigint not null references public.debt_cases(id) on delete cascade,
  log_date date not null default current_date,
  kind text not null check (kind in ('전화','문자','방문','면담','우편','기타')),
  body text not null check (char_length(body) between 1 and 1000),
  created_by text not null default auth.email(),
  created_at timestamptz not null default now()
);
create index if not exists debt_logs_case_idx on public.debt_logs (case_id, log_date desc);
alter table public.debt_cases enable row level security;
alter table public.debt_logs enable row level security;
create policy dc_sel on public.debt_cases for select to authenticated using (has_debt());
create policy dc_ins on public.debt_cases for insert to authenticated with check (has_debt() and created_by = auth.email());
create policy dc_upd on public.debt_cases for update to authenticated using (has_debt());
create policy dc_del on public.debt_cases for delete to authenticated using (has_debt() and (created_by = auth.email() or is_admin()));
create policy dl_sel on public.debt_logs for select to authenticated using (has_debt());
create policy dl_ins on public.debt_logs for insert to authenticated with check (has_debt() and created_by = auth.email());
create policy dl_del on public.debt_logs for delete to authenticated using (has_debt() and (created_by = auth.email() or is_admin()));
grant select, insert, update, delete on public.debt_cases to authenticated;
grant select, insert, delete on public.debt_logs to authenticated;
alter publication supabase_realtime add table public.debt_cases, public.debt_logs;

-- 채권관리 이력 수정: 본인이 쓴 이력 또는 관리자만 날짜·종류·내용 수정
create policy dl_upd on public.debt_logs for update to authenticated using (has_debt() and (created_by = auth.email() or is_admin())) with check (has_debt() and (created_by = auth.email() or is_admin()));
grant update (log_date, kind, body) on public.debt_logs to authenticated;

-- 개인일정(personal_events): 개인업무 화면 맨 위 2주 달력. 본인만 조회·등록·수정·삭제 (조합 달력의 공휴일은 화면에서 같이 보여줌).
-- 조합 주요일정(calendar_events)은 화면에서 '조합일정' 이라는 이름으로 표시.
create table if not exists public.personal_events (
  id bigint generated always as identity primary key,
  owner_email text not null default auth.email(),
  title text not null check (char_length(title) between 1 and 100),
  kind text not null default '개인' check (kind in ('개인','약속','휴가','출장','기타')),
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  event_time time,
  created_at timestamptz not null default now()
);
create index if not exists personal_events_owner_idx on public.personal_events (owner_email, start_date);
alter table public.personal_events enable row level security;
create policy pe_sel on public.personal_events for select to authenticated using (owner_email = auth.email());
create policy pe_ins on public.personal_events for insert to authenticated with check (owner_email = auth.email() and is_member());
create policy pe_upd on public.personal_events for update to authenticated using (owner_email = auth.email()) with check (owner_email = auth.email());
create policy pe_del on public.personal_events for delete to authenticated using (owner_email = auth.email());
grant select, insert, update, delete on public.personal_events to authenticated;
alter publication supabase_realtime add table public.personal_events;

-- 서버 시각 (화면 시계를 기기 시계가 아닌 서버 기준으로 맞추기 위함)
create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.server_now() to authenticated;

-- 텔레그램 일정 안내용: Edge Function(service_role)이 개인일정을 읽어 본인에게만 보낸다
grant select on public.personal_events to service_role;

-- 감정평가 담당자 의견(대출가능액 책정 등) 댓글: appraisal_comments. 조회는 팀원 전체, 작성은 감정평가 권한자, 삭제는 본인 또는 관리자.
create table if not exists public.appraisal_comments (
  id bigint generated always as identity primary key,
  case_id bigint not null references public.appraisal_cases(id) on delete cascade,
  author_email text not null default auth.email(),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists appraisal_comments_case_idx on public.appraisal_comments (case_id, created_at);
alter table public.appraisal_comments enable row level security;
create policy acm_sel on public.appraisal_comments for select to authenticated using (is_member());
create policy acm_ins on public.appraisal_comments for insert to authenticated with check (has_appraisal() and author_email = auth.email());
create policy acm_del on public.appraisal_comments for delete to authenticated using (author_email = auth.email() or is_admin());
grant select, insert, delete on public.appraisal_comments to authenticated;
grant all on public.appraisal_comments to service_role;
alter publication supabase_realtime add table public.appraisal_comments;

-- 현황판(여수신 실적): perf_daily(일별 실적, 저장 단위 백만원 — 화면·입력은 억원으로 환산) / perf_year(연 목표 + 전년말 기준값).
-- 조회는 팀원 전체, 입력·수정·삭제는 관리자만. 연체율은 본점·지점 합산 지표.
create table if not exists public.perf_daily (
  base_date date primary key,
  dep_hq bigint not null check (dep_hq >= 0), dep_br bigint not null check (dep_br >= 0),
  loan_hq bigint not null check (loan_hq >= 0), loan_br bigint not null check (loan_br >= 0),
  delinq numeric(5,2) not null check (delinq >= 0),
  entered_by text not null default auth.email(), updated_at timestamptz not null default now()
);
create table if not exists public.perf_year (
  year int primary key check (year between 2000 and 2100),
  dep_hq_t bigint, dep_br_t bigint, loan_hq_t bigint, loan_br_t bigint, delinq_t numeric(5,2),
  prev_dep bigint, prev_loan bigint, prev_delinq numeric(5,2),
  updated_by text not null default auth.email(), updated_at timestamptz not null default now()
);
alter table public.perf_daily enable row level security;
alter table public.perf_year enable row level security;
create policy pd_sel on public.perf_daily for select to authenticated using (is_member());
create policy pd_ins on public.perf_daily for insert to authenticated with check (is_admin() and entered_by = auth.email());
create policy pd_upd on public.perf_daily for update to authenticated using (is_admin()) with check (is_admin());
create policy pd_del on public.perf_daily for delete to authenticated using (is_admin());
create policy py_sel on public.perf_year for select to authenticated using (is_member());
create policy py_ins on public.perf_year for insert to authenticated with check (is_admin() and updated_by = auth.email());
create policy py_upd on public.perf_year for update to authenticated using (is_admin()) with check (is_admin());
create policy py_del on public.perf_year for delete to authenticated using (is_admin());
grant select, insert, update, delete on public.perf_daily, public.perf_year to authenticated;
grant select on public.perf_daily, public.perf_year to service_role;
alter publication supabase_realtime add table public.perf_daily, public.perf_year;

-- 사후관리 > 화재보험관리: fire_insurance(담보물 화재보험·질권설정 현황) / fire_insurance_history(갱신 이력) + renew_fire_insurance() 갱신 함수.
-- 사후관리 권한자(has_debt = perm_debt 또는 관리자)만 조회·입력. 알림(보험 종료 1개월 전·1주 전·당일, 이후 매일)은 Edge Function task-notify 정기 알림에서 발송.
create table if not exists public.fire_insurance (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('본점','지점')),
  debtor_name text not null check (char_length(debtor_name) between 1 and 100),
  loan_account text not null check (loan_account ~ '^[0-9]{3}-[0-9]{2}-[0-9]{7}$'),
  loan_amount bigint not null check (loan_amount >= 0),
  loan_maturity date,
  ins_start date not null, ins_end date not null,
  pledge_amount bigint check (pledge_amount is null or pledge_amount >= 0),
  address text, pnu text, lat double precision, lng double precision,
  memo text check (memo is null or char_length(memo) <= 500),
  assignee_email text,
  status text not null default '유효' check (status in ('유효','종료')),
  closed_at timestamptz,
  alert_stage smallint not null default 0,      -- 0 없음 / 1 1개월 전 발송 / 2 1주 전 발송 / 3 당일(또는 만기 후 첫) 발송
  overdue_alert_on date,                        -- 만기 후 매일 알림의 마지막 발송일
  created_by text not null default auth.email(), created_at timestamptz not null default now(),
  check (ins_end >= ins_start)
);
create index if not exists fire_insurance_status_end_idx on public.fire_insurance (status, ins_end);
create table if not exists public.fire_insurance_history (
  id bigint generated always as identity primary key,
  ins_id bigint not null references public.fire_insurance(id) on delete cascade,
  old_start date not null, old_end date not null, new_start date not null, new_end date not null,
  note text check (note is null or char_length(note) <= 300),
  renewed_by text not null default auth.email(), renewed_at timestamptz not null default now()
);
alter table public.fire_insurance enable row level security;
alter table public.fire_insurance_history enable row level security;
create policy fi_sel on public.fire_insurance for select to authenticated using (has_debt());
create policy fi_ins on public.fire_insurance for insert to authenticated with check (has_debt() and created_by = auth.email());
create policy fi_upd on public.fire_insurance for update to authenticated using (has_debt()) with check (has_debt());
create policy fi_del on public.fire_insurance for delete to authenticated using (has_debt());
create policy fh_sel on public.fire_insurance_history for select to authenticated using (has_debt());
create policy fh_ins on public.fire_insurance_history for insert to authenticated with check (has_debt() and renewed_by = auth.email());
grant select, insert, update, delete on public.fire_insurance to authenticated;
grant select, insert on public.fire_insurance_history to authenticated;
grant select, update on public.fire_insurance to service_role;
grant select on public.fire_insurance_history to service_role;
create or replace function public.renew_fire_insurance(p_id bigint, p_start date, p_end date, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.fire_insurance;
begin
  if not has_debt() then raise exception '권한이 없어요'; end if;
  if p_end < p_start then raise exception '종료일이 시작일보다 앞이에요'; end if;
  select * into r from public.fire_insurance where id = p_id for update;
  if not found then raise exception '대상을 찾을 수 없어요'; end if;
  insert into public.fire_insurance_history (ins_id, old_start, old_end, new_start, new_end, note, renewed_by)
    values (p_id, r.ins_start, r.ins_end, p_start, p_end, nullif(p_note,''), auth.email());
  update public.fire_insurance set ins_start = p_start, ins_end = p_end, alert_stage = 0, overdue_alert_on = null, status = '유효', closed_at = null where id = p_id;
end $$;
grant execute on function public.renew_fire_insurance(bigint, date, date, text) to authenticated;
alter publication supabase_realtime add table public.fire_insurance, public.fire_insurance_history;

-- 전일 실적 미입력 알림은 오전 9시(KST) 전용 크론으로 분리 (08:30/15:30 정기 알림에서는 제외). 평일 00:00 UTC = 09:00 KST
select cron.schedule('task-remind-perf', '0 0 * * 1-5', $$
  select net.http_post(
    url := 'https://<프로젝트>.supabase.co/functions/v1/task-notify',
    headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
    body := '{"mode":"perf"}'::jsonb);
$$);

-- 화재보험관리 기능 삭제 (사후관리는 연체채권관리만 남김). 위의 fire_insurance 관련 구문은 이력용이며 아래로 정리됨
drop function if exists public.renew_fire_insurance(bigint, date, date, text);
drop table if exists public.fire_insurance_history;
drop table if exists public.fire_insurance;

-- 사후관리 > 정책자금실태조사: survey_cases (고객번호·성명·계좌번호·대출잔액·사업구분·사업장소재지·실태조사일·담당자). 실태조사일이 있으면 완료.
-- (고객번호, 계좌번호) 유일 → CSV 재업로드 시 덮어쓰기. lat/lng/geo_status 는 현장 묶음 추천용 좌표 캐시. 권한은 연체채권과 같은 has_debt()
create table if not exists public.survey_cases (
  id bigint generated always as identity primary key,
  cust_no text not null check (char_length(cust_no) between 1 and 30),
  name text not null check (char_length(name) between 1 and 100),
  account_no text not null check (char_length(account_no) between 1 and 30),
  balance bigint check (balance is null or balance >= 0),
  biz_type text check (biz_type is null or char_length(biz_type) <= 50),
  address text not null check (char_length(address) between 1 and 200),
  survey_date date,
  assignee_name text check (assignee_name is null or char_length(assignee_name) <= 50),
  assignee_email text,
  memo text check (memo is null or char_length(memo) <= 500),
  lat double precision, lng double precision,
  geo_status text check (geo_status is null or geo_status in ('ok','fail')),
  created_by text not null default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cust_no, account_no)
);
create index if not exists survey_cases_open_idx on public.survey_cases (survey_date);
alter table public.survey_cases enable row level security;
create policy sv_sel on public.survey_cases for select to authenticated using (has_debt());
create policy sv_ins on public.survey_cases for insert to authenticated with check (has_debt());
create policy sv_upd on public.survey_cases for update to authenticated using (has_debt()) with check (has_debt());
create policy sv_del on public.survey_cases for delete to authenticated using (has_debt());
grant select, insert, update, delete on public.survey_cases to authenticated;
alter publication supabase_realtime add table public.survey_cases;

-- 정책자금실태조사: 한 대출건(survey_cases)에 사업장 현장 여러 곳 → survey_sites. 소재지·좌표는 현장 단위로 옮김(기존 주소는 현장 1로 이관 후 survey_cases 의 address/lat/lng/geo_status 삭제)
create table if not exists public.survey_sites (
  id bigint generated always as identity primary key,
  case_id bigint not null references public.survey_cases(id) on delete cascade,
  seq smallint not null default 1,
  address text not null check (char_length(address) between 1 and 200),
  lat double precision, lng double precision,
  geo_status text check (geo_status is null or geo_status in ('ok','fail'))
);
create index if not exists survey_sites_case_idx on public.survey_sites (case_id, seq);
alter table public.survey_sites enable row level security;
create policy ss_sel on public.survey_sites for select to authenticated using (has_debt());
create policy ss_ins on public.survey_sites for insert to authenticated with check (has_debt());
create policy ss_upd on public.survey_sites for update to authenticated using (has_debt()) with check (has_debt());
create policy ss_del on public.survey_sites for delete to authenticated using (has_debt());
grant select, insert, update, delete on public.survey_sites to authenticated;
alter publication supabase_realtime add table public.survey_sites;

-- 사후관리(연체채권·정책자금실태조사)는 팀원 누구나 '보기'만 가능하도록 조회 정책을 is_member() 로 완화. 등록·수정·삭제는 기존처럼 has_debt()(perm_debt 또는 관리자)만.
drop policy if exists dc_sel on public.debt_cases; create policy dc_sel on public.debt_cases for select to authenticated using (is_member());
drop policy if exists dl_sel on public.debt_logs; create policy dl_sel on public.debt_logs for select to authenticated using (is_member());
drop policy if exists sv_sel on public.survey_cases; create policy sv_sel on public.survey_cases for select to authenticated using (is_member());
drop policy if exists ss_sel on public.survey_sites; create policy ss_sel on public.survey_sites for select to authenticated using (is_member());

-- 감정평가 > 임대사업자 RTI 계산: rti_calcs(고객별 계산 저장: 입력값 jsonb + 결과) / rti_settings(기준금리·Stress·판정 기준, 한 행)
-- 조회는 팀원 전체, 저장·수정은 has_appraisal(), 삭제는 작성자·관리자, 기준값 수정은 관리자.
create table if not exists public.rti_settings (
  id smallint primary key default 1 check (id = 1),
  base_rate numeric(5,2) not null default 2.93, base_month text not null default '2026년 3월',
  ref_loan_rate numeric(5,2) not null default 4.79, ref_loan_month text not null default '2024년 12월',
  stress_existing numeric(4,2) not null default 1.00, stress_new numeric(4,2) not null default 1.70,
  est_ratio numeric(5,2) not null default 70, small_limit bigint not null default 100000000,
  th_non_house numeric(4,2) not null default 1.50, th_non_house_ok numeric(4,2) not null default 1.20,
  th_house numeric(4,2) not null default 1.25, th_house_ok numeric(4,2) not null default 1.00,
  updated_by text, updated_at timestamptz not null default now()
);
insert into public.rti_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.rti_calcs (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 100),
  kind text not null default '비주택' check (kind in ('비주택','주택')),
  data jsonb not null default '{}'::jsonb,
  income bigint not null default 0, interest bigint not null default 0, rti numeric(8,2), verdict text,
  memo text check (memo is null or char_length(memo) <= 500),
  created_by text not null default auth.email(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.rti_settings enable row level security;
alter table public.rti_calcs enable row level security;
create policy rs_sel on public.rti_settings for select to authenticated using (is_member());
create policy rs_upd on public.rti_settings for update to authenticated using (is_admin()) with check (is_admin());
create policy rc_sel on public.rti_calcs for select to authenticated using (is_member());
create policy rc_ins on public.rti_calcs for insert to authenticated with check (has_appraisal() and created_by = auth.email());
create policy rc_upd on public.rti_calcs for update to authenticated using (has_appraisal()) with check (has_appraisal());
create policy rc_del on public.rti_calcs for delete to authenticated using (has_appraisal() and (created_by = auth.email() or is_admin()));
grant select, update on public.rti_settings to authenticated;
grant select, insert, update, delete on public.rti_calcs to authenticated;
alter publication supabase_realtime add table public.rti_calcs;

-- 이벤트(건강검진·연차·반차 달력): event_bookings. 조회는 팀원 전체, 등록은 본인(관리자는 다른 직원 대신 가능), 삭제는 본인·등록자·관리자.
create table if not exists public.event_bookings (
  id bigint generated always as identity primary key,
  event_date date not null,
  kind text not null check (kind in ('건강검진','연차','반차(오전)','반차(오후)','심신단련휴가')),
  person_email text not null default auth.email(),
  note text check (note is null or char_length(note) <= 100),
  created_by text not null default auth.email(),
  created_at timestamptz not null default now(),
  unique (event_date, person_email, kind)
);
create index if not exists event_bookings_date_idx on public.event_bookings (event_date);
alter table public.event_bookings enable row level security;
create policy eb_sel on public.event_bookings for select to authenticated using (is_member());
create policy eb_ins on public.event_bookings for insert to authenticated with check (is_member() and created_by = auth.email() and (person_email = auth.email() or is_admin()));
create policy eb_del on public.event_bookings for delete to authenticated using (is_member() and (person_email = auth.email() or created_by = auth.email() or is_admin()));
grant select, insert, delete on public.event_bookings to authenticated;
alter publication supabase_realtime add table public.event_bookings;

-- 이벤트 항목에 '심신단련휴가' 추가 (기존 DB는 아래로 체크 제약 교체)
alter table public.event_bookings drop constraint if exists event_bookings_kind_check;
alter table public.event_bookings add constraint event_bookings_kind_check check (kind in ('건강검진','연차','반차(오전)','반차(오후)','심신단련휴가'));

-- 사용자별 설정(시세정보에서 숨길 항목 등): user_prefs. 본인 행만 조회·저장.
create table if not exists public.user_prefs (
  email text primary key default auth.email(),
  quote_hidden text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.user_prefs enable row level security;
create policy up_sel on public.user_prefs for select to authenticated using (email = auth.email());
create policy up_ins on public.user_prefs for insert to authenticated with check (email = auth.email() and is_member());
create policy up_upd on public.user_prefs for update to authenticated using (email = auth.email()) with check (email = auth.email());
grant select, insert, update on public.user_prefs to authenticated;

-- 연체채권: 날짜를 2개로 관리 — 내부연체기준일(= 기존 overdue_since, 연체일수 계산 기준) + 기한이익상실일(acceleration_date, 미래 날짜면 '상실 예정일')
alter table public.debt_cases add column if not exists acceleration_date date;

-- 내부연체기준일은 필수 아님 (특수채권·연체예정채권 등은 비워둠)
alter table public.debt_cases alter column overdue_since drop not null;

-- 사후관리 > 자금운영관리: 기준일자별 자금운영현황 한 건(JSON) — 자금조달·운영 / 중앙회 / 법인자금 / 대외예치금 / 대출실행예정 / 자금집행예정 / 기타사항.
-- 조회·입력·삭제 모두 사후관리 권한자(has_debt = perm_debt 또는 관리자)만.
create table if not exists public.fund_days (
  day date primary key,
  data jsonb not null default '{}'::jsonb,
  created_by text not null default auth.email(),
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.fund_days enable row level security;
create policy fd_sel on public.fund_days for select to authenticated using (has_debt());
create policy fd_ins on public.fund_days for insert to authenticated with check (has_debt());
create policy fd_upd on public.fund_days for update to authenticated using (has_debt()) with check (has_debt());
create policy fd_del on public.fund_days for delete to authenticated using (has_debt());
grant select, insert, update, delete on public.fund_days to authenticated;
alter publication supabase_realtime add table public.fund_days;

-- 연체채권: 자산건전성(정상·요주의·고정·회수의문·추정손실) / 고정이하분류일(미래면 예정일) / 관리일자·관리내역(채권별 1건씩)
alter table public.debt_cases add column if not exists asset_class text, add column if not exists fixed_below_date date, add column if not exists manage_date date, add column if not exists manage_note text;
alter table public.debt_cases add constraint debt_cases_asset_class_check check (asset_class is null or asset_class in ('정상','요주의','고정','회수의문','추정손실'));
alter table public.debt_cases add constraint debt_cases_manage_note_check check (manage_note is null or char_length(manage_note) <= 500);

-- 자금운영관리 > 중앙회 금리표: 기준일자(적용 시작일)별 금리. 자금운영 기준일에는 기준일자가 그 이하인 가장 최근 금리표가 적용됨. 사후관리 권한자만.
create table if not exists public.fund_rates (
  eff_date date primary key,
  lump numeric(6,3), m1 numeric(6,3), m3 numeric(6,3), m6 numeric(6,3), m12 numeric(6,3), m24 numeric(6,3), m36 numeric(6,3),
  hwan numeric(6,3), reserve numeric(6,3),
  updated_by text, updated_at timestamptz not null default now()
);
alter table public.fund_rates enable row level security;
create policy fr_sel on public.fund_rates for select to authenticated using (has_debt());
create policy fr_ins on public.fund_rates for insert to authenticated with check (has_debt());
create policy fr_upd on public.fund_rates for update to authenticated using (has_debt()) with check (has_debt());
create policy fr_del on public.fund_rates for delete to authenticated using (has_debt());
grant select, insert, update, delete on public.fund_rates to authenticated;
alter publication supabase_realtime add table public.fund_rates;

-- 현황판 규제유동성비율: perf_liq(기준일별 유동자산합계·유동부채합계, 백만원). 비율 = 유동자산 ÷ 유동부채, 기준 100% 이상. 조회는 팀원 전체, 입력은 관리자.
create table if not exists public.perf_liq (
  base_date date primary key,
  asset bigint not null check (asset >= 0),
  debt bigint not null check (debt > 0),
  entered_by text not null default auth.email(),
  updated_at timestamptz not null default now()
);
alter table public.perf_liq enable row level security;
create policy pl_sel on public.perf_liq for select to authenticated using (is_member());
create policy pl_ins on public.perf_liq for insert to authenticated with check (is_admin() and entered_by = auth.email());
create policy pl_upd on public.perf_liq for update to authenticated using (is_admin()) with check (is_admin());
create policy pl_del on public.perf_liq for delete to authenticated using (is_admin());
grant select, insert, update, delete on public.perf_liq to authenticated;
grant select on public.perf_liq to service_role;
alter publication supabase_realtime add table public.perf_liq;
alter table public.debt_cases add column if not exists caution_date date;  -- 요주의 분류일(예정일)
alter table public.debt_cases add column if not exists other_bank_since date;  -- 타행연체일자
alter table public.debt_cases add column if not exists bond_type text not null default '일반', add column if not exists special_date date;  -- 일반/특수채권, 특수채권편입일자

-- 채권관리 기록 보호: 삭제는 '보관 처리'(soft delete)만, 수정 이력 자동 보존, 앱에서 영구 삭제 불가
alter table public.debt_logs add column if not exists deleted_at timestamptz, add column if not exists deleted_by text, add column if not exists delete_reason text;
alter table public.debt_cases add column if not exists deleted_at timestamptz, add column if not exists deleted_by text, add column if not exists delete_reason text;
create table if not exists public.debt_log_history (
  id bigint generated always as identity primary key,
  log_id bigint not null,
  old_log_date date, old_kind text, old_body text,
  changed_by text, changed_at timestamptz not null default now()
);
create index if not exists debt_log_history_idx on public.debt_log_history (log_id, changed_at desc);
alter table public.debt_log_history enable row level security;
drop policy if exists dlh_sel on public.debt_log_history;
create policy dlh_sel on public.debt_log_history for select to authenticated using (is_member());
grant select on public.debt_log_history to authenticated;
create or replace function public.debt_log_guard() returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if old.log_date is distinct from new.log_date or old.kind is distinct from new.kind or old.body is distinct from new.body then
    insert into public.debt_log_history (log_id, old_log_date, old_kind, old_body, changed_by) values (old.id, old.log_date, old.kind, old.body, auth.email());
  end if;
  if new.deleted_at is distinct from old.deleted_at then
    new.deleted_by := case when new.deleted_at is null then null else auth.email() end;
    if new.deleted_at is null then new.delete_reason := null; end if;
  end if;
  return new;
end $f$;
drop trigger if exists debt_log_guard_t on public.debt_logs;
create trigger debt_log_guard_t before update on public.debt_logs for each row execute function public.debt_log_guard();
create or replace function public.debt_case_guard() returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if new.deleted_at is distinct from old.deleted_at then
    if not is_admin() then raise exception '채권 삭제·복원은 관리자만 할 수 있어요'; end if;
    new.deleted_by := case when new.deleted_at is null then null else auth.email() end;
    if new.deleted_at is null then new.delete_reason := null; end if;
  end if;
  return new;
end $f$;
drop trigger if exists debt_case_guard_t on public.debt_cases;
create trigger debt_case_guard_t before update on public.debt_cases for each row execute function public.debt_case_guard();
drop policy if exists dc_del on public.debt_cases;
drop policy if exists dl_del on public.debt_logs;
revoke delete on public.debt_cases, public.debt_logs from authenticated;
grant update (log_date, kind, body, deleted_at, delete_reason) on public.debt_logs to authenticated;

-- (위 보호 SQL의 최종 적용본에는 아래가 추가됨) 영구 삭제는 관리자만, 먼저 보관 처리한 건만, 감사 기록(debt_purge_audit) 남김
create table if not exists public.debt_purge_audit (
  id bigint generated always as identity primary key,
  kind text not null, target_id bigint not null, label text, detail text,
  purged_by text, purged_at timestamptz not null default now()
);
alter table public.debt_purge_audit enable row level security;
drop policy if exists dpa_sel on public.debt_purge_audit;
create policy dpa_sel on public.debt_purge_audit for select to authenticated using (is_admin());
grant select on public.debt_purge_audit to authenticated;
-- debt_purge_log(p_id) / debt_purge_case(p_id): security definer 함수 (Supabase 에 적용된 마이그레이션 debt_records_protection 참고)
update public.rti_settings set stress_new = 1.7 where id = 1;  -- 신규대출 Stress 1.5 → 1.7

-- 감정평가 > 임차보증금 차감계산(대출가능금액): deposit_calcs. 조회는 팀원 전체, 저장·수정은 has_appraisal(), 삭제는 작성자·관리자.
create table if not exists public.deposit_calcs (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 100),
  data jsonb not null default '{}'::jsonb,
  appraisal bigint not null default 0, deduct bigint not null default 0, loanable bigint not null default 0,
  memo text check (memo is null or char_length(memo) <= 500),
  created_by text not null default auth.email(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.deposit_calcs enable row level security;
create policy dpc_sel on public.deposit_calcs for select to authenticated using (is_member());
create policy dpc_ins on public.deposit_calcs for insert to authenticated with check (has_appraisal() and created_by = auth.email());
create policy dpc_upd on public.deposit_calcs for update to authenticated using (has_appraisal()) with check (has_appraisal());
create policy dpc_del on public.deposit_calcs for delete to authenticated using (has_appraisal() and (created_by = auth.email() or is_admin()));
grant select, insert, update, delete on public.deposit_calcs to authenticated;
alter publication supabase_realtime add table public.deposit_calcs;

-- 업데이트(새 기능) 안내 텔레그램: app_updates 에 제목·설명을 쌓아 두고, 관리자가 요청할 때 select send_app_update(<id>) 로 발송 (task-notify 의 announce 모드).
-- send_app_update 는 로그인 사용자에게는 실행 권한이 없고 DB 관리 권한(SQL 편집기·MCP)으로만 실행된다.
create table if not exists public.app_updates (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 100),
  body text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now(),
  sent_at timestamptz, sent_count int
);
alter table public.app_updates enable row level security;
create policy au_sel on public.app_updates for select to authenticated using (is_member());
grant select on public.app_updates to authenticated;
grant select, insert, update on public.app_updates to service_role;
-- function public.send_app_update(p_id bigint): Supabase 에 적용된 마이그레이션 app_updates_announce 참고
-- (DB) 연락·방문 이력에 발신/수신(direction), 조치 예정(action_note·action_date·action_done_at) 추가 — Supabase 마이그레이션 debt_logs_direction_action

-- 현황판 신규대출 취급액: perf_orig(주 시작일=월요일, 본점·지점 취급액 백만원) + perf_year 의 연 취급 목표(orig_hq_t, orig_br_t). 조회는 팀원 전체, 입력·수정·삭제는 관리자.
create table if not exists public.perf_orig (
  week_start date primary key check (extract(isodow from week_start) = 1),
  hq bigint not null default 0 check (hq >= 0),
  br bigint not null default 0 check (br >= 0),
  memo text check (memo is null or char_length(memo) <= 200),
  updated_by text, updated_at timestamptz not null default now()
);
alter table public.perf_year add column if not exists orig_hq_t bigint check (orig_hq_t is null or orig_hq_t >= 0), add column if not exists orig_br_t bigint check (orig_br_t is null or orig_br_t >= 0);
alter table public.perf_orig enable row level security;
create policy po_sel on public.perf_orig for select to authenticated using (is_member());
create policy po_ins on public.perf_orig for insert to authenticated with check (is_admin());
create policy po_upd on public.perf_orig for update to authenticated using (is_admin()) with check (is_admin());
create policy po_del on public.perf_orig for delete to authenticated using (is_admin());
grant select, insert, update, delete on public.perf_orig to authenticated;
grant select on public.perf_orig to service_role;
alter publication supabase_realtime add table public.perf_orig;
alter table public.appraisal_properties add column if not exists owner text check (owner is null or char_length(owner) <= 60);  -- 감정평가 물건 소유자

-- 조치 예정 완료 처리: 이력을 쓴 사람·관리자만 이력을 고칠 수 있지만, 완료 표시(action_done_at)는 사후관리 권한자 누구나 할 수 있게 함수로 허용
create or replace function public.debt_log_action_done(p_id bigint, p_done boolean) returns void language plpgsql security definer set search_path = public as $f$
begin
  if not has_debt() then raise exception '사후관리 권한이 없어요'; end if;
  update public.debt_logs set action_done_at = case when p_done then now() else null end
   where id = p_id and deleted_at is null and (action_note is not null or action_date is not null);
  if not found then raise exception '조치 예정을 찾을 수 없어요'; end if;
end $f$;
revoke all on function public.debt_log_action_done(bigint, boolean) from public, anon;
grant execute on function public.debt_log_action_done(bigint, boolean) to authenticated;

-- 유동성관리(상황판): 관리자가 올린 ALM 보고서에서 읽은 숫자만 저장한다(파일 자체는 저장하지 않음). 금액은 백만원.
-- kind: daily_ratio(일별 규제유동성비율 보고서) · daily_cf(일별 현금흐름분석) · monthly_cf(월 현금흐름분석 = 월별 만기표) · monthly_ratio(월 규제유동성비율 보고서)
-- 조회는 팀원 전체, 올리기·삭제는 관리자. liq_settings 는 전망에 쓰는 가정값(목표 비율·순증·재예치 기간 비율 등) 한 줄(id=1).
create table if not exists public.liq_reports (
  kind text not null check (kind in ('daily_ratio','daily_cf','monthly_cf','monthly_ratio')),
  base_date date not null,
  data jsonb not null,
  uploaded_by text not null default auth.email(),
  updated_at timestamptz not null default now(),
  primary key (kind, base_date)
);
alter table public.liq_reports enable row level security;
create policy lr_sel on public.liq_reports for select to authenticated using (is_member());
create policy lr_ins on public.liq_reports for insert to authenticated with check (is_admin() and uploaded_by = auth.email());
create policy lr_upd on public.liq_reports for update to authenticated using (is_admin()) with check (is_admin());
create policy lr_del on public.liq_reports for delete to authenticated using (is_admin());
grant select, insert, update, delete on public.liq_reports to authenticated;
alter publication supabase_realtime add table public.liq_reports;

create table if not exists public.liq_settings (
  id int primary key check (id = 1),
  params jsonb not null default '{}'::jsonb,
  updated_by text not null default auth.email(),
  updated_at timestamptz not null default now()
);
alter table public.liq_settings enable row level security;
create policy ls_sel on public.liq_settings for select to authenticated using (is_member());
create policy ls_ins on public.liq_settings for insert to authenticated with check (is_admin());
create policy ls_upd on public.liq_settings for update to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update on public.liq_settings to authenticated;
alter publication supabase_realtime add table public.liq_settings;

-- 감정평가 > 평가기관 가격 회신 이미지/PDF 첨부: Storage 버킷 'appraisal-replies'(비공개, 10MB, jpeg/png/webp/heic/pdf) + appraisal_reply_files(request_id, path, name, mime, size)
--   조회: 팀원 전체 / 올리기: has_appraisal() / 삭제: 올린 사람·관리자. 파일은 {case_id}/{request_id}/{시각}_{난수}.확장자 경로.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('appraisal-replies', 'appraisal-replies', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;
create policy apr_obj_sel on storage.objects for select to authenticated using (bucket_id = 'appraisal-replies' and public.is_member());
create policy apr_obj_ins on storage.objects for insert to authenticated with check (bucket_id = 'appraisal-replies' and public.has_appraisal());
create policy apr_obj_del on storage.objects for delete to authenticated using (bucket_id = 'appraisal-replies' and public.has_appraisal() and (owner = auth.uid() or public.is_admin()));
create table if not exists public.appraisal_reply_files (
  id bigint generated always as identity primary key,
  request_id bigint not null references public.appraisal_requests(id) on delete cascade,
  path text not null unique, name text, mime text, size integer,
  created_by text not null default auth.email(), created_at timestamptz not null default now()
);
create index if not exists appraisal_reply_files_req_idx on public.appraisal_reply_files (request_id);
alter table public.appraisal_reply_files enable row level security;
create policy arf_sel on public.appraisal_reply_files for select to authenticated using (is_member());
create policy arf_ins on public.appraisal_reply_files for insert to authenticated with check (has_appraisal() and created_by = auth.email());
create policy arf_del on public.appraisal_reply_files for delete to authenticated using (has_appraisal() and (created_by = auth.email() or is_admin()));
grant select, insert, delete on public.appraisal_reply_files to authenticated;
alter publication supabase_realtime add table public.appraisal_reply_files;

-- 대출진행 업무: 대출금액(백만원 단위, 정수) / 담보요약(수기 입력, 예: 근화동-아파트)
alter table public.work_tasks add column if not exists loan_amount bigint check (loan_amount is null or loan_amount >= 0),
  add column if not exists collateral text check (collateral is null or char_length(collateral) <= 100);
grant update (loan_amount, collateral) on public.work_tasks to authenticated;

-- 대출취급 3단계 '감정평가': 감정 방식(외부감정/자체감정/감정 불요) + 자체감정 금액(백만원) + 기록자·시각,
-- 담보심사 건(신규대출)과 대출 건 연결
alter table public.work_tasks
  add column if not exists appraisal_mode text check (appraisal_mode in ('external','own','none')),
  add column if not exists own_appraisal_amount bigint check (own_appraisal_amount is null or own_appraisal_amount >= 0),
  add column if not exists appraisal_reason text check (appraisal_reason is null or char_length(appraisal_reason) <= 100),
  add column if not exists appraisal_set_by text,
  add column if not exists appraisal_set_at timestamptz;
grant update (appraisal_mode, own_appraisal_amount, appraisal_reason, appraisal_set_by, appraisal_set_at) on public.work_tasks to authenticated;
alter table public.appraisal_cases add column if not exists loan_task_id bigint references public.work_tasks(id) on delete set null;

-- 감정평가 담당자 의견: 본인이 쓴 의견의 내용·날짜를 수정할 수 있게 함 (수정 표시용 edited_at 추가). 작성자·소속 사건은 바꿀 수 없도록 컬럼 단위로만 허용
alter table public.appraisal_comments add column if not exists edited_at timestamptz;
drop policy if exists acm_upd on public.appraisal_comments;
create policy acm_upd on public.appraisal_comments for update to authenticated using (has_appraisal() and author_email = auth.email()) with check (has_appraisal() and author_email = auth.email());
grant update (body, created_at, edited_at) on public.appraisal_comments to authenticated;

-- 대출취급 3단계 '감정평가': 감정 방식에 '기존감정서 습용'(reuse) 추가 (외부감정/자체감정/기존감정서 습용/감정 불요)
alter table public.work_tasks drop constraint if exists work_tasks_appraisal_mode_check;
alter table public.work_tasks add constraint work_tasks_appraisal_mode_check check (appraisal_mode is null or appraisal_mode in ('external','own','reuse','none'));

-- 공통업무 2단계(① 확인 → ② 완료): 담당자별 확인 시각 confirmed_at. 완료는 확인한 뒤에만 가능, 확인을 취소하면 완료도 함께 풀림.
alter table public.work_task_assignees add column if not exists confirmed_at timestamptz;
update public.work_task_assignees set confirmed_at = done_at where done_at is not null and confirmed_at is null;   -- 이미 완료된 건은 확인된 것으로 처리
create or replace function public.work_task_assignees_confirm_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.confirmed_at is null then new.done_at := null; end if;
  if new.done_at is not null and new.confirmed_at is null then raise exception '먼저 확인해야 완료할 수 있습니다.'; end if;
  return new;
end $$;
drop trigger if exists work_task_assignees_confirm on public.work_task_assignees;
create trigger work_task_assignees_confirm before update on public.work_task_assignees for each row execute function public.work_task_assignees_confirm_guard();

-- 현황판 실적·유동성 자료 입력 대행 권한 team_members.perm_perf(또는 관리자): 여수신 일별 실적(perf_daily), 규제유동성비율(perf_liq), 신규대출 주간 취급액(perf_orig), 유동성관리 자료 올리기(liq_reports).
-- 연 목표·전년말(perf_year), 유동성 전망 설정(liq_settings), 담당자 권한 설정은 계속 관리자만.
alter table public.team_members add column if not exists perm_perf boolean not null default false;
grant update (perm_perf) on public.team_members to authenticated;
create or replace function public.has_perf() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where email = auth.email() and (is_admin or perm_perf))
$$;
revoke execute on function public.has_perf() from public, anon;
grant execute on function public.has_perf() to authenticated;
drop policy if exists pd_ins on public.perf_daily; drop policy if exists pd_upd on public.perf_daily; drop policy if exists pd_del on public.perf_daily;
create policy pd_ins on public.perf_daily for insert to authenticated with check (has_perf() and entered_by = auth.email());
create policy pd_upd on public.perf_daily for update to authenticated using (has_perf()) with check (has_perf());
create policy pd_del on public.perf_daily for delete to authenticated using (has_perf());
drop policy if exists pl_ins on public.perf_liq; drop policy if exists pl_upd on public.perf_liq; drop policy if exists pl_del on public.perf_liq;
create policy pl_ins on public.perf_liq for insert to authenticated with check (has_perf() and entered_by = auth.email());
create policy pl_upd on public.perf_liq for update to authenticated using (has_perf()) with check (has_perf());
create policy pl_del on public.perf_liq for delete to authenticated using (has_perf());
drop policy if exists po_ins on public.perf_orig; drop policy if exists po_upd on public.perf_orig; drop policy if exists po_del on public.perf_orig;
create policy po_ins on public.perf_orig for insert to authenticated with check (has_perf());
create policy po_upd on public.perf_orig for update to authenticated using (has_perf()) with check (has_perf());
create policy po_del on public.perf_orig for delete to authenticated using (has_perf());
drop policy if exists lr_ins on public.liq_reports; drop policy if exists lr_upd on public.liq_reports; drop policy if exists lr_del on public.liq_reports;
create policy lr_ins on public.liq_reports for insert to authenticated with check (has_perf() and uploaded_by = auth.email());
create policy lr_upd on public.liq_reports for update to authenticated using (has_perf()) with check (has_perf());
create policy lr_del on public.liq_reports for delete to authenticated using (has_perf());

-- ===== 대출취급 점검(판단사항 연결): RTI · 임차보증금차감 · 담보물 화재보험 가입여부 =====
-- 1) 대출 건(work_tasks)별 필요 여부: null=아직 판단 안 함 / 'need'=필요 / 'none'=해당 없음(+사유). 수정은 대출 업무 권한자(기존 update 정책 + 컬럼 grant).
alter table public.work_tasks
  add column if not exists chk_rti text check (chk_rti in ('need','none')),
  add column if not exists chk_rti_reason text check (chk_rti_reason is null or char_length(chk_rti_reason) <= 100),
  add column if not exists chk_dep text check (chk_dep in ('need','none')),
  add column if not exists chk_dep_reason text check (chk_dep_reason is null or char_length(chk_dep_reason) <= 100),
  add column if not exists chk_fire text check (chk_fire in ('need','none')),
  add column if not exists chk_fire_reason text check (chk_fire_reason is null or char_length(chk_fire_reason) <= 100);
grant update (chk_rti, chk_rti_reason, chk_dep, chk_dep_reason, chk_fire, chk_fire_reason) on public.work_tasks to authenticated;
-- 2) RTI 계산 / 임차보증금 차감계산 ↔ 대출 건 연결 (감정평가 appraisal_cases.loan_task_id 와 같은 방식)
alter table public.rti_calcs add column if not exists loan_task_id bigint references public.work_tasks(id) on delete set null;
alter table public.deposit_calcs add column if not exists loan_task_id bigint references public.work_tasks(id) on delete set null;
create index if not exists rti_calcs_loan_idx on public.rti_calcs (loan_task_id);
create index if not exists deposit_calcs_loan_idx on public.deposit_calcs (loan_task_id);
-- 3) 담보물 화재보험 가입여부 판단(수기 입력, 대출 건당 1건): 요보험가입금액 D = 순대출액 A + 선순위설정액 B − 토지감정평가액 C
--    판정: 면제(전용주택·아파트 단지 내 주거용 오피스텔) 또는 D ≤ 5천만원이면 가입 생략 가능, 그 밖에는 가입 대상. 금액 단위는 원.
create table if not exists public.fire_judgments (
  id bigint generated always as identity primary key,
  loan_task_id bigint not null unique references public.work_tasks(id) on delete cascade,
  debtor_name text not null default '' check (char_length(debtor_name) <= 100),
  loan_amount bigint not null default 0 check (loan_amount >= 0),          -- 신규취급 합산금액
  collateral_type text check (collateral_type is null or char_length(collateral_type) <= 100),
  net_amount bigint not null default 0 check (net_amount >= 0),             -- A 순대출액
  senior_amount bigint not null default 0 check (senior_amount >= 0),       -- B 선순위설정액
  land_amount bigint not null default 0 check (land_amount >= 0),           -- C 토지감정평가액
  exempt text check (exempt is null or exempt in ('house','officetel')),    -- house=전용주택 / officetel=아파트 단지 내 주거용 오피스텔
  required_amount bigint not null default 0 check (required_amount >= 0),   -- D (화면에서 계산해 저장)
  target text not null default 'N' check (target in ('Y','N','EX')),         -- Y 가입 대상 / N 5천만원 이하(생략 가능) / EX 면제(생략 가능)
  min_amount bigint check (min_amount is null or min_amount >= 0),          -- 요보험가입금액(최소금액)
  pledge_amount bigint check (pledge_amount is null or pledge_amount >= 0),
  ins_start date, ins_end date, insurer text check (insurer is null or char_length(insurer) <= 100),
  confirm_no text check (confirm_no is null or char_length(confirm_no) <= 100), confirm_date date,
  checker text, memo text check (memo is null or char_length(memo) <= 500),
  created_by text not null default auth.email(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.fire_judgments enable row level security;
create policy fj_sel on public.fire_judgments for select to authenticated using (is_member());
create policy fj_ins on public.fire_judgments for insert to authenticated with check ((has_div('credit') or is_admin()) and created_by = auth.email());
create policy fj_upd on public.fire_judgments for update to authenticated using (has_div('credit') or is_admin()) with check (has_div('credit') or is_admin());
create policy fj_del on public.fire_judgments for delete to authenticated using (has_div('credit') or is_admin());
grant select, insert, update, delete on public.fire_judgments to authenticated;
alter publication supabase_realtime add table public.fire_judgments;

-- 담보심사 > 화재보험 가입여부 탭: 대출 건 연결은 선택(loan_task_id null 허용), 담보심사 권한자(has_appraisal)도 입력·수정·삭제
alter table public.fire_judgments alter column loan_task_id drop not null;
drop policy if exists fj_ins on public.fire_judgments; drop policy if exists fj_upd on public.fire_judgments; drop policy if exists fj_del on public.fire_judgments;
create policy fj_ins on public.fire_judgments for insert to authenticated with check ((has_div('credit') or has_appraisal() or is_admin()) and created_by = auth.email());
create policy fj_upd on public.fire_judgments for update to authenticated using (has_div('credit') or has_appraisal() or is_admin()) with check (has_div('credit') or has_appraisal() or is_admin());
create policy fj_del on public.fire_judgments for delete to authenticated using (has_div('credit') or has_appraisal() or is_admin());

-- RTI 계산 / 임차보증금 차감계산 / 화재보험 가입여부 판단 보관함: archived_at 이 있으면 보관함 (진행중 목록에서 제외, 대출 건 연결·점검 결과는 그대로 유지)
alter table public.rti_calcs add column if not exists archived_at timestamptz, add column if not exists archived_by text;
alter table public.deposit_calcs add column if not exists archived_at timestamptz, add column if not exists archived_by text;
alter table public.fire_judgments add column if not exists archived_at timestamptz, add column if not exists archived_by text;

-- 대출취급 등록: 심사구분 · 담보구분 · 담보지역 (담보요약 collateral 은 이 값으로 앱이 자동 생성). 필수 점검(RTI·임차보증금 계산·화재보험 판단)은 이 값으로 정해짐.
--  · 심사구분 review_type: 가계대출 / 사업자대출 / 정책자금 (사업자대출이면 biz_type: 임대사업자 / 임대 外 사업자)
--  · 담보구분 coll_kind: 부동산 / 신용 / 보증서, coll_detail: 부동산(임야·농지·아파트·주택·근린상가·근린상가주택·기타) 또는 보증서(농신보·지역신보), coll_area: 담보지역(ㅇㅇ동·ㅇㅇ리)
alter table public.work_tasks
  add column if not exists review_type text check (review_type in ('가계대출','사업자대출','정책자금')),
  add column if not exists biz_type text check (biz_type in ('임대사업자','임대 外 사업자')),
  add column if not exists coll_kind text check (coll_kind in ('부동산','신용','보증서')),
  add column if not exists coll_detail text check (coll_detail in ('임야','농지','아파트','주택','근린상가','근린상가주택','기타','농신보','지역신보')),
  add column if not exists coll_area text check (coll_area is null or char_length(coll_area) <= 50);
grant update (review_type, biz_type, coll_kind, coll_detail, coll_area) on public.work_tasks to authenticated;

-- 프리뷰 대상 대출(사업자대출 + 대출금액 3억원 이상)의 프리뷰 구분: 프리뷰 / 의견서 / 사후검토 / 해당없음 (대상 여부는 앱이 심사구분·대출금액으로 판단해 표시)
alter table public.work_tasks add column if not exists preview_type text check (preview_type in ('프리뷰','의견서','사후검토','해당없음'));
grant update (preview_type) on public.work_tasks to authenticated;

-- 부동산 종류에 '대지', '잡종지' 추가 (기타 앞): coll_detail 허용 값 확장
alter table public.work_tasks drop constraint if exists work_tasks_coll_detail_check;
alter table public.work_tasks add constraint work_tasks_coll_detail_check check (coll_detail in ('임야','농지','아파트','주택','근린상가','근린상가주택','대지','잡종지','기타','농신보','지역신보'));

-- 감정평가기관 연락처(전화): 의뢰서 수신처에 '평가법인명 / 연락처 / 팩스'로 인쇄. 관리자 화면 표에서 입력
alter table public.appraisal_firms add column if not exists phone text not null default '';

-- 감정평가기관 이름 2가지: name = 요약이름(목록·대시보드, 예: 가온감정), full_name = 의뢰서 수신처 표기(예: 가온감정 강원지사, 비우면 name)
alter table public.appraisal_firms add column if not exists full_name text not null default '';

-- 연체채권 대출 조건: 상환방식·납입주기·연체사유·대출종류에 따라 요주의/고정이하 분류일과 기한이익상실일 기준이 달라짐
--  (연체 인식일 = 분할·만기는 미납일, 이자 6개월 미만납은 차기 납입일, 6개월 이상납은 +3개월. 연체기간은 미납일부터 → 3개월 이상납 일시상환은 요주의 없이 바로 고정이하. 계산은 화면에서 함)
alter table public.debt_cases
  add column if not exists repay_type text check (repay_type is null or repay_type in ('일시상환','분할상환')),
  add column if not exists pay_cycle smallint check (pay_cycle is null or pay_cycle in (1,3,6,12)),
  add column if not exists overdue_cause text check (overdue_cause is null or overdue_cause in ('이자','분할원금','만기')),
  add column if not exists loan_kind text check (loan_kind is null or loan_kind in ('일반','주택담보','정책자금','2007이전','예탁금'));

-- 금감원연체일자(전산 연체자명부): 자산건전성 분류 기준일. +1개월 요주의, +3개월 고정이하(그 달 말일). 만기 경과 건은 만기일부터라 내부연체일과 다름
alter table public.debt_cases add column if not exists fss_since date;
-- 상환기일(만기일): 금감원연체일 추정에 사용 (차기 납입일과 만기일의 영업일 익일 중 빠른 날). 만기가 먼저면 기한이익상실 대상 아님
alter table public.debt_cases add column if not exists maturity_date date;

-- 추가충당 예정액: 요주의 전환 시 추가분(prov_caution), 고정이하 전환 시 요주의 대비 추가분(prov_fixed). 화면에 고정이하는 누적(합계)으로 표시
alter table public.debt_cases
  add column if not exists prov_caution bigint check (prov_caution is null or prov_caution >= 0),
  add column if not exists prov_fixed bigint check (prov_fixed is null or prov_fixed >= 0);

-- 권리침해사항: [{kind: 압류|가압류|강제경매|기타, amount: 원, note}] 목록. 목록·상세·출력물에 표시
alter table public.debt_cases add column if not exists rights_issues jsonb check (rights_issues is null or jsonb_typeof(rights_issues) = 'array');

-- 현황판 규제유동성비율 전년말 기준값(%): 유동성 타일·상세의 전년말 표시에 사용. ⚙ 목표·전년말에서 관리자가 입력
alter table public.perf_year add column if not exists prev_liq numeric(6,2) check (prev_liq is null or prev_liq >= 0);

-- 업무 바로가기(🔗): 분류(link_cats) · 링크(links). 조회는 팀원 전체, 추가·수정·삭제·순서 변경은 관리자(⚙ 바로가기 관리).
--  실제 링크 목록은 저장소(공개)에 넣지 않고 DB에만 둔다 (관리 화면의 '북마크 파일 가져오기'로 크롬·엣지 북마크 내보내기 파일을 넣을 수 있음)
create table if not exists public.link_cats (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 40),
  sort int not null default 0,
  created_at timestamptz not null default now());
create table if not exists public.links (
  id bigint generated always as identity primary key,
  cat_id bigint not null references public.link_cats(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  url text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  note text not null default '' check (char_length(note) <= 100),
  pinned boolean not null default false,
  sort int not null default 0,
  created_by text not null default auth.email(),
  created_at timestamptz not null default now());
create index if not exists links_cat_idx on public.links (cat_id, sort);
alter table public.link_cats enable row level security;
alter table public.links enable row level security;
create policy lc_sel on public.link_cats for select to authenticated using (is_member());
create policy lc_ins on public.link_cats for insert to authenticated with check (is_admin());
create policy lc_upd on public.link_cats for update to authenticated using (is_admin()) with check (is_admin());
create policy lc_del on public.link_cats for delete to authenticated using (is_admin());
create policy lk_sel on public.links for select to authenticated using (is_member());
create policy lk_ins on public.links for insert to authenticated with check (is_admin());
create policy lk_upd on public.links for update to authenticated using (is_admin()) with check (is_admin());
create policy lk_del on public.links for delete to authenticated using (is_admin());
grant select, insert, update, delete on public.link_cats, public.links to authenticated;
alter publication supabase_realtime add table public.link_cats, public.links;

-- 바로가기 아이콘 주소(선택): 비우면 화면에서 사이트 파비콘을 자동으로 불러오고(내부 IP 제외), 못 불러오면 글자 아이콘
alter table public.links add column if not exists icon text not null default '' check (icon = '' or (icon ~* '^https?://' and char_length(icon) <= 2000));

-- ===== 사후관리 > 예산편성 기초자료 (budget.js) =====
-- 본점·지점 담당자가 같은 화면에서 각자 과목의 [전년 예산 · 11월말 잔액 · 새해 예산]을 입력하고, 총괄(합산)에서 조달=운용·상환준비금·본지점자금·분담금을 자동 계산.
-- 권한: perm_budget_hq(본점 입력) / perm_budget_br(지점 입력) / 관리자(전체 + 설정·확정). 조회 = 관리자·예산 담당자·사후관리 권한자.
-- 금액 단위 백만원. 실제 금액은 저장소(공개)에 넣지 않고 DB에만 둔다 (엑셀 불러오기로 입력).
alter table public.team_members add column if not exists perm_budget_hq boolean not null default false;
alter table public.team_members add column if not exists perm_budget_br boolean not null default false;
grant update (perm_budget_hq, perm_budget_br) on public.team_members to authenticated;
create or replace function public.can_view_budget() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where email = auth.email() and (is_admin or perm_debt or perm_budget_hq or perm_budget_br))
$$;
create or replace function public.has_budget(p_scope text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where email = auth.email() and (is_admin or (p_scope = '본점' and perm_budget_hq) or (p_scope = '지점' and perm_budget_br)))
$$;
revoke execute on function public.can_view_budget() from public, anon;
revoke execute on function public.has_budget(text) from public, anon;
grant execute on function public.can_view_budget() to authenticated;
grant execute on function public.has_budget(text) to authenticated;

-- 편성 연도(예: 2027) 한 건: settings = 요율·조정항목·제안 증가율·추가 항목 등, locked = 관리자 확정(잠금)
create table if not exists public.budget_years (
  year int primary key check (year between 2000 and 2100),
  settings jsonb not null default '{}'::jsonb,
  locked boolean not null default false,
  updated_by text, updated_at timestamptz not null default now()
);
-- 과목별 값: col = prev(전년 예산) | nov(전년 11월말 잔액) | plan(새해 예산). 항목 키 앞머리로 본점(hq.)/지점(br.) 구분을 강제
create table if not exists public.budget_vals (
  year int not null references public.budget_years(year) on delete cascade,
  item text not null check (char_length(item) between 3 and 60),
  scope text not null check (scope in ('본점','지점')),
  col text not null check (col in ('prev','nov','plan','rate','prate','avg','int')),   -- rate = 새해 적용 금리(%), prate = 전년 금리(새 편성연도 만들 때 복사)
  val numeric(16,2),
  updated_by text not null default auth.email(),
  updated_at timestamptz not null default now(),
  primary key (year, item, col),
  check ((item like 'hq.%' and scope = '본점') or (item like 'br.%' and scope = '지점'))
);
-- 본점/지점 입력완료 표시
create table if not exists public.budget_submit (
  year int not null references public.budget_years(year) on delete cascade,
  scope text not null check (scope in ('본점','지점')),
  submitted_by text not null default auth.email(),
  submitted_at timestamptz not null default now(),
  primary key (year, scope)
);
create or replace function public.budget_open(p_year int) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not locked from public.budget_years where year = p_year), false) or public.is_admin()
$$;
revoke execute on function public.budget_open(int) from public, anon;
grant execute on function public.budget_open(int) to authenticated;
alter table public.budget_years enable row level security;
alter table public.budget_vals enable row level security;
alter table public.budget_submit enable row level security;
create policy by_sel on public.budget_years for select to authenticated using (can_view_budget());
create policy by_ins on public.budget_years for insert to authenticated with check (is_admin());
create policy by_upd on public.budget_years for update to authenticated using (is_admin()) with check (is_admin());
create policy by_del on public.budget_years for delete to authenticated using (is_admin());
create policy bv_sel on public.budget_vals for select to authenticated using (can_view_budget());
create policy bv_ins on public.budget_vals for insert to authenticated with check (has_budget(scope) and budget_open(year));
create policy bv_upd on public.budget_vals for update to authenticated using (has_budget(scope) and budget_open(year)) with check (has_budget(scope) and budget_open(year));
create policy bv_del on public.budget_vals for delete to authenticated using (has_budget(scope) and budget_open(year));
create policy bs_sel on public.budget_submit for select to authenticated using (can_view_budget());
create policy bs_ins on public.budget_submit for insert to authenticated with check (has_budget(scope) and budget_open(year));
create policy bs_del on public.budget_submit for delete to authenticated using (has_budget(scope) and budget_open(year));
grant select, insert, update, delete on public.budget_years, public.budget_vals, public.budget_submit to authenticated;
alter publication supabase_realtime add table public.budget_years, public.budget_vals, public.budget_submit;

-- 예산편성: 과목별 금리(rate/prate) · 기준일까지 실적(avg = 평잔, int = 이자) 저장 허용 (기존 DB 반영용)
alter table public.budget_vals drop constraint if exists budget_vals_col_check;
alter table public.budget_vals add constraint budget_vals_col_check check (col in ('prev','nov','plan','rate','prate','avg','int'));

-- 연체채권 계좌 여러 건: 채무자(debt_cases) 한 건 안에 계좌 목록을 jsonb 배열로 저장
--  [{acct_no, principal, repay_type, pay_cycle, maturity_date, loan_kind, overdue_since, fss_since, acceleration_date,
--    asset_class, caution_date, fixed_below_date, prov_caution, prov_fixed}, ...]
--  같은 이름의 debt_cases 칸에는 화면이 계좌를 합친 대표값(원금·충당 합계, 가장 빠른 날짜, 가장 나쁜 건전성)을 함께 저장한다.
--  연락·방문 이력(debt_logs)은 지금처럼 채무자 단위. accounts 가 비어 있는 예전 채권은 채권 칸 그대로를 계좌1로 보여준다.
alter table public.debt_cases add column if not exists accounts jsonb check (accounts is null or jsonb_typeof(accounts) = 'array');

-- 현황판 연체율 변동사항: 연체율이 전 영업일보다 바뀐 날, 무엇 때문에 바뀌었는지 채권(채무자) 단위로 기록한다.
--  증가(up)  = 새로 연체된 채권 (신규 연체·재연체·기한이익상실 …)
--  감소(down) = 연체가 해소된 채권 (전액·일부 상환, 정상화, 매각, 상각, 경·공매 배당 …)
--  여신잔액(분모)만 바뀌어 연체율이 움직인 날은 사유 '여신잔액 변동(분모)'로 채무자 없이 남길 수 있다.
--  사후관리 채권(debt_cases)에서 골라 연결할 수 있고(case_id), 채권이 지워져도 기록은 남는다(set null).
--  실적(perf_daily) 날짜를 지우면 그날 변동사항도 함께 지워진다. 금액 단위는 원(debt_cases.principal 과 같음).
--  조회는 팀원 전체, 입력·수정·삭제는 현황판 입력 권한(has_perf = perm_perf 또는 관리자).
create table if not exists public.delinq_changes (
  id bigint generated always as identity primary key,
  base_date date not null references public.perf_daily(base_date) on delete cascade,
  direction text not null check (direction in ('up','down')),
  scope text check (scope is null or scope in ('본점','지점')),
  debtor_name text check (debtor_name is null or char_length(debtor_name) between 1 and 100),
  case_id bigint references public.debt_cases(id) on delete set null,
  amount bigint check (amount is null or amount >= 0),
  reason text not null check (char_length(reason) between 1 and 30),
  memo text check (memo is null or char_length(memo) <= 300),
  created_by text not null default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delinq_changes_date_idx on public.delinq_changes (base_date);
alter table public.delinq_changes enable row level security;
create policy dq_sel on public.delinq_changes for select to authenticated using (is_member());
create policy dq_ins on public.delinq_changes for insert to authenticated with check (has_perf() and created_by = auth.email());
create policy dq_upd on public.delinq_changes for update to authenticated using (has_perf()) with check (has_perf());
create policy dq_del on public.delinq_changes for delete to authenticated using (has_perf());
grant select, insert, update, delete on public.delinq_changes to authenticated;
alter publication supabase_realtime add table public.delinq_changes;

-- 현황판 신규대출 취급 현황을 주 단위 → 월 단위로: perf_orig_m(month = 그 달 1일). 본점·지점 × 신규 취급·상환의 건수(건)·금액(백만원).
--  건수는 모르면 비워 둘 수 있다(null). 금액은 0 기본. 연 취급 목표는 그대로 perf_year.orig_hq_t·orig_br_t.
--  조회는 팀원 전체, 입력·수정·삭제는 현황판 입력 권한(has_perf). 예전 주간 자료(perf_orig)는 남겨 두고, 주 시작일(월요일)이 속한 달로 합쳐 한 번 옮긴다(건수 없음).
create table if not exists public.perf_orig_m (
  month date primary key check (extract(day from month) = 1),
  hq_n int check (hq_n is null or hq_n >= 0),
  hq_amt bigint not null default 0 check (hq_amt >= 0),
  hq_rn int check (hq_rn is null or hq_rn >= 0),
  hq_ramt bigint not null default 0 check (hq_ramt >= 0),
  br_n int check (br_n is null or br_n >= 0),
  br_amt bigint not null default 0 check (br_amt >= 0),
  br_rn int check (br_rn is null or br_rn >= 0),
  br_ramt bigint not null default 0 check (br_ramt >= 0),
  memo text check (memo is null or char_length(memo) <= 200),
  updated_by text, updated_at timestamptz not null default now()
);
alter table public.perf_orig_m enable row level security;
create policy pom_sel on public.perf_orig_m for select to authenticated using (is_member());
create policy pom_ins on public.perf_orig_m for insert to authenticated with check (has_perf());
create policy pom_upd on public.perf_orig_m for update to authenticated using (has_perf()) with check (has_perf());
create policy pom_del on public.perf_orig_m for delete to authenticated using (has_perf());
grant select, insert, update, delete on public.perf_orig_m to authenticated;
grant select on public.perf_orig_m to service_role;
alter publication supabase_realtime add table public.perf_orig_m;
insert into public.perf_orig_m (month, hq_amt, br_amt, memo, updated_by, updated_at)
  select date_trunc('month', week_start)::date, sum(hq), sum(br), '주간 집계에서 옮김', 'migration', now()
    from public.perf_orig group by 1
  on conflict (month) do nothing;

-- 신규대출 취급 현황: 월말 여신잔액(백만원). 실제 상환액 = 신규 취급액 + 전월말 잔액 − 월말잔액 으로 화면이 계산한다.
--  hq_ramt·br_ramt 는 엑셀 상환 집계의 '상환된 대출의 취급금액'(참고용)으로 남긴다. 전년말 잔액은 전년 12월 줄에 잔액만 입력.
alter table public.perf_orig_m
  add column if not exists hq_bal bigint check (hq_bal is null or hq_bal >= 0),
  add column if not exists br_bal bigint check (br_bal is null or br_bal >= 0);

-- 감정평가 가격 입력표의 평가기관 순서: 건마다 ◀ ▶ 로 직접 정함 (null 이면 평가기관 기본 순서). 보고서·의뢰서도 같은 순서
alter table public.appraisal_requests add column if not exists sort_order smallint;
