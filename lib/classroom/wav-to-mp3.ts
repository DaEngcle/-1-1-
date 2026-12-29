import { Mp3Encoder } from "@breezystack/lamejs";

const KBPS = 32; // 말소리용. 16kHz WAV(256kbps)의 약 1/8

/** 앱 녹음기가 만든 16kHz 모노 16bit WAV → MP3. 다른 형식이면 null (원본을 그대로 둔다) */
export function wavToMp3(wav: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (wav.length <= 44) return null;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const ok =
    view.getUint32(0, false) === 0x52494646 && // RIFF
    view.getUint32(36, false) === 0x64617461 && // data
    view.getUint16(20, true) === 1 &&
    view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === 16000 &&
    view.getUint16(34, true) === 16;
  if (!ok) return null;

  const n = Math.floor(Math.min(view.getUint32(40, true), wav.length - 44) / 2);
  const samples = new Int16Array(n);
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(44 + i * 2, true);

  const encoder = new Mp3Encoder(1, 16000, KBPS);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < n; i += 1152) parts.push(new Uint8Array(encoder.encodeBuffer(samples.subarray(i, i + 1152))));
  parts.push(new Uint8Array(encoder.flush()));

  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out.length > 0 ? out : null;
}
