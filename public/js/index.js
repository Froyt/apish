const state = { q: "", category: 0, city: "", date: "" };
const $ = (id) => document.getElementById(id);
let timer,
  reqId = 0,
  firstLoad = true;

const skeleton = () =>
  Array(8)
    .fill(
      `<div class="card card--skeleton" aria-hidden="true"><div class="card__cover"></div>
      <div class="card__line" style="width:80%"></div><div class="card__line" style="width:55%"></div></div>`,
    )
    .join("");

async function load() {
  const my = ++reqId;
  if (firstLoad) $("grid").innerHTML = skeleton();
  const events = await api("/api/events?" + new URLSearchParams(state));
  if (my !== reqId) return; // пришёл более свежий ответ
  firstLoad = false;
  $("count").textContent = events.length
    ? `${events.length} ${plural(events.length, ["мероприятие", "мероприятия", "мероприятий"])}`
    : "";
  $("empty").innerHTML = events.length
    ? ""
    : `<div class="empty"><span class="empty__icon">🔍</span>
       <h2 class="empty__title">Ничего не нашли</h2>
       <p class="empty__text">Попробуйте другой город или дату, либо уберите часть фильтров.</p>
       <button class="button button--secondary" id="reset">Сбросить фильтры</button></div>`;
  if (!events.length) $("reset").onclick = resetFilters;
  $("grid").innerHTML = events
    .map(
      (e) => `
    <a class="card" href="/event.html?id=${e.id}">
      <div class="card__cover" style="background:${esc(e.color)}">
        <span class="card__icon">${esc(e.icon)}</span><img class="card__poster" alt="" src="/posters/${e.id}.jpg" onerror="this.remove()">
        <span class="card__age">${esc(e.age)}</span>
        <span class="card__date">${fmtDay(e.next_date)}</span>
      </div>
      <h3 class="card__title">${esc(e.title)}</h3>
      <div class="card__meta">${esc(e.category)}, ${esc(e.cities.replace(/,/g, ", "))}</div>
      <div class="card__price">от ${fmtPrice(e.min_price)}</div></a>`,
    )
    .join("");
}

function setChip(id) {
  document
    .querySelectorAll(".chips__item")
    .forEach((x) => x.classList.toggle("chips__item--active", +x.dataset.id === id));
}
function resetFilters() {
  Object.assign(state, { q: "", category: 0, city: "", date: "" });
  $("q").value = $("city").value = $("date").value = "";
  setChip(0);
  load();
}

async function init() {
  const [cats, cities] = await Promise.all([api("/api/categories"), api("/api/cities")]);
  $("city").innerHTML += cities.map((c) => `<option>${esc(c)}</option>`).join("");
  const chips = [{ id: 0, name: "Все", icon: "" }, ...cats];
  $("chips").innerHTML = chips
    .map(
      (c) =>
        `<button class="chips__item${c.id === 0 ? " chips__item--active" : ""}" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`,
    )
    .join("");
  $("chips").onclick = (e) => {
    const b = e.target.closest(".chips__item");
    if (!b) return;
    state.category = +b.dataset.id;
    setChip(state.category);
    load();
  };
  const preset = +new URLSearchParams(location.search).get("category") || 0;
  if (cats.some((c) => c.id === preset)) {
    state.category = preset;
    setChip(preset);
  }
  $("q").oninput = (e) => {
    state.q = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(load, 250);
  };
  $("city").onchange = (e) => {
    state.city = e.target.value;
    load();
  };
  $("date").onchange = (e) => {
    state.date = e.target.value;
    load();
  };
  load();
}
init().catch((e) => {
  $("grid").innerHTML = "";
  $("status").textContent = e.message;
});
