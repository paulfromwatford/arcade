// Little animations: Tux from SuperTux runs across on load,
// and other visitors drop by every few minutes. Turned off for people who
// ask their device to reduce motion.
(() => {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.getElementById("fun");
  if (!layer) return;

  const PAL = {
    K: "#1b1a24", S: "#f2c18d", C: "#e8702a", c: "#b84f15", Y: "#ffd34d",
    G: "#5b8c32", g: "#36561d", B: "#6b4422", M: "#9aa0ad", m: "#5d6270",
    W: "#ffffff", R: "#e84855", T: "#3fd0d4", t: "#1f8a8e", O: "#ffcc33", o: "#c9930f",
    P: "#f7f1e3", p: "#d9cdb5", r: "#ff9a3c",
  };

  const ufo = [
    "......TTTT......",
    "....TTttttTT....",
    "..KMMMMMMMMMMK..",
    ".KMMYMMYMMYMMMK.",
    "KMMMMMMMMMMMMMMK",
    "..KmmmmmmmmmmK..",
    "....KK....KK....",
  ];
  const chickA = [
    "....RR....",
    "...PPPP...",
    "...PKPPr..",
    "...PPPPrr.",
    "PP.PPPP...",
    "PPPPPPP...",
    ".PPPPPP...",
    "..ppppp...",
    "..r...r...",
    ".rr..rr...",
  ];
  const chickB = chickA.slice(0, 8).concat(["...r.r....", "..rr.rr..."]);
  const coin = [
    "..OOOO..",
    ".OoOOoO.",
    "OoOOOOoO",
    "OoOooOoO",
    "OoOooOoO",
    "OoOOOOoO",
    ".OoOOoO.",
    "..OOOO..",
  ];

  function sprite(rows, flip) {
    const w = Math.max(...rows.map((r) => r.length));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = rows.length;
    const ctx = cv.getContext("2d");
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (PAL[ch]) { ctx.fillStyle = PAL[ch]; ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1); }
    }));
    return cv;
  }

  const scale = () => (innerWidth < 600 ? 3 : 4);

  // Move a set of frames across the screen. Returns a promise when done.
  function run({ frames, y, speed, fps = 10, dir = 1, stopAt = null, onStop = null, bob = 0 }) {
    return new Promise((resolve) => {
      const s = scale();
      const imgs = frames.map((f) => { const c = sprite(f, dir < 0); c.style.width = c.width * s + "px"; c.style.height = c.height * s + "px"; return c; });
      const el = document.createElement("div");
      el.className = "sprite";
      el.style.top = y + "px";
      layer.appendChild(el);
      const w = imgs[0].width * s;
      let x = dir > 0 ? -w : innerWidth;
      const end = dir > 0 ? innerWidth : -w;
      let last = performance.now(), frame = 0, acc = 0, paused = false;
      const show = (i) => { el.replaceChildren(imgs[i]); };
      show(0);
      function tick(now) {
        const dt = Math.min(50, now - last); last = now;
        if (!paused) {
          x += dir * speed * dt / 1000;
          acc += dt;
          if (acc > 1000 / fps) { acc = 0; frame = (frame + 1) % imgs.length; show(frame); }
          if (stopAt !== null && ((dir > 0 && x >= stopAt) || (dir < 0 && x <= stopAt))) {
            stopAt = null; paused = true;
            Promise.resolve(onStop && onStop({ el, x, y, w, s, show })).then(() => { paused = false; last = performance.now(); });
          }
        }
        const by = bob ? Math.sin(now / 200) * bob : 0;
        el.style.transform = `translate(${x}px, ${by}px)`;
        if ((dir > 0 && x < end) || (dir < 0 && x > end)) requestAnimationFrame(tick);
        else { el.remove(); resolve(); }
      }
      requestAnimationFrame(tick);
    });
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Tux (from SuperTux, GPL) uses a sprite sheet: 8 running frames, then a jump frame.
  const TUX = { src: "assets/tux.png?v=6", w: 70, h: 80, run: 8, jump: 8 };
  const tuxImg = new Image();
  tuxImg.src = TUX.src;

  function tuxRun({ y, dir = 1, speed = 230, stopAt = null, hop = false }) {
    return new Promise((resolve) => {
      const k = innerWidth < 600 ? 0.8 : 1;
      const w = TUX.w * k, h = TUX.h * k;
      const el = document.createElement("div");
      el.className = "sprite tux";
      Object.assign(el.style, {
        top: y + "px", width: w + "px", height: h + "px",
        backgroundImage: `url(${TUX.src})`, backgroundSize: `${TUX.w * 9 * k}px ${h}px`,
      });
      layer.appendChild(el);
      let x = dir > 0 ? -w : innerWidth;
      const end = dir > 0 ? innerWidth : -w;
      let last = performance.now(), acc = 0, frame = 0, jumpStart = 0;
      const show = (i) => { el.style.backgroundPosition = `${-i * TUX.w * k}px 0`; };
      function tick(now) {
        const dt = Math.min(50, now - last); last = now;
        let lift = 0;
        if (jumpStart) {
          const t = (now - jumpStart) / 700;
          if (t < 1) { lift = Math.sin(t * Math.PI) * h * 0.9; show(TUX.jump); }
          else jumpStart = 0;
        }
        if (!jumpStart) {
          acc += dt;
          if (acc > 1000 / 15) { acc = 0; frame = (frame + 1) % TUX.run; show(frame); }
        }
        x += dir * speed * dt / 1000;
        if (hop && stopAt !== null && ((dir > 0 && x >= stopAt) || (dir < 0 && x <= stopAt))) {
          stopAt = null; jumpStart = now;
        }
        el.style.transform = `translate(${x}px, ${-lift}px) scaleX(${dir})`;
        if ((dir > 0 && x < end) || (dir < 0 && x > end)) requestAnimationFrame(tick);
        else { el.remove(); resolve(); }
      }
      show(0);
      requestAnimationFrame(tick);
    });
  }

  // Tux runs along under the header and does a hop halfway across.
  function tux() {
    const h = document.querySelector(".top");
    const k = innerWidth < 600 ? 0.8 : 1;
    const y = h ? Math.max(4, h.getBoundingClientRect().bottom - TUX.h * k + 6) : 8;
    return tuxRun({ y, speed: innerWidth < 600 ? 200 : 260, stopAt: innerWidth * 0.45, hop: true });
  }

  function saucer() {
    return run({ frames: [ufo], y: 70 + Math.random() * innerHeight * 0.3, speed: 140, dir: Math.random() < 0.5 ? 1 : -1, bob: 8 });
  }

  async function chase() {
    const chickY = innerHeight - 10 * scale() - 10;
    run({ frames: [chickA, chickB], y: chickY, speed: 230, fps: 14 });
    await wait(700);
    await tuxRun({ y: innerHeight - TUX.h * (innerWidth < 600 ? 0.8 : 1) - 8, speed: 230 });
  }

  function insertCoin() {
    const label = document.createElement("div");
    label.className = "coin-text";
    label.textContent = "INSERT COIN";
    label.style.top = innerHeight - 34 + "px";
    label.style.left = "50%";
    label.style.transform = "translateX(-50%)";
    layer.appendChild(label);
    let on = true;
    const blink = setInterval(() => { on = !on; label.style.opacity = on ? 1 : 0; }, 450);
    return run({ frames: [coin], y: innerHeight - 70, speed: 180, fps: 1 }).then(() => {
      setTimeout(() => { clearInterval(blink); label.remove(); }, 2500);
    });
  }

  const visitors = [saucer, chase, insertCoin, tux];
  let next = 0, busy = false;
  async function play(fn) {
    if (busy || document.hidden) return;
    busy = true;
    try { await fn(); } finally { busy = false; }
  }

  // On load, then a visitor every two to three minutes.
  const start = () => setTimeout(() => play(tux), 400);
  if (tuxImg.complete) start(); else { tuxImg.onload = start; tuxImg.onerror = () => {}; }
  (function schedule() {
    setTimeout(() => { play(visitors[next++ % visitors.length]); schedule(); }, 120000 + Math.random() * 60000);
  })();

  // For testing: ?fun=all plays every animation in turn.
  if (/[?&]fun=all\b/.test(location.search)) {
    (async () => { await wait(4000); for (const v of visitors) { await play(v); await wait(500); } })();
  }
})();
