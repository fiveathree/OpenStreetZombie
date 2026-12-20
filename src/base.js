// 安全屋同據點（第 5 階段）：據點類型、設施、六樣需要、天亮結算（消耗、留守工作、事件）、末日廣播、需要變任務、新據點評分。
// 淨係規則，冇畫面；存檔放喺 save.bases／save.day／save.phase／save.cast／save.today／save.shops。
import { LOOT, SHOP_REGEN, RES_NAMES } from './stats.js';
import { hero } from './heroes.js';

export const RES = ['food', 'water', 'meds', 'parts', 'fuel', 'ammo'];
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));

// 據點類型：cap 人數上限、safety 基本安全、hyg／med 加減、rooms 平面圖五間房（設施擺入去）
export const SITES = {
  home: { name: '屋企單位', cap: 4, safety: 40, rooms: ['廳', '廚房', '廁所', '房', '露台'], desc: '屋企有少量存糧；可以清成棟大廈' },
  building: { name: '成棟大廈', cap: 15, safety: 50, roof: true, rooms: ['大閘', '管理處', '樓梯', '單位', '天台'], desc: '封樓下大閘；天台種菜、儲雨水' },
  supermarket: { name: '超市', cap: 20, safety: 20, food: 3, roof: true, rooms: ['玻璃門', '收銀處', '辦公室', '貨倉', '天台'], desc: '食物多、地方大；玻璃門多，好難守' },
  pharmacy: { name: '藥局', cap: 6, safety: 35, med: 25, rooms: ['門口', '藥櫃', '診症室', '貨倉', '後巷'], desc: '醫療加成；地方細、住得少人' },
  sewer: { name: '地下水道', cap: 15, safety: 60, hyg: -25, flood: true, rooms: ['井口', '主渠', '岔口', '乾區', '出口'], desc: '隱蔽、喪屍少入；衛生差、易病，颱風會水浸' },
  parking: { name: '地下停車場（防空洞）', cap: 30, safety: 65, power: true, rooms: ['車道入口', 'B1', '機房', 'B2', '樓梯'], desc: '最安全、地方大；通風照明要靠發電機' },
  school: { name: '學校', cap: 30, safety: 15, roof: true, rooms: ['校門', '禮堂', '教員室', '課室', '操場'], desc: '床位多，操場可以種嘢；出入口多，難守' },
  police: { name: '警局', cap: 15, safety: 60, ammo: 2, rooms: ['正門', '辦公室', '拘留室', '武器庫', '後門'], desc: '武器庫、防禦高；要先清走精英喪屍' },
  hospital: { name: '醫院', cap: 20, safety: 30, med: 40, roof: true, rooms: ['急症室', '藥房', '手術室', '病房', '天台'], desc: '醫療最好；本身係喪屍巢穴' },
};

// 設施：room = 擺喺平面圖邊間房；cost 每升一級 ×(級數+1)
export const FAC = {
  barricade: { name: '路障・鐵閘', ch: '障', max: 3, cost: { parts: 8 }, room: 0, desc: '夜晚門口有路障，屍要打爛先入到' },
  tower: { name: '箭塔・瞭望台', ch: '塔', max: 3, cost: { parts: 10, ammo: 6 }, room: 0, desc: '夜晚自動射屍；大地圖主城都有' },
  generator: { name: '發電機', ch: '電', max: 1, cost: { parts: 12, fuel: 6 }, room: 3, desc: '每日用 1 燃料；醫療室、無線電要電' },
  rain: { name: '雨水收集', ch: '雨', max: 2, cost: { parts: 6 }, room: 4, desc: '每級每日 +3 水' },
  garden: { name: '天台菜園', ch: '菜', max: 2, cost: { food: 4, water: 4 }, room: 4, roof: true, desc: '每級每日 +3 食物（用 1 水）；要有天台' },
  kitchen: { name: '廚房', ch: '廚', max: 1, cost: { parts: 8 }, room: 1, desc: '食物耐飽：每人少食四分一；士氣 +' },
  medbay: { name: '醫療室', ch: '醫', max: 1, cost: { meds: 6, parts: 4 }, room: 2, desc: '每日醫好一個傷者（要電）' },
  bench: { name: '工作枱', ch: '工', max: 1, cost: { parts: 10 }, room: 3, desc: '每日用 1 零件造 3 彈藥' },
  beds: { name: '床位', ch: '床', max: 4, cost: { parts: 6 }, room: 3, desc: '每級 +3 人上限（唔超過據點容量）' },
  radio: { name: '無線電', ch: '訊', max: 1, cost: { parts: 8 }, room: 2, desc: '末日廣播獎勵加倍；收空投同求救（要電）' },
};
export const facCost = (k, lvl) => Object.fromEntries(Object.entries(FAC[k].cost).map(([r, v]) => [r, v * (lvl + 1)]));

