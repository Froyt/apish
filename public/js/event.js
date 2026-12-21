const id = new URLSearchParams(location.search).get("id");
const root = document.getElementById("event");
let requestNumber = 0;
let ev,
  sessionId,
  map,
  selected = [];
const rowPrice = (r) => (r <= map.vipRows ? Math.round(map.price * 1.5) : map.price);
const weekdayTime = (iso) =>
  new Date(iso).toLocaleString("ru-RU", { weekday: "short", hour: "2-digit", minute: "2-digit" });

async function init() {
  const [e] = await Promise.all([api("/api/events/" + id), auth.ready]);
  ev = e;
  document.title = ev.title + " — Афиша";
  root.innerHTML = `
    <div class="event">
      <div class="event__cover" style="background:${esc(ev.color)}"><span class="event__icon">${esc(ev.icon)}</span><img class="event__poster" alt="" src="/posters/${ev.id}.jpg" onerror="this.remove()"></div>
      <div>
        <span class="event__tag">${esc(ev.category)}</span><span class="event__tag">${esc(ev.age)}</span>
        <h1 class="page__title">${esc(ev.title)}</h1>
        <p class="event__text">${esc(ev.description)}</p>
        <h2 class="page__subtitle">Выберите сеанс</h2>
        <div class="sessions">${
          ev.sessions
            .map(
              (s) => `<button class="sessions__item" data-id="${s.id}" aria-pressed="false">
                <span class="sessions__date"><span class="sessions__day">${new Date(s.starts_at).getDate()}</span>${new Date(s.starts_at).toLocaleDateString("ru-RU", { month: "short" }).replace(".", "")}</span>
                <span><span class="sessions__time">${esc(weekdayTime(s.starts_at))}</span>
                <span class="sessions__place">${esc(s.venue)}, ${esc(s.city)}, ${esc(s.address)}</span></span>
                <span class="sessions__price">от ${fmtPrice(s.price)}</span></button>`,
            )
            .join("") || '<div class="empty"><h2 class="empty__title">Сеансов пока нет</h2><p class="empty__text">Загляните позже — расписание обновляется.</p></div>'
        }</div>
      </div>
    </div>
    <div id="booking"></div>`;
  const list = root.querySelector(".sessions");
  list.onclick = (e) => {
    const b = e.target.closest(".sessions__item");
    if (b) chooseSession(b, true);
  };
  if (ev.sessions.length === 1) chooseSession(list.firstElementChild, false);
}

function chooseSession(btn, scroll) {
  root.querySelectorAll(".sessions__item").forEach((x) => {
    x.classList.toggle("sessions__item--active", x === btn);
    x.setAttribute("aria-pressed", x === btn);
  });
  pick(+btn.dataset.id, scroll).catch((e) => toast(e.message, "error"));
}

