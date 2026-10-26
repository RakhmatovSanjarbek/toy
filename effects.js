// Effektlar: oltin zarrachalar, muhr bosilganda uchqunlar, teskari sanoq halqalari
(function () {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = document.getElementById("dust");
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
  const dust = [], sparks = [];

  function resize() {
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  addEventListener("resize", resize);

  // Sekin suzib yuruvchi oltin chang
  const N = calm ? 0 : Math.round(Math.min(46, (W * H) / 9000));
  for (let i = 0; i < N; i++) {
    dust.push({ x: Math.random() * W, y: Math.random() * H, r: 0.4 + Math.random() * 1.6, vy: -(0.08 + Math.random() * 0.25), vx: (Math.random() - 0.5) * 0.12, a: Math.random() * Math.PI * 2, s: 0.006 + Math.random() * 0.014 });
  }

  // Muhr bosilganda uchqunlar
  function burst(x, y) {
    if (calm) return;
    for (let i = 0; i < 70; i++) {
      const ang = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 4.2;
      sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1.2, r: 0.8 + Math.random() * 2.2, life: 1, d: 0.012 + Math.random() * 0.018 });
    }
  }
  const seal = document.getElementById("openBtn");
  seal && seal.addEventListener("click", () => {
    const b = seal.getBoundingClientRect();
    burst(b.left + b.width / 2, b.top + b.height / 2);
  });

  function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of dust) {
      p.a += p.s; p.y += p.vy; p.x += p.vx + Math.sin(p.a) * 0.15;
      if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      const tw = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(p.a * 2));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fillStyle = `rgba(232,205,141,${tw * 0.7})`; ctx.fill();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.06; s.vx *= 0.985; s.life -= s.d;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3);
      g.addColorStop(0, `rgba(255,240,200,${s.life})`); g.addColorStop(1, "rgba(212,176,106,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 3, 0, 6.283); ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  if (!calm) requestAnimationFrame(frame);

  // Teskari sanoq halqalari (raqamlarni script.js yangilaydi, bu yerda faqat halqa)
  const C = 226.2;
  const set = (id, frac) => { const el = document.getElementById(id); if (el) el.style.strokeDashoffset = (C * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1); };
  function rings() {
    const v = (id) => +document.getElementById(id).textContent || 0;
    set("ringD", v("cdD") / 365);
    set("ringH", v("cdH") / 24);
    set("ringM", v("cdM") / 60);
    set("ringS", v("cdS") / 60);
  }
  setInterval(rings, 1000);
  document.addEventListener("taklifnoma:ochildi", () => setTimeout(rings, 400));
})();
