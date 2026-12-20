// 安全屋畫面用嘅兩幅圖：據點平面圖（五間房，設施擺入去）、據點總覽地圖（屋企嗰張真實地圖，據點同可以開嘅地點）。
import { SITES, FAC, needs, light } from './base.js';

const LIGHT = { ok: '#8fbf7a', warn: '#d9a060', bad: '#d94a3a' };
const fit = cv => {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [g, r.width, r.height];
};

// 平面圖：五間房（第一間係出入口），設施係細方塊寫一個字，級數用點
export function drawPlan(cv, b) {
  const [g, W, H] = fit(cv), T = SITES[b.type], p = 4;
  const R = [[0, 0, 0.42, 0.5], [0.42, 0, 0.33, 0.5], [0.75, 0, 0.25, 0.5], [0, 0.5, 0.6, 0.5], [0.6, 0.5, 0.4, 0.5]];
  g.fillStyle = '#16191a'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'top'; g.font = '900 11px "Noto Sans TC", sans-serif';
  R.forEach(([x, y, w, h], i) => {
    const rx = p + x * (W - 2 * p), ry = p + y * (H - 2 * p), rw = w * (W - 2 * p), rh = h * (H - 2 * p);
    g.fillStyle = i === 0 ? '#2a2620' : i === 4 && T.roof ? '#26301f' : '#23262a'; g.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
    g.strokeStyle = '#4a4a42'; g.lineWidth = 2; g.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
    g.fillStyle = '#8a877a'; g.fillText(T.rooms[i], rx + 6, ry + 5);
    const here = Object.keys(FAC).filter(k => FAC[k].room === i && (b.fac[k] || 0) > 0);
    here.forEach((k, j) => {
      const s = Math.min(32, (rw - 12) / 3.2), fx = rx + 6 + (j % 3) * (s + 4), fy = ry + 22 + Math.floor(j / 3) * (s + 6);
      g.fillStyle = k === 'barricade' || k === 'tower' ? '#8a7f62' : '#4f5a48'; g.fillRect(fx, fy, s, s);
      g.strokeStyle = '#17130f'; g.lineWidth = 1; g.strokeRect(fx, fy, s, s);
      g.fillStyle = '#e9e3d4'; g.font = `900 ${Math.round(s * 0.6)}px "Noto Sans TC", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
      g.fillText(FAC[k].ch, fx + s / 2, fy + s / 2 + 1);
      g.fillStyle = '#e8842c'; for (let d = 0; d < b.fac[k]; d++) g.fillRect(fx + 2 + d * 5, fy + s + 2, 3, 3);
      g.textAlign = 'left'; g.textBaseline = 'top'; g.font = '900 11px "Noto Sans TC", sans-serif';
    });
  });
  // 出入口：門
  g.fillStyle = '#e8842c'; g.fillRect(p + 10, H - p - 3, 18, 4);
}

// 總覽地圖：道路、可以開據點嘅地點（方格）、你嘅據點（圓＋六粒燈）；返回撳邊度用嘅換算
export function drawOverview(cv, map, s, sites, sel) {
  const [g, W, H] = fit(cv), S = Math.min(W, H), k = S / map.size, ox = (W - S) / 2, oy = (H - S) / 2;
  g.fillStyle = '#16191a'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(ox, oy);
  g.strokeStyle = '#3a3c37'; g.lineCap = 'round';
  for (const r of map.roads) { g.lineWidth = Math.max(1, r.w * k); g.beginPath(); r.pts.forEach((q, i) => (i ? g.lineTo(q[0] * k, q[1] * k) : g.moveTo(q[0] * k, q[1] * k))); g.stroke(); }
  for (const c of sites) {
    const on = sel && sel.x === c.x && sel.y === c.y;
    g.fillStyle = on ? '#f2c27a' : c.type === 'sewer' ? '#4a5a6a' : '#8a7f62';
    g.fillRect(c.x * k - 5, c.y * k - 5, 10, 10); g.strokeStyle = '#111'; g.lineWidth = 1; g.strokeRect(c.x * k - 5, c.y * k - 5, 10, 10);
  }
  for (const b of s.bases) {
    const n = needs(s, b), x = b.x * k, y = b.y * k, on = sel && sel.id === b.id;
    g.fillStyle = on ? '#f2c27a' : '#e8842c'; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#17130f'; g.lineWidth = 2; g.stroke();
    Object.values(n).forEach((v, i) => { g.fillStyle = LIGHT[light(v)]; g.fillRect(x - 13 + i * 4.5, y + 11, 3.5, 3.5); });
    g.fillStyle = '#e9e3d4'; g.font = '900 11px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.fillText(b.name.slice(0, 8), x, y - 13);
  }
  g.restore();
  return (px, py) => ({ x: (px - ox) / k, y: (py - oy) / k });
}