async function pick(sid, scroll = true) {
  const number = ++requestNumber;
  document.getElementById("booking").textContent = "Загружаем схему…";
  const result = await api(`/api/sessions/${sid}/seats`);
  if (number !== requestNumber) return;
  sessionId = sid;
  selected = [];
  map = result;
  const taken = new Set(map.taken.map((t) => t.r + "-" + t.s));
  const half = map.seats / 2;
  let rows = "";
  for (let r = 1; r <= map.rows; r++) {
    rows += `<div class="seatmap__row" role="group" aria-label="Ряд ${r}"><span class="seatmap__num">${r}</span>`;
    for (let s = 1; s <= map.seats; s++) {
      const isTaken = taken.has(r + "-" + s);
      const cls =
        "seatmap__seat" +
        (r <= map.vipRows ? " seatmap__seat--vip" : "") +
        (isTaken ? " seatmap__seat--taken" : "");
      rows += `<button class="${cls}" data-r="${r}" data-s="${s}" ${isTaken ? "disabled" : 'aria-pressed="false"'}
        aria-label="Ряд ${r}, место ${s}, ${isTaken ? "занято" : fmtPrice(rowPrice(r))}">${s}</button>`;
      if (s === half) rows += "<span></span>";
    }
    rows += "</div>";
  }
  const user = auth.user;
  const who = user
    ? `<p class="checkout__who">Бронь на <b>${esc(user.name)}</b>. Билеты появятся в разделе «Мои билеты» (${esc(user.email)}).</p>
       <div class="form__row"><label class="form__label" for="phone">Телефон <span class="form__hint">необязательно</span></label>
       <input class="form__field" id="phone" name="phone" type="tel" autocomplete="tel" placeholder="+7 900 000-00-00"></div>`
    : `<div class="form__row"><label class="form__label" for="name">Имя</label>
       <input class="form__field" id="name" name="name" required autocomplete="name" placeholder="Как вас зовут"></div>
       <div class="form__row"><label class="form__label" for="email">Email</label>
       <input class="form__field" id="email" name="email" type="email" required autocomplete="email" placeholder="name@example.com"></div>
       <div class="form__row"><label class="form__label" for="phone">Телефон <span class="form__hint">необязательно</span></label>
       <input class="form__field" id="phone" name="phone" type="tel" autocomplete="tel" placeholder="+7 900 000-00-00"></div>`;
  const box = document.getElementById("booking");
  box.innerHTML = `
    <div class="booking">
      <h2 class="page__subtitle booking__title">Выберите места</h2>
      <div class="seatmap">
        <form id="group" class="group">
          <label>Зрителей <input id="size" type="number" min="1" max="${map.rows*map.seats-taken.size}" required value="2"></label>
          <button class="button button--small">Подобрать</button>
          <button class="button button--small button--secondary" type="button" id="clear">Сбросить</button>
        </form>
        <p class="group-info">Свободно мест: ${map.rows*map.seats-taken.size}. Сначала обычные, затем VIP. Места могут быть в разных рядах.</p>
        <div class="seatmap__grid">
        <div class="seatmap__stage">Сцена / экран</div>${rows}</div>
        <div class="seatmap__legend">
          <span><i class="seatmap__swatch"></i>${fmtPrice(map.price)}</span>
          <span><i class="seatmap__swatch seatmap__swatch--vip"></i>VIP, ряды 1–${map.vipRows}: ${fmtPrice(Math.round(map.price * 1.5))}</span>
          <span><i class="seatmap__swatch seatmap__swatch--selected"></i>выбрано</span>
          <span><i class="seatmap__swatch seatmap__swatch--taken"></i>занято</span>
        </div>
      </div>
      <aside class="checkout" aria-label="Оформление брони">
        <h3 class="checkout__title">Ваш заказ</h3>
        <ul class="checkout__list" id="picked"></ul>
        <div class="checkout__total"><span>Итого</span><span class="checkout__sum" id="total">0 ₽</span></div>
        <form class="form" id="form">${who}
          <div class="form__error" id="error" role="alert"></div>
          <button class="button button--block" id="submit" disabled>Забронировать</button>
        </form>
        ${user ? "" : `<p class="checkout__hint">Есть аккаунт? <a href="/login.html?next=${encodeURIComponent(location.pathname + location.search)}">Войдите</a>, и все билеты будут в одном месте.</p>`}
      </aside>
    </div>`;
  renderSummary();

  const free = [...box.querySelectorAll(".seatmap__seat:not(:disabled)")];
  const ordered = [...free].sort((a,b) => Number(+a.dataset.r <= map.vipRows) - Number(+b.dataset.r <= map.vipRows));
  const fillGroup = count => {
    selected = ordered.slice(0,count).map(b => ({row:+b.dataset.r,seat:+b.dataset.s}));
    ordered.forEach((button,i) => {
      button.classList.toggle("seatmap__seat--selected", i<count);
      button.setAttribute("aria-pressed",String(i<count));
    });
    renderSummary();
  };
  if (!free.length) {
    box.querySelector("#group").hidden = true;
    box.querySelector(".group-info").textContent = "Свободных мест нет. Выберите другой сеанс.";
  }
  box.querySelector("#clear").onclick = () => fillGroup(0);
  box.querySelector("#group").onsubmit = e => {
    e.preventDefault();
    fillGroup(+box.querySelector("#size").value);
  };
  box.querySelector(".seatmap").onclick = (e) => {
    const b = e.target.closest(".seatmap__seat");
    if (!b || b.disabled) return;
    const r = +b.dataset.r,
      s = +b.dataset.s,
      i = selected.findIndex((x) => x.row === r && x.seat === s);
    if (i >= 0) selected.splice(i, 1);
    else selected.push({ row: r, seat: s });
    b.classList.toggle("seatmap__seat--selected", i < 0);
    b.setAttribute("aria-pressed", i < 0);
    renderSummary();
  };
  document.getElementById("form").onsubmit = submit;
  if (scroll) box.scrollIntoView({ behavior: "smooth" });
}

