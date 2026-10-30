"use client";

// Короткий сигнал «дзынь-дзынь» без звуковых файлов (Web Audio API).
// Браузеры разрешают звук только после клика на странице,
// поэтому unlockSound() вызываем при входе и при нажатии кнопки звука.

let ctx: AudioContext | null = null;

export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    // звук недоступен — панель работает и без него
  }
}

export function soundReady() {
  return ctx?.state === "running";
}

export function playNewOrderSound() {
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  [0, 0.22].forEach((offset, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = i === 0 ? 880 : 1175;
    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.4, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.35);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.4);
  });
}