// 留守：按職業自動做嘢（唔使逐個排）
export const GUARD_JOB = { medic: '醫傷者', tank: '修路障', control: '清潔消毒', support: '附近執物資', dps: '守夜' };

// ---------------- 基本查詢 ----------------
export const baseById = (s, id) => s.bases.find(b => b.id === id);
export const stockOf = (s, b) => (b.id === 'home' ? s.res : b.stock);
export const heroBase = (s, id) => s.heroes[id]?.base || 'home';
export const heroesAt = (s, b) => Object.keys(s.heroes).filter(id => s.heroes[id].owned && hero(id) && heroBase(s, id) === b.id);
export const guardsOf = (s, b) => (b.guards || []).filter(id => s.heroes[id]?.owned && heroBase(s, id) === b.id);
export const popOf = (s, b) => (b.pop || 0) + heroesAt(s, b).length + (b.id === 'home' ? 1 : 0); // 屋企有埋你自己
export const capOf = b => Math.min(SITES[b.type].cap, 4 + 3 * (b.fac.beds || 0));
export const powered = (s, b) => (b.fac.generator || 0) > 0 && stockOf(s, b).fuel > 0;
const roleOf = id => hero(id)?.role;

export function canPay(stock, cost) { return Object.entries(cost).every(([k, v]) => (stock[k] || 0) >= v); }
export function pay(stock, cost) { for (const [k, v] of Object.entries(cost)) stock[k] -= v; }

// 新據點
export function newBase(type, map, x, y, name) {
  return { id: type === 'home' ? 'home' : `b${Date.now().toString(36)}`, type, map, x, y, name, pop: 0, hyg: 70, mor: 60, calm: 0, guards: [], fac: { beds: type === 'home' ? 0 : 1 }, stock: type === 'home' ? undefined : Object.fromEntries(RES.map(r => [r, 0])) };
}

// ---------------- 六樣需要（0–100）----------------
export const NEEDS = { food: '食物', water: '水', safety: '安全', hygiene: '衛生', medical: '醫療', morale: '士氣' };
export function needs(s, b) {
  const st = stockOf(s, b), p = Math.max(1, popOf(s, b)), T = SITES[b.type], f = b.fac;
  const g = guardsOf(s, b).map(roleOf), over = Math.max(0, popOf(s, b) - capOf(b));
  const injured = heroesAt(s, b).filter(id => s.heroes[id].injured).length;
  return {
    food: clamp(st.food / p / 3 * 100),
    water: clamp(st.water / p / 3 * 100),
    safety: clamp(T.safety + (f.barricade || 0) * 12 + (f.tower || 0) * 10 + g.filter(r => r === 'tank' || r === 'dps').length * 8 + (b.calm || 0) * 12 - (s.day - 1) * 1.5),
    hygiene: clamp(b.hyg + (T.hyg || 0) - over * 12),
    medical: clamp(st.meds / p * 20 + (T.med || 0) + (f.medbay && powered(s, b) ? 25 : 0) + (g.includes('medic') ? 25 : 0) - injured * 12),
    morale: clamp(b.mor - over * 10),
  };
}
export const light = v => (v >= 60 ? 'ok' : v >= 30 ? 'warn' : 'bad');

