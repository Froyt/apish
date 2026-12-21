const $ = (id) => document.getElementById(id);
const main = $("content");
let guestEmail = ""; // email, по которому гость нашёл бронь (нужен для отмены)

const cancelBtn = (b) =>
  `<button class="button button--danger button--small" data-code="${esc(b.code)}">Отменить бронь</button>`;

function renderList(items, { guest = false } = {}) {
  const sorted = [...items].sort((a, b) => (a.status === "cancelled") - (b.status === "cancelled"));
  $("list").innerHTML = sorted.map((b) => ticketHtml(b, b.status === "active" ? cancelBtn(b) : "")).join("");
  $("count").textContent = items.length
    ? `${items.length} ${plural(items.length, ["бронь", "брони", "броней"])}`
    : "";
}

/* ── Авторизованный пользователь ── */
async function showAccount() {
  main.innerHTML = `
    <div class="page__status" id="count"></div>
    <div id="list"></div>
    <div id="none"></div>
    <details class="claim"><summary class="claim__summary">Бронировали без аккаунта?</summary>
      <p class="form__hint">Введите email и код из подтверждения, и бронь появится здесь.</p>
      <form class="form form--wide" id="claim">
        <div class="form__row"><label class="form__label" for="c-email">Email</label>
          <input class="form__field" id="c-email" type="email" required autocomplete="email"></div>
        <div class="form__row"><label class="form__label" for="c-code">Код брони</label>
          <input class="form__field" id="c-code" required maxlength="8" placeholder="A1B2C3D4"></div>
        <button class="button button--secondary">Добавить</button>
      </form></details>`;
  const load = async () => {
    const items = await api("/api/bookings");
    renderList(items);
    $("none").innerHTML = items.length
      ? ""
      : `<div class="empty"><span class="empty__icon">🎟️</span><h2 class="empty__title">Броней пока нет</h2>
         <p class="empty__text">Выберите мероприятие и места на схеме зала, и билеты появятся здесь.</p>
         <a class="button" href="/">Выбрать мероприятие</a></div>`;
  };
  await load();
  $("list").onclick = (e) => cancel(e, load, "");
  $("claim").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api("/api/bookings/claim", {
        method: "POST",
        body: JSON.stringify({ email: $("c-email").value, code: $("c-code").value }),
      });
      e.target.reset();
      toast("Бронь добавлена в аккаунт");
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  };
}

/* ── Гость ── */
function showGuest() {
  main.innerHTML = `
    <div class="empty" style="margin-bottom:32px"><span class="empty__icon">👤</span>
      <h2 class="empty__title">Войдите, чтобы видеть все билеты</h2>
      <p class="empty__text">В аккаунте брони хранятся вместе, их можно отменить в один клик.</p>
      <a class="button" href="/login.html?next=/tickets.html">Войти или зарегистрироваться</a></div>
    <h2 class="page__subtitle" style="margin-top:0">Или найдите бронь по коду</h2>
    <form class="form form--wide" id="lookup">
      <div class="form__row"><label class="form__label" for="email">Email</label>
        <input class="form__field" id="email" type="email" required autocomplete="email" placeholder="Как при бронировании"></div>
      <div class="form__row"><label class="form__label" for="code">Код брони</label>
        <input class="form__field" id="code" required maxlength="8" placeholder="A1B2C3D4"></div>
      <button class="button">Найти бронь</button>
    </form>
    <div class="form__error" id="lookup-error" role="alert" style="margin:12px 0"></div>
    <div class="page__status" id="count"></div><div id="list"></div>`;
  const find = async () => {
    renderList(
      await api(`/api/bookings/lookup?email=${encodeURIComponent(guestEmail)}&code=${encodeURIComponent($("code").value)}`),
      { guest: true },
    );
  };
  $("lookup").onsubmit = async (e) => {
    e.preventDefault();
    guestEmail = $("email").value;
    $("lookup-error").textContent = "";
    $("list").innerHTML = "";
    $("count").textContent = "";
    find().catch((err) => ($("lookup-error").textContent = err.message));
  };
  $("list").onclick = (e) => cancel(e, find, guestEmail);
}

async function cancel(e, reload, email) {
  const b = e.target.closest("[data-code]");
  if (!b) return;
  if (!(await confirmDialog("Отменить бронь? Места снова станут доступны другим.", { ok: "Отменить бронь" })))
    return;
  try {
    await api(`/api/bookings/${b.dataset.code}?email=${encodeURIComponent(email)}`, { method: "DELETE" });
    toast("Бронь отменена");
    reload();
  } catch (err) {
    toast(err.message, "error");
  }
}

auth.ready.then(() => (auth.user ? showAccount() : showGuest())).catch((e) => toast(e.message, "error"));
