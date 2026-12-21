// Текущий пользователь и блок «Войти / профиль» в шапке (подключается на каждой странице)
const auth = { user: null };
auth.ready = api("/api/auth/me")
  .then((r) => (auth.user = r.user))
  .catch(() => {})
  .then(() => {
    const slot = document.getElementById("user-slot");
    if (!slot) return;
    if (auth.user) {
      slot.innerHTML = `<div class="user">
        <a class="user__profile" href="/tickets.html" title="Мои билеты">
          <span class="user__avatar">${esc(auth.user.name.trim()[0].toUpperCase())}</span>
          <span class="user__name">${esc(auth.user.name)}</span></a>
        <button class="user__logout" id="logout">Выйти</button></div>`;
      document.getElementById("logout").onclick = async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => {});
        location.href = location.pathname.endsWith("tickets.html") ? "/" : location.href;
      };
    } else if (!location.pathname.endsWith("login.html")) {
      const next = encodeURIComponent(location.pathname + location.search);
      slot.innerHTML = `<a class="button button--small" href="/login.html?next=${next}">Войти</a>`;
    }
  });
