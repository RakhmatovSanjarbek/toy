(function () {
  // ---------- Sozlamalar (kerak bo'lsa shu yerdan o'zgartiring)
  const TOY_VAQTI = new Date("2026-12-12T18:00:00+05:00");
  const LAT = 39.076409, LNG = 66.721208;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const music = $("music");
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 5.3 3 1.7-1.9 3.2-3 5.3-3 3.7 0 5.8 3.9 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>';
  const sound = $("sound");

  $("gmap").href = `https://www.google.com/maps/search/?api=1&query=${LAT},${LNG}`;
  $("ymap").href = `https://yandex.uz/maps/?pt=${LNG},${LAT}&z=17&l=map`;

  // ---------- Musiqa ovozi
  // iPhone'da <audio>.volume ishlamaydi (doim 100%), shuning uchun ovoz Web Audio
  // «gain» orqali boshqariladi. Eski brauzerlarda oddiy volume ishlatiladi.
  let target = 0.6;     // slayderdagi daraja (0..1)
  let muted = false;
  let actx = null, gain = null, fadeTimer = null;
  function setupAudio() {
    if (actx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      actx = new AC();
      const src = actx.createMediaElementSource(music);
      gain = actx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(actx.destination);
      music.volume = 1;
    } catch (e) { actx = null; gain = null; }
  }
  const resume = () => { if (actx && actx.state !== "running") actx.resume().catch(() => {}); };
  function applyVolume(ms = 0) {
    const v = muted ? 0 : target;
    if (gain) {
      const t = actx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      if (ms) gain.gain.linearRampToValueAtTime(v, t + ms / 1000);
      else gain.gain.setValueAtTime(v, t);
      return;
    }
    clearInterval(fadeTimer);
    if (!ms) { music.volume = v; return; }
    const from = music.volume, steps = Math.max(1, Math.round(ms / 40));
    let i = 0;
    fadeTimer = setInterval(() => {
      i++;
      music.volume = Math.min(1, Math.max(0, from + (v - from) * (i / steps)));
      if (i >= steps) clearInterval(fadeTimer);
    }, 40);
  }
  function paintSound() {
    const off = muted || target === 0;
    sound.classList.toggle("muted", off);
    sound.classList.toggle("low", !off && target < 0.45);
    sound.classList.toggle("playing", !music.paused);
    $("muteBtn").textContent = off ? "Yoqiş" : "Öçiriş";
  }
  let musicOk = true;
  music.addEventListener("error", () => { musicOk = false; sound.hidden = true; });

  // ---------- Taklifnomani ochish
  $("openBtn").addEventListener("click", () => {
    if (musicOk && !$("cover").classList.contains("opening")) {
      setupAudio();
      resume();
      if (!gain) music.volume = 0;
      music.play().then(() => { applyVolume(1800); paintSound(); }).catch(() => paintSound());
      sound.hidden = false;
    }
    const cover = $("cover");
    if (cover.classList.contains("opening")) return;
    cover.classList.add("opening"); // dizaynda konvert ochilish animatsiyasi shu klass bilan boshlanadi
    const delay = +(cover.dataset.delay || 0);
    setTimeout(() => {
      cover.classList.add("gone");
      document.body.classList.remove("locked");
      const inv = $("invite");
      inv.classList.add("show");
      inv.removeAttribute("aria-hidden");
      scrollTo(0, 0);
      document.dispatchEvent(new Event("taklifnoma:ochildi"));
      setTimeout(() => cover.remove(), 1300);
    }, delay);
  });

  // ---------- Ovoz paneli (yuqori o'ng burchak)
  const panel = $("soundPanel");
  $("soundBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    resume();
    if (music.paused && musicOk) music.play().catch(() => {});
    panel.hidden = !panel.hidden;
    $("soundBtn").setAttribute("aria-expanded", String(!panel.hidden));
  });
  panel.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => { panel.hidden = true; $("soundBtn").setAttribute("aria-expanded", "false"); });
  $("vol").addEventListener("input", (e) => {
    resume();
    target = e.target.value / 100;
    muted = false;
    applyVolume(0);
    paintSound();
  });
  $("muteBtn").addEventListener("click", () => {
    resume();
    if (muted || target === 0) {
      muted = false;
      if (target === 0) { target = 0.6; $("vol").value = 60; }
      if (music.paused) music.play().catch(() => {});
      applyVolume(600);
    } else {
      muted = true;
      applyVolume(300);
    }
    paintSound();
  });
  music.addEventListener("play", paintSound);
  music.addEventListener("pause", paintSound);
  // Boshqa ilovaga o'tilganda musiqa to'xtaydi, qaytganda davom etadi
  let wasPlaying = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { wasPlaying = !music.paused; music.pause(); }
    else if (wasPlaying) { resume(); music.play().catch(() => {}); }
  });

  // ---------- Teskari sanoq
  function tick() {
    let s = Math.max(0, Math.floor((TOY_VAQTI - Date.now()) / 1000));
    $("cdD").textContent = Math.floor(s / 86400);
    $("cdH").textContent = Math.floor((s % 86400) / 3600);
    $("cdM").textContent = Math.floor((s % 3600) / 60);
    $("cdS").textContent = s % 60;
  }
  tick();
  setInterval(tick, 1000);

  // ---------- Ko'ringanda paydo bo'lish
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))), { threshold: 0.15 });
  document.querySelectorAll(".r").forEach((el) => io.observe(el));

  // ---------- Tilaklar ro'yxati (faqat tasdiqlanganlari)
  async function loadWishes() {
    const box = $("wishList");
    try {
      const r = await fetch("/api/tilaklar", { cache: "no-store" });
      const list = (await r.json()).tilaklar || [];
      box.innerHTML = list.length
        ? list.map((w, k) => `<article class="wish" style="animation-delay:${Math.min(k, 6) * 0.06}s"><p>${esc(w.text)}</p><b>— ${esc(w.name)}</b></article>`).join("")
        : `<p class="wish-empty">Hozirça tilaklar yöq. Birinçi bölib siz yozing!</p>`;
    } catch (e) {
      box.innerHTML = "";
    }
  }
  loadWishes();
  setInterval(loadWishes, 60000);

  // ---------- Kichkina yurakchalar (tilaklar bo'limi ko'rinib turganda, sekin va kamtarona)
  const hearts = $("hearts");
  const COLORS = ["#e57f8a", "#d9707c", "#ee9fa8", "#d8a45e", "#f2a7b4"];
  let heartTimer = null;
  function spawnHeart() {
    if (hearts.childElementCount > 6) return;
    const h = document.createElement("span");
    h.className = "heart";
    const size = 14 + Math.random() * 9;
    h.style.cssText = `width:${size}px;height:${size}px;color:${COLORS[(Math.random() * COLORS.length) | 0]};` +
      `--x1:${(Math.random() * 16 - 8).toFixed(0)}px;--x2:${(Math.random() * 40 - 20).toFixed(0)}px;` +
      `--h:${-(160 + Math.random() * 90).toFixed(0)}px;--r:${(Math.random() * 30 - 15).toFixed(0)}deg;--t:${(2.8 + Math.random() * 1.4).toFixed(2)}s`;
    h.innerHTML = HEART;
    h.addEventListener("animationend", () => h.remove());
    hearts.appendChild(h);
  }
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    new IntersectionObserver((es) => {
      const vis = es[0].isIntersecting;
      clearInterval(heartTimer);
      if (vis) heartTimer = setInterval(() => !document.hidden && spawnHeart(), 1100);
    }, { threshold: 0.1 }).observe($("wishList").parentElement);
  }

  // ---------- Tilak yozish oynasi
  const modal = $("modal");
  const form = $("wishForm");
  const note = $("note");
  function openModal() {
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add("open"));
    setTimeout(() => form.name.focus(), 300);
  }
  function closeModal() {
    modal.classList.remove("open");
    setTimeout(() => (modal.hidden = true), 300);
  }
  $("wishBtn").addEventListener("click", openModal);
  $("closeModal").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => e.target === modal && closeModal());
  addEventListener("keydown", (e) => e.key === "Escape" && !modal.hidden && closeModal());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.name.trim() || !data.text.trim()) {
      note.className = "note bad";
      note.textContent = "Ismingiz va tilakingizni yozing.";
      return;
    }
    const btn = $("sendBtn");
    btn.disabled = true;
    btn.textContent = "Yuborilmoqda…";
    try {
      const r = await fetch("/api/tilaklar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (r.status === 429) throw new Error("limit");
      if (!r.ok) throw new Error(String(r.status));
      form.reset();
      note.className = "note ok";
      note.textContent = "Rahmat! Tilakingiz yetib keldi. Kelin-kuyov körib çiqqaç, u şu yerda körinadi.";
      setTimeout(() => { closeModal(); note.textContent = ""; }, 3500);
    } catch (err) {
      note.className = "note bad";
      note.textContent = err.message === "limit"
        ? "Juda köp urinildi. Birozdan söng qayta urinib köring."
        : "Yuborib bölmadi. Internetni tekşirib, qayta urinib köring.";
    } finally {
      btn.disabled = false;
      btn.textContent = "Yuboriş";
    }
  });
})();
