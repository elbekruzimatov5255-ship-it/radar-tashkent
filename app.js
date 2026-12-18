// Radar ogohlantirish — Toshkent. GPS + kameralar bazasi asosida ishlaydi.
{
  const $ = id => document.getElementById(id);
  const TASHKENT = [41.2995, 69.2401];
  const BBOX = '41.18,69.08,41.43,69.48'; // janub, g'arb, shimol, sharq
  const TYPES = {
    radar:  { name: 'Tezlik radari',        short: 'R',  color: '#ff3b3b' },
    kamera: { name: 'Fotokamera',           short: 'K',  color: '#ff7a1a' },
    orta:   { name: "O'rtacha tezlik nazorati", short: 'O', color: '#a855f7' },
    mobil:  { name: "Ko'chma radar",        short: 'M',  color: '#4fb3e8' }
  };

  // ---------- Saqlash ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  let cams = load('radar.cams', []);
  const settings = Object.assign({ dist: 'auto', tol: 5, beep: true, voice: true, follow: true }, load('radar.settings', {}));
  const saveCams = () => { save('radar.cams', cams); drawCams(); };

  // ---------- Geometriya ----------
  const R = 6371000, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  function dist(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function bearing(a, b) {
    const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const fmtDist = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m';

  // ---------- Xarita ----------
  const map = L.map('map', { zoomControl: false, attributionControl: true }).setView(TASHKENT, 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap'
  }).addTo(map);
  const camLayer = L.layerGroup().addTo(map);
  const meMarker = L.marker(TASHKENT, { icon: L.divIcon({ className: '', html: '<div class="me-ico"></div>', iconSize: [22, 22] }), zIndexOffset: 1000 });

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function drawCams() {
    camLayer.clearLayers();
    cams.forEach(c => {
      const t = TYPES[c.type] || TYPES.radar;
      const icon = L.divIcon({ className: '', iconSize: [30, 30], html: `<div class="cam-ico" style="background:${t.color}">${c.limit || t.short}</div>` });
      const m = L.marker([c.lat, c.lon], { icon }).addTo(camLayer);
      m.bindPopup(`<b>${esc(t.name)}</b><br>Cheklov: ${c.limit ? esc(c.limit) + ' km/soat' : 'nomaʼlum'}` +
        (c.dir != null ? `<br>Yo'nalish: ${Math.round(c.dir)}°` : '') +
        (c.note ? `<br>${esc(c.note)}` : '') + (c.src === 'osm' ? '<br><small>Manba: OpenStreetMap</small>' : '') +
        `<br><button data-del="${esc(c.id)}">O'chirish</button>`);
    });
    $('camCount').textContent = `(${cams.length} ta)`;
  }
  map.on('popupopen', e => {
    const b = e.popup.getElement().querySelector('[data-del]');
    if (b) b.onclick = () => { cams = cams.filter(c => c.id !== b.dataset.del); saveCams(); map.closePopup(); };
  });

  // ---------- Ovoz ----------
  let actx;
  function beep(times = 1, freq = 880) {
    if (!settings.beep) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < times; i++) {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.25;
        o.frequency.value = freq; o.type = 'square';
        g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.2);
      }
    } catch {}
  }
  function say(text) {
    if (!settings.voice || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = speechSynthesis.getVoices();
      const voice = v.find(x => /^uz/i.test(x.lang)) || v.find(x => /^tr/i.test(x.lang)) || v.find(x => /^ru/i.test(x.lang));
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'uz-UZ';
      speechSynthesis.speak(u);
    } catch {}
  }

  // ---------- Kuzatuv ----------
  let watchId = null, last = null, pos = null, heading = null, speedKmh = 0, wakeLock = null;
  const alerted = {}; // kamera id -> 0/1/2 bosqich
  let overSpeedAt = 0;

  function alertDistance() {
    if (settings.dist !== 'auto') return +settings.dist;
    return Math.min(900, Math.max(300, speedKmh * 8)); // 60 km/soat ≈ 480 m
  }

  function onPosition(p) {
    const now = { lat: p.coords.latitude, lon: p.coords.longitude, t: p.timestamp || Date.now() };
    let spd = p.coords.speed; // m/s
    if (last) {
      const d = dist(last, now), dt = (now.t - last.t) / 1000;
      if ((spd == null || isNaN(spd)) && dt > 0) { spd = d / dt; if (spd > 70) spd = null; } // GPS sakrashini e'tiborsiz qoldiramiz
      if (d > 3) heading = (p.coords.heading != null && !isNaN(p.coords.heading) && spd > 1) ? p.coords.heading : bearing(last, now);
    }
    speedKmh = Math.max(0, Math.round((spd || 0) * 3.6));
    last = now; pos = now;
    meMarker.setLatLng([now.lat, now.lon]);
    if (!map.hasLayer(meMarker)) meMarker.addTo(map);
    if (settings.follow) map.setView([now.lat, now.lon], Math.max(map.getZoom(), 15), { animate: true });
    setGps('on', `GPS ±${Math.round(p.coords.accuracy || 0)} m`);
    check();
    if (wantHere) { wantHere = false; openCamDialog(now.lat, now.lon); }
  }

  function check() {
    $('speed').textContent = speedKmh;
    if (!pos) return;
    const range = alertDistance();
    let best = null;
    for (const c of cams) {
      const d = dist(pos, c);
      if (d > range + 250) { delete alerted[c.id]; continue; }
      // Kamera oldindami? (orqada qolgan kameralarni hisobga olmaymiz)
      const ahead = heading == null || d < 40 || angDiff(heading, bearing(pos, c)) < 70;
      // Kamera faqat bir yo'nalishni kuzatsa
      const sameDir = c.dir == null || heading == null || angDiff(heading, c.dir) < 60;
      if (!ahead || !sameDir) continue;
      if (!best || d < best.d) best = { c, d };
    }
    showNext(best, range);
    // Tezlik oshishi
    const lim = best && best.d <= range ? best.c.limit : null;
    const over = lim && speedKmh > lim + (+settings.tol || 0);
    $('speedBox').classList.toggle('over', !!over);
    if (over && Date.now() - overSpeedAt > 6000) { overSpeedAt = Date.now(); beep(3, 1200); say(`Tezlikni kamaytiring! Cheklov ${lim}`); }
  }

  function showNext(best, range) {
    const box = $('alert');
    if (!best) {
      $('nextInfo').textContent = cams.length ? 'Yaqin atrofda yo\'q' : 'Baza bo\'sh — Menyu orqali yuklang';
      $('limitSign').hidden = true; box.hidden = true; return;
    }
    const { c, d } = best, t = TYPES[c.type] || TYPES.radar;
    $('nextInfo').textContent = `${t.name} · ${fmtDist(d)}`;
    $('limitSign').hidden = !c.limit; $('limitVal').textContent = c.limit || '';
    if (d <= range) {
      box.hidden = false;
      box.classList.toggle('near', d < 150);
      $('alertType').textContent = 'Oldinda: ' + t.name;
      $('alertDist').textContent = fmtDist(d);
      $('alertLimit').textContent = c.limit ? `Cheklov ${c.limit} km/soat` : '';
      const stage = d < 150 ? 2 : 1;
      if ((alerted[c.id] || 0) < stage) {
        alerted[c.id] = stage;
        if (stage === 1) { beep(2); say(`Oldinda ${t.name.toLowerCase()}, ${fmtDist(d).replace('m', 'metr').replace('km', 'kilometr')}` + (c.limit ? `, cheklov ${c.limit}` : '')); }
        else beep(1, 1000);
      }
    } else box.hidden = true;
  }

  function setGps(cls, text) { const g = $('gps'); g.className = 'gps ' + cls; g.textContent = text; }

  async function start() {
    if ($('setSim').checked) { setGps('on', 'Sinov rejimi'); running(true); return; }
    if (!('geolocation' in navigator)) { setGps('off', 'GPS yo\'q'); return; }
    setGps('wait', 'GPS qidirilmoqda…');
    watchId = navigator.geolocation.watchPosition(onPosition, err => {
      setGps('off', err.code === 1 ? 'Ruxsat berilmadi' : 'GPS xatosi');
      if (wantHere) { wantHere = false; toast(err.code === 1 ? 'Joylashuvga ruxsat berilmadi. Kamerani "+ Xaritadan" orqali qo\'shing' : 'GPS topilmadi. "+ Xaritadan" orqali qo\'shing', true); }
    }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
    running(true);
    beep(1, 600); // iOS'da ovozni "ochish" uchun foydalanuvchi bosganda chalamiz
  }
  function stop() {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null; try { wakeLock?.release(); } catch {}
    setGps('off', 'GPS o\'chiq'); running(false); $('alert').hidden = true;
  }
  let isRunning = false;
  function running(v) { isRunning = v; $('startBtn').textContent = v ? 'To\'xtatish' : 'Boshlash'; }
  $('startBtn').onclick = () => isRunning ? stop() : start();
  document.addEventListener('visibilitychange', async () => {
    if (isRunning && !document.hidden && !wakeLock) try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  });

  // ---------- Dialog va xabar (eski iOS uchun zaxira bilan) ----------
  const hasDlg = typeof HTMLDialogElement === 'function' && 'showModal' in HTMLDialogElement.prototype;
  if (!hasDlg) document.body.classList.add('nodlg');
  const openDlg = d => { try { if (hasDlg) d.showModal(); else d.setAttribute('open', ''); } catch { d.setAttribute('open', ''); } };
  const closeDlg = d => { try { if (hasDlg && d.open) d.close(); } catch {} d.removeAttribute('open'); };
  let toastT;
  function toast(text, err) {
    const t = $('toast'); t.textContent = text; t.classList.toggle('err', !!err); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3000);
  }

  // ---------- Kamera qo'shish ----------
  let pending = null, addMode = false, wantHere = false;
  function openCamDialog(lat, lon) {
    pending = { lat, lon };
    $('camNote').value = '';
    $('camDir').querySelector('[value=cur]').disabled = heading == null;
    $('camDir').value = '';
    openDlg($('camDlg'));
  }
  $('camCancel').onclick = () => { pending = null; closeDlg($('camDlg')); };
  $('camSave').onclick = () => {
    if (!pending) { closeDlg($('camDlg')); return; }
    const raw = $('camLimit').value.replace(/\D/g, '');
    const lim = raw ? parseInt(raw, 10) : 0;
    if (lim > 150) { toast('Cheklov 150 km/soatdan oshmasin', true); return; }
    const cam = {
      id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      lat: +pending.lat.toFixed(6), lon: +pending.lon.toFixed(6),
      type: $('camType').value, limit: lim > 0 ? lim : null,
      dir: $('camDir').value === 'cur' && heading != null ? Math.round(heading) : null,
      note: $('camNote').value.trim(), src: 'user'
    };
    cams.push(cam); pending = null; closeDlg($('camDlg'));
    saveCams(); check();
    map.panTo([cam.lat, cam.lon]);
    toast(`Kamera qo'shildi (jami ${cams.length} ta)`);
  };
  $('hereBtn').onclick = () => {
    if (pos) { openCamDialog(pos.lat, pos.lon); return; }
    if ($('setSim').checked) { toast('Sinov rejimida avval xaritani bosib joy tanlang', true); if (!isRunning) start(); return; }
    wantHere = true;
    toast('Joylashuv aniqlanmoqda… biroz kuting');
    if (!isRunning) start();
  };
  const setAddMode = v => { addMode = v; $('addHint').hidden = !v; };
  $('mapAddBtn').onclick = () => setAddMode(true);
  $('addCancel').onclick = () => setAddMode(false);

  map.on('click', e => {
    if (addMode) { setAddMode(false); openCamDialog(e.latlng.lat, e.latlng.lng); return; }
    if ($('setSim').checked && isRunning) {
      // Sinov: tanlangan joyga "yetib keldik"
      const sp = +$('simSpeed').value / 3.6, t = Date.now();
      onPosition({ coords: { latitude: e.latlng.lat, longitude: e.latlng.lng, speed: sp, heading: null, accuracy: 5 }, timestamp: t });
    }
  });
  map.on('dragstart', () => { if (isRunning && settings.follow) { settings.follow = false; $('setFollow').checked = false; save('radar.settings', settings); } });

  // ---------- Menyu ----------
  $('setDist').value = settings.dist; $('setTol').value = settings.tol;
  $('setBeep').checked = settings.beep; $('setVoice').checked = settings.voice; $('setFollow').checked = settings.follow;
  $('menuBtn').onclick = () => { $('menuMsg').textContent = ''; openDlg($('menuDlg')); };
  $('menuClose').onclick = () => closeDlg($('menuDlg'));
  for (const [id, key, prop] of [['setDist', 'dist', 'value'], ['setTol', 'tol', 'value'], ['setBeep', 'beep', 'checked'], ['setVoice', 'voice', 'checked'], ['setFollow', 'follow', 'checked']])
    $(id).addEventListener('change', () => { settings[key] = $(id)[prop]; save('radar.settings', settings); check(); });
  $('simSpeed').oninput = () => { $('simSpeedVal').textContent = $('simSpeed').value; };
  $('setSim').onchange = () => { if (isRunning) stop(); };
  const msg = t => { $('menuMsg').textContent = t; };

  $('osmBtn').onclick = async () => {
    msg('Yuklanmoqda…');
    const q = `[out:json][timeout:30];(node["highway"="speed_camera"](${BBOX});node["enforcement"~"maxspeed|average_speed|traffic_signals"](${BBOX}););out body;`;
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      let added = 0;
      for (const n of data.elements || []) {
        if (n.lat == null) continue;
        const id = 'osm' + n.id;
        if (cams.some(c => c.id === id || dist(c, n) < 25)) continue;
        const tg = n.tags || {}, lim = parseInt(tg.maxspeed, 10), dir = parseFloat(tg.direction);
        cams.push({
          id, lat: n.lat, lon: n.lon, src: 'osm',
          type: tg.enforcement === 'average_speed' ? 'orta' : tg.enforcement === 'traffic_signals' ? 'kamera' : 'radar',
          limit: lim > 0 ? lim : null, dir: isNaN(dir) ? null : dir, note: tg.name || tg['addr:street'] || ''
        });
        added++;
      }
      saveCams(); check();
      msg(`${added} ta yangi kamera qo'shildi (OpenStreetMap'da topilgani: ${data.elements?.length || 0}).`);
    } catch (e) { msg('Yuklab bo\'lmadi. Internetni tekshirib, qayta urinib ko\'ring.'); }
  };
  $('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(cams, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'toshkent-kameralar.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('importFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const arr = JSON.parse(await f.text());
      if (!Array.isArray(arr)) throw 0;
      let added = 0;
      for (const c of arr) {
        if (typeof c.lat !== 'number' || typeof c.lon !== 'number') continue;
        if (cams.some(x => x.id === c.id || dist(x, c) < 25)) continue;
        cams.push({ id: String(c.id || 'i' + Math.random().toString(36).slice(2)), lat: c.lat, lon: c.lon, type: TYPES[c.type] ? c.type : 'radar',
          limit: parseInt(c.limit, 10) || null, dir: typeof c.dir === 'number' ? c.dir : null, note: String(c.note || ''), src: c.src || 'import' });
        added++;
      }
      saveCams(); check(); msg(`${added} ta kamera yuklandi.`);
    } catch { msg('Fayl noto\'g\'ri formatda.'); }
    e.target.value = '';
  };
  $('clearBtn').onclick = () => {
    if ($('clearBtn').dataset.sure) { cams = []; saveCams(); check(); msg('Baza tozalandi.'); delete $('clearBtn').dataset.sure; $('clearBtn').textContent = 'Barcha kameralarni o\'chirish'; }
    else { $('clearBtn').dataset.sure = 1; $('clearBtn').textContent = 'Ishonchingiz komilmi? Yana bosing'; }
  };

  drawCams(); check();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
