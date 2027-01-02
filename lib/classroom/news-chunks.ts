/** 직독직해 한 덩어리: 영어와 바로 밑에 붙는 뜻 */
export type NewsChunk = { en: string; ko: string };

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * 직독직해(문장 → 덩어리)를 정리한다.
 * 덩어리를 이어 붙인 영어가 요약문과 다르면(빠지거나 더해진 말이 있으면) 쓰지 않는다.
 */
export function cleanNewsChunks(raw: unknown, summaryEn: string): NewsChunk[][] | null {
  if (!Array.isArray(raw)) return null;
  const sentences: NewsChunk[][] = [];
  for (const sentence of raw) {
    if (!Array.isArray(sentence)) return null;
    const chunks: NewsChunk[] = [];
    for (const c of sentence) {
      if (typeof c?.en !== "string" || typeof c?.ko !== "string" || !c.en.trim() || !c.ko.trim()) return null;
      chunks.push({ en: c.en.trim(), ko: c.ko.trim() });
    }
    if (chunks.length) sentences.push(chunks);
  }
  const joined = letters(sentences.flat().map((c) => c.en).join(""));
  return joined && joined === letters(summaryEn) ? sentences : null;
}
