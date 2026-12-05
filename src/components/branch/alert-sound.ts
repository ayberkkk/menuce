"use client";

/**
 * Yeni sipariş uyarı sesi (dosya gerektirmez, Web Audio ile üretilir).
 * Tarayıcılar sesi ancak kullanıcı sayfaya bir kez dokunduktan sonra çalar; `unlockAudio`
 * ilk dokunuşta çağrılır.
 */
let ctx: AudioContext | null = null;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}

export function playChime() {
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime;
  [880, 1320].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = start + i * 0.18;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
}
