# Sanjarbek & Marjona — to'y taklifnomasi (sanjar-marjona.sanjarbekr.uz)

Telefon uchun taklifnoma: «Taklifnomani oçiş» → musiqa boshlanadi, yuqori o'ng burchakda ovoz tugmasi.
Mehmonlar tilak yozadi → tilak avval Telegram botga keladi → «✅ Tasdiqlaş» bosilsa saytda ko'rinadi, «❌ Rad etiş» bosilsa ko'rinmaydi.

- **Musiqa:** papkaga `musiqa.mp3` nomi bilan qo'shiq qo'ying (3–6 MB yetarli).
- **Matnlar:** `index.html` da; sana va xarita nuqtasi `script.js` boshida. Dizayn — `styles.css`, oltin changlar va muhr uchqunlari — `effects.js`.
- **Telegram havola rasmi:** `assets/og.jpg` (`tools/og.html` dan yasalgan).
- **Adminlar:** `.env` dagi `ADMIN_IDS`. Bir admin tasdiqlasa, ikkinchisida ham yangilanadi (kim bosgani yoziladi).
- **Botdagi buyruq:** `/kutilmoqda` — hali javob berilmagan tilaklarni qayta yuboradi.
- Tasdiqlangan tilakni keyin ham «🙈 Saytdan yaşiriş» tugmasi bilan olib tashlash mumkin.

## Serverga chiqarish
1. @BotFather → `/newbot` → yangi bot (masalan `sanjar_marjona_bot`) tokenini oling.
2. GitHub'da **private** `toy` repo, Mac'dan push.
3. Botga siz va kelin `/start` yozasiz — bot har biringizga ID raqamni aytadi.
4. Serverda: `git clone`, `cp .env.example .env` (token + `ADMIN_IDS=sizniki,kelinniki`), `docker compose up -d --build`.
5. Tunnel: `cloudflared/config.yml` da `sanjar-marjona.<domen>` → `http://toy:80` (wildcard'dan oldin).
