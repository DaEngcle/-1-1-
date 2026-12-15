// 전자책 결제 주문번호: rs-<자료 id 32자>-<결제창 연 시각(36진수)>
export function resourceOrderId(resourceId: string) {
  return `rs-${resourceId.replace(/-/g, "")}-${Date.now().toString(36)}`;
}

/** 주문번호에서 자료 id(uuid)를 꺼낸다. 형식이 아니면 null */
export function resourceIdFromOrder(orderId: string) {
  const m = /^rs-([0-9a-f]{32})-[0-9a-z]+$/.exec(orderId);
  if (!m) return null;
  const h = m[1];
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