// ---------------- 需要變任務：邊樣唔夠，就出一個要親手打嘅街頭任務 ----------------
// task.kind：loot（搜指定類型嘅店）、kill（殺幾多隻）、rescue（救幾多個）；fix：完成之後點樣補返
export const NEED_TASKS = {
  food: { title: '突襲超市', desc: '限時 3 分鐘，搜一間超市', task: { kind: 'loot', type: 'supermarket', alt: 'store', n: 1 }, duration: 180, fix: { food: 0 } },
  water: { title: '拎濾芯', desc: '去五金行拎濾芯：返屋之後每日多 2 水', task: { kind: 'loot', type: 'hardware', n: 1 }, fix: { water: 15 } },
  safety: { title: '清街', desc: '清走附近街道 120 隻屍：之後兩晚屍潮細啲', task: { kind: 'kill', n: 120 }, fix: { calm: 2 } },
  hygiene: { title: '消毒同燒屍', desc: '去五金行拎消毒用品', task: { kind: 'loot', type: 'hardware', n: 1 }, fix: { hyg: 35 } },
  medical: { title: '突入藥局', desc: '搜一間藥局或者醫院', task: { kind: 'loot', type: 'pharmacy', alt: 'hospital', n: 1 }, fix: { meds: 0 } },
  morale: { title: '救被困倖存者', desc: '救 2 個被困嘅人：佢哋會跟你返屋', task: { kind: 'rescue', n: 2 }, fix: { mor: 30 } },
};
// 返屋之後補需要
export function applyFix(s, b, key) {
  const fx = NEED_TASKS[key].fix, st = stockOf(s, b);
  if (fx.water) { st.water += fx.water; b.filter = true; } // 濾芯：之後每日多 2 水
  if (fx.calm) b.calm = Math.max(b.calm || 0, fx.calm);
  if (fx.hyg) b.hyg = Math.min(100, b.hyg + fx.hyg);
  if (fx.mor) b.mor = Math.min(100, b.mor + fx.mor);
}

// ---------------- 搜過嘅店：每日補返少少 ----------------
export function shopsFor(s, mapId) {
  const m = (s.shops[mapId] ||= {});
  for (const v of Object.values(m)) { v.left = Math.min(1, v.left + SHOP_REGEN * (s.day - v.day)); v.day = s.day; }
  return m;
}
export function saveShops(s, mapId, pois) {
  const m = (s.shops[mapId] ||= {});
  for (const p of pois) if (LOOT[p.type] && p.left < 1) m[p.key] = { left: p.left, day: s.day };
}

// ---------------- 末日廣播：每日一個任務 ----------------
const CASTS = [
  { id: 'kill', n: 200, text: '今日殺 200 隻喪屍' },
  { id: 'shops', n: 3, text: '今日搜 3 間店' },
  { id: 'food', n: 15, text: '今日帶 15 食物返屋' },
  { id: 'full', text: '今日背包裝滿先撤離' },
  { id: 'rescue', n: 2, text: '今日救 2 個倖存者' },
  { id: 'night', text: '今晚守屋，路障唔好被打爛' },
];
export function rollCast(s) {
  const c = CASTS[(Math.random() * CASTS.length) | 0], r = RES[(Math.random() * RES.length) | 0];
  s.cast = { day: s.day, id: c.id, n: c.n, text: c.text, reward: { [r]: 12, parts: 6 }, done: false };
}
// r：{ kills, shops, bag, bagFull, rescued, night, breach }
export function checkCast(s, r) {
  const c = s.cast;
  if (!c || c.done || c.day !== s.day) return null;
  const ok = { kill: r.kills >= c.n, shops: r.shops >= c.n, food: (r.bag?.food || 0) >= c.n, full: r.bagFull, rescue: r.rescued >= c.n, night: r.night && !r.breach && r.doorLeft >= 0.5 }[c.id];
  if (!ok) return null;
  c.done = true;
  const home = baseById(s, 'home'), mul = home && home.fac.radio && powered(s, home) ? 2 : 1, got = {};
  for (const [k, v] of Object.entries(c.reward)) { got[k] = v * mul; s.res[k] += v * mul; }
  return got;
}

// ---------------- 夜晚：今晚邊個據點被圍攻 ----------------
export function siegeTarget(s) {
  let best = s.bases[0], bv = Infinity;
  for (const b of s.bases) { const v = needs(s, b).safety; if (v < bv) { bv = v; best = b; } }
  return best;
}
export function nightConfig(s, b) {
  const n = needs(s, b);
  return { hard: 0.8 + s.day * 0.04 + (100 - n.safety) / 200, barricade: b.fac.barricade || 0, towers: b.fac.tower || 0, duration: 150 };
}
// 守屋結果：守唔住就壞設施、冇咗物資；路障被打到好殘都會跌一級
export function applyNight(s, b, win, doorLeft) {
  const st = stockOf(s, b), out = [];
  b.lost = [];
  const breakOne = k => { if ((b.fac[k] || 0) > 0) { b.fac[k]--; b.lost.push(k); out.push(`${FAC[k].name}被打爛`); } };
  if (!win) {
    breakOne('barricade');
    const others = Object.keys(b.fac).filter(k => k !== 'barricade' && k !== 'beds' && b.fac[k] > 0);
    if (others.length) breakOne(others[(Math.random() * others.length) | 0]);
    for (const k of ['food', 'water']) { const l = Math.round(st[k] * 0.2); st[k] -= l; if (l) out.push(`${RES_NAMES[k]} −${l}`); }
    b.mor = Math.max(0, b.mor - 15);
    if (b.pop > 0 && Math.random() < 0.5) { b.pop--; out.push('有一個倖存者冇咗'); }
  } else if (doorLeft < 0.4) breakOne('barricade');
  if (b.calm > 0) b.calm--;
  return out;
}

