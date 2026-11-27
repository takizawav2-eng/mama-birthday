/* ============================================================
   Сайт-поздравление для мамы — ванильный JavaScript
   Было: React + framer-motion + next/image + next/font
   Стало: обычные DOM-события, CSS-анимации, Canvas и Web Audio
   ============================================================ */
(function () {
  "use strict";

  /* ---------------- утилиты ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const haptic = (pattern) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(pattern === undefined ? 24 : pattern);
      } catch (e) {
        /* вибрация не критична */
      }
    }
  };

  /* мгновенный переход к началу экрана: html { scroll-behavior: smooth }
     иначе превращает смену сцены в долгую прокрутку */
  function jumpToTop() {
    const html = document.documentElement;
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    html.style.scrollBehavior = previous;
  }

  /* ============================================================
     1. Музыка и звуки интерфейса (было: lib/birthday/music.ts)
     ============================================================ */
  const music = (function () {
    const TRACK_URL = "assets/music/gentle-lullaby.mp3";
    const MUSIC_VOLUME = 0.86;

    let audio = null;
    let sfx = null;
    let sfxMaster = null;
    let on = false;

    function fadeVolume(el, to, ms, done) {
      const from = el.volume;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        const eased = k * k * (3 - 2 * k);
        el.volume = Math.max(0, Math.min(1, from + (to - from) * eased));
        if (k < 1) requestAnimationFrame(step);
        else if (done) done();
      };
      requestAnimationFrame(step);
    }

    function ensureAudio() {
      if (audio) return;
      const a = new Audio(TRACK_URL);
      a.loop = true;
      a.preload = "auto";
      a.volume = 0;
      audio = a;
    }

    function ensureSfx() {
      if (sfx) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      sfx = new Ctx();
      sfxMaster = sfx.createGain();
      sfxMaster.gain.value = 0.5;
      const filter = sfx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2800;
      filter.Q.value = 0.4;
      sfxMaster.connect(filter);
      filter.connect(sfx.destination);
    }

    function start() {
      ensureAudio();
      if (!audio) return Promise.resolve(false);
      // play() должен вызываться прямо из обработчика жеста
      return audio
        .play()
        .then(() => {
          on = true;
          fadeVolume(audio, MUSIC_VOLUME, 1600);
          return true;
        })
        .catch(() => false);
    }

    function stop() {
      on = false;
      if (audio) {
        fadeVolume(audio, 0, 700, () => {
          if (!on && audio) audio.pause();
        });
      }
    }

    function toggle() {
      if (on) {
        stop();
        return Promise.resolve(false);
      }
      return start();
    }

    function handleVisibility(visible) {
      if (!audio) return;
      if (!visible) {
        audio.pause();
      } else if (on) {
        audio.play().catch(() => {});
      }
    }

    function bell(freq, when, duration, volume) {
      if (!sfx || !sfxMaster) return;
      const osc = sfx.createOscillator();
      const gain = sfx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(volume, when + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(gain);
      gain.connect(sfxMaster);
      osc.start(when);
      osc.stop(when + duration + 0.05);

      // лёгкое сияние октавой выше
      const shimmer = sfx.createOscillator();
      const shimmerGain = sfx.createGain();
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(freq * 2.003, when);
      shimmerGain.gain.setValueAtTime(0.0001, when);
      shimmerGain.gain.exponentialRampToValueAtTime(volume * 0.12, when + 0.09);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, when + duration * 0.75);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(sfxMaster);
      shimmer.start(when);
      shimmer.stop(when + duration + 0.05);
    }

    function softChord(freqs, when, duration, volume) {
      if (!sfx || !sfxMaster) return;
      freqs.forEach((freq) => {
        const osc = sfx.createOscillator();
        const gain = sfx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, when);
        osc.detune.setValueAtTime(-4, when);
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(volume, when + 0.5);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
        osc.connect(gain);
        gain.connect(sfxMaster);
        osc.start(when);
        osc.stop(when + duration + 0.1);
      });
    }

    function sfxNow() {
      ensureSfx();
      if (sfx && sfx.state === "suspended") sfx.resume().catch(() => {});
      return sfx ? sfx.currentTime + 0.02 : -1;
    }

    return {
      warmup: ensureAudio,
      start,
      stop,
      toggle,
      handleVisibility,
      get isOn() {
        return on;
      },
      // нежный перезвон (фа мажор: F6–A6–C7)
      chime() {
        const now = sfxNow();
        if (now < 0) return;
        [1396.9, 1760.0, 2093.0].forEach((f, i) => bell(f, now + i * 0.085, 0.7, 0.028));
      },
      // тёплый аккорд для финала
      swell() {
        const now = sfxNow();
        if (now < 0) return;
        [349.23, 440.0, 523.25, 698.46, 880.0, 1046.5, 1396.9].forEach((f, i) =>
          bell(f, now + i * 0.11, 1.8, 0.045)
        );
        softChord([174.61, 261.63, 349.23], now, 4.5, 0.02);
      },
      // мягкий «поп» — открытие подарка
      pop() {
        ensureSfx();
        if (!sfx || !sfxMaster) return;
        if (sfx.state === "suspended") sfx.resume().catch(() => {});
        const now = sfx.currentTime;
        const osc = sfx.createOscillator();
        const gain = sfx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.18);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        osc.connect(gain);
        gain.connect(sfxMaster);
        osc.start(now);
        osc.stop(now + 0.35);
      },
    };
  })();

  /* ============================================================
     2. Canvas-движок частиц (было: lib/birthday/fx.ts)
     ============================================================ */
  const fx = (function () {
    const PETAL_COLORS = ["#f7c5d4", "#f2aec3", "#ee9db6", "#fadce5", "#f6b8ca", "#fbd0dd"];
    const CONFETTI_COLORS = ["#f9a8c7", "#ffd166", "#ff7eb3", "#ffffff", "#f6c1d5", "#e8b84b", "#ffb3c8", "#fde2e4"];
    const HEART_COLORS = ["#e5698f", "#ef87a8", "#d94f7c", "#f7a8c3", "#e75480", "#ff8fab"];
    const SPARK_COLORS = ["#ffd166", "#ff8fab", "#ffffff", "#ffe3ec", "#e8b84b", "#ffc2d4"];
    const BALLOON_COLORS = ["#f6a5bd", "#fbd0dd", "#ffd166", "#f3c4e0", "#ffffff", "#f9c8d8"];

    const noop = {
      burstConfetti() {},
      burstHearts() {},
      firework() {},
      heartRain() {},
      balloons() {},
      finaleSparkles() {},
      setPetalRate() {},
      destroy() {},
    };

    const canvas = document.getElementById("fx-canvas");
    if (!canvas) return noop;
    const ctx = canvas.getContext("2d");
    if (!ctx) return noop;

    const reduced = prefersReduced;
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;
    let last = performance.now();
    let time = 0;

    let petalRate = 1;
    let petalAcc = 0;
    let flyAcc = 0;
    let heartRainUntil = 0;
    let balloonQueue = 0;
    let balloonAcc = 0;
    let finaleSparkleUntil = 0;

    const parts = [];

    function makeGlowSprite(r, g, b) {
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 48;
      const cctx = c.getContext("2d");
      const grad = cctx.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(0.35, `rgba(${r},${g},${b},0.55)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      cctx.fillStyle = grad;
      cctx.fillRect(0, 0, 48, 48);
      return c;
    }

    const glowGold = makeGlowSprite(255, 214, 140);
    const glowPink = makeGlowSprite(255, 170, 200);
    const glowWhite = makeGlowSprite(255, 255, 255);

    function drawHeartPath(c, s) {
      c.beginPath();
      c.moveTo(0, -s * 0.55);
      c.bezierCurveTo(s * 0.5, -s * 1.05, s * 1.05, -s * 0.35, 0, s * 0.75);
      c.bezierCurveTo(-s * 1.05, -s * 0.35, -s * 0.5, -s * 1.05, 0, -s * 0.55);
      c.closePath();
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function baseParticle(kind) {
      return {
        kind,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 8,
        rot: 0,
        vr: 0,
        life: 1,
        maxLife: 1,
        color: "#f2aec3",
        sway: rand(0, Math.PI * 2),
        swayAmp: rand(18, 42),
        swaySpeed: rand(0.8, 1.6),
        gravity: 0,
        drag: 1,
        seed: rand(0, 100),
        px: 0,
        py: 0,
        targetY: 0,
        exploded: false,
        scaleFlip: rand(0.85, 1.15),
      };
    }

    function spawnPetal() {
      const p = baseParticle("petal");
      p.x = rand(-30, w + 30);
      p.y = rand(-40, -15);
      p.vx = rand(-14, 14);
      p.vy = rand(38, 75);
      p.size = rand(5.5, 11);
      p.rot = rand(0, Math.PI * 2);
      p.vr = rand(-1.6, 1.6);
      p.maxLife = Infinity;
      p.life = Infinity;
      p.color = pick(PETAL_COLORS);
      parts.push(p);
    }

    function spawnFly() {
      const p = baseParticle("fly");
      p.x = rand(0, w);
      p.y = rand(h * 0.15, h);
      p.vy = rand(-16, -6);
      p.vx = rand(-8, 8);
      p.size = rand(1.2, 2.6);
      p.maxLife = rand(5, 9);
      p.life = p.maxLife;
      p.color = Math.random() < 0.55 ? "gold" : Math.random() < 0.5 ? "pink" : "white";
      parts.push(p);
    }

    function burstConfetti(x, y, count, power) {
      count = count || 90;
      power = power || 1;
      if (reduced) count = Math.min(count, 20);
      for (let i = 0; i < count; i++) {
        const p = baseParticle("confetti");
        const angle = rand(-Math.PI, 0) + rand(-0.55, 0.55);
        const speed = rand(120, 340) * power;
        p.x = x + rand(-8, 8);
        p.y = y + rand(-8, 8);
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.gravity = 460;
        p.drag = 0.9885;
        p.size = rand(5, 9);
        p.rot = rand(0, Math.PI * 2);
        p.vr = rand(-9, 9);
        p.maxLife = rand(1.6, 2.6);
        p.life = p.maxLife;
        p.color = pick(CONFETTI_COLORS);
        p.scaleFlip = rand(0.4, 1);
        parts.push(p);
      }
    }

    function burstHearts(x, y, count, power) {
      count = count || 14;
      power = power || 1;
      if (reduced) count = Math.min(count, 5);
      for (let i = 0; i < count; i++) {
        const p = baseParticle("heart");
        const angle = rand(-Math.PI * 0.92, -Math.PI * 0.08);
        const speed = rand(70, 190) * power;
        p.x = x + rand(-14, 14);
        p.y = y + rand(-10, 10);
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.gravity = 60;
        p.size = rand(5, 12);
        p.rot = rand(-0.4, 0.4);
        p.vr = rand(-1.2, 1.2);
        p.maxLife = rand(1.4, 2.4);
        p.life = p.maxLife;
        p.color = pick(HEART_COLORS);
        parts.push(p);
      }
    }

    function firework(x, y) {
      if (reduced) return;
      const p = baseParticle("rocket");
      p.x = x === undefined ? rand(w * 0.18, w * 0.82) : x;
      p.y = h + 12;
      p.vy = -rand(h * 0.62, h * 0.8);
      p.targetY = y === undefined ? rand(h * 0.16, h * 0.4) : y;
      p.size = 2.4;
      p.color = pick(SPARK_COLORS);
      // хвост рисуется от (px, py) — без этого первая линия летела от левого края экрана
      p.px = p.x;
      p.py = p.y;
      parts.push(p);
    }

    function heartRain(ms) {
      heartRainUntil = Math.max(heartRainUntil, time * 1000 + ms);
    }

    function balloons(count) {
      balloonQueue += count;
    }

    function finaleSparkles(ms) {
      finaleSparkleUntil = Math.max(finaleSparkleUntil, time * 1000 + ms);
    }

    function spawnBalloon() {
      const p = baseParticle("balloon");
      p.x = rand(w * 0.08, w * 0.92);
      p.y = h + 60;
      p.vy = -rand(34, 62);
      p.size = rand(16, 26);
      p.maxLife = Infinity;
      p.life = Infinity;
      p.color = pick(BALLOON_COLORS);
      parts.push(p);
    }

    function explode(p) {
      const n = reduced ? 24 : Math.floor(rand(56, 84));
      const baseHue = pick(SPARK_COLORS);
      for (let i = 0; i < n; i++) {
        const s = baseParticle("spark");
        const angle = (i / n) * Math.PI * 2 + rand(-0.08, 0.08);
        const speed = rand(50, 235);
        s.x = p.x;
        s.y = p.y;
        s.px = p.x;
        s.py = p.y;
        s.vx = Math.cos(angle) * speed;
        s.vy = Math.sin(angle) * speed;
        s.gravity = 130;
        s.drag = 0.986;
        s.size = rand(1.2, 2.6);
        s.maxLife = rand(0.9, 1.7);
        s.life = s.maxLife;
        s.color = Math.random() < 0.72 ? baseHue : pick(SPARK_COLORS);
        parts.push(s);
      }
      const flash = baseParticle("spark");
      flash.x = p.x;
      flash.y = p.y;
      flash.px = p.x;
      flash.py = p.y;
      flash.size = 26;
      flash.maxLife = 0.22;
      flash.life = 0.22;
      flash.color = "#fff7fa";
      parts.push(flash);
    }

    function step(dt) {
      if (!reduced) {
        petalAcc += dt * 0.85 * petalRate;
        while (petalAcc >= 1) {
          spawnPetal();
          petalAcc -= 1;
        }

        let flyCount = 0;
        for (let i = 0; i < parts.length; i++) if (parts[i].kind === "fly") flyCount++;
        if (flyCount < 22) {
          flyAcc += dt * 3.2;
          while (flyAcc >= 1 && flyCount < 22) {
            spawnFly();
            flyAcc -= 1;
            flyCount++;
          }
        }

        if (time * 1000 < heartRainUntil && Math.random() < dt * 3.4) {
          const p = baseParticle("heart");
          p.x = rand(w * 0.06, w * 0.94);
          p.y = -16;
          p.vy = rand(70, 130);
          p.vx = rand(-18, 18);
          p.size = rand(6, 13);
          p.maxLife = 7;
          p.life = 7;
          p.color = pick(HEART_COLORS);
          parts.push(p);
        }

        if (balloonQueue > 0) {
          balloonAcc += dt * 3;
          while (balloonAcc >= 1 && balloonQueue > 0) {
            spawnBalloon();
            balloonQueue -= 1;
            balloonAcc -= 1;
          }
        }

        if (time * 1000 < finaleSparkleUntil && Math.random() < dt * 2.2) {
          burstHearts(rand(w * 0.15, w * 0.85), rand(h * 0.25, h * 0.7), 3, 0.5);
        }
      }

      const out = [];
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        switch (p.kind) {
          case "petal":
            p.y += p.vy * dt;
            p.x += p.vx * dt + Math.sin(time * p.swaySpeed + p.sway) * p.swayAmp * dt;
            p.rot += p.vr * dt;
            if (p.y > h + 30) p.life = 0;
            break;
          case "fly":
            p.x += p.vx * dt + Math.sin(time * p.swaySpeed + p.sway) * 12 * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            break;
          case "confetti":
            p.vy += p.gravity * dt;
            p.vx *= p.drag;
            p.vy *= p.drag;
            p.x += p.vx * dt + Math.sin(time * 6 + p.seed) * 14 * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            p.life -= dt;
            if (p.y > h + 24) p.life = 0;
            break;
          case "heart":
            p.vy += p.gravity * dt;
            p.x += p.vx * dt + Math.sin(time * 3.4 + p.sway) * 22 * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            p.life -= dt;
            if (p.y > h + 30) p.life = 0;
            break;
          case "rocket":
            p.py = p.y;
            p.y += p.vy * dt;
            p.vy += 90 * dt;
            if (!reduced && Math.random() < 0.55) {
              const t = baseParticle("spark");
              t.x = p.x + rand(-1.5, 1.5);
              t.y = p.y;
              t.px = t.x;
              t.py = t.y;
              t.vx = rand(-14, 14);
              t.vy = rand(8, 36);
              t.size = rand(0.8, 1.6);
              t.maxLife = 0.4;
              t.life = 0.4;
              t.color = "#ffd9a8";
              parts.push(t);
            }
            if (p.y <= p.targetY) {
              explode(p);
              p.life = 0;
            }
            break;
          case "spark":
            p.px = p.x;
            p.py = p.y;
            p.vy += p.gravity * dt;
            p.vx *= p.drag;
            p.vy *= p.drag;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            break;
          case "balloon":
            p.x += Math.sin(time * p.swaySpeed + p.sway) * 24 * dt;
            p.y += p.vy * dt;
            if (p.y < -80) p.life = 0;
            break;
        }
        if (p.life > 0) out.push(p);
      }
      parts.length = 0;
      for (let i = 0; i < out.length; i++) parts.push(out[i]);
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const lifeRatio = p.maxLife === Infinity ? 1 : Math.max(p.life / p.maxLife, 0);
        ctx.save();
        switch (p.kind) {
          case "petal": {
            ctx.globalAlpha = 0.8;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, 0.72 * p.scaleFlip);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.bezierCurveTo(p.size * 1.15, -p.size * 0.35, p.size * 0.85, p.size * 0.7, 0, p.size);
            ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.7, -p.size * 1.15, -p.size * 0.35, 0, -p.size);
            ctx.fill();
            ctx.globalAlpha = 0.35;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.7);
            ctx.bezierCurveTo(p.size * 0.5, -p.size * 0.2, p.size * 0.4, p.size * 0.4, 0, p.size * 0.7);
            ctx.fill();
            break;
          }
          case "fly": {
            const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + p.seed));
            const fade = Math.min(1, lifeRatio * 3);
            ctx.globalAlpha = tw * fade * 0.9;
            const sprite = p.color === "gold" ? glowGold : p.color === "pink" ? glowPink : glowWhite;
            const s = p.size * 7;
            ctx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s);
            break;
          }
          case "confetti": {
            const fade = Math.min(1, p.life / 0.5);
            ctx.globalAlpha = fade;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, Math.sin(time * 7 + p.seed) * p.scaleFlip);
            ctx.fillStyle = p.color;
            if (p.seed % 2 < 1) {
              ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
          case "heart": {
            const fade = Math.min(1, p.life / 0.6);
            ctx.globalAlpha = fade * 0.95;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            const beat = 1 + 0.08 * Math.sin(time * 8 + p.seed);
            drawHeartPath(ctx, p.size * beat);
            ctx.fill();
            break;
          }
          case "rocket": {
            ctx.globalAlpha = 0.95;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p.px, p.py);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            break;
          }
          case "spark": {
            const fade = lifeRatio;
            const twinkle = p.size > 10 ? 1 : 0.55 + 0.45 * Math.sin(time * 22 + p.seed);
            ctx.globalAlpha = Math.max(fade * twinkle, 0);
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p.px, p.py);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            break;
          }
          case "balloon": {
            ctx.translate(p.x, p.y);
            // ниточка
            ctx.strokeStyle = "rgba(190,120,150,0.5)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, p.size * 1.28);
            ctx.quadraticCurveTo(p.size * 0.25, p.size * 1.8, 0, p.size * 2.3);
            ctx.stroke();
            // шар
            const grad = ctx.createRadialGradient(
              -p.size * 0.35,
              -p.size * 0.4,
              1,
              0,
              0,
              p.size * 1.25
            );
            grad.addColorStop(0, "#ffffff");
            grad.addColorStop(0.25, p.color);
            grad.addColorStop(1, p.color);
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 0.92, p.size * 1.12, 0, 0, Math.PI * 2);
            ctx.fill();
            // узелок
            ctx.beginPath();
            ctx.moveTo(-p.size * 0.14, p.size * 1.1);
            ctx.lineTo(p.size * 0.14, p.size * 1.1);
            ctx.lineTo(0, p.size * 1.32);
            ctx.closePath();
            ctx.fill();
            break;
          }
        }
        ctx.restore();
      }
    }

    function loop(t) {
      if (!running) return;
      const dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      time += dt;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      burstConfetti,
      burstHearts,
      firework,
      heartRain,
      balloons,
      finaleSparkles,
      setPetalRate(mult) {
        petalRate = mult;
      },
      get reduced() {
        return reduced;
      },
      destroy() {
        running = false;
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
      },
    };
  })();

  /* ============================================================
     3. След из сердечек при касании (было: TouchHearts.tsx)
     ============================================================ */
  (function touchHearts() {
    const layer = document.getElementById("touch-layer");
    if (!layer || prefersReduced) return;

    const GLYPHS = ["♡", "✦", "❀", "♡", "✧"];
    const COLORS = ["#e5698f", "#f2a0bc", "#e8b84b", "#f7c5d4", "#ef87a8"];
    let lastSpawn = 0;

    window.addEventListener(
      "pointerdown",
      (e) => {
        const now = performance.now();
        if (now - lastSpawn < 90) return;
        lastSpawn = now;

        const count = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i++) {
          const el = document.createElement("span");
          el.textContent = pick(GLYPHS);
          el.setAttribute("aria-hidden", "true");
          el.style.cssText =
            "position:absolute;" +
            "left:" + e.clientX + "px;" +
            "top:" + e.clientY + "px;" +
            "font-size:" + (10 + Math.random() * 12) + "px;" +
            "color:" + pick(COLORS) + ";" +
            "pointer-events:none;user-select:none;" +
            "text-shadow:0 0 6px rgba(255,255,255,.9);" +
            "will-change:transform,opacity;";
          layer.appendChild(el);

          const dx = (Math.random() - 0.5) * 90;
          const dy = -30 - Math.random() * 70;
          const rot = (Math.random() - 0.5) * 120;
          const anim = el.animate(
            [
              { transform: "translate(-50%,-50%) scale(0.2) rotate(0deg)", opacity: 1 },
              {
                transform:
                  "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px)) scale(1.15) rotate(" + rot + "deg)",
                opacity: 0,
              },
            ],
            { duration: 650 + Math.random() * 350, easing: "cubic-bezier(.2,.7,.3,1)" }
          );
          anim.onfinish = () => el.remove();
        }
      },
      { passive: true }
    );
  })();

  /* ============================================================
     4. Экраны: роутер и прогресс (было: page.tsx + TopBar.tsx)
     ============================================================ */
  const STAGES = ["intro", "letter", "memories", "reasons", "finale"];
  const STAGE_LABELS = ["начало", "письмо", "воспоминания", "причины", "сюрприз"];

  let currentStage = "intro";

  const stageEl = (name) => $(`.stage[data-stage="${name}"]`);
  const progressEl = document.getElementById("progress");
  const progressHearts = $$(".progress-heart");

  function updateChrome() {
    const idx = STAGES.indexOf(currentStage);
    progressHearts.forEach((heart, i) => heart.classList.toggle("is-on", i <= idx));
    if (progressEl) {
      progressEl.setAttribute("aria-label", "Этап " + (idx + 1) + " из 5: " + STAGE_LABELS[idx]);
    }
    document.body.dataset.stage = currentStage;
  }

  /* появление секций при прокрутке */
  const revealObserver =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                revealObserver.unobserve(entry.target);
              }
            });
          },
          { rootMargin: "0px 0px -60px 0px", threshold: 0.05 }
        )
      : null;

  function observeReveals(root) {
    $$(".reveal", root || document).forEach((el) => {
      if (el.classList.contains("in-view")) return;
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add("in-view");
    });
  }

  function resetReveals(root) {
    $$(".reveal", root || document).forEach((el) => {
      el.classList.remove("in-view");
      if (revealObserver) revealObserver.unobserve(el);
    });
  }

  function onStageEnter(name) {
    fx.setPetalRate(name === "letter" ? 2.2 : 1);
    observeReveals(stageEl(name));
  }

  function go(name) {
    if (name === currentStage) return;
    const from = stageEl(currentStage);
    const to = stageEl(name);
    if (!to) return;

    const reveal = () => {
      if (from) {
        from.classList.remove("is-active", "is-leaving");
        from.hidden = true;
      }
      to.hidden = false;
      to.classList.remove("is-active");
      void to.offsetWidth; // перезапускаем анимации появления
      to.classList.add("is-active");

      currentStage = name;
      updateChrome();
      jumpToTop();
      requestAnimationFrame(() => onStageEnter(name));
    };

    if (from) {
      from.classList.add("is-leaving");
      window.setTimeout(reveal, 280);
    } else {
      reveal();
    }
  }

  $$("[data-next]").forEach((btn) => {
    btn.addEventListener("click", () => {
      haptic(14);
      music.chime();
      go(btn.dataset.next);
    });
  });

  /* ============================================================
     5. Экран «Начало»: подарок (было: IntroScreen + GiftBox)
     ============================================================ */
  const giftIntro = document.getElementById("gift-intro");
  const openGiftBtn = document.getElementById("open-gift");
  const introNote = document.getElementById("intro-note");
  let introOpening = false;

  function openIntroGift() {
    if (introOpening) return;
    introOpening = true;

    haptic([18, 40, 26]);
    music.pop();

    giftIntro.dataset.state = "shaking";
    if (openGiftBtn) {
      openGiftBtn.disabled = true;
      $(".btn-label", openGiftBtn).textContent = "Секундочку…";
    }
    if (introNote) introNote.textContent = "держись, начинается праздник!";

    window.setTimeout(() => {
      giftIntro.dataset.state = "open";
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.42;
      fx.burstConfetti(cx, cy, 130, 1.15);
      fx.burstHearts(cx, cy, 18, 1.1);
      fx.firework(cx - 90, cy - 40);
      fx.firework(cx + 90, cy - 60);
      haptic([30, 30, 30, 30, 60]);
    }, 620);

    window.setTimeout(() => go("letter"), 1250);
  }

  if (giftIntro) giftIntro.addEventListener("click", openIntroGift);
  if (openGiftBtn) openGiftBtn.addEventListener("click", openIntroGift);

  /* ============================================================
     6. Экран «Письмо»: конверт (было: LetterScreen.tsx)
     ============================================================ */
  const envelope = document.getElementById("envelope");
  const envelopeView = document.getElementById("envelope-view");
  const letterView = document.getElementById("letter-view");
  let letterState = "closed";

  function openEnvelope() {
    if (letterState !== "closed") return;
    haptic([20, 30, 20]);
    music.chime();
    letterState = "opening";
    envelope.dataset.state = "opening";

    window.setTimeout(() => {
      letterState = "open";
      if (envelopeView) envelopeView.hidden = true;
      if (letterView) letterView.hidden = false;
      haptic(30);
      fx.burstHearts(window.innerWidth / 2, window.innerHeight * 0.35, 12, 0.9);
      jumpToTop();
    }, 1650);
  }

  if (envelope) envelope.addEventListener("click", openEnvelope);

  /* ============================================================
     7. Экран «Воспоминания»: поляроиды и лайтбокс
     ============================================================ */
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");
  let lightboxTimer = 0;
  let lastFocused = null;

  function openLightbox(src, caption, alt) {
    if (!lightbox) return;
    lastFocused = document.activeElement;
    lightboxImg.src = src;
    lightboxImg.alt = alt || caption || "";
    lightboxCaption.textContent = caption || "";
    lightbox.setAttribute("aria-label", caption || "Просмотр фотографии");
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    window.clearTimeout(lightboxTimer);
    requestAnimationFrame(() => lightbox.classList.add("is-open"));
    if (lightboxClose) lightboxClose.focus({ preventScroll: true });
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
    lightboxTimer = window.setTimeout(() => {
      lightbox.hidden = true;
      lightboxImg.removeAttribute("src");
    }, 300);
    if (lastFocused && lastFocused.focus) lastFocused.focus({ preventScroll: true });
  }

  $$(".polaroid").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      const mx = (e.clientX - rect.left) / rect.width;
      const my = (e.clientY - rect.top) / rect.height;
      card.style.setProperty("--rx", ((my - 0.5) * -18).toFixed(2) + "deg");
      card.style.setProperty("--ry", ((mx - 0.5) * 22).toFixed(2) + "deg");
    });

    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
    });

    card.addEventListener("click", () => {
      haptic(14);
      music.chime();
      const rect = card.getBoundingClientRect();
      fx.burstHearts(rect.left + rect.width / 2, rect.top + 40, 8, 0.7);
      const img = $("img", card);
      openLightbox(card.dataset.src, card.dataset.caption, img ? img.alt : "");
    });
  });

  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }
  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  /* ============================================================
     8. Экран «Причины»: переворачивающиеся карточки
     ============================================================ */
  const reasonCards = $$(".reason");
  const reasonsCounter = document.getElementById("reasons-counter");
  const openedReasons = new Set();
  let reasonsCelebrated = false;

  function updateReasonsCounter() {
    if (!reasonsCounter) return;
    const total = reasonCards.length;
    const opened = openedReasons.size;
    const complete = opened === total && total > 0;
    reasonsCounter.textContent = complete ? "…и это только начало ♡" : "открыто " + opened + " из " + total;
    reasonsCounter.classList.toggle("is-complete", complete);

    if (complete && !reasonsCelebrated) {
      reasonsCelebrated = true;
      fx.burstConfetti(window.innerWidth / 2, window.innerHeight * 0.3, 70, 0.9);
      haptic([20, 40, 20]);
    }
  }

  reasonCards.forEach((card, index) => {
    card.addEventListener("click", () => {
      const flipped = card.classList.toggle("is-flipped");
      card.setAttribute("aria-pressed", String(flipped));
      if (flipped) {
        haptic(16);
        music.chime();
        openedReasons.add(index);
        updateReasonsCounter();
      }
    });
  });

  /* ============================================================
     9. Финал (было: FinaleScreen.tsx)
     ============================================================ */
  const finaleSealed = document.getElementById("finale-sealed");
  const finaleRevealed = document.getElementById("finale-revealed");
  const giftFinale = document.getElementById("gift-finale");
  const revealBtn = document.getElementById("reveal-btn");
  const finaleSection = stageEl("finale");
  let finaleState = "sealed";

  function revealSurprise() {
    if (finaleState !== "sealed") return;
    finaleState = "shaking";
    haptic([24, 40, 24]);
    if (giftFinale) giftFinale.dataset.state = "shaking";
    if (revealBtn) {
      revealBtn.disabled = true;
      $(".btn-label", revealBtn).textContent = "Смотри…";
    }

    window.setTimeout(() => {
      const cx = window.innerWidth / 2;
      fx.burstConfetti(cx, window.innerHeight * 0.35, 150, 1.25);
      fx.firework(cx - 110, window.innerHeight * 0.22);
      window.setTimeout(() => fx.firework(cx + 110, window.innerHeight * 0.3), 320);
      window.setTimeout(() => fx.firework(cx, window.innerHeight * 0.16), 640);
      fx.heartRain(7000);
      fx.balloons(9);
      fx.finaleSparkles(9000);
      music.swell();
      haptic([40, 60, 40, 60, 120]);

      if (giftFinale) giftFinale.dataset.state = "open";
      if (finaleSection) finaleSection.dataset.state = "revealed";
      if (finaleSealed) finaleSealed.hidden = true;
      if (finaleRevealed) finaleRevealed.hidden = false;
      finaleState = "revealed";
      jumpToTop();
    }, 620);
  }

  if (giftFinale) giftFinale.addEventListener("click", revealSurprise);
  if (revealBtn) revealBtn.addEventListener("click", revealSurprise);

  /* ============================================================
     10. Кнопка музыки и сброс сценария
     ============================================================ */
  const musicBtn = document.getElementById("music-toggle");
  const musicLabel = document.getElementById("music-label");

  function setMusicUI(on) {
    if (musicBtn) {
      musicBtn.classList.toggle("is-playing", on);
      musicBtn.setAttribute("aria-pressed", String(on));
      musicBtn.setAttribute("aria-label", on ? "Выключить музыку" : "Включить музыку");
    }
    if (musicLabel) musicLabel.textContent = on ? "музыка" : "тишина";
  }

  if (musicBtn) {
    musicBtn.addEventListener("click", () => {
      music.toggle().then(setMusicUI);
    });
  }

  music.warmup();

  document.addEventListener("visibilitychange", () => {
    music.handleVisibility(document.visibilityState === "visible");
  });

  function resetIntro() {
    introOpening = false;
    if (giftIntro) giftIntro.dataset.state = "idle";
    if (openGiftBtn) {
      openGiftBtn.disabled = false;
      $(".btn-label", openGiftBtn).textContent = "Открыть подарок";
    }
    if (introNote) introNote.textContent = "нажми на коробочку — и всё начнётся ✨";
  }

  function resetLetter() {
    letterState = "closed";
    if (envelope) envelope.dataset.state = "closed";
    if (envelopeView) envelopeView.hidden = false;
    if (letterView) letterView.hidden = true;
  }

  function resetReasons() {
    reasonCards.forEach((card) => {
      card.classList.remove("is-flipped");
      card.setAttribute("aria-pressed", "false");
    });
    openedReasons.clear();
    reasonsCelebrated = false;
    if (reasonsCounter) {
      reasonsCounter.textContent = "открыто 0 из " + reasonCards.length;
      reasonsCounter.classList.remove("is-complete");
    }
  }

  function resetFinale() {
    finaleState = "sealed";
    if (giftFinale) giftFinale.dataset.state = "idle";
    if (revealBtn) {
      revealBtn.disabled = false;
      $(".btn-label", revealBtn).textContent = "Открыть сюрприз";
    }
    if (finaleSealed) finaleSealed.hidden = false;
    if (finaleRevealed) finaleRevealed.hidden = true;
  }

  const restartBtn = document.getElementById("restart");
  if (restartBtn) {
    restartBtn.addEventListener("click", () => {
      haptic(18);
      music.chime();
      closeLightbox();
      resetIntro();
      resetLetter();
      resetReasons();
      resetFinale();
      resetReveals(document);
      go("intro");
    });
  }

  /* первый запуск */
  updateChrome();
  observeReveals(document);
})();
