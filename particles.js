/**
 * FloidHub — 60FPS Lightweight Ambient Particle Engine
 * Hemat baterai Android & otomatis berhenti saat layar tidak aktif.
 */

window.FloidParticles = (function () {
  const canvas = document.getElementById("ambientParticles");
  if (!canvas) return { start() {}, stop() {} };

  const ctx = canvas.getContext("2d", { alpha: true });
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let rafId = null;

  const COLORS = [
    "rgba(56, 189, 248, 0.55)",
    "rgba(129, 140, 248, 0.5)",
    "rgba(232, 121, 249, 0.45)"
  ];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createParticles() {
    const count = prefersReduced ? 8 : Math.min(26, Math.floor((width * height) / 16000));
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.1 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -0.12 - Math.random() * 0.25,
        color: COLORS[i % COLORS.length]
      });
    }
  }

  function step() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.y < -10) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(step);
  }

  function start() {
    if (rafId) return;
    resize();
    if (!particles.length) createParticles();
    rafId = window.requestAnimationFrame(step);
  }

  function stop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  window.addEventListener("resize", () => {
    resize();
    createParticles();
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  return { start, stop };
})();