// ---------------- 天亮結算 ----------------
const EVENTS = [
  { id: 'typhoon', w: s => (s.day >= 3 ? 1 : 0), text: '颱風嚟襲：低窪街道水浸，今日出唔到遠路（街道衝鋒、大地圖暫停）；雨水收集加倍' },
  { id: 'blackout', w: () => 1, text: '停電：冇發電機嘅據點士氣 −10' },
  { id: 'watercut', w: () => 1, text: '斷水：每個據點嘅水少咗兩成' },
  { id: 'airdrop', w: s => (s.bases.some(b => b.fac.radio) ? 2 : 0.6), text: '無線電收到空投座標！今日可以去拎（出擊有任務）' },
  { id: 'sos', w: () => 1, text: '有倖存者喺附近求救（出擊有任務）' },
  { id: 'fight', w: s => (s.bases.some(b => b.mor < 40) ? 2 : 0), text: '內鬨：有人偷咗物資走咗' },
  { id: 'quiet', w: () => 2, text: '平靜嘅一日' },
];
function pickEvent(s) {
  const ws = EVENTS.map(e => e.w(s)), tot = ws.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < EVENTS.length; i++) if ((r -= ws[i]) <= 0) return EVENTS[i];
  return EVENTS[EVENTS.length - 1];
}

// 返回報告：[{ base, lines }]、event
export function dawn(s) {
  const report = [];
  const ev = pickEvent(s);
  s.today = { event: ev.id, text: ev.text };
  for (const b of s.bases) {
    const st = stockOf(s, b), f = b.fac, lines = [], p = popOf(s, b), heroes = heroesAt(s, b), g = guardsOf(s, b);
    const on = powered(s, b);
    if (f.generator) { if (st.fuel > 0) st.fuel--; else lines.push('發電機冇燃料，停咗'); }
    // 生產
    const rain = (f.rain || 0) * 3 * (ev.id === 'typhoon' ? 2 : 1); if (rain) { st.water += rain; lines.push(`雨水 +${rain}`); }
    if (f.garden && st.water > 0) { st.food += f.garden * 3; st.water -= 1; lines.push(`菜園 +${f.garden * 3} 食物`); }
    if (b.filter) st.water += 2;
    if (SITES[b.type].food) st.food += SITES[b.type].food;
    if (SITES[b.type].ammo) st.ammo += SITES[b.type].ammo;
    if (f.bench && st.parts > 0) { st.parts--; st.ammo += 3; }
    // 留守做嘢
    for (const id of g) {
      const r = roleOf(id), H = hero(id);
      if (r === 'medic') for (const h of heroes) if (s.heroes[h].injured) { s.heroes[h].injured = false; lines.push(`${H.name}醫好咗${hero(h).name}`); }
      if (r === 'tank' && b.lost?.length) { const k = b.lost.pop(); f[k] = (f[k] || 0) + 1; lines.push(`${H.name}修好${FAC[k].name}`); }
      if (r === 'control') b.hyg = Math.min(100, b.hyg + 12);
      if (r === 'support') { st.food += 3; st.water += 3; lines.push(`${H.name}喺附近執到少少食物同水`); }
    }
    if (f.medbay && on) { const h = heroes.find(h => s.heroes[h].injured); if (h) { s.heroes[h].injured = false; lines.push(`醫療室醫好咗${hero(h).name}`); } }
    // 消耗
    const eatF = Math.ceil(p * (f.kitchen ? 0.75 : 1)), eatW = p;
    const shortF = st.food < eatF, shortW = st.water < eatW;
    st.food = Math.max(0, st.food - eatF); st.water = Math.max(0, st.water - eatW);
    lines.push(`食咗 ${eatF} 食物、飲咗 ${eatW} 水（${p} 人）`);
    const over = Math.max(0, p - capOf(b));
    b.hyg = Math.max(0, Math.min(100, b.hyg - 4 - over * 8));
    b.mor = Math.max(0, Math.min(100, b.mor + (f.kitchen ? 4 : 0) - over * 6 - (shortF ? 15 : 0) - (shortW ? 20 : 0) + (st.food > p * 3 ? 2 : 0)));
    const hurtOne = why => { const h = heroes.filter(h => !s.heroes[h].injured)[0]; if (h) { s.heroes[h].injured = true; lines.push(`${hero(h).name}${why}`); } };
    if (shortF) { lines.push('食物唔夠：大家餓親'); hurtOne('餓到病咗'); }
    if (shortW) { lines.push('水唔夠：好危險'); hurtOne('冇水飲病咗'); }
    if (b.hyg < 30) { lines.push('衛生差：有人染病'); hurtOne('染病'); b.mor -= 5; }
    if (over) lines.push(`超過容量 ${over} 人：衛生同士氣下降`);
    if (b.mor < 20 && b.pop > 0) { b.pop--; lines.push('士氣太低：有一個倖存者走咗'); }
    // 事件
    if (ev.id === 'blackout' && !f.generator) b.mor = Math.max(0, b.mor - 10);
    if (ev.id === 'watercut') st.water = Math.round(st.water * 0.8);
    if (ev.id === 'typhoon' && SITES[b.type].flood) { b.hyg = Math.max(0, b.hyg - 30); lines.push('水浸：衛生大跌'); }
    if (ev.id === 'fight' && b.mor < 40) { const k = RES.reduce((a, r) => (st[r] > st[a] ? r : a), 'food'), l = Math.round(st[k] * 0.15); st[k] -= l; lines.push(`內鬨：${RES_NAMES[k]} −${l}`); }
    report.push({ base: b, lines });
  }
  s.day++;
  s.phase = 'day';
  rollCast(s);
  return { report, event: ev };
}

