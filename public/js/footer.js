// Подвал сайта (одинаковый на всех страницах). Категории подгружаются из API.
(async () => {
  const el = document.getElementById("footer");
  if (!el) return;
  const cats = await api("/api/categories").catch(() => []);
  await auth.ready;
  el.innerHTML = `
    <div class="footer__inner">
      <div class="footer__brand">
        <a class="header__logo" href="/"><span class="header__mark" aria-hidden="true"></span>афиша</a>
        <p class="footer__about">Концерты, театр, кино и стендап. Выбирайте места на схеме зала и бронируйте билеты онлайн.</p>
      </div>
      <nav class="footer__col" aria-label="Афиша">
        <h2 class="footer__title">Афиша</h2>
        <a class="footer__link" href="/">Все мероприятия</a>
        <a class="footer__link" href="/tickets.html">Мои билеты</a>
        ${
          auth.user
            ? ""
            : '<a class="footer__link" href="/login.html">Вход</a><a class="footer__link" href="/login.html?mode=register">Регистрация</a>'
        }
      </nav>
      <nav class="footer__col" aria-label="Категории">
        <h2 class="footer__title">Категории</h2>
        ${cats.map((c) => `<a class="footer__link" href="/?category=${c.id}">${esc(c.name)}</a>`).join("")}
      </nav>
      <nav class="footer__col" aria-label="Помощь">
        <h2 class="footer__title">Помощь</h2>
        <a class="footer__link" href="/help.html#booking">Как забронировать</a>
        <a class="footer__link" href="/help.html#cancel">Отмена брони</a>
        <a class="footer__link" href="/help.html#account">Аккаунт и вход</a>
        <a class="footer__link" href="/help.html#contacts">Контакты</a>
      </nav>
    </div>
    <div class="footer__bottom">
      <div class="footer__inner footer__inner--bottom">
        <span>© ${new Date().getFullYear()} Афиша</span>
        <span>Курсовой проект: АИС поиска и бронирования билетов</span>
      </div>
    </div>`;
})();
