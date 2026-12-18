// Little pixel-art animations: an original commando runs across on load,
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

  // Commando, facing right: orange cap, goggles, green fatigues.
  const top = [
    "................",
    ".....CCCCC......",
    "....CCCCCCCc....",
    "....KYYKYYS.....",
    "....SSSSSSS.....",
    ".....SSSSS......",
    "....GGGGGG......",
    "...GGGGGGGmMMMM.",
    "...SGGGGGGmm....",
    "....GGgGGG......",
    "....gggggg......",
  ];
  const runA = top.concat([
    "....gg..gg......",
    "...gg....gg.....",
    "..gg......gg....",
    "..BB.......BB...",
    "..B.........BB..",
  ]);
  const runB = top.concat([
    ".....gggg.......",
    ".....gg.gg......",
    ".....gg..gg.....",
    "....BB...BB.....",
    "....BBB..BBB....",
  ]);
  const fire = runB.map((row, i) => (i === 7 ? row.slice(0, 15) + "Y" : row));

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
  const headerY = () => {
    const h = document.querySelector(".top");
    return h ? Math.max(4, h.getBoundingClientRect().bottom - 16 * scale() - 2) : 8;
  };

  // Commando runs in, stops mid-screen, fires three shots, runs off.
  function commando() {
    const fireImg = sprite(fire);
    return run({
      frames: [runA, runB], y: headerY(), speed: innerWidth < 600 ? 170 : 240, fps: 12,
      stopAt: innerWidth * 0.45,
      onStop: async ({ el, x, y, w, s }) => {
        fireImg.style.width = fireImg.width * s + "px"; fireImg.style.height = fireImg.height * s + "px";
        const stand = el.firstChild;
        for (let i = 0; i < 3; i++) {
          el.replaceChildren(fireImg);
          shot(x + w, y + 7 * s);
          await wait(110);
          el.replaceChildren(stand);
          await wait(220);
        }
        await wait(150);
      },
    });
  }

  function shot(x, y) {
    const b = document.createElement("div");
    b.className = "shot";
    b.style.top = y + "px";
    layer.appendChild(b);
    const start = performance.now();
    (function step(now) {
      const px = x + (now - start) * 0.9;
      b.style.transform = `translate(${px}px, 0)`;
      if (px < innerWidth) requestAnimationFrame(step); else b.remove();
    })(start);
  }

  function saucer() {
    return run({ frames: [ufo], y: 70 + Math.random() * innerHeight * 0.3, speed: 140, dir: Math.random() < 0.5 ? 1 : -1, bob: 8 });
  }

  async function chase() {
    const y = innerHeight - 16 * scale() - 12;
    const chickY = y + 6 * scale();
    run({ frames: [chickA, chickB], y: chickY, speed: 230, fps: 14 });
    await wait(700);
    await run({ frames: [runA, runB], y, speed: 230, fps: 12 });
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

  const visitors = [saucer, chase, insertCoin, commando];
  let next = 0, busy = false;
  async function play(fn) {
    if (busy || document.hidden) return;
    busy = true;
    try { await fn(); } finally { busy = false; }
  }

  // On load, then a visitor every two to three minutes.
  setTimeout(() => play(commando), 600);
  (function schedule() {
    setTimeout(() => { play(visitors[next++ % visitors.length]); schedule(); }, 120000 + Math.random() * 60000);
  })();

  // For testing: ?fun=all plays every animation in turn.
  if (/[?&]fun=all\b/.test(location.search)) {
    (async () => { await wait(4000); for (const v of visitors) { await play(v); await wait(500); } })();
  }
})();