function renderSummary() {
  document.querySelector(".checkout__title").textContent = "Выбрано мест: " + selected.length;
  const sorted = [...selected].sort((a, b) => a.row - b.row || a.seat - b.seat);
  document.getElementById("picked").innerHTML = sorted.length
    ? sorted
        .map(
          (x) =>
            `<li class="checkout__item"><span>Ряд ${x.row}, место ${x.seat}${x.row <= map.vipRows ? " (VIP)" : ""}</span><b>${fmtPrice(rowPrice(x.row))}</b></li>`,
        )
        .join("")
    : '<li class="checkout__empty">Нажмите на свободные места на схеме. Для группы укажите число зрителей.</li>';
  document.getElementById("total").textContent = fmtPrice(
    selected.reduce((t, x) => t + rowPrice(x.row), 0),
  );
  document.getElementById("submit").disabled = !selected.length;
}

async function submit(e) {
  e.preventDefault();
  if (!selected.length) return;
  const locked = [...document.querySelectorAll(".sessions button, #booking button, #booking input")].filter(el=>!el.disabled);
  const btn = document.getElementById("submit");
  const err = document.getElementById("error");
  err.textContent = "";
  btn.disabled = true;
  btn.textContent = "Бронируем…";
  try {
    const f = Object.fromEntries(new FormData(e.target));
    locked.forEach(el=>el.disabled=true);
    const r = await api("/api/bookings", {
      method: "POST",
      body: JSON.stringify({ ...f, session_id: sessionId, seats: selected }),
    });
    const s = ev.sessions.find((x) => x.id === sessionId);
    const ticket = ticketHtml({
      title: ev.title,
      starts_at: s.starts_at,
      venue: s.venue,
      city: s.city,
      seats: selected.map((x) => ({ r: x.row, s: x.seat })),
      code: r.code,
      total: r.total,
      status: "active",
    });
    document.getElementById("booking").innerHTML = `
      <h2 class="page__subtitle">Бронь оформлена</h2>
      <p class="notice notice--ok">${
        auth.user
          ? "Билеты уже в вашем аккаунте."
          : "Сохраните код брони: по нему и email бронь можно найти или отменить."
      }</p>
      ${ticket}
      <a class="button" href="/tickets.html">Перейти в «Мои билеты»</a>`;
    locked.forEach(el=>el.disabled=false);
    window.scrollTo({ top: document.getElementById("booking").offsetTop - 100, behavior: "smooth" });
  } catch (error) {
    locked.forEach(el=>el.disabled=false);
    err.textContent = error.message;
    btn.textContent = "Забронировать";
    btn.disabled = !selected.length;
    if (/заняты/.test(error.message)) { toast(error.message,"error"); await pick(sessionId, false); }
  }
}

init().catch(
  (e) =>
    (root.innerHTML = `<div class="empty"><span class="empty__icon">🎟️</span><h2 class="empty__title">Не удалось открыть мероприятие</h2>
      <p class="empty__text">${esc(e.message)}</p><a class="button" href="/">К афише</a></div>`),
);
