// Для учебной базы с исходным расписанием. Переносит весь календарь на одинаковое число дней.
const db = require("./db");
const day = new Date(Date.now()+10800000).toISOString().slice(0,10);
const first = db.prepare("SELECT min(date(starts_at)) AS d FROM sessions").get().d;
if(first && first<=day){
 const shift = Math.round((Date.parse(day)-Date.parse(first))/86400000)+1;
 db.prepare("UPDATE sessions SET starts_at=strftime('%Y-%m-%dT%H:%M',starts_at,?)").run('+'+shift+' days');
 console.log("Учебное расписание перенесено на "+shift+" дн. Брони сохранены.");
}else console.log("Расписание уже актуально.");
