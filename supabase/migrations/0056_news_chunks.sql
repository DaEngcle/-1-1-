-- 뉴스 직독직해: 문장별로 끊어 읽는 덩어리와 뜻. [[{en, ko}, ...], ...] (없으면 예전처럼 영어만 보여준다)
alter table news_lessons add column if not exists chunks jsonb;
notify pgrst, 'reload schema';
