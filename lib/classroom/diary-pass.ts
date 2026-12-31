// 영어 일기 기간 권한 (ALIVE 챌린지): 명단 붙여넣기 읽기. 서버·브라우저 공용

/** 지금 모집 중인 기수. 다음 기수는 여기만 바꾸면 된다 (명단에 이미 넣은 사람은 그대로) */
export const CHALLENGE = { label: "ALIVE 챌린지 9기", startsOn: "2027-01-04", endsOn: "2027-02-02" } as const;

/** 휴대폰 번호를 숫자만 남긴 010… 모양으로. 시트에서 맨 앞 0이 빠진 번호와 +82도 받는다. 아니면 null */
export function toMobile(input: string): string | null {
  let d = input.replace(/[^0-9]/g, "");
  if (d.startsWith("82")) d = d.slice(2);
  if (d.startsWith("1")) d = `0${d}`;
  return /^01[016789][0-9]{7,8}$/.test(d) ? d : null;
}

/** 한 줄에 한 명 "이름 전화번호". 못 읽은 줄은 bad로 돌려준다 */
export function parseRoster(text: string) {
  const people = new Map<string, { name: string; phone: string }>();
  const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.*?)[\s,]*(\+?\d[\d\s().-]{7,})$/);
    const name = m?.[1].replace(/[\s,]+/g, " ").trim().slice(0, 40);
    const phone = m ? toMobile(m[2]) : null;
    if (name && phone) people.set(phone, { name, phone });
    else bad.push(line);
  }
  return { people: [...people.values()], bad };
}
