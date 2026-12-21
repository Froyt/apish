const api = async (url, opts = {}) => {
  const r = await fetch(url, {
    ...opts,
    headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), ...opts.headers },
  });
  let data = null;
  try {
    data = await r.json();
  } catch {}
  if (!r.ok) throw new Error(data?.error || "Ошибка запроса");
  return data;
};
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const fmtDate = (iso) =>
  new Date(iso).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
const fmtDay = (iso) =>
  new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
const fmtPrice = (n) => n.toLocaleString("ru-RU") + " ₽";
const plural = (n, forms) => {
  const m = n % 100,
    l = n % 10;
  return forms[m > 10 && m < 15 ? 2 : l === 1 ? 0 : l >= 2 && l <= 4 ? 1 : 2];
};