// ---------------- 新據點：喺屋企嗰張地圖揀地點，計評分 ----------------
const SITE_OF = { supermarket: 'supermarket', pharmacy: 'pharmacy', school: 'school', police: 'police', hospital: 'hospital', parking: 'parking' };
// 返回 [{ type, x, y, name, score:{ exits, cap, near, hide, dist } }]
export function siteCandidates(map, s) {
  const out = [];
  for (const p of map.pois) if (SITE_OF[p.type]) out.push({ type: SITE_OF[p.type], x: p.sx ?? p.x, y: p.sy ?? p.y, name: p.name || SITES[SITE_OF[p.type]].name });
  // 地下水道：OSM 冇，沿最闊嗰兩條大馬路自動生成
  const big = [...map.roads].filter(r => !r.bridge).sort((a, b) => b.w - a.w).slice(0, 2);
  for (const r of big) { const q = r.pts[Math.floor(r.pts.length / 2)]; if (q) out.push({ type: 'sewer', x: q[0], y: q[1], name: `${r.name || '大馬路'}地下水道` }); }
  const taken = new Set(s.bases.map(b => `${Math.round(b.x)},${Math.round(b.y)}`));
  return out.filter(c => !taken.has(`${Math.round(c.x)},${Math.round(c.y)}`)).filter((c, i, a) => a.findIndex(o => Math.hypot(o.x - c.x, o.y - c.y) < 20) === i).map(c => ({ ...c, score: scoreSite(map, s, c) }));
}
function scoreSite(map, s, c) {
  // 出入口：喺 12 米圈上面數有幾段行得嘅路
  let exits = 0, prev = map.free(c.x + 12, c.y);
  for (let k = 1; k <= 24; k++) { const a = k / 24 * Math.PI * 2, f = map.free(c.x + Math.cos(a) * 12, c.y + Math.sin(a) * 12); if (f && !prev) exits++; prev = f; }
  exits = Math.max(1, exits);
  const near = map.pois.filter(p => LOOT[p.type] && Math.hypot((p.sx ?? p.x) - c.x, (p.sy ?? p.y) - c.y) < 90).length;
  const dist = Math.round(Math.min(...s.bases.map(b => Math.hypot(b.x - c.x, b.y - c.y))));
  const T = SITES[c.type];
  return { exits, cap: T.cap, near, hide: Math.max(1, Math.min(5, Math.round(T.safety / 15) + (exits <= 2 ? 1 : 0) - (exits >= 5 ? 1 : 0))), dist };
}
