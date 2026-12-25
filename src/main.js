// 開機同畫面切換：標題 → 安全屋 → 小／中／大地圖 → 升級三選一 → 結算 → 安全屋；仲有各模式 HUD。
import { loadMap } from './map.js';
import { createInput } from './input.js';
import { createMidScene } from './scenes/mid.js';
import { createStreetScene, pickStreet, TROOPS } from './scenes/street.js';
import { createBigScene } from './scenes/big.js';
import { MATCH_TIME, xpNeed, rollUpgrades, activeBonds, heroXpNeed, heroLevelCost, RES_NAMES, RES_SHORT, TREAT_COST, ULT_BOOST_LEVEL, BIG } from './stats.js';
import { RES, SITES, FAC, NEEDS, NEED_TASKS, GUARD_JOB, facCost, baseById, stockOf, heroBase, heroesAt, guardsOf, popOf, capOf, canPay, pay, newBase, needs, light, applyFix, shopsFor, saveShops, rollCast, checkCast, siegeTarget, nightConfig, applyNight, dawn, siteCandidates } from './base.js';
import { drawPlan, drawOverview } from './base-ui.js';
import { loadSave, writeSave, resetSave, moveSave, canLevel, levelUp, treat, recruit, canRecruit, recruitNeed, owned, unlockAll, applyResult } from './save.js';
import { loadCast, hero, castList, CORE, rollSurvivor, factionBonds } from './heroes.js';
import { CHAPTERS, currentChapter, completeChapter } from './story.js';

const $ = s => document.querySelector(s);
const canvas = $('#c'), ctx = canvas.getContext('2d', { alpha: false });
const ov = $('#ov'), card = $('#card');
const mobile = matchMedia('(pointer: coarse)').matches;
const WHO = { player: '你', tank: '坦克', medic: '醫療', dps: '輸出', control: '控場', support: '支援', all: '全隊' };
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const day = Math.floor(Date.now() / 86400000);

// 中地圖：按城市分。主線嘅地圖跟劇情解鎖；need = 要先過咗邊張圖
const CITIES = [['kh', '高雄'], ['hk', '香港'], ['tp', '台北'], ['tk', '東京'], ['os', '大阪']];
const MIDS = {
  yancheng: { city: 'kh', name: '鹽埕街區', desc: '白天・藥房多', hard: 1.4 },
  qixian: { city: 'kh', name: '七賢路街區', desc: '夜晚・有警局同油站', hard: 1.6, night: true, need: 'yancheng' },
  'kh-liuhe': { city: 'kh', name: '六合夜市', desc: '夜晚・夜市攤檔、美麗島站', hard: 1.6, night: true, need: 'big' },
  'kh-cijin': { city: 'kh', name: '旗津老街', desc: '白天・海邊廟街', hard: 1.5, need: 'big' },
  'hk-mongkok': { city: 'hk', name: '旺角', desc: '白天・唐樓窄街', hard: 1.5 },
  'hk-tst': { city: 'hk', name: '尖沙咀', desc: '夜晚・海旁鐘樓', hard: 1.7, night: true },
  'hk-central': { city: 'hk', name: '中環', desc: '白天・斜路同石板街', hard: 1.75 },
  'tp-ximen': { city: 'tp', name: '西門町', desc: '白天・紅樓行人區', hard: 1.8 },
  'tp-xinyi': { city: 'tp', name: '信義・101', desc: '夜晚・大廣場', hard: 1.85, night: true },
  'tk-shibuya': { city: 'tk', name: '澀谷', desc: '白天・十字路口', hard: 1.9 },
  'tk-shinjuku': { city: 'tk', name: '新宿歌舞伎町', desc: '夜晚・窄巷', hard: 1.95, night: true },
  'os-dotonbori': { city: 'os', name: '道頓堀', desc: '夜晚・河邊招牌街', hard: 2, night: true },
  'os-shinsekai': { city: 'os', name: '新世界・通天閣', desc: '白天・通天閣', hard: 2.05 },
};
// 大地圖：每個城市一張。spots = 主城同巢穴嘅經緯度（三條路自動揀）；hard = 喪屍強度倍數
const BIGS = {
  big: { city: 'kh', name: '愛河大戰', desc: '三路經愛河三條橋・打爆東岸巢穴', won: '愛河兩岸安全', need: 'qixian', why: '兩個街區都過咗先開' },
  'hk-big': { city: 'hk', name: '九龍大戰', desc: '主城喺尖沙咀・三路北上打爆油麻地巢穴', won: '九龍安全', spots: { base: [22.2995, 114.1720], nest: [22.3100, 114.1700] }, hard: 1.3 },
  'tp-big': { city: 'tp', name: '台北城大戰', desc: '主城喺中正紀念堂・打爆台北車站巢穴', won: '台北城安全', spots: { base: [25.0360, 121.5200], nest: [25.0478, 121.5170] }, hard: 1.2 },
  'tk-big': { city: 'tk', name: '新宿大戰', desc: '主城喺新宿御苑・打爆歌舞伎町巢穴', won: '新宿安全', spots: { base: [35.6872, 139.7060], nest: [35.6960, 139.7000] }, hard: 1.4 },
  'os-big': { city: 'os', name: '難波決戰', desc: '主城喺日本橋・打爆道頓堀巢穴', won: '大阪安全', spots: { base: [34.6590, 135.5050], nest: [34.6690, 135.5015] }, hard: 1.6 },
};
for (const id in MIDS) MIDS[id].file = `data/${id}.json`;
for (const id in BIGS) BIGS[id].file = `data/${id}.json`;
// 開唔開：過咗就開；有 need 就睇 need；主線地圖要之前嘅章節全部做完
function mapOpen(id) {
  const M = MIDS[id] || BIGS[id];
  if (save.cleared[id]) return true;
  if (M.need) return !!save.cleared[M.need];
  const i = CHAPTERS.findIndex(c => c.mission === id);
  const done = new Set(save.story?.done || []);
  return i < 0 || CHAPTERS.slice(0, i).every(c => done.has(c.id));
}
const cityOpen = c => Object.keys(MIDS).some(id => MIDS[id].city === c && mapOpen(id));
let cityTab = null; // 安全屋揀緊邊個城市；null = 跟主線
const CMDS = {
  mid: [['follow', '跟我'], ['spread', '散開'], ['hold', '守住'], ['focus', '集火']],
  big: [['top', '推上路'], ['mid', '推中路'], ['bot', '推下路'], ['base', '守主城'], ['follow', '集合'], ['boss', '打 Boss']],
};

await loadCast(); // 屍城日誌角色
let save = loadSave();
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
addEventListener('resize', resize);
resize();

const maps = {};
async function getMap(id) {
  if (maps[id]) return maps[id];
  const B = BIGS[id];
  return (maps[id] = await loadMap(B ? B.file : MIDS[id].file, B ? { cell: 4, detail: false } : {}));
}

let scene = null, mode = 'title', backdrop = null, runInfo = null;

