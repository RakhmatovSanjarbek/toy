"""To'y taklifnomasidagi tilaklar: avval Telegram'dagi adminlarga keladi, tasdiqlangani saytda ko'rinadi.

Faqat Python standart kutubxonasi (sqlite3) — qo'shimcha paket kerak emas.

Sozlash (.env):
  TG_BOT_TOKEN=...          — @BotFather bergan token
  ADMIN_IDS=111111,222222   — adminlarning Telegram ID raqamlari (vergul bilan)

ID raqamni bilish: botga /start yozing — bot ID'ingizni aytadi.
Har bir admin botga kamida bir marta /start bosgan bo'lishi kerak (aks holda Telegram xabar yubormaydi).
Bir admin tasdiqlasa yoki rad etsa, boshqa adminlardagi xabar ham yangilanadi.
"""
import html
import json
import os
import pathlib
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
ADMINS = [int(x) for x in os.environ.get("ADMIN_IDS", "").replace(" ", "").split(",") if x.lstrip("-").isdigit()]
DATA = pathlib.Path(os.environ.get("DATA_DIR", "/data"))
DATA.mkdir(parents=True, exist_ok=True)
DB = DATA / "tilaklar.db"
LIMIT, WINDOW = 5, 3600  # bitta manzildan soatiga 5 ta tilak
hits = defaultdict(deque)
lock = threading.Lock()

STATUS = {"new": "⏳ Kutilmoqda", "ok": "✅ Tasdiqlandi — saytda körinadi", "no": "❌ Rad etildi — saytda körinmaydi"}


def log(*a):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), *a, flush=True)


def db():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    return c


with db() as c:
    c.execute("""CREATE TABLE IF NOT EXISTS tilak (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL, text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        created REAL NOT NULL, decided_by TEXT)""")
    c.execute("""CREATE TABLE IF NOT EXISTS xabar (
        tilak_id INTEGER NOT NULL, chat_id INTEGER NOT NULL, msg_id INTEGER NOT NULL)""")


def tg(method, **params):
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{TOKEN}/{method}",
        data=json.dumps(params).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=params.get("timeout", 0) + 15) as r:
        return json.loads(r.read())


def card(row):
    e = html.escape
    who = f" ({e(row['decided_by'])})" if row["decided_by"] and row["status"] != "new" else ""
    return (f"💌 <b>Yangi tilak</b> #{row['id']}\n\n"
            f"👤 <b>{e(row['name'])}</b>\n\n{e(row['text'])}\n\n"
            f"<i>{STATUS[row['status']]}{who}</i>")


def buttons(row):
    if row["status"] == "new":
        kb = [[{"text": "✅ Tasdiqlaş", "callback_data": f"ok:{row['id']}"},
               {"text": "❌ Rad etiş", "callback_data": f"no:{row['id']}"}]]
    elif row["status"] == "ok":
        kb = [[{"text": "🙈 Saytdan yaşiriş", "callback_data": f"no:{row['id']}"}]]
    else:
        kb = [[{"text": "↩️ Baribir körsatiş", "callback_data": f"ok:{row['id']}"}]]
    return {"inline_keyboard": kb}


def send_to_admins(row):
    """Tilakni hamma adminlarga yuboradi va xabar raqamlarini eslab qoladi."""
    sent = 0
    for chat in ADMINS:
        try:
            res = tg("sendMessage", chat_id=chat, text=card(row), parse_mode="HTML", reply_markup=buttons(row))
            with db() as c:
                c.execute("INSERT INTO xabar VALUES (?, ?, ?)", (row["id"], chat, res["result"]["message_id"]))
            sent += 1
        except (urllib.error.URLError, OSError, KeyError) as err:
            log(f"Admin {chat} ga yuborilmadi (botga /start bosganmi?):", err)
    return sent


def on_callback(q):
    user = q.get("from", {})
    if user.get("id") not in ADMINS:
        tg("answerCallbackQuery", callback_query_id=q["id"], text="Ruxsat yöq")
        return
    try:
        action, wid = q.get("data", "").split(":")
        wid = int(wid)
        assert action in ("ok", "no")
    except (ValueError, AssertionError):
        return
    who = user.get("first_name") or str(user.get("id"))
    with db() as c:
        c.execute("UPDATE tilak SET status=?, decided_by=? WHERE id=?", (action, who, wid))
        row = c.execute("SELECT * FROM tilak WHERE id=?", (wid,)).fetchone()
        msgs = c.execute("SELECT chat_id, msg_id FROM xabar WHERE tilak_id=?", (wid,)).fetchall()
    if not row:
        tg("answerCallbackQuery", callback_query_id=q["id"], text="Tilak topilmadi")
        return
    tg("answerCallbackQuery", callback_query_id=q["id"], text="Tasdiqlandi" if action == "ok" else "Rad etildi")
    pairs = {(m["chat_id"], m["msg_id"]) for m in msgs}
    pairs.add((q["message"]["chat"]["id"], q["message"]["message_id"]))
    for chat, mid in pairs:  # hamma adminlarda bir xil holat ko'rinsin
        try:
            tg("editMessageText", chat_id=chat, message_id=mid, text=card(row), parse_mode="HTML", reply_markup=buttons(row))
        except (urllib.error.URLError, OSError):
            pass
    log(f"Tilak #{wid}: {action} ({who})")


