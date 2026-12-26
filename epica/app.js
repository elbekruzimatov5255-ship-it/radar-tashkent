"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Radar ilovasi bilan bitta domen: kalitlar "epica-" bilan boshlanadi
const load = (k, d) => { try { return JSON.parse(localStorage.getItem("epica-" + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem("epica-" + k, JSON.stringify(v)); return true; } catch { toast("Xotiraga saqlab bo'lmadi", 1); return false; } };

let car = load("car", { year: "", engine: "", gear: "" });
let log = load("log", []);
let tab = "sym", sym = null, ans = {}, codeText = "", meas = {};
let lastReport = "";

function toast(t, err) {
  const e = $("#toast"); e.textContent = t; e.className = "toast" + (err ? " err" : ""); e.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2600);
}
// Korobka turiga to'g'ri kelmaydigan sabablarni chiqarib tashlaydi
const fits = id => !(CAUSES[id].at && car.gear === "mt") && !(CAUSES[id].mt && car.gear === "at");
function rank(score) {
  return Object.entries(score).filter(([id, v]) => v > 0 && fits(id)).sort((a, b) => b[1] - a[1]).slice(0, 6);
}
const add = (score, m) => { for (const k in m) score[k] = (score[k] || 0) + m[k]; };

const WHO = { 1: "O'zingiz qila olasiz", 2: "Tajriba va asbob kerak", 3: "Ustaga topshiring" };
function causesHtml(list) {
  if (!list.length) return `<p class="mute">Javoblarga mos sabab topilmadi. Mashinani ustaga ko'rsating.</p>`;
  const top = list[0][1];
  return list.map(([id, v], i) => {
    const c = CAUSES[id], r = v / top, lvl = r >= .75 ? ["Birinchi tekshiring", "hi"] : r >= .4 ? ["Keyin tekshiring", "mid"] : ["Kamroq ehtimol", "lo"];
    return `<details class="cause" data-id="${id}"><summary><span class="no">${i + 1}</span><span class="ct"><b>${esc(c.n)}</b>
      <small><span class="lv ${lvl[1]}">${lvl[0]}</span> · ${WHO[c.d]}</small></span></summary>
      <h4>Tekshirish</h4><ol>${c.check.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
      <h4>Tuzatish</h4><ol>${c.fix.map(x => `<li>${esc(x)}</li>`).join("")}</ol></details>`;
  }).join("");
}
const shareBtn = `<div class="row"><button data-act="share">Ustaga yuborish</button><button data-act="tolog">Daftarga yozish</button></div>`;
const report = (head, list) => { lastReport = head + "\nEhtimoliy sabablar:\n" + list.map(([id], i) => `${i + 1}. ${CAUSES[id].n}`).join("\n"); };
const carText = () => "Chevrolet Epica" + (car.year ? " " + car.year : "") + (car.engine ? ", " + car.engine : "") + (car.gear ? ", " + (car.gear === "at" ? "avtomat" : "mexanika") : "");

/* ---------- Belgi ---------- */
function viewSym() {
  if (!sym) {
    const groups = [...new Set(SYMPTOMS.map(s => s.g))];
    return `<h1>Mashinada nima bo'lyapti?</h1>` + groups.map(g => `<h2>${g}</h2><div class="list">` +
      SYMPTOMS.filter(s => s.g === g).map(s => `<button data-sym="${s.id}">${esc(s.n)}</button>`).join("") + `</div>`).join("");
  }
  return `<button class="back" data-act="back">‹ Barcha belgilar</button><h1>${esc(sym.n)}</h1>
    ${sym.stop ? `<div class="stop"><b>Diqqat!</b> ${esc(sym.stop)}</div>` : ""}${sym.note ? `<p class="note">${esc(sym.note)}</p>` : ""}
    <h2>Savollarga javob bering</h2>
    ${sym.q.map((q, i) => `<div class="q" role="group" aria-label="${esc(q[0])}"><p>${esc(q[0])}</p><div class="seg">
      ${[["y", "Ha"], ["n", "Yo'q"], ["", "Bilmayman"]].map(([v, t]) => `<button data-q="${i}" data-v="${v}" aria-pressed="${(ans[i] || "") === v}">${t}</button>`).join("")}</div></div>`).join("")}
    <h2>Ehtimoliy sabablar</h2><div id="out"></div>${shareBtn}`;
}
function updSym() {
  const score = { ...sym.c };
  sym.q.forEach((q, i) => { if (ans[i]) add(score, ans[i] === "y" ? q[1] : q[2]); });
  const list = rank(score);
  $("#out").innerHTML = causesHtml(list);
  const said = sym.q.map((q, i) => ans[i] ? `- ${q[0]} ${ans[i] === "y" ? "Ha" : "Yo'q"}` : "").filter(Boolean);
  report("Belgi: " + sym.n + (said.length ? "\n" + said.join("\n") : ""), list);
}

/* ---------- Kod ---------- */
const parseCodes = t => [...new Set((t.toUpperCase().replace(/О/g, "O").match(/[PBCU][0-9O][0-9A-FO]{3}(?![0-9A-Z])/g) || []).map(c => c[0] + c.slice(1).replace(/O/g, "0")))];
// Bazada yo'q kod uchun tuzilishidan umumiy ma'no
function generic(c) {
  if (c[0] === "B") return "Kuzov tizimi (airbag, salon elektronikasi).";
  if (c[0] === "C") return "Yurish qismi (ABS, rul, osma).";
  if (c[0] === "U") return "Bloklar orasidagi aloqa (CAN). Avval akkumulyator va simlarni tekshiring.";
  if (c[1] === "1" || (c[1] === "3" && c[2] < "4")) return "Zavodning o'z kodi. Aniq ma'nosini GM/Chevrolet kodlarini biladigan skaner ko'rsatadi.";
  const g = { 0: "Havo, yoqilg'i va zaharli gazlar", 1: "Havo va yoqilg'i aralashmasi", 2: "Yoqilg'i purkash zanjiri", 3: "O't oldirish tizimi", 4: "Chiqindi gazlarni nazorat qilish", 5: "Tezlik va salt aylanish", 6: "Boshqaruv bloki", 7: "Transmissiya", 8: "Transmissiya", 9: "Transmissiya" };
  return (g[c[2]] || "Motor yoki transmissiya") + " tizimi.";
}
const viewCode = () => `<h1>Xato kodini kiriting</h1>
  <label>Bir nechta bo'lsa, hammasini yozing<input id="code" value="${esc(codeText)}" placeholder="P0301 P0171" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>
  <div id="out"></div>
  <details class="info"><summary>Kodni iPhone'da qanday o'qiyman?</summary>
    <p>Kodni ELM327 OBD2 adapter o'qiydi. iPhone uchun <b>Wi-Fi</b> yoki <b>Bluetooth LE (4.0)</b> turini oling. Qutida "iOS" yoki "iPhone" yozuvi bo'lsin: oddiy Bluetooth 2.0 turi iPhone'ga ulanmaydi.</p>
    <ol><li>Adapterni rul ostidagi OBD2 raz'yomiga suqing, kalitni yoqing.</li><li>App Store'dan ELM327 bilan ishlaydigan dastur oling, masalan Car Scanner ELM OBD2.</li><li>Kodlarni o'qib, shu yerga yozing.</li></ol>
    <p>Adapter olmasangiz, kodni istalgan diagnostika ustaxonasida o'qitib, raqamini yozib oling.</p></details>
  <details class="info"><summary>Kodni o'chirish kerakmi?</summary><p>Avval kodni yozib oling va sababini tuzating, keyin o'chiring. Tuzatmasdan o'chirilsa, kod qaytadi va usta uchun kerakli ma'lumot yo'qoladi.</p></details>`;
function updCode() {
  const cs = parseCodes(codeText), out = $("#out");
  if (!cs.length) { lastReport = ""; out.innerHTML = codeText.trim() ? `<p class="mute">Kod harf va 4 ta belgidan iborat, masalan P0301.</p>` : ""; return; }
  const score = {}; let danger = 0;
  const rows = cs.map(c => {
    const d = CODES[c]; if (d) { add(score, d[2]); danger = Math.max(danger, d[1]); }
    const lv = d ? [, ["Xavfi past", "lo"], ["Tez orada tuzating", "mid"], ["Jiddiy", "hi"]][d[1]] : ["Bazada yo'q", "lo"];
    return `<div class="code"><b>${c}</b><span>${esc(d ? d[0] : generic(c))}<br><span class="lv ${lv[1]}">${lv[0]}</span></span></div>`;
  }).join("");
  const list = rank(score);
  out.innerHTML = rows + (danger === 3 ? `<div class="stop"><b>Diqqat!</b> Uzoq yo'lga chiqmang. Motor silkinsa, qizisa yoki moy chirog'i yonsa, to'xtab motorni o'chiring.</div>` : "") +
    (list.length ? `<h2>${cs.length > 1 ? "Kodlar bo'yicha umumiy sabablar" : "Ehtimoliy sabablar"}</h2>` + causesHtml(list) : `<p class="mute">Bu kod uchun aniq tavsiya yo'q. Kod raqamini ustaga ko'rsating.</p>`) + shareBtn;
  report("Xato kodlari: " + cs.map(c => c + " (" + (CODES[c] ? CODES[c][0] : generic(c)) + ")").join("; "), list);
}

/* ---------- O'lchov ---------- */
const FIELDS = [["voff", "Akkumulyator, motor o'chiq (V)", "12,6"], ["von", "Akkumulyator, motor ishlaganda (V)", "14,2"],
  ["temp", "Isigan motor harorati (°C)", "90"], ["rpm", "Isigan motor salt aylanishi (ayl/daq)", "700"],
  ["st", "Qisqa yoqilg'i korreksiyasi, STFT (%)", "2"], ["lt", "Uzoq yoqilg'i korreksiyasi, LTFT (%)", "4"]];
const viewMeas = () => `<h1>O'lchovlarni tekshirish</h1><p class="mute">Bilganlaringizni kiriting. Kuchlanishni oddiy multimetr, qolganini OBD2 skaner ko'rsatadi.</p>
  <div class="fields">${FIELDS.map(([k, t, p]) => `<label>${t}<input data-m="${k}" inputmode="text" autocomplete="off" placeholder="${p}" value="${esc(meas[k] || "")}"></label>`).join("")}</div><div id="out"></div>`;
function judge(m) {
  const r = [], put = (l, t, s) => r.push([l, t, s || {}]);
  if (m.voff != null) m.voff < 6 || m.voff > 16 ? put("bad", "O'chiq holatdagi kuchlanish noto'g'ri kiritilgan yoki akkumulyator butunlay nosoz.", { battery: 3 })
    : m.voff < 12 ? put("bad", "Akkumulyator zaryadsiz.", { battery: 4, alternator: 2 }) : m.voff < 12.4 ? put("warn", "Akkumulyator to'liq zaryadlanmagan.", { battery: 3 })
    : m.voff > 12.9 ? put("warn", "O'lchov yuqoriroq: motor yaqinda o'chirilgan bo'lsa, bir necha soatdan keyin qayta o'lchang.") : put("ok", "Akkumulyator zaryadi yaxshi.");
  if (m.von != null) m.von < 13.2 ? put("bad", "Generator yetarli zaryad bermayapti.", { alternator: 5, wiring: 1 }) : m.von > 15 ? put("bad", "Zaryad juda yuqori: regulyatorni tekshiring.", { alternator: 5 }) : put("ok", "Generator zaryadi me'yorda.");
  if (m.temp != null) m.temp >= 112 ? put("bad", "Motor qizib ketgan. To'xtating va sovishini kuting, qopqoqni ochmang.", { coolantleak: 4, fan: 3, thermostat: 3, pump: 2 })
    : m.temp > 105 ? put("warn", "Harorat yuqori, kuzatib turing. Ventilyator yonishini tekshiring.", { fan: 3, radiator: 2, coolantleak: 2 }) : m.temp < 75 ? put("warn", "15–20 daqiqa yurgandan keyin ham shunday bo'lsa, motor yetarli isimayapti.", { thermostat: 4, ect: 2 }) : put("ok", "Harorat me'yorda.");
  if (m.rpm != null) m.rpm < 550 ? put("warn", "Salt aylanish past.", { throttle: 4, vacuum: 1 }) : m.rpm > 950 ? put("warn", "Isigan motor uchun salt aylanish yuqori. Konditsioner o'chiqligini tekshiring.", { vacuum: 4, throttle: 3 }) : put("ok", "Salt aylanish me'yorda.");
  if (m.st != null || m.lt != null) {
    const t = (m.st || 0) + (m.lt || 0), s = (t > 0 ? "+" : "") + String(+t.toFixed(1)).replace(".", ",");
    t > 10 ? put(t > 20 ? "bad" : "warn", `Yoqilg'i korreksiyasi ${s}%: aralashma kambag'al. Bu raqam 2500 ayl/daq da kamaysa, havo sizishi ehtimoli yuqori; oshsa, yoqilg'i bosimi past.`, { vacuum: 4, maf: 3, fuelpump: 3 })
      : t < -10 ? put(t < -20 ? "bad" : "warn", `Yoqilg'i korreksiyasi ${s}%: aralashma boy.`, { injector: 3, maf: 3, o2: 2, airfilter: 1 }) : put("ok", `Yoqilg'i korreksiyasi ${s}%: me'yorda.`);
  }
  return r;
}
function updMeas() {
  const m = {}, bad = [];
  for (const [k, t] of FIELDS) { const s = (meas[k] || "").trim().replace(",", ".").replace("−", "-"); if (s) Number.isFinite(+s) ? m[k] = +s : bad.push(t); }
  const r = judge(m), score = {}; r.forEach(x => add(score, x[2]));
  const list = rank(score);
  $("#out").innerHTML = bad.map(t => `<p class="mute">${esc(t)}: faqat raqam kiriting.</p>`).join("") + r.map(x => `<div class="res ${x[0]}"><b>${{ ok: "Yaxshi", warn: "E'tibor bering", bad: "Nosoz" }[x[0]]}</b> ${esc(x[1])}</div>`).join("") +
    (list.length ? `<h2>Ehtimoliy sabablar</h2>` + causesHtml(list) : "") + (r.length ? shareBtn : "");
  lastReport = "";
  if (r.length) { report("O'lchovlar: " + FIELDS.filter(f => f[0] in m).map(f => f[1] + " = " + m[f[0]]).join("; "), list); if (!list.length) lastReport = lastReport.split("\n")[0] + "\nHammasi me'yorda."; }
}

/* ---------- Daftar ---------- */
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const opt = (v, t, cur) => `<option value="${v}"${v === cur ? " selected" : ""}>${t}</option>`;
const viewLog = () => `<h1>Mashina va ta'mir daftari</h1>
  <div class="fields three"><label>Yili<input data-car="year" inputmode="numeric" maxlength="4" value="${esc(car.year)}" placeholder="2010"></label>
  <label>Motor<select data-car="engine">${opt("", "Tanlang", car.engine)}${opt("2.0", "2.0", car.engine)}${opt("2.5", "2.5", car.engine)}</select></label>
  <label>Korobka<select data-car="gear">${opt("", "Tanlang", car.gear)}${opt("at", "Avtomat", car.gear)}${opt("mt", "Mexanika", car.gear)}</select></label></div>
  <h2>Yangi yozuv</h2><div class="fields"><label>Sana<input id="ld" type="date" value="${today()}"></label><label>Probeg (km)<input id="lk" inputmode="numeric" placeholder="150000"></label></div>
  <label>Nima qilindi<textarea id="lt" rows="3" placeholder="Masalan: moy va filtr almashtirildi"></textarea></label>
  <button class="primary wide" data-act="addlog">Saqlash</button>
  <h2>Yozuvlar</h2>${log.length ? log.map(l => `<div class="entry"><div><b>${esc(l.d.split("-").reverse().join("."))}</b>${l.k ? ` · ${esc(l.k)} km` : ""}<p>${esc(l.t)}</p></div><button data-del="${l.id}" aria-label="Yozuvni o'chirish">O'chirish</button></div>`).join("") + `<button class="wide" data-act="sharelog">Daftarni yuborish</button>` : `<p class="mute">Hali yozuv yo'q. Moy, sham va filtr almashtirilganini shu yerga yozib boring.</p>`}
  <p class="mute">Yozuvlar faqat shu telefonda saqlanadi. Safari ma'lumotlari tozalansa, ular ham o'chadi, shuning uchun vaqti-vaqti bilan "Daftarni yuborish" orqali nusxa oling.</p>`;

async function share(text) {
  try { if (navigator.share) return await navigator.share({ text }); await navigator.clipboard.writeText(text); toast("Matn nusxalandi"); }
  catch (e) { if (e.name !== "AbortError") toast("Yuborib bo'lmadi", 1); }
}
const addLog = (t, k = "", d = today()) => { const next = [{ id: Date.now() + "" + Math.random().toString().slice(2, 6), d, k, t }, ...log].sort((a, b) => b.d.localeCompare(a.d)); if (!save("log", next)) return false; log = next; return true; };

const VIEWS = { sym: [viewSym, () => sym && updSym()], code: [viewCode, updCode], meas: [viewMeas, updMeas], log: [viewLog, () => { }] };
function render(keep) {
  $("#main").innerHTML = VIEWS[tab][0](); VIEWS[tab][1]();
  document.querySelectorAll("nav button").forEach(b => b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  if (!keep) scrollTo(0, 0);
}
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.tab) { if (d.tab === "sym" && tab === "sym") sym = null; tab = d.tab; render(); }
  else if (d.sym) { sym = SYMPTOMS.find(s => s.id === d.sym); ans = {}; render(); }
  else if (d.q) { ans[d.q] = d.v; b.parentNode.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); updSym(); }
  else if (d.del) { if (confirm("Bu yozuv o'chirilsinmi?")) { const next = log.filter(l => l.id !== d.del); if (save("log", next)) log = next; render(1); } }
  else if (d.act === "back") { sym = null; render(); }
  else if (d.act === "share") share(carText() + "\n" + lastReport);
  else if (d.act === "tolog") { if (addLog(lastReport)) toast("Daftarga yozildi"); }
  else if (d.act === "sharelog") share(carText() + "\n\n" + log.map(l => `${l.d}${l.k ? " · " + l.k + " km" : ""}\n${l.t}`).join("\n\n"));
  else if (d.act === "addlog") { const t = $("#lt").value.trim(); if (!t) return toast("Nima qilinganini yozing", 1); if (addLog(t, $("#lk").value.trim(), $("#ld").value || today())) { render(1); toast("Saqlandi"); } }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "code") { codeText = t.value; updCode(); }
  else if (t.dataset.m) { meas[t.dataset.m] = t.value; updMeas(); }
  else if (t.dataset.car) { car[t.dataset.car] = t.value.trim(); save("car", car); }
});
render();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => { });
