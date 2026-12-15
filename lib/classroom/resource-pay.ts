import "server-only";

// 전자책 결제: 토스 키는 dingle-english 프로젝트에만 있다.
// 결제창은 공개 클라이언트 키로 열고, 승인은 dingle-english의 /api/toss-proxy가 대신 한다 (공유 비밀키로 보호)
const BASE = "https://dingle-english.vercel.app";

export type ProxyPayment = { status?: string; totalAmount?: number; orderId?: string; message?: string; code?: string };

export function isResourcePayReady() {
  return Boolean(process.env.TOSS_PROXY_SECRET);
}

/** 결제창용 공개 클라이언트 키 */
export async function payClientKey(): Promise<string> {
  const res = await fetch(`${BASE}/api/config`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const data = (await res.json().catch(() => null)) as { clientKey?: string } | null;
  return data?.clientKey ?? "";
}

async function proxy(body: Record<string, unknown>): Promise<{ ok: boolean; data: ProxyPayment }> {
  const res = await fetch(`${BASE}/api/toss-proxy`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-proxy-secret": process.env.TOSS_PROXY_SECRET ?? "" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const data = ((await res.json().catch(() => null)) ?? {}) as ProxyPayment;
  return { ok: res.ok, data };
}

export function confirmResourcePayment(paymentKey: string, orderId: string, amount: number) {
  return proxy({ action: "confirm", paymentKey, orderId, amount });
}

export function lookupResourcePayment(orderId: string) {
  return proxy({ action: "lookup", orderId });
}
