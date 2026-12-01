(() => {
  "use strict";

  /* Fixed-date holiday: February 14 */
  const HOLIDAY_MONTH = 1;
  const HOLIDAY_DAY = 14;

  const FUN_FACTS = [
    "The oldest surviving Valentine's poem was written in 1415 by Charles, Duke of Orléans, to his wife.",
    "Over 250 million roses are grown specifically for Valentine's Day around the world every year.",
    "In Japan, Valentine's Day is celebrated with artisanal chocolates, followed a month later by White Day.",
    "Richard Cadbury created the very first heart-shaped box of chocolates in Victorian England in 1861.",
    "In Finland and Estonia, February 14 is celebrated as Friend's Day — honoring friendship as much as romance.",
    "The phrase 'wear your heart on your sleeve' began with medieval court festivals in February.",
    "Tap anywhere to release a shower of glowing rose-gold hearts across the blush sky."
  ];

  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  const targetDateLabel = document.getElementById("target-date-label");
  const milestoneBadge = document.getElementById("milestone-badge");
  const finalPulseEl = document.getElementById("final-pulse");
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");
  const progressLabel = document.getElementById("progress-label");
  const factEl = document.getElementById("fact-text");
  const celebrationEl = document.getElementById("celebration");
  const stageEl = document.getElementById("stage");
  const soundBtn = document.getElementById("sound-btn");
  const shareBtn = document.getElementById("share-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const toastEl = document.getElementById("toast");

  const digitContainers = {
    days: document.getElementById("days-digits"),
    hours: document.getElementById("hours-digits"),
    minutes: document.getElementById("minutes-digits"),
    seconds: document.getElementById("seconds-digits")
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(window.location.search);
  const testSeconds = parseInt(params.get("test"), 10);
  const isTestMode = Number.isFinite(testSeconds) && testSeconds > 0;
  const testTargetMs = isTestMode ? Date.now() + testSeconds * 1000 : null;
  const testStartMs = isTestMode ? Date.now() : null;
  let celebrationTriggered = false;

  function getTargetInfo(now) {
    if (isTestMode) {
      return {
        isCelebration: testTargetMs - now.getTime() <= 0,
        target: new Date(testTargetMs),
        prev: new Date(testStartMs),
        year: now.getFullYear()
      };
    }
    const year = now.getFullYear();
    const start = new Date(year, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0);
    const end = new Date(year, HOLIDAY_MONTH, HOLIDAY_DAY + 1, 0, 0, 0, 0);
    if (now >= start && now < end) {
      return { isCelebration: true, target: start, prev: new Date(year - 1, HOLIDAY_MONTH, HOLIDAY_DAY), year };
    }
    const targetYear = now >= end ? year + 1 : year;
    return {
      isCelebration: false,
      target: new Date(targetYear, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0),
      prev: new Date(targetYear - 1, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0),
      year: targetYear
    };
  }

  const prevStrings = { days: "", hours: "", minutes: "", seconds: "" };
  function renderDigits(unit, valueStr) {
    const container = digitContainers[unit];
    const prev = prevStrings[unit];
    if (prev === valueStr) return;

    if (container.children.length !== valueStr.length) {
      container.innerHTML = "";
      for (let i = 0; i < valueStr.length; i++) {
        const slot = document.createElement("span");
        slot.className = "digit-slot";
        const ch = document.createElement("span");
        ch.className = "digit-char active";
        ch.textContent = valueStr[i];
        slot.appendChild(ch);
        container.appendChild(slot);
      }
      prevStrings[unit] = valueStr;
      return;
    }

    for (let i = 0; i < valueStr.length; i++) {
      if (prev[i] === valueStr[i]) continue;
      const slot = container.children[i];
      if (prefersReducedMotion) { slot.firstChild.textContent = valueStr[i]; continue; }
      slot.querySelectorAll(".digit-char").forEach((el) => {
        el.classList.remove("active", "enter");
        el.classList.add("exit");
        setTimeout(() => el.remove(), 400);
      });
      const nextEl = document.createElement("span");
      nextEl.className = "digit-char enter";
      nextEl.textContent = valueStr[i];
      slot.appendChild(nextEl);
      void nextEl.offsetHeight;
      nextEl.classList.remove("enter");
      nextEl.classList.add("active");
    }
    prevStrings[unit] = valueStr;
  }

  /* Web Audio: Soft Harp Arpeggio */
  let audioCtx = null;
  let soundEnabled = false;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function playHarpNote(freq, delay = 0, vol = 0.055) {
    if (!soundEnabled || !audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.95);
  }

  function playRomanticPluck() {
    const chord = [523.25, 659.25, 783.99, 987.77];
    const base = chord[Math.floor(Math.random() * chord.length)];
    playHarpNote(base, 0, 0.05);
    playHarpNote(base * 1.25, 0.08, 0.035);
  }

  /* Floating Hearts & Bokeh Canvas */
  let w = 0, h = 0, dpr = 1;
  const mouse = { x: -9999, y: -9999, active: false };
  const hearts = [];
  const bursts = [];

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawHeart(x, y, size, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.35);
    ctx.bezierCurveTo(-size * 0.85, -size * 0.35, -size * 0.55, -size * 1.05, 0, -size * 0.4);
    ctx.bezierCurveTo(size * 0.55, -size * 1.05, size * 0.85, -size * 0.35, 0, size * 0.35);
    ctx.fill();
    ctx.restore();
  }

  function createHeart(randomY = false) {
    const colors = ["#ff9bb3", "#ffd1dc", "#f0b7a4", "#ff4d79", "#ffe6eb"];
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : h + 20,
      size: 6 + Math.random() * 14,
      vy: 0.4 + Math.random() * 1.1,
      sway: 0.4 + Math.random() * 1.0,
      phase: Math.random() * Math.PI * 2,
      rot: (Math.random() - 0.5) * 0.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 0.16 + Math.random() * 0.42
    };
  }

  function initHearts() {
    hearts.length = 0;
    const count = prefersReducedMotion ? 16 : Math.min(58, Math.max(28, Math.floor((w * h) / 24000)));
    for (let i = 0; i < count; i++) hearts.push(createHeart(true));
  }

  function spawnHeartBurst(x, y, count = 24) {
    const colors = ["#ff4d79", "#ffb3c6", "#f0b7a4", "#ffffff", "#ff7597"];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 1.6 + Math.random() * 4.4;
      bursts.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.1,
        size: 6 + Math.random() * 11,
        rot: (Math.random() - 0.5) * 0.8,
        life: 1,
        decay: 0.015 + Math.random() * 0.014,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  let frame = 0;
  function animate() {
    frame++;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < hearts.length; i++) {
      const ht = hearts[i];
      if (!prefersReducedMotion) {
        ht.y -= ht.vy;
        ht.x += Math.sin(frame * 0.016 + ht.phase) * ht.sway;
        if (mouse.active) {
          const dx = ht.x - mouse.x;
          const dy = ht.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < 140 && d > 1) {
            ht.x += (dx / d) * (1 - d / 140) * 2.2;
            ht.y += (dy / d) * (1 - d / 140) * 2.2;
          }
        }
        if (ht.y < -25) hearts[i] = createHeart(false);
      }
      drawHeart(ht.x, ht.y, ht.size, ht.rot + Math.sin(frame * 0.02 + ht.phase) * 0.14, ht.color, ht.alpha);
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.vx *= 0.98;
      p.life -= p.decay;
      if (p.life <= 0) { bursts.splice(i, 1); continue; }
      drawHeart(p.x, p.y, p.size, p.rot, p.color, p.life);
    }

    if (celebrationTriggered && !prefersReducedMotion && frame % 36 === 0) {
      spawnHeartBurst(w * (0.18 + Math.random() * 0.64), h * (0.2 + Math.random() * 0.5), 26);
    }

    requestAnimationFrame(animate);
  }

  let factIdx = 0;
  factEl.textContent = FUN_FACTS[0];
  setInterval(() => {
    factIdx = (factIdx + 1) % FUN_FACTS.length;
    factEl.classList.add("fading");
    setTimeout(() => {
      factEl.textContent = FUN_FACTS[factIdx];
      factEl.classList.remove("fading");
    }, prefersReducedMotion ? 0 : 320);
  }, 6000);

  let lastFinalSec = null;
  function tick() {
    const now = new Date();
    const info = getTargetInfo(now);

    if (info.isCelebration) {
      if (!celebrationTriggered) {
        celebrationTriggered = true;
        document.body.classList.remove("final-ten");
        celebrationEl.hidden = false;
        stageEl.style.opacity = "0.18";
        progressFill.style.width = "100%";
        progressPercent.textContent = "100%";
        [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => playHarpNote(f, i * 0.14, 0.075));
        if (!prefersReducedMotion) spawnHeartBurst(w * 0.5, h * 0.45, 54);
      }
      return;
    }

    if (celebrationTriggered) {
      celebrationTriggered = false;
      celebrationEl.hidden = true;
      stageEl.style.opacity = "1";
    }

    targetDateLabel.textContent = isTestMode
      ? `Test Mode (${testSeconds}s Preview)`
      : `February 14, ${info.year}`;

    const diffMs = Math.max(0, info.target.getTime() - now.getTime());
    const totalSec = Math.ceil(diffMs / 1000);
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs / 3600000) % 24);
    const minutes = Math.floor((diffMs / 60000) % 60);
    const seconds = Math.floor((diffMs / 1000) % 60);

    const p2 = (n) => String(n).padStart(2, "0");
    renderDigits("days", days >= 100 ? String(days) : p2(days));
    renderDigits("hours", p2(hours));
    renderDigits("minutes", p2(minutes));
    renderDigits("seconds", p2(seconds));

    const span = Math.max(1, info.target.getTime() - info.prev.getTime());
    const pct = Math.min(100, Math.max(0, ((now.getTime() - info.prev.getTime()) / span) * 100));
    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressPercent.textContent = `${pct.toFixed(1)}%`;
    progressLabel.textContent = isTestMode ? "Love preview progress" : `Journey to Valentine's Day ${info.year}`;

    if (totalSec <= 10 && totalSec > 0) {
      milestoneBadge.textContent = "♥ Final 10 Seconds ♥";
      milestoneBadge.hidden = false;
      document.body.classList.add("final-ten");
      if (lastFinalSec !== totalSec) {
        lastFinalSec = totalSec;
        finalPulseEl.textContent = String(totalSec);
        finalPulseEl.classList.remove("pop");
        void finalPulseEl.offsetWidth;
        finalPulseEl.classList.add("pop");
        playHarpNote(523.25 + (10 - totalSec) * 35, 0, 0.065);
      }
    } else {
      document.body.classList.remove("final-ten");
      lastFinalSec = null;
      if ([100, 50, 10, 1].includes(days)) {
        milestoneBadge.textContent = days === 1 ? "♥ Tomorrow Is Valentine's Day ♥" : `♥ ${days} Days Until Valentine's Day ♥`;
        milestoneBadge.hidden = false;
      } else {
        milestoneBadge.hidden = true;
      }
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  soundBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.title = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) { ensureAudio(); playRomanticPluck(); showToast("Soft harp chimes enabled"); }
    else showToast("Sound muted");
  });

  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(window.location.href); showToast("Valentine link copied!"); }
    catch { showToast("Copy URL from address bar"); }
  });

  fullscreenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => document.body.classList.toggle("is-fullscreen", Boolean(document.fullscreenElement)));

  window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
  window.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".controls")) return;
    spawnHeartBurst(e.clientX, e.clientY, 24);
    if (soundEnabled) { ensureAudio(); playRomanticPluck(); }
  });
  window.addEventListener("resize", () => { resize(); initHearts(); });

  resize();
  initHearts();
  animate();
  tick();
  setInterval(tick, 200);
})();
