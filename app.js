const $ = id => document.getElementById(id);
const TZ = 'Europe/Stockholm', AREAS = ['SE1','SE2','SE3','SE4'], FIELDS = ['tax','grid','markup','vat'];
const load = () => { try { return JSON.parse(localStorage.getItem('elpris')) || {}; } catch { return {}; } };
const cfg = { area: 'SE4', total: true, ...load() };
const save = () => { try { localStorage.setItem('elpris', JSON.stringify(cfg)); } catch {} };

const day = offset => {
  const d = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date()) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const time = t => new Date(t).toLocaleTimeString('sv-SE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fmt = v => v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num = (key, fallback) => {
  const v = parseFloat(String(cfg[key] ?? '').replace(',', '.'));
  return Number.isFinite(v) ? v : fallback;
};
// Pris i öre/kWh
const price = r => {
  const spot = r.SEK_per_kWh * 100;
  if (!cfg.total) return spot;
  const tax = num('tax', r.time_start < '2027' ? 36 : 36.2);
  return (spot + tax + num('grid', 0) + num('markup', 0)) * (1 + num('vat', 25) / 100);
};

let rows = [], sel = null, loadedDay = '', hasTomorrow = false, fetched = 0, request = 0;

async function getDay(date) {
  const [y, m, d] = date.split('-');
  const res = await fetch(`https://www.elprisetjustnu.se/api/v1/prices/${y}/${m}-${d}_${cfg.area}.json`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

async function refresh() {
  const id = ++request, today = day(0);
  fetched = Date.now();
  $('status').textContent = 'Hämtar priser…';
  const [a, b] = await Promise.allSettled([getDay(today), getDay(day(1))]);
  if (id !== request) return;
  const first = a.value || [], next = b.value || [];
  rows = [...first, ...next];
  loadedDay = today;
  hasTomorrow = next.length > 0;
  $('status').textContent =
    !first.length ? 'Kunde inte hämta dagens priser. Kontrollera uppkopplingen, appen försöker igen.' :
    hasTomorrow ? 'Visar idag och imorgon.' :
    b.status === 'rejected' ? 'Morgondagens priser kunde inte hämtas. Försöker igen.' :
    'Morgondagens priser brukar komma efter kl. 13.';
  render();
}

const current = () => rows.findIndex(r => Date.now() >= Date.parse(r.time_start) && Date.now() < Date.parse(r.time_end));
const label = r => {
  const d = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date(r.time_start));
  return `${d === day(0) ? 'Idag' : 'Imorgon'} ${time(r.time_start)}–${time(r.time_end)}`;
};

function render() {
  const i = current(), r = rows[i];
  $('now').textContent = r ? fmt(price(r)) : '–';
  $('nowInfo').textContent = r
    ? `${label(r)} i ${cfg.area}. Spotpris utan moms: ${fmt(r.SEK_per_kWh * 100)} öre.` +
      (cfg.total ? ' Stora siffran är med skatter och avgifter.' : '')
    : 'Inget aktuellt pris.';
  const s = rows[sel ?? i];
  $('pick').textContent = s ? `${label(s)}: ${fmt(price(s))} öre/kWh (spot ${fmt(s.SEK_per_kWh * 100)})` : 'Dra med fingret i grafen.';
  const p = rows.map(price);
  $('stats').textContent = p.length
    ? `Lägst ${fmt(Math.min(...p))}, medel ${fmt(p.reduce((x, y) => x + y) / p.length)}, högst ${fmt(Math.max(...p))} öre/kWh. Färgen visar billigare och dyrare kvartar i perioden.`
    : '';
  draw(p, i);
}

const L = 36;
function draw(p, now) {
  const c = $('chart'), dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  if (!p.length) return;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const min = Math.min(0, ...p), max = Math.max(10, ...p), span = max - min;
  const y = v => 16 + (max - v) / span * (h - 40), bw = (w - L) / p.length;
  const sorted = [...p].sort((a, b) => a - b), lo = sorted[Math.floor(p.length / 3)], hi = sorted[Math.floor(p.length * 2 / 3)];
  g.font = '12px system-ui';
  for (let k = 0; k <= 4; k++) {
    const v = min + span * k / 4;
    g.fillStyle = css('--line'); g.fillRect(L, y(v), w - L, 1);
    g.fillStyle = css('--mute'); g.fillText(Math.round(v), 0, y(v) + 4);
  }
  p.forEach((v, i) => {
    g.fillStyle = css(v <= lo ? '--low' : v >= hi ? '--high' : '--mid');
    g.fillRect(L + i * bw, Math.min(y(v), y(0)), Math.max(bw - .5, 1), Math.abs(y(v) - y(0)) || 1);
    const t = time(rows[i].time_start), every = hasTomorrow ? 12 : 6;
    if (t.endsWith('00') && parseInt(t) % every === 0) {
      g.fillStyle = css('--mute'); g.fillText(t.slice(0, 2), L + i * bw, h - 6);
    }
  });
  const mark = (i, width) => {
    if (i == null || i < 0 || !rows[i]) return;
    g.fillStyle = css('--fg'); g.fillRect(L + (i + .5) * bw - width / 2, 8, width, h - 30);
  };
  mark(now, 1);
  mark(sel, 3);
}

const chart = $('chart');
const scrub = e => {
  if (!rows.length) return;
  const b = chart.getBoundingClientRect();
  const i = Math.floor((e.clientX - b.left - L) / (b.width - L) * rows.length);
  sel = Math.max(0, Math.min(rows.length - 1, i));
  render();
};
chart.addEventListener('pointerdown', e => { chart.setPointerCapture(e.pointerId); scrub(e); });
chart.addEventListener('pointermove', e => { if (chart.hasPointerCapture(e.pointerId)) scrub(e); });
chart.addEventListener('keydown', e => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step || !rows.length) return;
  e.preventDefault();
  sel = Math.max(0, Math.min(rows.length - 1, (sel ?? Math.max(current(), 0)) + step));
  render();
});

AREAS.forEach(a => {
  const btn = document.createElement('button');
  btn.textContent = a;
  btn.setAttribute('aria-pressed', a === cfg.area);
  btn.onclick = () => {
    cfg.area = a; save();
    [...$('areas').children].forEach(x => x.setAttribute('aria-pressed', x === btn));
    rows = []; sel = null; render(); refresh();
  };
  $('areas').append(btn);
});
FIELDS.forEach(f => {
  $(f).value = cfg[f] ?? '';
  $(f).oninput = () => { cfg[f] = $(f).value; save(); render(); };
});
$('tax').placeholder = day(0) < '2027' ? '36,0' : '36,2';
$('total').checked = cfg.total;
$('total').onchange = () => { cfg.total = $('total').checked; save(); render(); };

function tick() {
  if (day(0) !== loadedDay) { sel = null; refresh(); }
  else if ((!hasTomorrow || current() < 0) && Date.now() - fetched > 600000) refresh();
  else render();
}
setInterval(tick, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
addEventListener('resize', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
refresh();
