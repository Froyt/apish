const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(__dirname + "/afisha.db");
db.exec("PRAGMA foreign_keys = ON");

// Транзакция: выполняет функцию между BEGIN и COMMIT, при ошибке откатывает изменения (ROLLBACK)
db.transaction = (fn) => () => {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
};

db.exec(`
CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL, icon TEXT);
CREATE TABLE IF NOT EXISTS venues(id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, address TEXT);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories(id),
  title TEXT NOT NULL, description TEXT, age TEXT DEFAULT '0+', color TEXT);
CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id),
  venue_id INTEGER NOT NULL REFERENCES venues(id), starts_at TEXT NOT NULL, price INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, session_id INTEGER NOT NULL REFERENCES sessions(id),
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, status TEXT NOT NULL DEFAULT 'active', total INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL, row_no INTEGER NOT NULL, seat_no INTEGER NOT NULL, price INTEGER NOT NULL,
  UNIQUE(session_id,row_no,seat_no));
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS auth_sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sessions_event ON sessions(event_id);
CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(email);
`);

// Миграция для старых баз: бронь можно привязать к аккаунту (у гостевых броней user_id = NULL)
if (!db.prepare("PRAGMA table_info(bookings)").all().some((c) => c.name === "user_id"))
  db.exec("ALTER TABLE bookings ADD COLUMN user_id INTEGER REFERENCES users(id)");
db.exec("CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id)");

if (!db.prepare("SELECT COUNT(*) c FROM categories").get().c) {
  const cats = [
    ["Концерты", "🎤"],
    ["Театр", "🎭"],
    ["Кино", "🎬"],
    ["Стендап", "😂"],
    ["Выставки", "🖼️"],
    ["Детям", "🧸"],
  ];
  cats.forEach((c) => db.prepare("INSERT INTO categories(name,icon) VALUES(?,?)").run(...c));
  const venues = [
    ["Crocus City Hall", "Москва", "Красногорск, 66-й км МКАД"],
    ["МХТ им. Чехова", "Москва", "Камергерский пер., 3"],
    ["Зал «Ледовый»", "Санкт-Петербург", "пр. Добролюбова, 18"],
    ["Александринский театр", "Санкт-Петербург", "пл. Островского, 6"],
    ["Cinema Hall", "Москва", "ул. Тверская, 12"],
    ["Музей современного искусства", "Москва", "ул. Петровка, 25"],
  ];
  venues.forEach((v) =>
    db.prepare("INSERT INTO venues(name,city,address) VALUES(?,?,?)").run(...v),
  );
  const events = [
    [
      1,
      "Симфонический рок-вечер",
      "Оркестр и рок-группа исполняют легендарные хиты в новых аранжировках.",
      "12+",
      "#ffdb4d",
    ],
    [1, "Джазовый джем", "Вечер живого джаза с приглашёнными музыкантами.", "16+", "#ff8a5b"],
    [2, "Ревизор", "Классическая комедия Гоголя в современной постановке.", "12+", "#8ecae6"],
    [2, "Вишнёвый сад", "Новое прочтение пьесы Чехова.", "16+", "#b5e48c"],
    [3, "Дюна: Часть третья", "Премьера. Финал эпической саги в формате IMAX.", "12+", "#c9a7eb"],
    [4, "Стендап-шоу «Без цензуры»", "Лучшие комики страны на одной сцене.", "18+", "#ff9aa2"],
    [
      5,
      "Цифровое искусство будущего",
      "Интерактивная выставка работ медиа-художников.",
      "6+",
      "#9bf6ff",
    ],
    [6, "Приключения Незнайки", "Музыкальный спектакль для всей семьи.", "0+", "#fdffb6"],
  ];
  events.forEach((e) =>
    db
      .prepare("INSERT INTO events(category_id,title,description,age,color) VALUES(?,?,?,?,?)")
      .run(...e),
  );
  const plan = [
    [1, 1, 3, 19, 2500],
    [1, 3, 9, 19, 2300],
    [2, 1, 5, 20, 1800],
    [3, 2, 2, 19, 3000],
    [3, 2, 6, 19, 3000],
    [3, 4, 4, 19, 2600],
    [4, 2, 7, 18, 2800],
    [5, 5, 1, 21, 600],
    [5, 5, 2, 21, 600],
    [6, 1, 6, 20, 1500],
    [6, 3, 8, 20, 1400],
    [7, 6, 2, 11, 500],
    [8, 4, 3, 12, 700],
    [8, 4, 10, 12, 700],
  ];
  const d = (n) => {
    const t = new Date(Date.now() + 3 * 3600000);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  };
  plan.forEach(([ev, v, off, h, p]) =>
    db
      .prepare("INSERT INTO sessions(event_id,venue_id,starts_at,price) VALUES(?,?,?,?)")
      .run(ev, v, `${d(off)}T${String(h).padStart(2, "0")}:00`, p),
  );
}
module.exports = db;
