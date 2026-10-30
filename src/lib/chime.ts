"use client";

// Приятный звук «заказ принят» для гостя — три восходящие ноты, без звуковых файлов (Web Audio API).
// Телефоны разрешают звук только в ответ на нажатие, поэтому prepareChime() вызываем
// прямо в обработчике кнопки «Заказать», а playChime() — когда сервер подтвердил заказ.
// Если на телефоне включён беззвучный режим, звука не будет — это нормально.

let ctx: AudioContext | null = null;

export function prepareChime() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    // звук недоступен — заказ работает и без него
  }
}

export function playChime() {
  if (!ctx) return;
  const c = ctx;
  const play = () => {
    const start = c.currentTime + 0.02;
    // до-ми-соль (C6, E6, G6) — короткий «динь-динь-динь»
    [1046.5, 1318.5, 1568].forEach((freq, i) => {
      const at = start + i * 0.12;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + (i === 2 ? 0.6 : 0.25));
      osc.connect(gain).connect(c.destination);
      osc.start(at);
      osc.stop(at + 0.65);
    });
  };
  if (c.state === "running") play();
  else void c.resume().then(play).catch(() => {});
}
