const express = require("express");
const crypto = require("crypto");
const { promisify } = require("util");
const db = require("./db");
const scrypt = promisify(crypto.scrypt);
const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(express.static(__dirname + "/public"));

const ROWS = 8,
  SEATS = 12;
const nowIso = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 16); // Время сеансов по Москве
const seatPrice = (base, row) => (row <= 2 ? Math.round(base * 1.5) : base);
const normEmail = (v) => String(v || "").trim().toLowerCase();
const EMAIL_RE = /^\S+@\S+\.\S+$/;

/* ───────────── Аккаунты и сессии ───────────── */

const SESSION_MS = 30 * 24 * 60 * 60 * 1000; // сессия живёт 30 дней
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");

// Пароль хранится как salt:hash (scrypt) — в открытом виде его нет нигде
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return salt.toString("hex") + ":" + key.toString("hex");
}
async function verifyPassword(pw, stored) {
  const [salt, hash] = stored.split(":");
  const key = await scrypt(pw, Buffer.from(salt, "hex"), 64);
  return crypto.timingSafeEqual(key, Buffer.from(hash, "hex"));
}
let dummyHash; // чтобы вход по несуществующему email занимал столько же времени, сколько обычный

const parseCookies = (header = "") =>
  Object.fromEntries(
    header
      .split(";")
      .map((p) => p.trim().split("="))
      .filter(([k]) => k)
      .map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]),
  );

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM auth_sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").run(
    sha(token),
    userId,
    Date.now() + SESSION_MS,
  );
  res.cookie("sid", token, {
    httpOnly: true, // JS на странице не может прочитать cookie
    sameSite: "lax", // защита от CSRF
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MS,
  });
}

// Определяем, кто делает запрос (req.user = null для гостя)
app.use("/api", (req, res, next) => {
  const token = parseCookies(req.headers.cookie).sid;
  req.user = token
    ? db
        .prepare(
          `SELECT u.id, u.name, u.email FROM auth_sessions a JOIN users u ON u.id = a.user_id
           WHERE a.token_hash = ? AND a.expires_at > ?`,
        )
        .get(sha(token), Date.now()) || null
    : null;
  next();
});
const requireUser = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Войдите в аккаунт" });

// Не больше 10 неудачных попыток входа за 15 минут с одного IP на один email
const attempts = new Map();
const recent = (key) => {
  const list = (attempts.get(key) || []).filter((t) => Date.now() - t < 15 * 60 * 1000);
  attempts.set(key, list);
  return list;
};

app.get("/api/auth/me", (req, res) => res.json({ user: req.user }));

app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = normEmail(req.body?.email);
  const password = String(req.body?.password || "");
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: "Введите имя от 2 до 60 символов" });
  if (!EMAIL_RE.test(email) || email.length > 120) return res.status(400).json({ error: "Укажите корректный email" });
  if (password.length < 8 || password.length > 100)
    return res.status(400).json({ error: "Пароль должен быть не короче 8 символов" });
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email))
    return res.status(409).json({ error: "Этот email уже зарегистрирован. Попробуйте войти." });
  const id = db
    .prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)")
    .run(name, email, await hashPassword(password)).lastInsertRowid;
  startSession(res, id);
  res.status(201).json({ user: { id, name, email } });
});

app.post("/api/auth/login", async (req, res) => {
  const email = normEmail(req.body?.email);
  const password = String(req.body?.password || "");
  const key = req.ip + "|" + email;
  if (recent(key).length >= 10)
    return res.status(429).json({ error: "Слишком много попыток. Подождите 15 минут и попробуйте снова." });
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  dummyHash ||= await hashPassword("dummy-password");
  const ok = await verifyPassword(password, user ? user.password_hash : dummyHash);
  if (!user || !ok) {
    recent(key).push(Date.now());
    return res.status(401).json({ error: "Неверный email или пароль" });
  }
  attempts.delete(key);
  startSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
});

app.post("/api/auth/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie).sid;
  if (token) db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").run(sha(token));
  res.clearCookie("sid");
  res.json({ ok: true });
});

