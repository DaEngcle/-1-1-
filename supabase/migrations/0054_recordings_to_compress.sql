-- 채점이 끝났고 파일이 남아 있는 WAV 녹음 (매일 새벽 MP3 압축용, 서버만 호출)
create or replace function public.recordings_to_compress(max_rows int)
returns table (id uuid, audio_path text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.audio_path
  from public.submissions s
  join storage.objects o on o.bucket_id = 'shadowing' and o.name = s.audio_path
  where s.status = 'scored' and s.audio_path like '%.wav'
  order by s.created_at desc
  limit least(max_rows, 500)
$$;
revoke all on function public.recordings_to_compress(int) from public, anon, authenticated;
grant execute on function public.recordings_to_compress(int) to service_role;
