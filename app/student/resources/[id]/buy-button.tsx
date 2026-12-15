"use client";

import { useState } from "react";
import { startResourcePayment } from "../actions";

type TossPayment = {
  requestPayment(opts: {
    method: "CARD";
    amount: { currency: "KRW"; value: number };
    orderId: string;
    orderName: string;
    successUrl: string;
    failUrl: string;
    customerName?: string;
    card?: { useEscrow: boolean; flowMode: "DEFAULT"; useCardPoint: boolean; useAppCardOnly: boolean };
  }): Promise<void>;
};
type TossFactory = (clientKey: string) => {
  payment(opts: { customerKey: string }): TossPayment;
};

const SDK_URL = "https://js.tosspayments.com/v2/standard";

function loadSdk(): Promise<void> {
  if ((window as unknown as { TossPayments?: unknown }).TossPayments) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("결제창을 불러오지 못했어요."));
    document.head.appendChild(s);
  });
}

/** 전자책 바로 결제 → 결제되면 자료실에 바로 열린다 */
export function BuyButton({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const started = await startResourcePayment(id);
      if ("error" in started) throw new Error(started.error);
      await loadSdk();
      const w = window as unknown as { TossPayments?: TossFactory & { ANONYMOUS?: string } };
      const factory = w.TossPayments;
      if (!factory) throw new Error("결제창을 불러오지 못했어요.");
      await factory(started.clientKey)
        .payment({ customerKey: factory.ANONYMOUS ?? "ANONYMOUS" })
        .requestPayment({
          method: "CARD",
          amount: { currency: "KRW", value: started.amount },
          orderId: started.orderId,
          orderName: started.orderName,
          successUrl: `${location.origin}/student/resources/pay/success`,
          failUrl: `${location.origin}/student/resources/${id}?payerror=${encodeURIComponent("결제가 취소됐어요.")}`,
          customerName: started.customerName,
          card: { useEscrow: false, flowMode: "DEFAULT", useCardPoint: false, useAppCardOnly: false },
        });
    } catch (e) {
      const message = e instanceof Error ? e.message : "결제를 시작하지 못했어요.";
      setError(message.includes("취소") ? null : message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="w-full rounded-xl border-b-4 border-amber-500 bg-[#ffd23f] px-5 py-3 font-extrabold text-zinc-900 disabled:opacity-60"
      >
        {busy ? "결제창 여는 중…" : label}
      </button>
      <p className="text-center text-xs text-zinc-500">카드·간편결제 · 결제하면 바로 받을 수 있어요</p>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