/* ───────────── Каталог ───────────── */

app.get("/api/categories", (req, res) => res.json(db.prepare("SELECT * FROM categories").all()));
app.get("/api/cities", (req, res) =>
  res.json(
    db
      .prepare("SELECT DISTINCT city FROM venues ORDER BY city")
      .all()
      .map((r) => r.city),
  ),
);

app.get("/api/events", (req, res) => {
  const { q = "", category = 0, city = "", date = "" } = req.query;
  let rows = db
    .prepare(
      `
    SELECT e.id, e.title, e.age, e.color, c.name category, c.icon,
           MIN(s.starts_at) next_date, MIN(s.price) min_price, GROUP_CONCAT(DISTINCT v.city) cities
    FROM events e JOIN categories c ON c.id = e.category_id
    JOIN sessions s ON s.event_id = e.id JOIN venues v ON v.id = s.venue_id
    WHERE s.starts_at >= @now AND (@cat = 0 OR c.id = @cat) AND (@city = '' OR v.city = @city)
      AND (@date = '' OR date(s.starts_at) = @date)
    GROUP BY e.id ORDER BY next_date`,
    )
    .all({ now: nowIso(), cat: +category || 0, city, date });
  if (q) rows = rows.filter((e) => e.title.toLowerCase().includes(String(q).toLowerCase()));
  res.json(rows);
});

app.get("/api/events/:id", (req, res) => {
  const event = db
    .prepare(
      `SELECT e.*, c.name category, c.icon FROM events e JOIN categories c ON c.id = e.category_id WHERE e.id = ?`,
    )
    .get(req.params.id);
  if (!event) return res.status(404).json({ error: "Мероприятие не найдено" });
  event.sessions = db
    .prepare(
      `SELECT s.id, s.starts_at, s.price, v.name venue, v.city, v.address
    FROM sessions s JOIN venues v ON v.id = s.venue_id WHERE s.event_id = ? AND s.starts_at >= ? ORDER BY s.starts_at`,
    )
    .all(req.params.id, nowIso());
  res.json(event);
});

app.get("/api/sessions/:id/seats", (req, res) => {
  const s = db.prepare("SELECT price FROM sessions WHERE id = ?").get(req.params.id);
  if (!s) return res.status(404).json({ error: "Сеанс не найден" });
  const taken = db
    .prepare("SELECT row_no r, seat_no s FROM tickets WHERE session_id = ?")
    .all(req.params.id);
  res.json({ rows: ROWS, seats: SEATS, price: s.price, vipRows: 2, taken });
});

/* ───────────── Брони ───────────── */

