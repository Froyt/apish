// Всплывающее уведомление
const toast = (msg, type = "ok") => {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.className = "toast-box";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  const t = document.createElement("div");
  t.className = "toast toast--" + type;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), 4000);
};

// Окно подтверждения вместо стандартного confirm()
const confirmDialog = (text, { ok = "Подтвердить", cancel = "Назад" } = {}) =>
  new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "dialog";
    d.innerHTML = `<p class="dialog__text">${esc(text)}</p><div class="dialog__actions">
      <button class="button button--secondary" value="no">${esc(cancel)}</button>
      <button class="button button--danger" value="yes">${esc(ok)}</button></div>`;
    d.querySelectorAll("button").forEach((b) => (b.onclick = () => d.close(b.value)));
    d.addEventListener("click", (e) => e.target === d && d.close("no"));
    d.addEventListener("close", () => {
      resolve(d.returnValue === "yes");
      d.remove();
    });
    document.body.append(d);
    d.showModal();
  });

// Разметка билета. b: {title, starts_at, venue, city, seats:[{r,s}], code, total, status}
const ticketHtml = (b, actions = "") => `
  <article class="ticket${b.status === "cancelled" ? " ticket--cancelled" : ""}">
    <div class="ticket__main">
      <h3 class="ticket__title">${esc(b.title)}</h3>
      <div class="ticket__meta"><span class="ticket__when">${fmtDate(b.starts_at)}</span><br>${esc(b.venue)}, ${esc(b.city)}</div>
      <ul class="ticket__seats">${b.seats
        .map((x) => `<li class="ticket__seat">ряд ${x.r}, место ${x.s}</li>`)
        .join("")}</ul>
    </div>
    <div class="ticket__stub">
      <span class="ticket__label">Код брони</span>
      <span class="ticket__code">${esc(b.code)}</span>
      <span class="ticket__total">${fmtPrice(b.total)}</span>
      ${b.status === "cancelled" ? '<span class="ticket__status">Бронь отменена</span>' : actions}
    </div>
  </article>`;