// ---- zoom ----
let zoomSaved = 1;
try { zoomSaved = Number(localStorage.getItem('osz-zoom')) || 1; } catch {}
function zoom(f) {
  if (!scene?.zoomBy || mode !== 'play') return;
  zoomSaved = scene.zoomBy(f);
  try { localStorage.setItem('osz-zoom', zoomSaved); } catch {}
}
const input = createInput(canvas, $('#stick'), zoom, (x, y) => { // 撳一下畫面（大地圖）：揀咗人就派佢去；冇揀人就開建築面板
  if (mode !== 'play' || scene?.kind !== 'big') return;
  const t = scene.tap(x, y, W, H);
  if (sel > 0) { if (t.struct) scene.assign(t.struct, sel); else scene.sendTo(sel, t.x, t.y); }
  else if (t.struct) openDispatch(t.struct);
});
// 大地圖：揀咗邊個隊友（squad 入面嘅位置；-1 = 冇揀）
let sel = -1;
function selectAlly(i) {
  sel = sel === i ? -1 : i;
  scene?.select?.(sel);
  const hint = $('#selHint');
  hint.hidden = sel < 0;
  if (sel > 0) hint.textContent = `已揀 ${scene.squad[sel].name}：撳指揮掣、撳地圖或者小地圖派佢去（再撳佢名取消）`;
  rows.forEach((r, k) => r.li.classList.toggle('sel', k === sel));
}
document.querySelectorAll('#zoom button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); zoom(b.dataset.z > 0 ? 1.25 : 0.8); }));

// ---- 畫面切換 ----
function setMode(m, kind) {
  mode = m;
  document.body.className = m === 'play' || m === 'cards' ? 'playing m-' + kind : '';
}

function showTitle() {
  setMode('title');
  card.className = 'card';
  card.innerHTML = `
    <p class="eyebrow">高雄鹽埕區・OpenStreetMap 真實街道</p>
    <h1>屍城<em>戰線</em></h1>
    <p>喪屍沿住真實街道湧過嚟。帶住隊友，打街道衝鋒、街區求生同愛河大戰。</p>
    <button class="go" id="go">入安全屋</button>`;
  ov.hidden = false;
  $('#go').onclick = () => showSafehouse();
  $('#go').focus();
}

// ---- 劇情對白 ----
const SPEAKER = { narr: { name: '' }, radio: { name: '無線電', glyph: '訊' }, you: { name: '你', glyph: '你' } };
function speaker(who) {
  if (SPEAKER[who]) return SPEAKER[who];
  const H = hero(who);
  return { name: H?.name || who, glyph: H?.glyph || [...(H?.name || '？')].find(c => c !== '阿' && c !== '小' && c !== ' ') };
}
const fillText = t => t.replace('{street}', maps.big ? pickStreet(maps.big, day).name : '大街');
let talkKey = null;
addEventListener('keydown', e => { if (mode === 'talk' && talkKey) talkKey(e); });
// lines：[{ who, text }]；播完叫 done()
function playScene(title, lines, done) {
  if (!lines?.length) return done();
  setMode('talk');
  let i = 0;
  let ended = false;
  const finish = () => { if (ended) return; ended = true; card.onclick = null; talkKey = null; done(); };
  const next = () => { if (++i >= lines.length) finish(); else show(); };
  function show() {
    const L = lines[i], S = speaker(L.who);
    const cls = L.who === 'radio' ? 'radio' : L.who === 'you' ? 'you' : '';
    card.className = 'card talk' + (L.who === 'narr' ? ' narr' : '');
    card.innerHTML = `<p class="eyebrow">${esc(title)}・${i + 1}/${lines.length}</p>
      ${L.who === 'narr' ? '' : `<div class="who"><i class="${cls}">${esc(S.glyph || '')}</i><b>${esc(S.name)}</b></div>`}
      <p class="line">${esc(fillText(L.text))}</p>
      <div class="talkbar"><button class="go" id="next">${i + 1 < lines.length ? '下一句' : '繼續'}</button><button class="link" id="skip">略過</button></div>`;
    ov.hidden = false;
    $('#next').onclick = e => { e.stopPropagation(); next(); };
    $('#skip').onclick = e => { e.stopPropagation(); finish(); };
    $('#next').focus();
  }
  setTimeout(() => { card.onclick = () => next(); }, 0); // 等開對白嗰下撳完先接，唔係會跳過第一句
  talkKey = e => { if (e.key === 'Escape') finish(); };
  show();
}

// 冇出擊嘅章（序章、第四章）：入安全屋時自動播
function storyAuto() {
  const ch = currentChapter(save);
  if (!ch || ch.mission) return false;
  playScene(ch.title, ch.intro, () => { finishChapter(ch); showSafehouse(ch.reward?.hero ? `${esc(hero(ch.reward.hero)?.name || "新隊友")} 加入咗隊伍！` : ''); });
  return true;
}
function finishChapter(ch) {
  completeChapter(save, ch.id);
  const r = ch.reward?.hero;
  if (r) { save.heroes[r] ||= { lvl: 1, xp: 0, injured: false, owned: false, shards: 0 }; save.heroes[r].owned = true; }
  writeSave(save);
}

// ---- 安全屋（第 5 階段）：一個畫面睇晒：平面圖＋六樣需要＋物資；四個分頁：出擊、隊伍、建設、據點 ----
// 一日：日頭揀目標出擊 → 返屋（黃昏）起設施 → 夜晚守屋（即時戰）→ 天亮結算 → 下一日
const ROLE_LABEL = { tank: '坦克', medic: '醫療', dps: '輸出', control: '控場', support: '支援' };
const HOME_MAP = 'yancheng';
let shTab = 'go', shBase = 'home', siteSel = null, escortPlan = null;
const curBase = () => baseById(save, shBase) || save.bases[0];
function teamIds() {
  const b = curBase(), g = b?.guards || [];
  return save.team.filter(id => save.heroes[id]?.owned && hero(id) && (!b || heroBase(save, id) === b.id) && !g.includes(id)).slice(0, 3);
}
const costTxt = c => Object.entries(c).map(([k, v]) => `${RES_NAMES[k]} ${v}`).join('、');
const tag = H => `${H.rarity ? `<i class="rar r-${H.rarity}">${H.rarity}</i>` : ''}`;

// 開局：喺鹽埕揀一棟真實住宅大廈做屋企
async function pickHome(sel = null) {
  setMode('safe');
  card.className = 'card sh'; ov.hidden = false;
  if (!maps[HOME_MAP]) card.innerHTML = '<p>載入緊地圖…</p>';
  const map = await getMap(HOME_MAP), homes = map.homes.slice(0, 12);
  card.innerHTML = `<p class="eyebrow">末日第一日・高雄鹽埕</p><h2>揀你屋企</h2>
    <p class="tiny">喺地圖揀一棟真實住宅，你屋企就係入面其中一個單位：第一間安全屋（1–4 人），屋企有少量存糧。之後可以清成棟大廈（5–15 人）。<button class="link" id="move">匯入存檔</button></p>
    <div class="ovw"><canvas id="ovw"></canvas><div class="ovSide">${sel == null ? '<small>撳地圖上嘅方格揀一棟</small>' : `<b>${esc(homes[sel].name)}</b><small>由呢度開始。夜晚守屋就喺呢棟樓門口條街。</small><button class="go" id="go">就喺呢度</button>`}</div></div>`;
  $('#move').onclick = () => moveSave(save);
  const cv = $('#ovw'), at = drawOverview(cv, map, { bases: [] }, homes, homes[sel]);
  cv.onclick = e => { const r = cv.getBoundingClientRect(), p = at(e.clientX - r.left, e.clientY - r.top); let bi = -1, bd = 40; homes.forEach((h, i) => { const d = Math.hypot(h.x - p.x, h.y - p.y); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) pickHome(bi); };
  if (sel != null) $('#go').onclick = () => {
    const h = homes[sel];
    save.bases = [newBase('home', HOME_MAP, h.x, h.y, h.name)];
    save.day ||= 1; save.phase = 'day'; rollCast(save); writeSave(save);
    showSafehouse('呢度就係你屋企。出去搜物資，返嚟起設施，夜晚守住門口！');
  };
}

function showSafehouse(msg = '') {
  if (storyAuto()) return;
  if (!save.bases.length) return pickHome();
  if (save.phase === 'dawn') return showDawn();
  if (!save.cast || save.cast.day !== save.day) { rollCast(save); writeSave(save); }
  setMode('safe');
  const b = curBase(); shBase = b.id;
  const st = stockOf(save, b), N = needs(save, b), dusk = save.phase === 'dusk';
  const TABS = [['go', '出擊'], ['team', '隊伍'], ['build', '建設'], ['bases', '據點']];
  card.className = 'card sh';
  card.innerHTML = `
    <header class="shTop">
      <b>第 ${save.day} 日・${dusk ? '黃昏' : '日頭'}</b>
      ${save.bases.length > 1 ? `<select id="baseSel">${save.bases.map(x => `<option value="${x.id}"${x.id === b.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<span class="bn">${esc(b.name)}・${SITES[b.type].name}</span>`}
      <span class="cast"><em>末日廣播</em>${esc(save.cast.text)}${save.cast.done ? '・已完成' : ''}</span>
    </header>
    <div class="shGrid">
      <section class="shL">
        <canvas id="plan"></canvas>
        <div class="needs">${Object.entries(NEEDS).map(([k, n]) => `<div class="nd ${light(N[k])}"><i></i><span>${n}</span><b>${N[k]}</b></div>`).join('')}</div>
        <div class="stock">${RES.map(r => `<div><span>${RES_NAMES[r]}</span><b>${Math.floor(st[r])}</b></div>`).join('')}<div><span>人數</span><b>${popOf(save, b)}/${capOf(b)}</b></div></div>
      </section>
      <section class="shR">
        <nav class="tabs">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${shTab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
        <div class="tabBody">${{ go: tabGo, team: tabTeam, build: tabBuild, bases: tabBases }[shTab](b)}</div>
      </section>
    </div>
    <footer class="shBot">${msg ? `<p class="msg">${msg}</p>` : ''}${dusk ? `<button class="go" id="night">夜晚守屋：${esc(siegeTarget(save).name)}${save.bases.length > 1 ? '（被圍攻求救）' : ''}</button>` : `<p class="tiny">${save.today?.text ? esc(save.today.text) + '。' : ''}揀好隊伍同留守，揀一個目標出擊。</p>`}
      <p class="tiny"><button class="link" id="cheat">全部解鎖（試玩用）</button>・<button class="link" id="move">匯出／匯入存檔</button>・<button class="link" id="wipe">重置存檔</button></p></footer>`;
  ov.hidden = false;
  drawPlan($('#plan'), b);
  const re = m => showSafehouse(m);
  card.querySelectorAll('[data-tab]').forEach(el => el.onclick = () => { shTab = el.dataset.tab; re(); });
  $('#baseSel')?.addEventListener('change', e => { shBase = e.target.value; siteSel = null; re(); });
  $('#night')?.addEventListener('click', () => start('night'));
  card.querySelectorAll('[data-act]').forEach(el => el.addEventListener('click', e => {
    e.stopPropagation();
    const id = el.dataset.r, act = el.dataset.act;
    if (act === 'pick') { b.guards = (b.guards || []).filter(x => x !== id); save.team = [...teamIds(), id].slice(-3); }
    else if (act === 'drop') save.team = teamIds().filter(x => x !== id);
    else if (act === 'guard') { const g = new Set(b.guards || []); g.has(id) ? g.delete(id) : g.add(id); b.guards = [...g]; save.team = save.team.filter(x => !g.has(x)); }
    else if (act === 'level') levelUp(save, id);
    else if (act === 'treat') treat(save, id);
    else if (act === 'recruit') { if (recruit(save, id)) { save.team = [...teamIds(), id].slice(-3); writeSave(save); return re(`${esc(hero(id).name)} 加入咗！`); } }
    writeSave(save); re();
  }));
  card.querySelectorAll('[data-fac]').forEach(el => el.onclick = () => {
    const k = el.dataset.fac, lvl = b.fac[k] || 0, cost = facCost(k, lvl);
    if (!canPay(st, cost)) return;
    pay(st, cost); b.fac[k] = lvl + 1; writeSave(save); re(`起好${FAC[k].name}（${lvl + 1} 級）`);
  });
  card.querySelectorAll('[data-go]').forEach(el => el.onclick = () => { cityTab = null; startMission(el.dataset.go); });
  card.querySelectorAll('[data-city]').forEach(el => el.onclick = e => { e.stopPropagation(); cityTab = el.dataset.city; re(); });
  // 據點總覽
  const cv = $('#ovw');
  if (cv && !maps[b.map]) getMap(b.map).then(() => showSafehouse(msg));
  else if (cv) {
    const map = maps[b.map], sites = siteCandidates(map, save), at = drawOverview(cv, map, save, sites, siteSel);
    cv.onclick = e => {
      const r = cv.getBoundingClientRect(), p = at(e.clientX - r.left, e.clientY - r.top);
      const hit = [...save.bases, ...sites].map(o => [o, Math.hypot(o.x - p.x, o.y - p.y)]).sort((a, c) => a[1] - c[1])[0];
      siteSel = hit && hit[1] < 40 ? hit[0] : null; re();
    };
    $('#escort')?.addEventListener('click', () => {
      const n = Math.max(0, Math.min(b.pop, +$('#np').value || 0)), leader = $('#lead').value;
      const give = Object.fromEntries(RES.map(r => [r, Math.floor(st[r] / 4)]));
      escortPlan = { site: siteSel, leader, pop: n, give, from: b.id };
      start('escort');
    });
    card.querySelectorAll('[data-tr]').forEach(el => el.onclick = () => {
      const to = baseById(save, $('#tto').value), k = el.dataset.tr, src = stockOf(save, b), dst = stockOf(save, to);
      const risky = Math.random() < 0.1;
      if (k === 'pop') { if (b.pop < 1) return; b.pop--; if (!risky) to.pop++; }
      else { const a = Math.min(10, Math.floor(src[k])); if (!a) return; src[k] -= a; dst[k] += risky ? Math.round(a * 0.7) : a; }
      writeSave(save); re(risky ? '運送路上遇屍：冇咗少少' : `已經調去${esc(to.name)}`);
    });
  }
  $('#cheat').onclick = () => { for (const id in { ...MIDS, ...BIGS }) save.cleared[id] = true; unlockAll(save); re('已經全部解鎖：資源 300、通用碎片 30。'); };
  $('#move').onclick = () => moveSave(save);
  $('#wipe').onclick = () => { if (confirm('重置存檔？所有進度會清走。')) { save = resetSave(); shBase = 'home'; siteSel = null; showSafehouse('存檔已重置。'); } };
}

// 出擊分頁：需要變任務、今日事件、主線、各城市地圖
function tabGo(b) {
  if (save.phase === 'dusk') return '<p class="tiny">今日已經出咗擊。用物資喺「建設」起設施、喺「隊伍」揀邊個留守，然後夜晚守屋。</p>';
  const chap = currentChapter(save), N = needs(save, b), typhoon = save.today?.event === 'typhoon';
  const tab = cityTab || (MIDS[chap?.mission] || BIGS[chap?.mission])?.city || 'kh';
  const street = maps.big ? pickStreet(maps.big, day).name : '今日嘅街';
  const mission = (id, title, desc, ok, why, cls = '') => {
    const main = chap?.mission === id, open = ok || main;
    return `<button class="mission${main ? ' main' : ''}${cls}" data-go="${id}" ${open ? '' : 'disabled'}>${main ? '<em>主線</em>' : ''}<b>${title}</b><span>${open ? desc : why}</span></button>`;
  };
  const special = [];
  for (const k of Object.keys(NEED_TASKS)) if (N[k] < 40) special.push(mission('task:' + k, `${NEEDS[k]}唔夠：${NEED_TASKS[k].title}`, NEED_TASKS[k].desc, true, '', ' need'));
  if (save.today?.event === 'airdrop' && !save.today.doneEv) special.push(mission('ev:airdrop', '空投', '行到空投位置企 6 秒，攞走物資', true, '', ' need'));
  if (save.today?.event === 'sos' && !save.today.doneEv) special.push(mission('ev:sos', '倖存者求救', '去救佢哋：會跟你返屋', true, '', ' need'));
  if (b.type === 'home') special.push(mission('ev:clear', '清成棟大廈', '逐層清樓：容量 4 → 15，天台可以種菜儲水', true, ''));
  return `${chap ? `<div class="quest"><b>主線　${esc(chap.title)}</b><span>${esc(fillText(chap.goal || ''))}</span></div>` : ''}
    ${special.length ? `<div class="missions">${special.join('')}</div>` : ''}
    <div class="cities">${CITIES.map(([c, n]) => `<button class="city${c === tab ? ' on' : ''}" data-city="${c}" ${cityOpen(c) ? '' : 'disabled'}>${n}${cityOpen(c) ? '' : '<small>未開</small>'}</button>`).join('')}</div>
    <div class="missions">
      ${mission('street', '小地圖：街道衝鋒', `今日：${esc(street)}・路邊商店快搜`, !typhoon, '颱風：今日出唔到遠路')}
      ${Object.entries(MIDS).filter(([, M]) => M.city === tab).map(([id, M]) => mission(id, '搜刮：' + M.name + (save.cleared[id] ? ' ✓' : ''), M.desc + '・今日任務：' + midTask(id).label, mapOpen(id), M.need ? `過咗${M.need === 'big' ? '愛河大戰' : MIDS[M.need].name}先開` : '跟主線解鎖')).join('')}
      ${Object.entries(BIGS).filter(([, B]) => B.city === tab).map(([id, B]) => mission(id, '大地圖：' + B.name + (save.cleared[id] ? ' ✓' : ''), B.desc, mapOpen(id) && !typhoon, typhoon ? '颱風：今日出唔到遠路' : B.why || '跟主線解鎖')).join('')}
    </div>`;
}

// 隊伍分頁：出擊 3 個；其他人可以留守（按職業自動做嘢，留守就唔可以出擊）
function tabTeam(b) {
  const team = teamIds(), guards = guardsOf(save, b);
  const bonds = [...activeBonds(team).map(x => x.name), ...factionBonds(team).map(f => `陣營：${f.name}`)];
  const teamCard = id => {
    const H = hero(id), h = save.heroes[id], need = heroXpNeed(h.lvl), cost = heroLevelCost(h.lvl);
    return `<div class="hero on" data-act="drop" data-r="${id}"><b>${tag(H)}${esc(H.name)} <em>Lv${h.lvl}</em></b><span>${esc(H.job)}・${ROLE_LABEL[H.role]}</span>
      ${h.injured ? `<button data-act="treat" data-r="${id}" ${stockOf(save, b).meds >= TREAT_COST.meds ? '' : 'disabled'}>受傷・醫好（藥 ${TREAT_COST.meds}）</button>` : ''}
      ${h.xp >= need ? `<button data-act="level" data-r="${id}" ${canLevel(save, id) ? '' : 'disabled'}>升級（食 ${cost.food}、藥 ${cost.meds}）</button>` : `<i class="bar"><em style="width:${Math.min(100, h.xp / need * 100)}%"></em></i>`}</div>`;
  };
  const here = heroesAt(save, b).filter(id => !team.includes(id)).sort((x, y) => save.heroes[y].lvl - save.heroes[x].lvl);
  const chip = id => { const H = hero(id), h = save.heroes[id], g = guards.includes(id); return `<span class="chipw"><button class="chip" data-act="pick" data-r="${id}">${tag(H)}${esc(H.name)}<span>${ROLE_LABEL[H.role]} Lv${h.lvl}${h.injured ? '・傷' : ''}${g ? '・' + GUARD_JOB[H.role] : ''}</span></button><button class="gd${g ? ' on' : ''}" data-act="guard" data-r="${id}">${g ? '留守中' : '留守'}</button></span>`; };
  const recruitable = Object.keys(save.heroes).filter(id => hero(id) && !save.heroes[id].owned && (save.heroes[id].shards > 0 || CORE[id])).sort((x, y) => (save.heroes[y].shards / recruitNeed(y)) - (save.heroes[x].shards / recruitNeed(x)));
  const rchip = id => { const H = hero(id), h = save.heroes[id]; return `<button class="chip rec" data-act="recruit" data-r="${id}" ${canRecruit(save, id) ? '' : 'disabled'}>${tag(H)}${esc(H.name)}<span>碎片 ${h.shards}/${recruitNeed(id)}</span></button>`; };
  return `<div class="heroes">${team.map(teamCard).join('')}${'<div class="hero empty"><span>撳下面嘅人加入</span></div>'.repeat(Math.max(0, 3 - team.length))}</div>
    <p class="bonds">${bonds.length ? '羈絆：' + bonds.map(x => `<b>${esc(x)}</b>`).join('、') : '羈絆：未有'}</p>
    ${here.length ? `<div class="chips"><small>喺度</small>${here.slice(0, 10).map(chip).join('')}</div>` : ''}
    ${recruitable.length ? `<div class="chips"><small>招募</small>${recruitable.slice(0, 5).map(rchip).join('')}</div>` : ''}
    <p class="tiny">留守：醫療醫傷者、坦克修路障、控場清潔、支援執物資、輸出守夜。仲有 ${b.pop || 0} 個普通倖存者住喺度。</p>`;
}

// 建設分頁：起設施（擺入平面圖）
function tabBuild(b) {
  const st = stockOf(save, b), T = SITES[b.type];
  return `<div class="facs">${Object.entries(FAC).map(([k, F]) => {
    const lvl = b.fac[k] || 0, cost = facCost(k, lvl), max = lvl >= F.max, noRoof = F.roof && !T.roof, ok = !max && !noRoof && canPay(st, cost);
    return `<button class="fac" data-fac="${k}" ${ok ? '' : 'disabled'} title="${esc(F.desc)}"><b><i>${F.ch}</i>${F.name}<em>${lvl}/${F.max}</em></b><span>${max ? '最高級' : noRoof ? '要有天台（清成棟大廈）' : costTxt(cost)}</span><small>${F.desc}</small></button>`;
  }).join('')}</div>`;
}

// 據點分頁：總覽地圖、評分、開新據點（護送）、調物資同人
function tabBases(b) {
  const total = save.bases.reduce((a, x) => a + popOf(save, x), 0);
  let side = '<small>撳地圖：方格係可以開據點嘅地點，圓係你嘅據點（下面六粒燈 = 六樣需要）。</small>';
  if (siteSel?.id) {
    const x = baseById(save, siteSel.id), others = save.bases.filter(o => o.id !== x.id), n = needs(save, x);
    side = `<b>${esc(x.name)}</b><span>${SITES[x.type].name}・${popOf(save, x)}/${capOf(x)} 人</span>
      <div class="needs mini">${Object.entries(NEEDS).map(([k, nm]) => `<div class="nd ${light(n[k])}"><i></i><span>${nm}</span></div>`).join('')}</div>
      ${x.id === b.id && others.length ? `<label>調去 <select id="tto">${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label><div class="tr">${RES.map(r => `<button data-tr="${r}">10 ${RES_NAMES[r]}</button>`).join('')}<button data-tr="pop">1 個人</button></div><small>運送有風險：一成機會路上冇咗少少</small>` : x.id !== b.id ? '<small>喺上面揀返呢個據點先調得物資</small>' : ''}`;
  } else if (siteSel) {
    const c = siteSel, T = SITES[c.type], sc = c.score, leaders = heroesAt(save, b).filter(id => id !== 'player');
    side = `<b>${esc(c.name)}</b><span>${T.name}：${T.desc}</span>
      <div class="score"><span>出入口 ${sc.exits}</span><span>容量 ${sc.cap}</span><span>附近商店 ${sc.near}</span><span>隱蔽 ${'★'.repeat(sc.hide)}</span><span>離據點 ${sc.dist} 米</span></div>
      ${save.phase !== 'day' ? '<small>聽日日頭先護送得</small>' : total < 6 ? '<small>總人數要有 6 個先開得新據點（救倖存者、清成棟大廈）</small>' : !leaders.length ? '<small>要有一個隊友做隊長</small>'
        : `<label>隊長 <select id="lead">${leaders.map(id => `<option value="${id}">${esc(hero(id).name)}</option>`).join('')}</select></label><label>帶幾多人 <input id="np" type="number" min="0" max="${b.pop}" value="${Math.min(3, b.pop)}"></label><small>帶走呢度四分一物資；護送路上要打（中地圖）</small><button class="go" id="escort">護送出發</button>`}`;
  }
  return `<div class="ovw"><canvas id="ovw"></canvas><div class="ovSide">${side}</div></div>`;
}

// 天光結算
function showDawn() {
  setMode('safe');
  const { report, event } = dawn(save);
  writeSave(save);
  card.className = 'card';
  card.innerHTML = `<p class="eyebrow">天光・第 ${save.day} 日</p><h2>${esc(event.text)}</h2>
    ${report.map(({ base, lines }) => `<div class="dawn"><b>${esc(base.name)}</b><span>${lines.map(esc).join('・')}</span></div>`).join('')}
    <p class="tiny">末日廣播：${esc(save.cast.text)}</p><button class="go" id="go">開始新一日</button>`;
  ov.hidden = false;
  $('#go').onclick = () => showSafehouse();
  $('#go').focus();
}

// ---- 開波 ----
// 主線嗰章：第一次出擊先播對白
async function startMission(id) {
  const ch = currentChapter(save);
  if (ch?.mission !== id) return start(id, null);
  if (id === 'street') await getMap('big'); // 對白要用今日條街嘅名
  save.story ||= { done: [] };
  save.story.seen ||= {};
  const first = !save.story.seen[ch.id];
  save.story.seen[ch.id] = true;
  writeSave(save);
  playScene(ch.title, first ? ch.intro : [], () => start(id, ch));
}
async function start(id, chapter = null) {
  const team = teamIds();
  if (team.length < 1) { showSafehouse('最少要揀 1 個隊友。'); return; }
  card.innerHTML = '<p>載入緊地圖…</p>';
  const spec = hid => ({ role: hero(hid).role, heroId: hid, name: hero(hid).name, lvl: save.heroes[hid].lvl, injured: save.heroes[hid].injured });
  const rescueRoll = () => rollSurvivor(new Set(owned(save)));
  try {
    if (id === 'street') {
      const map = await getMap('big');
      scene = createStreetScene(map, { day, captains: team.map(spec), rescue: rescueRoll });
      runInfo = { id, kind: 'street', team, base: curBase().id };
    } else if (BIGS[id]) {
      const map = await getMap(id);
      const extra = owned(save).filter(r => !team.includes(r) && !save.heroes[r].injured).slice(0, 1);
      const four = [...team, ...extra];
      const home = baseById(save, 'home');
      scene = createBigScene(map, { team: [{ role: 'player' }, ...four.map(spec)], maxZombies: mobile ? 200 : 280, spots: BIGS[id].spots, hard: BIGS[id].hard, home: home && { barricade: home.fac.barricade || 0, tower: home.fac.tower || 0 } });
      runInfo = { id, kind: 'big', team: four, base: curBase().id };
    } else {
      const special = id.includes(':') || id === 'night' || id === 'escort';
      let b = curBase();
      if (id === 'night') b = siegeTarget(save);
      const mapId = special ? b.map : id, M = MIDS[mapId], map = await getMap(mapId);
      const cfg = { team: [{ role: 'player' }, ...team.map(spec)], night: M.night, hard: M.hard, maxZombies: mobile ? 170 : 240, mapId, shops: shopsFor(save, mapId) };
      const info = { id, kind: 'mid', team, mapId, base: b.id };
      const far = () => { for (let k = 0; k < 200; k++) { const c = map.cellCenter(map.cells[(Math.random() * map.cells.length) | 0]); if (Math.hypot(c.x - map.start.x, c.y - map.start.y) > 90) return c; } return map.start; };
      if (!special) cfg.task = { ...midTask(id), at: far() };
      else if (id.startsWith('task:')) { const T = NEED_TASKS[id.slice(5)]; cfg.task = { ...T.task, label: T.title }; if (T.duration) cfg.duration = T.duration; info.need = id.slice(5); }
      else if (id === 'ev:airdrop') Object.assign(cfg, { mode: 'goal', goal: { ...far(), label: '空投', hold: 6 } });
      else if (id === 'ev:sos') Object.assign(cfg, { mode: 'goal', goal: { ...far(), label: '求救嘅人', hold: 5 } });
      else if (id === 'ev:clear') Object.assign(cfg, { mode: 'goal', goal: { x: b.x, y: b.y, label: '清樓', hold: 25 } });
      else if (id === 'escort') { Object.assign(cfg, { mode: 'goal', startAt: { x: b.x, y: b.y }, goal: { x: escortPlan.site.x, y: escortPlan.site.y, label: '新據點', hold: 5 } }); info.escort = escortPlan; }
      else if (id === 'night') { const nc = nightConfig(save, b); Object.assign(cfg, { mode: 'defend', night: true, hard: nc.hard, startAt: { x: b.x, y: b.y }, defend: nc }); }
      scene = createMidScene(map, cfg);
      runInfo = info;
    }
  } catch (err) { showSafehouse('載入失敗：' + esc(err.message)); return; }
  scene.setZoom?.(zoomSaved);
  setMode('play', scene.kind);
  ov.hidden = true;
  sel = -1; $('#selHint').hidden = true;
  runInfo.chapter = chapter; runInfo.cues = new Set();
  buildHud();
}

// 搜刮地圖每日一個任務：收集／營救／攻堅（跟日子同地圖輪）
const MID_TASKS = [{ kind: 'loot', n: 3, label: '收集：搜 3 間店' }, { kind: 'rescue', n: 2, label: '營救：救 2 個倖存者' }, { kind: 'boss', n: 1, label: '攻堅：打低屍巢守衛' }];
function midTask(id) { return MID_TASKS[(Object.keys(MIDS).indexOf(id) + save.day) % 3]; }

function showCards() {
  setMode('cards', scene.kind);
  const picks = rollUpgrades(scene.squad);
  card.className = 'card';
  card.innerHTML = `<p class="eyebrow">升級・等級 ${scene.state.level + 1}</p><h2>揀一樣</h2>
    <div class="picks">${picks.map((u, i) => `<button class="pick" data-i="${i}"><span>${WHO[u.who]}</span><b>${esc(u.title)}</b><small>${esc(u.desc)}</small>${mobile ? '' : `<kbd>${i + 1}</kbd>`}</button>`).join('')}</div>`;
  ov.hidden = false;
  card.querySelectorAll('.pick').forEach(b => { b.onclick = () => choose(picks[b.dataset.i]); });
  card.querySelector('.pick').focus();
  showCards.picks = picks;
}
function choose(u) {
  if (mode !== 'cards' || !u) return;
  scene.pickUpgrade(u);
  if (scene.state.pendingLevels > 0) showCards();
  else { setMode('play', scene.kind); ov.hidden = true; }
}

function showEnd() {
  const s = scene.state, win = s.over === 'win', kind = scene.kind;
  setMode('end');
  closeDispatch();
  const members = kind === 'street' ? [] : scene.squad.filter(m => m.role !== 'player');
  const squadOut = kind === 'street'
    ? scene.caps.map(c => ({ heroId: c.heroId, state: 'ok' })) // 小地圖唔會受傷
    : members.filter(m => !m.guest).map(m => ({ heroId: m.heroId, state: kind === 'big' ? ((m.deaths || 0) >= 2 ? 'dead' : 'ok') : m.state }));
  const recruits = members.filter(m => m.guest && m.state !== 'dead' && (kind !== 'big' || (m.deaths || 0) < 2)).map(m => m.heroId); // 即時加入又捱到最後：正式入隊
  const xp = kind === 'street' ? 30 + s.kills * 0.2 : kind === 'big' ? (win ? 200 : 80) + s.kills * 0.1 : (win ? 80 : 30) + s.kills * 0.05;
  const loot = { ...s.loot };
  if (kind === 'big' && win) { loot.food += 80; loot.water += 40; loot.meds += 40; loot.parts += 50; loot.ammo += 50; }
  const shards = (s.shards || 0) + (kind === 'big' && win ? 3 : 0);
  // 中地圖搜刮：行到撤離點先帶到返屋（撐夠鐘 = 過關，未夠鐘 = 撤退）；死咗背包冇晒
  const md = kind === 'mid' ? s.mode : null, extracted = md === 'loot' && (s.over === 'win' || s.over === 'retreat');
  const b = baseById(save, runInfo.base) || save.bases[0], stock = stockOf(save, b), extra = [];
  if (md) saveShops(save, runInfo.mapId, scene.pois);
  const keep = md === 'loot' ? (extracted ? 1 : 0) : md ? (win ? 1 : 0.5) : undefined;
  const { got, joined } = applyResult(save, { win, keep, stock, loot, shards, charShards: s.charShards, recruits, xp: Math.round(xp), squad: squadOut, mapId: kind === 'street' || runInfo.mapId !== runInfo.id && kind === 'mid' ? null : runInfo.id, street: kind === 'street' && win ? 1 : 0 });
  if (extracted && s.rescued) { b.pop += s.rescued; extra.push(`救到嘅 ${s.rescued} 個倖存者跟咗你返屋`); }
  if (runInfo.need && extracted && s.task?.done) { applyFix(save, b, runInfo.need); extra.push(`${NEEDS[runInfo.need]}補返啲`); }
  if (md === 'goal' && win) {
    if (runInfo.id === 'ev:airdrop') { for (const [k, v] of Object.entries({ food: 10, water: 10, meds: 6, parts: 8, ammo: 8 })) stock[k] += v; save.today.doneEv = true; extra.push('空投：食物、水、藥、零件、彈藥'); }
    if (runInfo.id === 'ev:sos') { b.pop += 2; b.mor = Math.min(100, b.mor + 10); save.today.doneEv = true; extra.push('救到 2 個倖存者，佢哋搬咗入嚟住'); }
    if (runInfo.id === 'ev:clear') { b.type = 'building'; b.fac.beds = Math.max(b.fac.beds || 0, 1); extra.push('成棟大廈清好！容量大咗，天台可以種菜儲水'); }
    if (runInfo.escort) {
      const e = runInfo.escort, from = baseById(save, e.from), nb = newBase(e.site.type, from.map, e.site.x, e.site.y, e.site.name);
      nb.pop = e.pop; from.pop -= e.pop; save.heroes[e.leader].base = nb.id; nb.guards = [e.leader];
      for (const [k, v] of Object.entries(e.give)) { const fs = stockOf(save, from), a = Math.min(v, Math.floor(fs[k])); fs[k] -= a; nb.stock[k] += a; }
      save.bases.push(nb); extra.push(`新據點「${nb.name}」開咗！${hero(e.leader).name}做隊長`);
    }
  } else if (runInfo.escort) { const e = runInfo.escort, from = baseById(save, e.from), l = Math.ceil(e.pop / 2); from.pop -= l; extra.push(`護送失敗：${l} 個倖存者冇咗`); }
  if (md === 'defend') { const left = scene.door.hp / scene.door.maxHp; extra.push(...applyNight(save, b, win, left)); runInfo.doorLeft = left; }
  const castGot = checkCast(save, { kills: s.kills, shops: (s.shops || 0) + (s.quick || 0), bag: md === 'loot' ? got : kind === 'street' ? got : {}, bagFull: md === 'loot' && extracted && s.bagUsed() >= s.cap - 0.5, rescued: s.rescued || 0, night: md === 'defend', breach: s.breach, doorLeft: runInfo.doorLeft });
  if (castGot) extra.push('末日廣播任務完成：' + Object.entries(castGot).map(([k, v]) => `${RES_NAMES[k]} +${v}`).join('、'));
  save.phase = md === 'defend' ? 'dawn' : 'dusk';
  writeSave(save);
  const hurtNow = squadOut.filter(m => m.state === 'dead').map(m => hero(m.heroId)?.name).filter(Boolean);
  const found = Object.entries(s.charShards || {}).map(([id, n]) => `${hero(id)?.name}（${hero(id)?.rarity}）×${n}`);
  const title = kind === 'street' ? (win ? `衝到 ${esc(s.street)} 街尾！` : '小隊全滅') : kind === 'big' ? (win ? '打爆咗喪屍巢穴！' + BIGS[runInfo.id].won : '主城失守')
    : md === 'defend' ? (win ? '守住咗！天就光' : s.breach ? '路障被打爛，屍衝咗入屋' : '守唔住')
    : md === 'goal' ? (win ? '任務完成' : '任務失敗') : extracted ? (win ? `撤離成功！${esc(MIDS[runInfo.mapId].name)}` : '提早撤退：物資照帶返屋') : '全滅：背包冇晒';
  const stat = kind === 'street' ? `<div><span>跑咗</span><b>${Math.round(s.s)} 米</b></div><div><span>擊殺</span><b>${s.kills}</b></div>`
    : `<div><span>${kind === 'big' ? '打咗' : '撐咗'}</span><b>${mmss(s.t)}</b></div><div><span>擊殺</span><b>${s.kills}</b></div>`;
  const ch = runInfo.chapter;
  if (ch && win) finishChapter(ch);
  card.className = 'card';
  card.innerHTML = `
    <p class="eyebrow">${md === 'loot' ? (extracted ? '帶返屋：' + esc(b.name) : '冇撤離到') : win ? '任務完成' : '任務失敗・資源只帶返一半'}</p>
    ${ch ? `<p class="msg">${win ? '主線完成：' + esc(ch.title) : esc(ch.lose || '')}</p>` : ''}
    ${ch && win && ch.reward?.hero ? `<p class="msg">${esc(hero(ch.reward.hero)?.name || "新隊友")} 加入咗隊伍！</p>` : ''}
    <h2>${title}</h2>
    <div class="res">${stat}${Object.entries(got).filter(([, v]) => v).map(([k, v]) => `<div><span>${RES_NAMES[k]}</span><b>+${v}</b></div>`).join('')}${shards ? `<div><span>通用碎片</span><b>+${shards}</b></div>` : ''}</div>
    <p>每個隊友經驗 +${Math.round(xp)}。${hurtNow.length ? `受傷：${esc(hurtNow.join('、'))}（下一場抖一場，或者帶傷上陣）` : ''}</p>
    ${found.length ? `<p>救到嘅屍城日誌角色（專屬碎片）：${esc(found.join('、'))}</p>` : ''}
    ${extra.map(t => `<p class="msg">${esc(t)}</p>`).join('')}
    ${joined.length ? `<p class="msg">正式入隊：${esc(joined.map(id => hero(id).name).join('、'))}！</p>` : ''}
    ${kind === 'mid' && win && runInfo.id === 'yancheng' && !save.cleared.qixian ? '<p class="msg">解鎖咗鄰近街區：七賢路！</p>' : ''}
    ${kind === 'mid' && win && runInfo.id === 'qixian' ? '<p class="msg">兩個街區都佔領咗：大地圖「愛河大戰」開放！</p>' : ''}
    <button class="go" id="go">${md === 'defend' ? '天光' : '返屋（黃昏）'}</button>`;
  ov.hidden = false;
  $('#go').onclick = () => { scene = backdrop; if (ch && win) playScene(ch.title, ch.win, () => showSafehouse()); else showSafehouse(); };
  $('#go').focus();
}

// ---- HUD ----
const cmdsEl = $('#cmds'), squadEl = $('#squad'), capsEl = $('#caps');
let rows = [];
function buildHud() {
  const kind = scene.kind;
  cmdsEl.innerHTML = (CMDS[kind] || []).map(([c, n], i) => `<button data-cmd="${c}"><b>${n}</b><kbd>${i + 1}</kbd></button>`).join('');
  cmdsEl.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); setCommand(b.dataset.cmd); }));
  cmdsEl.dataset.n = (CMDS[kind] || []).length;
  if (kind !== 'street') {
    buildSquadRows();
    setCommand(kind === 'big' ? 'follow' : 'follow');
  } else {
    capsEl.innerHTML = scene.caps.map((c, i) => `<button data-i="${i}"><b>${esc(c.name)}</b><span>${TROOPS[c.role].name}</span><em>0</em></button>`).join('') + '<small>撳隊長：門嘅效果加落邊隊</small>';
    capsEl.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); scene.setTarget(+b.dataset.i); }));
    $('#streetName').textContent = scene.state.street;
  }
  $('#timeLabel').textContent = kind === 'mid' ? (scene.state.mode === 'defend' ? '守到天光' : scene.state.mode === 'goal' ? '時間' : '天黑前') : kind === 'big' ? '時間' : '距離';
  $('#k1').textContent = kind === 'big' ? '零件' : '擊殺';
  $('#k2').textContent = kind === 'big' ? '巢穴' : kind === 'street' ? '碎片' : '等級';
}
function buildSquadRows() {
  squadEl.innerHTML = scene.squad.map(m => `<li class="r-${m.role}${m.guest ? ' guest' : ''}"><b>${esc(m.name)}</b><span>${m.role === 'player' ? '' : esc(m.label) + (m.guest ? '・幫手' : ' Lv' + m.lvl)}</span><i><em></em></i><small></small></li>`).join('');
  rows = [...squadEl.children].map(li => ({ li, bar: li.querySelector('em'), note: li.querySelector('small') }));
  rows.forEach((r, k) => r.li.classList.toggle('sel', k === sel));
}
squadEl.addEventListener('pointerdown', e => {
  const li = e.target.closest('li');
  if (!li || scene?.kind !== 'big' || mode !== 'play') return;
  const i = [...squadEl.children].indexOf(li);
  if (i > 0) { e.preventDefault(); selectAlly(i); }
});
function setCommand(c) {
  if (!scene?.command || mode === 'title') return;
  if (scene.kind === 'big' && sel > 0) return scene.command(c, sel); // 淨係派揀咗嗰個
  scene.command(c);
  cmdsEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cmd === c));
}
$('#ultBtn').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') scene.ult(); });
$('#recallBtn').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') scene.recall?.(); });
addEventListener('keydown', e => {
  if (mode === 'play') {
    if (e.key === '+' || e.key === '=') return zoom(1.25);
    if (e.key === '-' || e.key === '_') return zoom(0.8);
    if (e.code === 'Space' || e.code === 'KeyQ') { e.preventDefault(); return scene.ult(); }
    if (e.code === 'KeyB') return scene.recall?.();
    if (e.key === 'Escape') { if (sel > 0) selectAlly(sel); return closeDispatch(); }
    const list = CMDS[scene.kind] || [];
    const n = e.key && e.key.length === 1 ? '123456'.indexOf(e.key) : -1;
    if (n >= 0 && list[n]) setCommand(list[n][0]);
    if (scene.kind === 'street' && n >= 0 && n < 3) scene.setTarget(n);
  } else if (mode === 'cards') {
    const n = e.key && e.key.length === 1 ? '123'.indexOf(e.key) : -1;
    if (n >= 0) choose(showCards.picks[n]);
  }
});

// ---- 大地圖派遣 ----
const dispEl = $('#dispatch');
let dispId = null;
function openDispatch(id) { dispId = id; renderDispatch(); dispEl.hidden = false; }
function closeDispatch() { dispId = null; dispEl.hidden = true; dispEl._html = ''; }
// 面板每 0.1 秒更新一次數字；只有內容真係變咗先換 HTML，掣用「撳落」觸發（唔使等放手），咁先撳得到
function renderDispatch() {
  if (!dispId || scene?.kind !== 'big') return closeDispatch();
  const d = scene.info(dispId);
  const html = `
    <header><b>${esc(d.name)}</b><span>${Math.round(d.hp)}/${Math.round(d.maxHp)}</span><button class="x" data-do="close" aria-label="關閉">✕</button></header>
    <p>守點隊友 ${d.guards.length}/${d.cap}・守備兵 ${d.soldierN}・零件 ${d.parts}</p>
    <div class="dlist">${d.allies.map(a => `<div><b>${esc(a.name)}</b><span>${a.state !== 'ok' ? (a.state === 'dead' ? '復活中' : '倒地') : a.here ? '守緊呢度' : a.mode?.kind === 'garrison' ? '守緊第度' : '跟隊'}</span>
      ${a.here ? `<button data-do="recall" data-r="${a.idx}">召回</button>` : `<button data-do="assign" data-r="${a.idx}" ${d.guards.length >= d.cap ? 'disabled' : ''}>派去守</button>`}</div>`).join('')}</div>
    <div class="drow"><button data-do="squad" ${d.parts >= BIG.squadCost && d.soldierN < 6 ? '' : 'disabled'}>造守備小隊（零件 ${BIG.squadCost}）</button><button data-do="upgrade" ${d.parts >= BIG.upgradeCost ? '' : 'disabled'}>升級（零件 ${BIG.upgradeCost}）</button></div>`;
  if (html !== dispEl._html) { dispEl.innerHTML = html; dispEl._html = html; }
}
dispEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled || !dispId) return;
  e.preventDefault();
  const r = Number(b.dataset.r);
  switch (b.dataset.do) {
    case 'close': return closeDispatch();
    case 'assign': scene.assign(dispId, r); break;
    case 'recall': scene.recallAlly(r); break;
    case 'squad': scene.buildSquad(dispId); break;
    case 'upgrade': scene.upgrade(dispId); break;
  }
  renderDispatch();
});
const mm = $('#minimap'), mmCtx = mm.getContext('2d');
// 小地圖：撳邊度鏡頭就去邊度睇（可以拖住移）；淨係撳一下而又撳中建築，就開派遣面板
let mmDrag = null;
const mmPos = e => { const r = mm.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
mm.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!scene?.lookAt) return;
  mm.setPointerCapture(e.pointerId);
  mmDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  if (sel < 0) scene.lookAt(...mmPos(e)); // 揀咗人時，撳一下係派人，唔係移鏡頭
});
mm.addEventListener('pointermove', e => {
  if (!mmDrag || e.pointerId !== mmDrag.id) return;
  if (Math.hypot(e.clientX - mmDrag.x, e.clientY - mmDrag.y) > 6) mmDrag.moved = true;
  scene.lookAt(...mmPos(e));
});
const mmEnd = e => {
  if (!mmDrag || e.pointerId !== mmDrag.id) return;
  if (!mmDrag.moved && e.type === 'pointerup' && scene.kind === 'big') {
    const [fx, fy] = mmPos(e), id = scene.tapMinimap(fx, fy);
    if (sel > 0) { if (id) scene.assign(id, sel); else scene.sendTo(sel, fx * scene.size, fy * scene.size); }
    else if (id) openDispatch(id);
  }
  mmDrag = null;
};
mm.addEventListener('pointerup', mmEnd);
mm.addEventListener('pointercancel', mmEnd);
$('#lookBack').addEventListener('pointerdown', e => { e.preventDefault(); scene?.lookBack?.(); });

let hudT = 0, toastT = 0, radioT = 0;
// 打緊嘅時候，隊友用無線電講嘢（唔會停低遊戲）
function radioSay(c) {
  const S = speaker(c.who), el = $('#radio');
  el.innerHTML = `<b>${esc(S.name)}</b>${esc(fillText(c.text))}`;
  el.hidden = false;
  radioT = 6;
}
const toastQ = [];
function hud(dt) {
  const s = scene.state;
  const ch = runInfo?.chapter;
  if (ch?.radio) for (const c of ch.radio) if (!runInfo.cues.has(c) && ((c.t != null && s.t >= c.t) || (c.s != null && s.s >= c.s))) { runInfo.cues.add(c); radioSay(c); }
  if (radioT > 0 && (radioT -= dt) <= 0) $('#radio').hidden = true;
  if (s.toasts?.length) { toastQ.push(...s.toasts); s.toasts.length = 0; if (toastQ.length > 3) toastQ.splice(0, toastQ.length - 3); }
  if (toastT > 0) toastT -= dt;
  if (toastT <= 0 && toastQ.length) { $('#toast').textContent = toastQ.shift(); $('#toast').classList.add('show'); toastT = 1.8; }
  else if (toastT <= 0) $('#toast').classList.remove('show');
  if ((hudT -= dt) > 0) return;
  hudT = 0.1;
  const kind = scene.kind, p = scene.squad?.[0];
  if (kind === 'mid') {
    $('#time').textContent = s.mode === 'loot' && (s.dark || s.task?.done) ? '撤離！' : s.mode === 'goal' ? mmss(s.t) : mmss(Math.max(0, s.dur - s.t));
    const used = s.bagUsed(), bagEl = $('#bag');
    bagEl.innerHTML = s.mode === 'defend' ? `<b>路障</b> ${Math.max(0, Math.round(scene.door.hp / scene.door.maxHp * 100))}%`
      : s.mode === 'goal' ? `<b>目標</b> ${Math.round(s.goalProg * 100)}%`
      : `<b>背包 ${Math.floor(used)}/${s.cap}</b> ${Object.entries(s.loot).filter(([, v]) => v >= 1).map(([k, v]) => `${RES_SHORT[k]}${Math.floor(v)}`).join(' ')}${s.task ? `<br>任務：${s.task.done ? '<b>完成！返綠旗撤離</b>' : `${s.task.label || ''} ${s.task.count}/${s.task.n}`}` : ''}${s.exitProg > 0 ? `<br>撤離中 ${Math.round(s.exitProg * 100)}%` : ''}`;
    $('#v1').textContent = s.kills; $('#v2').textContent = s.level;
    $('#xp').style.width = Math.min(100, (s.xp / xpNeed(s.level + s.pendingLevels)) * 100) + '%';
  } else if (kind === 'big') {
    $('#time').textContent = s.respawn ? '復活 ' + Math.ceil(s.respawn) : s.recall ? '回城 ' + s.recall.toFixed(1) : mmss(s.t);
    $('#v1').textContent = Math.floor(s.parts); $('#k2').textContent = scene.nestOpen() ? '巢穴' : '屍巢'; $('#v2').textContent = scene.nestOpen() ? Math.round(scene.nestHp() * 100) + '%' : scene.outposts() + '/3';
    if (dispId) renderDispatch();
    $('#lookBack').hidden = !scene.isLooking();
  } else {
    $('#time').textContent = Math.round(s.s) + 'm';
    $('#v1').textContent = s.kills; $('#v2').textContent = s.shards;
    $('#prog').style.width = (s.s / s.len * 100) + '%';
    $('#crossName').textContent = s.cross ? '路口：' + s.cross : '';
    [...capsEl.querySelectorAll('button')].forEach((b, i) => { const c = scene.caps[i]; b.querySelector('em').textContent = c.alive ? c.n + (c.tier > 1 ? ' ★' + c.tier : '') : '倒下'; b.classList.toggle('on', s.target === i); b.classList.toggle('dead', !c.alive); });
  }
  if (kind !== 'street' && rows.length !== scene.squad.length) buildSquadRows(); // 有倖存者加入
  if (kind !== 'street') scene.squad.forEach((m, i) => {
    const r = rows[i]; if (!r) return;
    r.bar.style.width = (m.hp / m.maxHp) * 100 + '%';
    r.li.dataset.state = m.state;
    const where = kind === 'big' && m.mode ? { follow: '跟你', garrison: '守點', lane: ['推上路', '推中路', '推下路'][m.mode.lane], boss: '打Boss', base: '守城', point: '去指定點' }[m.mode.kind] : '';
    r.note.textContent = m.state === 'down' ? `倒地 ${Math.ceil(m.bleed)}` : m.state === 'dead' ? (kind === 'big' ? '復活中' : '陣亡') : m.ult >= 1 && m === p ? '大招✓' : where;
  });
  const ready = kind === 'street' ? s.ultReady : p && p.ult >= 1;
  $('#ultBtn').classList.toggle('ready', !!ready);
  $('#ultFill').style.height = (kind === 'street' ? (s.ultReady ? 100 : 0) : (p?.ult || 0) * 100) + '%';
}

// ---- 主循環 ----
let last = performance.now(), clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (mode === 'play') {
    scene.update(dt, input.vector());
    if (scene.state.pendingLevels > 0) showCards();
    else if (scene.state.over) showEnd();
  } else if (scene === backdrop) backdrop?.idle(clock);
  scene?.render(ctx, W, H, dpr, dt);
  if (mode === 'play' || mode === 'cards') { hud(dt); scene.renderMinimap?.(mmCtx, mm.width); if (scene.isLooking) $('#lookBack').hidden = !scene.isLooking(); }
  requestAnimationFrame(frame);
}

try {
  const map = await getMap('yancheng');
  backdrop = scene = createMidScene(map);
  showTitle();
  requestAnimationFrame(frame);
  getMap('big').catch(() => {}); // 背景預先載入大地圖
} catch (err) {
  card.innerHTML = `<h2>載入唔到地圖</h2><p>${esc(err.message)}</p><p>要用網頁伺服器開（例如 GitHub Pages），唔可以直接雙擊 index.html。</p>`;
  ov.hidden = false;
}
