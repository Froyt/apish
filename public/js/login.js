const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// Возвращаем пользователя туда, откуда он пришёл (только внутри сайта)
const nextUrl = /^\/(?!\/)/.test(params.get("next") || "") ? params.get("next") : "/";
let mode = params.get("mode") === "register" ? "register" : "login";

const TEXT = {
  login: { title: "С возвращением", text: "Войдите, чтобы увидеть свои билеты.", btn: "Войти", busy: "Входим…" },
  register: {
    title: "Создать аккаунт",
    text: "Имя, email и пароль. Больше ничего не нужно.",
    btn: "Создать аккаунт",
    busy: "Создаём…",
  },
};

function setMode(m) {
  mode = m;
  const t = TEXT[m];
  $("title").textContent = t.title;
  $("text").textContent = t.text;
  $("submit").textContent = t.btn;
  $("name-row").hidden = m !== "register";
  $("name").required = m === "register";
  $("hint").hidden = m !== "register";
  $("password").autocomplete = m === "register" ? "new-password" : "current-password";
  $("error").textContent = "";
  document.querySelectorAll(".auth__tab").forEach((b) => b.setAttribute("aria-selected", b.dataset.mode === m));
  document.title = t.btn === "Войти" ? "Вход — Афиша" : "Регистрация — Афиша";
}

document.querySelector(".auth__tabs").onclick = (e) => {
  const b = e.target.closest(".auth__tab");
  if (b) setMode(b.dataset.mode);
};
$("toggle").onclick = () => {
  const show = $("password").type === "password";
  $("password").type = show ? "text" : "password";
  $("toggle").textContent = show ? "Скрыть" : "Показать";
};
$("form").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("submit");
  $("error").textContent = "";
  btn.disabled = true;
  btn.textContent = TEXT[mode].busy;
  try {
    await api("/api/auth/" + mode, {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    location.href = nextUrl;
  } catch (err) {
    $("error").textContent = err.message;
    btn.disabled = false;
    btn.textContent = TEXT[mode].btn;
  }
};

auth.ready.then(() => {
  if (auth.user) location.replace(nextUrl);
});
setMode(mode);