app.post("/api/bookings", (req, res) => {
  const { session_id, phone = "", seats } = req.body || {};
  // Авторизованный пользователь бронирует на свои данные, гость вводит их сам
  const name = String(req.user ? req.user.name : req.body?.name || "").trim();
  const email = req.user ? req.user.email : normEmail(req.body?.email);
  if (!name || !EMAIL_RE.test(email)) return res.status(400).json({ error: "Укажите имя и корректный email" });
  if (!Array.isArray(seats) || !seats.length || seats.length > ROWS * SEATS)
    return res.status(400).json({ error: `Выберите от 1 до ${ROWS * SEATS} мест` });
  if (!Number.isInteger(session_id)) return res.status(400).json({ error: "Укажите сеанс" });
  const session = db
    .prepare("SELECT * FROM sessions WHERE id = ? AND starts_at >= ?")
    .get(session_id, nowIso());
  if (!session) return res.status(404).json({ error: "Сеанс недоступен" });
  if (
    seats.some(
      (x) =>
        !(Number.isInteger(x?.row) && Number.isInteger(x?.seat)) ||
        !(x.row >= 1 && x.row <= ROWS && x.seat >= 1 && x.seat <= SEATS),
    ) ||
    new Set(seats.map((x) => x.row + "-" + x.seat)).size !== seats.length
  )
    return res.status(400).json({ error: "Неверное место" });
  try {
    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    const tx = db.transaction(() => {
      const total = seats.reduce((s, x) => s + seatPrice(session.price, x.row), 0);
      const id = db
        .prepare("INSERT INTO bookings(code,session_id,name,email,phone,total,user_id) VALUES(?,?,?,?,?,?,?)")
        .run(code, session.id, name, email, String(phone).slice(0, 30), total, req.user?.id ?? null)
        .lastInsertRowid;
      const ins = db.prepare(
        "INSERT INTO tickets(booking_id,session_id,row_no,seat_no,price) VALUES(?,?,?,?,?)",
      );
      seats.forEach((x) => ins.run(id, session.id, x.row, x.seat, seatPrice(session.price, x.row)));
      return total;
    });
    res.status(201).json({ code, total: tx() });
  } catch (e) {
    if (String(e.message).includes("UNIQUE"))
      return res.status(409).json({ error: "Некоторые места уже заняты. Обновите схему зала." });
    console.error(e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

const BOOKING_SQL = `SELECT b.code, b.total, b.status, b.created_at, e.title, s.starts_at, v.name venue, v.city, b.id
    FROM bookings b JOIN sessions s ON s.id = b.session_id JOIN events e ON e.id = s.event_id JOIN venues v ON v.id = s.venue_id`;
function withSeats(list) {
  list.forEach((b) => {
    b.seats = db.prepare("SELECT row_no r, seat_no s FROM tickets WHERE booking_id = ?").all(b.id);
    delete b.id;
  });
  return list;
}

// Брони текущего пользователя
app.get("/api/bookings", requireUser, (req, res) => {
  res.json(
    withSeats(db.prepare(BOOKING_SQL + " WHERE b.user_id = ? ORDER BY b.created_at DESC, b.id DESC").all(req.user.id)),
  );
});

// Гость находит свою бронь по email и коду
app.get("/api/bookings/lookup", (req, res) => {
  const email = normEmail(req.query.email);
  const code = String(req.query.code || "").trim().toUpperCase();
  if (!email || !code) return res.status(400).json({ error: "Укажите email и код брони" });
  const list = db.prepare(BOOKING_SQL + " WHERE b.email = ? AND b.code = ?").all(email, code);
  if (!list.length) return res.status(404).json({ error: "Бронь с таким email и кодом не найдена" });
  res.json(withSeats(list));
});

// Привязать гостевую бронь к аккаунту (нужны email и код из подтверждения)
app.post("/api/bookings/claim", requireUser, (req, res) => {
  const email = normEmail(req.body?.email);
  const code = String(req.body?.code || "").trim().toUpperCase();
  const b = db.prepare("SELECT id, user_id FROM bookings WHERE code = ? AND email = ?").get(code, email);
  if (!b || (b.user_id && b.user_id !== req.user.id))
    return res.status(404).json({ error: "Бронь с таким email и кодом не найдена" });
  db.prepare("UPDATE bookings SET user_id = ? WHERE id = ?").run(req.user.id, b.id);
  res.json({ ok: true });
});

app.delete("/api/bookings/:code", (req, res) => {
  const email = normEmail(req.query.email);
  const b = db
    .prepare(
      "SELECT b.*, s.starts_at FROM bookings b JOIN sessions s ON s.id = b.session_id WHERE b.code = ?",
    )
    .get(req.params.code);
  // Бронь аккаунта отменяет только её владелец, гостевую — тот, кто знает email
  const owner = b && (b.user_id ? req.user?.id === b.user_id : email && b.email === email);
  if (!owner) return res.status(404).json({ error: "Бронь не найдена" });
  if (b.status === "cancelled") return res.json({ ok: true });
  if (b.starts_at < nowIso()) return res.status(400).json({ error: "Сеанс уже прошёл" });
  cancelBooking(b.id);
  res.json({ ok: true });
});

function cancelBooking(id) {
  db.transaction(() => {
    db.prepare("DELETE FROM tickets WHERE booking_id = ?").run(id);
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
  })();
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, process.env.HOST || "127.0.0.1", () => console.log(`Афиша: http://localhost:${PORT}`));