def poll():
    offset = 0
    while True:
        try:
            res = tg("getUpdates", offset=offset, timeout=50, allowed_updates=["message", "callback_query"])
            for u in res.get("result", []):
                offset = u["update_id"] + 1
                if "callback_query" in u:
                    on_callback(u["callback_query"])
                    continue
                m = u.get("message") or {}
                chat = m.get("chat", {}).get("id")
                uid = m.get("from", {}).get("id")
                text = (m.get("text") or "").strip()
                if not chat:
                    continue
                if uid in ADMINS and text == "/kutilmoqda":
                    with db() as c:
                        rows = c.execute("SELECT * FROM tilak WHERE status='new' ORDER BY id").fetchall()
                    if not rows:
                        tg("sendMessage", chat_id=chat, text="Kutilayotgan tilak yöq.")
                    for row in rows:
                        r = tg("sendMessage", chat_id=chat, text=card(row), parse_mode="HTML", reply_markup=buttons(row))
                        with db() as c:
                            c.execute("INSERT INTO xabar VALUES (?, ?, ?)", (row["id"], chat, r["result"]["message_id"]))
                elif uid in ADMINS:
                    tg("sendMessage", chat_id=chat, text="✅ Siz adminsiz. Taklifnomadagi har bir yangi tilak şu yerga keladi.\n\n"
                                                          "/kutilmoqda — javob berilmagan tilaklar")
                else:
                    tg("sendMessage", chat_id=chat, parse_mode="HTML",
                       text=f"Sizning Telegram ID raqamingiz: <code>{uid}</code>\n\n"
                            "Admin bölish uçun şu raqamni Sanjarbekka yuboring.")
        except Exception as e:
            log("polling xatosi:", e)
            time.sleep(5)


def allowed(ip):
    now = time.time()
    with lock:
        q = hits[ip]
        while q and now - q[0] > WINDOW:
            q.popleft()
        if len(q) >= LIMIT:
            return False
        q.append(now)
        return True


class Handler(BaseHTTPRequestHandler):
    server_version = "tilak"

    def reply(self, code, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == "/api/tilaklar":
            with db() as c:
                rows = c.execute("SELECT name, text, created FROM tilak WHERE status='ok' ORDER BY id DESC LIMIT 300").fetchall()
            return self.reply(200, {"tilaklar": [dict(r) for r in rows]})
        if path == "/api/holat":
            return self.reply(200, {"ok": True, "bot": bool(TOKEN), "adminlar": len(ADMINS)})
        self.reply(404, {"ok": False})

    def do_POST(self):
        if self.path.rstrip("/") != "/api/tilaklar":
            return self.reply(404, {"ok": False})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 16_000:
                return self.reply(413, {"ok": False})
            d = json.loads(self.rfile.read(n) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self.reply(400, {"ok": False})
        if d.get("website"):  # botlar uchun tuzoq
            return self.reply(200, {"ok": True})
        name = " ".join(str(d.get("name", "")).split())[:60]
        text = str(d.get("text", "")).strip()[:600]
        if not (name and text):
            return self.reply(400, {"ok": False, "error": "fields"})
        ip = self.headers.get("CF-Connecting-IP") or self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0]
        if not allowed(ip):
            return self.reply(429, {"ok": False, "error": "limit"})
        if not (TOKEN and ADMINS):
            log("Tilak qabul qilinmadi: TG_BOT_TOKEN yoki ADMIN_IDS berilmagan")
            return self.reply(503, {"ok": False, "error": "not_configured"})
        with db() as c:
            cur = c.execute("INSERT INTO tilak(name, text, created) VALUES (?, ?, ?)", (name, text, time.time()))
            row = c.execute("SELECT * FROM tilak WHERE id=?", (cur.lastrowid,)).fetchone()
        n = send_to_admins(row)
        log(f"Yangi tilak #{row['id']} — {name} ({n} adminga yuborildi)")
        self.reply(200, {"ok": True})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    if TOKEN:
        try:
            me = tg("getMe")["result"]["username"]
            log(f"Bot: @{me}. Adminlar: {ADMINS or 'yöq — ADMIN_IDS ni yozing'}")
        except Exception as e:
            log("Token noto'g'ri yoki Telegram'ga ulanib bo'lmadi:", e)
        threading.Thread(target=poll, daemon=True).start()
    else:
        log("TG_BOT_TOKEN berilmagan — tilaklar qabul qilinmaydi")
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
