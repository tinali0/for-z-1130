/* Birthday surprise — scene engine + 13 scenes.
   Content lives in js/config.js; this file is the machinery. */
(() => {
  "use strict";
  const C = window.BIRTHDAY;
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r = document) => r.querySelector(s);
  const ABORT = Symbol("abort");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let uidN = 0;
  const uid = (p = "u") => `${p}${++uidN}`;
  const state = {};

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  function sv(str) {
    const t = document.createElement("template");
    t.innerHTML = str.trim();
    return t.content.firstElementChild;
  }
  const center = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const portrait = () => innerHeight > innerWidth;

  const BD = new Date(C.birthdayDate + "T12:00:00");
  const fmtDate = (o) => (isNaN(BD) ? C.birthdayDate : BD.toLocaleDateString("en-US", o));

  /* ---------------- paper texture (generated once, tileable) ----------------
     SVG-filter backgrounds re-rasterise on every paint and tank the frame rate,
     so we bake crumples + grain into a PNG at load. */
  (function paperTexture() {
    const N = 256, H = new Float32Array(N * N);
    for (const [cells, amp] of [[4, 1], [8, 0.55], [16, 0.3], [32, 0.16], [64, 0.08]]) {
      const grid = Array.from({ length: cells * cells }, Math.random);
      const gv = (i, j) => grid[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
      for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
        const fx = (px / N) * cells, fy = (py / N) * cells, i = Math.floor(fx), j = Math.floor(fy);
        let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = gv(i, j) * (1 - u) + gv(i + 1, j) * u, b = gv(i, j + 1) * (1 - u) + gv(i + 1, j + 1) * u;
        H[py * N + px] += (a * (1 - v) + b * v) * amp;
      }
    }
    const cv = document.createElement("canvas"); cv.width = cv.height = N;
    const x = cv.getContext("2d"), img = x.createImageData(N, N), d = img.data;
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const k = py * N + px;
      const dx = H[py * N + ((px + 1) % N)] - H[py * N + ((px - 1 + N) % N)];
      const dy = H[((py + 1) % N) * N + px] - H[((py - 1 + N) % N) * N + px];
      const shade = -(dx + dy) * 150 + (Math.random() - 0.5) * 18;
      const o = k * 4;
      if (shade < 0) { d[o] = 70; d[o + 1] = 52; d[o + 2] = 34; d[o + 3] = Math.min(40, -shade); }
      else { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.min(50, shade); }
    }
    x.putImageData(img, 0, 0);
    document.documentElement.style.setProperty("--paper-tex", `url(${cv.toDataURL("image/png")})`);
  })();

  /* ---------------- photos ---------------- */
  function hue(s = "") { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) | 0; return Math.abs(x) % 360; }
  function photo(p, cls = "") {
    p = typeof p === "string" ? { src: p } : p || {};
    const d = h("div", { class: "ph " + cls });
    const empty = () => {
      d.classList.add("ph-empty");
      d.style.backgroundImage = "";
      d.style.setProperty("--hue", hue(p.label || "photo"));
      d.replaceChildren(h("span", {}, p.label || "photo"));
    };
    if (p.src && /\.(mp4|mov|webm)$/i.test(p.src)) {
      // video: muted + inline so phones allow it; scenes decide when it plays
      const v = h("video", { src: p.src, poster: p.poster || null, preload: p.poster ? "none" : "metadata", playsinline: "", "webkit-playsinline": "", loop: "" });
      v.muted = true; v.playsInline = true;
      if (p.pos) v.style.objectPosition = p.pos;
      v.onerror = empty;
      d.classList.add("ph-video"); d.append(v);
    } else if (p.src) {
      d.style.backgroundImage = `url("${p.src}")`;
      if (p.pos) d.style.backgroundPosition = p.pos;
      if (p.zoom) d.style.backgroundSize = p.zoom * 100 + "%";
      const im = new Image();
      im.onerror = empty;
      im.src = p.src;
    } else empty();
    return d;
  }
  const polaroid = (p) => h("div", { class: "polaroid" }, photo(p));

  /* ---------------- audio (synthesised, no files needed) ---------------- */
  const A = {
    ctx: null, muted: false, music: null,
    init() {
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) { /* no audio */ }
      if (!C.music && this.ctx) C.musicLoop ? Music.startFile(C.musicLoop) : Music.start();
      if (C.music && !this.music) {
        this.music = new Audio(C.music);
        this.music.loop = true; this.music.volume = 0.32;
        if (!this.muted) this.music.play().catch(() => {});
      }
    },
    tone(f, dur = 0.15, type = "sine", vol = 0.12, when = 0, f2) {
      if (this.muted || !this.ctx) return;
      const c = this.ctx, t = c.currentTime + when;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    },
    noise(dur = 0.2, vol = 0.2, freq = 1200, when = 0, type = "bandpass") {
      if (this.muted || !this.ctx) return;
      const c = this.ctx, t = c.currentTime + when;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = c.createBufferSource(); s.buffer = b;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = c.createGain(); g.gain.value = vol;
      s.connect(f).connect(g).connect(c.destination); s.start(t);
    },
  };
  const sfx = {
    tap: () => A.tone(720, 0.07, "triangle", 0.05),
    pop: () => A.tone(420, 0.16, "sine", 0.14, 0, 900),
    rip: () => { for (let i = 0; i < 7; i++) A.noise(0.09, 0.28, rand(1400, 3200), i * 0.055); },
    paper: () => A.noise(0.16, 0.2, 2400),
    shutter: () => { A.noise(0.05, 0.55, 4200); A.noise(0.08, 0.35, 1600, 0.09); A.tone(1900, 0.04, "square", 0.03, 0.02); },
    clink: () => [2093, 2637, 3136, 4186].forEach((f, i) => A.tone(f, 1.5, "sine", 0.05, i * 0.012)),
    chime: () => [523, 659, 784, 1047].forEach((f, i) => A.tone(f, 0.7, "triangle", 0.07, i * 0.1)),
    blow: () => A.noise(0.8, 0.32, 520, 0, "lowpass"),
    tick: () => A.tone(1500, 0.022, "square", 0.02),
    ding: () => A.tone(1320, 0.4, "sine", 0.08),
    win: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => A.tone(f, 0.32, "square", 0.035, i * 0.075)),
    strike: () => { A.noise(0.3, 0.45, 3200); A.noise(0.9, 0.12, 600, 0.25, "lowpass"); },
    whoosh: () => A.noise(0.9, 0.16, 700, 0, "lowpass"),
    doorbell: () => { A.tone(659, 0.9, "sine", 0.16); A.tone(523, 1.4, "sine", 0.16, 0.55); },
    thunk: () => { A.tone(150, 0.14, "sine", 0.22, 0, 80); A.noise(0.06, 0.12, 900); },
    buzz: () => A.tone(196, 0.22, "triangle", 0.08, 0, 150),
    puff: () => A.noise(0.5, 0.22, 1800, 0, "lowpass"),
  };
  const muteBtn = $("#mute");
  muteBtn.onclick = () => {
    A.muted = !A.muted;
    muteBtn.classList.toggle("off", A.muted);
    if (A.music) A.muted ? A.music.pause() : A.music.play().catch(() => {});
    Music.level();
  };

  /* ---------------- background music: a soft fingerpicked guitar, generated live ----------------
     Karplus–Strong plucked strings + a little reverb. No audio file needed.
     If config `music` points to a file, that file plays instead. */
  const Music = {
    on: false, out: null, bufs: {}, next: 0, step: 0, timer: null, duck: false,
    // An original, slow and warm fingerpicked piece in G major (not Zoe's song).
    // 8 bars, one chord per bar. MIDI notes: bass first, then the strings it picks.
    piece: {
      bpm: 66,
      chords: [
        [43, 50, 54, 59, 62],   // Gmaj7
        [42, 50, 57, 62, 66],   // D/F#
        [40, 50, 55, 59, 62],   // Em7
        [48, 55, 62, 64, 67],   // Cadd9
        [47, 50, 55, 59, 62],   // G/B
        [48, 55, 59, 64, 67],   // Cmaj7
        [45, 52, 55, 60, 64],   // Am7
        [50, 57, 62, 66, 69],   // D
      ],
      pattern: [0, 2, 3, 4, 1, 3, 2, 4],
      // a simple, tender melody: one note per beat, 0 = rest (8 bars × 4 beats); comes in on the second time round
      tune: [74, 0, 71, 74,  78, 0, 76, 0,  74, 0, 71, 0,  72, 74, 76, 0,
             74, 0, 79, 0,   76, 0, 74, 72,  71, 0, 72, 74,  74, 0, 0, 0],
    },
    pluck(midi) {
      if (this.bufs[midi]) return this.bufs[midi];
      const c = A.ctx, sr = c.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
      const N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 3.2);
      const b = c.createBuffer(1, len, sr), y = b.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = prev * 0.85 + r * 0.15; y[i] = prev * 2.2; }   // very soft, round pick
      const rho = 0.9965 - (midi - 40) * 0.00004;
      for (let i = N; i < len; i++) y[i] = rho * 0.5 * (y[i - N] + y[i - N + 1]);
      return (this.bufs[midi] = b);
    },
    level() {
      if (!this.out || !A.ctx) return;
      const t = A.ctx.currentTime, v = A.muted ? 0.0001 : this.duck ? 0.02 : (this.file ? 0.55 : 0.2);
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setTargetAtTime(v, t, this.duck ? 0.25 : 0.8);
    },
    setDuck(on) { this.duck = on; this.level(); },
    // her real guitar: a short clip from her video, looped with long crossfades so the seam is invisible
    async startFile(url) {
      if (this.on || !A.ctx) return;
      const c = A.ctx; this.on = true; this.file = true;
      this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(c.destination);
      let buf;
      try { buf = await c.decodeAudioData(await (await fetch(url)).arrayBuffer()); }
      catch (e) { this.on = false; this.file = false; return this.start(); }   // fall back to the generated guitar
      this.level();
      const fade = Math.min(2, buf.duration / 4);
      let t = c.currentTime + 0.1;
      const sched = () => {
        while (t < c.currentTime + 3) {
          const src = c.createBufferSource(), g = c.createGain();
          src.buffer = buf;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + fade);
          g.gain.setValueAtTime(1, t + buf.duration - fade); g.gain.linearRampToValueAtTime(0.0001, t + buf.duration);
          src.connect(g); g.connect(this.out); src.start(t);
          t += buf.duration - fade;
        }
      };
      sched(); this.timer = setInterval(sched, 500);
    },
    start() {
      if (this.on || !A.ctx) return;
      const c = A.ctx; this.on = true;
      this.out = c.createGain(); this.out.gain.value = 0.0001;
      const tone = c.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 2000; tone.Q.value = 0.5;
      const rev = c.createConvolver(), rlen = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, rlen, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < rlen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rlen, 2.6); }
      rev.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.45;
      this.out.connect(tone); tone.connect(c.destination); tone.connect(rev); rev.connect(wet); wet.connect(c.destination);
      this.level();
      this.next = c.currentTime + 0.4;
      const P = this.piece, eighth = 60 / P.bpm / 2;
      const tick = () => {
        while (this.next < c.currentTime + 0.8) {
          const bar = Math.floor(this.step / 8) % P.chords.length, k = this.step % 8, ch = P.chords[bar];
          this.play(ch[P.pattern[k]], this.next + rand(-0.015, 0.015), k === 0 ? 0.5 : rand(0.24, 0.34));
          if (this.step % 2 === 0 && this.step >= 64) {
            const m = P.tune[(this.step / 2) % P.tune.length];
            if (m) this.play(m, this.next + 0.02, rand(0.32, 0.4));
          }
          this.next += eighth; this.step++;
        }
      };
      tick(); this.timer = setInterval(tick, 200);
    },
    // soft electric-piano / music-box voice: sine + a little 2nd harmonic, quick fade-in, long gentle decay
    keys(midi, when, dur, vol) {
      const c = A.ctx, t = Math.max(when, c.currentTime), f = 440 * Math.pow(2, (midi - 69) / 12);
      const g = c.createGain(); g.connect(this.out);
      for (const [mult, amt, type] of [[1, 1, "sine"], [2, 0.18, "sine"], [3, 0.05, "triangle"]]) {
        const o = c.createOscillator(), og = c.createGain();
        o.type = type; o.frequency.value = f * mult; og.gain.value = amt;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 2.2);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.018);
      g.gain.exponentialRampToValueAtTime(vol * 0.45, t + 0.5);
      g.gain.setValueAtTime(vol * 0.45, t + Math.max(0.5, dur));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 2);
    },
    // warm sustained chord underneath
    pad(ch, t0, t1) {
      const c = A.ctx, t = Math.max(t0, c.currentTime);
      ch.forEach((m, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = i === 0 ? "triangle" : "sine"; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
        const v = i === 0 ? 0.05 : 0.022;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.35);
        g.gain.setValueAtTime(v, Math.max(t + 0.36, t1)); g.gain.linearRampToValueAtTime(0.0001, t1 + 0.7);
        o.connect(g); g.connect(this.out); o.start(t); o.stop(t1 + 0.8);
      });
    },
    play(midi, when, vol) {
      const c = A.ctx, src = c.createBufferSource(), g = c.createGain(), t = Math.max(when, c.currentTime);
      src.buffer = this.pluck(midi);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.025);   // soft attack, no sharp click
      src.connect(g); g.connect(this.out); src.start(t);
    },
  };
  // any first tap anywhere (also when jumping straight to a scene) unlocks audio + starts the music
  addEventListener("pointerdown", () => A.init(), { once: true });

  /* ---------------- confetti / sparkles ---------------- */
  const fx = $("#fx"), g = fx.getContext("2d");
  let parts = [], running = false, dpr = 1;
  function sizeFx() { dpr = Math.min(2, devicePixelRatio || 1); fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
  addEventListener("resize", sizeFx); sizeFx();
  const PAL = ["#c8333d", "#3f5fa8", "#efc94c", "#7fb069", "#f0a7b6", "#ffffff", "#2b2622"];
  function spawn(p) { parts.push(p); if (!running) { running = true; requestAnimationFrame(tick); } }
  function burst(x, y, o = {}) {
    const cols = o.colors || PAL, n = o.n || 80;
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.spread ?? Math.PI * 2);
      const sp = (o.speed || 8) * rand(0.35, 1.2);
      spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.gravity ?? 0.22, life: (o.life || 110) * rand(0.7, 1.2), age: 0,
        size: (o.size || 8) * rand(0.5, 1.2), rot: rand(0, 6), vr: rand(-0.3, 0.3), color: cols[i % cols.length],
        shape: o.shape || (Math.random() < 0.6 ? "rect" : "dot"), drag: o.drag ?? 0.975 });
    }
  }
  function rain(n = 150, colors = PAL) {
    for (let i = 0; i < n; i++)
      spawn({ x: rand(0, innerWidth), y: rand(-innerHeight * 0.7, -10), vx: rand(-1, 1), vy: rand(2, 4.5), g: 0.02, life: 420, age: 0,
        size: rand(6, 12), rot: rand(0, 6), vr: rand(-0.15, 0.15), color: colors[i % colors.length], shape: "rect", drag: 0.996, sway: rand(0, 60) });
  }
  function starPath(s) {
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      g.lineTo(Math.cos(a + Math.PI / 4) * s * 0.22, Math.sin(a + Math.PI / 4) * s * 0.22);
    }
    g.closePath(); g.fill();
  }
  function tick() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => p.age < p.life && p.y < innerHeight + 40);
    for (const p of parts) {
      p.age++; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g;
      p.x += p.vx + (p.sway != null ? Math.sin((p.age + p.sway) / 16) * 0.9 : 0); p.y += p.vy; p.rot += p.vr;
      g.globalAlpha = clamp((p.life - p.age) / 30, 0, 1);
      g.fillStyle = p.color;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
      if (p.shape === "rect") g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.shape === "star") starPath(p.size);
      else if (p.shape === "heart") { g.font = `${p.size * 2}px serif`; g.fillText("♥", -p.size / 2, p.size / 2); }
      else { g.beginPath(); g.arc(0, 0, p.size / 3, 0, 7); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(tick);
    else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  }
  const sparkle = (x, y, n = 70) => burst(x, y, { n, colors: ["#ffe08a", "#fff3c4", "#ffd15c", "#ffffff"], shape: "star", speed: 6, gravity: 0.04, size: 9, life: 110, drag: 0.95 });

  /* ---------------- hint hand ---------------- */
  const hintEl = $("#hint");
  let hintT = null;
  const hint = (el) => { hintT = el; hintEl.classList.add("on"); };
  const unhint = () => { hintT = null; hintEl.classList.remove("on"); };
  (function loop() {
    if (hintT) {
      if (!hintT.isConnected) unhint();
      else { const [x, y] = center(hintT); hintEl.style.transform = `translate(${x}px, ${y}px)`; }
    }
    requestAnimationFrame(loop);
  })();

  /* ---------------- next button ---------------- */
  const nextBtn = $("#next");
  function showNext(label, fn) {
    nextBtn.querySelector("span").textContent = label || "next";
    nextBtn.classList.remove("hidden");
    nextBtn.onclick = () => { sfx.tap(); hideNext(); (fn || (() => go(idx + 1)))(); };
  }
  function hideNext() { nextBtn.classList.add("hidden"); nextBtn.onclick = null; }

  /* ---------------- handwriting ---------------- */
  async function write(box, lines, { speed = 42, gap = 200, append = false } = {}) {
    if (!append) box.replaceChildren();
    for (const line of [].concat(lines)) {
      const s = h("span", { class: "ink-line" }, line);
      box.append(s);
      const dur = Math.min(2600, Math.max(450, [...line].length * speed));
      s.animate(
        [{ clipPath: "inset(-30% 100% -30% -3%)", opacity: 0.4 }, { clipPath: "inset(-30% -3% -30% -3%)", opacity: 1 }],
        { duration: dur, easing: "cubic-bezier(.35,.1,.35,1)", fill: "both" }
      );
      await sleep(dur + gap);
    }
  }

  /* ---------------- pointer drag helper ---------------- */
  function drag(el, { start, move, end }) {
    let sx = 0, sy = 0, on = false, id = null, moved = false;
    el.style.touchAction = el.style.touchAction || "none";
    el.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      on = true; moved = false; id = e.pointerId; sx = e.clientX; sy = e.clientY;
      try { el.setPointerCapture(id); } catch (_) {}
      start && start(e);
      e.preventDefault();
    });
    el.addEventListener("pointermove", (e) => {
      if (!on || e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 6) moved = true;
      move && move(dx, dy, e);
    });
    const up = (e) => {
      if (!on || e.pointerId !== id) return;
      on = false;
      end && end(e.clientX - sx, e.clientY - sy, e, moved, e.type === "pointercancel");
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  /* ---------------- shared art ---------------- */
  function bunting() {
    const cols = ["#c8333d", "#efc94c", "#3f5fa8", "#7fb069", "#2b2622", "#f0a7b6"];
    const n = 24, w = 1000 / n, yf = (x) => 4 + 70 * (x / 1000) * (1 - x / 1000);
    let f = "";
    for (let i = 0; i < n; i++) {
      const x1 = i * w + 5, x2 = x1 + w - 10;
      f += `<path d="M${x1} ${yf(x1)} L${x2} ${yf(x2)} L${(x1 + x2) / 2} ${(yf(x1) + yf(x2)) / 2 + 26}Z" fill="${cols[i % cols.length]}" opacity=".88"/>`;
    }
    return sv(`<svg class="bunting" viewBox="0 0 1000 60" preserveAspectRatio="none"><path d="M0 4 Q500 74 1000 4" stroke="#6b5f52" stroke-width="1.2" fill="none"/>${f}</svg>`);
  }
  const flameSVG = (x, y, s = 1, cls = "flame", id = uid("fl")) => `
    <defs><radialGradient id="${id}" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd25a"/><stop offset="1" stop-color="#ff7a1a"/></radialGradient></defs>
    <g class="${cls}" transform="translate(${x} ${y}) scale(${s})"><path d="M0 -20 C7 -10 9 -4 6 2 C4 6 -4 6 -6 2 C-9 -4 -6 -10 0 -20Z" fill="url(#${id})"/></g>`;

  function cakeSVG() {
    const drip = (x0, x1, y, step, dmin, dmax) => {
      let p = "";
      for (let x = x1; x > x0 + 0.1; x -= step) { const d = rand(dmin, dmax); p += ` C${x - step * 0.12} ${y + d} ${x - step * 0.88} ${y + d} ${x - step} ${y}`; }
      return p;
    };
    const name = [...(C.her || "")].map((ch, i) => `<tspan fill="${["#c8333d", "#3f5fa8", "#d89a1e", "#5e9a4a"][i % 4]}">${esc(ch)}</tspan>`).join("");
    const candles = [120, 150, 180].map((x, i) => {
      const id = uid("st");
      return `<defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="8" fill="#fdf6ec"/><rect width="4" height="8" fill="${["#f0a7b6", "#8fb3e8", "#efc94c"][i]}"/></pattern></defs>
        <rect x="${x - 4}" y="46" width="8" height="34" rx="2" fill="url(#${id})"/>
        <line x1="${x}" y1="46" x2="${x}" y2="40" stroke="#333" stroke-width="1.4"/>
        <circle class="glow" cx="${x}" cy="30" r="14" fill="#ffd46b" opacity=".25"/>
        ${flameSVG(x, 40)}
        <path class="smoke" d="M${x} 38 c-5 -6 5 -10 0 -16 c-5 -6 5 -10 0 -16" stroke="#9a948e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    }).join("");
    return sv(`<svg class="cake-svg" viewBox="0 0 300 270" aria-label="birthday cake">
      <ellipse cx="150" cy="252" rx="140" ry="15" fill="rgba(60,40,20,.12)"/>
      <ellipse cx="150" cy="244" rx="132" ry="13" fill="#fdfbf6" stroke="#dcd2c2"/>
      <path d="M40 146 V232 Q150 252 260 232 V146Z" fill="#f7e5d1"/>
      <path d="M40 146 Q40 138 48 138 H252 Q260 138 260 146 V158 ${drip(40, 260, 158, 22, 4, 20)} Z" fill="#f2a7b6"/>
      <text x="150" y="212" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="40">${name}</text>
      ${[60, 90, 210, 240].map((x) => `<circle cx="${x}" cy="141" r="5" fill="#c8333d"/>`).join("")}
      <path d="M78 86 V138 H222 V86Z" fill="#fbefe3"/>
      <path d="M78 90 Q78 80 88 80 H212 Q222 80 222 90 V96 ${drip(78, 222, 96, 16, 3, 13)} Z" fill="#fffdf8" stroke="#eee3d4"/>
      ${[95, 125, 175, 205].map((x) => `<circle cx="${x}" cy="118" r="3" fill="#7fb069"/>`).join("")}
      ${candles}
    </svg>`);
  }

  function hatSVG(color = "#6fae45", dot = "#f4e36a") {
    const id = uid("hc");
    return `<svg viewBox="0 0 100 120"><defs><clipPath id="${id}"><path d="M50 10 L92 108 Q50 122 8 108Z"/></clipPath></defs>
      <g clip-path="url(#${id})"><rect width="100" height="120" fill="${color}"/>
      ${[[40, 40], [62, 58], [34, 74], [58, 92], [80, 96], [22, 100], [50, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${dot}"/>`).join("")}</g>
      <path d="M8 108 Q50 122 92 108" stroke="#fff" stroke-width="5" fill="none"/>
      <circle cx="50" cy="10" r="10" fill="#fff4c9"/></svg>`;
  }
  // pos = [x%, y%, width%, rotation] on the polaroid — defaults sit on a face-centred photo
  const STICKERS = {
    catEars: {
      svg: `<svg viewBox="0 0 120 50"><path d="M10 46 Q60 20 110 46" stroke="#2b2622" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M22 40 L30 4 L52 30Z" fill="#2b2622"/><path d="M29 33 L32 14 L44 30Z" fill="#f4a3b8"/><path d="M98 40 L90 4 L68 30Z" fill="#2b2622"/><path d="M91 33 L88 14 L76 30Z" fill="#f4a3b8"/></svg>`,
      pos: [50, 13, 46, 0],
    },
    bunnyEars: {
      svg: `<svg viewBox="0 0 100 84"><g transform="rotate(-12 34 34)"><ellipse cx="34" cy="34" rx="12" ry="31" fill="#fff" stroke="#e3d3d3" stroke-width="2"/><ellipse cx="34" cy="37" rx="5" ry="20" fill="#f7b6c6"/></g><g transform="rotate(12 66 34)"><ellipse cx="66" cy="34" rx="12" ry="31" fill="#fff" stroke="#e3d3d3" stroke-width="2"/><ellipse cx="66" cy="37" rx="5" ry="20" fill="#f7b6c6"/></g><path d="M10 80 Q50 60 90 80" stroke="#f39bb3" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`,
      pos: [50, 9, 40, 0],
    },
    hat: { svg: hatSVG(), pos: [60, 10, 20, 14] },
    shades: {
      svg: `<svg viewBox="0 0 120 50"><path d="M4 10 H116" stroke="#111" stroke-width="5"/><path d="M8 10 H54 V22 Q54 42 32 42 Q8 42 8 22Z" fill="#111"/><path d="M66 10 H112 V22 Q112 42 90 42 Q66 42 66 22Z" fill="#111"/><path d="M14 16 L26 16 M72 16 L84 16" stroke="#fff" stroke-width="3" opacity=".7"/></svg>`,
      pos: [50, 33, 40, 0],
    },
    cig: {
      svg: `<svg viewBox="0 -16 124 40"><path d="M12 8 C4 0 16 -4 8 -12" stroke="#bdb7b0" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/><rect x="16" y="10" width="80" height="10" rx="2" fill="#fafafa" stroke="#d9d4cd"/><rect x="96" y="10" width="22" height="10" rx="2" fill="#e8a55a"/><rect x="9" y="10" width="9" height="10" rx="2" fill="#ff6a3d"/><rect x="9" y="10" width="4" height="10" rx="1" fill="#6b6662"/></svg>`,
      pos: [62, 47, 22, 12],
    },
    kitty: {
      svg: `<svg viewBox="0 0 100 90"><path d="M14 30 L18 4 L38 20 Q50 16 62 20 L82 4 L86 30 Q96 70 50 84 Q4 70 14 30Z" fill="#f3b562" stroke="#2b2622" stroke-width="3" stroke-linejoin="round"/><path d="M22 24 L22 12 L32 20Z M78 24 L78 12 L68 20Z" fill="#f4a3b8"/><circle cx="36" cy="46" r="5.5" fill="#2b2622"/><circle cx="64" cy="46" r="5.5" fill="#2b2622"/><circle cx="38" cy="44" r="1.6" fill="#fff"/><circle cx="66" cy="44" r="1.6" fill="#fff"/><path d="M46 57 L54 57 L50 62Z" fill="#e86b7f"/><path d="M50 62 Q45 69 40 65 M50 62 Q55 69 60 65" stroke="#2b2622" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M6 54 L28 56 M8 64 L28 61 M94 54 L72 56 M92 64 L72 61" stroke="#2b2622" stroke-width="2" stroke-linecap="round"/></svg>`,
      pos: [84, 72, 20, -10],
    },
  };

  const PS5_SVG = `<svg viewBox="0 0 220 230">
    <ellipse cx="96" cy="222" rx="70" ry="7" fill="rgba(0,0,0,.18)"/>
    <path d="M58 8 C44 70 42 160 52 214 L74 214 L76 8Z" fill="#fbfbf9" stroke="#d6d6d2" stroke-width="2"/>
    <path d="M134 8 C148 70 150 160 140 214 L118 214 L116 8Z" fill="#fbfbf9" stroke="#d6d6d2" stroke-width="2"/>
    <rect x="74" y="12" width="44" height="204" rx="5" fill="#16181d"/>
    <rect x="80" y="20" width="3" height="186" rx="1.5" fill="#5aa9ff" opacity=".85"/>
    <rect x="109" y="20" width="3" height="186" rx="1.5" fill="#5aa9ff" opacity=".85"/>
    <path d="M62 30 C58 80 57 150 62 200" stroke="#ececE8" stroke-width="3" fill="none"/>
    <g transform="translate(136 150) rotate(-8)">
      <path d="M6 22 C0 52 8 64 18 62 C26 60 28 46 34 40 H52 C58 46 60 60 68 62 C78 64 86 52 80 22 C78 10 70 4 60 6 H26 C16 4 8 10 6 22Z" fill="#fbfbf9" stroke="#cfcfcb" stroke-width="2"/>
      <path d="M28 6 H58 L56 24 H30Z" fill="#16181d"/>
      <circle cx="22" cy="24" r="6" fill="#16181d"/><circle cx="64" cy="24" r="6" fill="#16181d"/>
      <circle cx="32" cy="38" r="5" fill="#2a2d33"/><circle cx="54" cy="38" r="5" fill="#2a2d33"/>
    </g>
  </svg>`;

  /* ---------------- scene engine ---------------- */
  const stage = $("#stage");
  let idx = -1, cur = null;
  function makeCtx(el) {
    const ctx = {
      el, alive: true, exitClass: "leaving", cleanups: [],
      async wait(ms) { await sleep(ms); if (!ctx.alive) throw ABORT; },
      async write(box, lines, o) { await write(box, lines, o); if (!ctx.alive) throw ABORT; },
      tap(target, hintTarget = target, { sound = true } = {}) {
        return new Promise((res) => {
          if (hintTarget) hint(hintTarget);
          const f = (e) => {
            if (!ctx.alive) return;
            target.removeEventListener("click", f);
            unhint(); if (sound) sfx.tap(); res(e);
          };
          target.addEventListener("click", f);
          ctx.cleanups.push(() => target.removeEventListener("click", f));
        });
      },
      on(target, type, fn, opt) { target.addEventListener(type, fn, opt); ctx.cleanups.push(() => target.removeEventListener(type, fn, opt)); },
    };
    return ctx;
  }
  function go(i) {
    i = clamp(i, 0, SCENES.length - 1);
    hideNext(); unhint();
    const prev = cur;
    if (prev) {
      prev.ctx.alive = false;
      prev.ctx.cleanups.forEach((f) => { try { f(); } catch (_) {} });
      prev.el.classList.add(prev.ctx.exitClass);
      setTimeout(() => prev.el.remove(), 1600);
    }
    const S = SCENES[i];
    const el = h("section", { class: "scene scene-" + S.name });
    const ctx = makeCtx(el);
    stage.prepend(el);
    cur = { el, ctx }; idx = i;
    try { history.replaceState(null, "", "#" + i); } catch (_) {}
    Promise.resolve().then(() => S.run(ctx)).catch((e) => { if (e !== ABORT) console.error(e); });
  }

  /* =========================================================
     1 · INTRO — kraft paper torn open
     ========================================================= */
  const intro = {
    name: "intro",
    async run(ctx) {
      const I = C.intro, el = ctx.el;
      const pts = [];
      for (let i = 0; i <= 44; i++) pts.push([50 + rand(-1.6, 1.6) + Math.sin(i * 0.8) * 1.1, (i / 44) * 100]);
      const poly = (side, off) => {
        const p = pts.map(([x, y]) => `${(x + off + (off ? rand(-0.25, 0.25) : 0)).toFixed(2)}% ${y.toFixed(2)}%`).join(",");
        return side === "l" ? `polygon(0% 0%, ${p}, 0% 100%)` : `polygon(100% 0%, ${p}, 100% 100%)`;
      };
      const card = () => h("div", { class: "tag-card" },
        h("div", { class: "tag-stamp" }, "No. " + (isNaN(BD) ? "♥" : fmtDate({ month: "2-digit", day: "2-digit" }))),
        h("div", { class: "tag-big" }, I.big1, h("br"), I.big2),
        h("div", { class: "tag-hand" }, I.hand),
        h("div", { class: "tag-foot" }, "for " + C.her + " · from " + C.me));
      for (const side of ["l", "r"]) {
        const edge = h("div", { class: "edge" }); edge.style.clipPath = poly(side, side === "l" ? 0.7 : -0.7);
        const clip = h("div", { class: "clip" }, card()); clip.style.clipPath = poly(side, 0);
        el.append(h("div", { class: "tear-half " + side }, edge, clip));
      }
      const ribbon = h("div", { class: "ribbon" }, h("div", { class: "band h" }), h("div", { class: "band v" }),
        sv(`<svg class="bow" viewBox="0 0 120 80"><path d="M60 40 C30 0 0 10 8 36 C14 56 40 50 60 40Z" fill="#e8a3ad" stroke="#c97884" stroke-width="2"/><path d="M60 40 C90 0 120 10 112 36 C106 56 80 50 60 40Z" fill="#e8a3ad" stroke="#c97884" stroke-width="2"/><path d="M60 40 L44 78 M60 40 L78 76" stroke="#d98591" stroke-width="9" stroke-linecap="round"/><circle cx="60" cy="40" r="9" fill="#d98591"/></svg>`));
      const cta = h("p", { class: "intro-cta" }, I.cta);
      el.append(ribbon, cta);
      const tip = $("#rotate-tip");
      tip.classList.add("on");
      ctx.cleanups.push(() => tip.classList.remove("on"));
      await ctx.tap(el, null, { sound: false });
      A.init();
      tip.classList.remove("on");
      sfx.whoosh();
      el.classList.add("untie");
      await ctx.wait(650);
      sfx.rip();
      ctx.exitClass = "torn";
      go(1);
    },
  };

  /* =========================================================
     2 · CAKE — wish, eyelids, candles, confetti
     ========================================================= */
  const cake = {
    name: "cake",
    async run(ctx) {
      const K = C.cake, el = ctx.el;
      const art = h("div", { class: "cake-art" },
        h("div", { class: "hb" }, K.title.toUpperCase()),
        h("div", { class: "digits" }, C.age),
        h("div", { class: "face" }, photo(K.photo)),
        h("div", { class: "hat", html: hatSVG("#3f5fa8", "#fff") }),
        cakeSVG());
      const say = h("div", { class: "say" });
      const note = h("div", { class: "note", style: "opacity:0;transition:opacity 1.2s" }, K.note);
      el.append(bunting(), h("div", { class: "layout" }, art, say), note);
      const lids = $("#lids");
      ctx.cleanups.push(() => lids.classList.remove("closed"));

      await ctx.wait(900);
      note.style.opacity = 1;
      await ctx.write(say, K.wish);
      await ctx.tap(el, art.querySelector(".face"));
      lids.querySelector(".lid-text").textContent = K.wishing;
      lids.classList.add("closed");
      await ctx.wait(4200);
      lids.classList.remove("closed");
      await ctx.wait(1200);

      await ctx.write(say, K.blow);
      const svgEl = art.querySelector(".cake-svg");
      await ctx.tap(svgEl, svgEl.querySelector(".flame"));
      sfx.blow();
      const flames = [...svgEl.querySelectorAll(".flame")], glows = svgEl.querySelectorAll(".glow"), smokes = svgEl.querySelectorAll(".smoke");
      for (let i = 0; i < flames.length; i++) {
        flames[i].classList.add("out"); glows[i].style.opacity = 0; smokes[i].classList.add("go");
        await ctx.wait(160);
      }
      await ctx.wait(450);
      sfx.chime();
      const [cx, cy] = center(svgEl);
      burst(cx, cy - 40, { n: 120, speed: 12 });
      rain(160);
      await ctx.wait(1300);
      await ctx.write(say, K.after, { gap: 350 });
      await ctx.wait(1200);
      const again = h("button", { class: "btn-ink replay", type: "button", style: "opacity:0;transition:opacity 1s" }, K.replay || "↺ play it again");
      say.append(again);
      requestAnimationFrame(() => (again.style.opacity = 1));
      again.onclick = () => { sfx.tap(); go(1); };
      rain(120, ["#f0a7b6", "#efc94c", "#ffffff", "#c8333d"]);
    },
  };

  /* =========================================================
     3 · CAMERA — shutter, eject, develop, stickers
     ========================================================= */
  const camera = {
    name: "camera",
    async run(ctx) {
      const K = C.camera, el = ctx.el;
      const prompt = h("div", { class: "say prompt" });
      const cam = sv(`<svg class="camera" viewBox="0 0 300 260" aria-label="instant camera">
        <rect x="10" y="40" width="280" height="206" rx="24" fill="#2f2c2a"/>
        <path d="M10 64 Q10 40 34 40 H266 Q290 40 290 64 V112 H10Z" fill="#45413d"/>
        <rect x="10" y="112" width="280" height="9" fill="#c8333d"/>
        <rect x="10" y="121" width="280" height="5" fill="#efc94c"/>
        <rect x="30" y="56" width="46" height="34" rx="7" fill="#111"/><rect x="36" y="62" width="16" height="10" rx="3" fill="#333"/>
        <rect x="196" y="54" width="76" height="40" rx="8" fill="#dcd8d2"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${204 + i * 12}" y1="58" x2="${204 + i * 12}" y2="90" stroke="#bfb9b1" stroke-width="2"/>`).join("")}
        <circle cx="140" cy="168" r="64" fill="#1b1918"/><circle cx="140" cy="168" r="54" fill="#34302d" stroke="#57514c" stroke-width="3"/>
        <circle cx="140" cy="168" r="38" fill="#0b0b0c"/><circle cx="140" cy="168" r="24" fill="#22303f"/>
        <ellipse cx="130" cy="156" rx="9" ry="6" fill="#fff" opacity=".55"/><circle cx="152" cy="180" r="3" fill="#fff" opacity=".35"/>
        <g class="shutter"><circle cx="250" cy="176" r="22" fill="#2a2624"/><circle cx="250" cy="176" r="15" fill="#e0414b"/><circle cx="245" cy="171" r="4" fill="#fff" opacity=".5"/></g>
        <text x="236" y="228" font-family="Special Elite, monospace" font-size="12" fill="#a59d93" text-anchor="middle">INSTANT ♥</text>
        <rect class="slot" x="70" y="238" width="140" height="6" rx="3" fill="#0b0a0a"/>
      </svg>`);
      const printArea = h("div", { class: "print-area" });
      const tray = h("div", { class: "stickers hidden" });
      const done = h("div", { class: "say done small" });
      el.append(bunting(), prompt, cam, printArea, tray, done);

      await ctx.wait(700);
      await ctx.write(prompt, K.prompt);
      const shutter = cam.querySelector(".shutter");
      await ctx.tap(shutter);
      sfx.shutter();
      const flash = $("#flash"); flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
      cam.classList.remove("shake"); void cam.getBoundingClientRect(); cam.classList.add("shake");

      const pol = polaroid(K.photo);
      printArea.append(pol);
      const slot = cam.querySelector(".slot").getBoundingClientRect();
      pol.style.transform = "none";
      const pr = pol.getBoundingClientRect();
      pol.style.transform = "";
      const s = slot.width / pr.width;
      const dx = slot.left + slot.width / 2 - (pr.left + pr.width / 2);
      const dy0 = slot.top - pr.top - (pr.height * (1 - s)) / 2 - pr.height * s;
      const dy1 = dy0 + pr.height * s;
      await ctx.wait(350);
      sfx.whoosh();
      await pol.animate([
        { transform: `translate(${dx}px, ${dy0}px) scale(${s})`, clipPath: "inset(100% 0 0 0)" },
        { transform: `translate(${dx}px, ${dy1}px) scale(${s})`, clipPath: "inset(0 0 0 0)", offset: 0.55 },
        { transform: `translate(${dx}px, ${dy1 + 10}px) scale(${s}) rotate(3deg)`, clipPath: "inset(0 0 0 0)", offset: 0.68 },
        { transform: "rotate(-4deg)", clipPath: "inset(0 0 0 0)" },
      ], { duration: 2600, easing: "cubic-bezier(.4,0,.2,1)" }).finished.catch(() => {});
      if (!ctx.alive) throw ABORT;
      pol.querySelector(".ph").classList.add("develop");
      await ctx.wait(2400);
      await ctx.write(prompt, K.dress);

      let placed = 0, announced = false;
      const place = (key, xPct, yPct) => {
        const st = STICKERS[key];
        const p = h("div", { class: "placed", html: st.svg });
        p.style.left = xPct + "%"; p.style.top = yPct + "%"; p.style.width = st.pos[2] + "%";
        p.style.transform = `translate(-50%, -50%) rotate(${st.pos[3]}deg)`;
        pol.append(p);
        p.animate([{ transform: `translate(-50%, -50%) rotate(${st.pos[3]}deg) scale(1.6)`, opacity: 0 }, { transform: `translate(-50%, -50%) rotate(${st.pos[3]}deg) scale(1)`, opacity: 1 }], { duration: 380, easing: "cubic-bezier(.3,1.6,.5,1)" });
        sfx.pop();
        let ox, oy, pw, ph;
        drag(p, {
          start() { ox = parseFloat(p.style.left); oy = parseFloat(p.style.top); const r = pol.getBoundingClientRect(); pw = r.width; ph = r.height; },
          move(ddx, ddy) { p.style.left = clamp(ox + (ddx / pw) * 100, 0, 100) + "%"; p.style.top = clamp(oy + (ddy / ph) * 100, 0, 100) + "%"; },
        });
        placed++;
        if (!announced) {
          announced = true;
          setTimeout(() => {
            if (!ctx.alive) return;
            write(done, K.done);
            showNext(K.next);
          }, 900);
        }
      };
      for (const key of Object.keys(STICKERS)) {
        const st = h("div", { class: "sticker", html: STICKERS[key].svg, title: key });
        tray.append(st);
        let ghost = null;
        drag(st, {
          start(e) {
            ghost = h("div", { class: "dragging-ghost", html: STICKERS[key].svg });
            ghost.style.width = st.getBoundingClientRect().width * 1.2 + "px";
            ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px";
            document.body.append(ghost);
            st.style.opacity = 0.3;
          },
          move(ddx, ddy, e) { ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px"; },
          end(ddx, ddy, e, moved) {
            st.style.opacity = 1;
            ghost && ghost.remove(); ghost = null;
            if (!ctx.alive) return;
            const r = pol.getBoundingClientRect();
            if (!moved) place(key, STICKERS[key].pos[0], STICKERS[key].pos[1]);
            else if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom)
              place(key, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
          },
        });
      }
      ctx.cleanups.push(() => document.querySelectorAll(".dragging-ghost").forEach((n) => n.remove()));
      tray.classList.remove("hidden");
      state.polaroid = pol;
      hint(tray.firstChild);
      await new Promise((r) => { const iv = setInterval(() => { if (placed || !ctx.alive) { clearInterval(iv); r(); } }, 200); });
      unhint();
    },
  };

  /* =========================================================
     4 · TOAST — clink glasses
     ========================================================= */
  function glassSVG() {
    const id = uid("cl");
    const bubbles = Array.from({ length: 7 }, () => `<circle class="bubble" cx="${rand(36, 64)}" cy="${rand(60, 80)}" r="${rand(1, 2.4)}" fill="#fff8d8" style="animation-delay:${rand(0, 2.4).toFixed(2)}s"/>`).join("");
    return `<svg viewBox="0 0 100 170"><defs><clipPath id="${id}"><path d="M26 30 Q24 72 50 88 Q76 72 74 30Z"/></clipPath></defs>
      <path d="M24 8 Q20 72 50 90 Q80 72 76 8Z" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.75)" stroke-width="2"/>
      <g clip-path="url(#${id})"><rect x="0" y="30" width="100" height="70" fill="#f1c35e" opacity=".9"/><rect x="0" y="28" width="100" height="6" fill="#fff6d6" opacity=".9"/>${bubbles}</g>
      <path d="M32 14 Q30 50 40 72" stroke="#fff" stroke-width="3" opacity=".45" fill="none" stroke-linecap="round"/>
      <path d="M50 90 V150" stroke="rgba(255,255,255,.8)" stroke-width="4"/><ellipse cx="50" cy="153" rx="24" ry="6" fill="rgba(255,255,255,.3)" stroke="rgba(255,255,255,.8)" stroke-width="2"/></svg>`;
  }
  const toast = {
    name: "toast",
    async run(ctx) {
      const K = C.toast, el = ctx.el;
      const hero = h("div", { class: "hero" });
      const src = polaroid(K.photo);
      src.style.transform = ""; src.querySelectorAll(".develop").forEach((n) => n.classList.remove("develop"));
      hero.append(src);
      const gl = h("div", { class: "glass l", html: glassSVG() });
      const gr = h("div", { class: "glass r", html: glassSVG() });
      const prompt = h("div", { class: "say small prompt" });
      const serif = h("div", { class: "serif" });
      const line2 = h("div", { class: "say" });
      el.append(h("div", { class: "glow" }), hero, gl, gr, prompt, h("div", { class: "toast-text" }, serif, line2));

      await ctx.wait(900);
      await ctx.write(prompt, K.prompt);
      hint(gr);
      await new Promise((res) => {
        drag(gr, {
          start() { gr.style.transition = "none"; unhint(); },
          move(dx, dy) { gr.style.transform = `translate(${dx}px, ${dy}px) rotate(${clamp(dx / 12, -18, 4)}deg)`; },
          end(dx, dy, e, moved) {
            gr.style.transition = "";
            const [ax, ay] = center(gl), [bx, by] = center(gr);
            if (!moved || Math.hypot(ax - bx, ay - by) < gl.offsetWidth * 1.4) res();
            else { gr.style.transform = ""; hint(gr); }
          },
        });
      });
      if (!ctx.alive) throw ABORT;
      gr.style.transition = "none";
      const keep = gr.style.transform; gr.style.transform = "";
      const base = gr.getBoundingClientRect(), rl = gl.getBoundingClientRect();
      gr.style.transform = keep; void gr.offsetWidth; gr.style.transition = "";
      const tx = rl.left + rl.width * 1.3 - base.left;
      gr.style.transform = `translate(${tx}px, ${rl.top - base.top}px) rotate(-14deg)`;
      gl.style.transform = "rotate(14deg)";
      prompt.style.transition = "opacity .6s"; prompt.style.opacity = 0;
      await ctx.wait(420);
      sfx.clink();
      const top = gl.getBoundingClientRect();
      sparkle(top.left + top.width * 1.05, top.top + top.height * 0.06, 110);
      await ctx.wait(700);
      serif.textContent = K.line1;
      serif.animate([{ opacity: 0, transform: "translateY(10px)", filter: "blur(6px)" }, { opacity: 1, transform: "none", filter: "none" }], { duration: 1400, fill: "both" });
      await ctx.wait(1000);
      await ctx.write(line2, K.line2);
      gl.style.transform = ""; gr.style.transform = "";
      showNext(K.next);
    },
  };

  /* =========================================================
     5 · FILM — pull the roll out, develop frames
     ========================================================= */
  const film = {
    name: "film",
    async run(ctx) {
      const F = C.film, el = ctx.el;
      const title = h("div", { class: "say title" });
      const can = sv(`<svg class="canister" viewBox="0 0 120 180">
        <rect x="18" y="2" width="44" height="14" rx="3" fill="#3a3633"/><rect x="8" y="14" width="96" height="14" rx="4" fill="#2b2826"/>
        <rect x="10" y="26" width="92" height="132" rx="6" fill="#e7b93f"/>
        <rect x="10" y="60" width="92" height="40" fill="#c8333d"/>
        <text x="56" y="56" text-anchor="middle" font-family="Bagel Fat One, sans-serif" font-size="24" fill="#2b2622">${esc(C.age)}</text>
        <text x="56" y="86" text-anchor="middle" font-family="Special Elite, monospace" font-size="13" fill="#fff">OUR DAYS</text>
        <text x="56" y="128" text-anchor="middle" font-family="Special Elite, monospace" font-size="9" fill="#2b2622">EXP · ISO ♥</text>
        <rect x="8" y="156" width="96" height="14" rx="4" fill="#2b2826"/>
        <rect x="98" y="56" width="16" height="72" rx="2" fill="#141211"/>
        <rect x="10" y="26" width="16" height="132" fill="#fff" opacity=".18"/></svg>`);
      const strip = h("div", { class: "strip" });
      const vp = h("div", { class: "strip-vp" }, strip);
      const pullHint = h("div", { class: "pull-hint" }, F.hint);
      vp.append(pullHint);
      const cap = h("div", { class: "film-cap" });
      el.append(bunting(), title, h("div", { class: "film-row" }, can, vp), cap);

      // story order: frames come out of the canister one by one, oldest first, the empty frame last.
      // The strip slides right out of the canister, so the first frame out sits at the strip's right end.
      const mkFrame = (f) => {
        const fr = h("div", { class: "frame" }, photo(f));
        if (f.date) fr.append(h("span", { class: "fdate" }, f.date));
        fr.dataset.cap = f.caption || "";
        return fr;
      };
      const seq = [...F.frames.map(mkFrame), h("div", { class: "frame empty", "data-cap": F.emptyCaption }, "?")];
      const leader = h("div", { class: "leader" });
      strip.append(...[...seq].reverse(), leader);
      ctx.cleanups.push(() => { strip.querySelectorAll("video").forEach((v) => v.pause()); Music.setDuck(false); });

      let shown = 0, capTok = 0;
      const showCap = (txt) => {
        const tok = ++capTok;
        cap.style.transition = "opacity .25s"; cap.style.opacity = 0;
        setTimeout(() => { if (tok !== capTok) return; cap.textContent = txt; cap.style.transition = "opacity .9s"; cap.style.opacity = 1; }, 260);
      };
      const develop = (fr) => {
        fr.classList.add("open"); sfx.pop();
        const v = fr.querySelector("video"); if (v) v.play().catch(() => {});
        showCap(fr.dataset.cap);
      };

      let maxP = 0, p = 0, p0 = 0, lastTick = 0, lock = false, finished = false;
      const need = (k) => maxP - seq[k].offsetLeft + 6;          // pull distance until frame k is fully out
      const measure = () => { maxP = Math.max(0, strip.scrollWidth - leader.offsetWidth - 8); };
      const limit = () => (shown < seq.length ? need(shown) : maxP);
      const setP = (v) => {
        p = clamp(v, 0, Math.min(maxP, limit()));
        strip.style.transform = `translateX(${p - maxP}px)`;
        pullHint.style.left = p + leader.offsetWidth + 20 + "px";
        if (Math.abs(p - lastTick) > 30) { sfx.tick(); lastTick = p; }
        if (!lock && shown < seq.length && p >= need(shown) - 1) reveal();
      };
      const reveal = async () => {
        lock = true;
        const fr = seq[shown++];
        develop(fr);
        if (shown === 1) { pullHint.style.opacity = 0; }
        if (shown === seq.length) {
          finished = true;
          await ctx.wait(2600);
          await ctx.write(title, F.done);
          showNext(F.next);
          return;
        }
        await ctx.wait(900);
        lock = false;
        if (!hintT) setTimeout(() => ctx.alive && !lock && shown < seq.length && p < need(shown) - 1 && hint(vp), 5000);
      };
      // roll the film into the canister before anything is painted, so it never flashes fully out
      strip.style.visibility = "hidden";
      measure(); setP(0);
      requestAnimationFrame(() => { measure(); setP(0); strip.style.visibility = ""; });
      ctx.on(window, "resize", () => { measure(); setP(p); });
      await ctx.wait(600);
      await ctx.write(title, F.title);
      hint(pullHint);
      const pullOne = () => {
        if (lock || finished) return;
        unhint();
        strip.style.transition = "transform .8s cubic-bezier(.25,.8,.3,1)";
        const target = need(shown);
        const t0 = p; let k = 0;
        // animate p so reveal() fires at the end
        const step = () => { k = Math.min(1, k + 0.08); const e = 1 - Math.pow(1 - k, 3); p = t0 + (target - t0) * e; strip.style.transform = `translateX(${p - maxP}px)`; if (k < 1) requestAnimationFrame(step); else { strip.style.transition = "none"; setP(target); } };
        sfx.whoosh(); requestAnimationFrame(step);
      };
      drag(vp, {
        start() { p0 = p; strip.style.transition = "none"; },
        move(dx) { if (!lock && !finished && dx > 0) { unhint(); setP(p0 + dx * 1.1); } },
        end(dx, dy, e, moved, cancelled) {
          if (moved || cancelled) return;
          const fr = document.elementFromPoint(e.clientX, e.clientY)?.closest(".frame");
          const v = fr && fr.classList.contains("open") && fr.querySelector("video");
          if (v) {   // tap an open video frame → sound on/off
            const on = v.muted;
            strip.querySelectorAll("video").forEach((o) => { o.muted = true; o.closest(".frame").classList.remove("sound"); });
            v.muted = !on; fr.classList.toggle("sound", on);
            Music.setDuck(on);
            if (on) { v.currentTime = 0; v.play().catch(() => {}); }
            return;
          }
          if (fr && fr.classList.contains("open")) { showCap(fr.dataset.cap); return; }
          pullOne();
        },
      });
    },
  };

  /* =========================================================
     6 · MAP — fly between places, memo cards, boarding pass, heart
     ========================================================= */
  const map = {
    name: "map",
    async run(ctx) {
      const M = C.map, P = M.places, el = ctx.el;
      const svgEl = document.createElementNS(NS, "svg"); svgEl.setAttribute("class", "world");
      const chip = h("div", { class: "chip" }, "…");
      const compass = sv(`<svg class="compass" viewBox="0 0 100 100"><g fill="none" stroke="#e9dcc0" stroke-width="1"><circle cx="50" cy="50" r="40"/><circle cx="50" cy="50" r="34" stroke-dasharray="2 3"/></g>
        <path d="M50 4 L56 50 L50 96 L44 50Z" fill="#e9dcc0"/><path d="M4 50 L50 44 L96 50 L50 56Z" fill="#cdbf9f"/><path d="M50 4 L56 50 L50 50Z" fill="#c8333d"/>
        <text x="50" y="0" text-anchor="middle" font-family="Special Elite" font-size="10" fill="#e9dcc0">N</text></svg>`);
      const plane = sv(`<svg class="plane" viewBox="0 0 100 66"><path d="M8 33 Q8 27 18 27 H72 Q94 27 96 33 Q94 39 72 39 H18 Q8 39 8 33Z" fill="#f5ecd9" stroke="#8e7a5a" stroke-width="1.5"/>
        <path d="M44 27 L30 2 H40 L64 27Z M44 39 L30 64 H40 L64 39Z" fill="#e8dcc4" stroke="#8e7a5a" stroke-width="1.5"/><path d="M12 27 L4 14 H11 L22 27Z" fill="#c8333d"/>
        <path d="M18 33 H80" stroke="#c8333d" stroke-width="3"/>${[60, 68, 76].map((x) => `<circle cx="${x}" cy="31" r="1.8" fill="#4a6a8a"/>`).join("")}</svg>`);
      const note = h("div", { class: "say map-note" });
      el.append(svgEl, h("div", { class: "vignette" }), bunting(), chip, compass, plane, note);

      for (let t = 0; t < 40 && !(window.d3 && window.topojson); t++) await ctx.wait(100);
      let land = null;
      if (window.d3 && window.topojson) {
        try {
          const w = await (await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json")).json();
          land = topojson.feature(w, w.objects.countries);
        } catch (_) { /* offline: draw ocean + pins only */ }
      }
      if (!ctx.alive) return;

      let proj, at = 0;
      const flown = [];
      const routeD = (i, j, t = 1) => {
        const a = proj([P[i].lon, P[i].lat]), b = proj([P[j].lon, P[j].lat]);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
        if (ny > 0) { nx = -nx; ny = -ny; }
        const c = [(a[0] + b[0]) / 2 + nx * L * 0.32, (a[1] + b[1]) / 2 + ny * L * 0.32];
        const q = (u) => [(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]];
        const pts = [];
        for (let k = 0; k <= 60; k++) pts.push(q((k / 60) * t));
        return { d: "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L"), q, L };
      };
      const placePlane = (x, y, ang = -0.2, s = 1) => {
        const flip = Math.abs(ang) > Math.PI / 2 ? -1 : 1;
        plane.style.transform = `translate(${x}px, ${y}px) rotate(${ang}rad) scale(${s}, ${s * flip})`;
      };
      let routesG;
      function layout() {
        const W = el.clientWidth, H = el.clientHeight;
        svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
        const lons = P.map((p) => p.lon), lats = P.map((p) => p.lat);
        const cx = (Math.min(...lons) + Math.max(...lons)) / 2, cy = (Math.min(...lats) + Math.max(...lats)) / 2;
        const sl = Math.max(26, (Math.max(...lons) - Math.min(...lons)) * 1.6), sa = Math.max(13, (Math.max(...lats) - Math.min(...lats)) * 1.6);
        let path = null;
        if (window.d3) {
          const box = { type: "MultiPoint", coordinates: [[cx - sl / 2, cy - sa / 2], [cx + sl / 2, cy + sa / 2], [cx - sl / 2, cy + sa / 2], [cx + sl / 2, cy - sa / 2]] };
          const pj = d3.geoNaturalEarth1().fitExtent([[W * 0.06, H * 0.16], [W * 0.94, H * 0.86]], box);
          proj = (ll) => pj(ll); path = d3.geoPath(pj);
        } else {
          const k = Math.min((W * 0.86) / sl, (H * 0.7) / sa);
          proj = ([lo, la]) => [W / 2 + (lo - cx) * k, H / 2 - (la - cy) * k];
        }
        const fs = Math.max(14, Math.min(W, H) * 0.032);
        svgEl.innerHTML = `<rect width="${W}" height="${H}" fill="#2f5765"/>
          ${path ? `<path d="${path(d3.geoGraticule10())}" fill="none" stroke="#fff" stroke-opacity=".07"/>` : ""}
          ${land ? `<path d="${path(land)}" fill="none" stroke="#a9d0cf" stroke-opacity=".22" stroke-width="8" stroke-linejoin="round"/><path d="${path(land)}" fill="#e4d5b0" stroke="#b39f74" stroke-width=".7"/>` : ""}
          <g class="routes"></g>
          ${P.map((p) => { const [x, y] = proj([p.lon, p.lat]); return `<g><circle class="pin-pulse" cx="${x}" cy="${y}" r="6" fill="#ff5a64"/><circle cx="${x}" cy="${y}" r="5" fill="#c8333d" stroke="#fff" stroke-width="2"/><text class="pin-label" x="${x + 10}" y="${y - 9}" font-size="${fs}">${esc(p.name)}</text></g>`; }).join("")}`;
        routesG = svgEl.querySelector(".routes");
        for (const [i, j] of flown) routesG.insertAdjacentHTML("beforeend", `<path d="${routeD(i, j).d}" fill="none" stroke="#e0414b" stroke-width="2.6" stroke-dasharray="8 7" stroke-linecap="round"/>`);
        const [x, y] = proj([P[at].lon, P[at].lat]);
        placePlane(x, y);
      }
      layout();
      let rt; ctx.on(window, "resize", () => { clearTimeout(rt); rt = setTimeout(layout, 150); });

      const fly = (i, j) => new Promise((res) => {
        const { q, L } = routeD(i, j);
        const pathEl = document.createElementNS(NS, "path");
        pathEl.setAttribute("fill", "none"); pathEl.setAttribute("stroke", "#e0414b"); pathEl.setAttribute("stroke-width", "2.6");
        pathEl.setAttribute("stroke-dasharray", "8 7"); pathEl.setAttribute("stroke-linecap", "round");
        routesG.append(pathEl);
        const dur = 1800 + L * 2.2, t0 = performance.now();
        sfx.whoosh();
        const step = (now) => {
          if (!ctx.alive) return res();
          const u = clamp((now - t0) / dur, 0, 1), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
          pathEl.setAttribute("d", routeD(i, j, Math.max(e, 0.001)).d);
          const [x, y] = q(e), [x2, y2] = q(Math.min(1, e + 0.01));
          placePlane(x, y, Math.atan2(y2 - y, x2 - x), 1 + 0.45 * Math.sin(Math.PI * e));
          if (u < 1) requestAnimationFrame(step);
          else { flown.push([i, j]); at = j; res(); }
        };
        requestAnimationFrame(step);
      });
      const memo = (p) => new Promise((res) => {
        const pics = h("div", { class: "pics" });
        const ph = (p.photos || []).slice(0, 3);
        ph.forEach((x, k) => {
          const pol = polaroid(x);
          pol.style.left = (ph.length === 1 ? 30 : (k * 52) / (ph.length - 1)) + "%";
          pol.style.transform = `rotate(${[-7, 5, -2][k]}deg)`;
          pol.style.zIndex = k;
          pics.append(pol);
        });
        const btn = h("button", { class: "btn-ink", type: "button" }, "continue ✓");
        const back = h("div", { class: "modal-back" },
          h("div", { class: "memo paper" }, pics, h("div", {}, h("h3", {}, p.name), h("div", { class: "date" }, p.date || ""), h("p", {}, p.caption || ""), btn)));
        el.append(back);
        sfx.paper();
        const ht = setTimeout(() => ctx.alive && hint(btn), 3500);
        const close = () => { clearTimeout(ht); unhint(); sfx.tap(); back.style.transition = "opacity .4s"; back.style.opacity = 0; setTimeout(() => back.remove(), 400); res(); };
        btn.onclick = (e) => { e.stopPropagation(); close(); };
        back.onclick = (e) => { if (e.target === back) close(); };
      });

      for (let i = 0; i < P.length; i++) {
        chip.textContent = i === 0 ? M.prompt : M.again;
        await ctx.tap(plane);
        if (i > 0) await fly(i - 1, i);
        if (!ctx.alive) throw ABORT;
        await ctx.wait(250);
        await memo(P[i]);
        if (!ctx.alive) throw ABORT;
      }

      chip.textContent = M.passHint;
      const stub = h("div", { class: "stub" },
        sv(`<svg viewBox="0 0 60 60"><path d="M6 34 L54 14 Q60 12 58 18 L36 52 L30 36Z" fill="#24427a"/><path d="M30 36 L36 52 L28 42Z" fill="#162c55"/></svg>`),
        h("div", {}, "ONE WAY ♥"), h("div", { style: "opacity:.6" }, "✂ tear here"));
      const field = (k, v) => h("div", {}, k, h("b", {}, v));
      const pass = h("div", { class: "pass" },
        h("div", { class: "main" },
          h("div", { class: "bar" }, h("span", {}, "BOARDING PASS"), h("span", {}, "♥ AIR")),
          h("div", { class: "grid" },
            field("PASSENGERS", `${C.her} & ${C.me}`), field("FLIGHT", "LOVE " + (isNaN(BD) ? "1130" : fmtDate({ month: "numeric", day: "numeric" }).replace("/", ""))),
            field("FROM", P[P.length - 1].name), field("TO", "? ? ?"),
            field("DATE", fmtDate({ month: "short", day: "numeric" }) + " →"), field("SEAT", "next to you"))),
        stub);
      el.append(pass);
      await ctx.wait(1100);
      await ctx.tap(stub);
      sfx.rip();
      chip.style.opacity = 0;
      stub.classList.add("torn"); pass.classList.add("gone");
      await ctx.wait(1000);
      pass.remove();
      const scrim = h("div", { style: "position:absolute;inset:0;z-index:4;background:rgba(12,20,24,.5);opacity:0;transition:opacity 1.2s" });
      el.append(scrim);
      requestAnimationFrame(() => { scrim.style.opacity = 1; plane.style.transition = "opacity .8s"; plane.style.opacity = 0; });
      const hw = h("div", { class: "heart-wrap" });
      const hs = sv(`<svg viewBox="0 0 200 180" style="grid-area:1/1"><path class="heart-path" d="M100 168 C 40 124, 2 92, 10 52 C 17 18, 62 4, 100 44 C 138 4, 183 18, 190 52 C 198 92, 160 124, 100 168 Z"/></svg>`);
      const ht = h("div", { class: "heart-text", style: "grid-area:1/1;opacity:0;transition:opacity 1.4s" }, h("div", { class: "t1" }, M.nextStop.title), h("div", { class: "t2" }, M.nextStop.place));
      hw.append(hs, ht); el.append(hw);
      const hp = hs.querySelector("path"), len = hp.getTotalLength();
      hp.style.strokeDasharray = len; hp.style.strokeDashoffset = len;
      hp.getBoundingClientRect();
      hp.style.transition = "stroke-dashoffset 2.6s cubic-bezier(.6,0,.3,1), fill 1.6s ease 2.2s";
      hp.style.strokeDashoffset = 0; hp.style.fill = "rgba(200,51,61,.38)";
      await ctx.wait(2300);
      ht.style.opacity = 1; sfx.chime();
      const [hx, hy] = center(hs);
      burst(hx, hy, { n: 60, colors: ["#ff6b7a", "#ffb3c0", "#fff"], shape: "heart", speed: 7, gravity: 0.06, size: 8, life: 140 });
      await ctx.wait(1400);
      await ctx.write(note, M.nextStop.note);
      showNext(M.next);
    },
  };

  /* =========================================================
     7 · LOTTERY — scratch three panels
     ========================================================= */
  const lottery = {
    name: "lottery",
    async run(ctx) {
      const L = C.lottery, el = ctx.el;
      const prompt = h("div", { class: "say prompt" });
      const after = h("div", { class: "say small after" });
      const slots = h("div", { class: "slots" });
      const ticket = h("div", { class: "ticket" },
        h("h2", {}, L.title), h("div", { class: "sub" }, L.sub), slots,
        h("div", { class: "foot" }, h("span", {}, "NO. " + (isNaN(BD) ? "0001" : fmtDate({ month: "2-digit", day: "2-digit" }).replace("/", ""))), h("span", {}, "NEVER EXPIRES")));
      el.append(bunting(), prompt, ticket, after);
      const prizes = L.prizes.slice(0, 3);
      let cleared = 0;
      const allDone = async () => {
        sfx.win();
        const stamp = h("div", { class: "stamp" }, L.stamp);
        ticket.append(stamp);
        const [x, y] = center(ticket);
        burst(x, y, { n: 140, speed: 13, colors: ["#c8333d", "#fff", "#1b1716", "#f0a7b6"] });
        await sleep(1000);
        if (!ctx.alive) return;
        await write(after, L.after);
        if (ctx.alive) showNext(L.next);
      };
      prizes.forEach((txt) => {
        const s = h("div", { class: "slot" }, h("div", { class: "prize" }, txt));
        const cv = h("canvas");
        s.append(cv); slots.append(s);
        let c2, w, hgt, d, last = null, n = 0, done = false;
        const setup = () => {
          const r = s.getBoundingClientRect();
          d = Math.min(2, devicePixelRatio || 1); w = r.width; hgt = r.height;
          cv.width = w * d; cv.height = hgt * d;
          c2 = cv.getContext("2d", { willReadFrequently: true });
          c2.setTransform(d, 0, 0, d, 0, 0);
          const gr = c2.createLinearGradient(0, 0, w, hgt);
          gr.addColorStop(0, "#b9b9b9"); gr.addColorStop(0.5, "#e9e9e9"); gr.addColorStop(1, "#a4a4a4");
          c2.fillStyle = gr; c2.fillRect(0, 0, w, hgt);
          c2.fillStyle = "rgba(110,110,110,.35)";
          for (let y = 8; y < hgt; y += 14) for (let x = (y / 14) % 2 ? 6 : 13; x < w; x += 14) { c2.beginPath(); c2.arc(x, y, 2.2, 0, 7); c2.fill(); }
          c2.save(); c2.translate(w / 2, hgt / 2); c2.rotate(-Math.PI / 2);
          c2.fillStyle = "rgba(90,90,90,.6)"; c2.font = `${Math.round(w * 0.2)}px "Bagel Fat One", sans-serif`; c2.textAlign = "center"; c2.textBaseline = "middle";
          c2.fillText("SCRATCH", 0, 0); c2.restore();
          c2.globalCompositeOperation = "destination-out"; c2.lineCap = "round"; c2.lineJoin = "round"; c2.lineWidth = w * 0.24;
        };
        const ratio = () => {
          const data = c2.getImageData(0, 0, cv.width, cv.height).data;
          let clear = 0, tot = 0;
          for (let i = 3; i < data.length; i += 4 * 23) { tot++; if (data[i] < 40) clear++; }
          return clear / tot;
        };
        const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        const scr = (e) => {
          if (done) return;
          const [x, y] = pt(e);
          c2.beginPath(); c2.moveTo(...(last || [x - 0.1, y])); c2.lineTo(x, y); c2.stroke();
          last = [x, y];
          if (++n % 5 === 0) A.noise(0.05, 0.07, 5200);
          if (n % 8 === 0 && ratio() > 0.48) {
            done = true; cv.style.opacity = 0; sfx.ding();
            setTimeout(() => cv.remove(), 700);
            if (++cleared === prizes.length) allDone();
          }
        };
        drag(cv, { start: (e) => { unhint(); last = null; scr(e); }, move: (dx, dy, e) => scr(e) });
        requestAnimationFrame(() => requestAnimationFrame(setup));
        document.fonts && document.fonts.ready.then(() => { if (!n && ctx.alive) setup(); });
      });
      await ctx.wait(600);
      hint(slots.firstChild);
      await ctx.write(prompt, L.prompt);
    },
  };

  /* =========================================================
     8 · JACKPOT — slot machine that always wins coupons
     ========================================================= */
  const jackpot = {
    name: "jackpot",
    async run(ctx) {
      const J = C.jackpot, el = ctx.el;
      const SYM = [["♥", "#e0414b"], ["★", "#e8b21f"], ["7", "#3f5fa8"], ["✿", "#d96fa0"], ["♦", "#5e9a4a"], ["☀", "#f08a24"]];
      const lights = h("div", { class: "lights" });
      for (let i = 0; i < 15; i++) {
        const a = Math.PI * (i / 14);
        lights.append(h("i", { style: `left:${50 - 47 * Math.cos(a)}%;top:${92 - 88 * Math.sin(a)}%;animation-delay:${(i % 3) * 0.4}s` }));
      }
      const reels = h("div", { class: "reels" });
      const cols = [0, 1, 2].map(() => { const col = h("div", { class: "col" }); reels.append(h("div", { class: "reel" }, col)); return col; });
      const fill = (col, n, last) => {
        col.replaceChildren();
        const list = Array.from({ length: n }, () => SYM[Math.floor(Math.random() * SYM.length)]);
        if (last) list.push(last);
        list.forEach(([s, c]) => col.append(h("div", { class: "sym", style: `color:${c}` }, s)));
      };
      cols.forEach((c) => fill(c, 0, SYM[1 + Math.floor(Math.random() * 5)]));
      const lever = h("div", { class: "lever" }, h("div", { class: "stick" }), h("div", { class: "ball" }));
      const machine = h("div", { class: "machine" },
        h("div", { class: "dome" }, lights, h("div", { class: "marquee" }, "JACKPOT")),
        h("div", { class: "body" }, reels, h("div", { class: "plate" }, "TAKE THE CHANCE · WIN FOREVER"), h("div", { class: "tray" }), lever));
      const prompt = h("div", { class: "say prompt" });
      const prizes = h("div", { class: "prizes" });
      const pulls = h("div", { class: "pulls" });
      const after = h("div", { class: "say small after" });
      el.append(bunting(), prompt, machine, prizes, pulls, after);

      let left = J.coupons.length, busy = false;
      const updatePulls = () => { pulls.textContent = left > 0 ? `${J.pullsLeft}: ${left}` : ""; };
      updatePulls();
      const openCoupon = (cp) => {
        sfx.paper();
        const back = h("div", { class: "modal-back coupon-modal" }, h("div", { class: "card" }, h("h3", {}, cp.title), h("p", {}, cp.desc), h("small", {}, "VALID FOREVER · ISSUED BY " + C.me.toUpperCase())));
        back.onclick = () => { back.style.transition = "opacity .3s"; back.style.opacity = 0; setTimeout(() => back.remove(), 300); };
        el.append(back);
      };
      const spin = async () => {
        if (busy || left <= 0 || !ctx.alive) return;
        busy = true; unhint();
        lever.classList.remove("pull"); void lever.offsetWidth; lever.classList.add("pull");
        sfx.tick();
        const symH = machine.querySelector(".reel").clientHeight;
        const anims = cols.map((col, i) => {
          const n = 16 + i * 6;
          fill(col, n, SYM[0]);
          return col.animate([{ transform: "translateY(0)" }, { transform: `translateY(${-n * symH}px)` }], { duration: 1400 + i * 550, easing: "cubic-bezier(.2,.65,.25,1)", fill: "forwards" }).finished;
        });
        const iv = setInterval(sfx.tick, 75);
        await Promise.all(anims).catch(() => {});
        clearInterval(iv);
        if (!ctx.alive) return;
        machine.classList.add("win"); sfx.win();
        const [x, y] = center(reels);
        sparkle(x, y, 60);
        const cp = J.coupons[J.coupons.length - left];
        const c = h("div", { class: "coupon" }, cp.title, h("small", {}, "TAP TO READ · NO EXPIRY"));
        c.onclick = () => openCoupon(cp);
        prizes.append(c);
        left--; updatePulls();
        await sleep(1100);
        machine.classList.remove("win");
        busy = false;
        if (!ctx.alive) return;
        if (left === 0) { await write(after, J.after); if (ctx.alive) showNext(J.next); }
        else hint(lever);
      };
      drag(lever, { end: (dx, dy, e, moved) => { if (!moved || dy > 20) spin(); } });
      await ctx.wait(600);
      await ctx.write(prompt, J.prompt);
      hint(lever);
    },
  };

  /* =========================================================
     9 · LITTLE US — two childhood photos → lock screen
     ========================================================= */
  const DOODLES = {
    star: "M0 -14 L4 -4 L14 -4 L6 3 L9 13 L0 7 L-9 13 L-6 3 L-14 -4 L-4 -4 Z",
    heart: "M0 10 C-12 2 -14 -6 -7 -9 C-3 -11 0 -7 0 -5 C0 -7 3 -11 7 -9 C14 -6 12 2 0 10 Z",
    spark: "M0 -12 V12 M-12 0 H12 M-7 -7 L7 7 M7 -7 L-7 7",
    swirl: "M-14 0 C-14 -10 6 -12 8 -2 C10 6 -2 8 -3 2 C-4 -2 2 -3 2 0",
  };
  const little = {
    name: "little",
    async run(ctx) {
      const K = C.littleUs, el = ctx.el;
      const kid = (p, cls) => h("div", { class: "kid " + cls }, h("div", { class: "cut" }, photo(p)), h("div", { class: "cap" }, p.caption || p.label || ""));
      const a = kid(K.her, "a"), b = kid(K.me, "b");
      const prompt = h("div", { class: "say prompt" });
      const after = h("div", { class: "say small after" });
      el.append(bunting(), prompt, a, b, after);
      await ctx.wait(700);
      await ctx.write(prompt, [K.prompt]);
      hint(b);
      await new Promise((res) => {
        for (const k of [a, b]) {
          const other = k === a ? b : a;
          let base = "";
          drag(k, {
            start() { k.style.transition = "none"; base = getComputedStyle(k).transform; k.style.zIndex = 3; unhint(); },
            move(dx, dy) { k.style.transform = `translate(${dx}px, ${dy}px) ${base === "none" ? "" : base}`; },
            end(dx, dy, e, moved) {
              k.style.transition = "";
              const [ax, ay] = center(k), [bx, by] = center(other);
              if (!moved || Math.hypot(ax - bx, ay - by) < k.offsetWidth * 1.25) res();
              else { k.style.transform = ""; hint(b); }
            },
          });
        }
      });
      if (!ctx.alive) throw ABORT;
      const w = a.offsetWidth;
      a.querySelector(".cap").style.opacity = 0; b.querySelector(".cap").style.opacity = 0;
      a.style.transform = "rotate(-4deg)"; b.style.transform = "rotate(4deg)";
      a.style.left = `calc(50% - ${w * 0.92}px)`; b.style.left = `calc(50% - ${w * 0.08}px)`;
      sfx.pop();
      await ctx.wait(800);
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), sr = el.getBoundingClientRect();
      const L = ra.left - sr.left, T = Math.min(ra.top, rb.top) - sr.top, R = rb.right - sr.left, B = Math.max(ra.bottom, rb.bottom) - sr.top;
      const spots = [[L - 10, T + 10, "star", "#efc94c"], [R + 6, T + 4, "heart", "#f06b85"], [R + 14, (T + B) / 2, "spark", "#3f5fa8"], [L - 14, B - 30, "swirl", "#7fb069"], [(L + R) / 2, T - 18, "heart", "#e0414b"], [L + 20, B + 10, "spark", "#f08a24"], [R - 20, B + 6, "star", "#9a8fcf"]];
      const doodles = sv(`<svg class="doodles" viewBox="0 0 ${sr.width} ${sr.height}">${spots.map(([x, y, k, c]) => `<path pathLength="1" d="${DOODLES[k]}" transform="translate(${x} ${y}) scale(${(Math.min(sr.width, sr.height) / 300).toFixed(2)})" stroke="${c}"/>`).join("")}</svg>`);
      el.append(doodles);
      [...doodles.children].forEach((p, i) => p.animate([{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], { duration: 600, delay: i * 140, fill: "both", easing: "ease-out" }));
      sparkle(sr.left + (L + R) / 2, sr.top + T, 40);
      await ctx.wait(1200);
      await ctx.write(after, K.after, { gap: 300 });
      showNext(K.next);
    },
  };

  /* =========================================================
     10 · LETTER CAKE — stack torn notes, strike a match
     ========================================================= */
  function torn(jag = 10) {
    const p = [], n = 12;
    for (let i = 0; i <= n; i++) p.push(`${(i / n) * 100}% ${rand(0, jag)}%`);
    p.push(`${100 - rand(0, 3)}% 50%`);
    for (let i = n; i >= 0; i--) p.push(`${(i / n) * 100}% ${100 - rand(0, jag)}%`);
    p.push(`${rand(0, 3)}% 50%`);
    return `polygon(${p.join(",")})`;
  }
  const letters = {
    name: "letters",
    async run(ctx) {
      const K = C.letterCake, el = ctx.el;
      const prompt = h("div", { class: "say prompt" });
      const plate = sv(`<svg class="plate" viewBox="0 0 200 16" preserveAspectRatio="none"><path d="M4 6 Q100 18 196 6" stroke="#5d544b" stroke-width="1.6" fill="none"/><path d="M30 12 Q100 18 170 12" stroke="#5d544b" stroke-width="1" fill="none" opacity=".6"/></svg>`);
      const stack = h("div", { class: "lc-cake" }, plate);
      const dim = h("div", { class: "dim" });
      const final = h("div", { class: "final" }, h("div", { class: "say" }));
      const letter = h("div", { class: "letter" });
      el.append(bunting(), prompt, stack, letter, dim, final);
      let letTok = 0;
      const showPara = (ly) => {
        const tok = ++letTok;
        letter.style.opacity = 0;
        setTimeout(() => {
          if (tok !== letTok) return;
          letter.replaceChildren(h("small", {}, ly.title || ""), h("p", {}, ly.text));
          letter.style.opacity = 1;
        }, 350);
      };
      const P = portrait();
      const scraps = K.layers.map((ly, i) => {
        const s = h("div", { class: "scrap" });
        s.style.background = ly.color; s.style.clipPath = torn(14);
        const x = P ? rand(70, 78) : rand(44, 47), y = P ? rand(40, 74) : rand(22, 78);
        s.style.left = x + "%"; s.style.top = y + "%";
        s.style.transform = `rotate(${rand(-25, 25)}deg)`;
        el.append(s);
        return s;
      });
      await ctx.wait(700);
      await ctx.write(prompt, K.prompt);
      hint(scraps[0]);
      let built = 0;
      await new Promise((res) => {
        scraps.forEach((s) => {
          s.addEventListener("click", async () => {
            if (s.dataset.used || !ctx.alive) return;
            s.dataset.used = 1; unhint(); sfx.paper();
            const ly = K.layers[built];
            const layer = h("div", { class: "layer" }, h("span", {}, ly.title || ly.text));
            if (ly.title) { prompt.style.opacity = 0; showPara(ly); }
            layer.style.background = ly.color;
            layer.style.width = 100 - built * (60 / Math.max(1, K.layers.length)) + "%";
            layer.style.clipPath = torn(9);
            stack.append(layer);
            const from = s.getBoundingClientRect(), to = layer.getBoundingClientRect();
            s.remove();
            layer.animate([
              { transform: `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width}, ${from.height / to.height}) rotate(${rand(-30, 30)}deg)` },
              { transform: "none" },
            ], { duration: 800, easing: "cubic-bezier(.3,1.25,.5,1)" });
            requestAnimationFrame(() => layer.classList.add("in"));
            built++;
            const left = scraps.filter((x) => !x.dataset.used);
            if (!left.length) return res();
            const m = K.more || [];
            setTimeout(() => ctx.alive && !hintT && hint(left[0]), 6000);
          });
        });
      });
      await ctx.wait(1400);
      const fid = uid("cf");
      const candle = sv(`<svg class="candle" viewBox="0 0 30 80"><defs><pattern id="${fid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="6" height="6" fill="#fff"/><rect width="3" height="6" fill="#f0a7b6"/></pattern></defs>
        <circle class="cglow" cx="15" cy="12" r="14" fill="#ffd46b" opacity="0"/><g class="cflame" opacity="0">${flameSVG(15, 22, 1.1).replace(/<defs>[\s\S]*?<\/defs>/, "")}</g>
        <line x1="15" y1="22" x2="15" y2="29" stroke="#333" stroke-width="1.6"/><rect x="9" y="28" width="12" height="52" rx="2" fill="url(#${fid})"/></svg>`);
      // inline flame gradient (defs stripped above to keep ids unique)
      const gid = uid("gf");
      candle.querySelector("defs").insertAdjacentHTML("beforeend", `<radialGradient id="${gid}" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd25a"/><stop offset="1" stop-color="#ff7a1a"/></radialGradient>`);
      candle.querySelector(".cflame path").setAttribute("fill", `url(#${gid})`);
      stack.append(candle);
      sfx.pop();
      await ctx.wait(800);
      const match = sv(`<svg class="match" viewBox="0 0 200 40"><rect x="30" y="16" width="166" height="8" rx="2" fill="#e2c08d"/><rect x="30" y="16" width="166" height="3" fill="#f0d6aa"/>
        <ellipse cx="26" cy="20" rx="14" ry="10" fill="#b5232c"/><ellipse cx="22" cy="16" rx="4" ry="2.5" fill="#fff" opacity=".3"/>
        <g class="mflame" opacity="0" transform="translate(16 12)"><path d="M0 -26 C9 -13 12 -5 8 3 C5 8 -5 8 -8 3 C-12 -5 -8 -13 0 -26Z" fill="#ffb53a"/><path d="M0 -14 C4 -8 5 -3 3 1 C1 4 -3 4 -4 1 C-6 -3 -4 -8 0 -14Z" fill="#fff6c8"/></g></svg>`);
      el.append(match);
      await ctx.wait(4000);
      prompt.style.opacity = 1;
      await ctx.write(prompt, K.candle);
      hint(match);
      const light = async () => {
        const cr = candle.getBoundingClientRect();
        candle.querySelector(".cflame").setAttribute("opacity", 1);
        candle.querySelector(".cflame g").classList.add("flame");
        candle.querySelector(".cglow").setAttribute("opacity", 0.35);
        match.style.transition = "opacity .8s"; match.style.opacity = 0;
        sparkle(cr.left + cr.width / 2, cr.top + cr.height * 0.15, 40);
        const sr = el.getBoundingClientRect();
        dim.style.setProperty("--cx", ((cr.left + cr.width / 2 - sr.left) / sr.width) * 100 + "%");
        dim.style.setProperty("--cy", ((cr.top + cr.height * 0.3 - sr.top) / sr.height) * 100 + "%");
        prompt.style.transition = "opacity 1s"; prompt.style.opacity = 0; letter.style.opacity = 0;
        await ctx.wait(500);
        dim.classList.add("on");
        await ctx.wait(2200);
        await ctx.write(final.firstChild, K.finalLines, { speed: 60, gap: 450 });
        showNext(K.next);
      };
      await new Promise((res) => {
        let struck = false;
        drag(match, {
          start() { unhint(); match.style.transition = "none"; if (!struck) { struck = true; sfx.strike(); match.querySelector(".mflame").setAttribute("opacity", 1); } },
          move(dx, dy) { match.style.transform = `translate(${dx}px, ${dy}px) rotate(-20deg)`; },
          end(dx, dy, e, moved) {
            const head = match.getBoundingClientRect(), cr = candle.getBoundingClientRect();
            const hx = head.left + head.width * 0.1, hy = head.top + head.height * 0.3;
            const near = Math.hypot(hx - (cr.left + cr.width / 2), hy - (cr.top + cr.height * 0.25)) < Math.max(70, cr.height * 0.9);
            if (near) return res();
            if (!moved) {
              const tx = cr.left + cr.width / 2 - (head.left + head.width * 0.08), ty = cr.top - head.top - head.height * 0.2;
              match.style.transition = "transform 1s cubic-bezier(.4,0,.2,1)";
              match.style.transform = `translate(${tx}px, ${ty}px) rotate(-20deg)`;
              setTimeout(res, 1000);
            } else { match.style.transition = "transform .5s"; match.style.transform = "rotate(-20deg)"; hint(match); }
          },
        });
      });
      if (!ctx.alive) throw ABORT;
      await light();
    },
  };

  /* =========================================================
     11 · GIFT — doorbell, box, P.S. note
     ========================================================= */
  const gift = {
    name: "gift",
    async run(ctx) {
      const K = C.gift, el = ctx.el;
      const wc = uid("wc");
      const star = (x, y, s) => `<path d="M${x} ${y - 7 * s} L${x + 2 * s} ${y - 2 * s} L${x + 7 * s} ${y - 2 * s} L${x + 3 * s} ${y + 2 * s} L${x + 4.5 * s} ${y + 7 * s} L${x} ${y + 4 * s} L${x - 4.5 * s} ${y + 7 * s} L${x - 3 * s} ${y + 2 * s} L${x - 7 * s} ${y - 2 * s} L${x - 2 * s} ${y - 2 * s}Z" fill="#8fe0e8" opacity=".9"/>`;
      const box = sv(`<svg class="box" viewBox="0 0 260 270"><defs><filter id="${wc}"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs>
        <g filter="url(#${wc})">
          <ellipse cx="135" cy="252" rx="110" ry="12" fill="rgba(60,40,30,.15)"/>
          <path d="M30 120 L150 140 L150 252 L30 228Z" fill="#a565b5"/><path d="M150 140 L236 114 L236 228 L150 252Z" fill="#7d4890"/>
          ${star(60, 160, 1.3)}${star(110, 200, 1)}${star(70, 214, 0.8)}${star(128, 158, 0.9)}${star(190, 170, 1.1)}${star(214, 206, 0.8)}
          <path d="M82 128 L100 131 L100 246 L82 242Z" fill="#5cae5e"/><path d="M186 125 L200 121 L200 236 L186 240Z" fill="#3f8a45"/>
          <g class="lid">
            <path d="M22 108 L150 128 L150 146 L22 124Z" fill="#b877c6"/><path d="M150 128 L244 102 L244 118 L150 146Z" fill="#8b55a0"/>
            <path d="M22 108 L118 86 L244 102 L150 128Z" fill="#c78ad3"/>
            <path d="M78 98 L196 118 L182 122 L64 100Z M108 92 L96 94 L182 122 L196 118Z" fill="#6fc070"/>
            <path d="M80 112 L98 115 L98 132 L80 129Z" fill="#5cae5e"/><path d="M188 110 L200 106 L200 122 L188 126Z" fill="#3f8a45"/>
            <path d="M132 106 C100 60 70 70 84 92 C92 104 118 108 132 106Z" fill="#f2c641" stroke="#d29c1c" stroke-width="2"/>
            <path d="M132 106 C150 56 186 64 176 88 C170 102 146 108 132 106Z" fill="#f2c641" stroke="#d29c1c" stroke-width="2"/>
            <path d="M132 106 L118 132 M132 106 L150 130" stroke="#f2c641" stroke-width="7" stroke-linecap="round"/>
            <circle cx="132" cy="104" r="8" fill="#e0aa25"/>
          </g>
        </g></svg>`);
      const lines = h("div", { class: "say lines" });
      el.append(bunting(), box, lines);
      await ctx.wait(800);
      sfx.doorbell();
      await ctx.write(lines, K.lines, { gap: 380 });
      await ctx.tap(box);
      box.classList.add("open");
      sfx.pop();
      const r = box.getBoundingClientRect();
      sparkle(r.left + r.width / 2, r.top + r.height * 0.35, 120);
      burst(r.left + r.width / 2, r.top + r.height * 0.35, { n: 80, speed: 11 });
      await ctx.wait(1100);
      // the real gift rises out of the box
      const ps = h("div", { class: "ps5", html: PS5_SVG });
      const br = box.getBoundingClientRect(), sr = el.getBoundingClientRect();
      ps.style.left = br.left - sr.left + br.width * 0.5 + "px";
      ps.style.top = br.top - sr.top + br.height * 0.42 + "px";
      ps.style.width = br.width * 0.62 + "px";
      el.append(ps);
      sfx.chime();
      await ctx.wait(1400);
      sparkle(r.left + r.width / 2, r.top + r.height * 0.05, 90);
      const body = h("div", { class: "say" });
      const sign = h("div", { class: "say sign" });
      const noteEl = h("div", { class: "gift-note small-note" }, h("h4", {}, K.note.title), body, sign);
      el.append(noteEl);
      await ctx.wait(700);
      await ctx.write(body, K.note.lines, { gap: 300 });
      await ctx.write(sign, K.note.sign);
      rain(100, ["#f0a7b6", "#efc94c", "#ffffff", "#3f8fd8"]);
      showNext(K.next);
    },
  };

  /* small tween helper (rAF), resolves when done */
  const tween = (ms, fn, ease = (t) => 1 - Math.pow(1 - t, 3)) => new Promise((res) => {
    const t0 = performance.now();
    const step = (now) => { const t = clamp((now - t0) / ms, 0, 1); fn(ease(t)); t < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  });

  /* =========================================================
     · CLIMB — tap the route's holds, send the boulder
     ========================================================= */
  const HOLD_SHAPES = [
    "M-11 -4 C-10 -11 6 -12 11 -5 C14 0 8 9 0 9 C-8 9 -13 3 -11 -4Z",
    "M-13 2 C-13 -7 -2 -10 7 -9 C13 -8 14 0 10 5 C5 11 -13 10 -13 2Z",
    "M-7 -10 C1 -13 10 -7 10 0 C10 9 2 12 -4 10 C-11 8 -12 -6 -7 -10Z",
    "M-14 -1 C-13 -6 13 -6 14 -1 C14 4 -14 4 -14 -1Z",
    "M-10 -8 L9 -10 C13 -6 12 4 6 9 C0 12 -9 9 -12 3 C-13 -2 -12 -6 -10 -8Z",
  ];
  function holdSVG(color, big = false) {
    const d = HOLD_SHAPES[Math.floor(Math.random() * HOLD_SHAPES.length)], r = Math.round(rand(-40, 40));
    return `<svg viewBox="-16 -16 32 32"><g transform="rotate(${r}) scale(${big ? 1.05 : 1})">
      <path d="${d}" transform="translate(0 2.2)" fill="#000" opacity=".32"/>
      <path d="${d}" fill="${color}"/>
      <path d="${d}" fill="url(#holdShade)"/></g>
      <ellipse cx="-3" cy="-4" rx="4.5" ry="2" fill="#fff" opacity=".28"/>
      <circle r="2.1" fill="#d8d2c8"/><circle r="1.1" fill="#3a3a3a"/></svg>`;
  }
  const climb = {
    name: "climb",
    async run(ctx) {
      const K = C.climb, el = ctx.el;
      el.append(sv(`<svg width="0" height="0" style="position:absolute"><defs><radialGradient id="holdShade" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient></defs></svg>`));
      while (!(el.clientWidth > 50 && el.clientHeight > 50)) await ctx.wait(60);   // wait for a real layout size
      const W = el.clientWidth, H = el.clientHeight, PT = portrait();

      /* ---------- route: generated bottom → top, every move within reach but some big ones ---------- */
      const n = Math.max(5, K.length || 10);
      const S = PT ? Math.min(W * 0.22, H * 0.1) : H * 0.13;    // climber size unit ≈ one move
      const SPAN = S * 1.62;                                    // max distance between the two hands
      const xMin = W * (PT ? 0.14 : 0.42), xMax = W * (PT ? 0.86 : 0.9);
      const topY = H * (PT ? 0.32 : 0.2);
      const types = Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1 ? "jug" : "edge"));
      for (let i = 1; i < n - 1; i++) {
        const r = Math.random();
        types[i] = r < 0.38 && types[i - 1] !== "crimp" ? "crimp" : r > 0.78 ? "jug" : "edge";
      }
      const dys = [0]; for (let i = 1; i < n; i++) dys.push(S * (i % 3 === 0 ? rand(1.18, 1.3) : rand(0.88, 1.05)));
      const total = dys.reduce((a, b) => a + b, 0);
      const startY = topY + total, G = startY + S * 2.15, WH = G + Math.max(24, H * 0.045);
      const pts = []; let x = (xMin + xMax) / 2 + rand(-0.2, 0.2) * S, sign = Math.random() < 0.5 ? -1 : 1, y = startY;
      for (let i = 0; i < n; i++) {
        if (i > 0) {
          y -= dys[i];
          const maxDx = Math.sqrt(Math.max(0, (SPAN * 0.9) ** 2 - dys[i] ** 2));
          let dx = Math.min(maxDx, S * rand(0.4, 0.85)) * (Math.random() < 0.8 ? (sign = -sign) : sign);
          if (x + dx < xMin || x + dx > xMax) dx = -dx;
          x = clamp(x + dx, xMin, xMax);
        }
        pts.push([x, y]);
      }
      const cx0 = pts[0][0];

      /* ---------- world (taller than the screen; the camera follows her up) ---------- */
      const world = h("div", { class: "climb-world", style: `height:${WH}px` });
      el.append(world);
      world.append(sv(`<svg class="wall-deco" viewBox="0 0 ${W} ${WH}" preserveAspectRatio="none" style="height:${WH}px">
        ${[0.25, 0.5, 0.75].map((f) => `<line x1="${W * f}" y1="0" x2="${W * f}" y2="${WH}" stroke="rgba(0,0,0,.18)" stroke-width="2"/>`).join("")}
        ${Array.from({ length: Math.ceil(WH / (H * 0.33)) }, (_, k) => `<line x1="0" y1="${(k + 1) * H * 0.33}" x2="${W}" y2="${(k + 1) * H * 0.33}" stroke="rgba(0,0,0,.15)" stroke-width="2"/>`).join("")}
        ${Array.from({ length: Math.max(2, Math.round(WH / H) + 1) }, (_, k) => {
          const vy = (k + 0.4) * (WH / (Math.round(WH / H) + 1)), left = k % 2 === 0, x0 = left ? 0 : W;
          const s = left ? 1 : -1;
          return `<path d="M${x0 + s * W * 0.02} ${vy} L${x0 + s * W * 0.17} ${vy - H * 0.12} L${x0 + s * W * 0.2} ${vy + H * 0.1}Z" fill="#c9a571" opacity=".9"/><path d="M${x0 + s * W * 0.17} ${vy - H * 0.12} L${x0 + s * W * 0.2} ${vy + H * 0.1} L${x0 + s * W * 0.25} ${vy - H * 0.05}Z" fill="#a8844f" opacity=".9"/>`;
        }).join("")}
        <rect x="0" y="${G}" width="${W}" height="${WH - G}" fill="#2f4f86"/>
        <rect x="0" y="${G}" width="${W}" height="3" fill="#4a6fae"/>
        ${[0.2, 0.4, 0.6, 0.8].map((f) => `<line x1="${W * f}" y1="${G}" x2="${W * f}" y2="${WH}" stroke="#243e6b" stroke-width="2"/>`).join("")}
      </svg>`));
      const base = Math.max(40, S * 0.48);
      const SZ = { jug: 1.18, edge: 1, crimp: 0.72 };
      const mk = (color, x2, y2, s, cls) => {
        const e = h("div", { class: "hold " + cls, html: holdSVG(color, cls.includes("jug")) });
        e.style.cssText = `left:${x2}px;top:${y2}px;width:${s}px`;
        world.append(e); return e;
      };
      const OTHER = ["#f2c641", "#3f8fd8", "#4fb06a", "#f08a24", "#7d5bd0", "#2b2622", "#f4f1ea"].filter((c) => c.toLowerCase() !== String(K.color).toLowerCase());
      const decoys = [];
      const want = Math.round((WH / H) * (PT ? 15 : 20));
      for (let tries = 0; decoys.length < want && tries < 900; tries++) {
        const x2 = rand(0.04, 0.96) * W, y2 = rand(0.04, 0.95) * G;
        if (pts.some(([px, py]) => Math.hypot(px - x2, py - y2) < S * 0.7)) continue;
        if (decoys.some((d) => Math.hypot(d.x - x2, d.y - y2) < base * 1.05)) continue;
        decoys.push({ x: x2, y: y2, el: mk(OTHER[decoys.length % OTHER.length], x2, y2, base * rand(0.65, 1.05), "decoy") });
      }
      const holds = pts.map(([x2, y2], i) => mk(K.color, x2, y2, Math.max(32, base * SZ[types[i]]), "route " + types[i]));
      const tape = (i, txt) => { const t = h("div", { class: "tape" }, txt); t.style.cssText = `left:${pts[i][0]}px;top:${pts[i][1] + base * 0.6}px`; world.append(t); };
      tape(0, "START");
      // the goal: a “24” balloon tied to the top hold
      const balloon = h("div", { class: "goal-balloon", html: `<svg viewBox="0 0 80 150"><path d="M40 92 C34 110 46 122 38 148" stroke="#6b5f52" stroke-width="1.5" fill="none"/><path d="M40 4 C64 4 76 24 76 44 C76 70 56 88 40 92 C24 88 4 70 4 44 C4 24 16 4 40 4Z" fill="#ec4f8c"/><path d="M36 92 L44 92 L40 99Z" fill="#c23a71"/><ellipse cx="26" cy="28" rx="7" ry="12" fill="#fff" opacity=".35" transform="rotate(-20 26 28)"/><text x="40" y="57" text-anchor="middle" font-family="Bagel Fat One, sans-serif" font-size="30" fill="#fff">${esc(C.age)}</text></svg>` });
      balloon.style.cssText = `left:${pts[n - 1][0]}px;top:${pts[n - 1][1] - S * 1.55}px;width:${S * 0.62}px`;
      world.append(balloon);

      /* ---------- climber: a little verlet rag-doll ---------- */
      const rig = sv(`<svg class="climber" viewBox="0 0 ${W} ${WH}" style="height:${WH}px">
        <g stroke-linecap="round" stroke-linejoin="round" fill="none">
          <polyline class="leg l" stroke="#3b3f48"/><polyline class="leg r" stroke="#3b3f48"/>
          <line class="torso" stroke="#151515"/>
          <circle class="bag" fill="#c8333d"/>
          <polyline class="arm l" stroke="#e8b48c"/><polyline class="arm r" stroke="#e8b48c"/>
          <circle class="ring l" stroke="#fff" stroke-width="2"/><circle class="ring r" stroke="#fff" stroke-width="2"/>
          <circle class="hand l" fill="#f6efe6"/><circle class="hand r" fill="#f6efe6"/>
          <circle class="bun" fill="#2a1d17"/><circle class="head" fill="#e8b48c"/>
        </g></svg>`);
      world.append(rig);
      const q = (s) => rig.querySelector(s);
      const set = (e, o) => { for (const k in o) e.setAttribute(k, o[k]); };
      const ik = (a, b, l1, l2, bend) => {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
        const ang = Math.atan2(dy, dx), off = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d || 1), -1, 1));
        return { x: a.x + Math.cos(ang + bend * off) * l1, y: a.y + Math.sin(ang + bend * off) * l1 };
      };
      const SEG = S * 0.48, ARM = SEG * 2, TOR = S * 0.55, SW = S * 0.14, LSEG = S * 0.42, LEG = LSEG * 2;
      const GRAV = S * 0.0105, DAMP = 0.985;
      const P = (x2, y2) => ({ x: x2, y: y2, px: x2, py: y2 });
      const N = P(0, 0), HP = P(0, 0), FL = P(0, 0), FR = P(0, 0);
      const hands = { L: { ...P(0, 0), side: -1, state: "stand", hold: -1 }, R: { ...P(0, 0), side: 1, state: "stand", hold: -1 } };
      let mode = "stand", pump = 0, dragging = null, dragT = { x: 0, y: 0 }, falls = 0;
      const told = new Set();
      const standPose = () => {
        const hipY = G - LEG * 0.92;
        Object.assign(HP, P(cx0, hipY)); Object.assign(N, P(cx0, hipY - TOR));
        Object.assign(FL, P(cx0 - S * 0.22, G)); Object.assign(FR, P(cx0 + S * 0.22, G));
        for (const k of ["L", "R"]) { const hd = hands[k]; Object.assign(hd, P(cx0 + hd.side * S * 0.3, N.y - ARM * 0.85)); hd.state = "stand"; hd.hold = -1; }
        mode = "stand"; pump = 0; dragging = null;
        holds.forEach((e) => e.classList.remove("got"));
      };
      standPose();
      const gripPos = (hd) => {
        const [x2, y2] = pts[hd.hold], other = hd === hands.L ? hands.R : hands.L;
        const shared = other.state === "grip" && other.hold === hd.hold;
        return { x: x2 + (shared ? hd.side * base * 0.17 : 0), y: y2 };
      };
      const link = (a, b, len, wa) => {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, k = (d - len) / d;
        a.x += dx * k * wa; a.y += dy * k * wa; b.x -= dx * k * (1 - wa); b.y -= dy * k * (1 - wa);
      };
      const pinned = (hd) => hd.state === "grip" || hd.state === "drag";
      const physics = () => {
        if (mode === "stand") return;
        const dyn = [N, HP, FL, FR, ...["L", "R"].map((k) => hands[k]).filter((hd) => !pinned(hd))];
        for (const p of dyn) {
          const vmax = S * 0.22;
          const vx = clamp((p.x - p.px) * DAMP, -vmax, vmax), vy = clamp((p.y - p.py) * DAMP, -vmax, vmax);
          p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + GRAV;
        }
        for (const k of ["L", "R"]) {
          const hd = hands[k];
          if (hd.state === "grip") { const g2 = gripPos(hd); hd.x = hd.px = g2.x; hd.y = hd.py = g2.y; }
          if (hd.state === "drag") { hd.x = hd.px = dragT.x; hd.y = hd.py = dragT.y; }
        }
        HP.x += (N.x - HP.x) * 0.1; HP.y += (N.y + TOR - HP.y) * 0.1;
        for (let it = 0; it < 10; it++) {
          link(N, HP, TOR, 0.5);
          for (const k of ["L", "R"]) {
            const hd = hands[k], sh = { x: N.x + hd.side * SW, y: N.y };
            const dx = hd.x - sh.x, dy = hd.y - sh.y, d = Math.hypot(dx, dy) || 0.001;
            if (d > ARM) {
              const e = (d - ARM) / d;
              if (pinned(hd)) { N.x += dx * e; N.y += dy * e; }
              else { N.x += dx * e * 0.5; N.y += dy * e * 0.5; hd.x -= dx * e * 0.5; hd.y -= dy * e * 0.5; }
            }
          }
          for (const [f, sd] of [[FL, -1], [FR, 1]]) {
            const hip = { x: HP.x + sd * S * 0.07, y: HP.y };
            const dx = f.x - hip.x, dy = f.y - hip.y, d = Math.hypot(dx, dy) || 0.001;
            if (d > LEG) { const e = (d - LEG) / d; f.x -= dx * e * 0.8; f.y -= dy * e * 0.8; HP.x += dx * e * 0.2; HP.y += dy * e * 0.2; }
          }
          if (HP.y < N.y + TOR * 0.45) HP.y = N.y + TOR * 0.45;
          for (const f of [FL, FR]) if (f.y < HP.y - LEG * 0.2) f.y = HP.y - LEG * 0.2;
          for (const p of dyn) { if (p.y > G) p.y = G; p.x = clamp(p.x, 8, W - 8); }
        }
      };
      const SKIN = [232, 180, 140], RED = [224, 65, 75];
      const draw = () => {
        const up = { x: N.x - HP.x, y: N.y - HP.y }, ul = Math.hypot(up.x, up.y) || 1;
        up.x /= ul; up.y /= ul;
        const P2 = (...a) => a.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
        const oneArm = mode === "climb" && ["L", "R"].filter((k) => hands[k].state === "grip").length === 1;
        for (const k of ["L", "R"]) {
          const hd = hands[k], sh = { x: N.x + hd.side * SW, y: N.y };
          const el2 = ik(sh, hd, SEG, SEG, hd.side < 0 ? 1 : -1);
          const t = oneArm && hd.state === "grip" ? pump : 0;
          const col = `rgb(${SKIN.map((c, i) => Math.round(c + (RED[i] - c) * t)).join(",")})`;
          const lc = k.toLowerCase();
          set(q(`.arm.${lc}`), { points: P2(sh, el2, hd), "stroke-width": S * 0.085, stroke: col });
          set(q(`.hand.${lc}`), { cx: hd.x, cy: hd.y, r: S * 0.065 });
          const canDrag = mode === "stand" || (mode === "climb" && hd.state !== "drag" && ["L", "R"].some((o) => o !== k && hands[o].state === "grip"));
          set(q(`.ring.${lc}`), { cx: hd.x, cy: hd.y, r: S * 0.16, opacity: canDrag && !dragging ? 0.75 : 0 });
        }
        for (const [f, sd, c] of [[FL, -1, "l"], [FR, 1, "r"]]) {
          const hip = { x: HP.x + sd * S * 0.07, y: HP.y }, kn = ik(hip, f, LSEG, LSEG, sd < 0 ? -1 : 1);
          set(q(`.leg.${c}`), { points: P2(hip, kn, f), "stroke-width": S * 0.13 });
        }
        set(q(".torso"), { x1: N.x, y1: N.y, x2: HP.x, y2: HP.y, "stroke-width": S * 0.28 });
        set(q(".bag"), { cx: HP.x + S * 0.16, cy: HP.y - S * 0.02, r: S * 0.075 });
        set(q(".head"), { cx: N.x + up.x * S * 0.21, cy: N.y + up.y * S * 0.21, r: S * 0.13 });
        set(q(".bun"), { cx: N.x + up.x * S * 0.37, cy: N.y + up.y * S * 0.37, r: S * 0.075 });
      };

      /* ---------- camera ---------- */
      let camTop = WH - H;
      const camMax = Math.max(0, WH - H);
      const follow = (snap) => {
        const focus = mode === "stand" ? G : Math.min(N.y, (hands.L.y + hands.R.y) / 2 + S * 0.4);
        const target = clamp(focus - H * (PT ? 0.58 : 0.55), 0, camMax);
        camTop = snap ? target : camTop + (target - camTop) * 0.08;
        world.style.transform = `translateY(${-camTop}px)`;
      };

      /* ---------- UI bits ---------- */
      const bag = h("div", { class: "chalkbag", html: `<svg viewBox="0 0 60 70"><path d="M8 18 Q6 62 30 64 Q54 62 52 18Z" fill="#c8333d"/><path d="M8 18 Q30 26 52 18" stroke="#8e1f30" stroke-width="3" fill="none"/><ellipse cx="30" cy="17" rx="22" ry="6" fill="#f6f2ea"/><path d="M14 30 Q30 36 46 30" stroke="#fff" stroke-width="2" opacity=".45" fill="none"/></svg>` });
      bag.style.cssText = `left:${clamp(cx0 - S * 1.35, 20, W - 60)}px;top:${G - S * 0.7}px;width:${Math.max(48, S * 0.55)}px`;
      world.append(bag);
      const prompt = h("div", { class: "say prompt chip-dark" });
      const toastEl = h("div", { class: "climb-toast" });
      const meter = h("div", { class: "pump-meter" }, h("i"));
      el.append(prompt, toastEl, meter);
      let toastT;
      const say = (txt) => { toastEl.textContent = txt; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 1900); };
      const puffAt = (x2, y2, n2 = 12) => { const r = el.getBoundingClientRect(); burst(r.left + x2, r.top + y2 - camTop, { n: n2, colors: ["#ffffff", "#f1eee8", "#dcd8d0"], shape: "dot", speed: 4, gravity: -0.02, size: 16, life: 70, drag: 0.93 }); };

      /* ---------- main loop ---------- */
      let last = performance.now(), acc = 0, fallT = 0, matchSaid = false, sentRes;
      const sentP = new Promise((r) => (sentRes = r));
      const RATE = { edge: 1 / (K.pumpSeconds || 3.5), crimp: 1 / (K.crimpSeconds || 1.9), jug: -1 / 3 };
      const loop = (now) => {
        if (!ctx.alive) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
        while (acc > 1 / 60) {
          acc -= 1 / 60;
          physics();
          if (mode === "climb") {
            const grips = ["L", "R"].filter((k) => hands[k].state === "grip");
            if (grips.length === 2) pump = Math.max(0, pump - (1 / 60) / 1.2);
            else if (grips.length === 1) {
              pump = clamp(pump + (1 / 60) * RATE[types[hands[grips[0]].hold]], 0, 1);
              if (pump >= 1) {                          // pumped out: the hanging hand slips
                const hd = hands[grips[0]]; hd.state = "free"; hd.hold = -1; pump = 0;
                if (dragging) { dragging.state = "free"; dragging = null; }
                sfx.buzz(); say(K.pumped);
              }
            }
            if (!["L", "R"].some((k) => pinned(hands[k]))) { mode = "fall"; fallT = 0; }
          } else if (mode === "fall") {
            fallT += 1 / 60;
            if (fallT > 1.3) {
              standPose(); falls++; sfx.thunk();
              say(K.fell);
              if (falls >= (K.skipAfterFalls || 3)) showNext(K.skip);
            }
          }
        }
        draw(); follow(false);
        meter.style.opacity = mode === "climb" && pump > 0.02 ? 1 : 0;
        meter.firstChild.style.width = pump * 100 + "%";
        requestAnimationFrame(loop);
      };
      follow(true);
      requestAnimationFrame(loop);

      const grip = (hd, i) => {
        hd.state = "grip"; hd.hold = i;
        sfx.thunk(); puffAt(pts[i][0], pts[i][1]);
        holds[i].classList.add("got");
        if (types[i] !== "edge" && !told.has(types[i]) && i > 0) { told.add(types[i]); say(K[types[i] === "jug" ? "jugTip" : "crimpTip"]); }
        if (hands.L.state === "grip" && hands.R.state === "grip" && hands.L.hold === n - 1 && hands.R.hold === n - 1) {
          mode = "sent"; unhint(); sentRes(); return;
        }
        if (i === n - 1 && !matchSaid) { matchSaid = true; write(prompt, K.match); }
        idle();
      };
      const holdAt = (x2, y2) => {
        let bi = -1, bd = base * 0.85;
        pts.forEach(([px, py], i) => { const d = Math.hypot(px - x2, py - y2); if (d < bd) { bd = d; bi = i; } });
        return bi;
      };
      const nearDecoy = (hd) => decoys.some((d) => Math.hypot(d.x - hd.x, d.y - hd.y) < base * 0.6);
      const release = (hd) => {
        const i = holdAt(hd.x, hd.y);
        if (mode === "stand") {
          if (i === 0) {                          // start hold: both hands on, gravity switches on
            mode = "climb";
            for (const k of ["L", "R"]) { hands[k].state = "grip"; hands[k].hold = 0; }
            grip(hd, 0);
          } else { say(nearDecoy(hd) ? K.offRoute : K.startFirst); standPose(); }
          return;
        }
        if (i >= 0) return grip(hd, i);
        hd.state = "free"; hd.hold = -1;
        if (nearDecoy(hd)) { sfx.buzz(); say(K.offRoute); }
      };

      /* ---------- input: drag a hand ---------- */
      let idleT;
      const best = () => holds.reduce((m, e, i) => (e.classList.contains("got") ? i : m), -1);
      const idle = () => { clearTimeout(idleT); idleT = setTimeout(() => ctx.alive && mode !== "sent" && !dragging && hint(holds[Math.min(best() + 1, n - 1)]), 5000); };
      ctx.cleanups.push(() => clearTimeout(idleT));
      const toWorld = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top + camTop }; };
      const anchor = (hd) => { const o = hd === hands.L ? hands.R : hands.L; return o.state === "grip" ? o : null; };
      const aim = (hd, p) => {
        if (mode === "stand") {
          const sh = { x: N.x + hd.side * SW, y: N.y }, dx = p.x - sh.x, dy = p.y - sh.y, d = Math.hypot(dx, dy) || 1;
          const m = Math.min(1, ARM / d); hd.x = sh.x + dx * m; hd.y = sh.y + dy * m; return;
        }
        const o = anchor(hd); if (!o) return;
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, m = Math.min(1, SPAN / d);
        dragT.x = o.x + dx * m; dragT.y = Math.min(G, o.y + dy * m);
      };
      let moved = false, downAt = null, dragEndAt = 0;
      const recentDrag = () => performance.now() - dragEndAt < 250;
      ctx.on(el, "pointerdown", (e) => {
        if (mode === "sent" || mode === "fall" || !bag.classList.contains("used")) return;
        const p = toWorld(e);
        let hd = null, bd = Math.max(40, S * 0.42);
        for (const k of ["L", "R"]) { const d = Math.hypot(hands[k].x - p.x, hands[k].y - p.y); if (d < bd) { bd = d; hd = hands[k]; } }
        if (!hd) return;
        if (mode === "climb" && !anchor(hd)) { say(K.oneHand); return; }
        e.preventDefault(); downAt = p; moved = false;
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        unhint(); clearTimeout(idleT);
        dragging = hd;
        if (mode === "climb") { hd.state = "drag"; hd.hold = -1; dragT.x = hd.x; dragT.y = hd.y; }
      });
      ctx.on(el, "pointermove", (e) => {
        if (!dragging) return;
        const p = toWorld(e);
        if (downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) > 6) moved = true;
        aim(dragging, p);
      });
      const upFn = () => {
        if (!dragging) return;
        const hd = dragging; dragging = null;
        if (mode === "climb" && hd.state === "drag") { hd.x = dragT.x; hd.y = dragT.y; }
        if (mode === "stand" || hd.state === "drag") release(hd);
        if (moved) dragEndAt = performance.now();
        idle();
      };
      ctx.on(el, "pointerup", upFn); ctx.on(el, "pointercancel", upFn);
      // tapping the START hold is a shortcut to get going; everything else is drag-only
      holds.forEach((hEl, i) => ctx.on(hEl, "click", async () => {
        if (recentDrag() || dragging) return;
        if (mode === "stand" && i === 0) {
          const hd = hands.L; dragging = hd;
          const from = { x: hd.x, y: hd.y };
          await tween(380, (t) => { hd.x = from.x + (pts[0][0] - from.x) * t; hd.y = from.y + (pts[0][1] - from.y) * t; });
          dragging = null; if (ctx.alive) release(hd);
        } else if (mode === "climb" && !hEl.classList.contains("got")) say(K.dragTip);
      }));
      decoys.forEach((d) => ctx.on(d.el, "click", () => {
        if (recentDrag() || dragging) return;
        sfx.buzz(); d.el.classList.remove("nope"); void d.el.offsetWidth; d.el.classList.add("nope"); say(K.offRoute);
      }));

      /* ---------- flow ---------- */
      await ctx.wait(700);
      await ctx.write(prompt, K.prompt);
      hint(bag);
      await ctx.tap(bag);
      sfx.puff(); const [bx, by] = center(bag); burst(bx, by, { n: 60, colors: ["#ffffff", "#f1eee8", "#dcd8d0"], shape: "dot", speed: 4, gravity: -0.02, size: 16, life: 70, drag: 0.93 });
      bag.classList.add("used");
      await ctx.wait(400);
      hint(holds[0]);
      await ctx.write(prompt, K.routeHint);
      await sentP;
      if (!ctx.alive) throw ABORT;
      hideNext();
      sfx.win();
      const [tx, ty] = center(holds[n - 1]);
      burst(tx, ty, { n: 90, colors: ["#ffffff", "#f1eee8", "#dcd8d0"], shape: "dot", speed: 7, gravity: 0.03, size: 18, life: 90, drag: 0.94 });
      sparkle(tx, ty, 60);
      balloon.classList.add("free");
      rain(80, ["#ec4f8c", "#efc94c", "#ffffff", "#3f8fd8"]);
      el.append(h("div", { class: "sent" }, K.sent, h("small", {}, K.grade)));
      await ctx.wait(1600);
      await ctx.write(prompt, K.after, { gap: 300 });
      showNext(K.next);
    },
  };

  /* =========================================================
     · WAVELENGTH — set the dial to where the clue points
     ========================================================= */
  const wave = {
    name: "wave",
    async run(ctx) {
      const K = C.wavelength, el = ctx.el;
      const rounds = K.rounds || [];
      const wedge = (deg, r = 98) => {
        const a = (deg * Math.PI) / 180, x = Math.sin(a) * r, y = -Math.cos(a) * r;
        return `M0 0 L${-x} ${y} A${r} ${r} 0 0 1 ${x} ${y}Z`;
      };
      const ticks = Array.from({ length: 21 }, (_, i) => {
        const a = ((i * 9 - 90) * Math.PI) / 180, r1 = i % 5 ? 100 : 96;
        return `<line x1="${Math.sin(a) * r1}" y1="${-Math.cos(a) * r1}" x2="${Math.sin(a) * 104}" y2="${-Math.cos(a) * 104}" stroke="#fbf1df" stroke-width="${i % 5 ? 1 : 2}"/>`;
      }).join("");
      const dial = sv(`<svg class="wl-dial" viewBox="-112 -112 224 122">
        <defs>
          <linearGradient id="wlFace" x1="0" x2="1"><stop offset="0" stop-color="#cfe0f5"/><stop offset=".5" stop-color="#fbf5ea"/><stop offset="1" stop-color="#f7cdd2"/></linearGradient>
          <clipPath id="wlClip"><path d="M-100 0 A100 100 0 0 1 100 0Z"/></clipPath>
          <pattern id="wlStripe" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="10" height="10" fill="#b48a5c"/><rect width="4" height="10" fill="#a47b4f"/></pattern>
        </defs>
        <path d="M-108 0 A108 108 0 0 1 108 0Z" fill="#2b2622"/>
        <path d="M-100 0 A100 100 0 0 1 100 0Z" fill="url(#wlFace)"/>
        <g clip-path="url(#wlClip)">
          <g class="target">
            <path d="${wedge(21.6)}" fill="#efc94c"/>
            <path d="${wedge(12.6)}" fill="#f08a24"/>
            <path d="${wedge(4.5)}" fill="#c8333d"/>
            <text x="0" y="-80" text-anchor="middle" font-size="12" fill="#fff">♥</text>
          </g>
          <g class="shutter"><path d="M-101 0 A101 101 0 0 1 101 0Z" fill="url(#wlStripe)"/><path d="M-101 0 A101 101 0 0 1 101 0" fill="none" stroke="#7a5631" stroke-width="2"/>
            <text x="0" y="-46" text-anchor="middle" font-family="Special Elite, monospace" font-size="10" fill="#fbf1df" letter-spacing="2">? ? ?</text></g>
        </g>
        ${ticks}
        <g class="needle"><line x1="0" y1="0" x2="0" y2="-94" stroke="#c8333d" stroke-width="3.2" stroke-linecap="round"/><circle cy="-94" r="4.5" fill="#c8333d"/></g>
        <circle r="10" fill="#2b2622"/><circle r="4" fill="#efc94c"/>
      </svg>`);
      const prompt = h("div", { class: "say prompt" });
      const roundEl = h("div", { class: "wl-round" });
      const clueBox = h("div", { class: "say" });
      const answerBox = h("div", { class: "wl-note" });
      const clue = h("div", { class: "wl-clue" }, h("small", {}, K.clueLabel), clueBox);
      const lL = h("span", { class: "l" }), lR = h("span", { class: "r" });
      const lock = h("button", { class: "btn-ink wl-lock", type: "button" }, K.lock);
      const msg = answerBox;   // results + your answer: their own note, right under the question
      const board = h("div", { class: "wl-board" }, dial, h("div", { class: "wl-labels" }, lL, lR), lock);
      el.append(bunting(), prompt, h("div", { class: "wl-side" }, roundEl, clue, answerBox), board);

      const target = dial.querySelector(".target"), shutter = dial.querySelector(".shutter"), needle = dial.querySelector(".needle");
      let v = 50, armed = false, touched = false;
      const setNeedle = (x) => { v = clamp(x, 0, 100); needle.setAttribute("transform", `rotate(${((v - 50) * 1.8).toFixed(2)})`); };
      const setShutter = (deg) => shutter.setAttribute("transform", `rotate(${deg})`);
      setNeedle(50);
      const fromPointer = (e) => {
        const r = dial.getBoundingClientRect();
        const cx = r.left + r.width * (112 / 224), cy = r.top + r.height * (112 / 122);
        const deg = (Math.atan2(e.clientX - cx, cy - e.clientY) * 180) / Math.PI;
        setNeedle(deg / 1.8 + 50);
        if (Math.round(v) % 5 === 0) sfx.tick();
      };
      drag(dial, {
        start(e) { if (!armed) return; unhint(); touched = true; fromPointer(e); },
        move(dx, dy, e) { if (armed) fromPointer(e); },
      });
      const fade = (e, on) => { e.style.transition = "opacity .5s"; e.style.opacity = on ? 1 : 0; };

      await ctx.wait(700);
      await ctx.write(prompt, K.prompt);
      let total = 0;
      for (let ri = 0; ri < rounds.length; ri++) {
        const R = rounds[ri], tv = clamp(+R.target || 50, 0, 100);
        roundEl.textContent = `${K.roundLabel} ${ri + 1} / ${rounds.length}`;
        lL.textContent = "← " + R.left; lR.textContent = R.right + " →";
        target.setAttribute("transform", `rotate(${((tv - 50) * 1.8).toFixed(2)})`);
        setShutter(0); msg.replaceChildren();
        await tween(500, (t) => setNeedle(v + (50 - v) * t));
        await ctx.write(clueBox, R.clue);
        armed = true;
        if (ri === 0) hint(needle);
        let tries = 0, hit = false;
        while (true) {
          await ctx.tap(lock, touched || ri > 0 ? lock : null);
          const diff = v - tv;
          if (Math.abs(diff) <= 10.8 || ++tries >= (K.maxTries || 3)) { hit = Math.abs(diff) <= 10.8; break; }
          sfx.buzz();
          lock.classList.remove("nope"); void lock.offsetWidth; lock.classList.add("nope");
          write(msg, (diff < 0 ? K.moreRight : K.moreLeft).replace("{side}", diff < 0 ? R.right : R.left));
        }
        armed = false; unhint();
        sfx.whoosh();
        await tween(1100, (t) => setShutter(-180 * t), (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2));
        if (!ctx.alive) throw ABORT;
        const bull = Math.abs(v - tv) <= 2.5;
        if (hit) {
          total++;
          sfx.win();
          const r = dial.getBoundingClientRect();
          sparkle(r.left + r.width / 2, r.top + r.height * 0.35, bull ? 110 : 60);
          if (bull) burst(r.left + r.width / 2, r.top + r.height * 0.4, { n: 70, speed: 10 });
        } else sfx.ding();
        await ctx.write(msg, bull ? K.bullseye : hit ? K.hit : K.closeEnough);
        if (R.reveal) await ctx.write(msg, R.reveal, { append: true });
        await ctx.wait(1600);
        if (ri < rounds.length - 1) { fade(clue, 0); await ctx.wait(500); clueBox.replaceChildren(); msg.replaceChildren(); clue.style.opacity = 1; }
      }
      roundEl.textContent = `${total} / ${rounds.length} ♥`;
      await ctx.wait(400);
      await ctx.write(msg, K.after, { append: true });
      showNext(K.next);
    },
  };

  const SCENES = [intro, little, film, map, lottery, jackpot, wave, gift, letters, cake];   // camera, toast + climb are still defined above, just not used

  /* ---------------- boot ---------------- */
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { A.init(); go(idx + 1); }
    if (e.key === "ArrowLeft") go(idx - 1);
  });
  const start = parseInt(location.hash.slice(1), 10);
  go(Number.isFinite(start) ? start : 0);
})();
