const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];

function words(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
}

/**
 * 시각을 읽는 말로 바꾼다: "7:30" → "seven thirty", "9:05" → "nine oh five", "7:00" → "seven o'clock".
 * Azure 발음 평가는 기준 문장의 "7:30"을 소리로 풀지 못해, 맞게 읽어도 그 단어가 0~14점이 나온다 (2026-12-30).
 */
export function spellOutTimes(text: string) {
  return text.replace(/(?<![\d:])(1[0-2]|0?[1-9]):([0-5]\d)(?![\d:])/g, (_, h: string, m: string) => {
    const min = Number(m);
    if (min === 0) return `${words(Number(h))} o'clock`;
    return [words(Number(h)), min < 10 ? "oh" : "", words(min)].filter(Boolean).join(" ");
  });
}
