/* 휴강 — 사전 빌드 0.1
   실제 축척 지도 위를 걷는 쿼터뷰 화면. 좌표 단위는 미터, 격자는 동네 도로 방향에 맞춰 돌려 둔 것. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('view'), G0 = cv.getContext('2d', { willReadFrequently: true }); let g = G0;   // 매 장 색을 다듬느라 읽어 오니, 읽기 빠른 판으로 받는다
const HK = 1.2247;            // 높이 1m가 화면에서 차지하는 비율(가로 축 대비)
const CELL = 64;
const D = 0.5;                 // 그림 한 점 = 화면 2px. 전체를 낮은 해상도로 그려 픽셀 그대로 키운다
const LW = 1 / D;
const PAD = 2;                 // 그림판을 화면보다 사방 2점씩 크게. 화면을 반 점씩 밀어도 가장자리가 안 빈다
const ZS = [3, 4, 5, 6, 8, 10, 11, 12, 14, 16];   // 1m당 그림 점 수
let zi = 7, W = 0, H = 0, SL = 0, UD = 1, Z = ZS[zi] / D, zoomTo = Z;
const uc = $('ui'), u = uc.getContext('2d');
let ROT = false;
const PX = e => ROT ? e.clientY : e.clientX, PY = e => ROT ? window.innerWidth - e.clientX : e.clientY;   // 화면 좌표 → 판 좌표

let VW0 = 0, VH0 = 0;
const SAFE = document.createElement('div'); SAFE.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(SAFE);
function resize() {
  VW0 = window.innerWidth; VH0 = window.innerHeight;
  UD = Math.min(3, window.devicePixelRatio || 1);
  ROT = window.innerHeight > window.innerWidth && (window.matchMedia('(pointer:coarse)').matches || /[?&]rot=1/.test(location.search)); const st = $('stage'); st.className = ROT ? 'rot' : '';   // 세로로 든 폰은 화면을 돌려 가로로
  W = st.offsetWidth; H = st.offsetHeight; { const cs = getComputedStyle(SAFE); SL = Math.min(80, parseFloat(ROT ? cs.paddingTop : cs.paddingLeft) || 0) || +(new URLSearchParams(location.search).get('il') || 0); st.style.setProperty('--il', SL + 'px'); }   // 돌려 그릴 때는 폰 위쪽(상단바)이 게임 화면 왼쪽이다
  cv.width = Math.ceil(W * D) + PAD * 2; cv.height = Math.ceil(H * D) + PAD * 2; g.imageSmoothingEnabled = false;
  cv.style.left = cv.style.top = -PAD / D + 'px'; cv.style.right = cv.style.bottom = 'auto'; cv.style.width = cv.width / D + 'px'; cv.style.height = cv.height / D + 'px';
  uc.width = Math.round(W * UD); uc.height = Math.round(H * UD);
}
window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200)); resize();
// 폰을 돌린 직후에는 화면 크기가 늦게 바뀌는 브라우저가 있어, 달라졌는지 계속 확인한다
setInterval(() => { if (window.innerWidth !== VW0 || window.innerHeight !== VH0) resize(); }, 250);
if (window.matchMedia) { const mq = window.matchMedia('(orientation: portrait)'), f = () => setTimeout(resize, 60); if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); }
// 자판이 올라오며 밀린 화면을 제자리로
const unscroll = () => { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; };

/* ---------- 작은 도구 ---------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16), r = clamp(Math.round((n >> 16) * f), 0, 255), gg = clamp(Math.round((n >> 8 & 255) * f), 0, 255), b = clamp(Math.round((n & 255) * f), 0, 255);
  return '#' + ((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1);
}
function inPoly(x, y, P) {
  let c = false;
  for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) {
    const yi = P[i + 1], yj = P[j + 1];
    if ((yi > y) !== (yj > y) && x < (P[j] - P[i]) * (y - yi) / (yj - yi) + P[i]) c = !c;
  }
  return c;
}
function distSeg(px, py, ax, ay, bx, by, out) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  const cx = ax + dx * t, cy = ay + dy * t;
  if (out) { out[0] = cx; out[1] = cy; }
  return Math.hypot(px - cx, py - cy);
}
function distLine(px, py, P) {
  let m = 1e9;
  for (let i = 0; i + 3 < P.length; i += 2) { const d = distSeg(px, py, P[i], P[i + 1], P[i + 2], P[i + 3]); if (d < m) m = d; }
  return m;
}

/* ---------- 효과음 ----------
   소리 파일 없이 그 자리에서 합성한다. 브라우저가 첫 터치 전에는 소리를 막으므로 첫 터치 때 켠다. */
const OPT = (() => { try { return Object.assign({ snd: 1 }, JSON.parse(localStorage.getItem('hugang-opt') || '{}')); } catch (e) { return { snd: 1 }; } })();
const optSave = () => { try { localStorage.setItem('hugang-opt', JSON.stringify(OPT)); } catch (e) { /* 저장소를 못 쓰면 이번 접속 동안만 */ } };
const AU = { c: null, out: null, nb: null };
function auOn() {
  if (!OPT.snd) return null;
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* 사파리 전용. 무음 스위치가 켜져 있어도 소리가 나게 한다 */ }
  if (!AU.c) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { AU.c = new AC(); } catch (e) { return null; }
    AU.out = AU.c.createGain(); AU.out.gain.value = 0.6; AU.out.connect(AU.c.destination);
    const n = AU.c.sampleRate, b = AU.c.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; AU.nb = b;
  }
  if (AU.c.state !== 'running') { try { const pr = AU.c.resume(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* 다음 손가락에 다시 */ } }   // suspended, interrupted 둘 다
  smpLoad(); bgmInit(); bgmKick();
  if (!AU.un) { try { const s = AU.c.createBufferSource(); s.buffer = AU.c.createBuffer(1, 1, 22050); s.connect(AU.c.destination); s.start(0); if (AU.c.state === 'running') AU.un = 1; } catch (e) { /* 무시 */ } }
  return AU.c;
}
for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(ev, auOn, true);   // 아이폰은 손가락을 뗄 때(touchend, click)만 소리를 풀어 준다
document.addEventListener('visibilitychange', () => { if (!document.hidden && AU.c && AU.c.state !== 'running') { try { AU.c.resume().catch(() => {}); } catch (e) { /* 무시 */ } } });
function tone(type, f0, f1, dur, vol, at, lp) {
  const c = AU.c; if (!c) return; const t = c.currentTime + (at || 0), o = c.createOscillator(), gn = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
  n.connect(gn); gn.connect(AU.out); o.start(t); o.stop(t + dur + 0.03);
}
function hiss(dur, vol, f0, f1, at, kind, q) {
  const c = AU.c; if (!c) return; const t = c.currentTime + (at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), gn = c.createGain();
  s.buffer = AU.nb; s.loop = true; f.type = kind || 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(gn); gn.connect(AU.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
}
const rnd = () => Math.random();
/* 녹음한 효과음(snd/)과 배경음악(bgm/). 파일을 아직 못 받았거나 못 풀면 아래 합성음이 대신 난다 */
const SMP = {}, SNAMES = 'zgroan1 zgroan2 zgroan3 zgroan4 zgroan5 zsnarl1 zsnarl2 zscream1 zscream2 zroar zbite1 zbite2 zbite3 bodyfall1 bodyfall2 hitblunt1 hitblunt2 hitblunt3 hitmetal1 hitmetal2 hitblade1 hitblade2 swing1 swing2 shove1 shove2 hurt1 hurt2 hurt3 door doorlock rummage1 rummage2 zipper paper eat1 eat2 drink tape drag pry glass shutter knock stairs pour coin hammer sharpen lighter pistol gasgun taser chainsaw bow nailgun generator carstart caralarm carcrash horn firecracker heli poweroff radio sneeze karaoke train'.split(' ');
function smpLoad() {
  const c = AU.c; if (AU.ld || !c) return; AU.ld = 1; let i = 0;
  const next = () => { if (i >= SNAMES.length) return; const n = SNAMES[i++]; fetch('snd/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(buf => { SMP[n] = buf; }).catch(() => {}).then(next); };
  next(); next(); next();
}
function smp(L, vol, at) {
  const c = AU.c; if (!c) return false; const n = typeof L === 'string' ? L : L[(Math.random() * L.length) | 0], b = SMP[n]; if (!b) return false;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = vol; s.connect(g); g.connect(AU.out); s.start(c.currentTime + (at || 0)); return true;
}
const BGM = { el: {}, g: {}, want: 'calm', hold: 0, vol: { calm: 0.5, night: 0.55, chase: 0.5 } };
function bgmInit() {
  const c = AU.c; if (BGM.init || !c) return; BGM.init = 1;
  for (const k of ['calm', 'night', 'chase']) {
    const a = new Audio(); a.src = 'bgm/' + k + '.mp3'; a.loop = true; a.preload = 'none'; BGM.el[k] = a;
    try { const src = c.createMediaElementSource(a), g = c.createGain(); g.gain.value = 0; src.connect(g); g.connect(c.destination); BGM.g[k] = g; } catch (e) { a.volume = 0; }   // 못 엮으면 볼륨으로 줄인다
  }
}
function bgmKick() {                                    // 손가락이 닿은 순간에만 재생을 시작할 수 있다(아이폰)
  if (!BGM.init || OPT.bgm === 0 || !OPT.snd || document.hidden) return; const a = BGM.el[BGM.want]; if (a && a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
}
function bgmPick() {
  if (!started || typeof S === 'undefined') return 'calm';
  const Z = S.scene === 'world' ? wz : zoms; let n = 0; for (const z of Z) if (z.st === 'chase' && Math.hypot(z.x - pl.x, z.y - pl.y) < 13) n += (zkOf(z) ? 2 : 1);
  if (n >= 3) BGM.hold = 9; return BGM.hold > 0 ? 'chase' : SKY.dark > 0.45 ? 'night' : 'calm';
}
function bgmTick(dt) {
  if (!BGM.init) return; if (BGM.hold > 0) BGM.hold -= dt; BGM.pt = (BGM.pt || 0) - dt; if (BGM.pt <= 0) { BGM.pt = 0.5; BGM.want = bgmPick(); }
  const on = OPT.bgm !== 0 && OPT.snd;
  for (const k in BGM.el) {
    const a = BGM.el[k], g = BGM.g[k], tg = on && k === BGM.want ? BGM.vol[k] : 0, cur = g ? g.gain.value : a.volume, sp = (tg > cur ? (k === 'chase' ? 1.2 : 0.35) : 0.4) * dt;
    const nv = Math.abs(tg - cur) <= sp ? tg : cur + Math.sign(tg - cur) * sp; if (g) g.gain.value = nv; else { try { a.volume = nv; } catch (e) { /* 아이폰은 못 바꾼다 */ } }
    if (tg > 0 && a.paused && a.kt !== 1) { a.kt = 1; const p = a.play(); if (p && p.then) p.then(() => { a.kt = 0; }, () => { a.kt = 2; setTimeout(() => { a.kt = 0; }, 1500); }); else a.kt = 0; }
    if (tg === 0 && nv === 0 && !a.paused) a.pause();
    if (tg > 0 && !a.paused && !BGM.pre && a.currentTime > 4) { BGM.pre = 1; for (const q in BGM.el) if (q !== k) { BGM.el[q].preload = 'auto'; try { BGM.el[q].load(); } catch (e) { /* 무시 */ } } }
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const k in BGM.el) BGM.el[k].pause(); });
const SFX = {
  step: v => { hiss(0.045, 0.09 * v, 750 + rnd() * 250, 260, 0, 'lowpass'); tone('sine', 95, 60, 0.04, 0.05 * v); },
  swing: () => hiss(0.17, 0.24, 500, 2600, 0, 'bandpass', 1.5),
  hitWood: () => { tone('triangle', 240, 110, 0.09, 0.45); hiss(0.05, 0.35, 1500, 400); },
  hitMetal: () => { tone('square', 1100, 700, 0.06, 0.07); tone('sine', 150, 60, 0.12, 0.5); hiss(0.04, 0.3, 3000, 900); },
  hitBlade: () => { hiss(0.09, 0.4, 3500, 1200); tone('sine', 160, 70, 0.08, 0.3); },
  shove: () => { hiss(0.1, 0.35, 350, 120, 0, 'lowpass'); tone('sine', 110, 60, 0.1, 0.3); },
  groan: v => tone('sawtooth', 85 + rnd() * 25, 62, 0.55 + rnd() * 0.3, 0.13 * v, 0, 500),
  snarl: v => { tone('sawtooth', 175, 110, 0.28, 0.2 * v, 0, 900); hiss(0.25, 0.1 * v, 900, 500); },
  bite: () => { hiss(0.05, 0.5, 2600, 900); hiss(0.06, 0.45, 2200, 700, 0.07); tone('sine', 120, 50, 0.16, 0.5); },
  claw: () => { hiss(0.12, 0.4, 3000, 800); tone('sine', 130, 70, 0.1, 0.35); },
  hurt: () => tone('sine', 240, 120, 0.16, 0.28, 0.05),
  kill: () => { tone('sine', 110, 40, 0.3, 0.5); hiss(0.2, 0.25, 600, 150, 0.05, 'lowpass'); },
  door: () => { tone('square', 120, 85, 0.07, 0.12, 0, 700); tone('sawtooth', 310, 430, 0.2, 0.045, 0.05, 1200); },
  locked: () => { tone('square', 900, 900, 0.025, 0.09); tone('square', 900, 900, 0.025, 0.09, 0.09); },
  open: () => hiss(0.09, 0.2, 2400, 900),
  pick: () => tone('triangle', 620, 880, 0.07, 0.15),
  put: () => tone('triangle', 520, 340, 0.07, 0.13),
  equip: () => { hiss(0.05, 0.2, 1800, 3000); tone('triangle', 420, 640, 0.07, 0.15, 0.03); },
  brk: () => { hiss(0.22, 0.5, 3200, 400); tone('square', 220, 60, 0.2, 0.18); },
  shot: () => { hiss(0.3, 0.9, 2200, 150, 0, 'lowpass'); tone('square', 170, 40, 0.14, 0.4); },
  nail: () => { hiss(0.05, 0.5, 3500, 1500); tone('square', 320, 90, 0.05, 0.22); },
  sling: () => { tone('triangle', 520, 190, 0.09, 0.25); hiss(0.06, 0.15, 2500, 4000); },
  throw: () => hiss(0.14, 0.2, 700, 2200, 0, 'bandpass', 1.5),
  sms: () => { for (let i = 0; i < 6; i++) tone('square', i % 2 ? 1050 : 850, i % 2 ? 1050 : 850, 0.14, 0.1, i * 0.16); },
  ui: () => tone('sine', 560, 560, 0.035, 0.09),
  eat: () => { hiss(0.05, 0.3, 1800, 700); hiss(0.05, 0.3, 1600, 600, 0.14); },
  drink: () => { tone('sine', 260, 420, 0.08, 0.16); tone('sine', 240, 400, 0.08, 0.16, 0.16); },
  stairs: () => { for (let i = 0; i < 4; i++) { hiss(0.05, 0.14, 800, 260, i * 0.17, 'lowpass'); tone('sine', 100, 60, 0.04, 0.07, i * 0.17); } },
  die: () => tone('sine', 220, 45, 0.9, 0.4),
  drag: () => hiss(0.35, 0.28, 220, 140, 0, 'lowpass'),
  shutter: () => { hiss(0.5, 0.4, 1200, 300); tone('square', 90, 70, 0.4, 0.12, 0, 400); },
  engine: v => { tone('sawtooth', 62 * v, 70 * v, 0.22, 0.11, 0, 420); tone('square', 31 * v, 35 * v, 0.22, 0.07, 0, 260); },
  starter: () => { for (let k = 0; k < 5; k++) tone('sawtooth', 120, 95, 0.09, 0.12, k * 0.11, 700); },
  vroom: () => { tone('sawtooth', 70, 150, 0.5, 0.16, 0, 600); hiss(0.4, 0.08, 300, 800); },
  horn: () => { tone('square', 415, 415, 0.5, 0.16); tone('square', 520, 520, 0.5, 0.13); },
  alarm: () => { tone('square', 880, 880, 0.16, 0.14); tone('square', 660, 660, 0.16, 0.14, 0.18); },
  crash: () => { hiss(0.35, 0.5, 2400, 200); tone('square', 110, 50, 0.25, 0.2, 0, 500); },
  glass: () => { hiss(0.25, 0.4, 6000, 2500, 0, 'highpass'); hiss(0.3, 0.2, 4000, 1500, 0.08, 'highpass'); },
  whirr: v => tone('triangle', 300 * v, 340 * v, 0.2, 0.05, 0, 1200),
  pour: () => hiss(1.2, 0.18, 500, 900, 0, 'bandpass'),
  bang: () => { hiss(0.12, 0.5, 3000, 600); tone('square', 200, 80, 0.1, 0.2); },
  call: () => { tone('sine', 440, 440, 0.4, 0.1); tone('sine', 480, 480, 0.4, 0.1); tone('sine', 440, 440, 0.4, 0.1, 0.9); tone('sine', 480, 480, 0.4, 0.1, 0.9); },
};
Object.assign(SFX, {
  scream: () => { tone('sawtooth', 620, 380, 0.9, 0.2, 0, 2400); hiss(0.8, 0.12, 2400, 1200); },
  roar: () => { tone('sawtooth', 90, 55, 0.9, 0.3, 0, 400); hiss(0.7, 0.15, 400, 200, 0, 'lowpass'); },
  gas: () => hiss(0.7, 0.4, 5000, 2500, 0, 'highpass'),
  taser: () => { for (let i = 0; i < 8; i++) tone('square', 1800, 900, 0.03, 0.1, i * 0.05); },
  saw: () => { tone('sawtooth', 140, 210, 0.5, 0.25, 0, 1200); hiss(0.5, 0.2, 1800, 900); },
  bow: () => { tone('triangle', 300, 120, 0.08, 0.25); hiss(0.2, 0.15, 3000, 5000); },
  lighter: () => { hiss(0.04, 0.3, 5000, 3000); hiss(0.25, 0.08, 1200, 800, 0.08); },
  gen: v => { for (let k = 0; k < 8; k++) tone('square', 55, 48, 0.09, 0.1 * v, k * 0.11, 300); },
  coin: () => { tone('triangle', 2200, 2200, 0.05, 0.15); tone('sine', 140, 70, 0.15, 0.4, 0.5); },
  paper: () => hiss(0.18, 0.18, 3500, 6000, 0, 'highpass'),
  tape: () => hiss(0.5, 0.25, 2500, 4500, 0, 'bandpass', 3),
  hammer: () => { for (let i = 0; i < 3; i++) { tone('square', 300, 120, 0.05, 0.25, i * 0.35); hiss(0.04, 0.3, 3000, 1000, i * 0.35); } },
  sharpen: () => { for (let i = 0; i < 3; i++) hiss(0.28, 0.2, 5000, 7000, i * 0.4, 'bandpass', 4); },
  heli: () => { for (let i = 0; i < 28; i++) hiss(0.07, 0.12 * Math.sin(Math.PI * i / 28), 180, 90, i * 0.11, 'lowpass'); },
  poweroff: () => tone('sawtooth', 220, 40, 1.1, 0.15, 0, 600),
  radio: () => hiss(1.4, 0.12, 2500, 3500, 0, 'bandpass', 0.7),
  fire: () => { for (let i = 0; i < 9; i++) { const t = i * 0.28 + rnd() * 0.15; hiss(0.06, 0.5, 3000, 500, t); tone('square', 180, 60, 0.05, 0.2, t); } },
  sneeze: () => { hiss(0.12, 0.3, 1500, 3500); hiss(0.2, 0.4, 3500, 1200, 0.14); },
  zip: () => hiss(0.3, 0.15, 2500, 5000, 0, 'bandpass', 5),
  karaoke: () => { [523, 659, 784, 659, 523, 587, 698, 587].forEach((f, i) => tone('square', f, f, 0.2, 0.08, i * 0.22, 2000)); },
  train: () => { tone('sawtooth', 60, 110, 3, 0.12, 0, 500); hiss(3, 0.1, 300, 900, 0, 'lowpass'); },
  knock: () => { for (let i = 0; i < 3; i++) tone('sine', 120, 60, 0.09, 0.5, i * 0.22); },
  caralarm: () => { for (let i = 0; i < 6; i++) tone('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, 0.16, 0.14, i * 0.18); },
});
const SMAP = {   // 효과음 이름 → [녹음 파일들, 크기]
  groan: [['zgroan1', 'zgroan2', 'zgroan3', 'zgroan4', 'zgroan5'], 0.5], snarl: [['zsnarl1', 'zsnarl2'], 0.55], scream: [['zscream1', 'zscream2'], 0.75], roar: ['zroar', 0.75],
  bite: [['zbite1', 'zbite2', 'zbite3'], 0.9], kill: [['bodyfall1', 'bodyfall2'], 0.8], die: [['bodyfall1', 'bodyfall2'], 0.9], hurt: [['hurt1', 'hurt2', 'hurt3'], 0.55],
  hitWood: [['hitblunt1', 'hitblunt2', 'hitblunt3'], 0.9], hitMetal: [['hitmetal1', 'hitmetal2'], 0.7], hitBlade: [['hitblade1', 'hitblade2'], 0.7], swing: [['swing1', 'swing2'], 0.4], shove: [['shove1', 'shove2'], 0.8],
  door: ['door', 0.6], locked: ['doorlock', 0.7], open: [['rummage1', 'rummage2'], 0.5], zip: ['zipper', 0.6], paper: ['paper', 0.7], eat: [['eat1', 'eat2'], 0.7], drink: ['drink', 0.7], tape: ['tape', 0.5],
  drag: ['drag', 0.6], brk: ['pry', 0.6], glass: ['glass', 0.7], shutter: ['shutter', 0.8], knock: ['knock', 0.7], stairs: ['stairs', 0.8], pour: ['pour', 0.8], coin: ['coin', 0.6],
  hammer: ['hammer', 0.6], sharpen: ['sharpen', 0.6], lighter: ['lighter', 0.9], shot: ['pistol', 0.9], gas: ['gasgun', 0.7], taser: ['taser', 0.5], saw: ['chainsaw', 0.6], bow: ['bow', 0.6], nail: ['nailgun', 0.6],
  gen: ['generator', 0.5], starter: ['carstart', 0.6], caralarm: ['caralarm', 0.6], crash: ['carcrash', 0.7], horn: ['horn', 0.5], fire: ['firecracker', 0.9], heli: ['heli', 0.7], poweroff: ['poweroff', 0.35],
  radio: ['radio', 0.3], sneeze: ['sneeze', 0.7], karaoke: ['karaoke', 0.8], train: ['train', 0.7],
};
for (const k in SMAP) { const syn = SFX[k], L = SMAP[k][0], vol = SMAP[k][1]; SFX[k] = v => { if (!smp(L, vol * Math.min(1.3, v)) && syn) syn(v); }; }
/* 화면에 뜨는 문구에 맞춰 나는 소리: 행동마다 일일이 걸지 않고 여기서 한 번에 */
const TSND = [[/재채기/, 'sneeze'], [/동전을 넣었다/, 'coin'], [/헬기 소리/, 'heli'], [/^정전/, 'poweroff'], [/라디오에서/, 'radio'], [/폭죽을 던졌다/, 'fire'], [/양초를 켜서|불을 붙였다/, 'lighter'],
  [/기록을 주웠다/, 'paper'], [/감았다|수건을 찢어서|파스를 붙였다|금 간 데를 붙였다/, 'tape'], [/못을 박았다|대걸레 자루에 칼을/, 'hammer'], [/날을 갈았다|날을 줄로 세웠다|바이스에 물려서 폈다|조이고 다듬었다/, 'sharpen'],
  [/반주가 쩌렁쩌렁/, 'karaoke'], [/경보기가 울/, 'caralarm'], [/빈 페트병에 물을 받았다/, 'pour'], [/발전기를 돌렸다|발전기가 돈다/, 'starter'], [/창이 깨졌다|유리를 깼다/, 'glass'],
  [/문짝을 젖혔다|자물쇠가 떨어졌다|잠금이 풀렸다/, 'brk'], [/안전지대다/, 'ui']];
let tsndT = 0;
function sfx(k, v) { if (!OPT.snd || !AU.c || AU.c.state !== 'running') return; const f = SFX[k]; if (f) try { f(v == null ? 1 : v); } catch (e) { /* 소리는 실패해도 게임에 지장 없다 */ } }
/* 조사: 받침에 따라 고른다 */
const jong = w => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : /[lmnLMN013678]$/.test(w) ? 4 : 0; };
const iga = w => w + (jong(w) ? '이' : '가');
const ro = w => { const j = jong(w); return w + (j && j !== 8 ? '으로' : '로'); };

/* ---------- 지도 자료 ---------- */
const M = { areas: [], lines: [], roads: [], blds: [], pois: [], ext: null, credit: '' };
const IX = { a: new Map(), l: new Map(), r: new Map(), b: new Map() };
function bbox(P, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < P.length; i += 2) { const x = P[i], y = P[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}
function put(map, id, bb) {
  for (let cy = Math.floor(bb[1] / CELL); cy <= Math.floor(bb[3] / CELL); cy++)
    for (let cx = Math.floor(bb[0] / CELL); cx <= Math.floor(bb[2] / CELL); cx++) {
      const k = cx * 4096 + cy; let a = map.get(k); if (!a) map.set(k, a = []); a.push(id);
    }
}
let stampN = 1;
function query(map, list, x0, y0, x1, y1, out) {
  out.length = 0; const s = ++stampN;
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++)
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      const a = map.get(cx * 4096 + cy); if (!a) continue;
      for (const id of a) { const o = list[id]; if (o.st !== s) { o.st = s; out.push(o); } }
    }
  return out;
}

const WALLS = {
  villa: ['#b9968b', '#c4a892', '#a8918a', '#cdbfae', '#a3a19b', '#bfae9b', '#b48a7a'],
  apt: ['#e2ddd1', '#d8d5cb', '#e5dbca', '#d5d9d6'],
  comm: ['#c9c5bc', '#b8b3a9', '#d1c7b6', '#aab0b5', '#c2b6a6'],
  ind: ['#c8ccd0', '#bfc5c9', '#d2d0c8', '#b9c2c8'],
  univ: ['#d9d2c4', '#c7a08f', '#d4cdbf', '#cfc6b4'],
  school: ['#e2d6bd', '#dccfb6'], shed: ['#b9b9b4'], church: ['#cdbba6'], station: ['#c5cbd0']
};
const ROOFS = {
  villa: ['#6f9a78', '#6f9a78', '#7aa381', '#a9a8a2', '#9b8f86', '#789c84'],
  apt: ['#b9b7b0', '#aeb0ad'], comm: ['#9b9c9a', '#a5a39c', '#8f9498', '#789c84'],
  ind: ['#5f86ad', '#6d93b6', '#a9b0b6', '#7d99b3', '#8a9aa6', '#5f86ad'],
  univ: ['#a8a59c', '#9ea39f'], school: ['#93a596'], shed: ['#8d9aa5'], church: ['#8a5244'], station: ['#8f9aa3']
};
const SIGNS = ['#b5482f', '#2f6f8f', '#c9952c', '#3f7d5a', '#7a4f86', '#d9d4c8', '#404850', '#a85c7a'];
const FLOOR = { ind: 4.5, shed: 3, station: 5 };

function mkWalls(P, wall) {
  const n = P.length / 2, W = [];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, dx = P[2 * j] - P[2 * k], dy = P[2 * j + 1] - P[2 * k + 1], len = Math.hypot(dx, dy);
    if (len < 0.4 || dy - dx <= 0) continue;         // 카메라 쪽을 보는 벽만
    const nx = dy / len, ny = -dx / len;
    W.push({ i: k, j, len, col: shade(wall, 0.86 + 0.09 * (ny - nx)), dep: (P[2 * k] + P[2 * j] + P[2 * k + 1] + P[2 * j + 1]) / 2 });
  }
  return W.sort((p, q) => p.dep - q.dep);
}
/* 덩어리: 한 건물을 높이가 다른 상자 여럿으로 그릴 때 쓴다(고층부·저층부·옥탑·유리 띠). 충돌과 출입은 원래 바닥 모양 그대로다 */
const rectP = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];
function mkVol(P, z0, h, wall, roof, pk, o) { return Object.assign({ p: P, z0, h, zb: z0, wall, roof, pk, k: 'vol', walls: mkWalls(P, wall), rnd: 0.5, sign: '#888', i: 0 }, o || {}); }
function drawVols(L, base) {
  for (const v of L) { const lift = base + v.z0 * HK * Z, vh = v.h * HK * Z; OY -= lift; drawPrism(v.p, vh, v.walls, 1, v); roofPath(v.p, vh); g.fillStyle = v.roof; g.fill(); g.strokeStyle = 'rgba(20,24,30,.38)'; g.lineWidth = LW; g.stroke();
    if (v.ribs && Z >= 5) { const Q = v.p, e0 = Math.hypot(Q[2] - Q[0], Q[3] - Q[1]), e1 = Math.hypot(Q[4] - Q[2], Q[5] - Q[3]), A = e0 > e1 ? [0, 2, 6, 4] : [2, 4, 0, 6], n = Math.max(4, Math.round(Math.max(e0, e1) / v.ribs[1]));
      g.save(); roofPath(Q, vh); g.clip(); g.lineWidth = Math.max(1.5, Z * 0.34);
      for (let q = 0; q <= n; q++) { const t = q / n, x0 = Q[A[0]] + (Q[A[1]] - Q[A[0]]) * t, y0 = Q[A[0] + 1] + (Q[A[1] + 1] - Q[A[0] + 1]) * t, x1 = Q[A[2]] + (Q[A[3]] - Q[A[2]]) * t, y1 = Q[A[2] + 1] + (Q[A[3] + 1] - Q[A[2] + 1]) * t;
        if (q < n && v.ribs[2] && q % 2 === 0) { const t2 = (q + 1) / n, x2 = Q[A[0]] + (Q[A[1]] - Q[A[0]]) * t2, y2 = Q[A[0] + 1] + (Q[A[1] + 1] - Q[A[0] + 1]) * t2, x3 = Q[A[2]] + (Q[A[3]] - Q[A[2]]) * t2, y3 = Q[A[2] + 1] + (Q[A[3] + 1] - Q[A[2] + 1]) * t2, m = 0.22;
          g.fillStyle = v.ribs[2]; g.beginPath(); g.moveTo(SX(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m), SY(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m) - vh); g.lineTo(SX(x2 + (x3 - x2) * m, y2 + (y3 - y2) * m), SY(x2 + (x3 - x2) * m, y2 + (y3 - y2) * m) - vh); g.lineTo(SX(x3 - (x3 - x2) * m, y3 - (y3 - y2) * m), SY(x3 - (x3 - x2) * m, y3 - (y3 - y2) * m) - vh); g.lineTo(SX(x1 - (x1 - x0) * m, y1 - (y1 - y0) * m), SY(x1 - (x1 - x0) * m, y1 - (y1 - y0) * m) - vh); g.closePath(); g.fill(); }
        g.strokeStyle = v.ribs[0]; g.beginPath(); g.moveTo(SX(x0, y0), SY(x0, y0) - vh); g.lineTo(SX(x1, y1), SY(x1, y1) - vh); g.stroke(); }
      g.restore(); }
    OY += lift; }
}
function prepBuilding(b, i) {
  const P = b.p, n = P.length / 2;
  b.id = i; b.bb = bbox(P, 0);
  let cx = 0, cy = 0, A = 0, u0 = 1e9, u1 = -1e9, d1 = -1e9;
  for (let k = 0; k < n; k++) {
    const x = P[2 * k], y = P[2 * k + 1], x2 = P[2 * ((k + 1) % n)], y2 = P[2 * ((k + 1) % n) + 1];
    cx += x; cy += y; A += x * y2 - x2 * y;
    if (x - y < u0) u0 = x - y; if (x - y > u1) u1 = x - y; if (x + y > d1) d1 = x + y;
  }
  b.cx = cx / n; b.cy = cy / n; b.area = Math.abs(A) / 2; b.u0 = u0; b.u1 = u1; b.d1 = d1; b.dep = b.cx + b.cy;
  b.h = b.l * (FLOOR[b.k] || 3);
  const r = hash2(Math.round(b.cx), Math.round(b.cy)), r2 = hash2(Math.round(b.cy) + 7, Math.round(b.cx));
  const wl = WALLS[b.k] || WALLS.comm, rf = ROOFS[b.k] || ROOFS.comm;
  b.wall = b.k === 'apt' ? wl[Math.floor(hash2(Math.floor(b.cx / 160), Math.floor(b.cy / 160)) * wl.length)] : wl[Math.floor(r * wl.length)];
  b.roof = rf[Math.floor(r2 * rf.length)];
  b.sign = SIGNS[Math.floor(r2 * SIGNS.length)];
  if (b.k === 'univ') {                                 // 산기대 건물: 공학관·행정동은 붉은 벽돌에 흰 띠와 청록 유리, 종합교육관은 회색 패널과 파란 유리, 생활관은 밝은 패널
    const n = b.n || '', st = /TIP|생활관/.test(n) ? ['utip', '#cf9a84', '#b8b0a6'] : /종합교육관|산학융합|비즈니스|중소기업/.test(n) ? ['umod', '#b4babf', '#9ea39f'] : /행정동|대학본부/.test(n) ? ['uadm', '#8a4a3a', '#8f9a94'] : /체육관/.test(n) ? ['ugym', '#96523f', '#b9bcbd'] : ['ubrick', ['#8a4a3a', '#7f4335', '#93503d', '#8c4c3a'][Math.floor(r * 4)], ['#cfcdc6', '#c4c8c4', '#d6d3ca'][Math.floor(r2 * 3)]];
    if (/G동|P동|창업보육/.test(n)) st[1] = '#a8694b'; b.pk = st[0]; b.wall = st[1]; b.roof = st[2]; }
  b.rnd = r; b.fa = 1;
  b.walls = mkWalls(P, b.wall);
  b.box = (b.k === 'apt' || b.k === 'comm' || b.k === 'univ') && b.area > 160 && inPoly(b.cx, b.cy, P);
  b.tank = b.k === 'villa' && r2 > 0.62 && inPoly(b.cx, b.cy, P);
}

async function loadMap() {
  const recs = window.__MAP ? JSON.parse(await window.__MAP) : await (await fetch('map.json')).json();
  for (const r of recs) {
    if (r.t === 'm') { M.ext = r.ext; M.credit = r.credit; M.th = r.th; }
    else if (r.t === 'a') { r.bb = bbox(r.p, 0); put(IX.a, M.areas.length, r.bb); M.areas.push(r); }
    else if (r.t === 'l') { r.bb = bbox(r.p, r.w); put(IX.l, M.lines.length, r.bb); M.lines.push(r); }
    else if (r.t === 'r') { r.bb = bbox(r.p, r.w / 2 + 3); put(IX.r, M.roads.length, r.bb); M.roads.push(r); }
    else if (r.t === 'b') { prepBuilding(r, M.blds.length); put(IX.b, M.blds.length, r.bb); M.blds.push(r); }
    else if (r.t === 'p') M.pois.push(r);
  }
  { const U = M.areas.filter(a => a.k === 'campus' && /공학대|산업기술/.test(a.n || '')), inU = (x, y) => U.some(u => x >= u.bb[0] && x <= u.bb[2] && y >= u.bb[1] && y <= u.bb[3] && inPoly(x, y, u.p));   // 학교 안에 있는 잔디·연못·보행로를 표시해 둔다
    for (const u of U) u.uni = 1; for (const a of M.areas) if (a.k === 'grass' || a.k === 'water') a.cl = inU((a.bb[0] + a.bb[2]) / 2, (a.bb[1] + a.bb[3]) / 2) ? 1 : 0;
    for (const r of M.roads) { const P = r.p, i = (P.length >> 2) << 1; r.cp = inU(P[i], P[i + 1]) ? 1 : 0; } }
  { const N = new Map(), key = (x, y) => Math.round(x * 5) + ',' + Math.round(y * 5), add = (x, y, n, w) => { const k = key(x, y), q = N.get(k) || [0, 0]; q[0] += n; q[1] = Math.max(q[1], w); N.set(k, q); };   // 교차로 찾기: 길 끝과 꺾이는 점이 만나는 자리
    for (const r of M.roads) { if (r.c < 1) continue; const P = r.p, n = P.length; for (let i = 0; i < n; i += 2) add(P[i], P[i + 1], i === 0 || i === n - 2 ? 1 : 2, r.w); }
    for (const r of M.roads) { const P = r.p, n = P.length; let L = 0; for (let i = 2; i < n; i += 2) L += Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); r.len = L; const a = N.get(key(P[0], P[1])), b = N.get(key(P[n - 2], P[n - 1])); r.j0 = a && a[0] >= 3 ? a[1] : 0; r.j1 = b && b[0] >= 3 ? b[1] : 0; } }
  const ORD = { farm: 0, res: 1, ind: 1, com: 1, dirt: 2, campus: 3, grass: 4, forest: 5, parking: 6, plaza: 6, pitch: 7, play: 7, plat: 8, water: 9 };
  M.areas.forEach(a => a.ord = ORD[a.k] || 0);
}

/* ---------- 나무 ---------- */
const treeCache = new Map(), tmpR = [], tmpA = [], tmpB = [];
function nearRoad(x, y, pad, minC) {
  query(IX.r, M.roads, x - 20, y - 20, x + 20, y + 20, tmpR);
  for (const r of tmpR) if (r.c >= minC && distLine(x, y, r.p) < r.w / 2 + pad) return r;
  return null;
}
function insideBuilding(x, y) {
  query(IX.b, M.blds, x - 1, y - 1, x + 1, y + 1, tmpB);
  for (const b of tmpB) if (x >= b.bb[0] && x <= b.bb[2] && y >= b.bb[1] && y <= b.bb[3] && inPoly(x, y, b.p)) return b;
  return null;
}
function treesOf(cx, cy) {
  const key = cx * 4096 + cy; let T = treeCache.get(key); if (T) return T;
  T = []; treeCache.set(key, T);
  const x0 = cx * CELL, y0 = cy * CELL;
  query(IX.a, M.areas, x0, y0, x0 + CELL, y0 + CELL, tmpA);
  const green = tmpA.filter(a => a.k === 'forest' || a.k === 'grass');
  if (green.length) for (let gy = 0; gy < CELL; gy += 5.5) for (let gx = 0; gx < CELL; gx += 5.5) {
    const ix = Math.round((x0 + gx) * 2), iy = Math.round((y0 + gy) * 2);
    const x = x0 + gx + hash2(ix, iy) * 4.6, y = y0 + gy + hash2(iy, ix) * 4.6, p = hash2(ix + 91, iy - 17);
    let dens = 0;
    for (const a of green) if (x >= a.bb[0] && x <= a.bb[2] && y >= a.bb[1] && y <= a.bb[3] && inPoly(x, y, a.p)) dens = Math.max(dens, a.k === 'forest' ? 0.62 : 0.2);
    if (p > dens || nearRoad(x, y, 1.6, 0) || insideBuilding(x, y)) continue;
    T.push({ x, y, r: 1.7 + hash2(ix, iy + 5) * 1.5, h: 5 + hash2(ix + 3, iy) * 3.5, v: hash2(ix - 9, iy + 9) });
  }
  /* 가로수: 넓은 길 양쪽 */
  query(IX.r, M.roads, x0, y0, x0 + CELL, y0 + CELL, tmpR);
  for (const r of tmpR.slice()) {
    if (r.c < 3 || r.u || r.b) continue;
    const P = r.p; let acc = 4;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const dx = P[i + 2] - P[i], dy = P[i + 3] - P[i + 1], len = Math.hypot(dx, dy); if (!len) continue;
      for (; acc < len; acc += 9) for (const s of [-1, 1]) {
        const x = P[i] + dx * acc / len - dy / len * s * (r.w / 2 + 1.7), y = P[i + 1] + dy * acc / len + dx / len * s * (r.w / 2 + 1.7);
        if (x < x0 || x >= x0 + CELL || y < y0 || y >= y0 + CELL) continue;
        if (nearRoad(x, y, 0.8, 1) || insideBuilding(x, y)) continue;
        T.push({ x, y, r: 1.6, h: 5.5, v: hash2(Math.round(x), Math.round(y)), st: 1 });
      }
      acc -= len;
    }
  }
  return T;
}

/* ---------- 플레이어 ---------- */
const pl = { x: 0, y: 0, dir: 1, step: 0, moving: false, run: false, at: 0, atD: 0.3, atP: null, atW: '' };
let TIP = null;
function findSpawn() {
  const tip = TIP || M.blds[0];
  let best = null, bd = 1e9;
  for (const r of M.roads) { if (r.c < 1) continue; for (let i = 0; i < r.p.length; i += 2) { const d = Math.hypot(r.p[i] - tip.cx, r.p[i + 1] - tip.cy); if (d < bd && !insideBuilding(r.p[i], r.p[i + 1])) { bd = d; best = [r.p[i], r.p[i + 1]]; } } }
  pl.x = best[0]; pl.y = best[1];
  if (TIP) {                                              // 길이 아니라 건물 현관 앞에 세운다: 그 길에서 가장 가까운 외벽 바로 바깥
    const P = TIP.p; let q = null, qd = 1e9;
    for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length, ax = P[i], ay = P[i + 1], bx = P[j], by = P[j + 1], l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = clamp(((best[0] - ax) * (bx - ax) + (best[1] - ay) * (by - ay)) / l2, 0, 1), cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, d = Math.hypot(best[0] - cx, best[1] - cy); if (d < qd) { qd = d; q = [cx, cy]; } }
    if (q && qd > 2.2) { const nx = (best[0] - q[0]) / qd, ny = (best[1] - q[1]) / qd, sx = q[0] + nx * 2.2, sy = q[1] + ny * 2.2; if (!insideBuilding(sx, sy)) { pl.x = sx; pl.y = sy; } }
  }
}
function inWater(x, y) {
  query(IX.l, M.lines, x - 1, y - 1, x + 1, y + 1, tmpA);
  for (const l of tmpA) if (l.k === 'water' && distLine(x, y, l.p) < l.w / 2) return true;
  query(IX.a, M.areas, x - 1, y - 1, x + 1, y + 1, tmpA);
  for (const a of tmpA) if (a.k === 'water' && inPoly(x, y, a.p)) return true;
  return false;
}
const cp = [0, 0];
function blocked(x, y) { return !inPoly(x, y, M.ext) || (inWater(x, y) && !nearRoad(x, y, 0.6, 0)); }
function movePlayer(dx, dy) {
  const R = 0.38;
  let nx = pl.x + dx, ny = pl.y + dy;
  if (blocked(nx, ny)) { if (!blocked(nx, pl.y)) ny = pl.y; else if (!blocked(pl.x, ny)) nx = pl.x; else return; }
  query(IX.b, M.blds, nx - 2, ny - 2, nx + 2, ny + 2, tmpB);
  for (let pass = 0; pass < 2; pass++) for (const b of tmpB) {
    const P = b.p, n = P.length;
    if (nx < b.bb[0] - R || nx > b.bb[2] + R || ny < b.bb[1] - R || ny > b.bb[3] + R) continue;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, d = distSeg(nx, ny, P[i], P[i + 1], P[j], P[j + 1], cp);
      if (d < R && d > 1e-6) { nx = cp[0] + (nx - cp[0]) / d * R; ny = cp[1] + (ny - cp[1]) / d * R; }
    }
    if (inPoly(nx, ny, P)) { nx = pl.x; ny = pl.y; }
  }
  for (const o of vehNear(nx, ny, 4, tmpV)) if (vehHit(o, nx, ny, 0.3)) { nx = cp[0]; ny = cp[1]; }
  pl.x = nx; pl.y = ny;
}

/* ---------- 입력 ---------- */
const keys = {}; let joy = null, jx = 0, jy = 0, flat = false, started = false, mapOpen = false;
const touches = new Map(); let pinch = 0;
const STK = [104, 88, 112, 40];                       // 스틱: 왼쪽에서, 아래에서, 잡히는 반지름, 손잡이가 움직이는 폭
function stickSet(dx, dy) { const m = Math.hypot(dx, dy), mx = STK[3]; if (m < 7) { jx = jy = 0; return; } const k = Math.min(m, mx) / m; jx = dx * k / mx; jy = dy * k / mx; }
window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (e.code === 'KeyM' && started && !fading) { if (!phoneOpen()) togglePhone(); openApp('map'); } });
window.addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); touches.set(e.pointerId, [PX(e), PY(e)]);
  if (touches.size === 2) { joy = null; jx = jy = 0; const t = [...touches.values()]; pinch = Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]); }
  else if (!joy) { const bx = STK[0], by = H - STK[1], dx = PX(e) - bx, dy = PY(e) - by; if (Math.hypot(dx, dy) <= STK[2]) { joy = { id: e.pointerId, x: bx, y: by }; stickSet(dx, dy); } }   // 스틱 둘레에서 시작한 손가락만 스틱을 잡는다
});
window.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [PX(e), PY(e)]);
  if (touches.size === 2 && pinch) { const t = [...touches.values()], d = Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]); if (d > pinch * 1.18) { zoom(1); pinch = d; } else if (d < pinch / 1.18) { zoom(-1); pinch = d; } return; }
  if (!joy || e.pointerId !== joy.id) return;
  stickSet(PX(e) - joy.x, PY(e) - joy.y);
});
const up = e => { touches.delete(e.pointerId); pinch = 0; if (joy && e.pointerId === joy.id) { joy = null; jx = jy = 0; } };
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
function zoom(s) { zi = clamp(zi + s, 0, ZS.length - 1); zoomTo = ZS[zi] / D; }
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
/* 손가락 하나가 스틱에 있으면 폰은 둘째 손가락에 'click'을 안 보낸다. 그래서 화면 단추는 누르는 순간(pointerdown)에 듣는다 */
let ghostId = -1, ghostT = 0;
function press(el, fn) {
  let t = -1e9;
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); t = performance.now(); ghostId = e.pointerId; fn(e); });
  el.addEventListener('click', e => { if (performance.now() - t < 900) return; fn(e); });      // 키보드나 보조 기기로 누른 경우
}
window.addEventListener('pointerup', e => { if (e.pointerId === ghostId) { ghostId = -1; ghostT = performance.now() + 120; } }, true);
window.addEventListener('click', e => { if (performance.now() < ghostT) { ghostT = 0; if (!e.target.closest || !e.target.closest('.rb,.tb')) { e.stopPropagation(); e.preventDefault(); } } }, true);   // 단추를 눌러 뜬 창이 같은 손가락의 뒤따르는 click을 먹지 않게
press($('run'), () => {
  if (RIDE) return horn();
  pl.run = !pl.run; $('run').className = pl.run ? 'rb on' : 'rb';
  if (pl.run && started && !runOk()) toast(wearing('slippers') ? '슬리퍼 신고는 못 뛴다. 가방에서 다른 신발로 갈아 신자.' : '기력이 바닥이라 못 뛴다. 좀 쉬거나 자야 한다.', 2600);
});
$('look').addEventListener('click', () => { flat = !flat; $('look').className = flat ? 'tb on' : 'tb'; });
$('mapb').addEventListener('click', () => { sfx('ui'); if (!phoneOpen()) togglePhone(); openApp('map'); });
$('mapx').addEventListener('click', () => toggleMap());

/* ---------- 화면 좌표 ---------- */
let camX = 0, camY = 0, OX = 0, OY = 0;
const SX = (x, y) => (x - y) * Z + OX, SY = (x, y) => (x + y) * Z * 0.5 + OY;
function ground() { g.setTransform(Z * D, 0.5 * Z * D, -Z * D, 0.5 * Z * D, OX * D + PAD, OY * D + PAD); }
function screen() { g.setTransform(D, 0, 0, D, PAD, PAD); }
/* 부드러운 이동: 그림은 점 단위로 그리되, 점보다 작은 나머지만큼 그림판째 밀어서 보여 준다 */
let FX = 0, FY = 0, fxs = '', NOFX = /[?&]nofx=1/.test(location.search);
function aimCam() {
  camX = pl.x; camY = pl.y;
  const vx = (camX - camY) * Z * D, vy = (camX + camY) * Z * 0.5 * D, rx = Math.round(vx), ry = Math.round(vy), q = UD || 1;
  OX = (Math.round(W / 2 * D) - rx) / D; OY = (Math.round(H * 0.56 * D) - ry) / D;
  FX = NOFX ? 0 : Math.round((rx - vx) / D * q) / q; FY = NOFX ? 0 : Math.round((ry - vy) / D * q) / q;
  const t = 'translate3d(' + FX + 'px,' + FY + 'px,0)'; if (t !== fxs) { fxs = t; cv.style.transform = t; }
}
function uWorld() { u.setTransform(UD, 0, 0, UD, FX * UD, FY * UD); }   // 선명한 겹에서 땅에 붙는 것
function uFixed() { u.setTransform(UD, 0, 0, UD, 0, 0); }               // 화면에 붙는 것
function path(P, close) { g.moveTo(P[0], P[1]); for (let i = 2; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]); if (close) g.closePath(); }
function pathCut(P, t0, t1) {                           // 길 양 끝을 t0, t1미터씩 잘라낸 선(교차로 안에는 차선을 안 긋는다)
  let d = 0, on = false; const n = P.length;
  for (let i = 2; i < n; i += 2) { const ax = P[i - 2], ay = P[i - 1], bx = P[i], by = P[i + 1], l = Math.hypot(bx - ax, by - ay) || 1e-6, a = Math.max(t0, d), b = Math.min(t1, d + l);
    if (b > a) { const fa = (a - d) / l, fb = (b - d) / l; if (!on) { g.moveTo(ax + (bx - ax) * fa, ay + (by - ay) * fa); on = true; } g.lineTo(ax + (bx - ax) * fb, ay + (by - ay) * fb); }
    d += l; }
}
function zebra(P, end, dist, w) {                       // 횡단보도: 길 끝에서 dist만큼 들어온 자리에 가로질러 그린다
  const n = P.length; let d = 0, i = end ? n - 2 : 2, st = end ? -2 : 2;
  for (; end ? i >= 2 : i < n; i += st) { const ax = P[i - st], ay = P[i - st + 1], bx = P[i], by = P[i + 1], l = Math.hypot(bx - ax, by - ay) || 1e-6; if (d + l >= dist) { const f = (dist - d) / l, x = ax + (bx - ax) * f, y = ay + (by - ay) * f; g.save(); g.translate(x, y); g.rotate(Math.atan2(by - ay, bx - ax)); for (let o = -w / 2 + 0.5; o < w / 2 - 0.7; o += 1.0) g.fillRect(0, o, 3.2, 0.5); g.restore(); return; } d += l; }
}

const AREA = { farm: '#c9c7a4', res: '#cdc9be', ind: '#c3c2c0', com: '#cbc5ba', dirt: '#bfb49c', campus: '#cfcbbd', grass: '#a9b98a', forest: '#93a878', parking: '#a7a8a8', plaza: '#c8c1b1', pitch: '#7fa98a', play: '#c9b98f', plat: '#b3b3ae', water: '#8fb0bf' };
const ROADCOL = ['#bcb7a9', '#96989b', '#84878c', '#7c7f85', '#777a80'];

/* 창문 무늬: 1m = 8px, 한 칸은 가로 3.2m × 세로 한 층 */
const pats = {};
function mkPat(kind) {
  const fh = (FLOOR[kind] || 3) * 8, c = document.createElement('canvas'); c.width = 26; c.height = fh; const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(0, 0, 26, 1);
  if (kind === 'apt') { x.fillStyle = 'rgba(52,66,80,.62)'; x.fillRect(3, 7, 20, 11); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(3, 6, 20, 1); x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(12, 7, 1, 11); }
  else if (kind === 'villa') { x.fillStyle = 'rgba(48,58,70,.6)'; x.fillRect(6, 8, 9, 9); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(6, 17, 9, 1); x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(20, 3, 1, fh - 3); }
  else if (kind === 'ind') { x.fillStyle = 'rgba(0,0,0,.07)'; for (let y = 9; y < fh; y += 9) x.fillRect(0, y, 26, 1); x.fillRect(25, 0, 1, fh); }
  else if (kind === 'shed' || kind === 'station') { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(25, 0, 1, fh); }
  else if (kind === 'ubrick' || kind === 'ugym') {      // 벽돌 줄눈, 창 밑 흰 띠, 청록 유리
    x.fillStyle = 'rgba(40,14,8,.16)'; for (let y = 1; y < fh; y += 2) x.fillRect(0, y, 26, 1); x.fillStyle = 'rgba(255,225,205,.10)'; for (let y = 0; y < fh; y += 4) { x.fillRect(3, y, 1, 1); x.fillRect(11, y, 1, 1); x.fillRect(19, y, 1, 1); x.fillRect(7, y + 2, 1, 1); x.fillRect(15, y + 2, 1, 1); x.fillRect(23, y + 2, 1, 1); }
    if (kind === 'ugym') { x.fillStyle = 'rgba(205,210,212,.95)'; x.fillRect(0, 0, 26, 13); x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(0, 6, 26, 1); x.fillRect(12, 0, 1, 13); x.fillStyle = 'rgba(70,160,152,.85)'; x.fillRect(2, 2, 22, 3); }
    else { x.fillStyle = 'rgba(232,225,210,.96)'; x.fillRect(0, 17, 26, 3); x.fillStyle = 'rgba(60,150,142,.92)'; x.fillRect(4, 7, 18, 10); x.fillStyle = 'rgba(150,222,212,.55)'; x.fillRect(4, 7, 18, 2); x.fillStyle = 'rgba(232,225,210,.9)'; x.fillRect(12, 7, 2, 10); x.fillStyle = 'rgba(30,10,6,.25)'; x.fillRect(4, 6, 18, 1); } }
  else if (kind === 'uadm') {                           // 행정동: 청록 유리벽에 흰 창틀, 아래는 벽돌
    x.fillStyle = 'rgba(64,168,158,.94)'; x.fillRect(0, 0, 26, 19); x.fillStyle = 'rgba(160,228,218,.45)'; x.fillRect(0, 0, 26, 5); x.fillStyle = 'rgba(238,236,228,.95)'; x.fillRect(0, 19, 26, 3); x.fillRect(12, 0, 1, 19); x.fillRect(25, 0, 1, 19); x.fillRect(0, 9, 26, 1); x.fillStyle = 'rgba(40,14,8,.16)'; x.fillRect(0, 22, 26, 1); }
  else if (kind === 'utip') {                           // 생활관: 살구색 타일 벽에 작은 창이 줄지어 있다(항공사진 기준)
    x.fillStyle = 'rgba(255,238,226,.28)'; x.fillRect(0, 3, 26, 1); x.fillStyle = 'rgba(90,40,24,.10)'; x.fillRect(12, 0, 1, fh); x.fillRect(25, 0, 1, fh);
    for (const wx of [3, 15]) { x.fillStyle = 'rgba(250,240,232,.75)'; x.fillRect(wx - 1, 7, 9, 12); x.fillStyle = 'rgba(46,62,84,.92)'; x.fillRect(wx, 8, 7, 10); x.fillStyle = 'rgba(150,190,215,.5)'; x.fillRect(wx, 14, 7, 4); x.fillStyle = 'rgba(250,240,232,.7)'; x.fillRect(wx + 3, 8, 1, 10); } }
  else if (kind === 'umod') {                           // 종합교육관·비즈니스센터: 폭이 제각각인 파란 유리와 흰 판이 세로로 늘어선다
    for (const [a, w2, c] of [[0, 3, 'rgba(244,244,240,.96)'], [3, 5, 'rgba(58,104,150,.92)'], [8, 2, 'rgba(244,244,240,.96)'], [10, 3, 'rgba(34,62,100,.92)'], [13, 5, 'rgba(244,244,240,.96)'], [18, 3, 'rgba(70,128,176,.92)'], [21, 1, 'rgba(244,244,240,.96)'], [22, 4, 'rgba(52,96,140,.92)']]) { x.fillStyle = c; x.fillRect(a, 2, w2, fh - 2); }
    x.fillStyle = 'rgba(150,200,232,.3)'; x.fillRect(0, 16, 26, 5); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 0, 26, 2); }
  else if (kind === 'ugl') {                            // 유리 커튼월
    x.fillStyle = 'rgba(16,36,48,.34)'; x.fillRect(0, 0, 26, 3); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 13, 26, 8); x.fillStyle = 'rgba(236,242,242,.6)'; x.fillRect(0, 0, 1, fh); x.fillRect(13, 0, 1, fh); }
  else if (kind === 'ulouv') {                          // 흰 가로 루버
    x.fillStyle = 'rgba(242,243,240,.94)'; for (let y = 2; y < fh; y += 6) x.fillRect(0, y, 26, 3); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(25, 0, 1, fh); }
  else if (kind === 'ctile') {                          // 상가 타일 벽
    x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(0, 8, 26, 1); x.fillRect(0, 16, 26, 1); x.fillRect(12, 0, 1, fh); x.fillRect(25, 0, 1, fh); }
  else if (kind.slice(0, 2) === 'cw') {                 // 상가 윗층 띠창: 한 층 높이 타일에 창 줄만 그려 두고 벽 전체를 한 번에 채운다
    x.clearRect(0, 0, 26, fh); x.fillStyle = BGL[+kind[2]]; x.fillRect(0, 11, 26, 11); x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(0, 18, 26, 3); x.fillStyle = 'rgba(236,236,230,.55)'; x.fillRect(0, 11, 1, 11); x.fillRect(13, 11, 1, 11); }
  else if (kind === 'plain') { x.fillStyle = 'rgba(0,0,0,.04)'; x.fillRect(25, 0, 1, fh); }
  else { x.fillStyle = 'rgba(46,60,76,.6)'; x.fillRect(2, 6, 22, 12); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(2, 6, 22, 1); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(9, 6, 1, 12); x.fillRect(17, 6, 1, 12); }
  return g.createPattern(c, 'repeat');
}

let grain = null, paver = null;
function mkPaver() {                                    // 붉은 보도블록: 8px = 1m
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  for (let r = 0; r < 4; r++) for (let q = 0; q < 3; q++) { const v = hash2(r * 5 + q, 31); x.fillStyle = v < 0.33 ? 'rgba(120,60,40,.10)' : v < 0.66 ? 'rgba(255,220,190,.08)' : 'rgba(0,0,0,0)'; x.fillRect(((q * 8 + (r & 1 ? 4 : 0)) % 16), r * 4, 8, 4); }
  x.fillStyle = 'rgba(70,36,24,.15)'; for (let r = 0; r < 4; r++) { x.fillRect(0, r * 4, 16, 1); x.fillRect((r & 1 ? 4 : 0), r * 4, 1, 4); x.fillRect((r & 1 ? 12 : 8), r * 4, 1, 4); }
  const p = g.createPattern(c, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(0.0625)); return p;
}
function mkGrain() {                                    // 바닥 얼룩: 4px = 1m, 격자 좌표에 붙어서 같이 기울어진다
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
  for (let i = 0; i < 520; i++) { const v = hash2(i, 77); x.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + (0.05 + hash2(i, 5) * 0.09) + ')' : 'rgba(30,34,40,' + (0.04 + hash2(i, 9) * 0.08) + ')'; x.fillRect(Math.floor(hash2(i, 1) * 96), Math.floor(hash2(i, 2) * 96), 1 + Math.floor(hash2(i, 3) * 3), 1 + Math.floor(hash2(i, 4) * 2)); }
  const p = g.createPattern(c, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(0.25)); return p;
}
/* 벽 그림 모아 두기: 창·문·간판을 벽마다 작은 그림으로 한 번 그려 두고, 매 장에는 그 그림 한 장만 기울여 붙인다.
   글자는 선명한 겹에 따로 쓰니까 벽 좌표로 적어 둔다: [x, 너비, y, 높이, 글, 판 색, 세로쓰기, 가까이서만] */
const WT = [], WCL = [], WCMAX = 6e6, WCOFF = /[?&]wlive=1/.test(location.search); let WCP = 0, wcMs = 0, wcTick = 0;
function wcDrop(e) { const i = WCL.indexOf(e); if (i >= 0) WCL.splice(i, 1); WCP -= e.px; e.c.width = e.c.height = 0; if (e.w._c === e) e.w._c = null; }
function wallGet(b, w, P, L8, hm, lv) {
  const h8 = hm * 8, big = L8 * h8, q = Z * D >= 9 && big < 70000 ? 2 : 1, sig = lv + (b.closed ? 4 : 0) + q * 8 + Math.round(h8) * 32;
  let e = w._c; if (e && e.sig === sig) { e.tick = wcTick; return e; }
  if (wcMs > 5 || L8 < 4 || h8 < 4 || big > 600000) return null;      // 한 장에 5ms어치만 새로 그린다
  const t0 = performance.now(); if (e) wcDrop(e);
  const cw = Math.ceil(L8 * q), ch = Math.ceil(h8 * q), c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.setTransform(q, 0, 0, -q, 0, ch);
  const sv = g; g = x; WT.length = 0; try { wallArt(b, w, P, L8, hm, lv, 1); } finally { g = sv; }
  e = w._c = { c, t: WT.slice(), sig, q, px: cw * ch, w, tick: wcTick }; WCL.push(e); WCP += e.px;
  if (WCP > WCMAX) { WCL.sort((p, r) => p.tick - r.tick); while (WCP > WCMAX * 0.8 && WCL.length && WCL[0].tick < wcTick) wcDrop(WCL[0]); }
  wcMs += performance.now() - t0; return e;
}
function wallArt(b, w, P, L8, hm, lv, alpha) {
  const lite = lv === 0, md = L8 / 2;
  g.fillStyle = pats[b.pk || b.k] || pats.comm; g.fillRect(0, 0, L8, hm * 8);
  if (b.closed) {                                   // 못 들어가는 상가: 셔터를 내리고 자물쇠를 건다
    g.fillStyle = '#8d9297'; g.fillRect(0, 1, L8, 23); if (!lite) { g.fillStyle = 'rgba(0,0,0,.17)'; for (let yy = 3; yy < 24; yy += 3) g.fillRect(0, yy, L8, 1);
    g.fillStyle = 'rgba(0,0,0,.28)'; for (let xx = 0; xx < L8; xx += 40) g.fillRect(xx, 1, 1, 23); g.fillStyle = '#d9b13b'; for (let xx = 18; xx < L8; xx += 40) g.fillRect(xx, 2, 4, 4); }
    g.fillStyle = '#6f7479'; g.fillRect(0, 24, L8, 5);
  } else if (b.fire && hm > 3) {                    // 소방서: 주황 차고 셔터가 줄지어 있고 그 위에 붉은 119 판
    g.fillStyle = '#d9d6cf'; g.fillRect(0, 0, L8, 30); for (let xx = 6; xx + 30 <= L8 - 4; xx += 36) { g.fillStyle = '#e8892e'; g.fillRect(xx, 0, 30, 26); if (!lite) { g.fillStyle = 'rgba(120,60,10,.28)'; for (let yy = 4; yy < 26; yy += 5) g.fillRect(xx, yy, 30, 1); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(xx + 9, 15, 12, 5); } }
  } else if ((b.k === 'comm' || b.shops) && hm > 3) { // 가게: 유리 전면, 문, 차양, 업종 색 간판 띠
    const sh = b.shops ? bshops(b) : null;
    g.fillStyle = 'rgba(38,48,60,.8)'; g.fillRect(0, 1, L8, 20); g.fillStyle = 'rgba(160,200,215,.33)'; g.fillRect(0, 11, L8, 9); if (!lite) { g.fillStyle = 'rgba(232,232,226,.75)'; for (let xx = 0; xx < L8; xx += 16) g.fillRect(xx, 1, 1, 20); }
    const n1 = sh && sh.length ? Math.min(sh.length, 5) : 0, nseg = Math.max(1, Math.min(n1 || 99, Math.floor(L8 / 46) || 1)), sw = L8 / nseg, wi = w.i >> 1;
    const board = (xx, bw, y0, hh, s, col) => {            // 간판 한 장: 테두리 있는 판. 글자는 선명한 겹에서 벽 기울기대로 쓴다
      if (lite) { g.fillStyle = col; g.fillRect(xx, y0 - 1, bw, hh + 2); return; }
      g.fillStyle = shade(col, 0.62); g.fillRect(xx, y0 - 1, bw, hh + 2); g.fillStyle = col; g.fillRect(xx + 1, y0, bw - 2, hh); g.fillStyle = shade(col, 1.16); g.fillRect(xx + 1, y0 + hh - 1, bw - 2, 1);
      if (s && s.n) WT.push([xx + 1, bw - 2, y0, hh, s.n, col, 0, 0]);
    };
    for (let k = 0; k < nseg; k++) { const xx = k * sw, s = n1 ? sh[(k + wi) % n1] : null, col = s ? SHOP[s.s][1] : b.sign, dx = Math.round(xx + sw / 2 - 4.5);
      board(xx + 1, sw - 2, 21, 11, s, col);
      if (lite) { g.fillStyle = 'rgba(20,24,30,.85)'; g.fillRect(dx, 1, 9, 16); continue; }
      g.fillStyle = 'rgba(20,24,30,.85)'; g.fillRect(dx, 1, 9, 16); g.fillStyle = 'rgba(200,225,235,.5)'; g.fillRect(dx + 1, 2, 7, 14); g.fillStyle = '#d9d6cf'; g.fillRect(dx + 4, 8, 1, 3); }
    if (sh && sh.length > 5 && hm > 6.6 && !b.zc) { const up = sh.slice(5, 9), n2 = Math.max(1, Math.min(up.length, Math.floor(L8 / 40) || 1)), sw2 = L8 / n2; for (let k = 0; k < n2; k++) { const s = up[(k + wi) % up.length]; board(k * sw2 + 3, sw2 - 6, 46, 8, s, SHOP[s.s][1]); } }   // 2층 가게 간판
  } else if (b.k === 'villa') {
    if (b.rnd > 0.45) { g.fillStyle = 'rgba(30,34,40,.55)'; g.fillRect(4, 0, L8 - 8, 19); }
    g.fillStyle = '#4a3f38'; g.fillRect(md - 6, 0, 12, 18); g.fillStyle = 'rgba(200,225,235,.42)'; g.fillRect(md - 4, 8, 8, 8); g.fillStyle = shade(b.sign, 0.85); g.fillRect(md - 9, 18, 18, 3); g.fillStyle = 'rgba(120,120,112,.7)'; g.fillRect(7, 0, 1, hm * 8); g.fillRect(7, 20, 6, 1);
  } else if (b.k === 'apt') {
    g.fillStyle = shade(b.sign, 0.9); g.globalAlpha = alpha * 0.5; g.fillRect(0, hm * 8 - 10, L8, 10); g.globalAlpha = alpha;
    g.fillStyle = 'rgba(38,48,60,.82)'; g.fillRect(md - 11, 0, 22, 19); g.fillStyle = 'rgba(200,225,235,.4)'; g.fillRect(md - 9, 1, 8, 16); g.fillRect(md + 1, 1, 8, 16); g.fillStyle = shade(b.sign, 0.8); g.fillRect(md - 15, 19, 30, 4);
  } else if (b.k === 'ind' || b.k === 'shed') {
    g.fillStyle = '#7f868c'; g.fillRect(md - 18, 0, 36, 30); g.fillStyle = 'rgba(0,0,0,.16)'; for (let yy = 3; yy < 30; yy += 4) g.fillRect(md - 18, yy, 36, 1); g.fillStyle = '#3d6fb0'; g.fillRect(0, Math.max(34, hm * 8 - 8), L8, 3); g.fillStyle = '#4a4f55'; g.fillRect(md + 24, 0, 9, 17);
  }
  if (b.zc && hm > 5) barUp(b, w, L8, hm, lv);
  else if (b.pod) {                                 // 저층부: 1층은 유리, 그 위는 띠창
    const ph = Math.min(b.pod, Math.round(hm / 3)) * 24; g.fillStyle = shade(b.wall, 1.12); g.fillRect(0, 0, L8, ph); g.fillStyle = 'rgba(40,74,92,.88)'; g.fillRect(0, 1, L8, 19); for (let f = 1; f * 24 < ph; f++) g.fillRect(0, f * 24 + 7, L8, 12);
    if (!lite) { g.fillStyle = 'rgba(150,215,225,.28)'; g.fillRect(0, 11, L8, 9); for (let f = 1; f * 24 < ph; f++) g.fillRect(0, f * 24 + 14, L8, 5); g.fillStyle = 'rgba(244,240,232,.8)'; for (let xx = 0; xx < L8; xx += 16) g.fillRect(xx, 1, 1, ph - 6); }
    g.fillStyle = shade(b.wall, 0.78); g.fillRect(0, ph - 2, L8, 2);
  } else if (b.st === 1) {                          // 역 아래층: 기둥 사이로 뚫린 고가 밑, 그 위에 대합실 유리와 파란 띠
    g.fillStyle = 'rgba(28,34,42,.6)'; for (let xx = 8; xx + 32 < L8; xx += 44) g.fillRect(xx, 0, 32, 22); g.fillStyle = 'rgba(64,124,172,.88)'; g.fillRect(4, 28, L8 - 8, 16);
    if (!lite) { g.fillStyle = 'rgba(160,212,236,.4)'; g.fillRect(4, 37, L8 - 8, 7); g.fillStyle = 'rgba(240,242,240,.75)'; for (let xx = 4; xx < L8 - 4; xx += 11) g.fillRect(xx, 28, 1, 16); }
    g.fillStyle = '#1f4fa0'; g.fillRect(0, 46, L8, 4);
  } else if (b.st === 2) {                          // 승강장: 유리벽에 붉은 철골 기둥
    g.fillStyle = 'rgba(214,236,242,.5)'; g.fillRect(0, 5, L8, hm * 8 - 7); g.fillStyle = '#2f8fd0'; g.fillRect(0, 0, L8, 5); g.fillStyle = '#d5584a'; g.fillRect(0, hm * 8 - 3, L8, 3); for (let xx = 6; xx < L8; xx += lite ? 48 : 24) g.fillRect(xx, 5, 3, hm * 8 - 6);
  } else if (b.pk === 'ubrick' && !lite && hr(b.i * 3 + (w.i >> 1), 5) < 0.42) {   // 담쟁이
    const hb = b.i * 17 + (w.i >> 1) * 5, nb = 1 + (L8 / 90 | 0);
    for (let q = 0; q < nb; q++) { const cx = (0.12 + hr(hb + q, 6) * 0.76) * L8, wd = 22 + hr(hb + q, 7) * 30, ht = hm * 8 * (0.35 + hr(hb + q, 8) * 0.5);
      g.fillStyle = '#44703c'; g.fillRect(cx - wd / 2, 0, wd, ht * 0.7); g.fillRect(cx - wd * 0.3, ht * 0.7, wd * 0.6, ht * 0.3);
      g.fillStyle = '#5a8c48'; for (let t = 0; t < 7; t++) g.fillRect(cx - wd / 2 + hr(hb + q * 9 + t, 9) * (wd - 6), hr(hb + q * 9 + t, 10) * ht * 0.82, 6, 5); } }
  if (b.sg && L8 >= (b.sg.min || 60)) {              // 판 하나에 글자
    const bw = Math.min(L8 - 6, b.sg.w || 999), x0 = md - bw / 2, y0 = b.sg.y, hh = b.sg.h;
    g.fillStyle = shade(b.sg.col, 0.62); g.fillRect(x0 - 1, y0 - 1, bw + 2, hh + 2); g.fillStyle = b.sg.col; g.fillRect(x0, y0, bw, hh);
    if (!lite) WT.push([x0, bw, y0, hh, b.sg.t, b.sg.col, 0, 0]);
  }
}
function drawPrism(P, hz, walls, alpha, b) {
  g.globalAlpha = alpha;
  const detail = b && Z >= 6 && alpha > 0.6, lite = Z < 10;   // 멀리 볼 때(화면에 건물이 많을 때)는 벽의 잔무늬를 빼고 굵은 것만 그린다
  for (const w of walls) {
    const ax = SX(P[2 * w.i], P[2 * w.i + 1]), ay = SY(P[2 * w.i], P[2 * w.i + 1]), bx = SX(P[2 * w.j], P[2 * w.j + 1]), by = SY(P[2 * w.j], P[2 * w.j + 1]);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(bx, by - hz); g.lineTo(ax, ay - hz); g.closePath();
    g.fillStyle = w.col; g.fill();
    if (detail) {
      const hm = hz / (HK * Z), L8 = w.len * 8, lv = Z < 10 ? 0 : Z < 14 ? 1 : 2;
      g.setTransform((bx - ax) / w.len * D / 8, (by - ay) / w.len * D / 8, 0, -HK * Z * D / 8, ax * D + PAD, ay * D + PAD);
      const e = WCOFF ? null : wallGet(b, w, P, L8, hm, lv); let T;   // 벽 그림은 한 번 그려 둔 것을 붙인다. 이번 장에 그려 둘 틈이 없으면 예전처럼 바로 그린다
      if (e) { g.transform(1 / e.q, 0, 0, -1 / e.q, 0, e.c.height / e.q); g.drawImage(e.c, 0, 0); T = e.t; }
      else { WT.length = 0; wallArt(b, w, P, L8, hm, lv, alpha); T = WT; }
      screen();
      if (T.length) { const eu = (bx - ax) / L8, ev = (by - ay) / L8, zk = HK * Z / 8;
        for (const q of T) { if (q[7] && lv < 2) continue; const m = q[0] + q[1] / 2, cx = ax + eu * m, cy = ay + ev * m - (q[2] + q[3] / 2) * zk; if (cx < -60 || cx > W + 60 || cy < -30 || cy > H + 30) continue; const f = m / L8;
          SGQ.push({ ax, ay, ex: eu, ey: ev, x0: q[0], sw: q[1], y0: q[2], hh: q[3], t: q[4], col: q[5], v: q[6], bi: curB, wx: P[2 * w.i] + (P[2 * w.j] - P[2 * w.i]) * f, wy: P[2 * w.i + 1] + (P[2 * w.j + 1] - P[2 * w.i + 1]) * f, z: (q[2] + q[3] / 2) / 8 + (b.zb || 0) }); } }
    }
    if (bare) continue;
    g.strokeStyle = 'rgba(20,24,30,.22)'; g.lineWidth = LW;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - hz); g.moveTo(bx, by); g.lineTo(bx, by - hz); g.stroke();
  }
}
const SGQ = []; let curB = 0;
/* 상가 윗층: 층마다 띠창을 두르고 창 밑에 그 층 가게 간판을 건다. 간판 글자는 그 층에 실제로 들어 있는 가게 이름(bten)이다 */
const BARC = ['#d6382c', '#e55a96', '#2c6cb8', '#f0bf2c', '#1f9a68', '#f3f0e6', '#23272c', '#e6712a', '#7a4f8a', '#b8232c', '#2aa3b8', '#f08a9a'], BARK = BARC.map(c => shade(c, 0.62));
const BGL = ['rgba(34,60,64,.84)', 'rgba(34,50,74,.84)', 'rgba(50,56,60,.82)', 'rgba(28,66,58,.82)'];
function barUp(b, w, L8, hm, lv) {
  const nf = Math.round(hm / 3), wi = w.i >> 1, hb = b.i * 31 + wi * 7, lite = lv === 0;
  const txt = (x0, sw, y0, hh, t, col, v) => WT.push([x0, sw, y0, hh, t, col, v | 0, 1]);
  g.fillStyle = pats['cw' + ((hr(b.i, 3) * BGL.length) | 0)]; g.fillRect(2, 24, L8 - 4, (nf - 1) * 24);
  for (let f = 2; f < nf; f++) {                        // 2층 창 밑은 1층 간판 자리라 3층부터
    const y = f * 24;
    const T = bten(b, f + 1), ns = clamp(Math.floor(L8 / 50), 1, 3), sw = (L8 - 4) / ns; if (!T.length) continue;
    for (let k = 0; k < ns; k++) {
      const hv = hr(hb + f * 5 + k, 21); if (hv < 0.2) continue;
      const ci = (hr(hb + f * 3 + k, 22) * BARC.length) | 0, col = BARC[ci], bw = sw * (0.7 + hv * 0.28) - 2, x0 = 2 + k * sw + (sw - bw) * hr(hb + k, 23 + f);
      if (lv < 2) { g.fillStyle = col; g.fillRect(x0, y, bw, 10); continue; }
      g.fillStyle = BARK[ci]; g.fillRect(x0, y, bw, 10); g.fillStyle = col; g.fillRect(x0 + 1, y + 1, bw - 2, 8);
      if (T.length) txt(x0 + 1, bw - 2, y + 1, 8, T[(k + wi + f) % T.length], col);
    }
  }
  if (L8 >= 70 && nf >= 4 && hr(hb, 31) < 0.8) {       // 벽에 붙은 세로 간판
    const ci = (hr(hb, 33) * BARC.length) | 0, col = BARC[ci], x0 = hr(hb, 32) < 0.5 ? 4 : L8 - 15, y0 = 36, hh = Math.min(nf, 5) * 24 - 4 - y0, T = bten(b, 2), t = T[0] || bten(b, 3)[0];
    g.fillStyle = shade(col, 0.62); g.fillRect(x0 - 1, y0 - 1, 13, hh + 2); g.fillStyle = col; g.fillRect(x0, y0, 11, hh);
    if (lv === 2 && t) txt(x0, 11, y0, hh, t, col, 1);
  }
}
function signHidden(s) {                                // 간판 앞을 다른 건물이 가리는지: 그 건물을 높이별로 밀어 보며 겹치는지 본다
  const gx = s.wx - s.z * HK, gy = s.wy - s.z * HK, uu = gx - gy;
  for (let j = s.bi + 1; j < vB.length; j++) { const B = vB[j]; if (uu < B.u0 - 0.5 || uu > B.u1 + 0.5 || B.d1 <= s.wx + s.wy) continue; const hB = B.fa < 0.9 ? 1.1 : flat ? Math.min(B.h, 4) : B.h; for (let t = 0; t <= 4; t++) { const z = hB * t / 4 * HK; if (inPoly(gx + z, gy + z, B.p)) return true; } }
  return false;
}
function drawSigns() {                                  // 간판 글자: 벽이 기운 만큼 글자도 기울여 판 위에 쓴다
  if (!SGQ.length) return; const ta = PWH ? 1 - SKY.dark * 0.15 : 1 - SKY.dark * 0.85; u.globalAlpha = ta; const psx = SX(pl.x, pl.y), psy = SY(pl.x, pl.y), pd = pl.x + pl.y, tb0 = u.textBaseline; u.textAlign = 'center'; u.textBaseline = 'middle';
  for (const s of SGQ) {
    let ex = s.ex, ey = s.ey, ox = s.ax + ex * s.x0, oy = s.ay + ey * s.x0; const L = Math.hypot(ex, ey), wpx = s.sw * L, hpx = s.hh / 8 * HK * Z; if (s.v ? wpx < 9 || hpx < 30 : wpx < 30 || hpx < 9) continue;
    if (ex < 0) { ox += ex * s.sw; oy += ey * s.sw; ex = -ex; ey = -ey; }
    oy -= (s.y0 + s.hh / 2) / 8 * HK * Z; const cx = ox + ex * s.sw / 2, cy = oy + ey * s.sw / 2; if (cx < -80 || cx > W + 80 || cy < -30 || cy > H + 30) continue;
    if (pd > s.wx + s.wy && Math.abs(cx - psx) < wpx / 2 + 14 && cy > psy - 2 * HK * Z - hpx && cy < psy + hpx) continue;   // 사람이 그 앞에 서 있으면 글자가 사람 위에 겹치니 뺀다
    if (signHidden(s)) continue;
    const c = hex(s.col), light = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 150;
    if (s.v) {                                            // 세로 간판은 한 글자씩 내려 쓴다
      const n = s.t.length, f2 = Math.min(wpx * 0.92, hpx / n * 0.9, 20); if (f2 < 6.5) continue; u.font = '800 ' + f2.toFixed(1) + 'px Pretendard, sans-serif';
      u.setTransform(UD * ex / L, UD * ey / L, 0, UD, UD * (ox + FX), UD * (oy + FY)); u.fillStyle = light ? '#22262b' : '#fff';
      for (let i = 0; i < n; i++) u.fillText(s.t[i], wpx / 2, (i - (n - 1) / 2) * f2 * 1.06); continue; }
    let fs = Math.min(21, hpx * 0.62); u.font = '800 ' + fs.toFixed(1) + 'px Pretendard, sans-serif'; const tw = u.measureText(s.t).width; if (tw > wpx - 8) { fs *= (wpx - 8) / tw; if (fs < 7.5) continue; u.font = '800 ' + fs.toFixed(1) + 'px Pretendard, sans-serif'; }
    u.setTransform(UD * ex / L, UD * ey / L, 0, UD, UD * (ox + FX), UD * (oy + FY));
    if (fs >= 11) { u.fillStyle = light ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.4)'; u.fillText(s.t, wpx / 2 + 0.8, 1.2); } u.fillStyle = light ? '#22262b' : '#fff'; u.fillText(s.t, wpx / 2, 0.4);
  }
  uWorld(); u.textBaseline = tb0; u.globalAlpha = 1;
}
function roofPath(P, hz) { g.beginPath(); g.moveTo(SX(P[0], P[1]), SY(P[0], P[1]) - hz); for (let i = 2; i < P.length; i += 2) g.lineTo(SX(P[i], P[i + 1]), SY(P[i], P[i + 1]) - hz); g.closePath(); }
const BOXW = [{ i: 1, j: 2, len: 5, col: '' }, { i: 2, j: 3, len: 4, col: '' }];
function drawBuilding(b) {
  const P = b.p, hm = flat ? Math.min(b.h, 4) : b.h, a = clamp((b.fa - 0.22) / 0.78, 0, 1), cut = a < 0.97, hz = (cut ? Math.min(hm, 1.1 + (hm - 1.1) * a * a) : hm) * HK * Z;
  if (cut) {                                            // 사람을 가리는 건물은 허리 높이로 내려앉는다. 잘린 윗면은 어둡게 칠해서 빈 땅과 헷갈리지 않게
    drawPrism(P, hz, b.walls, 1, null); roofPath(P, hz); g.fillStyle = b.pk && b.pk !== 'utip' && b.pk !== 'umod' ? '#7d726b' : shade(b.wall, 0.6); g.fill();
    g.save(); g.clip(); g.strokeStyle = b.pk && b.pk !== 'utip' && b.pk !== 'umod' ? shade(b.wall, 1.05) : shade(b.wall, 0.78); g.lineWidth = Math.max(3, Z * 0.9); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(20,24,30,.6)'; g.lineWidth = LW; g.stroke(); g.globalAlpha = 1; return;
  }
  if (b.vol && !flat) { drawVols(b.vol, 0); g.globalAlpha = 1; return; }
  if (SKY.dark > 0.4 && !b.closed && (b.zc || b.shops || b.k === 'apt' || b.k === 'univ') && powerAt(b.cx, b.cy)) { let n = 0; for (let q = b.walls.length - 1; q >= 0 && n < 2; q--) { const w = b.walls[q]; if (w.len < 8) continue; n++; const ax = P[2 * w.i], ay = P[2 * w.i + 1], dx = P[2 * w.j] - ax, dy = P[2 * w.j + 1] - ay; lit(ax + dx / 2 + dy / w.len * 2.5, ay + dy / 2 - dx / w.len * 2.5, clamp(w.len * 0.5, 5, 10), '255,232,196', b.zc || b.shops ? 0.6 : 0.35); } }   // 전기가 들어오는 밤: 가게 앞이 환하다
  drawPrism(P, hz, b.walls, 1, b);
  roofPath(P, hz); g.fillStyle = b.roof; g.fill();
  if (Z >= 10) { g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = Math.max(2, Z * 0.7); g.stroke(); g.restore(); }
  g.strokeStyle = 'rgba(20,24,30,.38)'; g.lineWidth = LW; g.stroke();
  if (Z >= 10 && !flat) {
    if (b.box) {                                       // 옥탑 기계실
      const x = b.cx, y = b.cy, Q = [x - 2.5, y - 2, x + 2.5, y - 2, x + 2.5, y + 2, x - 2.5, y + 2];
      BOXW[0].col = shade(b.wall, 0.74); BOXW[1].col = shade(b.wall, 0.9);
      OY -= hz; drawPrism(Q, 2.6 * HK * Z, BOXW, 1, null); roofPath(Q, 2.6 * HK * Z); OY += hz;
      g.fillStyle = shade(b.roof, 1.06); g.fill(); g.strokeStyle = 'rgba(20,24,30,.3)'; g.stroke();
    } else if (b.tank) {                               // 옥상 물탱크
      const sx = SX(b.cx, b.cy), sy = SY(b.cx, b.cy) - hz, r = Z * 0.95;
      g.fillStyle = '#c9a63a'; g.fillRect(sx - r, sy - r * 1.5, r * 2, r * 1.5);
      g.beginPath(); g.ellipse(sx, sy, r, r * 0.5, 0, 0, 7); g.fill();
      g.fillStyle = '#e0c056'; g.beginPath(); g.ellipse(sx, sy - r * 1.5, r, r * 0.5, 0, 0, 7); g.fill();
    }
  }
  if (b.top && Z >= 6 && !flat) drawVols(b.top, hz);
  g.globalAlpha = 1;
}
/* ---------- 픽셀 스프라이트 ----------
   캐릭터는 상자로 짠 몸을 방향 8개 × 동작별로 미리 그려 둔다(3D를 찍어서 스프라이트로 쓰는 방식).
   한 점씩 광선을 쏴서 색을 정하므로 가장자리가 번지지 않는다. */
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const C = { pants: hex('#2b2f3a'), shoe: hex('#ebe8e1'), jacket: hex('#27406a'), sleeve: hex('#e6decd'), skin: hex('#e2b895'), hood: hex('#8d9299'), pack: hex('#3b4034'), hair: hex('#1d1b1c'), mask: hex('#f3f4f2'), eye: hex('#2a2420'), rib: hex('#1c2f50') };
let HAIR = 0;
const CZ = { pants: hex('#3a3d42'), shoe: hex('#8f8a80'), jacket: hex('#5d6658'), sleeve: hex('#9b988c'), skin: hex('#a3b39c'), hood: hex('#6f736f'), pack: hex('#3b4034'), hair: hex('#1d1b1c'), mask: hex('#a9584a'), eye: hex('#5a1512'), rib: hex('#4a5048') };
let CZV = null;                                         // 지금 그리는 감염자의 옷 색(종류마다 다르다)
const zc = o => { const c = Object.assign({}, CZ); for (const k in o) c[k] = hex(o[k]); if (o.jacket && !o.rib) c.rib = hex(shade(o.jacket, 0.8)); return c; };
/* 종류: sp 빠르기 배율, hp 체력, dmg 때리는 세기 배율, big 덩치, hold 맞아도 덜 굳는 정도, scream 보면 소리를 질러 둘레를 부른다 */
const ZK = {
  run: { sp: 1.6, hp: 70, C: zc({ jacket: '#b5332a', sleeve: '#b5332a', pants: '#22262b', shoe: '#e9e6df' }) },
  brute: { sp: 0.72, hp: 240, dmg: 1.8, big: 1.2, hold: 0.4, C: zc({ jacket: '#3a3f46', sleeve: '#a3b39c', pants: '#22262b', shoe: '#2b2f36' }) },
  scream: { sp: 1, hp: 80, scream: 1, C: zc({ jacket: '#b0607a', sleeve: '#b0607a', pants: '#5a6a8a', hair: '#4a3526' }) },
  guard: { sp: 1, C: zc({ jacket: '#26335a', sleeve: '#26335a', pants: '#1d2433', shoe: '#1d1b1c', hood: '#26335a' }) },
  fire: { sp: 0.85, dmg: 1.3, hold: 0.6, big: 1.08, C: zc({ jacket: '#b08a3a', sleeve: '#b08a3a', pants: '#8a6f2f', shoe: '#22262b', hood: '#c8473c' }) },
  nurse: { sp: 1, C: zc({ jacket: '#e9eef0', sleeve: '#e9eef0', pants: '#cfe0e4', shoe: '#f4f1e8', hair: '#2a211c' }) },
  prof: { sp: 0.9, C: zc({ jacket: '#6b6f78', sleeve: '#6b6f78', pants: '#4a4d55', shoe: '#3a2a20', hair: '#9a9ea3' }) },
  drunk: { sp: 0.6, C: zc({ jacket: '#e9e6df', sleeve: '#e9e6df', pants: '#3a3d42', shoe: '#3a2a20' }) },
  pcman: { sp: 1, C: zc({ jacket: '#22262b', sleeve: '#22262b', pants: '#5d6670', shoe: '#e9e6df', hood: '#22262b' }) },
  mech: { sp: 1, dmg: 1.2, C: zc({ jacket: '#3a5f8a', sleeve: '#3a5f8a', pants: '#3a5f8a', shoe: '#22262b' }) },
  sabum: { sp: 1.25, dmg: 1.3, C: zc({ jacket: '#e9e6df', sleeve: '#e9e6df', pants: '#1d2433', shoe: '#a3b39c' }) },
  courier: { sp: 1.1, C: zc({ jacket: '#c7662f', sleeve: '#c7662f', pants: '#3a3d42', shoe: '#22262b' }) },
  mascot: { sp: 0.7, big: 1.25, hold: 0.3, C: zc({ jacket: '#e2b93b', sleeve: '#e2b93b', pants: '#e2b93b', shoe: '#c8473c', skin: '#f2d36a', hair: '#e2b93b', hood: '#e2b93b' }) },
  rider: { sp: 1.3, C: zc({ jacket: '#2f8f5b', sleeve: '#2f8f5b', pants: '#22262b', shoe: '#22262b', hair: '#22262b', hood: '#22262b' }) },
};
const zkOf = z => (z.k && ZK[z.k]) || null, zsp = z => { const K = zkOf(z); return K && K.sp ? K.sp : 1; };
const zkRoll = (r, hot) => (r < (hot ? 0.1 : 0.06) ? 'run' : r < (hot ? 0.17 : 0.1) ? 'brute' : r < (hot ? 0.24 : 0.14) ? 'scream' : null);   // hot: 사람 많던 곳일수록 별난 놈이 많다
/* 사연 있는 감염자: 일하던 자리에 그대로 서 있다. 쓰러뜨리면 그 사람 물건과 기록이 남는다 */
const ZSTORY = {
  guard: { who: '청원경비', k: 'guard', room: 'bank', p: 1, hp: 170, drop: ['gasgun', 'gasammo', 'gasammo', 'gasammo', 'n:zs_guard', 'sample'], log: '은행 청원경비를 쓰러뜨렸다. 허리에 가스총을 차고 있었다.' },
  fire: { who: '소방관', k: 'fire', room: 'firest', p: 1, hp: 210, drop: ['axe', 'firekey', 'elight', 'n:zs_fire', 'sample'], log: '소방서 차고에서 소방관을 쓰러뜨렸다. 방화복을 입은 채였다.' },
  nurse: { who: '간호사', k: 'nurse', room: 'clinic', p: 0.6, hp: 100, drop: ['painkiller', 'band', 'betadine', 'bpmed', 'n:zs_nurse', 'sample'], log: '의원 접수대에서 간호사를 쓰러뜨렸다.' },
  prof: { who: '사무라이 교수', k: 'prof', room: 'prof', p: 1, hp: 180, drop: ['profkey', 'cancoffee', 'n:zs_prof', 'sample'], log: '연구실에서 교수님을 쓰러뜨렸다. 주머니에 진열장 열쇠가 있었다.' },
  trainer: { who: '헬스 트레이너', k: 'brute', room: 'gym', p: 0.35, hp: 260, drop: ['protein', 'protein', 'dumbbell', 'trpants', 'n:zs_tr', 'sample'], log: '헬스장에서 트레이너를 쓰러뜨렸다. 덩치가 커서 여러 번 쳐야 했다.' },
  drunk: { who: '취객', k: 'drunk', room: 'bar', p: 0.35, hp: 90, drop: ['soju', 'lighter', 'coins', 'cigar', 'n:zs_drunk'], log: '술집에서 취객을 쓰러뜨렸다. 폰을 떨어뜨렸다.' },
  pcman: { who: 'PC방 손님', k: 'pcman', room: 'pc', p: 0.4, hp: 90, drop: ['edrink', 'cupramen', 'earbuds', 'usb', 'n:zs_pc'], log: 'PC방에서 손님을 쓰러뜨렸다. 모니터에 채팅창이 떠 있었다.' },
  mech: { who: '정비사', k: 'mech', room: 'garage', p: 0.8, hp: 130, drop: ['crowbar', 'wrench', 'jerry0', 'n:zs_mech', 'sample'], log: '정비소에서 정비사를 쓰러뜨렸다. 빠루를 쥐고 있었다.' },
  sabum: { who: '검도 사범', k: 'sabum', room: 'dojo', p: 0.4, hp: 170, drop: ['bokken', 'gloves', 'n:zs_sabum', 'sample'], log: '검도관에서 사범을 쓰러뜨렸다. 도복 차림이었다.' },
  courier: { who: '택배기사', k: 'courier', room: 'parcel', p: 1, hp: 110, drop: ['cutter', 'tape', 'tape', 'box', 'coins', 'n:zs_courier'], log: '택배실에서 택배기사를 쓰러뜨렸다.' },
  cashier: { who: '마트 캐셔', k: 'nurse', room: 'emcheck', p: 1, hp: 100, drop: ['coins', 'coins', 'coins', 'shopbag', 'choco', 'n:zs_cashier'], log: '계산대에서 마트 캐셔를 쓰러뜨렸다.' },
  taster: { who: '시식 코너 직원', k: 'courier', room: 'emproc', p: 1, hp: 100, drop: ['ham', 'tuna', 'chopsticks', 'papercup', 'n:zs_taste'], log: '가공식품 코너에서 시식 직원을 쓰러뜨렸다.' },
  mascot: { who: '인형탈 알바', k: 'mascot', hp: 280, drop: ['coins', 'coins', 'water5', 'n:zs_mascot'], log: '49블럭에서 인형탈 알바를 쓰러뜨렸다. 탈이 두꺼워서 오래 걸렸다.' },
  rider: { who: '배달 라이더', k: 'rider', hp: 110, drop: ['helmet', 'chicken', 'cola', 'n:zs_rider'], log: '호텔 앞에서 배달 라이더를 쓰러뜨렸다. 배달 가방에 음식이 들어 있다.' },
};
/* 손에 든 것의 생김새: [분류, 자루 색, 머리 색] */
let PACK = [0.075, 0.2];
const PACKV = { backpack: [0.11, 0.22], hikepack: [0.14, 0.27], carrier: [0.1, 0.2] };
const WVIS = {
  gasgun: ['gun', '#8a5a34'], halligan: ['long', '#c8473c', '#3a3f46'], etool: ['short', '#5f4a35', '#4f5d3a'], taser: ['short', '#2b2f36', '#e2b93b'], railhammer: ['long', '#a8845a', '#5a6067'],
  katana: ['long', '#dfe6ea', '#dfe6ea'], chainsaw: ['short', '#e0662a', '#8d949b'], bokken: ['long', '#c79a5a'], sickle: ['short', '#a8845a', '#9aa0a6'], pickaxe: ['long', '#a8845a', '#70777e'], cleaver: ['short', '#cfd4d8', '#cfd4d8'], lumber: ['long', '#b8946a'], nailbat: ['long', '#c79a5a', '#70777e'], spear: ['long', '#9aa0a6', '#dfe6ea'], bow: ['gun', '#6b4a35'],
  bat: ['long', '#b4bbc2', '#b4bbc2'], pipe: ['long', '#9aa3ab'], crowbar: ['long', '#39424d', '#39424d'], shovel: ['long', '#a8845a', '#8d949b'], cue: ['long', '#c9a574'], golfclub: ['long', '#aab1b8', '#5b6169'], axe: ['long', '#a8845a', '#b5482f'], umbrella: ['long', '#2c3a5c'], guitar: ['long', '#7a5230', '#c9995c'], stand: ['long', '#d8d5cc', '#d8d5cc'],
  hammer: ['short', '#a8845a', '#70777e'], baton: ['short', '#2b2f36'], wrench: ['short', '#9aa3ab', '#9aa3ab'], pan: ['short', '#2b2f36', '#2b2f36'], knife: ['short', '#cfd4d8'], scissors: ['short', '#cfd4d8'], cutter: ['short', '#e0b93c'], driver: ['short', '#d0552f'], dumbbell: ['short', '#3a3f46', '#3a3f46'], ext: ['short', '#b5362b', '#b5362b'],
  pistol: ['gun', '#2b2f36'], nailgun: ['gun', '#d9a520'], slingshot: ['gun', '#8a6a44'], baseball: ['ball', '#f1efe9'],
};
function bodyBoxes(ph, mode, zk, pose, wp) {
  const P = zk === 2 ? CN : zk ? CZV || CZ : C, V = wp && WVIS[wp], hs = zk === 2 ? HAIRN : zk ? -1 : C.cap ? 3 : HAIR, capc = !zk && C.cap ? C.cap : P.jacket;
  const A = mode === 2 ? 0.36 : mode === 1 ? 0.24 : 0, s = pose ? 0.12 : Math.sin(ph) * A, c = pose ? 0 : Math.cos(ph), B = [];
  let bob = mode && !pose ? Math.abs(c) * 0.025 : 0, lean = zk === 1 ? 0.1 : mode === 2 ? 0.06 : 0, hd = 0;      // hd: 머리만 따로 내리는 양
  const add = (x, y, z, hx, hy, hz, col) => B.push([x, y, z, hx, hy, hz, col]);
  const stick = (x, y, z, dy, dz, len, col, head) => {      // 손에서 뻗어 나가는 막대. 상자만 그릴 수 있어서 작은 토막을 줄지어 놓는다
    const l = Math.hypot(dy, dz) || 1, uy = dy / l, uz = dz / l, n = Math.max(2, Math.ceil(len / 0.085)), st = len / n;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * st, tip = head && i >= n - 2; add(x, y + uy * t, z + uz * t, tip ? 0.075 : 0.042, Math.abs(uy) * st / 2 + (tip ? 0.06 : 0.036), Math.abs(uz) * st / 2 + (tip ? 0.06 : 0.036), hex(tip ? head : col)); }
  };
  const held = (x, y, z, dy, dz) => {                      // 손 위치와 방향을 받아 든 것을 그린다
    if (!V) return; const k = V[0];
    if (k === 'long') stick(x, y, z, dy, dz, wp === 'cue' || wp === 'pipe' ? 0.95 : 0.82, V[1], V[2]);
    else if (k === 'short') stick(x, y, z, dy, dz, 0.4, V[1], V[2]);
    else if (k === 'gun') { add(x, y + 0.09, z + 0.03, 0.035, 0.1, 0.04, hex(V[1])); add(x, y + 0.01, z - 0.04, 0.03, 0.035, 0.05, hex(V[1])); }
    else add(x, y + 0.05, z + 0.02, 0.045, 0.045, 0.045, hex(V[1]));
  };
  /* 팔 자세: [위팔, 아래팔, 손] 상자 셋. 없으면 걷는 자세 그대로 */
  let aR = null, aL = null, hR = null;
  const fwd = (sd, y0, z0, dz) => [[sd * 0.265, y0, z0, 0.06, 0.13, 0.06], [sd * 0.25, y0 + 0.22, z0 - 0.03 + dz, 0.055, 0.1, 0.055], [sd * 0.25, y0 + 0.36, z0 - 0.05 + dz * 1.6, 0.05, 0.05, 0.045]];
  if (zk === 1) {
    if (pose === 'w') { lean = -0.02; aR = [[0.275, 0.08, 1.4, 0.06, 0.08, 0.1], [0.27, 0.2, 1.58, 0.055, 0.08, 0.09], [0.27, 0.3, 1.7, 0.05, 0.05, 0.045]]; aL = aR.map(q => [-q[0], q[1], q[2], q[3], q[4], q[5]]); }
    else if (pose === 'b') { lean = 0.3; hd = 0.1; bob = -0.04; aR = fwd(1, 0.18 + lean, 1.1, -0.04); aL = fwd(-1, 0.18 + lean, 1.1, -0.04); }
    else if (pose === 'c') { lean = 0.2; aR = [[0.275, 0.2 + lean, 1.2, 0.06, 0.1, 0.08], [0.26, 0.38 + lean, 1.04, 0.055, 0.09, 0.09], [0.25, 0.5 + lean, 0.92, 0.05, 0.05, 0.045]]; aL = fwd(-1, 0.2 + lean, 1.2, 0); }
    else { aR = fwd(1, 0.2 + lean, 1.2 + bob, 0); aL = fwd(-1, 0.2 + lean, 1.2 + bob, 0); for (const q of [aR, aL]) { q[0][2] += s * (q === aR ? 1 : -1) * 0.05; q[1][2] += s * (q === aR ? 1 : -1) * 0.08; q[2][2] += s * (q === aR ? 1 : -1) * 0.08; } }
  } else if (pose) {
    if (pose === 'a0' || pose === 't0') { lean = -0.03; aR = [[0.275, -0.03, 1.36, 0.06, 0.07, 0.1], [0.275, -0.1, 1.56, 0.055, 0.065, 0.1], [0.275, -0.14, 1.7, 0.05, 0.055, 0.045]]; hR = [0.275, -0.14, 1.74, -0.42, 0.9]; }
    else if (pose === 'a1' || pose === 't1') { lean = 0.13; aR = fwd(1, 0.2 + lean, 1.24, 0); hR = [0.25, 0.6 + lean, 1.2, 0.97, -0.22]; }
    else if (pose === 'a2') { lean = 0.16; aR = [[0.265, 0.16 + lean, 1.12, 0.06, 0.1, 0.09], [0.25, 0.32 + lean, 0.95, 0.055, 0.09, 0.09], [0.25, 0.42 + lean, 0.82, 0.05, 0.05, 0.045]]; hR = [0.25, 0.45 + lean, 0.8, 0.75, -0.66]; }
    else if (pose === 'g0' || pose === 'g1') { const k = pose === 'g1' ? 0.05 : 0; lean = 0.05; aR = fwd(1, 0.16 + lean - k, 1.3 + k, 0); aL = fwd(-1, 0.16 + lean - k, 1.3 + k, 0); aR[2][0] = 0.1; aL[2][0] = -0.1; aR[1][0] = 0.18; aL[1][0] = -0.18; hR = [0, 0.56 + lean - k, 1.27 + k, 1, 0]; }
    else if (pose === 'p0') { lean = 0.06; aR = fwd(1, 0.08 + lean, 1.22, 0); aL = fwd(-1, 0.08 + lean, 1.22, 0); }
    else if (pose === 'p1') { lean = 0.16; aR = fwd(1, 0.24 + lean, 1.24, 0); aL = fwd(-1, 0.24 + lean, 1.24, 0); }
    if (pose === 't1') hR = null;
  }
  for (const sd of [-1, 1]) {
    const f = s * sd, lift = mode && !pose ? Math.max(0, c * sd) * (mode === 2 ? 0.12 : 0.07) : 0;
    add(sd * 0.095, f * 0.35, 0.62, 0.075, 0.085, 0.2, P.pants);
    add(sd * 0.095, f * 0.8, 0.27 + lift, 0.07, 0.08, 0.18, P.pants);
    add(sd * 0.095, f + 0.04, 0.045 + lift, 0.075, 0.13, 0.045, P.shoe);
    const arm = sd > 0 ? aR : aL;
    if (arm) { add(arm[0][0], arm[0][1], arm[0][2], arm[0][3], arm[0][4], arm[0][5], P.sleeve); add(arm[1][0], arm[1][1], arm[1][2], arm[1][3], arm[1][4], arm[1][5], P.sleeve); add(arm[2][0], arm[2][1], arm[2][2], arm[2][3], arm[2][4], arm[2][5], P.skin); }
    else {
      const af = pose ? 0 : f;
      add(sd * 0.275, -af * 0.25 + lean, 1.14 + bob, 0.06, 0.07, 0.16, P.sleeve);
      add(sd * 0.275, -af * 0.75 + lean, 0.9 + bob, 0.055, 0.065, 0.13, P.sleeve);
      add(sd * 0.275, -af * 0.9 + lean, 0.74 + bob, 0.05, 0.055, 0.045, P.skin);
      if (sd > 0 && V && !pose) { if (V[0] === 'long' || V[0] === 'short') held(0.3, -af * 0.9 + lean + 0.03, 0.76 + bob, 0.34, 0.94); else held(0.29, -af * 0.9 + lean, 0.7 + bob, 0, 0); }   // 걸을 때는 오른손에 세워 든다
    }
    add(sd * 0.06, 0.15 + lean, 1.545 + bob - hd, 0.025, 0.008, 0.02, P.eye);
  }
  if (hR) held(hR[0], hR[1], hR[2], hR[3], hR[4]);
  add(0, lean * 0.5, 1.06 + bob, 0.21, 0.125, 0.25, P.jacket);
  add(0, lean * 0.5, 0.835 + bob, 0.215, 0.13, 0.03, P.rib);
  add(0.1, 0.128 + lean * 0.5, 1.17 + bob, 0.05, 0.006, 0.05, P.sleeve);
  add(0, -0.14 + lean, 1.3 + bob, 0.15, 0.06, 0.07, P.hood);
  if (!zk) { const bk = PACK; add(0, -0.2 - (bk[0] - 0.075) + lean * 0.5, 1.05 + bob + (bk[1] - 0.2) * 0.5, 0.15 + (bk[0] > 0.1 ? 0.02 : 0), bk[0], bk[1], P.pack); }   // 멘 가방에 따라 등짐 크기가 달라진다
  const hz = bob - hd;
  add(0, 0.01 + lean, 1.5 + hz, 0.145, 0.14, 0.15, P.skin);
  add(0, -0.01 + lean, 1.665 + hz, 0.155, 0.15, 0.045, P.hair);
  if (hs === 1) add(0, -0.125 + lean, 1.36 + hz, 0.16, 0.05, 0.2, P.hair);                 // 긴 머리
  if (hs === 2) add(0, -0.21 + lean, 1.5 + hz, 0.05, 0.05, 0.1, P.hair);                   // 묶은 머리
  if (hs === 3) { add(0, -0.01 + lean, 1.685 + hz, 0.162, 0.157, 0.04, capc); add(0, 0.21 + lean, 1.655 + hz, 0.13, 0.07, 0.012, capc); }   // 모자
  add(0, -0.11 + lean, 1.52 + hz, 0.155, 0.05, 0.13, P.hair);
  add(0, 0.13 + lean, 1.615 + hz, 0.15, 0.025, 0.035, P.hair);
  add(0, 0.147 + lean, 1.435 + hz, 0.11, 0.012, 0.065, P.mask);
  if (zk && pose === 'b') add(0, 0.165 + lean, 1.40 + hz, 0.07, 0.02, 0.035, hex('#5a1512'));        // 벌린 입
  return B;
}
function renderChar(zb, phi, ph, mode, zk, pose, wp) {
  const big = pose || wp, hw = Math.ceil((big ? 1.5 : 0.66) * zb) + 2, top = Math.ceil((big ? 2.4 : 1.82) * HK * zb) + 3, bot = Math.ceil((big ? 1.1 : 0.5) * zb) + 2, w = hw * 2, h = top + bot;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  const B = bodyBoxes(ph, mode, zk, pose, wp), fx = Math.cos(phi), fy = Math.sin(phi), rx = -fy, ry = fx;
  const dl = [rx + ry, fx + fy, 1 / HK], o = [0, 0, 0];
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const a = (px - hw + 0.5) / zb, b = 2 * (py - top + 0.5) / zb, gx = (a + b) / 2, gy = (b - a) / 2;
    o[0] = gx * rx + gy * ry; o[1] = gx * fx + gy * fy;
    let bt = -1e9, bc = null, bax = 0;
    for (const q of B) {
      let t0 = -1e9, t1 = 1e9, ax = 0, ok = true;
      for (let k = 0; k < 3; k++) {
        const dk = dl[k];
        if (Math.abs(dk) < 1e-9) { if (Math.abs(o[k] - q[k]) > q[3 + k]) { ok = false; break; } continue; }
        const ta = (q[k] - q[3 + k] - o[k]) / dk, tb = (q[k] + q[3 + k] - o[k]) / dk, lo = Math.min(ta, tb), hi = Math.max(ta, tb);
        if (lo > t0) t0 = lo; if (hi < t1) { t1 = hi; ax = k; }
      }
      if (ok && t0 <= t1 && t1 > bt) { bt = t1; bc = q[6]; bax = ax; }
    }
    if (!bc) continue;
    let sh = 1.1;
    if (bax < 2) { const sg = Math.sign(dl[bax]), nx = bax === 0 ? rx * sg : fx * sg, ny = bax === 0 ? ry * sg : fy * sg; sh = 0.68 + 0.3 * Math.max(0, nx * -0.5547 + ny * 0.832); }
    const i = (py * w + px) * 4; d[i] = Math.min(255, bc[0] * sh); d[i + 1] = Math.min(255, bc[1] * sh); d[i + 2] = Math.min(255, bc[2] * sh); d[i + 3] = 255;
  }
  outline(d, w, h, 27, 30, 36);
  x.putImageData(im, 0, 0); return { c, ox: hw, oy: top };
}
function outline(d, w, h, r, gg, b) {
  const add = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3]) continue;
    if ((x > 0 && d[(y * w + x - 1) * 4 + 3]) || (x < w - 1 && d[(y * w + x + 1) * 4 + 3]) || (y > 0 && d[((y - 1) * w + x) * 4 + 3]) || (y < h - 1 && d[((y + 1) * w + x) * 4 + 3])) add.push((y * w + x) * 4);
  }
  for (const i of add) { d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255; }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LEAF = [[hex('#3f6244'), hex('#55804f'), hex('#6f9a5f'), hex('#8fb577')], [hex('#46603a'), hex('#5f8048'), hex('#7c9c58'), hex('#9bb872')], [hex('#4c5f45'), hex('#67805a'), hex('#84a074'), hex('#a3bb8e')]];
function renderTree(zb, R, Hm, pal) {
  const r = R * zb, hw = Math.ceil(r * 1.15) + 2, top = Math.ceil(Hm * HK * zb * 0.62 + r) + 3, bot = 3, w = hw * 2, h = top + bot;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  const cy0 = top - Hm * HK * zb * 0.62, tw = Math.max(1, Math.round(0.16 * zb));
  const S = [[0, 0, r], [-0.38 * r, -0.28 * r, 0.7 * r], [0.34 * r, 0.16 * r, 0.74 * r], [0.05 * r, -0.5 * r, 0.6 * r]], P = LEAF[pal];
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const X = px - hw + 0.5, Y = py + 0.5 - cy0, i = (py * w + px) * 4; let best = -1, nx = 0, ny = 0, nz = 0;
    for (const s of S) { const dx = X - s[0], dy = (Y - s[1]) / 0.88, q = s[2] * s[2] - dx * dx - dy * dy; if (q > 0) { const z = Math.sqrt(q) + s[2] * 0.2; if (z > best) { best = z; nx = dx / s[2]; ny = dy / s[2]; nz = Math.sqrt(q) / s[2]; } } }
    if (best > 0) {
      const l = nx * -0.5 + ny * -0.62 + nz * 0.6 + (BAYER[(px & 3) + ((py & 3) << 2)] / 16 - 0.5) * 0.3, k = l > 0.62 ? 3 : l > 0.25 ? 2 : l > -0.15 ? 1 : 0, col = P[k];
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    } else if (Math.abs(X) < tw && py >= cy0 && py < top) { const col = X < 0 ? [112, 92, 72] : [82, 66, 54]; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
  }
  outline(d, w, h, 38, 52, 42);
  x.putImageData(im, 0, 0); return { c, ox: hw, oy: top };
}
/* 캐릭터 그림은 배율마다 한 벌씩 모아 둔다. 처음 쓰는 그림만 그때 그리고, 한 번 그린 배율로 돌아오면 다시 안 그린다 */
let sprZ = 0, SK = 1, sprMs = 0, SET = null;
const SETS = new Map();
function useSprites(zb) {
  if (zb === sprZ && SET) return;
  let s = SETS.get(zb); if (!s) { s = { F: [], T: [], SC: new Map(), w: 0 }; if (SETS.size >= 4) SETS.delete(SETS.keys().next().value); } else SETS.delete(zb);   // 네 배율치만 갖고 있는다(오래 안 쓴 것부터 버림)
  SETS.set(zb, s); sprZ = zb; SET = s;
}
function sprReset() { SETS.clear(); SET = null; sprZ = 0; }        // 옷이나 가방이 바뀌면 전부 새로
function sprMake(zk, dir, f, pose, wp) {
  const t0 = performance.now(), mode = f === 0 ? 0 : f <= 8 ? 1 : 2, ph = f === 0 ? 0 : ((f - 1) % 8) / 8 * Math.PI * 2, s = renderChar(sprZ, dir * Math.PI / 4, ph, pose ? 0 : mode, zk, pose, wp);
  sprMs += performance.now() - t0; return s;
}
function sprOf(zk, dir, f, pose, wp) {                 // f: 0 선 자세, 1~8 걷기, 9~16 달리기
  const F = SET.F;
  if (!pose && !wp && zk < 2) {
    const i = (zk * 8 + dir) * 17 + f; let s = F[i];
    if (!s) { if (sprMs > 5) { const fb = F[(zk * 8 + dir) * 17]; if (fb) return fb; } s = F[i] = sprMake(zk, dir, f); }   // 한 장에 너무 많이 그리게 되면 선 자세로 잠깐 때운다
    return s;
  }
  const k = zk + '|' + dir + '|' + f + '|' + (pose || '') + '|' + (wp || ''); let s = SET.SC.get(k);
  if (!s) { if (sprMs > 5 && zk < 2) { const fb = F[(zk * 8 + dir) * 17]; if (fb) return fb; } s = sprMake(zk, dir, f, pose, wp); if (SET.SC.size > 900) SET.SC.clear(); SET.SC.set(k, s); }
  return s;
}
function sprTree(i) {
  const T = SET.T; let s = T[i];
  if (!s) { if (sprMs > 5) for (let k = 0; k < 9; k++) if (T[k]) return T[k]; const t0 = performance.now(); s = T[i] = renderTree(sprZ, TSIZE[(i / 3) | 0][0], TSIZE[(i / 3) | 0][1], i % 3); sprMs += performance.now() - t0; }
  return s;
}
function sprWarm() {                                    // 한가한 장마다 안 그린 걷기·달리기 그림을 하나씩 미리 그려 둔다
  if (!SET || sprMs > 1.5) return; const F = SET.F;
  while (SET.w < 272) { const i = SET.w++, zk = (i / 136) | 0, f = i % 17; if (zk === 1 && f > 8) continue; if (!F[i]) { F[i] = sprMake(zk, ((i / 17) | 0) & 7, f); return; } }
}
const ATKP = { melee: ['a0', 'a1', 'a1', 'a2', 'a2'], gun: ['g1', 'g1', 'g0', 'g0'], throw: ['t0', 't1', 't1', 't1'], push: ['p0', 'p1', 'p1', 'p0'] };
function swing(kind, wp) { pl.atP = ATKP[kind]; pl.atD = kind === 'melee' ? 0.3 : 0.26; pl.at = pl.atD; pl.atW = wp || ''; }
function plSpr() {
  if (RIDE) return vehSprOf(RIDE, !!VT[RIDE.t].open, true);
  const e = S.eq && S.inv.indexOf(S.eq) >= 0 && WVIS[S.eq] ? S.eq : '';
  if (pl.at > 0) { const P = pl.atP; return sprOf(0, pl.dir, 0, P[Math.min(P.length - 1, Math.floor((1 - pl.at / pl.atD) * P.length))], pl.atW); }
  const f = pl.moving ? 1 + ((pl.run || keys.ShiftLeft) ? 8 : 0) + ((Math.floor(pl.step / (Math.PI * 2) * 8) % 8) + 8) % 8 : 0;
  return sprOf(0, pl.dir, f, '', e);
}
function zSpr(z) {
  const K = zkOf(z), key = K ? 'z:' + z.k : undefined; CZV = K ? K.C : null; let s;
  if (z.wu > 0) s = sprOf(1, z.dir, 0, 'w', key);
  else if (z.at > 0) s = sprOf(1, z.dir, 0, z.ak === 'bite' ? 'b' : 'c', key);
  else s = sprOf(1, z.dir, z.st !== 'idle' && !(z.stun > 0) ? 1 + ((Math.floor(z.step / (Math.PI * 2) * 8) % 8) + 8) % 8 : 0, '', key);
  CZV = null; return s;
}
function zBlit(z) { const K = zkOf(z), zp = zPos(z), k0 = SK; if (K && K.big) SK = k0 * K.big; blit(zSpr(z), zp[0], zp[1]); SK = k0; if (z.who) tags.push([z.who, z.x, z.y]); }
function zPos(z) {                                     // 달려들 때는 몸이 앞으로 쏠렸다 돌아온다
  if (!(z.at > 0)) return [z.x, z.y]; const k = Math.sin(Math.PI * (1 - z.at / 0.4)) * (z.ak === 'bite' ? 0.32 : 0.16), a = z.dir * Math.PI / 4;
  return [z.x + Math.cos(a) * k, z.y + Math.sin(a) * k];
}
const TSIZE = [[1.8, 5.5], [2.4, 7], [3, 8.4]];
function blit(s, x, y) {
  g.setTransform(1, 0, 0, 1, PAD, PAD); const X = Math.round(SX(x, y) * D), Y = Math.round(SY(x, y) * D);
  if (SK === 1) g.drawImage(s.c, X - s.ox, Y - s.oy); else g.drawImage(s.c, Math.round(X - s.ox * SK), Math.round(Y - s.oy * SK), Math.round(s.c.width * SK), Math.round(s.c.height * SK));
  screen();
}
function drawTree(t) { blit(sprTree((t.r < 2.2 ? 0 : t.r < 2.8 ? 1 : 2) * 3 + (t.v < 0.33 ? 0 : t.v < 0.66 ? 1 : 2)), t.x, t.y); }
function drawPlayer() {
  if (RIDE) { vehShadow(RIDE); plDraw(); return; }
  g.fillStyle = 'rgba(20,26,34,.3)'; g.beginPath(); g.ellipse(SX(pl.x, pl.y), SY(pl.x, pl.y), Z * 0.42, Z * 0.21, 0, 0, 7); g.fill();
  plDraw();
}

/* ---------- 한 장 그리기 ---------- */
const vA = [], vL = [], vR = [], vB = [], ents = [], AFT = [];
function occluder(e, list) {
  const ue = e.x - e.y, de = e.x + e.y; e.hit = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i]; if (ue < b.u0 || ue > b.u1 || b.d1 <= de) continue;
    const P = b.p, n = P.length; let dmin = 1e9;
    for (let k = 0; k < n; k += 2) {
      const j = (k + 2) % n, u1 = P[k] - P[k + 1], u2 = P[j] - P[j + 1];
      if ((u1 > ue) === (u2 > ue)) continue;
      const t = (ue - u1) / (u2 - u1), d = P[k] + P[k + 1] + t * (P[j] + P[j + 1] - P[k] - P[k + 1]);
      if (d > de && d < dmin) dmin = d;
    }
    const hm = flat ? Math.min(b.h, 4) : b.h;
    if (dmin < 1e9 && dmin - de < 2 * hm * HK + 4) { e.hit = dmin - de; return i; }
  }
  return -1;
}
function draw(t) { if (S.scene === 'in' && IN.t) drawIn(); else drawWorld(t); }
function drawWorld(t) {
  Z += (zoomTo - Z) * 0.3; if (Math.abs(zoomTo - Z) < 0.08) Z = zoomTo;
  useSprites(Math.round(zoomTo * D)); SK = Z * D / sprZ; sprMs = 0; wcMs = 0; wcTick++; skyNow(); LQ.length = LE.length = 0; PWH = powerHere();   // 그림은 도착할 배율 것을 쓰고, 넘어가는 몇 장 동안만 늘려 그린다
  aimCam();
  screen(); g.fillStyle = '#d3d6cf'; g.fillRect(-4, -4, W + 8, H + 8); SGQ.length = 0;
  /* 보이는 범위(격자 좌표) */
  const inv = (sx, sy) => { const a = (sx - OX) / Z, b = (sy - OY) * 2 / Z; return [(a + b) / 2, (b - a) / 2]; };
  const tall = flat ? 6 : 75, c = [inv(0, 0), inv(W, 0), inv(0, H + tall * HK * Z), inv(W, H + tall * HK * Z)];
  const x0 = Math.min(c[0][0], c[2][0]) - 6, x1 = Math.max(c[1][0], c[3][0]) + 6, y0 = Math.min(c[1][1], c[0][1]) - 6, y1 = Math.max(c[2][1], c[3][1]) + 6;
  query(IX.a, M.areas, x0, y0, x1, y1, vA).sort((p, q) => p.ord - q.ord);
  query(IX.l, M.lines, x0, y0, x1, y1, vL);
  query(IX.r, M.roads, x0, y0, x1, y1, vR).sort((p, q) => p.c - q.c);
  query(IX.b, M.blds, x0, y0, x1, y1, vB).sort((p, q) => p.dep - q.dep);

  ground(); g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = '#c7c3b6'; g.beginPath(); path(M.ext, true); g.fill();
  for (const a of vA) { if (a.k === 'campus' && a.uni) { g.fillStyle = '#bd9a86'; g.beginPath(); path(a.p, true); g.fill(); if (Z >= 12 && paver) { g.fillStyle = paver; g.fill(); } continue; }
    if (a.k === 'res' || a.k === 'com' || a.k === 'ind' || a.k === 'campus') continue; g.fillStyle = AREA[a.k] || '#c7c3b6'; g.beginPath(); path(a.p, true); g.fill();
    if (a.cl && a.k === 'water') { g.strokeStyle = '#9a6a4a'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = '#7f8588'; g.lineWidth = 0.5; g.stroke(); } }   // 용도 구역(주거·상업·공업)은 바닥 색을 따로 안 칠한다: 경계가 길을 비스듬히 자르고 지나가서
  for (const l of vL) if (l.k === 'water') { g.strokeStyle = '#a9a79a'; g.lineWidth = l.w + 5; g.beginPath(); path(l.p); g.stroke(); g.strokeStyle = '#8fb0bf'; g.lineWidth = l.w; g.stroke(); }
  g.lineCap = 'butt';
  for (const r of vR) if (r.c >= 2) { g.strokeStyle = '#9d988b'; g.lineWidth = r.w + 6.1; g.beginPath(); path(r.p); g.stroke(); }
  for (const r of vR) if (r.c >= 2) { g.strokeStyle = '#bcb7a9'; g.lineWidth = r.w + 5.5; g.beginPath(); path(r.p); g.stroke(); }
  for (const r of vR) if (r.c >= 2) { g.strokeStyle = '#6c6f74'; g.lineWidth = r.w + 0.5; g.beginPath(); path(r.p); g.stroke(); }
  g.lineCap = 'round';
  for (const r of vR) if (r.c === 1) { g.strokeStyle = '#7d8084'; g.lineWidth = r.w + 0.5; g.beginPath(); path(r.p); g.stroke(); }   // 골목과 보행로도 가장자리 선을 둘러서 길로 읽히게
  for (const r of vR) { g.strokeStyle = r.s === 'steps' ? '#aaa598' : r.cp && r.c === 0 ? '#b08670' : ROADCOL[r.c]; g.lineWidth = r.w; g.beginPath(); path(r.p); g.stroke(); }
  if (Z >= 5) {
    g.lineCap = 'butt';
    for (const r of vR) if (r.c >= 3) { const t0 = r.j0 ? r.j0 / 2 + 5.5 : 0, t1 = r.len - (r.j1 ? r.j1 / 2 + 5.5 : 0); if (t1 - t0 < 4) continue; g.strokeStyle = '#d9b84a'; g.lineWidth = 0.28; g.beginPath(); pathCut(r.p, t0, t1); g.stroke(); }
    g.fillStyle = 'rgba(236,236,230,.78)'; for (const r of vR) if (r.c >= 2 && r.w >= 6 && r.len > 16) { if (r.j0) zebra(r.p, 0, r.j0 / 2 + 1.6, r.w); if (r.j1) zebra(r.p, 1, r.j1 / 2 + 1.6, r.w); }
    g.setLineDash([3, 5]);
    for (const r of vR) if (r.c === 2 && r.w >= 6) { const t0 = r.j0 ? r.j0 / 2 + 5.5 : 0, t1 = r.len - (r.j1 ? r.j1 / 2 + 5.5 : 0); if (t1 - t0 < 4) continue; g.strokeStyle = 'rgba(240,240,235,.55)'; g.lineWidth = 0.18; g.beginPath(); pathCut(r.p, t0, t1); g.stroke(); }
    g.setLineDash([]);
  }
  for (const l of vL) {
    if (l.k === 'rail') { g.strokeStyle = '#8b8477'; g.lineWidth = 3.2; g.beginPath(); path(l.p); g.stroke(); g.strokeStyle = '#4d4a48'; g.lineWidth = 1.5; g.setLineDash([0.4, 0.9]); g.stroke(); g.setLineDash([]); }
    else if (l.k !== 'water' && Z >= 6) { g.strokeStyle = l.k === 'hedge' ? '#6f8e63' : 'rgba(60,62,66,.55)'; g.lineWidth = l.k === 'hedge' ? 1 : 0.25; g.beginPath(); path(l.p); g.stroke(); }
  }
  if (Z >= 6 && grain) { g.fillStyle = grain; g.globalAlpha = 0.5; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.globalAlpha = 1; }
  drawWayGround(x0, y0, x1, y1); if (Z >= 5) gfGround();
  /* 그림자와 바닥 그늘 */
  g.fillStyle = 'rgba(26,34,46,' + (0.2 * SKY.sh).toFixed(3) + ')'; g.beginPath();
  for (const b of SKY.sh < 0.03 ? [] : vB) {
    const P = b.p, n = P.length, h0 = flat ? Math.min(b.h, 4) : b.h, af = clamp((b.fa - 0.22) / 0.78, 0, 1), hm = af < 0.97 ? Math.min(h0, 1.1 + (h0 - 1.1) * af * af) : h0, ox = clamp(hm * SKY.sx, -30, 30), oy = clamp(hm * SKY.sy, -30, 30);
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, ax = P[i], ay = P[i + 1], bx = P[j], by = P[j + 1];
      if ((bx - ax) * oy - (by - ay) * ox > 0) { g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(bx + ox, by + oy); g.lineTo(ax + ox, ay + oy); }
      else { g.moveTo(ax, ay); g.lineTo(ax + ox, ay + oy); g.lineTo(bx + ox, by + oy); g.lineTo(bx, by); }
      g.closePath();
    }
    g.moveTo(P[0] + ox, P[1] + oy); for (let i = 2; i < n; i += 2) g.lineTo(P[i] + ox, P[i + 1] + oy); g.closePath();
  }
  g.fill();
  /* 나무 모으기 */
  ents.length = 0;
  if (Z >= 4.5) for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
  {
    for (const tr of treesOf(cx, cy)) { const sx = SX(tr.x, tr.y), sy = SY(tr.x, tr.y); if (sx > -60 && sx < W + 60 && sy > -20 && sy < H + 160) ents.push(tr); }
    if (Z >= 6) for (const tr of propsOf(cx, cy)) { const sx = SX(tr.x, tr.y), sy = SY(tr.x, tr.y); if (sx > -60 && sx < W + 60 && sy > -20 && sy < H + 160) ents.push(tr); }
  }
  if (S.dev) for (const d of S.dev) { if (d.f !== 'w') continue; const sx = SX(d.x, d.y), sy = SY(d.x, d.y); if (sx < -60 || sx > W + 60 || sy < -20 || sy > H + 60) continue; let e = DEVE.get(d); if (!e) { e = { pr: 0, x: 0, y: 0, v: 0.5, r: 1, dev: d }; DEVE.set(d, e); } e.pr = d.k === 'gen' ? 45 : 46; e.x = d.x; e.y = d.y; ents.push(e); }
  g.fillStyle = 'rgba(26,34,46,.18)'; g.beginPath();
  for (const tr of ents) { if (tr.pr) continue; g.moveTo(tr.x + tr.r * 1.5, tr.y + 0.5); g.ellipse(tr.x + tr.r * 0.5, tr.y + 0.3, tr.r * 1.1, tr.r * 0.8, 0, 0, 7); }
  g.fill();
  screen();
  /* 깊이 순서: 건물은 중심 깊이, 사람과 나무는 자기를 가리는 첫 건물 바로 앞에 */
  for (const v of VMOV) { if (v === RIDE) continue; const sx = SX(v.x, v.y), sy = SY(v.x, v.y); if (sx > -80 && sx < W + 80 && sy > -40 && sy < H + 160) ents.push(v); }
  if (LURE && !LURE.v && !LURE.q) bangs.push([LURE.x, LURE.y]);
  ents.push(pl); for (const z of wz) ents.push(z);
  for (const e of ents) e.slot = occluder(e, vB);
  const fadeSet = pl.slot >= 0 ? vB[pl.slot] : null;
  ents.sort((p, q) => (p.slot < 0 ? 1e9 : p.slot) - (q.slot < 0 ? 1e9 : q.slot) || (p.x + p.y) - (q.x + q.y));
  let ei = 0, aft = null; PLO.use = PLO.on;
  for (let i = 0; i < vB.length; i++) {
    while (ei < ents.length && ents[ei].slot === i) { const e = ents[ei++]; if (e === pl) { drawPlayer(); aft = AFT; aft.length = 0; } else { if (aft) aft.push(e); e.wz ? drawWz(e) : e.pr ? drawProp(e) : drawTree(e); } }
    const b = vB[i], mg = b.fa < 0.6 ? 4.5 : 3, hide = b === fadeSet || (!flat && (pl.slot >= 0 || b.fa < 0.6) && b.d1 > pl.x + pl.y && pl.x - pl.y > b.u0 - mg && pl.x - pl.y < b.u1 + mg && b.cx + b.cy - pl.x - pl.y < 2 * b.h * HK + (b.fa < 0.6 ? 2 : 0));   // 한번 내려앉은 건물은 조금 더 벗어나야 다시 선다(깜빡임 방지)
    curB = i;
    b.fa += ((hide ? 0.22 : 1) - b.fa) * 0.24; if (Math.abs(b.fa - (hide ? 0.22 : 1)) < 0.012) b.fa = hide ? 0.22 : 1;
    const sy = SY(b.cx, b.cy); if (sy < -200 && b.h * HK * Z < -sy - 400) continue;
    if (aft) aft.push(b); drawBuilding(b); if (b.gf && b.fa > 0.95 && Z >= 4) gfDraw(b);
  }
  while (ei < ents.length) { const e = ents[ei++]; if (e === pl) { drawPlayer(); aft = AFT; aft.length = 0; } else { if (aft) aft.push(e); e.wz ? drawWz(e) : e.pr ? drawProp(e) : drawTree(e); } }
  if (PLO.want && aft && aft.length) plFront(() => {     // 주인공보다 나중에 그려진 나무·좀비·건물 가운데 주인공 근처 것만 다시 그린다
    let any = false; const bw = PLO.bw, bh = PLO.bh, k = Z * D, ox = OX * D + PAD, oy = OY * D + PAD;   // 여기서는 좌표가 이미 작은 판 기준이다
    for (const e of aft) {
      if (e.p) { const top = (flat ? Math.min(e.h, 4) : e.h) * HK * k; if (e.d0 === undefined) { let m = 1e9; for (let i = 0; i < e.p.length; i += 2) m = Math.min(m, e.p[i] + e.p[i + 1]); e.d0 = m; }
        if (e.u1 * k + ox < -2 || e.u0 * k + ox > bw + 2 || e.d1 * k / 2 + oy < -2 || e.d0 * k / 2 + oy - top - 4 * k > bh + 2) continue;
        screen(); drawBuilding(e); any = true; }
      else { const sx = (e.x - e.y) * k + ox, sy = (e.x + e.y) * k / 2 + oy, r = (e.wz ? 2 : e.pr ? 2.5 : (e.r || 2) + 1.5) * k, up = (e.wz ? 3.2 : 9.5) * k; if (sx + r < 0 || sx - r > bw || sy + r < 0 || sy - up > bh) continue;
        screen(); e.wz ? drawWz(e) : e.pr ? drawProp(e) : drawTree(e); any = true; }
    }
    return any;
  });
  /* 공기: 먼 곳은 뿌옇게, 가장자리는 살짝 눌러서 */
  let gr = g.createLinearGradient(0, 0, 0, H * 0.24); gr.addColorStop(0, 'rgba(211,214,207,.7)'); gr.addColorStop(1, 'rgba(211,214,207,0)'); g.fillStyle = gr; g.fillRect(-4, -4, W + 8, H * 0.24 + 4);
  gr = g.createRadialGradient(W / 2, H * 0.56, Math.min(W, H) * 0.42, W / 2, H * 0.56, Math.max(W, H) * 0.85); gr.addColorStop(0, 'rgba(40,46,52,0)'); gr.addColorStop(1, 'rgba(40,46,52,.3)'); g.fillStyle = gr; g.fillRect(-4, -4, W + 8, H + 8);
  lmApply(false);
  sprWarm(); posterize();
  /* 글자와 조이스틱은 선명한 겹에 따로 */
  uFixed(); u.clearRect(0, 0, W, H); plShow(); uWorld();
  if (Z >= 10) {
    u.font = '600 11px Pretendard, sans-serif'; u.textAlign = 'center'; u.textBaseline = 'middle';
    for (const b of vB) {
      if (!b.n || b.area < 260) continue;
      const sx = SX(b.cx, b.cy), sy = SY(b.cx, b.cy) - (b.fa < 0.6 ? 1.1 : flat ? Math.min(b.h, 4) : b.h) * HK * Z - 12;
      if (sx < 40 || sx > W - 40 || sy < 70 || sy > H - 40) continue;
      const w = u.measureText(b.n).width + 12;
      u.fillStyle = 'rgba(244,241,234,.94)'; u.fillRect(Math.round(sx - w / 2), Math.round(sy - 9), Math.round(w), 18); u.strokeStyle = 'rgba(34,38,43,.3)'; u.lineWidth = 1; u.strokeRect(Math.round(sx - w / 2) + 0.5, Math.round(sy - 9) + 0.5, Math.round(w) - 1, 17);
      u.fillStyle = '#22262b'; u.fillText(b.n, sx, sy + 0.5);
    }
  }
  drawSigns();
  drawSignTags();
  drawPlaceMarks();
  drawFx();
  drawStick();
}
/* 색 단계를 줄이고 점묘로 메운다: 번진 가장자리와 그러데이션이 픽셀 그림 결로 정리된다 */
const QT = new Uint8Array(16 * 320);
for (let t = 0; t < 16; t++) for (let v = 0; v < 320; v++) { const q = Math.floor((v - 32 + (t / 16 - 0.5) * 8 + 4) / 8) * 8 + 4; QT[t * 320 + v] = clamp(q, 4, 252); }
function quant(d, w, h, bx, by) {                       // 색을 8단계씩으로 줄이고 망점을 섞는다. 한 점(4바이트)을 통째로 계산해서 빠르다
  const n4 = w & ~3;
  for (let y = 0, i = 0; y < h; y++) {
    const r = ((y + by) & 3) << 2, o0 = (BAYER[r + (bx & 3)] >> 1) * 0x010101, o1 = (BAYER[r + ((bx + 1) & 3)] >> 1) * 0x010101, o2 = (BAYER[r + ((bx + 2) & 3)] >> 1) * 0x010101, o3 = (BAYER[r + ((bx + 3) & 3)] >> 1) * 0x010101;
    let x = 0, p, t;
    for (; x < n4; x += 4, i += 4) {
      p = d[i]; t = (p & 0x7f7f7f) + o0; d[i] = ((((t ^ (p & 0x808080)) | (((p & t & 0x808080) >>> 7) * 255)) & 0xf8f8f8) | 0x040404 | (p & 0xff000000)) >>> 0;
      p = d[i + 1]; t = (p & 0x7f7f7f) + o1; d[i + 1] = ((((t ^ (p & 0x808080)) | (((p & t & 0x808080) >>> 7) * 255)) & 0xf8f8f8) | 0x040404 | (p & 0xff000000)) >>> 0;
      p = d[i + 2]; t = (p & 0x7f7f7f) + o2; d[i + 2] = ((((t ^ (p & 0x808080)) | (((p & t & 0x808080) >>> 7) * 255)) & 0xf8f8f8) | 0x040404 | (p & 0xff000000)) >>> 0;
      p = d[i + 3]; t = (p & 0x7f7f7f) + o3; d[i + 3] = ((((t ^ (p & 0x808080)) | (((p & t & 0x808080) >>> 7) * 255)) & 0xf8f8f8) | 0x040404 | (p & 0xff000000)) >>> 0;
    }
    for (; x < w; x++, i++) { const o = (BAYER[r + ((bx + x) & 3)] >> 1) * 0x010101; p = d[i]; t = (p & 0x7f7f7f) + o; d[i] = ((((t ^ (p & 0x808080)) | (((p & t & 0x808080) >>> 7) * 255)) & 0xf8f8f8) | 0x040404 | (p & 0xff000000)) >>> 0; }
  }
}
function posterize() {
  const w = cv.width, h = cv.height, im = G0.getImageData(0, 0, w, h);
  quant(new Uint32Array(im.data.buffer), w, h, (-Math.round(OX * D) - PAD) & 3, (-Math.round(OY * D) - PAD) & 3);   // 망점 무늬를 화면이 아니라 땅에 붙인다. 안 그러면 걸을 때 무늬가 흘러 지글거린다
  G0.putImageData(im, 0, 0);
}

function drawStick() {                                  // 이동 스틱: 쉬고 있을 때도 왼쪽 아래에 자리를 보여 준다
  uFixed();
  const bx = STK[0], by = H - STK[1], a = joy ? 1 : 0.55;
  u.globalAlpha = a; u.lineWidth = 1.5; u.strokeStyle = 'rgba(34,38,43,.55)'; u.fillStyle = 'rgba(244,241,234,.34)'; u.beginPath(); u.arc(bx, by, 50, 0, 7); u.fill(); u.stroke();
  u.fillStyle = 'rgba(244,241,234,.95)'; u.strokeStyle = 'rgba(34,38,43,.9)'; u.beginPath(); u.arc(bx + jx * STK[3], by + jy * STK[3], 21, 0, 7); u.fill(); u.stroke(); u.globalAlpha = 1;
}
/* ---------- HUD ---------- */
let gameMin = 8 * 60 + 40, gameDay = 0, hudT = 0;
const DAYS = ['화', '수', '목', '금', '토', '일', '월'];
function hud(dt) {
  const dm = dt * 1440 / 2700; gameMin += dm; if (gameMin >= 1440) { gameMin -= 1440; gameDay++; }   // 하루 = 현실 45분
  if (started) { needs(dm); lightTick(dm); devTick(dm); genNoise(dt); }
  hudT -= dt; if (hudT > 0) return; hudT = 0.4; moods(); vitals(); if (started) { syncEq(); syncBag(); syncWear(); wayTick(); } if (statOpen()) renderStat(); if (phoneOpen() && (!phApp || phApp === 'body')) renderPhone(); if (started) { events(); const gt = goalText(); if ($('goal').lastElementChild.textContent !== gt) $('goal').lastElementChild.textContent = gt; }
  const hh = Math.floor(gameMin / 60), mm = Math.floor(gameMin % 60);
  $('clock').firstElementChild.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  $('clock').lastElementChild.textContent = '2021. 3. ' + (2 + gameDay) + '. ' + DAYS[gameDay % 7] + ' · ' + SKY.ph; lightHud();
  if (S.scene === 'in') { const r = IN.room[Math.floor(pl.y) * IN.w + Math.floor(pl.x)]; $('where').firstElementChild.textContent = out(S.floor) ? fname(S.floor) : 'TIP 생활관 ' + fname(S.floor); $('where').lastElementChild.textContent = (RNAME[r] || '복도') + (IN.safe && IN.safe[Math.floor(pl.y) * IN.w + Math.floor(pl.x)] ? ' · 안전지대' : ''); return; }
  let road = null, rd = 30;
  query(IX.r, M.roads, pl.x - 30, pl.y - 30, pl.x + 30, pl.y + 30, tmpR);
  for (const r of tmpR) if (r.n) { const d = distLine(pl.x, pl.y, r.p); if (d < rd) { rd = d; road = r; } }
  let near = null, nd = 90;
  query(IX.b, M.blds, pl.x - 90, pl.y - 90, pl.x + 90, pl.y + 90, tmpB);
  for (const b of tmpB) if (b.n) { const d = Math.hypot(b.cx - pl.x, b.cy - pl.y); if (d < nd) { nd = d; near = b; } }
  $('where').firstElementChild.textContent = road ? road.n : near ? near.n : '정왕동';
  $('where').lastElementChild.textContent = near && road ? near.n + ' 근처' : pl.run ? '달리는 중' : '걷는 중';
}

/* ---------- 전체 지도 ---------- */
let mapImg = null, MB = null;
function buildMapImage() {
  const E = M.ext; let u0 = 1e9, u1 = -1e9, d0 = 1e9, d1 = -1e9;
  for (let i = 0; i < E.length; i += 2) { const u = E[i] - E[i + 1], d = E[i] + E[i + 1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
  const S = 1400 / Math.max(u1 - u0, d1 - d0); MB = { u0, d0, S, w: Math.ceil((u1 - u0) * S), h: Math.ceil((d1 - d0) * S) };
  const c = document.createElement('canvas'); c.width = MB.w; c.height = MB.h; const x = c.getContext('2d');
  x.setTransform(S, S, -S, S, -u0 * S, -d0 * S);
  const P = (p, cl) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); if (cl) x.closePath(); };
  x.fillStyle = '#e4e0d6'; P(E, true); x.fill();
  for (const a of M.areas.slice().sort((p, q) => p.ord - q.ord)) { x.fillStyle = { grass: '#c3d0a8', forest: '#b1c398', water: '#a9c4d0', pitch: '#a3c4ab', parking: '#d3d3d0', ind: '#dcd9dc', farm: '#dcdabb' }[a.k] || '#e4e0d6'; P(a.p, true); x.fill(); }
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const l of M.lines) { if (l.k === 'water') { x.strokeStyle = '#a9c4d0'; x.lineWidth = l.w; P(l.p); x.stroke(); } else if (l.k === 'rail') { x.strokeStyle = '#6b6862'; x.lineWidth = 3; P(l.p); x.stroke(); } }
  for (const r of M.roads) { if (r.c < 1) continue; x.strokeStyle = r.c >= 3 ? '#fbfaf6' : '#f2efe8'; x.lineWidth = Math.max(r.w, 4); P(r.p); x.stroke(); }
  for (const b of M.blds) { x.fillStyle = b.k === 'univ' ? '#b5482f' : b.k === 'apt' ? '#a9a59b' : b.k === 'ind' ? '#b3b6bd' : '#bdb7aa'; P(b.p, true); x.fill(); }
  mapImg = c;
}
let mv = { s: 1, x: 0, y: 0 };
function drawMap() {
  const c = $('mapc'), r = { width: c.offsetWidth, height: c.offsetHeight }; c.width = r.width * D; c.height = r.height * D; const x = c.getContext('2d');
  mv.s = Math.min(r.width / MB.w, r.height / MB.h); mv.x = (r.width - MB.w * mv.s) / 2; mv.y = (r.height - MB.h * mv.s) / 2;
  x.setTransform(D, 0, 0, D, 0, 0); x.drawImage(mapImg, mv.x, mv.y, MB.w * mv.s, MB.h * mv.s);
  const px = mv.x + (pl.x - pl.y - MB.u0) * MB.S * mv.s, py = mv.y + (pl.x + pl.y - MB.d0) * MB.S * mv.s;
  if (!has('lost')) { x.fillStyle = '#f4f1ea'; x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill(); x.fillStyle = '#22262b'; x.beginPath(); x.arc(px, py, 4.5, 0, 7); x.fill(); }   // 길치는 지도에서 제 위치를 못 짚는다
  x.font = '600 11px Pretendard, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#22262b';
  for (const p of M.pois) if (p.k === 'station') { const sx = mv.x + (p.x - p.y - MB.u0) * MB.S * mv.s, sy = mv.y + (p.x + p.y - MB.d0) * MB.S * mv.s; x.fillText(p.n + '역', sx, sy - 8); x.fillRect(sx - 3, sy - 3, 6, 6); }
  for (const p of PLACES) { const sx = mv.x + (p.x - p.y - MB.u0) * MB.S * mv.s, sy = mv.y + (p.x + p.y - MB.d0) * MB.S * mv.s; x.fillStyle = '#b5482f'; x.fillRect(sx - 3, sy - 3, 6, 6); x.fillStyle = '#22262b'; if (p.f !== 'st1') x.fillText(p.n, sx, sy - 8); }
  for (const b of S.wd || []) { const sx = mv.x + (b.x - b.y - MB.u0) * MB.S * mv.s, sy = mv.y + (b.x + b.y - MB.d0) * MB.S * mv.s; x.fillStyle = '#3d5a80'; x.fillRect(sx - 3, sy - 3, 6, 6); x.fillStyle = '#22262b'; x.fillText('가방', sx, sy - 8); }
  const tip = M.blds.find(b => b.n === 'TIP 생활관'); if (tip) x.fillText('산기대', mv.x + (tip.cx - tip.cy - MB.u0) * MB.S * mv.s + 24, mv.y + (tip.cx + tip.cy - MB.d0) * MB.S * mv.s - 10);
}
function toggleMap() { mapOpen = !mapOpen; $('mapv').style.display = mapOpen ? 'flex' : 'none'; if (mapOpen) drawMap(); }
$('mapc').addEventListener('click', e => {
  if (!$('tp').checked) return;
  const r = { left: $('mapc').offsetLeft, top: $('mapc').offsetTop }, u = (PX(e) - r.left - mv.x) / mv.s / MB.S + MB.u0, d = (PY(e) - r.top - mv.y) / mv.s / MB.S + MB.d0, tx = (u + d) / 2, ty = (d - u) / 2;
  let best = null, bd = 1e9;
  for (const rd of M.roads) for (let i = 0; i < rd.p.length; i += 2) { const q = Math.hypot(rd.p[i] - tx, rd.p[i + 1] - ty); if (q < bd) { bd = q; best = [rd.p[i], rd.p[i + 1]]; } }
  if (best) { pl.x = camX = best[0]; pl.y = camY = best[1]; toggleMap(); }
});

/* ---------- 물건 ----------
   이름은 상표 없이 종류로만 쓴다. 무게는 kg. */
const ITEMS = new Proxy({}, { get(t, k) {              // 'ext~12' = 내구 12 남은 쓰던 소화기. 필요할 때 만들어 준다
  if (typeof k === 'string' && t[k] === undefined && k.slice(0, 3) === 'ck:') t[k] = { id: k, n: '차 열쇠', c: '잡화', w: 0.05, d: (S.keys && S.keys[k.slice(3)] ? S.keys[k.slice(3)] + '의 열쇠다.' : '어느 차 열쇠인지는 꽂아 봐야 안다.') };
  if (typeof k === 'string' && t[k] === undefined) { const i = k.indexOf('~'), b = i > 0 ? t[k.slice(0, i)] : null; if (b) t[k] = Object.assign({}, b, { id: k, n: b.n + ' (쓰던 것)', base: b.id, dur: +k.slice(i + 1) || 1 }); }
  return t[k]; } });
`cupramen|컵라면|식량|0.11|뜨거운 물만 있으면 된다.
ramen|봉지라면|식량|0.12|끓일 방법이 있어야 한다. 부숴 먹어도 된다.
rice|즉석밥|식량|0.21|데우지 않아도 먹을 수는 있다.
tuna|참치 통조림|식량|0.15|따개 없이 열린다. 오래 간다.
ham|햄 통조림|식량|0.34|짜고 든든하다. 오래 간다.
kimbap|삼각김밥|식량|0.11|유통기한이 오늘까지다.
dosirak|편의점 도시락|식량|0.4|하루 이틀이면 상한다.
snack|과자|식량|0.09|배는 별로 안 찬다.
choco|초코바|식량|0.05|작고 열량이 높다.
ebar|에너지바|식량|0.05|한 끼를 미룰 수 있다.
cereal|시리얼|식량|0.5|우유가 없어도 먹을 만하다.
bread|식빵|식량|0.4|며칠 안에 곰팡이가 핀다.
egg|계란 10구|식량|0.6|깨지기 쉽다. 익혀야 한다.
kimchi|김치 한 통|식량|0.9|시어질 뿐 쉽게 상하지 않는다.
gim|조미김|식량|0.03|밥만 있으면 된다.
gochu|고추장 튜브|식량|0.12|뭐든 먹을 만하게 만든다.
apple|사과|식량|0.25|일주일은 버틴다.
gyul|귤|식량|0.1|겨울 끝물이라 조금 말랐다.
jelly|젤리|식량|0.07|당이 떨어질 때 좋다.
chicken|닭가슴살 팩|식량|0.12|냉장 보관이 필요하다.
mandu|냉동만두|식량|0.7|녹으면 금방 상한다.
coffeemix|믹스커피 묶음|식량|0.24|스무 개쯤 남았다.
protein|단백질 보충제|식량|1.0|물에 타 먹는다. 배가 꽤 찬다.
water5|생수 500ml|음료|0.5|들고 다니기 좋다.
water2|생수 2L|음료|2.0|무겁지만 이틀은 버틴다.
ion|이온음료|음료|0.5|땀을 많이 흘렸을 때 좋다.
cancoffee|캔커피|음료|0.2|잠을 조금 미룰 수 있다.
edrink|에너지드링크|음료|0.25|잠을 미루는 대신 나중에 더 피곤하다.
milk|우유|음료|0.5|냉장고가 꺼지면 하루를 못 간다.
cola|콜라|음료|0.5|당과 카페인.
beer|캔맥주|음료|0.36|마시면 목은 축인다. 취한다.
soju|소주|음료|0.5|마시면 취한다. 소독용으로는 못 쓴다.
pet|빈 페트병|음료|0.03|정수기에서 물을 받아 둘 수 있다.
band|밴드|의약|0.02|긁힌 상처에 붙인다.
bandage|압박붕대|의약|0.05|피를 멎게 하고 삔 곳을 고정한다.
betadine|소독약|의약|0.1|상처가 곪지 않게 한다.
painkiller|해열진통제|의약|0.03|열과 통증을 가라앉힌다.
coldmed|감기약|의약|0.03|기침 소리를 줄여 준다.
digest|소화제|의약|0.03|상한 것을 먹었을 때 조금 도움이 된다.
pas|파스|의약|0.04|근육통에 붙인다.
mask|마스크|의약|0.01|코로나 때문에 다들 갖고 다닌다.
sanitizer|손소독제|의약|0.1|손을 닦는다. 임시 치료제 재료로도 쓴다.
wipes|물티슈|의약|0.25|물 없이 닦을 수 있다.
thermo|체온계|의약|0.05|열이 나는지 확인한다.
ointment|상처 연고|의약|0.02|작은 상처가 덧나지 않게 한다.
vitamin|종합 비타민|의약|0.1|제대로 못 먹는 날이 길어지면 필요하다.
cutter|커터칼|도구|0.04|상자를 뜯고 천을 자른다. 무기로는 못 쓴다.
scissors|가위|도구|0.08|천과 테이프를 자른다.
driver|드라이버 세트|도구|0.3|문고리와 가구를 분해한다.
multitap|멀티탭|도구|0.4|전기가 살아 있는 동안은 쓸모가 있다.
lighter|라이터|도구|0.02|불을 붙인다. 양초나 불쏘시개에 쓴다.
flash|손전등|도구|0.2|건전지가 들어 있다.
battery|건전지|도구|0.1|손전등과 라디오에 쓴다.
candle|양초|도구|0.1|라이터로 불을 붙여서 내려놓는다. 여섯 시간쯤 탄다.
katana|진검|무기|1.1|교수 연구실 진열장에 있던 칼. 날이 서 있다. 가볍고 빠르고 잘 안 무뎌진다.
bow|컴파운드 보우|무기|1.6|양궁부 대회용 활. 소리가 거의 안 난다. 화살이 있어야 한다.
arrow|화살|무기|0.05|컴파운드 보우에 건다.
chainsaw|엔진톱|무기|4.5|조경용. 아주 세지만 소리가 멀리까지 들린다.
bokken|목검|무기|0.6|검도부가 쓰던 것. 손에 잘 붙는다.
sickle|낫|무기|0.4|풀 베던 것. 날이 휘어 있어서 걸어 당긴다.
pickaxe|곡괭이|무기|2.4|무겁고 느리다. 대신 아주 세다.
cleaver|중식도|무기|0.5|중국집 주방에서 쓰던 칼. 넓적하고 무겁다.
lumber|각목|무기|0.8|공사장에서 굴러다니던 것. 몇 번 치면 부러진다.
nailbat|못 박은 배트|무기|1.0|배트에 못을 박았다. 그냥 배트보다 세다.
spear|대걸레 창|무기|0.9|대걸레 자루에 칼을 청테이프로 감았다. 한 발 멀리서 찌른다.
profkey|진열장 열쇠|도구|0.02|꼬리표에 "E동 4층"이라고 적혀 있다.
halligan|할리건 바|무기|2.2|소방관이 문 딸 때 쓰는 쇠지레. 상가 셔터를 금방 딴다. 맞아도 아프다.
etool|야전삽|무기|1.1|예비군 연대 캐비닛에 있던 군용 삽. 날이 서 있고 잘 안 망가진다.
taser|전기충격기|무기|0.3|맞으면 몇 초 굳는다. 스물다섯 번 쓰면 방전된다. 건전지를 넣으면 다시 찬다.
railhammer|선로 점검 해머|무기|3.8|침목에 못 박던 긴 망치. 느리지만 아주 세다.
firekey|구조 장비함 열쇠|도구|0.02|꼬리표에 "차고 장비함"이라고 적혀 있다.
bpmed|혈압약|의약|0.05|처방받은 사람이 먹는 약. 필요한 사람에게 갖다주면 된다.
gasgun|가스총|무기|0.6|청원경비가 차던 가스분사기. 맞은 놈과 그 옆에 있는 놈들이 한동안 굳는다. 가스탄이 있어야 한다.
gasammo|가스탄|무기|0.05|가스총에 넣는다.
whetstone|숫돌|도구|0.4|손에 든 날붙이를 갈아서 내구를 끝까지 채운다. 세 번 쓰면 닳아 없어진다.
woodglue|목공풀|도구|0.3|손에 든 나무 무기의 금 간 데를 붙인다. 내구가 많이 돌아온다.
pgen|이동식 발전기|도구|14.0|휘발유로 돈다. 내려놓고 켜면 둘레 25미터에 전기가 들어온다. 시끄럽다.
powerbank|보조배터리|도구|0.25|폰을 두 번쯤 충전할 수 있다.
cable|충전 케이블|도구|0.04|전기가 들어오는 곳에서 비상조명등을 다시 채운다.
tape|박스테이프|도구|0.2|손에 든 무기에 감으면 내구가 조금 돌아온다.
ducttape|청테이프|도구|0.25|박스테이프보다 질기다.
ties|케이블타이|도구|0.05|한번 조이면 풀리지 않는다.
rope|빨랫줄|도구|0.15|짐을 묶어서 메면 2kg을 더 든다.
hanger|옷걸이|도구|0.05|펴면 철사가 된다.
opener|캔따개|도구|0.05|가방에 있으면 통조림을 깔끔하게 따서 더 든든하게 먹는다.
chopsticks|나무젓가락|도구|0.01|가방에 있으면 라면과 도시락을 제대로 먹는다.
papercup|종이컵 한 줄|도구|0.1|따라 마시면 덜 흘린다. 가방에 있으면 마실 것이 조금 더 찬다.
kettle|전기포트|도구|0.9|전기가 있으면 물을 끓인다.
burner|휴대용 버너|도구|0.9|부탄가스를 끼워서 쓴다.
butane|부탄가스|도구|0.3|버너에 끼운다. 불 가까이 두지 말 것.
pan|프라이팬|도구|0.8|음식을 익힌다. 휘두를 수도 있다.
ext|소화기|도구|3.3|불을 끄고, 뿌려서 시야를 가리고, 휘두를 수 있다.
elight|휴대용 비상조명등|도구|0.4|뽑으면 켜진다. 숙소마다 벽에 달려 있다.
umbrella|장우산|도구|0.4|비를 막고, 급하면 밀어낼 수 있다.
basket|빨래바구니|도구|0.5|많이 담을 수 있지만 두 손이 묶인다.
detergent|세탁 세제|도구|1.0|바닥에 쏟으면 가까이 온 감염자가 미끄러진다.
bleach|락스|도구|1.1|뿌리면 냄새가 독해서 쫓아오던 감염자가 십 초쯤 방향을 잃는다. 그 사이에 빠져나간다.
towel|수건|도구|0.2|닦고, 감고, 찢어서 붕대로 쓴다.
blanket|이불|도구|1.8|덮고 눕는다. 누르면 그 자리에서 잔다.
box|골판지 상자|도구|0.3|뜯어서 불을 붙이면 잠깐 밝다. 라이터가 있어야 한다.
broom|빗자루|도구|0.5|자루가 길다.
mop|대걸레|도구|0.8|자루가 길고 단단하다.
bat|야구방망이|무기|0.9|단단하고 오래 쓴다.
dumbbell|덤벨 5kg|무기|5.0|무거워서 휘두르는 게 느리다.
guitar|통기타|무기|2.0|한두 번 휘두르면 부서진다. 소리가 크다.
stand|책상 스탠드|무기|1.1|전기가 있으면 불이 켜진다. 휘두를 수도 있다.
hoodie|후드티|의류|0.5|얇지만 팔을 가린다.
jumper|과 점퍼|의류|0.7|두껍고 소매가 질기다.
padding|패딩|의류|1.0|밤과 새벽에 필요하다. 물리는 것도 조금 막는다.
jeans|청바지|의류|0.6|질기다.
trpants|트레이닝 바지|의류|0.4|움직이기 편하다.
socks|양말|의류|0.05|젖으면 갈아 신어야 한다.
sneakers|운동화|의류|0.7|오래 뛸 수 있다.
slippers|슬리퍼|의류|0.3|조용하지만 뛸 수 없다.
gloves|목장갑|의류|0.05|유리와 철사를 만질 수 있다.
cap|모자|의류|0.1|비와 햇빛을 가린다.
backpack|백팩|가방|0.7|어깨에 메는 보통 가방.
hikepack|등산 배낭|가방|1.2|깊고 끈이 많다. 꽉 채워도 덜 흔들린다.
ecobag|에코백|가방|0.15|가볍고 얇다. 많이는 안 들어간다.
crossbag|크로스백|가방|0.3|작은 물건을 따로 넣는다.
carrier|캐리어|가방|3.5|많이 들어가지만 바퀴 소리가 크다.
shopbag|종이 쇼핑백|가방|0.08|비에 젖으면 찢어진다.
bookmath|전공서적 (공업수학)|책|1.3|두껍다. 읽으면 졸려서 바로 잘 수 있다.
bookcircuit|전공서적 (회로이론)|책|1.2|전기를 다룰 일이 생기면 읽어 둘 만하다.
bookaid|응급처치 교재|책|0.5|읽어 두면 처치가 빨라진다.
booktoeic|토익 문제집|책|0.9|찢어서 불쏘시개로 쓴다.
novel|소설책|책|0.35|읽으면 기분이 나아진다.
note|노트|책|0.2|기록을 남기거나 찢어서 쓴다.
cookbook|자취 요리책|책|0.5|있는 재료로 먹을 만한 것을 만드는 법.
phone|스마트폰|전자|0.19|통신은 불안정하다. 손전등과 시계로 쓴다.
laptop|노트북|전자|1.6|배터리가 남아 있다. 와이파이는 끊겼다.
earbuds|무선 이어폰|전자|0.05|끼면 주변 소리가 안 들린다.
speaker|블루투스 스피커|전자|0.5|큰 소리를 낼 수 있다.
calc|공학용 계산기|전자|0.15|뜯으면 건전지가 나온다.
usb|USB 메모리|전자|0.01|노트북에 꽂아서 본다.
idcard|학생증|잡화|0.01|도서관과 실습실 출입에 썼다.
cardkey|카드키 (912호)|잡화|0.01|우리 방 문을 연다.
coins|동전 지갑|잡화|0.1|자판기와 코인 세탁기에 쓴다.
pen|필기구|잡화|0.03|밑줄 치면서 읽으면 책이 절반 시간에 읽힌다.
postit|포스트잇|잡화|0.03|지금 있는 곳을 폰 지도에 표시해 둔다.
mirror|손거울|잡화|0.1|모퉁이 너머를 볼 수 있다.
cigar|담배|잡화|0.02|찾는 사람에게 주면 다른 걸 받을 수 있다.
boardgame|보드게임|잡화|0.8|한 판 하면 기분이 나아진다.
earplug|귀마개|잡화|0.01|잠은 잘 오지만 위험하다.
sample|감염 검체|의약|0.05|쓰러진 감염자에게서 얻었다. 다섯 개와 손소독제가 있으면 임시 치료제를 만들 수 있다.
golfclub|골프채|무기|0.4|7번 아이언. 길고 단단하다.
wrench|몽키스패너|무기|0.6|공구 선반에 있던 것. 손에 잘 잡힌다.
knife|주방칼|무기|0.2|주방에서 가져왔다. 빠르지만 가까이 붙어야 한다.
axe|소방 도끼|무기|1.8|소방서 장비실에 있던 것. 무겁고 세다.
bat|야구 배트|무기|0.9|알루미늄이다. 휘두르면 소리가 크게 난다.
hammer|망치|무기|0.6|못 박는 쪽과 빼는 쪽이 있다.
pipe|쇠파이프|무기|1.2|공장 자재. 길어서 닿기 전에 칠 수 있다.
crowbar|빠루|무기|1.4|무겁지만 한 방이 세다.
shovel|삽|무기|1.6|철물점 앞에 세워 두던 것.
cue|당구 큐|무기|0.5|가볍고 길다. 오래는 못 쓴다.
slingshot|새총|무기|0.15|문방구에서 팔던 것. 쇠구슬을 쏜다. 조용하다.
marble|쇠구슬|잡화|0.01|새총에 쓴다.
nailgun|충전 타카|무기|2.4|못을 쏜다. 가까워야 맞는다.
nails|타카핀|잡화|0.01|충전 타카에 쓴다.
baseball|야구공|무기|0.15|던져서 맞히면 잠깐 멈춘다. 다시 주울 수 있다.
pistol|38구경 권총|무기|0.7|지구대 무기고에 있던 것. 소리가 동네 끝까지 간다.
ammo38|38구경 탄|잡화|0.02|권총에 쓴다.
armkey|무기고 열쇠|잡화|0.02|지구대 무기고 문이 이걸로 열린다.
diesel|경유 말통|도구|8.0|20리터짜리. 무겁다. 발전기에 넣을 수 있다.
trainkey|기관사 열쇠|잡화|0.05|열차 운전실 열쇠. 역무실 열쇠함에 있었다.
stationcard|역무원 출입증|잡화|0.01|역무실 문이 이걸로 열린다.
baton|삼단봉|무기|0.5|지구대 장비 보관함에 있던 것.
masterkey|마스터키|잡화|0.05|건물의 잠긴 문과 현관 셔터를 연다. 1층 사감실에 있던 것이다.
cure|임시 치료제|의약|0.1|감염을 가라앉힌다. 만드는 데 든 것을 생각하면 아껴야 한다.
jerryh|휘발유 말통 (반)|도구|4.8|5리터쯤 들어 있다. 차 주유구에 부으면 된다.
jerry0|빈 말통|도구|1.2|10리터짜리 빈 통. 주유소 주유기나 다른 차에서 휘발유를 받아 올 수 있다.
jerryg|휘발유 말통|도구|8.5|10리터가 들어 있다. 차 주유구에 부으면 된다. 무겁다.
hose|고무 호스|도구|0.4|남의 차 기름을 빼낼 때 쓴다. 빈 말통이 같이 있어야 한다.
handpump|수동 펌프|도구|1.1|전기가 나가도 주유소 탱크에서 기름을 퍼 올릴 수 있다.
carkit|차량 공구 세트|도구|2.2|퍼진 차를 한 번 응급 수리할 수 있다. 쓰면 없어진다.
helmet|오토바이 헬멧|의류|1.3|배달 가방에 들어 있던 것. 머리는 확실히 지켜 준다.
firecracker|폭죽|도구|0.2|던져 놓으면 30초쯤 터진다. 근처 감염자가 그쪽으로 몰린다.
radio|휴대용 라디오|전자|0.4|건전지로 돈다. 재난방송이 아직 나온다.
mapbook|시흥시 안내 지도|책|0.1|주민센터에서 나눠 주던 접이식 지도. 누가 볼펜으로 표시를 해 놨다.
tirepump|자전거 펌프|도구|0.6|바람 빠진 자전거를 다시 탈 수 있게 한다.`.split('\n').forEach(l => { const a = l.split('|'); ITEMS[a[0]] = { id: a[0], n: a[1], c: a[2], w: +a[3], d: a[4] }; });

/* 장소와 가구에 따라 나오는 물건이 다르다. [최소, 최대] 번 뽑고, 숫자는 뽑힐 비중 */
const FIXED = { escape: ['flash', 'battery', 'battery', 'ducttape', 'coins', 'coins', 'choco', 'slingshot'], halligan: ['halligan', 'gloves'], etool: ['etool', 'helmet'], taser: ['taser', 'battery', 'battery'], railhammer: ['railhammer'], katana: ['katana'], bow: ['bow', 'arrow', 'arrow', 'arrow'], chainsaw: ['chainsaw', 'gloves'], gun: ['pistol', 'ammo38', 'ammo38', 'baton'], keybox: ['crowbar', 'masterkey', 'elight', 'battery'], hoard: 'ramen ramen ramen cupramen cupramen rice rice tuna tuna ham gim snack snack choco water2 water2 cola'.split(' '), trainkey: ['trainkey'], jerry: ['diesel', 'jerry0', 'handpump', 'hose'] };
const LOOT = {
  'car:trunk': [1, 4, 'water5:6 water2:3 umbrella:6 blanket:3 box:4 shopbag:4 snack:3 tape:2 golfclub:2 rope:2 flash:3 wipes:4 towel:3 jerry0:7 hose:2 carkit:3 sneakers:2 hikepack:1 cancoffee:3 mapbook:1 radio:1 bat:1 crowbar:2'],
  'car:glove': [1, 3, 'wipes:6 mask:6 cancoffee:3 coins:5 cigar:3 lighter:4 pen:4 cable:5 powerbank:1 snack:3 sanitizer:4 flash:2 painkiller:2 mapbook:2 earbuds:1'],
  'taxi:trunk': [1, 3, 'umbrella:5 water5:5 cancoffee:6 wipes:4 carkit:4 jerry0:6 hose:3 towel:3 blanket:2 coins:4'],
  'taxi:glove': [2, 3, 'coins:10 cigar:5 lighter:4 cancoffee:5 cable:5 mask:5 painkiller:2 radio:2 mapbook:2'],
  'truck:trunk': [2, 5, 'pgen:1 box:8 rope:6 ties:5 ducttape:5 gloves:6 jerry0:9 hose:4 carkit:4 wrench:3 hammer:3 crowbar:6 shovel:3 water2:4 cupramen:3 pipe:2 handpump:1'],
  'truck:glove': [1, 3, 'gloves:6 cigar:5 lighter:5 cancoffee:6 coins:5 mask:4 driver:3 tape:3 pen:3'],
  'van:trunk': [2, 5, 'box:6 water2:5 blanket:4 shopbag:4 umbrella:3 snack:5 jelly:4 wipes:4 towel:3 jerry0:5 backpack:2 rope:2 crowbar:2'],
  'kid:trunk': [2, 4, 'jelly:8 snack:7 milk:5 wipes:6 band:5 towel:4 blanket:4 water5:5 thermo:2 backpack:3 umbrella:3'],
  'police:trunk': [2, 4, 'flash:6 gloves:4 bandage:4 betadine:3 water5:4 rope:3 ties:6 elight:4 mask:4 ammo38:1 radio:3'],
  'police:glove': [1, 3, 'pen:5 note:4 cancoffee:4 mask:5 sanitizer:4 radio:2 flash:3'],
  'amb:trunk': [3, 6, 'bandage:9 betadine:7 band:7 painkiller:6 mask:6 sanitizer:6 gloves:4 thermo:4 ointment:5 blanket:4 water5:4 coldmed:3 bookaid:1'],
  'moto:trunk': [1, 3, 'dosirak:6 kimbap:5 chicken:4 cola:6 water5:4 chopsticks:5 wipes:3 helmet:4 gloves:3 powerbank:2 cable:3'],
  'bus:trunk': [2, 5, 'umbrella:6 backpack:3 shopbag:5 water5:5 snack:5 mask:6 earbuds:3 novel:3 coins:4 wipes:4 cancoffee:3 powerbank:1 crossbag:2 ecobag:3'],
  'cvs:counter': [2, 5, 'candle:2 firecracker:2 cupramen:8 ramen:5 snack:8 choco:6 ebar:4 kimbap:5 dosirak:3 bread:4 gim:3 tuna:4 ham:3 jelly:4 battery:3 lighter:2 mask:4 band:2 painkiller:2 coldmed:2 wipes:3 tape:1'],
  'cvs:fridge': [3, 6, 'water5:8 water2:4 cola:5 ion:5 cancoffee:6 edrink:4 milk:3 beer:3 kimbap:4 dosirak:3'],
  'cafe:counter': [1, 3, 'bread:6 coffeemix:4 cancoffee:4 milk:4 papercup:4 jelly:2 choco:3'],
  'cafe:fridge': [1, 3, 'milk:6 water5:4 cola:3 apple:2 gyul:2'],
  'book:books': [1, 3, 'pen:6 note:6 postit:4 tape:4 scissors:3 cutter:3 calc:2 bookmath:3 bookcircuit:3 booktoeic:3 novel:3 battery:2 usb:2'],
  'book:counter': [1, 3, 'pen:5 note:5 postit:5 tape:5 scissors:3 cutter:3 calc:2 battery:3 usb:3 cable:2'],
  'health:closet': [3, 6, 'painkiller:6 coldmed:5 band:6 ointment:5 mask:6 sanitizer:5 vitamin:3 wipes:3'],
  'health:desk': [1, 3, 'pen:3 note:3 mask:5 sanitizer:4 band:3 painkiller:2'],
  'lobby:counter': [1, 2, 'pen:4 note:3 mask:5 sanitizer:5 coins:2 elight:2 battery:2'],
  'bank:counter': [0, 2, 'pen:5 coins:5 note:3 mask:3'],
  'gym:lshelf': [1, 3, 'bokken:2 dumbbell:5 protein:5 ion:5 water5:5 ebar:4 band:3 ointment:3 slippers:2 sneakers:2'],
  'gx:lshelf': [0, 2, 'water5:4 ion:3 band:3 slippers:2 ointment:2'],
  'pp:lshelf': [0, 2, 'water5:4 ion:3 coins:3 snack:2'],
  'golf:lshelf': [1, 2, 'golfclub:8 water5:3 ion:3 cancoffee:2 coins:3'],
  'kara:counter': [1, 3, 'candle:2 coins:6 cola:4 snack:4 beer:3 cancoffee:3 lighter:2 battery:3 earplug:2'],
  'lab:desk': [1, 4, 'laptop:2 cable:5 usb:4 powerbank:3 battery:4 multitap:3 calc:2 pen:3 note:3 coffeemix:4 cupramen:3 tape:3 cutter:3 scissors:2 earbuds:2 stand:2 edrink:3'],
  'lab:lshelf': [1, 3, 'wrench:5 tape:5 cutter:4 battery:5 multitap:3 cable:4 elight:3 box:3 butane:2 burner:1 scissors:2'],
  'startup:desk': [1, 3, 'laptop:2 cable:4 usb:4 powerbank:3 postit:4 pen:3 note:3 coffeemix:3 snack:3 edrink:3'],
  'startup:lshelf': [1, 3, 'wrench:3 tape:4 cutter:4 battery:5 cable:4 box:4 multitap:2 elight:2'],
  'startup:counter': [1, 3, 'water5:5 papercup:5 coffeemix:5 snack:4 choco:3 cancoffee:3'],
  'seminar:counter': [1, 3, 'water5:6 papercup:5 coffeemix:5 snack:3 pen:3 note:3 postit:3'],
  'admin:desk': [2, 4, 'pen:4 note:4 postit:3 tape:2 scissors:3 painkiller:3 band:3 coldmed:2 coffeemix:3 battery:3 cable:2 lighter:1 mask:4 sanitizer:3'],
  'admin:closet': [0, 2, 'note:5 pen:4 tape:3 box:3 battery:2'],
  'rest:counter': [1, 3, 'papercup:5 chopsticks:6 water5:4 gim:3 kimchi:3 wipes:3'],
  'kitchen:counter': [2, 4, 'whetstone:2 cleaver:2 knife:4 pan:4 rice:5 ramen:4 gim:3 gochu:3 kimchi:3 egg:3 tuna:3 ham:3 opener:2 lighter:2 butane:2 burner:2 papercup:2 chopsticks:3'],
  'kitchen:fridge': [2, 5, 'kimchi:4 egg:4 chicken:4 mandu:4 milk:3 water2:4 cola:3 apple:2'],
  'recep:counter': [1, 3, 'water5:5 papercup:4 snack:4 bread:3 cancoffee:3 wipes:2'], 'recep:closet': [1, 3, 'elight:3 battery:4 tape:3 box:3 multitap:2 mask:3'],
  'vip:fridge': [2, 4, 'water5:5 beer:4 cola:3 ion:3 soju:1 jelly:2'], 'vip:closet': [0, 2, 'slippers:3 wipes:3 mirror:2 novel:2'],
  'pantry:counter': [1, 3, 'coffeemix:6 papercup:5 cupramen:3 snack:3 gim:2'], 'pantry:fridge': [1, 3, 'water5:5 milk:3 cola:3 kimchi:2'],
  'mess:counter': [2, 4, 'rice:6 gim:5 kimchi:5 chopsticks:5 papercup:4 water2:3 tuna:3'], 'mess:table': [0, 1, 'papercup:4 chopsticks:4 mask:3 wipes:2'],
  'foodc:counter': [2, 4, 'ramen:6 rice:5 mandu:4 egg:3 ham:3 gochu:3 pan:2 knife:2 opener:2 butane:2 burner:1 cola:3'], 'foodc:fridge': [2, 5, 'mandu:5 chicken:4 egg:4 kimchi:3 milk:3 cola:4 water2:3'],
  '*:tvst': [0, 2, 'candle:2 cable:4 battery:4 earbuds:2 powerbank:2 lighter:2 tape:2 scissors:2 note:2'], '*:table': [0, 2, 'candle:2 cupramen:3 snack:3 cancoffee:3 lighter:2 wipes:2 pen:2'],
  '*:sink': [1, 3, 'knife:3 pan:3 ramen:5 rice:4 tuna:3 gim:3 coffeemix:3 wipes:3 lighter:2 scissors:2 butane:2'], '*:stove': [0, 2, 'pan:4 butane:4 burner:2 lighter:3'],
  '*:gond': [1, 4, 'snack:6 choco:4 ramen:5 cupramen:5 tuna:3 wipes:3 battery:3 tape:2'], '*:register': [0, 2, 'coins:6 pen:3 lighter:3 mask:3 cutter:2 tape:2'],
  '*:showcase': [0, 2, 'bread:5 choco:3 jelly:3'], '*:pcdesk': [0, 2, 'earbuds:4 cable:4 cancoffee:3 cupramen:3 snack:3 powerbank:2 lighter:2'],
  '*:schooldesk': [0, 1, 'pen:5 note:5 scissors:2 snack:2 cutter:2 baseball:1'], '*:locker': [0, 2, 'hoodie:3 towel:3 sneakers:2 snack:3 water5:3 band:2 umbrella:2 bat:1 baseball:1'],
  '*:machine': [0, 2, 'wrench:4 hammer:3 pipe:3 tape:3 cutter:3'], '*:pallet': [0, 2, 'lumber:3 box:5 tape:4 water5:3 pipe:2 cupramen:2 jerry0:3 crowbar:2'], '*:rack': [1, 3, 'pgen:1 box:5 tape:4 pipe:3 battery:3 butane:2 multitap:2 water5:3 jerry0:4 crowbar:3'],
  '*:bench': [1, 3, 'whetstone:3 woodglue:3 hammer:4 wrench:4 nails:4 crowbar:5 cutter:4 tape:4 nailgun:1 pipe:2'], '*:hbed': [0, 1, 'band:4 mask:3'], '*:med': [1, 4, 'painkiller:5 coldmed:4 band:5 ointment:4 mask:5 sanitizer:4 vitamin:3'],
  '*:mirror': [0, 2, 'scissors:5 towel:4 wipes:3'], '*:pool': [0, 1, 'cue:5 coins:3 lighter:2 cigar:2'], '*:mail': [0, 1, 'note:3 pen:1'], '*:freezer': [0, 2, 'jelly:3 milk:2 water5:2'],
  'hw:gond': [2, 4, 'whetstone:4 woodglue:4 sickle:3 pickaxe:2 lumber:4 candle:2 pgen:1 hammer:5 nails:6 crowbar:7 pipe:4 wrench:4 tape:5 cutter:4 shovel:3 nailgun:2 battery:3 elight:3 jerry0:8 hose:5 handpump:2 carkit:3 tirepump:3'], 'hw:rack': [1, 3, 'whetstone:3 woodglue:3 lumber:4 pickaxe:2 sickle:2 pipe:5 shovel:4 crowbar:3 nails:4 butane:3 burner:2 box:3'], 'hw:bench': [2, 3, 'nailgun:4 nails:5 hammer:4 wrench:3'],
  'sport:gond': [1, 3, 'bokken:3 tirepump:4 helmet:3 bat:5 baseball:6 golfclub:2 hikepack:2 backpack:2 sneakers:4 towel:3 dumbbell:2 ion:3'], 'sport:showcase': [1, 2, 'baseball:5 bat:3'], 'sport:locker': [1, 2, 'bokken:2 bat:4 baseball:4 sneakers:3'],
  'stat:gond': [1, 3, 'woodglue:4 slingshot:3 marble:5 pen:5 note:5 scissors:4 cutter:4 tape:4 battery:3 baseball:1'], 'stat:showcase': [1, 2, 'slingshot:4 marble:6'],
  'cvs:gond': [2, 5, 'candle:2 cupramen:8 ramen:5 snack:8 choco:6 ebar:4 bread:4 gim:3 tuna:4 ham:3 jelly:4 battery:3 lighter:2 mask:4 band:2 wipes:3'], 'cvs:register': [1, 3, 'lighter:4 cigar:4 coins:4 battery:3 mask:3 painkiller:2 coldmed:2'], 'cvs:freezer': [0, 2, 'jelly:3 milk:2'],
  'pharm:gond': [2, 4, 'painkiller:5 coldmed:5 band:5 mask:6 sanitizer:5 vitamin:4 ointment:3'], 'bakery:showcase': [2, 4, 'bread:8 choco:2 jelly:2'], 'cafe2:showcase': [1, 3, 'bread:5 choco:3 cancoffee:3'], 'cafe2:sink': [1, 2, 'coffeemix:5 milk:3 water5:3'],
  'eat:sink': [1, 3, 'whetstone:2 cleaver:3 knife:4 pan:3 rice:5 ramen:3 gim:3 tuna:2 butane:3 lighter:2'], 'eat:fridge': [1, 3, 'water5:5 cola:4 beer:3 ham:3 milk:2 kimbap:2'], 'bar:fridge': [2, 4, 'beer:8 cola:3 water5:3 ion:2'],
  'factory:machine': [0, 2, 'wrench:5 hammer:4 pipe:4 crowbar:4 tape:3'], 'labu:bench': [1, 3, 'wrench:4 hammer:3 nails:3 nailgun:1 cutter:4 tape:4 cable:3 battery:3'],
  'daiso:gond': [2, 5, 'whetstone:2 woodglue:3 candle:5 firecracker:3 radio:2 tirepump:2 tape:6 battery:6 cable:4 scissors:4 cutter:4 lighter:4 towel:3 ecobag:3 multitap:3 elight:4 hammer:2 marble:2 slingshot:1 box:3 wipes:4 mask:4 butane:2 note:2 pen:2'],
  'cosme:gond': [1, 4, 'mask:6 sanitizer:6 wipes:6 vitamin:4 band:4 towel:2 painkiller:1'], 'elec:showcase': [1, 3, 'powerbank:5 earbuds:4 cable:5 battery:5 multitap:3 elight:3'],
  '*:hsafe': [1, 3, 'coins:6 battery:4 flash:2 painkiller:2 lighter:2 candle:2'],
  'emfresh:showcase': [2, 4, 'apple:7 gyul:7 kimchi:4 bread:3 water5:2'], 'emfresh:gond': [2, 4, 'apple:5 gyul:5 kimchi:5 gim:4 rice:5 cereal:3'], 'emfresh:pallet': [2, 4, 'apple:6 gyul:6 water2:4 rice:5 box:2'],
  'emmeat:showcase': [1, 3, 'ham:6 chicken:6 kimchi:2'], 'emmeat:freezer': [2, 4, 'chicken:7 ham:5 jelly:3 water5:2'], 'emmeat:sink': [1, 2, 'cleaver:5 knife:5 whetstone:3 gloves:3 towel:2'], 'emmeat:fridge': [2, 4, 'ham:5 chicken:5 milk:3 kimchi:3'],
  'emcold:fridge': [2, 5, 'milk:7 water5:5 cola:4 ion:4 cancoffee:4 kimchi:3'], 'emcold:freezer': [2, 4, 'chicken:5 jelly:5 ham:4 water5:3'],
  'emcheck:register': [1, 3, 'coins:8 shopbag:6 lighter:3 battery:4 mask:4 choco:4 pen:2 cutter:2'], 'emcheck:gond': [2, 4, 'choco:6 battery:5 lighter:4 mask:5 wipes:4 shopbag:4 cancoffee:3'],
  'emproc:gond': [3, 6, 'ramen:8 cupramen:8 tuna:6 ham:5 rice:6 snack:6 choco:5 cereal:5 coffeemix:4 gim:4 ebar:4 jelly:3 opener:1 chopsticks:2 papercup:2'], 'emproc:pallet': [3, 5, 'water2:8 ramen:6 rice:5 cupramen:5 box:3'],
  'emliq:gond': [2, 5, 'soju:7 beer:6 cola:5 ion:5 edrink:5 cancoffee:5 water5:4 opener:2 papercup:3'], 'emliq:fridge': [2, 5, 'beer:7 cola:6 ion:5 water5:6 edrink:4 milk:2'], 'emliq:pallet': [3, 5, 'water2:9 cola:4 beer:4 box:3'],
  'emtoy:gond': [2, 4, 'boardgame:6 baseball:5 marble:5 slingshot:3 firecracker:4 pen:5 postit:5 scissors:4 cutter:4 tape:4 calc:3 novel:3'],
  'emhome:gond': [3, 5, 'detergent:5 bleach:5 wipes:6 towel:6 candle:5 lighter:5 tape:5 ducttape:4 rope:4 mop:4 blanket:4 sanitizer:5 band:5 mask:6 papercup:3 chopsticks:3 opener:2 butane:4 box:3'], 'emhome:rack': [2, 4, 'blanket:5 mop:4 box:6 rope:4 carrier:2 shopbag:4 umbrella:4'],
  'emelec:showcase': [2, 4, 'flash:6 battery:7 powerbank:6 cable:6 earbuds:5 radio:4 elight:4 calc:3 laptop:2 usb:4'], 'emelec:tvst': [1, 3, 'cable:6 multitap:5 battery:5 usb:4 earbuds:3'], 'emelec:gond': [2, 4, 'battery:8 flash:5 multitap:5 cable:5 powerbank:4 elight:4 stand:3'], 'emelec:rack': [1, 3, 'multitap:5 box:4 radio:3 stand:3 laptop:1'],
  'emcamp:rack': [2, 4, 'pgen:4 jerry0:7 hikepack:4 blanket:4 shovel:4 axe:3 burner:4 butane:5 crowbar:3 hammer:3 nails:3'], 'emcamp:gond': [2, 5, 'candle:5 butane:6 flash:5 battery:5 elight:4 rope:5 knife:4 lighter:5 whetstone:4 woodglue:3 ducttape:4 tape:4 wrench:3'], 'emcamp:showcase': [1, 3, 'knife:6 axe:4 flash:4 sickle:3 whetstone:3'],
  'emcloth:gond': [2, 4, 'hoodie:6 jumper:5 padding:5 jeans:6 trpants:5 sneakers:5 cap:4 socks:6 gloves:4'], 'emcloth:closet': [2, 4, 'padding:6 jumper:5 backpack:5 crossbag:3 ecobag:3 gloves:3 cap:3'], 'emcloth:mirror': [0, 2, 'cap:3 socks:3 scissors:2'],
  'emsport:gond': [2, 4, 'bat:6 baseball:6 golfclub:4 dumbbell:3 sneakers:5 trpants:4 helmet:4 ion:3 protein:4 bokken:2'], 'emsport:locker': [1, 3, 'bat:5 helmet:5 gloves:4 hikepack:3 backpack:3 sneakers:3'], 'emsport:showcase': [1, 3, 'golfclub:5 bat:4 baseball:5 slingshot:2'], 'emsport:rack': [1, 3, 'hikepack:5 dumbbell:4 bat:3 box:3'],
  'emfc:fridge': [2, 4, 'cola:6 water5:5 kimchi:4 ham:3 milk:2'], 'emfc:sink': [1, 3, 'knife:5 pan:4 cleaver:3 towel:3 chopsticks:4 papercup:4'],
  'emcs:counter': [1, 3, 'coins:6 pen:4 postit:3 tape:4 cutter:3 band:3 mask:4 flash:2 battery:3'], 'emcs:locker': [1, 3, 'backpack:4 umbrella:4 shopbag:4 hoodie:3 powerbank:2 coins:3'],
  'atrium:counter': [0, 2, 'pen:4 postit:3 coins:3 mask:3 flash:2'], 'lounge2:tvst': [0, 1, 'cable:3 coins:2'],
  'comic:books': [1, 3, 'novel:8 boardgame:2 note:2 snack:2'], 'comic:gond': [2, 4, 'cupramen:7 snack:6 choco:4 jelly:3 cancoffee:4'], 'comic:fridge': [1, 3, 'cola:5 water5:4 ion:3 milk:2'],
  'board:gond': [2, 4, 'boardgame:8 snack:4 marble:3 pen:3 postit:2 coins:2'], 'board:fridge': [1, 3, 'cola:5 water5:4 beer:3 cancoffee:3'],
  'arcade:gond': [2, 4, 'firecracker:4 baseball:4 marble:4 slingshot:2 earbuds:3 choco:4 jelly:3 coins:4 powerbank:2'], 'arcade:register': [2, 4, 'coins:9 lighter:2 pen:2 battery:3'],
  'scafe:sdesk': [0, 3, 'pen:6 postit:4 earplug:4 cancoffee:3 edrink:3 stand:2 cable:3 note:4 powerbank:2 calc:2 choco:3 bookaid:1'], 'scafe:books': [1, 3, 'bookmath:4 booktoeic:5 bookaid:3 cookbook:2 novel:2 note:3'],
  'sauna:locker': [1, 3, 'towel:8 slippers:4 hoodie:3 jeans:3 sneakers:3 coins:4 wipes:3 socks:4 powerbank:2 cigar:2 lighter:2 crossbag:2'], 'sauna:fridge': [2, 4, 'water5:6 ion:5 milk:3 cola:3 cancoffee:3'],
  'sgolf:locker': [2, 4, 'golfclub:9 gloves:5 cap:4 sneakers:3 water5:3 towel:3 ion:2'],
  'cloth:gond': [2, 4, 'hoodie:6 jumper:5 padding:4 jeans:6 trpants:5 sneakers:5 cap:4 socks:6 gloves:3'], 'cloth:closet': [2, 4, 'padding:6 jumper:5 backpack:4 crossbag:3 ecobag:3 gloves:3 cap:3'],
  'butcher:showcase': [1, 3, 'ham:6 chicken:5 cleaver:4 knife:4'], 'butcher:freezer': [1, 3, 'chicken:6 ham:5 water5:2'], 'butcher:fridge': [1, 3, 'ham:5 chicken:4 kimchi:3 cola:2'], 'butcher:sink': [1, 2, 'cleaver:5 knife:5 whetstone:4 towel:3 gloves:3'],
  'camp:gond': [2, 5, 'candle:5 butane:6 flash:5 battery:5 elight:4 blanket:4 rope:5 knife:4 lighter:5 water2:3 ramen:4 tuna:3 whetstone:3 jerry0:4 ducttape:3'], 'camp:rack': [2, 4, 'hikepack:5 blanket:4 pgen:3 jerry0:5 shovel:4 axe:3 burner:3 butane:4 lumber:2'], 'camp:showcase': [1, 3, 'knife:6 axe:4 flash:4 slingshot:3 sickle:2 whetstone:3'],
  'dojo:locker': [1, 3, 'bokken:7 gloves:5 helmet:3 towel:5 water5:3 ion:3 band:3 pas:3'], 'dojo:rack': [2, 4, 'bokken:9 lumber:3 towel:2'],
  'gosi:desk': [1, 4, 'pen:6 note:5 booktoeic:4 bookmath:2 cable:4 powerbank:3 earbuds:3 cupramen:5 coffeemix:4 edrink:3 painkiller:3 band:2 mask:4 lighter:2 cigar:2 coins:3 battery:2 laptop:1 calc:2'], 'gosi:closet': [1, 4, 'hoodie:6 jeans:5 trpants:4 socks:6 towel:5 backpack:3 umbrella:3 blanket:3 padding:2 slippers:3'], 'gosi:fridge': [1, 3, 'water5:5 kimchi:4 milk:2 tuna:3 cola:2 beer:2'],
  'escape:closet': [1, 3, 'flash:5 battery:4 rope:3 coins:3 candle:3 tape:3'], 'escape:lshelf': [1, 3, 'flash:4 candle:4 note:3 scissors:3 cutter:3 lighter:2'], 'escape:desk': [1, 2, 'pen:5 postit:4 note:4 calc:2 coins:2'], 'escape:books': [0, 2, 'novel:4 note:4 bookmath:1'],
  'firest:locker': [1, 3, 'axe:4 elight:4 band:4 ext:3 towel:2 water5:3 mask:3'], 'firest:rack': [1, 3, 'pgen:2 candle:2 ext:5 axe:2 elight:3 battery:3 tape:3 pipe:2 crowbar:4 jerry0:4'], 'garage:rack': [1, 3, 'whetstone:3 pgen:2 wrench:5 pipe:3 crowbar:6 tape:4 battery:3 butane:2 jerry0:6'],
  'ffood:fridge': [1, 3, 'cola:6 water5:3 ham:3 bread:4 milk:2'], 'cinema:showcase': [1, 3, 'snack:6 cola:4 choco:3 jelly:3'], 'hroom:fridge': [1, 2, 'water5:5 beer:3 cola:3 cancoffee:3'], 'hotel:fridge': [1, 2, 'water5:5 beer:3 cola:3 cancoffee:3'],
  'soffice:desk': [1, 3, 'pen:4 note:4 coffeemix:4 elight:3 battery:3 mask:3 cancoffee:2'], 'mech:lshelf': [1, 3, 'lumber:2 wrench:5 tape:4 battery:4 elight:3 cable:3 box:2'],
  'mart:counter': [2, 4, 'ramen:8 cupramen:6 rice:6 tuna:6 ham:5 gim:5 snack:6 choco:4 bread:3 jelly:3 wipes:3 coffeemix:3'], 'mart:fridge': [2, 5, 'water5:8 water2:5 ion:5 cola:5 milk:3 beer:4 cancoffee:4'], 'mart:lshelf': [2, 4, 'butane:5 burner:3 battery:5 lighter:4 tape:4 towel:3 ecobag:3 multitap:2 scissors:2 box:3'],
  'pharm:closet': [3, 6, 'painkiller:6 coldmed:5 band:6 ointment:5 mask:6 sanitizer:5 vitamin:3 wipes:3 bpmed:3'], 'pharm:counter': [1, 3, 'vitamin:4 band:4 mask:4 sanitizer:4 pen:2 bpmed:2'],
  'gasr:counter': [2, 4, 'cancoffee:6 snack:5 choco:4 lighter:4 cigar:3 water5:5 ebar:3 battery:3'], 'gasr:lshelf': [1, 3, 'wrench:5 tape:4 butane:4 burner:2 box:3 multitap:2 elight:3 jerry0:8 crowbar:3'], 'gasr:fridge': [2, 4, 'water5:6 cancoffee:5 ion:4 cola:4 edrink:3'],
  'police:desk': [1, 3, 'pen:4 note:4 elight:4 battery:4 coffeemix:3 band:3 mask:3'], 'police:closet': [1, 3, 'baton:5 elight:4 battery:4 band:4 tape:2'], 'police:counter': [0, 2, 'pen:5 note:4 mask:4 sanitizer:3'],
  'office:closet': [0, 2, 'note:5 pen:4 tape:3 battery:2'], 'office:books': [0, 2, 'note:5 pen:3 postit:3 novel:2'],
  'parcel:lshelf': [1, 3, 'box:6 snack:3 cereal:2 protein:3 vitamin:3 sneakers:2 backpack:2 hikepack:1 powerbank:3 cable:3 earbuds:2 multitap:2 novel:2 boardgame:1 mask:3 sanitizer:3 tuna:2 ham:2 water2:2 dumbbell:1 pan:1'],
  'office:desk': [2, 4, 'pen:4 note:4 postit:3 tape:2 scissors:3 painkiller:3 band:3 coldmed:2 coffeemix:3 battery:3 cable:2 lighter:1 mask:4 sanitizer:3'],
  'dorm:desk': [1, 4, 'pen:8 note:6 bookmath:3 bookcircuit:3 booktoeic:3 cable:5 powerbank:3 earbuds:3 usb:2 cutter:4 scissors:4 tape:3 postit:5 calc:2 painkiller:3 coldmed:2 band:3 mask:6 sanitizer:4 edrink:3 choco:4 snack:3 cupramen:2 coffeemix:3 lighter:1 cigar:1 battery:2 stand:2 laptop:1 idcard:2 coins:2 vitamin:2 earplug:2 mirror:1 novel:2 thermo:1 ointment:2'],
  'dorm:closet': [2, 5, 'hoodie:6 jumper:3 padding:3 jeans:5 trpants:4 socks:7 towel:6 cap:3 backpack:3 hikepack:1 ecobag:4 crossbag:2 carrier:2 hanger:8 umbrella:4 bat:1 blanket:3 shopbag:4 gloves:1 dumbbell:1 guitar:1'],
  'dorm:bed': [0, 3, 'water2:4 cupramen:4 ramen:3 rice:4 snack:4 beer:3 soju:2 kettle:2 burner:1 butane:1 pan:1 dumbbell:2 carrier:2 sneakers:3 slippers:4 pet:4 cereal:2 tuna:3 ham:2 protein:1 boardgame:2 multitap:3 box:3'],
  'dorm:fridge': [1, 4, 'water5:6 milk:4 cola:4 ion:4 cancoffee:4 edrink:3 beer:3 kimchi:3 egg:2 kimbap:3 dosirak:2 chicken:3 apple:2 gyul:3 mandu:2 jelly:2 gochu:2'],
  'dorm:shoe': [1, 3, 'sneakers:6 slippers:6 umbrella:5 socks:3 shopbag:3 broom:2'],
  'laundry:washer': [0, 3, 'towel:6 hoodie:4 jeans:3 trpants:4 socks:6 coins:1 blanket:2'],
  'laundry:lshelf': [2, 4, 'detergent:6 bleach:3 basket:5 hanger:5 rope:3 broom:3 mop:3 gloves:3 wipes:2'],
  'lounge:counter': [2, 5, 'papercup:6 chopsticks:6 coffeemix:6 cupramen:4 ramen:2 rice:2 gim:3 opener:2 scissors:2 wipes:3 bread:2 cereal:2 lighter:1'],
  'lounge:table': [0, 2, 'snack:4 pet:5 boardgame:2 novel:2 cancoffee:3 note:2 papercup:3 speaker:1'],
  'lounge:fridge': [2, 6, 'water5:5 milk:4 cola:3 ion:3 kimchi:4 egg:3 dosirak:4 kimbap:3 chicken:2 apple:2 mandu:3 gochu:2 beer:1'],
  'study:books': [2, 5, 'bookmath:4 bookcircuit:4 booktoeic:5 bookaid:2 cookbook:1 novel:3 note:3'],
  'study:sdesk': [0, 3, 'pen:6 postit:4 earplug:4 cancoffee:3 edrink:3 stand:2 cable:3 note:4 powerbank:1 calc:2 choco:3'],
  'corridor:trash': [1, 4, 'pet:8 shopbag:4 box:5 chopsticks:2'],
};
const HOME = {      // 우리 방의 기본 용품: 매 판 같다
  fridge: 'water5 water5 water5 water5 milk cancoffee cancoffee',
  bed0: 'cupramen cupramen cupramen cupramen cupramen cupramen rice rice rice tuna tuna snack snack',
  bed1: 'slippers box', bed2: 'multitap',
  desk0: 'painkiller band band sanitizer mask mask mask mask mask cutter tape powerbank cable',
  desk1: 'pen note bookmath ebar ebar', desk2: 'pen postit scissors coldmed',
  closet: 'hoodie padding towel towel ecobag umbrella', shoe: 'sneakers slippers umbrella',
  bed3: 'box slippers', desk3: 'pen postit cable earbuds',
};
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- 저장되는 상태 ---------- */
const S = { seed: 0, scene: 'in', inv: [], conts: {}, doors: {}, x: 0, y: 0, wx: 0, wy: 0, min: 520, day: 0, hunger: 80, thirst: 75, fatigue: 90, hp: 100, inf: 0, infHold: 0, zf: {}, floor: 9, fl: {}, ev: {}, mute: false, mv: {}, notes: {}, log: [], seenF: { 9: 1 }, drops: [], deaths: 0, ch: { name: '학생', hair: 0, hc: 0, jk: 0, pt: 0, mj: 0, tr: [], rr: 3 } };
const SAVE = 'hugang-save-v1', CARRY = 15;
const has = t => !!(S.ch && S.ch.tr && S.ch.tr.indexOf(t) >= 0);
const BAGS = { shopbag: 2, ecobag: 4, crossbag: 5, backpack: 10, hikepack: 16, carrier: 20 };   // 메면 더 들 수 있는 무게(kg). 한 번에 하나만 멘다
const bagOf = () => (S.bag && S.inv.indexOf(S.bag) >= 0 ? S.bag : null);
const carry = () => CARRY + (S.fl.tied ? 2 : 0) + (bagOf() ? BAGS[bagOf()] : 0) + (has('gym') ? 5 : 0) - (has('weak') ? 3 : 0);
function save() { S.x = pl.x; S.y = pl.y; S.min = gameMin; S.day = gameDay; try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch (e) { /* 저장소를 못 쓰는 환경이면 이번 접속 동안만 유지 */ } }
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (d && d.seed) return d; } catch (e) { } return null; }
/* 옷: [입는 자리, 방어, 한마디, 몸 색]. 입은 옷은 무게로 치지 않는다 */
const WEARS = {
  hoodie: ['top', 8, '', ['#7b828a', '#7b828a']], jumper: ['top', 14, '', ['#2f3f6a', '#e9e6df']], padding: ['top', 22, '', ['#22262b', '#2b3038']],
  jeans: ['bot', 10, '', ['#3f5f8a']], trpants: ['bot', 4, '달릴 때 기력이 덜 준다', ['#3a3f46']],
  sneakers: ['shoe', 2, '달리기가 조금 빠르다', ['#ebe8e1']], slippers: ['shoe', 0, '발소리가 작다. 대신 못 달린다', ['#2b2f36']],
  gloves: ['hand', 4, '맨손으로 칠 때 더 세다', ['#e9e2d2']], cap: ['head', 3, '', ['#26335a']], helmet: ['head', 9, '', ['#2b2f35']], socks: ['sock', 1, '', null],
};
const WSLOT = [['top', '상의'], ['bot', '하의'], ['shoe', '신발'], ['hand', '장갑'], ['head', '모자'], ['sock', '양말']];
const wearing = id => !!(S.wear && S.wear[WEARS[id][0]] === id);
const defOf = () => { let d = 0; if (S.wear) for (const k in S.wear) if (S.wear[k]) d += WEARS[S.wear[k]][1]; return d; };
const wornW = () => { let w = 0; if (S.wear) for (const k in S.wear) if (S.wear[k]) w += ITEMS[S.wear[k]].w; return w; };
const invWeight = () => S.inv.reduce((s, id) => s + ITEMS[id].w, 0) - wornW();
function wearSet(id, on, quiet) {                       // 입거나 벗는다
  if (!S.wear) S.wear = {}; if (!S.wearOff) S.wearOff = {}; const sl = WEARS[id][0];
  if (on) { S.wear[sl] = id; delete S.wearOff[sl]; if (!quiet) toast(eul(ITEMS[id].n) + ' ' + (sl === 'shoe' || sl === 'sock' ? '신었다' : sl === 'hand' ? '꼈다' : sl === 'head' ? '썼다' : '입었다') + '.' + (WEARS[id][1] ? ' 방어 ' + defOf() + '%.' : ''), 2400); }
  else { S.wear[sl] = null; S.wearOff[sl] = 1; }
  applyLook();
}
function syncWear() {                                   // 입은 옷이 가방에서 없어졌으면 벗은 것. 빈 자리는 주운 옷으로 알아서 채운다(슬리퍼는 빼고)
  if (!S.wear) S.wear = {}; if (!S.wearOff) S.wearOff = {}; let ch = false;
  for (const k in S.wear) if (S.wear[k] && S.inv.indexOf(S.wear[k]) < 0) { S.wear[k] = null; ch = true; }
  for (const id in WEARS) { const sl = WEARS[id][0]; if (id === 'slippers' || S.wearOff[sl] || S.inv.indexOf(id) < 0) continue; const cur = S.wear[sl]; if (!cur || WEARS[id][1] > WEARS[cur][1] && !S.wearM) { if (cur === id) continue; wearSet(id, true, !started || sheetOpen || fading || !!cur); ch = false; } }
  if (ch) applyLook();
}

function lootOf(o) {
  if (S.conts[o.id]) return S.conts[o.id];
  let L = [];
  if (o.home) L = HOME[o.home].split(' ');
  else if (o.fix) { L = FIXED[o.fix].slice(); if (o.fix === 'jerry' && typeof S.floor === 'string' && S.floor.slice(0, 2) === 'gs') { if (!S.keys) S.keys = {}; S.keys[S.floor] = '주유소 앞에 세워 둔 승용차'; L.push('ck:' + S.floor); } }
  else if (o.cont === 'fire') { L = ['ext']; if (mulberry(strHash(S.seed + o.id))() < 0.6) L.push('elight'); }
  else {
    const T = LOOT[o.room + ':' + o.cont] || LOOT['dorm:' + o.cont] || LOOT['*:' + o.cont];
    if (T) {
      const R = mulberry(strHash(S.seed + o.id)), E = T[2].split(' ').map(e => e.split(':')), tot = E.reduce((s, e) => s + +e[1], 0), rich = isB(S.floor) && bOf(S.floor).shut0, n = T[0] + Math.floor(R() * (T[1] - T[0] + 1)) + (rich ? 2 : 0);   // 셔터를 따고 들어간 가게는 아무도 안 털어서 물건이 많다
      for (let k = 0; k < n; k++) { let r = R() * tot; for (const e of E) { r -= +e[1]; if (r <= 0) { L.push(e[0]); break; } } }
      if (rich && R() < 0.3) L.push(RARE[(R() * RARE.length) | 0]);
    }
  }
  L = L.flatMap(id => BUNDLE[id] ? Array(BUNDLE[id]).fill(id) : [id]);   // 탄은 한 묶음씩
  if (o.extra) L.push(...o.extra); { const g = { katana: 'lg1', bow: 'lg2', chainsaw: 'lg3', halligan: 'lg4', etool: 'lg5', taser: 'lg6', railhammer: 'lg7' }[o.fix]; if (g) S.fl[g] = 1; }
  if (o.note) L.push('n:' + o.note);                    // 이 자리에 놓인 기록
  return S.conts[o.id] = L;
}

/* ---------- 실내: TIP 생활관 9층 ----------
   한 칸이 1m. 층 구조는 실제 도면이 아니라 "가운데 복도 양쪽으로 호실"이라는 일반적인 기숙사 배치로 짠 것 */
const FUR = {
  bedh: { n: '침대', h: 0.5, c: '#d8d2c4', cont: 'bed', label: '침대 밑' }, bedf: { n: '침대', h: 0.5, c: '#d8d2c4', act: '침대에 누워서 자기' },
  desk: { n: '책상', h: 0.75, c: '#b08a5f', cont: 'desk', label: '책상 서랍' },
  closet: { n: '옷장', h: 1.9, c: '#c9b28f', cont: 'closet', label: '옷장' },
  shoe: { n: '신발장', h: 0.9, c: '#a9a59c', cont: 'shoe', label: '신발장' },
  fridge: { n: '냉장고', h: 0.9, c: '#e4e5e1', cont: 'fridge', label: '냉장고' },
  washer: { n: '세탁기', h: 1.7, c: '#dfe2e4', cont: 'washer', label: '세탁기' },
  lshelf: { n: '선반', h: 1.6, c: '#9aa0a6', cont: 'lshelf', label: '세탁실 선반' },
  counter: { n: '수납장', h: 0.9, c: '#c8c2b4', cont: 'counter', label: '수납장' },
  table: { n: '테이블', h: 0.72, c: '#cdbd9d', cont: 'table', label: '테이블 위' },
  sofa: { n: '소파', h: 0.45, c: '#6f7f8c', act: '소파에 누워서 자기' },
  water: { n: '정수기', h: 1.15, c: '#dfe3e6', act: '물 받기' },
  vend: { n: '자판기', h: 1.9, c: '#a8452f', act: '살펴보기' },
  books: { n: '책장', h: 1.9, c: '#8f7352', cont: 'books', label: '책장' },
  sdesk: { n: '열람석', h: 1.15, c: '#b89a72', cont: 'sdesk', label: '열람석' },
  fire: { n: '소화전', h: 1.3, c: '#b33a2e', cont: 'fire', label: '소화전함' },
  trash: { n: '분리수거함', h: 0.85, c: '#6f8f7a', cont: 'trash', label: '분리수거함' },
  elev: { n: '엘리베이터', h: 2.3, c: '#aab0b5', act: '버튼 누르기' },
  dirb: { n: '층별 안내판', h: 2, c: '#2b3a4a', act: '층별 안내 보기' },
  stairs: { n: '계단', h: 0.5, c: '#b7b2a6', act: '아래층으로 내려가기' },
  exit: { n: '현관', h: 2.1, c: '#8c9499', act: '현관으로 나가기' },
  prop: { n: '', h: 1, c: '#8c9499' },
};
const IN = { w: 36, h: 16, t: null, room: null, o: null, list: [], doors: [], labels: [], drops: [] };
const FLOORC = { mart: '#d2cfc4', hall: '#c4c6c2', plat: '#b3b6b8', soffice: '#b9b09a', mech: '#9aa0a2', pharm: '#d7dbd8', gasr: '#c9c5ba', police: '#b8bcc2', recep: '#c8bfae', vip: '#b7a58c', pantry: '#c8ccce', mess: '#cfc9b8', foodc: '#c6c2b6', art: '#6e5a5a', office: '#b9b09a', cvs: '#d6d3c8', parcel: '#b5b0a4', cafe: '#c9b79a', book: '#c2b8a3', health: '#cfd6d4', lobby: '#c9c5ba', bank: '#b9bcc0', gym: '#7f858c', golf: '#6f8f6a', gx: '#c4a77d', kara: '#5b5470', pp: '#8a97a0', garden: '#8f9a80', lab: '#b3b8bb', seminar: '#bfb7a6', startup: '#c7c0ae', admin: '#b9b5aa', rest: '#c9b99c', kitchen: '#c8ccce', dorm: '#cdbb9f', home: '#cdbb9f', corridor: '#b7bab5', core: '#b0b3ae', laundry: '#c3ccd0', lounge: '#d2c4a6', study: '#8f9aa3' };
const BLANKET = ['#6f8fa8', '#a8736f', '#7d9a78', '#a89a6f', '#8a7da8', '#9a9ea3'];
/* 층별 구성은 학교 생활관 안내의 층별 시설을 따른다:
   7~17층 생활관(다목적실·세탁실·독서실), 6층 스포츠플라자(헬스·GX·실내골프·코인노래방·탁구장·옥상정원),
   3~5층 엔지니어링하우스(기업연구소·창업교육센터·세미나실), 2층 행정(학생처 등)과 레스토랑,
   1층 로비(안내데스크·사감실·건강지원실·편의점·카페·서점·택배보관실·세탁소·라운지). 방 배치와 크기는 지어낸 것이다. */
const PLAN = {
  dorm: [['dorm', 'dorm', 'dorm', 'core', 'dorm', 'dorm', 'dorm'], ['dorm', 'dorm', 'dorm', 'laundry', 'lounge', 'lounge', 'study']],
  6: [['gym', 'gym', 'gym', 'core', 'golf', 'golf', 'gx'], ['kara', 'kara', 'pp', 'pp', 'garden', 'garden', 'garden']],
  eh: [['lab', 'lab', 'seminar', 'core', 'lab', 'lab', 'lab'], ['lab', 'lab', 'startup', 'startup', 'seminar', 'lab', 'lab']],
  2: [['admin', 'admin', 'admin', 'core', 'admin', 'study', 'study'], ['rest', 'rest', 'kitchen', 'admin', 'admin', 'admin', 'admin']],
  1: [['cvs', 'cvs', 'cafe', 'core', 'book', 'parcel', 'laundry'], ['office', 'health', 'lobby', 'lobby', 'lobby', 'bank', 'lounge']],
  18: [['pantry', 'vip', 'vip', 'core', 'garden', 'garden', 'garden'], ['recep', 'recep', 'recep', 'recep', 'recep', 'recep', 'recep']],
  0: [['kitchen', 'kitchen', 'foodc', 'core', 'foodc', 'foodc', 'art'], ['mess', 'mess', 'mess', 'mess', 'art', 'art', 'art']],
  /* 바깥 건물들. 세 번째 값은 쓰는 칸 수(복도 길이) */
  st1: [['soffice', 'mech', 'core', 'none', 'none', 'none', 'none'], ['hall', 'hall', 'hall', 'hall', 'none', 'none', 'none'], 4],
  st2: [['none', 'none', 'core', 'none', 'none', 'none', 'none'], ['plat', 'plat', 'plat', 'plat', 'plat', 'none', 'none'], 5],
  cv: [['none', 'none', 'none', 'none', 'none', 'none', 'none'], ['cvs', 'cvs', 'none', 'none', 'none', 'none', 'none'], 2],
  ph: [['none', 'none', 'none', 'none', 'none', 'none', 'none'], ['clinic>', 'clinic', 'none', 'none', 'none', 'none', 'none'], 2],
  gs: [['none', 'none', 'none', 'none', 'none', 'none', 'none'], ['gasr', 'gasr', 'none', 'none', 'none', 'none', 'none'], 2],
  pol: [['armory', 'none', 'none', 'none', 'none', 'none', 'none'], ['police', 'police', 'none', 'none', 'none', 'none', 'none'], 2],
  mt: [['none', 'none', 'none', 'none', 'none', 'none', 'none'], ['mart', 'mart', 'mart', 'none', 'none', 'none', 'none'], 3],
};
const planOf = F => isB(F) ? bplan(F) : PLAN[typeof F === 'string' ? F : F >= 7 && F <= 17 ? 'dorm' : F >= 3 && F <= 5 ? 'eh' : F];
const PLN = { st1: '정왕역 대합실', st2: '정왕역 승강장', cv: '편의점', ph: '의원', gs: '주유소', pol: '지구대', mt: '마트' };
const out = F => typeof F === 'string';
const fname = F => isB(F) ? bname(bOf(F)) + (blv(bOf(F)) > 1 ? ' ' + bFl(F) + '층' : '') : out(F) ? PLN[F] : F === 0 ? '지하 1층' : F + '층';
let viaStairs = 0;
const arrive = F => isB(F) ? (viaStairs ? [2.5 + 5 * blay(bOf(F)).ci, 3.6] : blay(bOf(F)).east ? [5 * blay(bOf(F)).nb - 1.8, 7.6] : [2.8, 7.6]) : F === 'st1' ? (viaStairs ? [12.5, 3.6] : [8, 12.5]) : F === 'st2' ? [12.5, 3.6] : out(F) ? [2.8, 7.6] : [17.5, 3.6];
const RNAME = { hall: '대합실', plat: '승강장', soffice: '역무실', mech: '기계실', pharm: '약국', mart: '마트', gasr: '주유소 사무실', police: '지구대', recep: '리셉션홀', vip: '귀빈실', pantry: '탕비실', mess: '학생식당', foodc: '푸드코트', art: '아트센터', laundry: '세탁실', lounge: '다목적실', study: '독서실', office: '사감실', parcel: '택배 보관실', cvs: '편의점', cafe: '카페', book: '서점', health: '건강지원실', lobby: '로비', bank: '은행', gym: '헬스클럽', golf: '실내골프연습장', gx: 'GX룸', kara: '코인노래방', pp: '탁구장', garden: '옥상정원', lab: '기업연구소', seminar: '세미나실', startup: '창업교육센터', admin: '사무실', rest: '레스토랑', kitchen: '주방', home: '912호 · 우리 방', dorm: '호실', corridor: '복도', core: '계단실' };
const MERGE = { mart: 1, home: 1, hall: 1, plat: 1, pharm: 1, gasr: 1, police: 1, recep: 1, vip: 1, mess: 1, foodc: 1, art: 1, lounge: 1, gym: 1, golf: 1, kara: 1, pp: 1, garden: 1, startup: 1, rest: 1, cvs: 1, lobby: 1, study: 1 }, OPENR = { lobby: 1, garden: 1, recep: 1, mess: 1, hall: 1, plat: 1 };
/* ---------- 모든 건물에 들어가기 ----------
   지도에 있는 건물은 전부 들어갈 수 있다. 안은 실제 도면이 아니라 건물 종류(아파트·빌라·상가·공장·학교·교회)와 넓이로 만든다.
   밖에서는 작게 보여도 안은 걸어 다닐 만하게 키운다(한 칸 5m, 건물마다 2~7칸). 층은 지도에 적힌 층수만큼 있다.
   가게 업종은 지도에 찍힌 업종을 먼저 쓰고, 상호는 지어낸 것이다(실제 상호 자료가 없다). */
const isB = F => typeof F === 'string' && F[0] === 'b' && F.charCodeAt(1) < 58;
const bOf = F => M.blds[parseInt(F.slice(1))];
const bFl = F => { const i = F.indexOf('_'); return i < 0 ? 1 : +F.slice(i + 1); };
const blv = b => clamp(b.l || 1, 1, 25);
const hr = (i, k) => hash2(i * 13 + k, i * 7 + k * 31);
const tmpS = [], tmpN = [];
const NMV = [['현대', '한양', '우성', '대림', '동아', '성원', '신일', '청구', '삼익', '미주', '그린', '대명', '경남', '한신', '동신', '서해'], ['빌라', '맨션', '하이츠', '주택', '빌', '타운']];
const NMC = [['정왕', '시화', '오동', '다솜', '서해', '한라', '동원', '대성', '우리', '제일', '중앙', '신흥', '금강', '역전'], ['프라자', '빌딩', '상가', '타워', '메디칼', '스퀘어']];
const NMI = [['대성', '한국', '동양', '삼화', '신광', '태양', '우진', '세종', '한일', '금성', '동방', '서진'], ['정밀', '산업', '테크', '금속', '기계', '전자', '화학', '엔지니어링']];
function bname(b) {
  if (b.n) return b.n; if (b._n) return b._n; const pk = (A, k) => A[(hr(b.i, k) * A.length) | 0];
  return b._n = b.m === 'police' ? '파출소' : b.k === 'apt' ? '아파트' : b.k === 'villa' ? '빌라' : b.k === 'comm' ? '상가' : b.k === 'ind' ? '공장' : b.k === 'shed' ? '창고' : b.k === 'school' ? '학교' : b.k === 'univ' ? '대학 건물' : b.k === 'church' ? '교회' : '건물';
}
/* 업종: [방 종류, 간판 색, 상호 후보] */
const SHOP = {
  cvs: ['cvs', '#2f6fb5', ['24시 편의점', '다솜 편의점', '오동 편의점', '시화 편의점', '역전 편의점']],
  rest: ['eat', '#b5482f', ['정왕 순대국', '엄마손 김밥', '산기대 닭갈비', '오동 삼겹살', '시화 짬뽕', '서해 칼국수', '옥구 감자탕', '다솜 분식', '군서 국밥', '봉우재 부대찌개', '할매 보쌈', '마라탕 한그릇', '역전 돈까스', '시화 치킨']],
  cafe: ['cafe2', '#6b4a35', ['카페 다솜', '커피 볶는 집', '카페 오이도', '달달커피', '스터디카페 정왕']],
  bar: ['bar', '#7a2f3a', ['역전 호프', '오동 포차', '정왕 꼬치구이', '시화 맥주창고', '산기대 막걸리']],
  pc: ['pc', '#1f2a44', ['시화 PC방', '산기대 PC방', '제로 PC방']],
  kara: ['kara2', '#a0326e', ['코인노래방 다솜', '별밤 노래연습장']],
  hair: ['hair', '#b0607a', ['준 헤어', '정왕 미용실', '오동 이발관']],
  hw: ['hw', '#c97a1e', ['정왕 철물', '시화 공구상사', '대성 철물건재']],
  sport: ['sport', '#2f8f5b', ['시화 스포츠', '오동 체육사']],
  stat: ['stat', '#c79a1e', ['다솜 문구', '산기대 문구·완구', '정왕 문방구']],
  phone: ['phone', '#4a4f57', ['시화 텔레콤', '역전 휴대폰']],
  bakery: ['bakery', '#a9733a', ['정왕 제과', '오동 베이커리']],
  pharm: ['pharm', '#2f8f5b', ['다솜 약국', '정왕 약국', '역전 약국']],
  clinic: ['clinic', '#3f7fae', ['정왕 내과의원', '다솜 정형외과', '시화 이비인후과', '오동 가정의학과']],
  dental: ['clinic', '#3f7fae', ['오동 치과', '서울 치과의원']],
  vet: ['clinic', '#3f7fae', ['정왕 동물병원']],
  bank: ['bank', '#2a4d7a', ['시화 새마을금고', '정왕 신협']],
  realty: ['realty', '#8a6f3a', ['정왕 공인중개사', '다솜 부동산']],
  laundry: ['laundry', '#5aa0b8', ['코인빨래방', '정왕 세탁소']],
  acad: ['acad', '#7a8f2f', ['시화 수학학원', '정왕 영어학원', '오동 태권도', '다솜 어린이집']],
  bill: ['bill', '#2f6f4a', ['정왕 당구장', '300 당구클럽']],
  gym: ['gym', '#b53a2f', ['시화 헬스', '정왕 휘트니스']],
  mart: ['mart', '#c23b2e', ['정왕 식자재마트', '오동 할인마트', '다솜 슈퍼']],
  office: ['office2', '#5d6670', ['사무실', '세무회계 사무소', '보험 대리점', '인력 사무소']],
  comic: ['comic', '#c7662f', ['만화카페']], board: ['board', '#3f7fb0', ['보드게임카페']], arcade: ['arcade', '#d0a02a', ['오락실']], scafe: ['scafe', '#4f6b5a', ['스터디카페']],
  sauna: ['sauna', '#b0607a', ['사우나']], sgolf: ['sgolf', '#2f8f5b', ['스크린골프']], cloth: ['cloth', '#3a3f46', ['옷가게']], butcher: ['butcher', '#b5332a', ['정육점']],
  camp: ['camp', '#6f8f3a', ['캠핑용품점']], dojo: ['dojo', '#26335a', ['검도관']], gosi: ['gosi', '#8a6f3a', ['고시원']], escape: ['escape', '#5a2f6a', ['방탈출 카페']],
};
const REAL = {"715":[null,"hotel",[["hotel","서울투어리스트호텔"]]],"144":["로얄퍼스트빌2",null,[]],"774":[null,null,[["bank","IBK기업은행"],["clinic","시화한방병원"]]],"808":[null,null,[["garage","현대자동차"]]],"787":[null,null,[["rest","로산진"]]],"801":[null,"hotel",[["rest","신마포갈매기"],["bar","트랩"],["hotel","비앤비호텔"]]],"671":[null,null,[["rest","814바베큐"]]],"669":[null,null,[["bank","KDB산업은행"]]],"733":["이마트 시화점",null,[["cinema","메가박스"],["bank","KB국민은행"],["cafe","배스킨라빈스"],["ffood","맥도날드"],["pharm","시화마트약국"],["ffood","롯데리아"],["clinic","제일365소아청소년과의원"]]],"734":[null,null,[["bank","우리은행"],["clinic","조은내과의원"]]],"739":[null,null,[["rest","돌깨마을맷돌순두부"]]],"765":[null,null,[["cosme","올리브영"]]],"769":[null,null,[["cafe","스타벅스"]]],"807":[null,null,[["clinic","시흥한방병원"]]],"757":["상록프라자",null,[["ffood","써브웨이"]]],"755":[null,null,[["bakery","파리바게뜨"]]],"771":[null,null,[["cafe","투썸플레이스"],["rest","육회바른연어"]]],"783":[null,"hotel",[["hotel","서울투어리스트호텔"],["rest","타슈켄트"],["rest","소담"]]],"781":[null,null,[["rest","참나무누룽닭 시흥본점"],["rest","남한산성왕갈비"]]],"796":[null,null,[["cvs","GS25"]]],"756":[null,null,[["bank","NH농협은행"],["cvs","CU"]]],"804":[null,null,[["garage","한국타이어"]]],"735":[null,null,[["elec","LG전자베스트샵"],["cafe","던킨"],["ffood","노모어피자"]]],"743":[null,null,[["bar","일일수작"]]],"738":["우성프라자",null,[]],"776":[null,null,[["bar","역전할머니맥주"]]],"747":["진명프라자",null,[]],"748":[null,null,[["cafe","커피베이"]]],"778":[null,null,[["cafe","설빙"]]],"786":[null,"hotel",[["hotel","호텔 엘리시움"],["hotel","레브호텔"]]],"785":[null,null,[["rest","도시어부"]]],"805":[null,"hotel",[["hotel","호텔자자"],["hotel","세븐헤르츠"]]],"809":[null,null,[["pharm","메가파크약국"]]],"810":[null,null,[["garage","피트인"]]],"737":[null,null,[["rest","본죽&비빔밥cafe"]]],"753":[null,null,[["ffood","맘스터치"],["acad","풀잎문화센터"]]],"766":[null,null,[["cafe","컴포즈커피"],["cafe","메가MGC커피"]]],"768":[null,null,[["cafe","빽다방"],["ffood","버거킹"]]],"751":[null,null,[["ffood","KFC"]]],"741":[null,null,[["acad","아이인실용음악학원"]]],"749":[null,null,[["cvs","GS25"]]],"754":[null,null,[["gym","킥복싱무에타이 정우관"]]],"732":[null,null,[["clinic","정왕보건지소"],["public","시흥세무서"]]],"794":[null,null,[["rest","편편집"]]],"790":[null,null,[["rest","명륜진사갈비"]]],"489":[null,null,[["garage","타이어365"]]],"458":[null,null,[["mart","하나유통"]]],"728":["리치빌딩",null,[["acad","청년스테이션"],["rest","대박 낭만닭발"]]],"729":[null,null,[["garage","시흥덴트문콕복원"]]],"1336":["월드프라자",null,[]],"1337":[null,null,[["cinema","롯데시네마"]]],"3945":[null,null,[["rest","역전한우곱창"]]],"1376":[null,null,[["cvs","세븐일레븐"]]],"1349":[null,null,[["cvs","CU"]]],"1299":[null,null,[["rest","송림복장어"]]],"1339":[null,null,[["mart","플러스마트 시흥군서점"]]],"3369":[null,null,[["cvs","GS25"]]],"1289":[null,null,[["public","시흥시육아종합지원센터"]]],"3672":[null,null,[["cvs","이마트24"]]],"3843":[null,null,[["rest","고향참우마을"]]],"3836":[null,null,[["cvs","GS25"]]],"4222":[null,null,[["cvs","세븐일레븐"]]],"3831":[null,null,[["mart","하모니마트"]]],"3555":[null,null,[["daiso","다이소"]]],"3819":[null,null,[["bar","팔도실비집 정왕역점"]]],"3944":[null,null,[["rest","생고기마을 정왕점"]]],"4137":[null,null,[["cvs","GS25"]]],"3607":["역전프라자",null,[]],"3651":[null,null,[["rest","살살녹소"]]],"3575":[null,null,[["cvs","이마트24"]]],"3682":[null,null,[["cvs","GS25"]]],"3576":[null,null,[["cvs","GS25"]]],"3573":[null,null,[["cafe","카페그리닝"]]],"3586":[null,null,[["rest","찐꼬꼬"]]],"3564":["낙원원룸",null,[]],"3556":[null,null,[["rest","초원양꼬치"]]],"3559":[null,null,[["cvs","세븐일레븐"]]],"3615":[null,null,[["garage","정왕타이어"]]],"3667":[null,null,[["rest","명품달인김밥"]]],"822":[null,null,[["mart","한마음식자재클럽"]]],"3307":[null,null,[["mart","대림할인마트"]]],"3323":[null,null,[["cvs","CU"]]],"3361":[null,null,[["mart","킹콩해피하우스"]]],"3375":[null,null,[["rest","김밥나라"]]],"3363":[null,null,[["mart","방배마트"]]],"3416":["경기타운",null,[]],"3451":[null,null,[["mart","동풍중국식품"]]],"3460":[null,null,[["cvs","세븐일레븐"]]],"3115":[null,null,[["cvs","이마트24"]]],"3431":[null,null,[["rest","옥황궁 훠궈"]]],"1948":[null,null,[["cvs","세븐일레븐"]]],"3137":[null,null,[["cvs","세븐일레븐"]]],"2933":[null,null,[["ffood","도미노피자"]]],"2004":[null,null,[["bank","NH농협은행"]]],"562":[null,null,[["cvs","세븐일레븐"]]],"2931":[null,null,[["rest","더밥상 시흥점"]]],"3283":[null,null,[["garage","기아오토큐"],["cvs","세븐일레븐"]]],"2955":[null,null,[["rest","육식사관학교"]]],"2953":[null,null,[["mart","서가네마트"]]],"2958":[null,null,[["cvs","GS25"]]],"3277":[null,null,[["cvs","GS25"]]],"153":[null,null,[["pharm","동의세란약국"]]],"2768":[null,null,[["mart","굿하이피할인마트"]]],"2776":[null,null,[["cvs","CU"]]],"3455":[null,null,[["rest","고래국밥1980"]]],"1288":[null,"fire",[["public","시흥창업센터"],["fire","시흥119구조대"]]],"1290":[null,null,[["gym","시흥어울림국민체육센터"]]],"726":[null,null,[["public","시흥장애인종합복지관"]]],"727":[null,null,[["public","정왕종합사회복지관"]]],"730":[null,null,[["cvs","CU"]]],"3155":[null,null,[["cafe","이디야커피"]]],"3641":[null,null,[["mart","한마음식자재클럽"]]],"3635":[null,null,[["garage","시흥배운중고타이어"]]],"134":[null,null,[["ffood","피자스쿨"]]]};
const GAS = [["GS칼텍스",1854,2083],["S-OIL",2089,2156],["S-OIL",1719,1189],["GS칼텍스",1695,1442]];
/* REAL: 사용자가 준 지도 캡처에서 읽은 실제 상호를 건물에 맞춘 것. {건물 번호: [건물 이름, 건물 성격, [[업종, 상호]...]]}. 위치는 캡처의 축척과 기준점으로 계산해서 20~40m쯤 어긋날 수 있다. */
Object.assign(SHOP, {
  ffood: ['ffood', '#c23b2e', ['햄버거 가게']], cinema: ['cinema', '#3b3440', ['영화관']], hotel: ['hotel', '#4a4f6b', ['모텔']], garage: ['garage', '#3a5f8a', ['카센터']],
  daiso: ['daiso', '#c23b2e', ['생활용품점']], cosme: ['cosme', '#6f8f3a', ['화장품 가게']], elec: ['elec', '#8a2f4a', ['가전 매장']], public: ['office2', '#5d6670', ['사무실']],
  library: ['library', '#6b4a35', ['도서관']], fire: ['firest', '#b5332a', ['소방서']],
});
const SHW = { butcher: 1, dojo: 1, gosi: 1, cinema: 3, daiso: 3, mart: 3, fire: 3, kara: 1, hair: 1, realty: 1, phone: 1, bakery: 1, public: 1, office: 1, acad: 1, gym: 1 };
/* 방: [이름, 바닥 색, 바닥 무늬(1 마루 2 타일 3 콘크리트 4 카펫), 가구 배치]. 배치는 "가구@칸,줄", ?는 있을 수도 없을 수도.
   줄 0이 안쪽 벽, 줄 4가 문 쪽. 문은 칸 1에 있으니 (1,4)는 비운다. 방이 좁으면 넘치는 가구는 빠진다. */
const ROOMS = {
  emcs: ['고객센터', '#d7dbd8', 2, 'counter@0,0 counter@1,0 locker@3,0 sofa@0,3 vend@3,2'],
  emfresh: ['신선식품', '#cfd8c4', 2, 'showcase@0,0 showcase@1,0 showcase@2,0 showcase@3,0 gond@5,0 gond@6,0 gond@7,0 gond@8,0 pallet@1,2 pallet@2,2 pallet@5,2 pallet@6,2'],
  emmeat: ['정육·수산', '#d7dbd8', 2, 'showcase@0,0 showcase@1,0 freezer@2,0 freezer@3,0 showcase@5,0 showcase@6,0 sink@7,0 fridge@8,0 freezer@1,2 freezer@2,2 freezer@5,2 freezer@6,2'],
  emcold: ['유제품·냉동', '#d3dde2', 2, 'fridge@0,0 fridge@1,0 fridge@2,0 fridge@3,0 freezer@0,2 freezer@1,2 freezer@3,2'],
  emcheck: ['계산대', '#d2cfc4', 2, 'register@0,1 register@2,1 register@4,1 register@6,1 gond@0,3 gond@8,0 kiosk@8,2'],
  emproc: ['가공식품', '#d2cfc4', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@4,0 gond@5,0 gond@6,0 gond@7,0 gond@8,0 gond@9,0 gond@10,0 gond@11,0 gond@12,0 gond@13,0 gond@1,2 gond@2,2 gond@3,2 gond@5,2 gond@6,2 gond@7,2 gond@9,2 gond@10,2 gond@11,2 pallet@13,2'],
  emliq: ['주류·음료', '#cfc6b4', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 fridge@5,0 fridge@6,0 fridge@7,0 fridge@8,0 pallet@1,2 pallet@2,2 gond@5,2 gond@6,2'],
  emtoy: ['완구·문구', '#d9cfbb', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@0,2 gond@3,2'],
  emhome: ['생활용품', '#d2cfc4', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@5,0 gond@6,0 gond@7,0 gond@8,0 gond@1,2 gond@2,2 gond@5,2 gond@6,2 rack@8,2'],
  emelec: ['가전', '#c9ccd0', 4, 'showcase@0,0 showcase@1,0 tv@2,0 tv@3,0 showcase@5,0 showcase@6,0 tv@7,0 rack@8,0 gond@1,2 gond@2,2 gond@5,2 gond@6,2'],
  emcamp: ['캠핑·공구', '#a8a59c', 3, 'rack@0,0 rack@1,0 gond@2,0 gond@3,0 gond@0,2 showcase@3,2'],
  emcloth: ['의류', '#d6cfc4', 1, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@5,0 gond@6,0 gond@7,0 gond@8,0 closet@10,0 closet@11,0 mirror@12,0 mirror@13,0 gond@1,2 gond@2,2 gond@5,2 gond@6,2 gond@10,2 gond@11,2'],
  emsport: ['스포츠', '#c4c9c2', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 locker@5,0 locker@6,0 showcase@7,0 rack@8,0 gond@1,2 gond@2,2 gond@5,2 gond@6,2'],
  emfc: ['푸드코트', '#cfc9bb', 2, 'fcounter@0,0 fcounter@1,0 fcounter@2,0 stove@3,0 fridge@5,0 sink@6,0 fcounter@7,0 fcounter@8,0 dtable@0,2 chair@1,2 dtable@3,2 chair@4,2 dtable@6,2 chair@7,2 trash@8,3'],
  atrium: ['중앙 홀', '#c4c6c2', 2, 'counter@0,0 counter@1,0 plant@3,0 sofa@5,0 sofa@6,0 vend@8,0 plant@0,3 sofa@3,2 sofa@4,2 trash@8,3'],
  lounge2: ['휴게 공간', '#c8bfae', 4, 'sofa@0,0 sofa@1,0 vend@3,0 table@1,2 plant@3,3'],
  comic: ['만화카페', '#c9b08a', 1, 'books@0,0 books@1,0 books@2,0 books@3,0 sofa@0,2 sofa@1,2 sofa@3,2 table@3,3 books@5,0 books@6,0 gond@7,0 fridge@8,0 sofa@5,2 sofa@6,2 register@8,3 ?vend@8,2'],
  board: ['보드게임카페', '#b9a98c', 1, 'table@0,0 chair@1,0 gond@2,0 table@0,2 chair@1,2 table@3,0 chair@4,0 table@3,2 chair@4,2 gond@6,0 gond@7,0 fridge@8,0 register@6,3 sofa@8,2'],
  arcade: ['오락실', '#4a4f5c', 4, 'kiosk@0,0 kiosk@1,0 gond@2,0 kiosk@3,0 kiosk@0,2 register@3,3 vend@5,0 vend@6,0 kiosk@5,2 kiosk@6,2 kiosk@8,0 kiosk@8,2'],
  scafe: ['스터디카페', '#c2bca8', 4, 'sdesk@0,0 sdesk@1,0 sdesk@2,0 sdesk@3,0 sdesk@0,2 sdesk@1,2 sdesk@3,2 books@5,0 sdesk@6,0 sdesk@7,0 sdesk@5,2 sdesk@6,2 water@8,0 vend@8,2 register@8,4'],
  sauna: ['사우나', '#c9c2ae', 2, 'locker@0,0 locker@1,0 locker@2,0 locker@3,0 sofa@0,2 sofa@1,2 water@3,2 locker@5,0 locker@6,0 fridge@8,0 sofa@5,2 sofa@6,2 register@8,3 ?vend@8,2'],
  sgolf: ['스크린골프', '#4f6b5a', 4, 'tv@1,0 locker@3,0 sofa@0,2 sofa@0,3 table@2,2 tv@6,0 sofa@5,2 sofa@5,3 table@7,2 register@8,4'],
  cloth: ['옷가게', '#d6cfc4', 1, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@0,2 gond@3,2 mirror@5,0 closet@6,0 closet@7,0 gond@5,2 gond@6,2 register@8,3'],
  butcher: ['정육점', '#d7dbd8', 2, 'showcase@0,0 showcase@1,0 freezer@2,0 freezer@3,0 register@0,3 sink@3,2 fridge@3,3'],
  camp: ['캠핑용품점', '#a8a59c', 3, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@0,2 gond@3,2 rack@5,0 rack@6,0 showcase@7,0 gond@5,2 gond@6,2 register@8,3'],
  dojo: ['검도관', '#b89a78', 1, 'locker@0,0 locker@1,0 rack@3,0 sofa@0,3 water@3,3'],
  gosi: ['고시원', '#c9b592', 1, 'bedh@0,0 bedf@0,1 desk@2,0 closet@3,0 fridge@3,2 ?shoe@0,4 ?trash@3,4'],
  escape: ['방탈출 카페', '#5a4a5c', 4, 'sofa@0,0 sofa@1,0 closet@2,0 books@3,0 register@0,3 table@2,2 closet@5,0 desk@6,0 lshelf@8,0 table@6,2 sofa@8,3'],
  unit: ['원룸', '#c9b592', 1, 'bedh@0,0 bedf@0,1 closet@3,0 tv@2,0 ?desk@3,2 sink@3,4 fridge@3,3 ?dtable@0,3 ?shoe@0,4 ?plant@2,2'],
  unitb: ['집', '#c9b592', 1, 'bedh@0,0 bedf@0,1 closet@2,0 closet@3,0 tv@4,0 sofa@4,2 sofa@5,2 dtable@6,3 chair@7,3 sink@8,0 stove@7,0 fridge@8,2 washer@6,0 shoe@0,4 ?desk@5,0 ?plant@3,3 ?books@8,4'],
  guard: ['경비실', '#b9b09a', 2, 'desk@0,0 tv@2,0 closet@3,0 sofa@3,3 ?water@0,3'],
  lobbyapt: ['현관', '#c4c6c2', 2, 'mailbox@0,0 mailbox@1,0 mailbox@2,0 plant@4,0 sofa@6,0 sofa@7,0 trash@0,3 ?vend@8,3'],
  cvs: ['편의점', '#d9dcd6', 2, 'fridge@0,0 fridge@1,0 fridge@2,0 freezer@3,0 gond@0,2 gond@2,2 gond@3,2 register@3,4 gond@5,0 gond@6,0 gond@5,2 gond@6,2 counter@8,0 counter@8,1 dtable@8,3 ?vend@8,4'],
  eat: ['식당', '#cfc6b4', 2, 'dtable@0,0 chair@1,0 dtable@0,2 chair@1,2 dtable@3,0 chair@4,0 dtable@3,2 chair@4,2 register@6,3 sink@8,0 stove@7,0 fridge@8,2 fridge@8,3 ?water@5,0 ?tv@6,0'],
  cafe2: ['카페', '#b99a78', 1, 'register@6,2 showcase@7,2 sink@8,0 fridge@7,0 dtable@0,0 chair@1,0 dtable@0,2 chair@1,2 sofa@3,0 sofa@4,0 dtable@3,2 chair@4,2 plant@5,0 ?books@0,4'],
  bar: ['술집', '#8f7a66', 1, 'dtable@0,0 chair@1,0 dtable@0,2 chair@1,2 dtable@3,0 chair@4,0 dtable@3,2 chair@4,2 register@6,3 fridge@8,0 fridge@8,2 sink@6,0 tv@5,0 ?freezer@8,4'],
  pc: ['PC방', '#4a4f5c', 4, 'pcdesk@0,0 pcdesk@1,0 pcdesk@2,0 pcdesk@3,0 pcdesk@4,0 pcdesk@5,0 pcdesk@0,2 pcdesk@2,2 pcdesk@3,2 pcdesk@4,2 pcdesk@5,2 register@7,3 fridge@8,0 vend@8,2 gond@7,0'],
  kara2: ['노래방', '#5a4a5c', 4, 'tv@1,0 sofa@0,2 sofa@0,3 sofa@3,2 table@2,2 ?vend@3,4'],
  hair: ['미용실', '#d6cfc4', 2, 'mirror@0,0 mirror@1,0 mirror@2,0 barber@0,2 barber@2,2 sink@3,0 sofa@3,3 register@3,4'],
  hw: ['철물점', '#a8a59c', 3, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@0,2 gond@3,2 gond@4,2 bench@5,0 vise@6,0 rack@7,0 rack@8,0 rack@8,2 register@6,3 pallet@8,4'],
  sport: ['스포츠용품점', '#c4c9c2', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@4,0 showcase@6,0 locker@8,0 locker@8,1 gond@0,2 gond@3,2 gond@4,2 register@6,3 ?plant@8,4'],
  stat: ['문구점', '#d4cdb8', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@0,2 gond@3,2 gond@4,2 showcase@5,0 books@7,0 books@8,0 register@6,3 ?freezer@8,3'],
  phone: ['휴대폰 매장', '#d9dcd6', 2, 'showcase@0,0 showcase@1,0 showcase@2,0 register@3,2 sofa@0,3 ?plant@3,0'],
  bakery: ['빵집', '#d8c7a8', 2, 'showcase@0,0 showcase@1,0 showcase@2,0 sink@3,0 register@3,2 ?dtable@0,3'],
  clinic: ['의원', '#d7dbd8', 2, 'sofa@0,0 sofa@1,0 sofa@2,0 plant@3,0 register@3,2 hbed@5,0 medcab@6,0 medcab@7,0 hbed@8,0 desk@8,2 chair@7,2 ?water@0,3 ?tv@5,3'],
  pharm: ['약국', '#d7dbd8', 2, 'medcab@0,0 medcab@1,0 medcab@2,0 medcab@3,0 gond@0,2 gond@3,2 register@5,2 medcab@6,0 medcab@7,0 sofa@8,3 ?plant@8,0 ?water@8,4'],
  realty: ['부동산', '#cfc6b4', 2, 'desk@0,0 desk@2,0 chair@0,1 books@3,0 sofa@3,2 sofa@3,3 ?plant@0,3'],
  acad: ['학원', '#c9c2ae', 2, 'board@1,0 board@2,0 sdsk@0,1 sdsk@3,1 sdsk@0,2 sdsk@3,2 sdsk@0,3 sdsk@3,3 ?books@3,4'],
  class: ['교실', '#c9b592', 1, 'locker@0,0 board@3,0 board@4,0 board@5,0 desk@7,0 sdsk@0,1 sdsk@2,1 sdsk@4,1 sdsk@6,1 sdsk@8,1 sdsk@0,2 sdsk@2,2 sdsk@4,2 sdsk@6,2 sdsk@8,2 sdsk@0,3 sdsk@2,3 sdsk@4,3 sdsk@6,3 sdsk@8,3'],
  lecture: ['강의실', '#bfb7a2', 2, 'board@3,0 board@4,0 board@5,0 desk@7,0 sdsk@0,1 sdsk@2,1 sdsk@4,1 sdsk@6,1 sdsk@8,1 sdsk@0,2 sdsk@2,2 sdsk@4,2 sdsk@6,2 sdsk@8,2 sdsk@0,3 sdsk@2,3 sdsk@4,3 sdsk@6,3 sdsk@8,3'],
  teach: ['교무실', '#c2bca8', 2, 'desk@0,0 desk@1,0 desk@3,0 desk@4,0 desk@6,0 desk@7,0 desk@0,2 desk@3,2 desk@4,2 books@8,0 books@8,2 water@8,4 sofa@6,3'],
  labu: ['실습실', '#a9aca6', 3, 'bench@0,0 bench@1,0 vise@2,0 bench@3,0 bench@4,0 machine@6,0 machine@8,0 bench@0,2 bench@3,2 bench@4,2 locker@8,2 locker@8,3 rack@6,3'],
  cafeteria: ['식당', '#cfc9bb', 2, 'dtable@0,0 dtable@1,0 dtable@3,0 dtable@4,0 dtable@0,2 dtable@3,2 dtable@4,2 sink@8,0 stove@7,0 fridge@8,2 fridge@8,3 register@6,3 water@5,0'],
  factory: ['작업장', '#9a9d98', 3, 'machine@0,0 machine@2,0 machine@4,0 machine@6,0 machine@8,0 machine@10,0 bench@12,0 bench@13,0 machine@0,2 machine@3,2 machine@6,2 machine@9,2 pallet@12,2 pallet@13,2 pallet@13,4 locker@0,4'],
  ware: ['창고', '#a3a099', 3, 'rack@0,0 rack@1,0 rack@2,0 rack@3,0 rack@5,0 rack@6,0 rack@7,0 rack@8,0 pallet@0,2 pallet@3,2 pallet@4,2 pallet@6,2 pallet@8,2 pallet@8,4 ?bench@0,4'],
  lockerr: ['탈의실', '#b3b6b8', 2, 'locker@0,0 locker@1,0 locker@2,0 locker@3,0 locker@3,2 locker@3,3 sofa@0,2'],
  office2: ['사무실', '#b7b2a6', 4, 'desk@0,0 desk@1,0 desk@3,0 chair@2,0 books@3,3 ?plant@0,4 ?water@3,4 ?pcdesk@3,2'],
  chapel: ['예배당', '#b89a78', 1, 'pulpit@6,0 plant@4,0 plant@9,0 pew@2,1 pew@3,1 pew@4,1 pew@5,1 pew@8,1 pew@9,1 pew@10,1 pew@11,1 pew@2,2 pew@3,2 pew@4,2 pew@5,2 pew@8,2 pew@9,2 pew@10,2 pew@11,2 pew@2,3 pew@3,3 pew@4,3 pew@5,3 pew@8,3 pew@9,3 pew@10,3 pew@11,3 books@13,0'],
  bill: ['당구장', '#4f6b5a', 4, 'pool@1,1 pool@2,1 pool@5,1 pool@6,1 register@8,3 fridge@8,0 sofa@0,3 sofa@4,3'],
  ffood: ['패스트푸드점', '#d8cfc0', 2, 'fcounter@5,0 fcounter@6,0 fcounter@7,0 stove@8,0 fridge@8,2 dtable@0,0 chair@1,0 dtable@0,2 chair@1,2 dtable@3,1 chair@4,1 dtable@3,3 chair@4,3 trash@6,4 ?kiosk@5,3'],
  cinema: ['영화관', '#3b3440', 4, 'register@0,1 register@1,1 popcorn@3,0 popcorn@4,0 fridge@5,0 sofa@0,3 vend@6,0 cscreen@9,0 cscreen@10,0 cscreen@11,0 cscreen@12,0 cseat@9,2 cseat@10,2 cseat@11,2 cseat@12,2 cseat@9,3 cseat@10,3 cseat@11,3 cseat@12,3 cseat@9,4 cseat@10,4 cseat@11,4 cseat@12,4'],
  hotel: ['프런트', '#b89a78', 4, 'register@2,1 plant@0,0 hsafe@1,0 sofa@0,2 sofa@0,3 vend@3,0 bedh@5,0 bedf@5,1 tv@6,0 bedh@8,0 bedf@8,1 closet@8,3 fridge@8,4 ?table@6,3'],
  hroom: ['객실', '#b89a78', 4, 'bedh@0,0 bedf@0,1 tv@2,0 fridge@3,0 closet@3,2 sofa@3,3 ?table@0,3'],
  garage: ['정비소', '#9a9d98', 3, 'tires@0,0 tires@1,0 tires@0,2 lift@3,1 lift@4,1 vise@5,0 toolbox@6,0 bench@7,0 rack@8,0 rack@8,2 register@6,3 pallet@8,4'],
  daiso: ['생활용품점', '#e4e1d8', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 gond@5,0 gond@6,0 gond@7,0 gond@8,0 gond@10,0 gond@11,0 gond@12,0 gond@13,0 gond@0,2 gond@3,2 gond@4,2 gond@6,2 gond@7,2 gond@9,2 gond@10,2 gond@12,2 gond@13,2 register@3,4 register@4,4'],
  cosme: ['화장품 가게', '#e9e2da', 2, 'gond@0,0 gond@1,0 gond@2,0 gond@3,0 showcase@5,0 showcase@6,0 medcab@8,0 gond@0,2 gond@3,2 gond@4,2 register@7,3 ?plant@8,4'],
  elec: ['가전 매장', '#d9dcd6', 2, 'tv@0,0 tv@1,0 tv@2,0 fridge@4,0 fridge@5,0 washer@6,0 washer@7,0 showcase@0,2 showcase@3,2 pcdesk@4,2 register@7,3'],
  library: ['자료실', '#b89a78', 1, 'books@0,0 books@1,0 books@2,0 books@3,0 books@5,0 books@6,0 books@7,0 books@8,0 books@0,2 books@3,2 books@4,2 dtable@6,2 chair@7,2 dtable@6,3 register@8,3'],
  firest: ['차고와 장비실', '#9a9d98', 3, 'locker@0,0 locker@1,0 locker@2,0 locker@3,0 rack@5,0 rack@6,0 resq@7,0 bench@8,0 fire@9,0 fire@10,0 locker@12,0 locker@13,0 pallet@13,3 sofa@0,3 table@3,2'],
  ward: ['병실', '#d7dbd8', 2, 'hbed@0,0 hbed@2,0 hbed@0,2 medcab@3,0 chair@3,2 ?tv@3,4'],
  armory: ['무기고', '#8f9499', 3, 'gunsafe@0,0 locker@2,0 locker@3,0 bench@3,2'],
};
/* 새 가구: 상자 여러 개로 그린다. [x0,y0,x1,y1, 바닥 높이, 높이, 색]. 안쪽 벽이 y0 쪽 */
Object.assign(FUR, {
  tv: { n: 'TV', h: 1.1, cont: 'tvst', label: 'TV장 서랍', parts: [[.05, .08, .95, .5, 0, .45, '#7a6a55'], [.12, .16, .88, .26, .45, .6, '#1c1e22']] },
  dtable: { n: '식탁', h: .75, cont: 'table', label: '식탁 위', parts: [[.12, .12, .22, .22, 0, .62, '#8a6b45'], [.78, .78, .88, .88, 0, .62, '#8a6b45'], [.05, .05, .95, .95, .62, .1, '#b99667']] },
  chair: { n: '의자', h: .9, parts: [[.2, .2, .8, .8, 0, .45, '#8a7a66'], [.2, .2, .8, .32, .45, .45, '#7a6a58']] },
  sink: { n: '싱크대', h: .9, cont: 'sink', label: '싱크대 서랍', parts: [[.02, .08, .98, .7, 0, .85, '#d9d6cf'], [.25, .2, .75, .55, .85, .04, '#9aa3a8'], [.02, .08, .98, .28, 1.4, .55, '#cfc9bd']] },
  stove: { n: '가스레인지', h: .9, cont: 'stove', label: '가스레인지 아래', parts: [[.05, .08, .95, .7, 0, .85, '#c9c6bf'], [.15, .2, .45, .5, .85, .05, '#2b2d31'], [.55, .2, .85, .5, .85, .05, '#2b2d31']] },
  gond: { n: '진열대', h: 1.4, cont: 'gond', label: '진열대', parts: [[.12, .02, .88, .98, 0, 1.4, '#e6e3da'], [.05, .02, .95, .98, .35, .06, '#c94f3d'], [.05, .02, .95, .98, .8, .06, '#3d7fc9'], [.05, .02, .95, .98, 1.2, .06, '#d9b13b']] },
  register: { n: '계산대', h: 1.0, cont: 'register', label: '계산대', parts: [[.02, .15, .98, .85, 0, .9, '#c8c2b4'], [.55, .3, .85, .6, .9, .3, '#2b2d31'], [.15, .35, .4, .6, .9, .12, '#8c9499']] },
  showcase: { n: '유리 진열장', h: 1.0, cont: 'showcase', label: '유리 진열장', parts: [[.04, .1, .96, .9, 0, .45, '#b8b2a4'], [.06, .12, .94, .88, .45, .5, '#bfe0e6']] },
  pcdesk: { n: 'PC 자리', h: 1.2, cont: 'pcdesk', label: 'PC 자리', parts: [[.02, .08, .98, .65, 0, .72, '#3a3d44'], [.25, .14, .75, .22, .72, .45, '#15171a'], [.8, .3, .95, .55, .72, .4, '#22252b'], [.3, .72, .7, .98, 0, .5, '#b5482f']] },
  board: { n: '칠판', h: 1.9, parts: [[0, .02, 1, .1, .8, 1.0, '#2f5d4a']] },
  sdsk: { n: '책걸상', h: .75, cont: 'schooldesk', label: '책상 서랍', parts: [[.15, .1, .85, .55, 0, .7, '#c9a56f'], [.3, .65, .7, .95, 0, .42, '#7a8a99']] },
  locker: { n: '사물함', h: 1.8, cont: 'locker', label: '사물함', parts: [[.05, .08, .95, .6, 0, 1.8, '#8ea3b5'], [.05, .08, .95, .62, .88, .04, '#6f8496']] },
  machine: { n: '공작기계', h: 1.6, cont: 'machine', label: '기계 공구함', parts: [[.05, .1, .95, .9, 0, .9, '#4f6b5a'], [.15, .2, .6, .8, .9, .7, '#3f5648'], [.65, .3, .9, .7, .9, .3, '#c9b13b']] },
  pallet: { n: '팔레트', h: 1.1, cont: 'pallet', label: '팔레트 상자', parts: [[.02, .02, .98, .98, 0, .14, '#a88a5a'], [.08, .08, .92, .92, .14, .5, '#c4a574'], [.15, .15, .6, .6, .64, .4, '#b8996a']] },
  rack: { n: '적재 랙', h: 2.2, cont: 'rack', label: '적재 랙', parts: [[.05, .08, .95, .6, 0, .08, '#3d6fb0'], [.08, .12, .92, .55, .08, .5, '#c4a574'], [.05, .08, .95, .6, .9, .08, '#3d6fb0'], [.08, .12, .6, .55, .98, .5, '#b8996a'], [.05, .08, .95, .6, 1.7, .08, '#3d6fb0']] },
  bench: { n: '작업대', h: .9, cont: 'bench', label: '작업대 서랍', parts: [[.02, .08, .98, .8, 0, .85, '#6b5a45'], [.1, .2, .4, .4, .85, .15, '#b5482f'], [.6, .3, .9, .6, .85, .08, '#8c9499']] },
  hbed: { n: '진료 침대', h: .7, cont: 'hbed', label: '침대 옆 서랍', parts: [[.08, .02, .2, .14, 0, .35, '#9aa3a8'], [.8, .86, .92, .98, 0, .35, '#9aa3a8'], [.05, 0, .95, 1, .35, .12, '#e6eaec'], [.1, .02, .9, .25, .47, .1, '#bcd3e0']] },
  medcab: { n: '약품장', h: 1.8, cont: 'med', label: '약품장', parts: [[.05, .08, .95, .5, 0, 1.8, '#eef0ee'], [.1, .46, .9, .52, 1.0, .6, '#bfe0e6']] },
  pew: { n: '장의자', h: .9, parts: [[0, .3, 1, .75, 0, .42, '#8a6b45'], [0, .3, 1, .4, .42, .45, '#7a5d3b']] },
  pulpit: { n: '강대상', h: 1.2, cont: 'desk', label: '강대상 서랍', parts: [[.2, .2, .8, .7, 0, 1.1, '#6b4a35'], [.15, .15, .85, .75, 1.1, .06, '#8a6b45']] },
  barber: { n: '미용 의자', h: 1.1, parts: [[.45, .5, .55, .6, 0, .2, '#9aa3a8'], [.25, .3, .75, .8, .2, .35, '#2b2d31'], [.25, .3, .75, .42, .55, .5, '#2b2d31']] },
  mirror: { n: '거울 선반', h: 1.8, cont: 'mirror', label: '거울 아래 선반', parts: [[.02, .02, .98, .3, 0, .8, '#d9d6cf'], [.05, .02, .95, .08, .8, .9, '#bfe0e6']] },
  pool: { n: '당구대', h: .85, cont: 'pool', label: '당구대 밑', parts: [[.02, .02, .98, .98, .3, .5, '#6b4a35'], [.08, .08, .92, .92, .8, .03, '#2f7f52']] },
  mailbox: { n: '우편함', h: 1.5, cont: 'mail', label: '우편함', parts: [[.02, .05, .98, .3, .5, 1.0, '#9aa3a8'], [.02, .05, .98, .32, .95, .04, '#6f777d']] },
  plant: { n: '화분', h: 1.2, parts: [[.3, .3, .7, .7, 0, .35, '#a8684a'], [.18, .18, .82, .82, .35, .8, '#4f7f52']] },
  freezer: { n: '냉동고', h: .9, cont: 'freezer', label: '냉동고', parts: [[.02, .1, .98, .9, 0, .8, '#e8ecee'], [.06, .14, .94, .86, .8, .06, '#9fc4dc']] },
  resq: { n: '구조 장비함', h: 1.6, cont: 'closet', label: '구조 장비함', fix: 'halligan', lock: 'firekey', lockMsg: '구조 장비함이 잠겨 있다. 열쇠는 상황실 책상에 있을 것 같다.', parts: [[.05, .08, .95, .55, 0, 1.6, '#b5332a'], [.42, .53, .58, .57, .8, .15, '#e2b93b']] },
  hsafe: { n: '프런트 금고', h: .8, cont: 'hsafe', label: '프런트 금고', lock: 'pry', lockMsg: '금고가 잠겨 있다. 빠루나 도끼 같은 걸로 젖히면 열릴 것 같다.', parts: [[.15, .15, .85, .7, 0, .8, '#3a3f46'], [.45, .68, .55, .72, .3, .2, '#c9b13b']] },
  vise: { n: '바이스 작업대', h: 1.0, act: '작업대에서 무기 손보기', k2: 'fix', parts: [[.02, .08, .98, .8, 0, .85, '#5a6067'], [.35, .25, .65, .55, .85, .25, '#3f7fb0'], [.3, .35, .7, .45, 1.0, .06, '#9aa0a6']] },
  gunsafe: { n: '총기 보관함', h: 1.7, cont: 'closet', label: '총기 보관함', fix: 'gun', parts: [[.05, .08, .95, .55, 0, 1.7, '#3f4a45'], [.4, .53, .6, .57, .8, .2, '#c9b13b']] },
});
Object.assign(FUR, {
  pallet: { n: '나무 상자', h: 1.4, cont: 'pallet', label: '나무 상자', parts: [[.02, .02, .98, .98, 0, .12, '#a88a5a'], [.06, .06, .94, .94, .12, .75, '#8a5f3a', 's'], [.15, .12, .7, .66, .87, .55, '#7d5534', 's']] },
  rack: { n: '철제 선반', h: 2.0, cont: 'rack', label: '철제 선반', parts: [[.05, .08, .95, .6, 0, .06, '#3a3f46'], [.1, .14, .5, .54, .06, .4, '#c4a574'], [.55, .14, .9, .54, .06, .3, '#b5482f'], [.05, .08, .95, .6, .75, .06, '#3a3f46'], [.12, .14, .6, .54, .81, .38, '#b8996a'], [.66, .16, .9, .5, .81, .25, '#e8e4da'], [.05, .08, .95, .6, 1.45, .06, '#3a3f46'], [.2, .14, .8, .54, 1.51, .35, '#c4a574'], [.05, .08, .1, .13, 0, 2.0, '#2b2f35'], [.9, .55, .95, .6, 0, 2.0, '#2b2f35']] },
  fcounter: { n: '주문 카운터', h: 1.0, cont: 'register', label: '주문 카운터', parts: [[0, .02, 1, .1, 1.5, .7, '#b5482f'], [.02, .3, .98, .85, 0, .95, '#d9d2c2', 'd'], [.3, .45, .6, .7, .95, .3, '#2b2d31']] },
  kiosk: { n: '키오스크', h: 1.5, parts: [[.3, .3, .7, .6, 0, 1.0, '#3a3d44'], [.25, .28, .75, .62, 1.0, .5, '#1c1e22', 'g']] },
  popcorn: { n: '매점 진열대', h: 1.3, cont: 'showcase', label: '매점 진열대', parts: [[.04, .1, .96, .9, 0, .7, '#b5482f', 'd'], [.1, .15, .9, .85, .7, .55, '#f3e2a0', 'g']] },
  cseat: { n: '객석', h: 1.0, parts: [[.08, .25, .92, .8, 0, .4, '#7a2f3a'], [.08, .7, .92, .85, .4, .5, '#6b2833']] },
  cscreen: { n: '스크린', h: 2.4, parts: [[0, .02, 1, .1, .5, 1.9, '#e9eef0']] },
  tires: { n: '타이어 더미', h: 1.0, parts: [[.1, .1, .9, .9, 0, .25, '#1f2124'], [.12, .12, .88, .88, .25, .25, '#2a2c30'], [.14, .14, .86, .86, .5, .25, '#1f2124'], [.16, .16, .84, .84, .75, .25, '#2a2c30']] },
  lift: { n: '리프트에 올린 차', h: 1.8, parts: [[.05, .1, .15, .2, 0, 1.6, '#3d6fb0'], [0, .15, 1, .85, .9, .45, '#c9ccd0'], [.1, .2, .9, .8, 1.35, .35, '#9fb4c4', 'g'], [.85, .8, .95, .9, 0, 1.6, '#3d6fb0']] },
  toolbox: { n: '공구함', h: 1.0, cont: 'bench', label: '공구함', parts: [[.1, .15, .9, .75, 0, .95, '#b5332a', 'd'], [.1, .15, .9, .75, .95, .05, '#8a2720']] },
});
const OLDP = {
  bedh: [[.04, 0, .96, .08, 0, .85, '#7a6650'], [.04, 0, .96, 1, 0, .3, '#8f7a5f'], [.07, .06, .93, 1, .3, .16, '#e9e6dc'], [.2, .12, .8, .45, .46, .1, '#f4f2ea'], [.07, .58, .93, 1, .46, .06, 'BL']],
  bedf: [[.04, 0, .96, 1, 0, .3, '#8f7a5f'], [.07, 0, .93, .94, .3, .16, '#e9e6dc'], [.07, 0, .93, .92, .46, .06, 'BL'], [.04, .94, .96, 1, 0, .5, '#7a6650']],
  desk: [[.07, .12, .14, .2, 0, .68, '#8a6b45'], [.6, .12, .93, .72, 0, .68, '#9a7850', 'd'], [.05, .1, .95, .75, .68, .06, '#b08a5f'], [.14, .22, .42, .5, .74, .07, '#3d6fb0'], [.18, .25, .4, .47, .81, .05, '#e8e4da'], [.72, .18, .84, .3, .74, .32, '#2b2d31']],
  sdesk: [[.08, .6, .14, .8, 0, .66, '#8a6b45'], [.86, .6, .92, .8, 0, .66, '#8a6b45'], [.05, .08, .95, .14, 0, 1.15, '#a88a62'], [.05, .1, .95, .8, .66, .06, '#b89a72'], [.05, .1, .11, .8, .72, .43, '#a88a62'], [.89, .1, .95, .8, .72, .43, '#a88a62']],
  closet: [[.05, .08, .95, .6, 0, 1.9, '#c9b28f', 'h']],
  shoe: [[.05, .1, .95, .5, 0, .9, '#a9a59c', 'd'], [.15, .16, .4, .4, .9, .09, '#3a3d44'], [.55, .16, .8, .4, .9, .07, '#b5482f']],
  washer: [[.06, .1, .94, .85, 0, .85, '#dfe2e4', 'w'], [.06, .1, .94, .85, .86, .84, '#d5d9dc', 'w']],
  lshelf: [[.05, .08, .95, .5, 0, .06, '#7d848a'], [.1, .12, .45, .46, .06, .35, '#3d7fc9'], [.52, .12, .9, .46, .06, .28, '#e8e4da'], [.05, .08, .95, .5, .6, .06, '#7d848a'], [.15, .12, .55, .46, .66, .3, '#d9b13b'], [.62, .14, .88, .44, .66, .36, '#c94f3d'], [.05, .08, .95, .5, 1.2, .06, '#7d848a'], [.2, .12, .8, .46, 1.26, .28, '#c4a574'], [.05, .08, .1, .13, 0, 1.6, '#5d646a'], [.9, .45, .95, .5, 0, 1.6, '#5d646a']],
  counter: [[.03, .1, .97, .85, 0, .9, '#c8c2b4', 'd'], [0, .07, 1, .88, .9, .05, '#e2dccf']],
  table: [[.08, .08, .18, .18, 0, .66, '#8a6b45'], [.82, .08, .92, .18, 0, .66, '#8a6b45'], [.82, .82, .92, .92, 0, .66, '#8a6b45'], [.03, .03, .97, .97, .66, .07, '#cdbd9d']],
  sofa: [[.02, .1, .98, .3, 0, .85, '#5f6f7c'], [.02, .28, .98, .9, 0, .4, '#6f7f8c'], [.02, .28, .12, .9, .4, .2, '#657582'], [.88, .28, .98, .9, .4, .2, '#657582']],
  books: [[.02, .05, .98, .45, 0, 1.9, '#8f7352', 'b']],
  trash: [[.08, .15, .48, .75, 0, .8, '#6f8f7a'], [.07, .14, .49, .76, .8, .06, '#557560'], [.52, .15, .92, .75, 0, .8, '#5f7f9a'], [.51, .14, .93, .76, .8, .06, '#486780']],
  vend: [[.05, .1, .95, .8, 0, 1.9, '#a8452f', 'v']],
};
for (const k in OLDP) FUR[k].parts = OLDP[k];
FUR.gond.parts = [[.1, .02, .9, .98, 0, 1.4, '#e6e3da', 'p'], [.06, .0, .94, 1, 1.4, .05, '#cfcbc0'], [.2, .15, .5, .5, 1.45, .2, '#c94f3d'], [.55, .5, .8, .85, 1.45, .14, '#3d7fc9']];
FUR.showcase.parts[1][7] = 'q'; FUR.popcorn.parts[1][7] = 'q';
FUR.counter.parts.push([.15, .25, .35, .45, .95, .2, '#e8e4da'], [.55, .3, .82, .6, .95, .1, '#3d7fc9'], [.6, .34, .78, .56, 1.05, .08, '#d9b13b']);
FUR.dtable.parts.push([.22, .22, .44, .44, .72, .03, '#f4f1e8'], [.56, .56, .78, .78, .72, .03, '#f4f1e8'], [.47, .28, .54, .35, .72, .22, '#4f9f62'], [.3, .6, .4, .7, .72, .1, '#e8e4da']);
FUR.table.parts.push([.28, .3, .56, .62, .73, .05, '#e8e4da'], [.62, .28, .72, .38, .73, .12, '#c94f3d']);
FUR.sink.parts.push([.47, .12, .53, .18, .89, .28, '#9aa3a8'], [.08, .3, .22, .5, .85, .12, '#f4f1e8'], [.8, .3, .92, .5, .85, .2, '#4f9f62']);
FUR.stove.parts.push([.18, .22, .42, .48, .9, .16, '#6f777d'], [.6, .25, .8, .45, .9, .1, '#2b2d31']);
FUR.register.parts.push([.08, .2, .2, .32, .9, .22, '#4f9f62'], [.86, .62, .96, .8, .9, .16, '#e8e4da']);
FUR.shoe.parts.push([.6, .2, .78, .36, .97, .05, '#e8e4da']);
for (const [k, i, d] of [['register', 0, 'd'], ['sink', 0, 'd'], ['stove', 0, 'd'], ['showcase', 1, 'g'], ['bench', 0, 'd'], ['tv', 0, 'd'], ['freezer', 1, 'g'], ['locker', 0, 'd'], ['medcab', 1, 'g'], ['machine', 1, 'd']]) FUR[k].parts[i][7] = d;
const WALLC = {};
for (const [c, L] of [['#d9cdb8', 'unit unitb hroom hotel home dorm'], ['#c9b49a', 'cafe2 bar chapel library'], ['#8d8896', 'pc kara2 cinema bill'], ['#dfe5e2', 'clinic pharm ward cosme'], ['#b9bcb8', 'factory ware garage firest labu mech armory'], ['#e2d3b8', 'eat ffood bakery cafeteria'], ['#e6e6e0', 'cvs mart daiso elec phone'], ['#d8d4bf', 'class acad lecture teach']]) for (const k of L.split(' ')) WALLC[k] = c;
const FLOORP = { dorm: 1, home: 1, corridor: 2, lobby: 2, mart: 2, hall: 2, plat: 3, mech: 3, pharm: 2, police: 2, gasr: 2, soffice: 4, kitchen: 2, foodc: 2, mess: 2, laundry: 2, lounge: 4, study: 4, office: 4, admin: 4, lab: 2, bank: 4, gym: 4, core: 3 };
for (const k in ROOMS) { RNAME[k] = ROOMS[k][0]; FLOORC[k] = ROOMS[k][1]; FLOORP[k] = ROOMS[k][2]; }
Object.assign(MERGE, { cvs: 1 }); Object.assign(OPENR, { lobbyapt: 1, atrium: 1, lounge2: 1, emcs: 1, emfresh: 1, emmeat: 1, emcold: 1, emcheck: 1, emproc: 1, emliq: 1, emtoy: 1, emhome: 1, emelec: 1, emcamp: 1, emcloth: 1, emsport: 1, emfc: 1 });
/* ---------- 낮과 밤 ----------
   시각마다 하늘빛을 정해 두고 화면 전체에 곱한다. 불빛은 그 어둠 위에 더한다(가로등, 가게 불, 손전등, 전조등).
   2021년 3월 시흥 기준으로 해는 06:55쯤 뜨고 18:30쯤 진다. 달은 실제 날짜의 차고 기움을 따른다(3월 13일이 그믐). */
const SKYK = [[0, 30, 38, 68, 0], [300, 30, 38, 68, 0], [345, 66, 70, 106, 0], [395, 184, 146, 146, 0.25], [435, 238, 208, 186, 0.7], [500, 255, 246, 234, 1], [570, 255, 255, 255, 1], [960, 255, 255, 255, 1], [1040, 255, 240, 214, 0.9], [1095, 252, 206, 160, 0.6], [1125, 226, 160, 140, 0.3], [1160, 122, 108, 142, 0.05], [1210, 56, 62, 100, 0], [1260, 30, 38, 68, 0], [1440, 30, 38, 68, 0]];
const SKY = { r: 255, g: 255, b: 255, sh: 1, dark: 0, sx: 0.25, sy: 0.25, moon: 0.5, ph: '낮' };
function skyNow() {
  const m = gameMin; let i = 1; while (i < SKYK.length - 1 && SKYK[i][0] <= m) i++;
  const a = SKYK[i - 1], b = SKYK[i], t = clamp((m - a[0]) / (b[0] - a[0] || 1), 0, 1); let r = a[1] + (b[1] - a[1]) * t, g2 = a[2] + (b[2] - a[2]) * t, b2 = a[3] + (b[3] - a[3]) * t;
  const age = (((gameDay - 11 + m / 1440) % 29.53) + 29.53) % 29.53, moon = (1 - Math.cos(age / 29.53 * 6.2832)) / 2, nk = clamp((255 - r) / 225, 0, 1), mk = 1 + (moon - 0.5) * 0.7 * nk;   // 밤일수록 달빛이 밝기를 좌우한다
  r *= mk; g2 *= mk; b2 *= mk; if (!S.fl.nopower) { r += 12 * nk; g2 += 9 * nk; b2 += 4 * nk; }   // 전기가 살아 있으면 도시 불빛이 하늘에 번진다
  SKY.r = Math.min(255, r); SKY.g = Math.min(255, g2); SKY.b = Math.min(255, b2); SKY.sh = a[4] + (b[4] - a[4]) * t; SKY.dark = 1 - (SKY.r * 0.3 + SKY.g * 0.59 + SKY.b * 0.11) / 255; SKY.moon = moon;
  const d = clamp((m - 415) / 695, 0, 1), ang = (105 - 120 * d) * Math.PI / 180, L = 0.35 + 1.1 * Math.pow(Math.abs(2 * d - 1), 1.5); SKY.sx = Math.cos(ang) * L; SKY.sy = Math.sin(ang) * L;   // 그림자: 아침엔 길게 한쪽으로, 한낮엔 짧게, 저녁엔 반대쪽으로
  SKY.ph = m < 300 || m >= 1260 ? '밤' : m < 395 ? '새벽' : m < 500 ? '아침' : m < 1040 ? '낮' : m < 1160 ? '해 질 녘' : '저녁';
}
const LQ = [], LE = []; let LMC = null, LMX = null, PLL = 1, SEEK = 1, PWH = true, scentEnd = 0;   // PWH: 지금 있는 곳에 전기가 들어오나(매 장 한 번 본다)
const lit = (x, y, r, c, k, a, hf) => LQ.push([x, y, r, c, k, a === undefined ? null : a, hf || 0]);   // 빛 하나: 자리, 반지름(m), 색, 세기, (부채꼴이면) 방향과 반각
const lampAt = (x, y) => SKY.dark > 0.4 && powerAt(x, y);
function lightAt(x, y) { let v = 0; for (const L of LQ) { if (L[5] !== null) continue; const d = Math.hypot(L[0] - x, L[1] - y); if (d < L[2]) v += L[4] * (1 - d / L[2]); } return v; }
function ownLights() {                                 // 내가 든 불, 탄 것의 전조등, 어둠에 익은 눈
  const px = pl.x, py = pl.y, a = pl.dir * Math.PI / 4;
  lit(px, py, 3.2, '150,160,190', 0.22);
  if (RIDE && S.scene === 'world') { const T = VT[RIDE.t], ok = T.pedal || (RIDE.f > 0 && RIDE.hp > 0); if (ok) { lit(RIDE.x, RIDE.y, 3, '255,244,220', 0.4); lit(RIDE.x, RIDE.y, T.pedal || T.open ? 11 : 26, '255,246,226', T.pedal ? 0.7 : 1, RIDE.a, T.pedal || T.open ? 0.42 : 0.36); } }
  if (S.lt === 'flash') { lit(px, py, 2.4, '255,244,220', 0.5); lit(px, py, 17, '255,244,220', 1, a, 0.46); }
  else if (S.lt === 'elight') lit(px, py, 7.5, '236,244,255', 0.95);
  else if (S.lt === 'phone') { lit(px, py, 1.8, '230,240,255', 0.4); lit(px, py, 7.5, '230,240,255', 0.8, a, 0.6); }
}
function lmApply(indoor) {
  let r = SKY.r, g2 = SKY.g, b2 = SKY.b;
  if (indoor && S.dev) for (const d of S.dev) if (d.k === 'candle' && d.f === S.floor) lit(d.x, d.y, 4.6, '255,196,120', 0.72 + Math.sin(performance.now() / 95 + d.x * 7) * 0.06);   // 실내 그림은 모아 둔 걸 쓰니까 불빛은 여기서 매 장 넣는다
  if (indoor) { if (PWH) { LQ.length = LE.length = 0; PLL = 1; SEEK = 1; return; } const k = 0.42 + 0.4 * (1 - SKY.dark); r *= k; g2 *= k; b2 *= k; }   // 정전된 실내: 낮에도 어둑하고 밤에는 바깥보다 캄캄하다
  else if (r > 249 && g2 > 249 && b2 > 249) { LQ.length = LE.length = 0; PLL = 1; SEEK = 1; return; }
  ownLights();
  const w = (cv.width >> 1) + 1, h = (cv.height >> 1) + 1; if (!LMC || LMC.width !== w || LMC.height !== h) { LMC = document.createElement('canvas'); LMC.width = w; LMC.height = h; LMX = LMC.getContext('2d'); }
  const x = LMX, R0 = 1.4142 * Z * D / 2; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = 'rgb(' + (r | 0) + ',' + (g2 | 0) + ',' + (b2 | 0) + ')'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
  for (const L of LQ) {
    const cx = (SX(L[0], L[1]) * D + PAD) / 2, cy = (SY(L[0], L[1]) * D + PAD) / 2, R = L[2] * R0; if (cx + R < 0 || cx - R > w || cy + R / 2 < 0 || cy - R / 2 > h) continue;
    x.setTransform(1, 0, 0, 0.5, cx, cy); const gr = x.createRadialGradient(0, 0, 0, 0, 0, R), c = L[3], k = L[4]; gr.addColorStop(0, 'rgba(' + c + ',' + k + ')'); gr.addColorStop(0.45, 'rgba(' + c + ',' + (k * 0.5).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); x.fillStyle = gr;
    if (L[5] === null) x.fillRect(-R, -R, R * 2, R * 2);
    else { const a = L[5] + 0.7854; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a - L[6], a + L[6]); x.closePath(); x.fill(); x.globalAlpha = 0.4; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R * 0.8, a - L[6] * 1.7, a + L[6] * 1.7); x.closePath(); x.fill(); x.globalAlpha = 1; }   // 화면이 기울어 있어서 땅 위의 방향은 45도 돌아가 보인다
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(LMC, 0, 0, w * 2, h * 2); g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; screen();
  g.fillStyle = '#fff1c4'; for (const e of LE) { const w2 = e[3] || 0.44; g.fillRect(SX(e[0], e[1]) - Z * w2 / 2, SY(e[0], e[1]) - e[2] * HK * Z - Z * w2 / 2, Z * w2, Z * (e[3] ? w2 * 1.4 : 0.22)); }   // 켜진 등은 어둠에 묻히지 않게 다시 찍는다
  PLL = clamp((r * 0.3 + g2 * 0.59 + b2 * 0.11) / 255 + lightAt(pl.x, pl.y) + (S.lt ? 0.3 : 0) + (RIDE ? 0.2 : 0), 0, 1);
  SEEK = S.lt || (RIDE && !VT[RIDE.t].pedal) ? 1.1 : PLL < 0.4 ? 0.55 : PLL < 0.65 ? 0.8 : 1;   // 어두우면 감염자도 멀리는 못 본다. 불을 켜면 멀리서도 보인다
  LQ.length = LE.length = 0;
}
/* 손에 드는 불: 손전등(건전지), 비상조명등(닳으면 끝), 폰 불빛(약하지만 안 닳는다) */
const chg = () => S.chg || (S.chg = { flash: 100, elight: 100 });
function lightPick() {
  const C = chg(), has2 = k => S.inv.indexOf(k) >= 0;
  if (has2('flash') && C.flash <= 0 && has2('battery')) { S.inv.splice(S.inv.indexOf('battery'), 1); C.flash = 100; toast('손전등 건전지를 갈아 끼웠다.', 1600); }
  return has2('flash') && C.flash > 0 ? 'flash' : has2('elight') && C.elight > 0 ? 'elight' : has2('phone') ? 'phone' : null;
}
function toggleLight() {
  if (!started || fading) return;
  if (S.lt) { S.lt = null; toast('불을 껐다.', 1200); }
  else { const k = lightPick(); if (!k) { toast('켤 만한 게 없다. 손전등이나 폰이 있어야 한다.', 2200); return; } S.lt = k; const C = chg(); toast(k === 'flash' ? '손전등을 켰다. 건전지 ' + Math.ceil(C.flash) + '%.' : k === 'elight' ? '비상조명등을 켰다. ' + Math.ceil(C.elight) + '% 남았다.' : '폰 불빛을 켰다. 멀리는 안 비친다.', 1800); }
  sfx('ui'); lightHud();
}
function lightTick(dm) {                                // 켜 둔 동안 닳는다: 손전등은 게임 16시간, 비상조명등은 10시간
  if (!S.lt) return; const C = chg();
  if (S.inv.indexOf(S.lt) < 0) { S.lt = null; return; }
  if (S.lt === 'flash') { C.flash -= dm * 100 / 960; if (C.flash <= 0) { C.flash = 0; S.lt = null; toast(S.inv.indexOf('battery') >= 0 ? '손전등이 꺼졌다. 건전지가 다 됐다. 다시 켜면 새 건전지로 간다.' : '손전등이 꺼졌다. 건전지가 다 됐다.', 2600); } }
  else if (S.lt === 'elight') { C.elight -= dm * 100 / 600; if (C.elight <= 0) { C.elight = 0; S.lt = null; toast('비상조명등이 꺼졌다. 다 닳았다.', 2400); } }
}
let lastPh = null;
function lightHud() {
  const b = $('ltb'); if (!b) return; const need = started && (S.lt || SKY.dark > 0.3 || (S.scene === 'in' && !PWH)), C = chg();
  b.style.display = need ? '' : 'none'; b.className = S.lt ? 'tb on' : 'tb'; b.lastElementChild.textContent = S.lt === 'flash' ? '손전등 ' + Math.ceil(C.flash) + '%' : S.lt === 'elight' ? '비상등 ' + Math.ceil(C.elight) + '%' : S.lt === 'phone' ? '폰 불빛' : '불 켜기';
  if (!started) return;
  if (lastPh !== null && lastPh !== SKY.ph && !fading && S.scene === 'world') {
    if (SKY.ph === '해 질 녘') toast('해가 기운다. 한 시간쯤 뒤면 어두워진다.', 3000);
    else if (SKY.ph === '저녁') toast(S.fl.nopower ? '해가 졌다. 가로등은 안 들어온다. 오른쪽 위 불 켜기를 누르면 손전등이나 폰 불이 켜진다.' : '해가 졌다. 가로등이 들어왔다. 등 사이는 어둡다.', 4200);
    else if (SKY.ph === '밤' && !S.fl.nt) { S.fl.nt = 1; toast('밤이다. 어두우면 감염자도 멀리는 못 본다. 불을 켜면 나도 잘 보이고 쟤들도 날 잘 본다.', 5200); }
    else if (SKY.ph === '아침') toast('날이 밝았다.', 2200);
  }
  lastPh = SKY.ph;
}
/* ---------- 내려놓는 장치: 양초와 이동식 발전기 ----------
   S.dev에 [종류, 있는 곳(바깥 'w' 또는 층), 자리, 켜짐, 남은 양]으로 둔다. 양초는 남은 분, 발전기는 남은 기름(L). */
const GENR = 25, GENTANK = 10, DEVE = new WeakMap();
const devs = () => S.dev || (S.dev = []);
const devHere = d => S.scene === 'world' ? d.f === 'w' : d.f === S.floor;
function floorSpot(F) { const b = typeof F === 'number' ? TIP : typeof F === 'string' && F[0] === 'b' ? bOf(F) : null; if (b) return [b.cx, b.cy, Math.sqrt(b.area) / 2, b]; const p = PLACES.find(q => q.f === F || (typeof F === 'string' && F.indexOf(q.f) === 0)); return p ? [p.x, p.y, 10, p] : null; }
function powerAt(x, y) { if (!S.fl.nopower) return true; if (S.dev) for (const d of S.dev) if (d.k === 'gen' && d.on && d.f === 'w' && Math.hypot(d.x - x, d.y - y) < GENR) return true; return false; }
function powerHere() {                                  // 지금 서 있는 곳에 전기가 들어오나: 건물 안에서 돌리거나, 건물 가까이 바깥에서 돌리면 그 건물 전체가 켜진다
  if (!S.fl.nopower) return true; if (S.scene === 'world') return powerAt(pl.x, pl.y);
  const me = floorSpot(S.floor); if (!S.dev) return false;
  for (const d of S.dev) { if (d.k !== 'gen' || !d.on) continue; if (d.f === S.floor) return true; if (d.f === 'w') { if (me && Math.hypot(d.x - me[0], d.y - me[1]) < GENR + me[2]) return true; } else { const q = floorSpot(d.f); if (me && q && q[3] === me[3]) return true; } }
  return false;
}
function devPut(k, v) {
  const a = pl.dir * Math.PI / 4, w = S.scene === 'world', d = { k, f: w ? 'w' : S.floor, x: w ? pl.x + Math.cos(a) * 0.9 : Math.floor(pl.x) + 0.5, y: w ? pl.y + Math.sin(a) * 0.9 : Math.floor(pl.y) + 0.5, on: k === 'candle' ? 1 : 0, v };
  if (w && insideBuilding(d.x, d.y)) { d.x = pl.x; d.y = pl.y; } devs().push(d); if (!w) restoreDrops(); save(); return d;
}
let genT = 0, fumeT = 0;
function devTick(dm) {                                  // 양초는 타고, 발전기는 한 시간에 반 리터씩 먹는다. 내가 다른 데 있어도 간다
  const L = devs(); for (let i = L.length - 1; i >= 0; i--) { const d = L[i];
    if (d.k === 'candle') { d.v -= dm; if (d.v <= 0) { L.splice(i, 1); if (devHere(d)) { toast('양초가 다 탔다.', 1800); if (S.scene === 'in') restoreDrops(); } } }
    else if (d.k === 'gen' && d.on) { d.v -= dm * 0.5 / 60; if (d.v <= 0) { d.v = 0; d.on = 0; if (devHere(d)) { toast('발전기가 꺼졌다. 기름이 떨어졌다.', 2600); if (S.scene === 'in') restoreDrops(); } }
      else if (S.scene === 'in' && d.f === S.floor) { S.hp = Math.max(1, S.hp - dm * 12 / 60); if (!fumeT) { fumeT = 1; toast('발전기 매연에 머리가 아프다. 안에서 돌리면 안 된다. 밖에 내놓자.', 4600); } } } }
}
function genNoise(dt) {                                 // 도는 발전기는 계속 시끄럽다: 바깥에서는 둘레 감염자가 그쪽으로 모이고, 안에서는 그 층이 다 듣는다
  genT -= dt; if (genT > 0 || !S.dev) return; genT = 3.7;
  for (const d of S.dev) { if (d.k !== 'gen' || !d.on || !devHere(d)) continue; const dd = Math.hypot(d.x - pl.x, d.y - pl.y); if (dd < 60) sfx('gen', clamp(1.1 - dd / 55, 0.12, 0.9));
    if (S.scene === 'world') { if (!LURE || LURE.q) LURE = { x: d.x, y: d.y, t: 2.4, q: 1, s: 0 }; } else noise(d.x, d.y, 8); }
}
function devUse(d) {
  if (d.k === 'candle') { devs().splice(devs().indexOf(d), 1); if (d.v >= 45 && invWeight() + ITEMS.candle.w <= carry()) { S.inv.push('candle'); (S.cnd || (S.cnd = [])).push(Math.round(d.v)); toast('양초를 끄고 챙겼다. ' + (d.v >= 90 ? Math.round(d.v / 60) + '시간쯤' : '조금') + ' 더 탄다.', 2000); } else toast('몽당초만 남아서 두고 간다.', 1800); sfx('pick'); if (S.scene === 'in') restoreDrops(); scanInv(); save(); return; }
  genMenu(d);
}
function genMenu(d) {
  if (sheetOpen) closeSheet(); const I = id => S.inv.indexOf(id), B = [], close = () => { $('talk').style.display = 'none'; TK = null; if (S.scene === 'in') restoreDrops(); save(); }; TK = { dev: d };
  const cv2 = $('tkp'), x = cv2.getContext('2d'); cv2.width = 44; cv2.height = 58; x.clearRect(0, 0, 44, 58); x.fillStyle = '#2b2f35'; x.fillRect(6, 42, 32, 3); x.fillRect(8, 22, 3, 20); x.fillRect(33, 22, 3, 20); x.fillRect(8, 20, 28, 3); x.fillStyle = '#d0552f'; x.fillRect(12, 26, 20, 15); x.fillStyle = '#f4f1e8'; x.fillRect(25, 29, 5, 5); x.fillStyle = '#2b2f35'; x.fillRect(14, 29, 8, 2); x.fillRect(14, 33, 8, 2);
  if (d.on) B.push(['끄기', () => { d.on = 0; close(); toast('발전기를 껐다.', 1600); }, 1]);
  else B.push(['켜기', () => { if (d.v <= 0.05) return toast('기름이 없다. 휘발유 말통을 가져와서 부어야 한다.', 2800); d.on = 1; fumeT = 0; sfx('starter'); close(); noise(pl.x, pl.y, 10, true); toast(d.f === 'w' ? '발전기가 돈다. 둘레 25미터에 전기가 들어온다. 소리를 듣고 감염자가 모인다.' : '발전기가 돈다. 이 건물에 전기가 들어온다. 안이라 매연이 찬다.', 4600); logAdd('발전기를 돌렸다.'); }, 1]);
  if ((I('jerryg') >= 0 || I('jerryh') >= 0) && d.v < GENTANK - 1) B.push(['말통 기름 넣기', () => { const k = I('jerryg') >= 0 ? 'jerryg' : 'jerryh'; S.inv[I(k)] = 'jerry0'; d.v = Math.min(GENTANK, d.v + (k === 'jerryg' ? 10 : 5)); sfx('pour'); scanInv(); genMenu(d); }]);
  if (!d.on) B.push(['가방에 넣기', () => { if (invWeight() + ITEMS.pgen.w > carry()) return toast('무거워서 못 든다. 14kg이다. 가방을 비워야 한다.', 2600); devs().splice(devs().indexOf(d), 1); S.genF = d.v; S.inv.push('pgen'); scanInv(); close(); sfx('pick'); toast('발전기를 챙겼다.', 1600); }]);
  B.push(['닫기', close]);
  $('tkn').textContent = '이동식 발전기'; $('tkr').textContent = '기름 ' + d.v.toFixed(1) + 'L / ' + GENTANK + 'L' + (d.on ? ' · 도는 중' : ''); $('tkt').textContent = d.on ? '덜덜거리며 돈다. 한 시간에 반 리터쯤 먹는다.' : d.v > 0.05 ? '꺼져 있다. 켜면 둘레에 전기가 들어온다.' : '기름통이 비었다. 휘발유 말통으로 채운다.'; $('tkq').style.display = 'none';
  const E = $('tkb'); E.textContent = ''; for (const b of B) { const e = document.createElement('button'); e.type = 'button'; e.textContent = b[0]; if (b[2]) e.className = 'pri'; e.addEventListener('click', () => { sfx('ui'); b[1](); }); E.appendChild(e); }
  $('talk').style.display = 'flex';
}
function drawDev(d, x, y) {                             // 바깥에서도 안에서도 같은 모양
  if (d.k === 'candle') { box.bare = true; box(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 0, 0.16 + 0.1 * Math.min(1, d.v / 360), '#f1ede2'); box.bare = false; lit(x, y, 4.6, '255,196,120', 0.72 + Math.sin(performance.now() / 95 + x * 7) * 0.06); LE.push([x, y, 0.36, 0.12]); return; }
  box(x - 0.42, y - 0.3, x + 0.42, y + 0.3, 0, 0.08, '#2b2f35'); box(x - 0.34, y - 0.24, x + 0.34, y + 0.24, 0.08, 0.42, '#d0552f'); box(x - 0.2, y - 0.16, x + 0.1, y + 0.16, 0.5, 0.1, '#2b2f35'); box.bare = true; for (const sx of [-0.4, 0.36]) for (const sy of [-0.28, 0.24]) box(x + sx, y + sy, x + sx + 0.04, y + sy + 0.04, 0.08, 0.56, '#3a3f46'); box.bare = false;
  if (d.on) face(x + 0.34, y - 0.1, x + 0.34, y + 0.02, 0.3, 0.4, (performance.now() / 300 | 0) % 2 ? '#7be08a' : '#3f8f5a');
}
/* 실제 모습에 맞춘 건물: 사진으로 확인한 것만 손으로 잡는다 */
const W49 = ['#e6e1d6', '#d8cfc0', '#c4c8ca', '#a85a44', '#cbb9a3', '#9a948c', '#e0d2bc', '#b7a28c', '#d9d9d4', '#8f6a58'], R49 = ['#8f9498', '#a5a39c', '#789c84', '#9b9c9a', '#6f8f7a', '#b0aaa0'];
function styleReal() {
  const CA = M.areas.filter(a => a.k === 'com'), A49 = CA.find(a => inPoly(1990, 2000, a.p));
  for (const b of M.blds) {                             // 상업지역 상가: 타일 벽, 층층이 간판, 옥상 간판
    if (b.k !== 'comm' || b.l < 2 || /터미널|행정복지|소방서|지구대/.test(b.n || '')) continue;
    const a = CA.find(a => b.cx >= a.bb[0] && b.cx <= a.bb[2] && b.cy >= a.bb[1] && b.cy <= a.bb[3] && inPoly(b.cx, b.cy, a.p)); if (!a) continue;
    b.zc = 1; if (a === A49) b.z49 = 1; b.wall = W49[(hr(b.i, 51) * W49.length) | 0]; b.roof = R49[(hr(b.i, 52) * R49.length) | 0]; b.pk = 'ctile'; b.walls = mkWalls(b.p, b.wall);
    if (!b.box) b.tank = hr(b.i, 53) < 0.5 && inPoly(b.cx, b.cy, b.p);
    if (b.l >= 3 && hr(b.i, 54) < 0.45) { const w = b.walls.reduce((m, q) => !m || q.len > m.len ? q : m, null), t = b.n || (bshops(b)[0] || {}).n || bten(b, 2)[0];
      if (w && w.len >= 9 && t) { const P = b.p, ax = P[2 * w.i], ay = P[2 * w.i + 1], ux = (P[2 * w.j] - ax) / w.len, uy = (P[2 * w.j + 1] - ay) / w.len, nx = uy, ny = -ux, L = Math.min(w.len * 0.7, 13), a0 = (w.len - L) / 2, col = BARC[(hr(b.i, 55) * BARC.length) | 0];
        const Q = [ax + ux * a0 - nx * 0.4, ay + uy * a0 - ny * 0.4, ax + ux * (a0 + L) - nx * 0.4, ay + uy * (a0 + L) - ny * 0.4, ax + ux * (a0 + L) - nx * 0.7, ay + uy * (a0 + L) - ny * 0.7, ax + ux * a0 - nx * 0.7, ay + uy * a0 - ny * 0.7];
        b.top = [mkVol(Q, 0, 0.5, '#4a4f55', '#4a4f55', 'plain'), mkVol(Q, 0.5, 2.3, col, shade(col, 0.8), 'plain', { zb: b.h + 0.5, sg: { t, col, y: 2, h: 14, min: 30 } })]; } }
  }
  for (const b of M.blds) if (b.k2 === 'fire') { b.fire = 1; b.wall = '#e9e7e1'; b.roof = '#a9aeb2'; b.walls = mkWalls(b.p, b.wall); b.sg = { t: '119 ' + (b.n || '소방서'), col: '#c8362b', y: 31, h: 11, w: 150, min: 90 }; }   // 사진: 흰 타일 건물에 주황 차고 문, 붉은 119 간판
  const bi = (n, fl) => { const i = M.blds.findIndex(q => q.n === n); return i >= 0 ? 'b' + i + '_' + fl : 'none'; };   // 소문 쪽지와 그 쪽지가 가리키는 곳
  Object.assign(NOTES, {
    rk0: ['생존 팁 (에타 캡처)', '자유게시판에 올라온 것들 모음\n· 배트에 못 박으려면 망치가 있어야 됨. 못을 누르면 됨\n· 대걸레 + 칼 + 청테이프 = 창. 청테이프를 누르면 됨\n· 계산기 뜯으면 건전지 나옴\n· 토익책은 불쏘시개로 좋음. 라이터 필요\n· 공업수학 책 읽으면 안 졸려도 잠 옴. 진짜임\n· 응급처치 교재 한 번 읽어 두면 약이 더 잘 들음\n· 자판기는 전기만 들어오면 동전으로 됨\n· 담요 있으면 침대 없어도 잠\n· 무기 다 닳아 가면 박스테이프나 청테이프 감으면 좀 더 씀\n· 락스 뿌리면 쫓아오던 애들이 냄새 때문에 놓침. 세제 쏟으면 미끄러짐\n· 포스트잇 붙이면 폰 지도에 표시됨\n· 날붙이는 숫돌로 갈면 내구 끝까지 참. 숫돌 하나로 세 번\n· 나무 무기는 목공풀\n· 철물점, 카센터, 실습실에 있는 바이스 작업대에서는 뭐든 끝까지 손봄. 30분 걸림\n· 엔진톱은 휘발유 말통, 전기충격기는 건전지', 9, 'study', 'books', 0],
    rk1: ['독서실 책상 낙서', 'E동 4층 끝 방 교수님 별명이 사무라이인 거 앎?\n일본에서 박사 하고 왔는데 연구실 진열장에 진짜 칼 있음. 면담 갔다가 봄. 모형 아니고 날 서 있음.\n ㄴ 그거 허가 받은 거라던데\n ㄴ 진열장 열쇠는 E동 1층 조교 책상에 있음. 청소할 때 봄', 9, 'study', 'sdesk', 1],
    rk2: ['양궁 동아리 모집 공고', "양궁 동아리 '과녁' 신입 모집\n장비는 체육관 2층 장비실 캐비닛에 있습니다. 대회용 컴파운드 보우 2대, 화살 넉넉함.\n캐비닛 번호는 학생회관 3층 동아리방 책상에 적어 둡니다. 제발 좀 외우세요.", 8, 'study', 'sdesk', 0],
    rk2b: ['동아리방 메모', '캐비닛 0312\n(개강일. 또 까먹으면 회비 두 배)\n\n3/2 연습 취소. 체육관 문 닫는다고 함.', bi('학생회관', 3), 'club', 'desk', 0],
    rk3: ['시설관리 인수인계', '조경 반장님 전달 사항\n작년 태풍 때 산 엔진톱은 종합교육관 1층 시설관리실 공구 선반에 둠.\n기름은 조금 들어 있음. 소리가 커서 수업 시간엔 쓰지 말 것.\n체인 날 조심.', 1, 'office', 'desk', 1],
  });
  Object.assign(NOTES, {
    rk4: ['창업동아리 책상 메모', '소방 동아리 형이 그러는데 소방서 차고 구조 장비함에 문 따는 쇠지레가 있대. 할리건이라고 부름.\n상가 셔터 자물쇠가 그걸로는 몇 초면 딴다고 함. 빠루보다 빠름.\n장비함은 잠겨 있고 열쇠는 1층 상황실 책상.\n정왕동 시흥소방서. 지도에 나옴.', 3, 'startup', 'desk', 0],
    rk5: ['복학생 낙서', '대학본부 1층 예비군 연대 캐비닛에 야전삽 있음. 작년 훈련 끝나고 내가 닦아서 넣음.\n군용이라 날 서 있고 웬만해선 안 망가짐.\n ㄴ 캐비닛 잠겨 있잖아\n ㄴ 빠루로 젖히면 열림', 7, 'study', 'sdesk', 1],
    rk6: ['계산대 밑 쪽지', '엘리시움 야간 알바한테 받은 거.\n프런트 금고 번호 0421. 사장님이 진상 손님 대비용으로 넣어 둔 전기충격기 있음. 건전지 넣는 거.\n급하면 꺼내 쓰라고 했음.', 'cv', 'cvs', 'gond', 0],
    rk7: ['철도 동아리 메모', '정왕역 기계실 장비함에 선로 점검 해머 있음. 견학 때 봄.\n자루가 길어서 두 손으로 휘두름. 침목에 못 박는 망치라서 무겁고 휘두르는 게 느림. 대신 한 번만 맞아도 크게 다침.\n기계실은 대합실 안쪽.', 2, 'study', 'sdesk', 1],
  });
  Object.assign(NOTES, {
    n49a: ['매점 계산대 메모', '3/2 심야 3회차 중단. 관객 9명 2관에 대기.\n비상구는 안에서만 열림. 밖에서 두드려도 열지 말 것.\n옥상 열쇠는 매니저가 가지고 있음. 빨간 락카는 간판 보수함.', 'b733_1', 'cinema', 'register', 0],
    n49b: ['프런트 장부', '502호 2박 → 연장. 카드 결제 안 됨. 그냥 계시라고 함.\n배달 음식은 프런트에 맡기라고 안내함. 아직 아무것도 안 옴.\n5층 복도 등 나감. 올라가 보지 않음.', 'b786_1', 'hotel', 'register', 0],
    n49c: ['카페 마감 메모', '3/2 오픈 못 함. 본사 연락 안 됨.\n위층 PC방 알바가 내려와서 우유랑 빵을 가져감. 애들 먹인다고 함. 계산은 나중에 하기로.\n냉장고 전기 나가면 우유부터 버릴 것.', 'b771_1', 'cafe2', 'register', 0],
    esc: ['방탈출 힌트 카드', '3번 방 「사라진 조교」\n힌트 1. 조교는 숫자를 싫어했다.\n힌트 2. 그래서 자물쇠 번호를 학번 뒤 네 자리로 해 놨다.\n힌트 3. 학번은 출석부에 있다. 2117.\n\n직원 메모: 힌트 카드에 답을 적어 두지 말 것. 손님들이 5분 만에 나감.', 'x', '', '', 0],
    zs_cashier: ['계산대 메모', '3/1 마감조. 20시 이후 손님 급증. 생수랑 라면만 카트째로 나감.\n21:30 3번 계산대 손님이 줄 선 사람을 물었음. 보안팀 호출.\n22:00 점장님 방송: 정문 셔터 내립니다. 직원은 4층 생활관으로.\n나는 계산대 정산을 하느라 아직 못 올라갔음.', 'x', '', '', 0],
    zs_taste: ['시식 일지', '3/1 만두 시식 420개. 반응 좋음.\n손님 한 분이 시식은 안 드시고 계속 옆에 서 계심. 말을 걸어도 대답을 안 함.\n마감 방송이 나왔는데도 안 가셔서 보안팀을 불렀음.', 'x', '', '', 0],
    em1: ['고객센터 근무일지', '3/1 22:10 정문·주차장 셔터 내림. 매장 안에 손님 30명쯤 남음.\n3/1 23:00 4층 생활관으로 올려 보냄. 캠핑 코너에 발전기랑 랜턴 있어서 거기 모여 있기로.\n3/2 01:40 3층 식품관 냉장고 전기는 아직 들어옴. 계산대 쪽에 몇 명이 돌아다님. 직원인지 모르겠음.\n3/2 04:00 4층에서 비명. 올라가 보지 못함.', 'b733_3', 'emcs', 'counter', 0],
    zs_guard: ['청원경비 근무수첩', '3/1 21:40 셔터 내림. 지점장님 퇴근. 교대자가 안 와서 내가 남음.\n3/2 02:10 ATM 코너에 사람 셋이 문 두드림. 규정상 못 열어 줌.\n3/2 02:30 계속 두드려서 열어 줌. 지점장님께 문자로 보고함.\n3/2 04:00 그중 한 명이 열이 많이 남. 가스총은 허리에 차고 있음.', 'x', '', '', 0],
    zs_fire: ['출동 수첩', '3/2 01:15 정왕동 원룸 화재 신고 출동. 불은 없었음. 신고자가 문 안에서 긁는 소리만 냄.\n3/2 03:40 복귀. 대원 둘이 물림. 구급대 연락 안 됨.\n장비함 열쇠는 내가 차고 있음. 상황실 서랍에 하나 더 있음.', 'x', '', '', 0],
    zs_nurse: ['접수대 메모', '발열 환자 대기 23명. 원장님은 새벽에 집에 가심.\n해열제는 약장 둘째 칸. 혈압약 찾는 어르신이 많아서 주머니에 따로 챙겨 둠.\n나도 아까부터 열이 남. 37.9도.', 'x', '', '', 0],
    zs_prof: ['연구실 일지', '3/1 개강 준비. 진열장 유리 닦음. 조교가 진짜 칼이냐고 물어서 진짜라고 함.\n3/2 휴강 공지 올림. 학생 둘이 연구실로 피해 옴. 한 명이 물려 있었음.\n진열장 칼을 꺼낼까 하다가 그만둠. 진열장 열쇠는 주머니에 넣어 둠.', 'x', '', '', 0],
    zs_tr: ['PT 일정표', '3/2 06:00 김OO 회원 → 안 옴\n07:00 박OO 회원 → 안 옴\n08:00 처음 보는 사람이 뛰어 들어와서 회원을 물었음. 119에 전화했는데 안 받음.', 'x', '', '', 0],
    zs_drunk: ['폰 화면 (카톡)', '[나] 2차 간다 먼저 자\n[나] 여기 사람들 싸운다ㅋㅋ\n[나] 아니 진짜 문다 사람을\n[나] 택시가 안 잡혀\n[여보] 어디야\n[여보] 전화 좀 받아', 'x', '', '', 0],
    zs_pc: ['모니터에 뜬 채팅', '[팀] 미드 뭐 함\n[팀] ㅈㅅ 옆자리 사람 쓰러짐\n[팀] 119 부르고 옴\n[팀] 일어났는데 좀 이상함\n[팀] 탈주 ㅈㅅ 진짜 미안', 'x', '', '', 0],
    zs_mech: ['작업 지시서', '3/1 그랜저 엔진오일, 타이어 위치 교환 → 완료\n3/2 차주 안 옴. 전화도 안 받음. 리프트에 올린 채로 둠.\n말통에 받아 놓은 기름은 랙 옆.\n퇴근하려는데 셔터 앞에 사람이 서 있음. 불러도 대답을 안 함.', 'x', '', '', 0],
    zs_sabum: ['도장 출석부', '초등부 12명 중 3명 출석. 부모님들이 데리러 옴.\n한 아버지가 애를 안고 들어왔는데 팔을 물려 있었음.\n죽도로 밀어냈는데 계속 달려듦. 목검으로 쳐도 안 멈춤.', 'x', '', '', 0],
    zs_courier: ['배송 앱 화면', '오늘 물량 312개. 완료 41개.\nTIP 생활관 택배실 87개 하차 완료.\n고객 메모: 문 앞에 놔 주세요 ×40\n고객 메모: 초인종 누르지 마세요. 밖에 뭐가 있어요', 'x', '', '', 0],
    zs_mascot: ['전단지 뒷면 메모', '오픈 이벤트 인형탈 알바. 일당 8만.\n탈을 쓰면 앞이 잘 안 보임. 사람들이 뛰어다니길래 이벤트인 줄 알았음.\n누가 다리를 물었는데 탈이 두꺼워서 이가 안 들어감.\n그래서 탈을 안 벗고 있음.', 'x', '', '', 0],
    zs_rider: ['배달 앱 화면', '픽업 완료: 맥도날드\n배달지: 호텔 엘리시움 502호\n요청사항: 문 두드리지 말고 문자 주세요. 복도에 이상한 사람이 있어요.\n상태: 배달 중', 'x', '', '', 0],
  });
  Object.assign(NKIND, { zs_cashier: 'memo', zs_taste: 'ledger', em1: 'ledger', n49a: 'memo', n49b: 'ledger', n49c: 'memo', esc: 'notice', zs_guard: 'ledger', zs_fire: 'ledger', zs_nurse: 'memo', zs_prof: 'ruled', zs_tr: 'ledger', zs_drunk: 'screen', zs_pc: 'screen', zs_mech: 'ledger', zs_sabum: 'ledger', zs_courier: 'screen', zs_mascot: 'memo', zs_rider: 'screen', rk4: 'memo', rk5: 'memo', rk6: 'memo', rk7: 'memo', rk0: 'screen', rk1: 'memo', rk2: 'notice', rk2b: 'memo', rk3: 'ledger' });
  const SAL = '#cf9a84', SAL2 = '#d3a28c', PH = '#b06a54', RF = '#b8b0a6', GLG = '#4f9f8c', GLB = '#3f74b4';
  const tip = TIP;                                      // TIP: 북쪽 17층·남쪽 15층 두 동과 그 사이 낮은 유리 건물, 아래 다섯 층은 띠창
  if (tip) { tip.vol = [
    mkVol(rectP(1873, 2436, 1928, 2452), 0, 51, SAL, RF, 'utip', { pod: 5 }), mkVol(rectP(1928, 2441, 1928.6, 2447), 0, 51, GLG, GLG, 'ugl'), mkVol(rectP(1880, 2439, 1902, 2449), 51, 6, PH, '#9a948c', 'plain'),
    mkVol(rectP(1873, 2452, 1893, 2466), 0, 15, '#58a596', '#9aa39c', 'ugl'),
    mkVol(rectP(1874, 2466, 1929, 2483.5), 0, 45, SAL, RF, 'utip', { pod: 5 }), mkVol(rectP(1896, 2483.5, 1907, 2484.1), 0, 45, GLB, GLB, 'ugl'), mkVol(rectP(1929, 2471, 1929.6, 2479), 0, 45, GLB, GLB, 'ugl'), mkVol(rectP(1890, 2469, 1912, 2480), 45, 5, PH, '#9a948c', 'plain')]; }
  const d2 = M.blds.find(b => b.n === '제2생활관');      // 제2생활관: ㄷ자 15층, 동쪽과 남쪽 면 가운데에 파란 유리
  if (d2) { d2.vol = [
    mkVol(rectP(1954, 2442, 1991, 2460), 0, 45, SAL2, RF, 'utip', { pod: 2 }), mkVol(rectP(1962, 2446, 1982, 2456), 45, 5, PH, '#9a948c', 'plain'),
    mkVol(rectP(1983, 2460, 1991, 2476), 0, 45, SAL2, RF, 'utip', { pod: 2 }), mkVol(rectP(1991, 2463, 1991.6, 2473), 0, 45, GLB, GLB, 'ugl'),
    mkVol(rectP(1954, 2476, 1991, 2495), 0, 45, SAL2, RF, 'utip', { pod: 2 }), mkVol(rectP(1967, 2495, 1978, 2495.6), 0, 45, GLB, GLB, 'ugl'), mkVol(rectP(1962, 2480, 1982, 2491), 45, 5, PH, '#9a948c', 'plain')]; }
  const bc = M.blds.find(b => b.n === '시흥비즈니스센터'); // 비즈니스센터: 세로 줄무늬 고층 + 옥상 녹화한 저층
  if (bc) { bc.wall = '#dfe3e6'; bc.walls = mkWalls(bc.p, bc.wall); bc.vol = [mkVol(rectP(1988, 2598, 2024, 2628), 0, 39, '#dfe3e6', '#b9bcbd', 'umod'), mkVol(rectP(1996, 2604, 2014, 2620), 39, 4, '#c9ced2', '#a9aeb2', 'plain'), mkVol(rectP(2024, 2601, 2058, 2628), 0, 10, '#5f8fb0', '#9aaa6c', 'ulouv', { pod: 1 })]; }
  const st = M.blds.find(b => b.k === 'station');       // 정왕역: 고가 위 승강장, 붉은 철골 지붕
  if (st) { const P = st.p; st.wall = '#cfcdc6'; st.walls = mkWalls(P, st.wall); st.h = 11.1;
    st.vol = [mkVol(P, 0, 6.5, '#cfcdc6', '#b9bcbd', 'plain', { st: 1, sg: { t: '정왕역', col: '#1f4fa0', y: 29, h: 14, w: 120, min: 300 } }), mkVol(P, 6.5, 3.4, '#b4c6cc', '#b4c6cc', 'plain', { st: 2 }), mkVol(P, 9.9, 1.2, '#d5584a', '#e6e3da', 'plain', { ribs: ['#d5584a', 6, 'rgba(176,216,232,.8)'] })]; }
}
function barProps() {                                   // 상가 앞 길가: 입간판, 에어간판, 포차 탁자, 쓰레기
  for (const b of M.blds) { if (!b.zc) continue; const P = b.p, n = P.length / 2, pz = b.z49 ? 0.32 : 0.12;
    for (let k = 0; k < n; k++) { const j = (k + 1) % n, ax = P[2 * k], ay = P[2 * k + 1], dx = P[2 * j] - ax, dy = P[2 * j + 1] - ay, len = Math.hypot(dx, dy); if (len < 7) continue; const ux = dx / len, uy = dy / len, nx = uy, ny = -ux;
      for (let d = 2.5; d < len - 2; d += 5.5) { const hv = hash2(Math.round((ax + ux * d) * 3) + k, Math.round((ay + uy * d) * 3) + b.i); if (hv > pz) continue;
        const o = 1 + (hv * 37 % 1) * 1.2, x = ax + ux * d + nx * o, y = ay + uy * d + ny * o; if (insideBuilding(x, y) || insideBuilding(x + nx * 0.7, y + ny * 0.7) || blocked(x, y) || nearRoad(x, y, 0.3, 1)) continue;
        const q = hv / pz; SPEC.push({ pr: q < 0.42 ? 38 : q < 0.55 ? 39 : q < 0.8 ? (b.z49 ? 40 : 38) : 41, x, y, v: hv * 91 % 1, r: 1, lx: Math.abs(ux) > Math.abs(uy) }); } } }
}
function setupBlds() {
  M.blds.forEach((b, i) => { b.i = i; });
  for (const b of M.blds) if (b.m === 'department_store' && !b.n) b.n = '대형마트';
  for (const i in REAL) { const b = M.blds[i], r = REAL[i]; if (!b) continue; if (r[0] && !b.n) b.n = r[0]; if (r[1]) b.k2 = r[1]; b.real = 1; b.shops = r[2].map(s => ({ s: s[0], n: s[1] })); if (r[1] && !b.n && r[2][0]) b.n = r[2][0][1]; }
  for (const b of M.blds) if (b.n === '시흥소방서') b.k2 = 'fire';
  const MAP = { convenience: 'cvs', restaurant: 'rest', fast_food: 'rest', cafe: 'cafe', bar: 'bar', internet_cafe: 'pc', hairdresser: 'hair', doityourself: 'hw', mobile_phone: 'phone', bakery: 'bakery', pharmacy: 'pharm', doctors: 'clinic', hospital: 'clinic', dentist: 'dental', bank: 'bank', laundry: 'laundry', supermarket: 'mart', veterinary: 'vet', kindergarten: 'acad' };
  for (const p of M.pois) {
    const s = MAP[p.k]; if (!s) continue; let b = insideBuilding(p.x, p.y);
    if (!b) { query(IX.b, M.blds, p.x - 12, p.y - 12, p.x + 12, p.y + 12, tmpS); let bd = 12; for (const c of tmpS) { const d = Math.hypot(c.cx - p.x, c.cy - p.y) - Math.sqrt(c.area) / 2; if (d < bd) { bd = d; b = c; } } }
    if (b && b !== TIP && b.k !== 'station' && !b.real) (b.shops || (b.shops = [])).push({ s, n: p.n || null });
  }
}
function markClosed() { for (const b of M.blds) { b.shut0 = b.k === 'comm' && !b.real && !b.shops && !b.n && !b.k2 && b.m !== 'police'; b.closed = b.shut0 && !(S.br && S.br[b.i]); } }   // 이름도 업종도 모르는 상가는 닫아 둔다
const U0 = ['acad', 'clinic', 'pc', 'kara', 'bill', 'gym', 'office', 'hair', 'bar', 'cafe', 'scafe', 'dojo', 'sauna', 'sgolf', 'cloth', 'comic', 'butcher', 'camp', 'gosi', 'rest'], U49 = ['bar', 'kara', 'pc', 'bill', 'comic', 'board', 'arcade', 'escape', 'rest', 'cafe', 'sgolf', 'hair', 'gym', 'scafe', 'sauna', 'cloth', 'bar', 'gosi', 'dojo', 'camp'];
const UFIX = { '771:3': ['pc', 2, 'PC방'] };   // 건물 번호:층 → 그 층에 꼭 들어가는 가게(이야기가 걸린 곳)   // 49블럭은 술집·노래방·PC방이 많은 대학가
function bten(b, fl) {                                  // 그 층에 들어 있는 가게 이름. bplan이 방을 고르는 순서와 같다
  const c = b._t || (b._t = {}); if (c[fl]) return c[fl]; const L = [];
  if (fl === 2) for (const s of bshops(b).slice(5, 12)) L.push(s.n);
  if (b.k2 || b.m === 'police') { if (!L.length && b.n && b.k2 === 'hotel' && fl === 2) L.push(b.n); return c[fl] = L; }   // 호텔·소방서처럼 통째로 쓰는 건물은 층별 가게가 없다
  { const m = martOf(b, fl); if (m) return c[fl] = [(b.i === 733 ? '이마트 ' : '') + m[2]]; }
  if (UFIX[b.i + ':' + fl]) L.push(UFIX[b.i + ':' + fl][2]);
  if (fl > 1 && L.length < 3) { const U = b.z49 ? U49 : U0; for (let j = 0; j < 4; j++) { const s = U[(hr(b.i * 7 + fl, 60 + j) * U.length) | 0], n = ROOMS[SHOP[s][0]] ? ROOMS[SHOP[s][0]][0] : RNAME[SHOP[s][0]]; if (n && L.indexOf(n) < 0) L.push(n); } }
  return c[fl] = L;
}
const USP = { '공학관E동:4': ['prof', 2, '교수 연구실'], '체육관:2': ['gear', 2, '양궁부 장비실'], '학생회관:3': ['club', 2, '동아리방'], '종합교육관:1': ['facil', 2, '시설관리실'], '대학본부:1': ['rotc', 2, '예비군 연대'] };   // 건물 이름:층 → 그 층에 꼭 들어가는 방
Object.assign(RNAME, { rotc: '예비군 연대', prof: '교수 연구실', gear: '양궁부 장비실', club: '동아리방', facil: '시설관리실' }); Object.assign(FLOORC, { rotc: '#a9ab9a', prof: '#b9a98c', gear: '#b8bcc2', club: '#c8bfae', facil: '#a3a8aa' }); Object.assign(FLOORP, { rotc: 3, prof: 1, gear: 3, club: 4, facil: 3 });
function bshops(b) {                                    // 1층 가게: 지도에 찍힌 업종이 먼저, 모자라면 건물 번호로 정한다
  if (b._s) return b._s; const seen = {}, L = [];
  for (const s of b.shops || []) { const key = s.n ? s.s + s.n : s.s; if (!seen[key]) { seen[key] = seen[s.s] = 1; L.push(s); } }
  const pool = b.k === 'comm' ? ['rest', 'rest', 'cafe', 'cvs', 'bar', 'hair', 'pharm', 'phone', 'bakery', 'stat', 'hw', 'sport', 'laundry', 'realty', 'mart', 'clinic', 'pc', 'rest'] : ['rest', 'cvs', 'hair', 'laundry', 'realty'];
  const n = 0, gen = s => ROOMS[SHOP[s][0]] ? ROOMS[SHOP[s][0]][0] : RNAME[SHOP[s][0]] || '가게';   // 상호를 지어내지 않는다
  for (let k = 0; L.length < n && k < 8; k++) { const s = pool[(hr(b.i, 11 + k) * pool.length) | 0]; if (!seen[s]) { seen[s] = 1; L.push({ s, n: null }); } }
  return b._s = L.slice(0, 12).map((s, k) => ({ s: s.s, n: s.n || gen(s.s) }));
}
/* 안 구조는 건물 면적과 번호로 정해진다: 작은 건물은 방이 복도 한쪽에만 있고, 중간 건물은 계단과 현관 자리가 제각각이고 한쪽이 짧기도 하고,
   큰 상가는 1층 가운데가 트인 홀이다. 대형마트는 층 전체가 벽 없는 매장이다. 이야기가 걸린 건물과 학교·호텔·관공서는 예전 틀을 그대로 쓴다. */
const FIXB = { 733: 1, 786: 1, 771: 1 };
function blay(b) {
  if (b._lay) return b._lay; const k = b.k2 || (b.m === 'police' ? 'police' : b.k), L = { nb: clamp(Math.round(Math.sqrt(b.area) / 5.5) + 1, 2, 7), ci: 1, east: 0, single: 0, half: 0, atrium: 0 };
  if (!(k === 'comm' || k === 'apt' || k === 'villa' || k === 'ind' || k === 'shed' || k === 'church') || FIXB[b.i] || b.m === 'department_store' || b.n) return b._lay = L;
  const a = b.area;
  if (a < 140) { L.nb = 2; L.single = 1; L.ci = 0; }
  else if (a < 330) { L.single = hr(b.i, 201) < 0.55 ? 1 : 0; L.ci = [0, 1, L.nb - 1][(hr(b.i, 202) * 3) | 0]; }
  else if (a < 800) { L.ci = [0, 1, L.nb - 1, (L.nb / 2) | 0][(hr(b.i, 202) * 4) | 0]; L.half = hr(b.i, 204) < 0.4 ? 1 + ((hr(b.i, 205) * 2) | 0) : 0; }
  else { L.ci = (L.nb / 2) | 0; L.atrium = k === 'comm' ? 1 : 0; }
  L.east = hr(b.i, 203) < 0.4 ? 1 : 0; L.ci = clamp(L.ci, 0, L.nb - 1); return b._lay = L;
}
const MART = {   // 대형마트 층: [북쪽 줄, 남쪽 줄, 간판에 쓰는 이름]
  food: [['emcs', 'core', 'emfresh>', 'emfresh', 'emmeat>', 'emmeat', 'emcold'], ['emcheck>', 'emcheck', 'emproc>', 'emproc>', 'emproc', 'emliq>', 'emliq'], '식품관'],
  life: [['emtoy', 'core', 'emhome>', 'emhome', 'emelec>', 'emelec', 'emcamp'], ['emcloth>', 'emcloth>', 'emcloth', 'emsport>', 'emsport', 'emfc>', 'emfc'], '생활관'],
};
const martOf = (b, fl) => (b.i === 733 ? (fl === 3 ? MART.food : fl === 4 ? MART.life : null) : b.m === 'department_store' ? (fl === 1 ? MART.food : fl === 2 ? MART.life : null) : null);
function bplan(F) {
  { const b = bOf(F), m = martOf(b, bFl(F)); if (m) { const P = [m[0].slice(), m[1].slice(), 7]; P.names = {}; return P; } }
  const b = bOf(F), fl = bFl(F), lv = blv(b), LY = blay(b), nb = LY.nb, R = mulberry(strHash('bp' + b.i + '.' + fl));
  const N = Array(7).fill('none'), Sd = Array(7).fill('none'), names = {}, Q = [], add = (t, wd, n) => Q.push([t, wd, n]), k = b.k2 || (b.m === 'police' ? 'police' : b.k);
  const shop0 = (a, z) => { for (const s of bshops(b).slice(a, z)) add(SHOP[s.s][0], SHW[s.s] || 2, s.n); }, shop = () => { if (fl === 1) shop0(0, 5); else if (fl === 2) shop0(5, 12); };
  if (k === 'police') { add('police', 2, '파출소'); add('armory', 1, '무기고'); }
  else if (k === 'hospital') { if (fl === 1) { add('clinic', 2, '응급실'); add('pharm', 2, '원내 약국'); add('office2', 1, '원무과'); } }
  else if (k === 'hotel') shop();
  else if (k === 'fire') { if (fl === 1) { add('firest', 3, '차고와 장비실'); add('office2', 1, '상황실'); } }
  else if (k === 'apt' || k === 'villa') { if (fl === 1 && k === 'apt') { add('lobbyapt', 2, '현관'); add('guard', 1, '경비실'); } shop(); }
  else if (k === 'comm') {
    if (b.shut0 && fl === 1) { const RP = ['hw', 'sport', 'pharm', 'mart', 'elec', 'daiso', 'cvs', 'stat', 'garage', 'cosme', 'camp', 'cloth', 'butcher', 'hw', 'camp']; for (let j = 0; j < 2; j++) { const s = RP[(hr(b.i, 90 + j * 7) * RP.length) | 0]; add(SHOP[s][0], SHW[s] || 2, ROOMS[SHOP[s][0]] ? ROOMS[SHOP[s][0]][0] : RNAME[SHOP[s][0]]); } }
    shop(); if (UFIX[b.i + ':' + fl]) { const u = UFIX[b.i + ':' + fl]; add(u[0], u[1], u[2]); }
    if (fl > 1 && Q.length < 3) { const U = b.z49 ? U49 : U0; for (let j = 0; j < 4; j++) { const s = U[(hr(b.i * 7 + fl, 60 + j) * U.length) | 0]; add(SHOP[s][0], SHW[s] === 1 ? 1 : 2, ROOMS[SHOP[s][0]] ? ROOMS[SHOP[s][0]][0] : RNAME[SHOP[s][0]]); } }
  }
  else if (k === 'ind') { if (fl === 1) { add('factory', 3, '작업장'); add('ware', 2, '자재 창고'); add('lockerr', 1, '탈의실'); add('office2', 1, '사무실'); add('cafeteria', 2, '구내식당'); } else { add('office2', 1, '사무실'); add('office2', 1, '설계실'); add('cafeteria', 2, '구내식당'); add('ware', 2, '창고'); } shop(); }
  else if (k === 'shed') add('ware', 2, '창고');
  else if (k === 'school') { if (fl === 1) { add('teach', 2, '교무실'); add('clinic', 2, '보건실'); add('cafeteria', 2, '급식실'); } }
  else if (k === 'univ') { const sp = USP[b.n + ':' + fl]; if (sp) add(sp[0], sp[1], sp[2]); if (fl === 1) { add('lobbyapt', 2, '로비'); add('cafeteria', 2, '학생식당'); add('office2', 1, '학과 사무실'); } add('labu', 2, '실습실'); }
  else if (k === 'church') { if (fl === 1) add('chapel', 3, '예배당'); add('office2', 1, '교회 사무실'); add('cafeteria', 2, '식당'); }
  const def = k === 'hospital' ? ['ward', 'ward', 'clinic'] : k === 'hotel' ? ['hroom'] : k === 'fire' ? ['lockerr', 'office2'] : k === 'apt' || k === 'villa' ? ['unit', 'unitb', 'unit'] : k === 'school' ? ['class'] : k === 'univ' ? ['lecture', 'office2', 'labu'] : k === 'ind' || k === 'shed' ? ['ware'] : k === 'comm' && fl > 1 ? ['office2', 'gosi', 'unit', 'ware', 'gosi', 'unit'] : ['office2'];
  const W2 = { unitb: 1, class: 1, lecture: 1, labu: 1, ware: 1, clinic: 1 }, ci = lv > 1 ? LY.ci : -1; if (ci >= 0) N[ci] = 'core';
  { const need = Q.reduce((t, q) => t + Math.min(q[1], nb), 0), nFree = nb - (ci >= 0 ? 1 : 0);   // 꼭 들어가야 하는 가게가 다 들어갈 때만 줄인다
    let single = LY.single && need <= nb, half = !single && LY.half && need <= nb + Math.ceil(nFree / 2) - 1 ? LY.half : 0;
    if (single) { for (let i = 0; i < nb; i++) if (N[i] === 'none') N[i] = 'X'; }
    else if (half) { const cut = Math.ceil(nb / 2); for (let i = 0; i < nb; i++) if (N[i] === 'none' && (half === 1 ? i >= cut : i < nb - cut)) N[i] = 'X'; }
    if (LY.atrium && nb >= 5 && need <= 2 * nb - 4) { const m = clamp(ci, 1, nb - 2); if (fl === 1) { Sd[m - 1] = 'atrium>'; Sd[m] = 'atrium'; } else if (Sd[m] === 'none') Sd[m] = 'lounge2'; }
  }
  let un = 0;
  for (const [A, sk] of [[Sd, 1], [N, 0]]) for (let i = 0; i < nb; i++) {
    if (A[i] !== 'none') continue;
    let q = Q.shift(); if (!q) { const t = def[(R() * def.length) | 0]; q = [t, W2[t] ? 2 : 1, null]; }
    let wd = 1; while (wd < q[1] && i + wd < nb && A[i + wd] === 'none') wd++;
    for (let j = 0; j < wd; j++) A[i + j] = q[0] + (j < wd - 1 ? '>' : '');
    names[sk + ':' + i] = q[2] || (q[0].slice(0, 4) === 'unit' ? (fl * 100 + (++un)) + '호' : null);
    i += wd - 1;
  }
  for (let i = 0; i < 7; i++) if (N[i] === 'X') N[i] = 'none';
  const P = [N, Sd, nb]; P.names = names; return P;
}
function nearBld() {                                    // 바로 앞의 건물 벽
  query(IX.b, M.blds, pl.x - 3, pl.y - 3, pl.x + 3, pl.y + 3, tmpN); let best = null, bd = 2.6;
  for (const b of tmpN) { if (b === TIP || b.k === 'station') continue; const P = b.p; for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length, d = distSeg(pl.x, pl.y, P[i], P[i + 1], P[j], P[j + 1]); if (d < bd) { bd = d; best = b; } } }
  return best;
}
const stairAct = (F, dir) => isB(F) ? (dir > 0 ? (bFl(F) < blv(bOf(F)) ? '위층으로 올라가기' : null) : (bFl(F) > 1 ? '아래층으로 내려가기' : null)) : dir > 0 ? (F === 'st1' ? '승강장으로 올라가기' : F < 18 ? '위층으로 올라가기' : null) : (F === 'st2' ? '대합실로 내려가기' : F > 1 ? '아래층으로 내려가기' : F === 1 ? '지하로 내려가기' : null);
/* 멀리서 쏘거나 던지는 것: [탄, 피해, 닿는 거리, 다음까지, 소리 반경] */
const RARE = ['nailgun', 'nails', 'crowbar', 'axe', 'bat', 'hikepack', 'backpack', 'slingshot', 'marble', 'powerbank', 'burner', 'butane', 'vitamin', 'painkiller', 'elight', 'sanitizer'];
const RANGED = { gasgun: ['gasammo', 6, 7, 1.3, 7], bow: ['arrow', 90, 13, 1.0, 2], slingshot: ['marble', 30, 9, 0.9, 3], nailgun: ['nails', 45, 6, 0.5, 7], baseball: ['baseball', 18, 8, 1.0, 4], pistol: ['ammo38', 160, 14, 0.8, 45] };
const BUNDLE = { marble: 6, nails: 10, ammo38: 6, arrow: 4, gasammo: 3 };
function shoot(z, rw) {
  if (atkCd > 0) return; const R0 = RANGED[rw], i = S.inv.indexOf(R0[0]); if (i < 0) return;
  S.inv.splice(i, 1); atkCd = R0[3]; const dx = z.x - pl.x, dy = z.y - pl.y, d = Math.hypot(dx, dy), inS = S.scene === 'in';
  pl.dir = dir8(dx, dy); swing(rw === 'baseball' ? 'throw' : 'gun', rw); sfx(rw === 'pistol' ? 'shot' : rw === 'nailgun' ? 'nail' : rw === 'gasgun' ? 'gas' : rw === 'bow' ? 'bow' : rw === 'slingshot' ? 'sling' : 'throw'); shots.push({ x0: pl.x, y0: pl.y, x1: z.x, y1: z.y, t0: performance.now() }); if (!z.mh) z.mh = Math.max(100, z.hp); noise(pl.x, pl.y, R0[4], true); z.st = 'chase'; z.mem = 8;
  if (Math.random() > (rw === 'pistol' ? 0.92 : 0.96 - d / R0[2] * 0.35)) { toast('빗나갔다.', 900); if (rw === 'baseball' && inS) addDrop(z.x, z.y, '굴러간 야구공', ['baseball']); if (rw === 'bow' && inS && Math.random() < 0.6) addDrop(z.x, z.y, '떨어진 화살', ['arrow']); save(); return; }
  z.hp -= R0[1]; z.hb = 3; z.wu = 0; marks.push({ x: z.x, y: z.y, t0: performance.now(), txt: '-' + R0[1] }); z.stun = rw === 'gasgun' ? 7 : rw === 'baseball' ? 2.2 : rw === 'pistol' ? 1.2 : 0.5; if (rw === 'gasgun') { for (const o of (inS ? zoms : wz)) if (o !== z && Math.hypot(o.x - z.x, o.y - z.y) < 2.6) { o.stun = Math.max(o.stun || 0, 5); o.wu = 0; } toast('가스가 퍼졌다. 근처에 있던 놈들이 굳었다.', 1600); } if (inS) fx.push({ x: z.x, y: z.y, r: 0.6, t: 0, a: 0.8 });
  if (rw === 'baseball' && inS && z.hp > 0) addDrop(z.x, z.y, '굴러간 야구공', ['baseball']);
  if (rw === 'bow' && inS && Math.random() < 0.5) addDrop(z.x, z.y, '박혔던 화살', ['arrow']);
  zfin(z); save();
}
const GNOTE = [
  ['냉장고에 붙은 메모', '엄마 가게 나간다. 밥은 밥솥에 있고 국은 데워 먹어.\n밤에 밖에 시끄러우면 문 열지 말고.'],
  ['관리사무소 안내문', '3월 2일 새벽부터 엘리베이터 운행을 멈춥니다.\n계단을 이용해 주시고, 복도에서 뛰지 마십시오.\n(아래에 누가 볼펜으로) 계단에 감염자 있음. 3층 밑으로 내려가지 마세요'],
  ['알바 인수인계', '사장님 전화 안 받음. 마감은 하고 갑니다.\n뒷문 자물쇠 고장이라 박스로 막아 뒀어요.\n내일 출근해야 하나요? 답장 좀 주세요.'],
  ['찢어진 과제 표지', '공학설계입문 1주차 과제. 제출일 3월 9일.\n(뒷면에 급하게) 정왕역 쪽 가지 마. 사람 너무 많음.'],
  ['택배 부재중 스티커', '방문했으나 부재중이셔서 경비실에 맡깁니다.\n2021. 3. 1. 오후 4시\n경비실에는 아무도 없다.'],
  ['공장 작업 일지', '야간조 3명 결근. 주간조도 연락 안 됨.\n2호기 금형 교체 미완. 프레스 안전핀 꽂아 둠.\n공구함 열쇠는 작업대 서랍.'],
  ['학원 칠판 사진을 뽑은 종이', '3월 개강 연기. 보강 일정은 문자로 안내.\n학원 차량은 당분간 운행 안 함.'],
  ['식당 영수증 뒷면', '외상: 3층 사무실 김치찌개 4, 공기 2.\n월말에 받기.'],
  ['교회 주보', '이번 주 모임은 모두 쉽니다.\n식당 쌀과 통조림은 필요한 분이 가져가세요. 문은 열어 둡니다.'],
  ['포스트잇 여러 장', '1. 물 받아 두기  2. 보조배터리 충전  3. 창문 가리기\n4. 옆집 할머니 확인하기'],
  ['PC방 카운터 메모', '53번 손님 선불 10시간. 어제부터 안 일어남.\n열이 나는 것 같음. 깨우지 말고 가까이 가지 말 것.'],
  ['경비 근무 일지', '02:40 지하주차장 비명 신고. 순찰 나감.\n03:10 복귀. 셔터 내림. 손 물림.\n03:30 열이 나서 숙직실에 누움.'],
];
function buildFloor() {
  const w = IN.w, h = IN.h; IN.t = new Uint8Array(w * h).fill(2); IN.room = new Array(w * h).fill(''); IN.o = new Array(w * h).fill(null); IN.list = []; IN.doors = []; IN.labels = []; IN.home = null;
  const F = S.floor, plan = planOf(F), R = mulberry(strHash(S.seed + 'doors' + (F === 9 ? '' : F)));
  const carve = (x0, y0, x1, y1, r) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { IN.t[y * w + x] = 1; IN.room[y * w + x] = r; } };
  const put = (k, x, y, room, extra) => { const o = Object.assign({ k, x, y, room, id: 'f' + F + ':' + x + ',' + y, rnd: hash2(x * 7 + 1, y * 13 + 5) }, FUR[k], extra || {}); IN.o[y * w + x] = o; IN.list.push(o); return o; };
  carve(1, 7, plan[2] ? 5 * plan[2] - 1 : w - 2, 8, 'corridor');
  let nn = F * 100 + 1, sn = F * 100 + 11;
  for (const side of [0, 1]) for (let i = 0; i < 7; i++) {
    const tp = k => F === 9 && side === 1 && (k === 1 || k === 2) ? 'home' : plan[side][k];           // 912호는 두 칸을 튼 넓은 5인실
    let type = tp(i); if (type === 'none') continue; type = type.replace('>', '');
    let i1 = i; while (i1 < 6 && (tp(i1).slice(-1) === '>' || (MERGE[type] && tp(i1 + 1) === type))) i1++;                    // 같은 종류가 이어지면 벽 없이 한 방
    const xa = 1 + 5 * i, xb = 1 + 5 * i1 + 3, yw = side ? 14 : 1, dy = side ? -1 : 1, Y = r => yw + dy * r, dyd = side ? 9 : 6, P = (k, dx, r, ex) => xa + dx > xb || IN.o[Y(r) * w + xa + dx] ? null : put(k, xa + dx, Y(r), type, ex);
    const nm = plan.names && plan.names[side + ':' + i]; i = i1; carve(xa, side ? 10 : 1, xb, side ? 14 : 5, type);
    if (type === 'core') { carve(xa, 6, xb, 6, 'core'); put('stairs', xa, 1, 'core', { act: stairAct(F, -1), dir: -1 }); put('stairs', xa + 1, 1, 'core', { act: stairAct(F, 1), dir: 1 }); put('elev', xa + 2, 0, 'core'); put('elev', xa + 3, 0, 'core'); IN.labels.push({ x: xa + 2, y: 6, n: fname(F) }); continue; }
    if (OPENR[type]) { carve(xa, dyd, xb, dyd, type); IN.labels.push({ x: (xa + xb) >> 1, y: dyd, n: nm || RNAME[type] }); }
    else {
      const door = { x: xa + 1, y: dyd, id: 'd' + F + ':' + (xa + 1) + ',' + dyd, st: 'closed', n: RNAME[type] };
      IN.t[dyd * w + xa + 1] = 3; IN.room[dyd * w + xa + 1] = 'corridor'; IN.doors.push(door); IN.labels.push(door); if (nm) door.n = nm;
      if (type === 'dorm' || type === 'home') { door.n = (side ? sn++ : nn++) + '호'; door.st = type === 'home' ? 'closed' : R() < 0.35 ? 'locked' : 'closed'; }
      if (type === 'lab' || type === 'admin') door.st = R() < 0.45 ? 'locked' : 'closed';              // 기업 사무실은 잠긴 곳이 많다
      if (type === 'bank' || type === 'art') door.st = 'locked';
      if (out(F) && type !== 'mech') door.st = 'open';                                                // 가게 문은 열려 있다
      if (type === 'soffice') { door.st = 'locked'; door.key = 'stationcard'; }
      if (type === 'armory') { door.st = 'locked'; door.key = 'armkey'; }
      if (F === 5 && side === 0 && i1 === 4) { door.st = 'closed'; door.n = '루멘바이오'; }             // 선호가 일하던 연구소
      if (F === 1 && type === 'lounge') door.n = 'TIP 라운지';
    }
    if (ROOMS[type]) { for (let s of ROOMS[type][3].split(' ')) { if (s[0] === '?') { s = s.slice(1); if (R() < 0.4) continue; } const a = s.split('@'), cr = a[1].split(','); P(a[0], +cr[0], +cr[1], side ? { fy: 1 } : null); } }
    else if (type === 'home') {
      const H = k => ({ home: k });
      P('desk', 2, 0, H('desk0')); P('bedh', 0, 0, H('bed0')); P('bedf', 0, 1); P('bedh', 0, 2, H('bed2')); P('bedf', 0, 3); P('bedh', 8, 0, H('bed1')); P('bedf', 8, 1); P('bedh', 8, 2, H('bed3')); P('bedf', 8, 3); P('bedh', 6, 1, { label: '선호 침대 밑' }); P('bedf', 6, 2);
      P('desk', 6, 0, H('desk3')); P('desk', 3, 0, H('desk1')); P('fridge', 4, 0, H('fridge')); P('desk', 5, 0, H('desk2')); P('closet', 0, 4, H('closet')); P('shoe', 3, 4, H('shoe')); P('closet', 5, 4); P('closet', 6, 4); P('table', 4, 2, { cont: null }); P('sofa', 7, 4);
      IN.home = { x: xa + 1.5, y: Y(2) + 0.5 };
    }
    else if (type === 'dorm') {
      P('bedh', 0, 0); P('bedf', 0, 1); P('fridge', 1, 0); P('desk', 2, 0); P('bedh', 3, 0); P('bedf', 3, 1);
      P('bedh', 0, 2); P('bedf', 0, 3); P('desk', 3, 2); P('desk', 3, 3); P('closet', 0, 4); P('shoe', 3, 4);
    }
    else if (type === 'hall') { P('exit', 6, 0); P('exit', 7, 0); for (const c of [9, 10, 12, 13]) P('prop', c, 3, { v: 'gate', h: 1.0, c: '#8c9499', n: '개찰구' }); P('vend', 15, 0, { n: '승차권 발매기', act: '승차권 발매기 살펴보기', k2: 'atm' }); P('vend', 16, 0, { n: '승차권 발매기', act: '승차권 발매기 살펴보기', k2: 'atm' }); P('sofa', 2, 1, { n: '의자' }); P('sofa', 3, 1, { n: '의자' }); P('trash', 18, 2); }
    else if (type === 'plat') { for (let c = 2; c <= 20; c++) P('prop', c, 0, c === 11 ? { v: 'train', h: 2.3, c: '#d9dde0', n: '열차', act: '열차 출발시키기', k2: 'train' } : { v: 'train', h: 2.3, c: '#d9dde0', n: '열차' }); P('prop', 22, 0, { v: 'junk', h: 0.9, c: '#6b5a4a', n: '선로를 막은 손수레', act: '선로 치우기', k2: 'track' }); P('prop', 23, 0, { v: 'junk', h: 0.7, c: '#6b5a4a', n: '선로를 막은 손수레' }); P('sofa', 5, 3, { n: '의자' }); P('sofa', 6, 3, { n: '의자' }); P('vend', 16, 3); }
    else if (type === 'soffice') { P('desk', 0, 0, { label: '역무실 책상' }); P('desk', 1, 0, { label: '역무실 책상' }); P('closet', 3, 0, { fix: 'trainkey', label: '열쇠함' }); P('sofa', 0, 3); }
    else if (type === 'mech') { P('prop', 1, 0, { v: 'gen', h: 1.2, c: '#5f6b4f', n: '비상발전기', act: '비상발전기에 경유 넣기', k2: 'gen' }); P('lshelf', 3, 0, { label: '공구 선반' }); P('lshelf', 3, 1, { label: '공구 선반' }); P('closet', 0, 3, { fix: 'railhammer', label: '선로 장비함' }); }
    else if (type === 'mart') { for (const r of [0, 1, 2, 3]) P('fridge', 0, r, { label: '냉장 진열대' }); for (const r of [1, 3]) for (const c of [2, 3, 4, 6, 7, 8, 9, 11, 12]) P('counter', c, r, { label: '진열대' }); P('counter', 13, 0, { label: '계산대' }); P('lshelf', 5, 0, { label: '생활용품 선반' }); P('lshelf', 10, 0, { label: '생활용품 선반' }); }   // 문 앞줄(4)은 비워 둔다
    else if (type === 'pharm') { for (const c of [0, 1, 2, 3]) P('closet', c, 0, { label: '약품장' }); P('counter', 6, 2, { label: '접수대' }); P('counter', 7, 2, { label: '접수대' }); P('sofa', 2, 3, { n: '대기 의자' }); }
    else if (type === 'gasr') { P('counter', 0, 0, { label: '계산대' }); P('counter', 1, 0, { label: '진열대' }); P('closet', 3, 0, { fix: 'jerry', label: '말통 보관함' }); P('lshelf', 8, 0, { label: '정비 선반' }); P('lshelf', 8, 1, { label: '정비 선반' }); P('fridge', 5, 0, { label: '음료 냉장고' }); }
    else if (type === 'police') { P('desk', 0, 0, { label: '근무 책상' }); P('desk', 1, 0, { label: '근무 책상' }); P('closet', 8, 0, { label: '장비 보관함' }); P('closet', 8, 1, { label: '장비 보관함' }); P('sofa', 4, 3); P('sofa', 5, 3); P('counter', 4, 0, { label: '민원대' }); }
    else if (type === 'laundry') { for (let c = 0; c < 4; c++) P('washer', c, 0); P('lshelf', 3, 2); P('lshelf', 3, 3); }
    else if (type === 'lounge') { P('counter', 0, 0); P('counter', 1, 0); P('fridge', 2, 0, { label: '공용 냉장고' }); P('water', 3, 0); P('vend', 0, 2); P('table', 2, 3); P('table', 3, 3); if (xb - xa > 4) { P('sofa', 6, 0); P('sofa', 7, 0); P('sofa', 8, 0); P('table', 6, 2); P('table', 7, 2); } }
    else if (type === 'study') { for (let c = 0; c <= xb - xa; c++) if (c % 5 !== 4) P('books', c, 0); P('sdesk', 0, 2); P('sdesk', 0, 3); P('sdesk', 3, 2); P('sdesk', 3, 3); if (xb - xa > 4) { P('sdesk', 6, 2); P('sdesk', 6, 3); P('sdesk', 8, 2); P('sdesk', 8, 3); } }
    else if (type === 'rotc') { P('desk', 0, 0, { label: '행정병 책상' }); P('closet', 2, 0, { fix: 'etool', label: '예비군 장비 캐비닛', lock: 'pry', lockMsg: '철제 캐비닛에 자물쇠가 걸려 있다. 빠루나 도끼로 젖히면 열린다.' }); P('closet', 3, 0, { label: '피복 캐비닛' }); P('lshelf', 5, 0, { label: '서류 선반' }); P('sofa', 0, 3); }
    else if (type === 'prof') { P('desk', 0, 0, { label: '교수 책상' }); P('books', 2, 0); P('books', 3, 0); P('showcase', 5, 0, { fix: 'katana', label: '유리 진열장', lock: 'profkey', brk: 1, lockMsg: '유리 진열장이 잠겨 있다. 안에 칼이 보인다. 열쇠로 열거나, 뭘 들고 있으면 깨고 꺼낼 수 있다.' }); P('sofa', 0, 3); P('sofa', 1, 3); }
    else if (type === 'gear') { P('closet', 0, 0, { fix: 'bow', label: '양궁부 캐비닛', lock: 'n:rk2b', lockMsg: '번호 자물쇠가 걸려 있다. 네 자리다. 번호를 알아야 한다.' }); P('closet', 1, 0, { label: '장비 캐비닛' }); P('lshelf', 3, 0, { label: '매트 선반' }); P('lshelf', 4, 0, { label: '공 선반' }); }
    else if (type === 'club') { P('desk', 0, 0, { label: '동아리방 책상' }); P('desk', 1, 0, { label: '동아리방 책상' }); P('sofa', 0, 3); P('sofa', 1, 3); P('books', 3, 0, { label: '잡지 선반' }); P('closet', 5, 0, { label: '사물함' }); }
    else if (type === 'facil') { P('lshelf', 0, 0, { fix: 'chainsaw', label: '공구 선반' }); P('lshelf', 1, 0, { label: '공구 선반', extra: ['crowbar', 'jerry0', 'hose'] }); P('lshelf', 3, 0, { label: '자재 선반' }); P('vise', 4, 0); P('desk', 5, 0, { label: '작업 일지 책상' }); }
    else if (type === 'office') { P('desk', 0, 0, { label: '사감 책상' }); P('desk', 1, 0, { label: '사감 책상' }); P('closet', 3, 0, { fix: 'keybox', label: '열쇠 보관함' }); P('sofa', 0, 3); P('books', 3, 3, { label: '서류 선반' }); }
    else if (type === 'parcel') { for (let c = 0; c < 4; c++) P('lshelf', c, 0, { label: '택배 선반' }); for (const [c, r] of [[0, 2], [0, 3], [3, 2], [3, 3]]) P('lshelf', c, r, { label: '택배 선반' }); }
    else if (type === 'cvs') { for (let c = 0; c < 3; c++) P('fridge', c, 0, { label: '음료 냉장고' }); P('counter', 8, 0, { label: '계산대' }); for (const c of [3, 4, 5, 6]) P('counter', c, 2, { label: '진열대' }); P('counter', 5, 0, { label: '진열대' }); P('counter', 6, 0, { label: '진열대' }); }
    else if (type === 'cafe') { P('counter', 0, 0, { label: '카페 카운터' }); P('counter', 1, 0, { label: '쇼케이스' }); P('fridge', 3, 0, { label: '카페 냉장고' }); P('table', 3, 3); }
    else if (type === 'book') { for (let c = 0; c < 4; c++) P('books', c, 0, { label: '서가' }); P('counter', 3, 2, { label: '문구 진열대' }); P('counter', 3, 3, { label: '문구 진열대' }); }
    else if (type === 'health') { P('closet', 0, 0, { label: '약품장' }); P('closet', 1, 0, { label: '약품장' }); P('bedh', 3, 0, { cont: null, label: null, act: '침대에 누워서 자기' }); P('bedf', 3, 1); P('desk', 0, 2, { label: '상담 책상' }); }
    else if (type === 'bank') { P('counter', 0, 1, { label: '창구' }); P('counter', 1, 1, { label: '창구' }); P('counter', 2, 1, { label: '창구' }); P('vend', 3, 3, { n: '현금인출기', act: '현금인출기 살펴보기', k2: 'atm' }); }
    else if (type === 'lobby') { for (const c of [2, 3, 4]) P('counter', c, 2, { label: '안내데스크' }); P('exit', 6, 0); P('exit', 7, 0); for (const c of [10, 11, 12]) P('sofa', c, 1); P('prop', 0, 0, { v: 'plant', h: 1.3, c: '#55724f' }); P('prop', 13, 0, { v: 'plant', h: 1.3, c: '#55724f' }); P('table', 11, 3); }
    else if (type === 'gym') { for (const c of [0, 1, 2, 3, 4]) P('prop', c, 0, { v: 'tread', h: 0.25, c: '#3a3d42', n: '러닝머신' }); for (const r of [0, 1, 2]) P('lshelf', 13, r, { label: '덤벨 거치대' }); P('table', 7, 2, { n: '벤치', cont: null }); P('table', 9, 2, { n: '벤치', cont: null }); P('water', 11, 0); P('lshelf', 6, 0, { label: '사물함' }); P('lshelf', 7, 0, { label: '사물함' }); }
    else if (type === 'golf') { for (const c of [0, 3, 6]) { P('prop', c, 0, { v: 'screen', h: 2.2, c: '#e9eef0', n: '스크린' }); P('prop', c + 1, 0, { v: 'screen', h: 2.2, c: '#e9eef0', n: '스크린' }); } P('lshelf', 8, 1, { label: '골프백 거치대' }); P('lshelf', 8, 2, { label: '골프백 거치대' }); P('sofa', 4, 3); P('sofa', 5, 3); }
    else if (type === 'gx') { P('lshelf', 0, 0, { label: '매트 선반' }); P('lshelf', 1, 0, { label: '매트 선반' }); P('prop', 3, 0, { v: 'screen', h: 2.0, c: '#cfd8dc', n: '거울' }); }
    else if (type === 'kara') { P('counter', 0, 0, { label: '노래방 카운터' }); for (const c of [3, 6]) { P('prop', c, 0, { v: 'kara', h: 1.5, c: '#3b3350', n: '노래방 기계', act: '노래방 기계 켜기' }); P('sofa', c, 2); P('sofa', c + 1, 2); } P('vend', 8, 3); }
    else if (type === 'pp') { for (const c of [2, 3, 6, 7]) P('table', c, 2, { v: 'pp', c: '#2f6f8f', n: '탁구대', cont: null }); P('lshelf', 0, 0, { label: '라켓 선반' }); }
    else if (type === 'garden') { for (const c of [0, 3, 6, 9, 12]) P('prop', c, 0, { v: 'plant', h: 1.1, c: '#55724f' }); P('sofa', 4, 2, { n: '벤치' }); P('sofa', 5, 2, { n: '벤치' }); P('sofa', 10, 2, { n: '벤치' }); P('trash', 13, 3); }
    else if (type === 'lab') { P('desk', 0, 0, { label: '연구원 책상' }); P('desk', 1, 0, { label: '연구원 책상' }); P('lshelf', 3, 0, { label: '공구 선반' }); P('lshelf', 3, 1, { label: '공구 선반' }); P('sdesk', 0, 3); }
    else if (type === 'seminar') { for (const [c, r] of [[1, 1], [2, 1], [1, 2], [2, 2]]) P('table', c, r); P('counter', 3, 0, { label: '다과 테이블' }); }
    else if (type === 'startup') { P('desk', 0, 0, { label: '공용 책상' }); P('desk', 1, 0, { label: '공용 책상' }); P('desk', 3, 0, { label: '공용 책상' }); P('lshelf', 8, 0, { label: '시제품 선반' }); P('lshelf', 8, 1, { label: '시제품 선반' }); P('sofa', 5, 2); P('sofa', 6, 2); P('counter', 5, 0, { label: '다과 테이블' }); }
    else if (type === 'admin') { P('desk', 0, 0, { label: '사무 책상' }); P('desk', 3, 0, { label: '사무 책상' }); P('closet', 3, 2, { label: '서류 캐비닛' }); P('sofa', 0, 3); }
    else if (type === 'rest') { for (const [c, r] of [[1, 1], [2, 1], [5, 1], [6, 1], [1, 3], [5, 3], [6, 3]]) P('table', c, r); P('counter', 8, 0, { label: '배식대' }); }
    else if (type === 'recep') { for (const c of [3, 4, 5]) P('counter', c, 0, { label: '케이터링 테이블' }); for (const c of [9, 10, 14, 15, 20, 21]) P('table', c, 2, { cont: null }); for (const c of [24, 25, 26, 29, 30]) P('sofa', c, 1, { n: '창가로 돌려놓은 의자' }); P('closet', 33, 0, { label: '비품함' }); P('prop', 0, 0, { v: 'plant', h: 1.3, c: '#55724f' }); P('prop', 18, 0, { v: 'plant', h: 1.3, c: '#55724f' }); }
    else if (type === 'vip') { P('sofa', 0, 0); P('sofa', 1, 0); P('sofa', 2, 0); P('table', 1, 2, { cont: null }); P('fridge', 8, 0, { label: '미니바' }); P('closet', 8, 2, { label: '옷장' }); P('sofa', 5, 3); }
    else if (type === 'pantry') { P('counter', 0, 0, { label: '탕비실 선반' }); P('counter', 1, 0, { label: '탕비실 선반' }); P('fridge', 2, 0, { label: '탕비실 냉장고' }); P('water', 3, 0); }
    else if (type === 'mess') { for (const c of [0, 1, 2]) P('counter', c, 0, { label: '배식대' }); P('water', 4, 0); for (const c of [2, 3, 6, 7, 10, 11, 14, 15]) { P('table', c, 2, { label: '식탁' }); if (c % 4 === 2) P('table', c, 3, { label: '식탁' }); } P('trash', 18, 0); }
    else if (type === 'foodc') { P('counter', 0, 0, { label: '푸드코트 주방' }); P('counter', 1, 0, { label: '푸드코트 주방' }); P('fridge', 3, 0, { label: '업소용 냉장고' }); if (xb - xa > 4) { P('counter', 5, 0, { label: '푸드코트 주방' }); P('counter', 6, 0, { label: '푸드코트 주방' }); P('fridge', 8, 0, { label: '업소용 냉장고' }); P('table', 6, 3, { cont: null }); } P('table', 1, 3, { cont: null }); }
    else if (type === 'art') { for (const r of [1, 2, 3]) for (let c = 0; c <= xb - xa; c++) if (c % 5 !== 4 && c !== 1) P('sofa', c, r, { n: '객석' }); }
    else if (type === 'kitchen') { P('counter', 0, 0, { label: '조리대' }); P('counter', 1, 0, { label: '조리대' }); P('counter', 2, 0, { label: '조리대' }); P('fridge', 3, 0, { label: '업소용 냉장고' }); P('fridge', 3, 1, { label: '업소용 냉장고' }); }
  }
  if (isB(F) && martOf(bOf(F), bFl(F))) for (let x = 5; x < w - 2; x += 5) for (const [y0, y1] of [[2, 5], [10, 13]]) {   // 대형마트: 매장 사이 칸막이를 트고 기둥만 남긴다
    const l = IN.room[y0 * w + x - 1], r = IN.room[y0 * w + x + 1]; if (IN.t[y0 * w + x] !== 2 || !/^em/.test(l) || !/^em/.test(r)) continue;
    for (let y = y0; y <= y1; y++) { IN.t[y * w + x] = 1; IN.room[y * w + x] = l; }
  }
  for (const [k, x] of [['fire', 15], ['fire', 30], ['trash', 34]]) if (IN.t[7 * w + x] === 1) put(k, x, 7, 'corridor');
  if (out(F) && F !== 'st1' && F !== 'st2' && (!isB(F) || bFl(F) === 1)) put('exit', isB(F) && blay(bOf(F)).east ? 5 * blay(bOf(F)).nb - 1 : 1, 8, 'corridor');
  const SPN = { cvs: 'cvn', clinic: 'phn', police: 'pol' }; let spn = 0;                 // 편의점·의원·파출소 쪽지는 처음 들어간 그런 가게에 놓인다
  if (isB(F)) for (const rt in SPN) { if (spn || S.notes[SPN[rt]]) continue; const A = IN.list.filter(o => o.room === rt && (o.k === 'register' || o.k === 'desk')); if (A.length) { A[0].note = SPN[rt]; spn = 1; } }
  if (isB(F) && !spn) { const R3 = mulberry(strHash('gn' + F)); if (R3() < 0.4) { const C = IN.list.filter(o => o.cont && o.cont !== 'fire'); if (C.length) C[(R3() * C.length) | 0].note = 'g' + (1 + ((R3() * GNOTE.length) | 0)); } }
  npcPlace(F, put);
  if ((isB(F) && blv(bOf(F)) > 1) || (!out(F) && !isB(F))) {   // 층이 여럿인 건물: 계단 가까운 복도 벽에 층별 안내판을 건다
    const cx = (IN.list.find(o => o.k === 'stairs') || { x: 3 }).x, ok = x => x > 1 && x < w - 2 && IN.t[6 * w + x] === 2 && IN.t[7 * w + x] === 1 && !IN.o[6 * w + x] && IN.t[6 * w + x - 1] === 2 && IN.t[6 * w + x + 1] === 2;
    for (let d = 1; d < w; d++) { const x = ok(cx - d) ? cx - d : ok(cx + 3 + d) ? cx + 3 + d : -1; if (x >= 0) { put('dirb', x, 6, 'corridor'); break; } }
    if (!IN.list.some(o => o.k === 'dirb')) for (let d = 1; d < w; d++) { const pil = x => x > 1 && x < w - 2 && IN.t[6 * w + x] === 2 && IN.t[7 * w + x] === 1 && !IN.o[6 * w + x], x = pil(cx - d) ? cx - d : pil(cx + 3 + d) ? cx + 3 + d : -1; if (x >= 0) { put('dirb', x, 6, 'corridor'); break; } }   // 벽이 없는 층은 기둥에 건다
  }
  if (F === 8) { const d = IN.doors.find(q => q.n === '812호'); if (d) { d.st = 'locked'; const A = IN.list.filter(o => o.cont && o.room === 'dorm' && Math.abs(o.x - d.x) <= 2 && o.y > 9); if (A.length) { A[0].fix = 'hoard'; A[0].note = 'h812'; } } }   // 8층 냉장고를 턴 방. 마스터키가 있어야 열린다
  for (const d of IN.doors) if (S.doors[d.id]) d.st = 'open';
  IN.dmap = new Array(w * h).fill(null); for (const d of IN.doors) IN.dmap[d.y * w + d.x] = d; vis = null; visKey = '';
  for (const o of IN.list) { const m = S.mv[o.id]; if (m) { if (IN.o[o.y * w + o.x] === o) IN.o[o.y * w + o.x] = null; o.x = m[0]; o.y = m[1]; } }   // 옮겨 둔 가구는 옮긴 자리에
  for (const o of IN.list) if (S.mv[o.id]) IN.o[o.y * w + o.x] = o;
  hold = null;
  if (F === 'b733_1') { const o = IN.list.find(o => o.room === 'pharm' && o.cont && o.k === 'medcab') || IN.list.find(o => o.room === 'pharm' && o.cont); if (o) o.extra = ['bpmed']; }   // 수진이 찾는 혈압약
  { const E = IN.list.filter(o => o.room === 'escape'), c = E.find(o => o.k === 'closet'), bk = E.find(o => o.k === 'books' && o.cont) || E.find(o => o.k === 'desk'); if (c) { c.fix = 'escape'; c.lock = 'n:esc'; c.label = '방탈출 자물쇠 상자'; c.lockMsg = '네 자리 번호 자물쇠가 걸려 있다. 방탈출 문제다. 힌트 카드가 어디 있을 것이다.'; } if (bk && !bk.note) bk.note = 'esc'; }
  if (isB(F) && bOf(F).k2 === 'fire' && bFl(F) === 1) { const A = IN.list.filter(o => o.cont && o.k === 'desk' && o.room === 'office2'); if (A.length) A[0].extra = ['firekey']; }   // 상황실 책상의 장비함 열쇠
  if (isB(F) && bFl(F) === 1 && bOf(F).shops && bOf(F).shops.some(q => q.n === '호텔 엘리시움')) { const o = IN.list.find(o => o.k === 'hsafe'); if (o) { o.fix = 'taser'; o.lock = 'n:rk6'; o.lockMsg = '금고에 번호 자물쇠가 달려 있다. 네 자리다.'; } }
  if (isB(F) && bOf(F).n === '공학관E동' && bFl(F) === 1) { const A = IN.list.filter(o => o.cont && (o.k === 'desk' || o.k === 'closet')); if (A.length) A[0].extra = ['profkey']; }   // 조교 책상 서랍의 진열장 열쇠
  for (const id in NOTES) { const N = NOTES[id]; if (N[2] !== F || !N[3]) continue; const A = IN.list.filter(o => o.room === N[3] && o.k === N[4] && o.cont); if (A.length) A[N[5] % A.length].note = id; }
}
/* 시야: 벽과 닫힌 문 너머는 보이지 않는다. 한 번 본 곳은 어둡게 남는다 */
let vis = null, seen = null, visKey = '';
function computeVis() {
  const w = IN.w, h = IN.h; if (!vis || vis.length !== w * h) { vis = new Uint8Array(w * h); seen = new Uint8Array(w * h); }
  const key = Math.floor(pl.x * 4) + ',' + Math.floor(pl.y * 4) + ',' + IN.doors.filter(d => d.st === 'open').length; if (key === visKey) return; visKey = key; vis.fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = IN.t[y * w + x]; if (t !== 1 && t !== 3) continue;
    const dx = x + 0.5 - pl.x, dy = y + 0.5 - pl.y, dist = Math.hypot(dx, dy); if (dist > 18) continue;
    const n = Math.ceil(dist * 4); let ok = true;
    for (let i = 1; i < n; i++) {
      const cx = Math.floor(pl.x + dx * i / n), cy = Math.floor(pl.y + dy * i / n); if (cx === x && cy === y) break;
      const tt = IN.t[cy * w + cx]; if (tt === 2 || (tt === 3 && IN.dmap[cy * w + cx].st !== 'open')) { ok = false; break; }
    }
    if (ok) { vis[y * w + x] = 1; seen[y * w + x] = 1; }
  }
}
const stOf = (x, y) => x < 0 || y < 0 || x >= IN.w || y >= IN.h ? 0 : vis[y * IN.w + x] ? 2 : seen[y * IN.w + x] ? 1 : 0;
const visNear = (x, y) => vis && vis[y * IN.w + x];
const tileAt = (x, y) => x < 0 || y < 0 || x >= IN.w || y >= IN.h ? 2 : IN.t[y * IN.w + x];
function solidIn(x, y) {
  const t = tileAt(x, y); if (t === 2 || t === 0) return true;
  if (t === 3) { const d = IN.dmap[y * IN.w + x]; return d && d.st !== 'open'; }
  return !!IN.o[y * IN.w + x];
}
function moveIn(dx, dy) {
  const R = 0.3; let nx = pl.x + dx, ny = pl.y + dy;
  for (let pass = 0; pass < 2; pass++) for (let ty = Math.floor(ny) - 1; ty <= Math.floor(ny) + 1; ty++) for (let tx = Math.floor(nx) - 1; tx <= Math.floor(nx) + 1; tx++) {
    if (!solidIn(tx, ty)) continue;
    const cx = clamp(nx, tx, tx + 1), cy = clamp(ny, ty, ty + 1), d = Math.hypot(nx - cx, ny - cy);
    if (d < R && d > 1e-6) { nx = cx + (nx - cx) / d * R; ny = cy + (ny - cy) / d * R; }
    else if (d <= 1e-6) { nx = pl.x; ny = pl.y; }
  }
  pl.x = nx; pl.y = ny;
}
/* 가까이 있는 것 하나를 골라 버튼에 띄운다 */
let target = null, busy = 0, busyFn = null, busyMax = 0;
const SVGF = d => '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + d + '"/></svg>';
const ICON = {
  none: SVGF('M8 11V5.5a1.5 1.5 0 0 1 3 0V10h.6V4a1.5 1.5 0 0 1 3 0v6h.6V5.5a1.5 1.5 0 0 1 3 0V15a6.5 6.5 0 0 1-6.5 6.5c-2.4 0-4.2-1-5.4-3L3.6 13.800a1.5 1.5 0 0 1 2.5-1.6L8 14.500z'),
  open: SVGF('M12 2 3 6.500v11L12 22l9-4.500v-11zM12 4.300l5.700 2.800L12 10 6.300 7.100zM5 8.800l6 3v7.400l-6-3zm8 10.400v-7.400l6-3v7.400z'),
  door: SVGF('M6 2h12v20H6zM14.500 10.800a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z'),
  enter: SVGF('M10 2h10v20H10v-5h2.500v2.500h5v-15h-5V7H10zM3 10.500h7.200L8 8.200 9.800 6.500 15 12l-5.200 5.500L8 15.800l2.200-2.300H3z'),
  stairs: SVGF('M3 21v-4.500h4.500V12H12V7.500h4.500V3H21v18z'),
  water: SVGF('M12 2s7 7.300 7 12.300A7 7 0 0 1 5 14.300C5 9.300 12 2 12 2z'),
  put: SVGF('M10.500 3h3v8H17l-5 5.500L7 11h3.500zM4 19h16v2.500H4z'),
  look: SVGF('M10.500 3a7.500 7.500 0 0 1 6 12l4.300 4.300-1.700 1.700-4.300-4.300A7.500 7.500 0 1 1 10.500 3zm0 2.500a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'),
  lock: SVGF('M7 10V7.500a5 5 0 0 1 10 0V10h1.500v11h-13V10zm2.500 0h5V7.500a2.500 2.500 0 0 0-5 0z'),
  x: SVGF('M5.700 4 12 10.300 18.300 4 20 5.700 13.700 12l6.300 6.300-1.700 1.700-6.300-6.300L5.700 20 4 18.300l6.300-6.300L4 5.700z'),
  fist: SVGF('M7 8.500A1.500 1.500 0 0 1 10 8.500V7a1.500 1.500 0 0 1 3 0v-.500a1.500 1.500 0 0 1 3 0V8a1.500 1.500 0 0 1 3 0v6.500A6.500 6.500 0 0 1 12.500 21h-1A6.500 6.500 0 0 1 5 14.500V12a2 2 0 0 1 2-2zM8 12.200v1.300h9v-1.300z'),
  long: SVGF('M16.500 2.200 21.800 7.500 10.500 18.800l-2.300.400-1.500 2.300-2.700.500-1.500-1.500.500-2.700 2.300-1.500.400-2.300z'),
  short: SVGF('M4 4h10l4 3v4h-4V9h-2.500v12h-4V9H4z'),
  gun: SVGF('M2 6h18v2h1.500v3H13l-1 2.500H9.500L8.200 19H3.500l1.800-6H2z'),
  ball: SVGF('M14.500 5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM2 7h5v2H2zm-1 4h5v2H1zm1 4h5v2H2z'),
  note: SVGF('M6 2h9l5 5v15H6zm8 1.800V8h4.200zM9 12h8v1.700H9zm0 3.500h8v1.700H9z'),
  folder: SVGF('M3 5h6l2 2.500h10V19H3z'),
  bubble: SVGF('M4 4h16v12H10l-4.500 4v-4H4z'),
  map: SVGF('M9 3 3 5v16l6-2 6 2 6-2V3l-6 2zm.800 2.400 4.400 1.500v11.700l-4.400-1.500z'),
  heart: SVGF('M12 21 4.500 13.300a5 5 0 0 1 7.100-7.100l.400.400.400-.400a5 5 0 0 1 7.100 7.100z'),
  card: SVGF('M2 5h20v14H2zm3 3.500v5h5v-5zm7 0v1.700h7V8.500zm0 3.300v1.700h5v-1.700z'),
  call: SVGF('M6.500 3 10 3.500l1 4.500-2.200 1.500a11 11 0 0 0 5.700 5.700L16 13l4.500 1 .500 3.500C21 19.500 19.500 21 17.500 21 9.500 21 3 14.500 3 6.500 3 4.500 4.500 3 6.500 3z'),
  check: SVGF('M4 3h16v18H4zm3.500 4.200 1.600 1.600 3-3 1.200 1.200-4.200 4.200L6.300 8.400zM14.500 7h3.500v1.800h-3.500zM7 14h11v1.800H7zm0 3.200h8V19H7z'),
  gear: SVGF('M10 2h4l.600 2.700 1.700.700 2.300-1.500 2.800 2.800-1.500 2.300.700 1.700L23.300 11v4l-2.700.600-.700 1.700 1.500 2.300-2.800 2.800-2.300-1.500-1.700.700L14 22h-4l-.600-2.700-1.700-.700-2.300 1.500-2.800-2.800 1.500-2.300-.700-1.700L.700 13v-4l2.700-.600.700-1.700-1.500-2.300 2.800-2.800 2.300 1.500 1.700-.700zm2 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z'),
};
const CATI = {   // 물건 종류별 표식: [바탕색, 그림]
  '식량': ['#b9772e', 'M3 11h18a9 9 0 0 1-6 8.500V21H9v-1.500A9 9 0 0 1 3 11zM6 9l11.500-6 .800 1.400L9 9z'], '음료': ['#3f7fb0', 'M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z'],
  '의약': ['#c24d4d', 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'], '도구': ['#6b7280', 'M20.500 6.500 17 10l-3-3 3.500-3.500a5.500 5.500 0 0 0-7 7L3 18l3 3 7.500-7.500a5.500 5.500 0 0 0 7-7z'],
  '무기': ['#8a3b2e', 'M17.300 3.200a2.400 2.400 0 0 1 3.400 3.400L9.900 17.400l-1.100-.200-.800 2.600-2.500.800-1.200-1.200.800-2.500 2.600-.800-.200-1.100z'], '의류': ['#7a6aa8', 'M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z'],
  '가방': ['#4f6b4a', 'M9 4a3 3 0 0 1 6 0v1h1.500A3.500 3.500 0 0 1 20 8.500V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.500A3.500 3.500 0 0 1 7.500 5H9zm2 1h2V4a1 1 0 0 0-2 0zM7 13v5h10v-5z'], '책': ['#a0703c', 'M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zm3 4v2h8V7zm-1 11a1 1 0 0 0 1 1h9v-2H8a1 1 0 0 0-1 1z'],
  '전자': ['#3d4a5c', 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h8V5z'], '잡화': ['#8d8676', 'M14.500 3a6.500 6.500 0 0 0-6.200 8.500L2 17.800V22h4.200v-2.500h2.500V17h2.500l1.100-1.100A6.500 6.500 0 1 0 14.500 3zm2 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z'],
  '기록': ['#b08f2e', 'M6 2h9l5 5v15H6zm8 1.800V8h4.200zM9 12h8v1.700H9zm0 3.500h8v1.700H9z'],
};
/* ---------- 물건 그림 ----------
   16×16 도트. 틀(ITPL)에 색만 바꿔 끼운다. 토큰: 사각형 = 색 x y w h, 선 = /색 x1 y1 x2 y2 굵기, 타원 = o색 cx cy rx ry (16진수 한 자리씩). 색 _ 는 지우기. */
const IFIX = { K: '#2b2f36', W: '#f4f1e8', S: '#cfd4d8', G: '#7b828a', Y: '#e2b93b', R: '#c8473c', B: '#3f7fb0', T: '#b07a45', U: '#70492a', E: '#4f8a55', O: '#e0802c' };
const ITPL = {
  bottle: 'b6142 a6341 a5462 a5669 c5863', bigbottle: 'b6142 a6341 a448b c4784', glass: 'b7121 a7224 a6641 a5768 c5a63',
  can: 'S5261 a536b c5763 S5e61', tin: 'S36a1 a37a4 c38a2 S3ba1', sqtin: 'S4491 a4597 c4792', carton: 'a7221 a6341 a5441 a4589 c4883',
  cup: 'b34a2 a4684 a5a64 c4782', papercup: 'W4481 a4584 a5963 W4581', pouch: 'b33a1 a34a9 b3da1 c5764', tallpouch: 'b4281 a438a b4d81 c6744',
  boxu: 'a428c c4583 b6a42', medbox: 'b35a1 a36a7 R7813 R6931', bar: 'a27c4 b2714 bd714 c5962', kimbap: 'a7322 a6542 a5762 a4982 a3ba2 c6943',
  tray: 'a25c8 W3654 b9643 c9a41 E3b51', ricebowl: 'b35a2 a4785 a5c61', jar: 'b5362 a458a c5863', tub: 'b34a2 a4688 c5963',
  bread: 'oa8753 a3886 b3d81', apple: 'oa8944 U8312 E9421 W6711', gyul: 'oa8944 E7421 W6711', eggs: 'a2723 a5723 a8723 ab723 b1ad4 c1ad1 c4b11 c7b11 cab11',
  ball: 'oa8944 c6613 ca913', tube: 'b2822 a4783 ac615', blister: 'S35a7 a4622 a7622 aa622 a4922 a7922 aa922',
  roll: 'oa8955 o_8922', bandage: 'oa7955 o_7922 aac42', mask: '/S45231 /Sb5d31 /S4a2c1 /Sbadc1 a4586 b4581 c4781 c4981', pump: 'b5231 b7322 a5569 c5863',
  wipes: 'b35a1 a36a7 W6842', thermo: '/W4bc32 /S2d4b1 Bb411', vial: 'b6342 S6548 a6945', syringe: '/Sb4693 /aa5781 /Gd2b41 /Gc1e31 /S692d1',
  cutter: '/a3cb43 /Sb4d21', scissors: '/S6bb22 /Sab522 oa5c22 oabc22 o_5c11 o_bc11', driver: '/a2d683 /S79d21', lighter: 'a6658 S6452 Ka322',
  flash: 'a2783 Sa635 Yd615', battery: 'S7221 b6343 a6648', powerbank: 'a438b B6511 B8511 Ba511 S6c41', cable: 'oa8a55 o_8a44 /a44661 S2233 /ac4b61 Sc222',
  ties: 'oa7a44 o_7a33 aa633 /ad4f21', rope: 'oa8964 b7528 c3911 c4a11 cb811 cc911', hanger: 'S8212 S9111 Sa211 /a862a2 /a86ea2', opener: '/a3cb42 oSb432 o_b411',
  chopsticks: '/a3dc31 /a5dd51', kettle: 'a3787 b4661 K6521 a1822 Kb911 Kc913 Kbc11', burner: 'S28c1 a29c5 K4623 Ka623 K6741 R3b22 bab33',
  butane: 'S7122 a536b c5663 W5a61', pan: 'oK6955 oa6944 Kb842', ext: 'K6231 K7412 a5569 W5862 /Kb5d81', multitap: 'a27c4 K4822 K7822 Ka822 R2811',
  elight: 'K6341 a4588 Y5763 K5b61', umbrella: '/a4bc33 /Sc3e11 /K2d4b1', basket: 'K4481 K4413 Kb413 b27c1 a38a5 _5a12 _8a12 _ba12',
  jug: 'b5232 a448a _9522 c4963', towel: 'a36a7 c38a1 c3ba1', blanket: 'a35a3 b38a3 a3ba3', cbox: 'a35a8 b35a2 c7524',
  broom: '/Tc2781 /a6a3d4', jerry: 'a3599 b8332 _4632 c5a52',
  bat: '/b3d6a2 /a79c43', dumbbell: 'a2536 ab536 S5762', guitar: 'oa5b33 oa7922 /T88d32 K4b11 Kd211', lamp: 'K5d61 K7815 /K78b41 ab254 Yb621',
  golfclub: '/S52bc1 aac32', wrench: '/a4bb42 aa233 _c212 a3b22', knife: '/K3d682 /a79c42 ad311', axe: '/T3dc42 a8254 Sd215',
  hammer: '/T4da72 /a94d83', pipe: '/a3dc42 Gb333', crowbar: '/a3dc42 ac222 ab211 a2d21', shovel: '/T5bc42 /a2e4c4 Kc222',
  cue: '/a2ed31 /Wd3e21', halligan: '/R3dc42 /Kb3e62 /K3d2b2 Sd211', etool: '/U3d992 /E99d53 /Eb5e33', taser: 'K4686 Y4882 S5412 Sa412 /B63a31', railhammer: '/T2eb51 /G94e93 /K94e91', katana: '/K2e5b2 /S6ad32 /W6ad31 /Y4a6c1', bow: 'oT8866 o_6866 /W838d1 /U28d81 Sd722', arrow: '/U3dc41 Sc322 /R2e4c2', chainsaw: 'O2866 K3542 S8973 K8871 K8c71 W3a22', sickle: 'oSa644 o_b743 /T3e7a2', pickaxe: '/T3dc42 /G82e82', cleaver: 'S6386 W6381 K2542 _c411', lumber: '/T3dd33 /U3d5b3', nailbat: '/K3d6a2 /T79c43 Sa311 Sd611 Sc211 Se511 S9611 Sb811', spear: '/T2eb51 /Sb5e22 Ka611', slingshot: 'T7926 /T7a442 /T8ab42 R4381', nailgun: 'a3594 Sc622 a5935 b9925', pistol: 'a3693 a9935 b7a21 G8722',
  baton: '/K3d6a3 /a7ac42',
  top: 'b6341 a34a3 a2627 ac627 a546a c6b42 _7411 _8411', puffer: 'b6341 a34a3 a2627 ac627 a546a c5861 c5b61 c2911 cc911 _7411 _8411', pants: 'b4481 a4582 a4739 a9739 a7722',
  socks: 'a3437 a3a52 b3431 a9437 a9a52 b9431', sneakers: 'a2755 a7962 G2bc2 c3911 c5911 c8a31', slippers: 'a2bc2 b5943 W6913 W8913',
  gloves: 'a4768 a4414 a6314 a8314 aa414 ac832 b4d81', cap: 'a6451 a5562 a4773 bb932 c8311',
  backpack: 'K7222 a448a b5964 c5741', hikepack: 'K7122 b4382 a458a c3833 cc833 b6a42', tote: 'b5413 ba413 b5361 a36a8 c6843',
  crossbag: '/K38821 /K82c81 a3896 b3892 Y7b21', carrier: 'K6113 K9113 K6141 a4489 c6517 c9517 K4d22 Kad22', shopbag: 'a4422 aa422 a4688 c6944',
  book: 'a439b b432b c7542 c7931', notebook: 'a439b W7542 K4411 K4711 K4a11 K4d11',
  phone: 'a526c b6349 W7d21', laptop: 'a34a7 b4585 S2bc2 K6c41', buds: 'oa5722 a5914 oab722 ab914', speaker: 'a438b ob8622 ob8b22',
  calc: 'a438b b5462 W5811 W7811 W9811 W5a11 W7a11 W9a11 W5c11 W7c11 O9c11', usb: 'S6343 K7411 a5668 c7922',
  card: 'c7232 a35a7 b4734 G8741 G8931', keycard: 'a35a7 b37a2 Y4a21', coins: 'oa8a54 b4771 Y7522 c6b41', pen: '/a4cc42 /K2e3d1 /Sc4d31',
  postit: 'a4499 bbb22 c6651 c6851', mirror: 'oa8644 ob8633 c7b24', pack: 'W6212 W8312 a546a b5463', game: 'a26c7 b26c1 W4933 Y9933 K5a11 Kaa11',
  plugs: 'a3835 a4711 aa835 ab711 c4611 c5511 c6441 ca511 cb611', marbles: 'oa5a22 ob9622 ocbb22 W4911 W8511', nails: 'G3591 S3695 G5615 G7615 G9615 S3b12 S6b12 S9b12 Sbb12',
  ammo: 'a3726 b3522 a7726 b7522 ab726 bb522', key: 'oa5533 o_5511 /a77cc2 aad12 acb12', paper: 'a438b _b311 b5551 b5761 b5961 b5b41',
};
const IDEF = {
  ramen: 'pouch #d1432f #f2c230 #f4f1e8', cupramen: 'cup #f4f1e8 #d1432f #d1432f', rice: 'ricebowl #f4f1e8 #d1432f', tuna: 'tin #e2b93b S #2f6fa8', ham: 'sqtin #2f4f9a S #e2b93b',
  kimbap: 'kimbap #2e3a2f K #f4f1e8', dosirak: 'tray #3a3f46 #c8473c #e2b93b', snack: 'tallpouch #e0802c #f2c230 #f4f1e8', choco: 'bar #6a4628 #e2b93b #f4f1e8', ebar: 'bar #4f8a55 #cfd4d8 #f4f1e8',
  cereal: 'boxu #e2b93b #c8473c #f4f1e8', bread: 'bread #d9a865 #b07a45', egg: 'eggs #f6ead2 #b9ad98 #9a8f7c', kimchi: 'jar #c8473c #f4f1e8 #f4f1e8', gim: 'pouch #2e4a36 #1f3326 #e2b93b',
  gochu: 'tub #c8473c #e2b93b #f4f1e8', apple: 'apple #c8473c', gyul: 'gyul #ee9a2e', jelly: 'tallpouch #d96a9a #f4f1e8 #f2c230', chicken: 'pouch #f4f1e8 #3f7fb0 #e9b7a0',
  mandu: 'tallpouch #3f7fb0 #f4f1e8 #f1e3c8', coffeemix: 'boxu #f2c230 #c8473c #70492a', protein: 'jar #2b2f36 #c8473c #e2b93b',
  water5: 'bottle #a9d4ee #3f7fb0 #3f7fb0', water2: 'bigbottle #a9d4ee #3f7fb0 #3f7fb0', ion: 'bottle #dfeaf2 #3f7fb0 #2f6fa8', cancoffee: 'can #70492a S #f1e3c8', edrink: 'can #22262b S #9ad13a',
  milk: 'carton #f4f1e8 S #3f7fb0', cola: 'bottle #3a2620 #c8473c #c8473c', beer: 'can #e2b93b S #f4f1e8', soju: 'glass #4f8a55 #cfd4d8 #f4f1e8', pet: 'bottle #dfe8ee #cfd4d8 #eef3f6',
  band: 'medbox #f1e3c8 #e9b7a0', bandage: 'bandage #f4f1e8', betadine: 'bottle #7a3b24 #f4f1e8 #f2c230', painkiller: 'blister #c8473c', coldmed: 'blister #e2b93b', digest: 'blister #4f8a55',
  pas: 'medbox #f4f1e8 #4f8a55', mask: 'mask #a9d4ee #7fb7d6 #dff0f8', sanitizer: 'pump #dfeaf2 #f4f1e8 #3f7fb0', wipes: 'wipes #7fb7d6 #3f7fb0', thermo: 'thermo', ointment: 'tube #f4f1e8 #c8473c #3f7fb0',
  vitamin: 'jar #f4f1e8 #e0802c #e0802c', sample: 'vial #7a2f6a #2b2f36', cure: 'syringe #5fc4b0',
  cutter: 'cutter #e2b93b', scissors: 'scissors #c8473c', driver: 'driver #c8473c', multitap: 'multitap #f4f1e8', lighter: 'lighter #e0802c', flash: 'flash #2b2f36', battery: 'battery #2b2f36 #e2b93b', candle: 'tube #f4f1e8 #e0802c #f4f1e8', pgen: 'speaker #d0552f #2b2f36', katana: 'katana', bow: 'bow', arrow: 'arrow', chainsaw: 'chainsaw', bokken: 'cue #8a5a34', sickle: 'sickle', pickaxe: 'pickaxe', cleaver: 'cleaver', lumber: 'lumber', nailbat: 'nailbat', spear: 'spear', profkey: 'key #e2b93b', firekey: 'key #c8473c', halligan: 'halligan', etool: 'etool', taser: 'taser', railhammer: 'railhammer', whetstone: 'sqtin #7b828a #5a6067', bpmed: 'medbox #f4f1e8 #3f7fb0', gasgun: 'pistol #8a5a34 #2b2f36', gasammo: 'tube #e2b93b #c8473c #e2b93b', woodglue: 'tube #f4f1e8 #e2b93b #e2b93b',
  powerbank: 'powerbank #f4f1e8', cable: 'cable #f4f1e8', tape: 'roll #c79a5a', ducttape: 'roll #4f8a8a', ties: 'ties #f4f1e8', rope: 'rope #e9e2d2 #c8473c #b9b2a0', hanger: 'hanger #c79a5a',
  opener: 'opener #c8473c', chopsticks: 'chopsticks #d9b27a', papercup: 'papercup #f4f1e8', kettle: 'kettle #f4f1e8 #cfd4d8', burner: 'burner #3f7fb0 #dfe6ea', butane: 'butane #e0802c S #f4f1e8',
  pan: 'pan #5f666e', ext: 'ext #c8473c', elight: 'elight #e0802c', umbrella: 'umbrella #3d4a5c', basket: 'basket #7fb7d6 #5f9ab8', detergent: 'jug #3f7fb0 #f4f1e8 #f2c230',
  bleach: 'bigbottle #f4f1e8 #3f7fb0 #f2c230', towel: 'towel #f4f1e8 S #7fb7d6', blanket: 'blanket #d9c9a8 #b9a37c', box: 'cbox #c79a5a #d9b27a #f1e3c8', broom: 'broom #e2b93b', mop: 'broom #dfe6ea',
  diesel: 'jerry #e2b93b #2b2f36 #c8473c',
  bat: 'bat #c79a5a #2b2f36', dumbbell: 'dumbbell #3a3f46', guitar: 'guitar #c98a45', stand: 'lamp #f4f1e8', golfclub: 'golfclub #7b828a', wrench: 'wrench #9aa0a6', knife: 'knife #dfe6ea',
  axe: 'axe #c8473c', hammer: 'hammer #7b828a', pipe: 'pipe #9aa0a6', crowbar: 'crowbar #3f5f8a', shovel: 'shovel #9aa0a6', cue: 'cue #c79a5a', slingshot: 'slingshot', nailgun: 'nailgun #e2b93b #2b2f36',
  baseball: 'ball #f4f1e8 #c8473c #c8473c', pistol: 'pistol #3a3f46 #70492a', baton: 'baton #9aa0a6', marble: 'marbles #cfd4d8 #9aa0a6 #dfe6ea', nails: 'nails', ammo38: 'ammo #c79a3a #b07a45',
  hoodie: 'top #7b828a #5f666e #6a7078', jumper: 'top #2f3f6a #f4f1e8 #e2b93b', padding: 'puffer #22262b #3a3f46 #3a3f46', jeans: 'pants #3f5f8a #70492a', trpants: 'pants #3a3f46 #f4f1e8',
  socks: 'socks #f4f1e8 #c8473c', sneakers: 'sneakers #e9e6df #c8473c #c8473c', slippers: 'slippers #2b2f36 #2b2f36', gloves: 'gloves #f1e3c8 #c8473c', cap: 'cap #2f3f6a #26335a #f4f1e8',
  backpack: 'backpack #3d4a5c #2f3a4a #cfd4d8', hikepack: 'hikepack #c8473c #2b2f36 #7b828a', ecobag: 'tote #f1e3c8 #b9a37c #4f8a55', crossbag: 'crossbag #70492a #5e3d24',
  carrier: 'carrier #4f8a8a #3f7070', shopbag: 'shopbag #e9e2d2 #c79a5a #c8473c',
  bookmath: 'book #3f5f8a #2f4a70 #f4f1e8', bookcircuit: 'book #4f8a55 #3a6a40 #f4f1e8', bookaid: 'book #f4f1e8 #c8473c #c8473c', booktoeic: 'book #e2b93b #b8922a #2b2f36',
  novel: 'book #8a5a7a #6a4460 #f4f1e8', note: 'notebook #e0802c', cookbook: 'book #e9b7a0 #c8473c #70492a',
  phone: 'phone #2b2f36 #7fb7d6', laptop: 'laptop #9aa0a6 #7fb7d6', earbuds: 'buds #f4f1e8', speaker: 'speaker #c8473c #2b2f36', calc: 'calc #3a3f46 #b9c9a8', usb: 'usb #3f7fb0 #f4f1e8 #f4f1e8',
  idcard: 'card #f4f1e8 #e9b7a0 #3f7fb0', cardkey: 'keycard #f4f1e8 #3f7fb0', stationcard: 'card #f2c230 #e9b7a0 #2b2f36', coins: 'coins #8a5a34 #e2b93b #70492a', pen: 'pen #3f7fb0', postit: 'postit #f2e36a #d9c94a #8a7a2a',
  mirror: 'mirror #d96a9a #cfe6f0 #d96a9a', cigar: 'pack #f4f1e8 #c8473c', boardgame: 'game #4f8a55 #3a6a40', earplug: 'plugs #e0802c #e0802c #3f7fb0',
  armkey: 'key #9aa0a6', trainkey: 'key #e2b93b', masterkey: 'key #c8473c',
};
const ICAT = { '식량': 'pouch #b9772e #8a5a22 #f4f1e8', '음료': 'bottle #a9d4ee #3f7fb0 #3f7fb0', '의약': 'medbox #f4f1e8 #dfe6ea', '도구': 'wrench #9aa0a6', '무기': 'bat #c79a5a #2b2f36', '의류': 'top #7b828a #5f666e #6a7078', '가방': 'backpack #3d4a5c #2f3a4a #cfd4d8', '책': 'book #a0703c #70492a #f4f1e8', '전자': 'phone #2b2f36 #7fb7d6', '잡화': 'cbox #c79a5a #d9b27a #f1e3c8' };
const hx1 = c => parseInt(c, 16);
function iconGrid(def) {
  const p = def.split(' '), T = ITPL[p[0]], col = k => (k === '_' ? null : k === 'a' ? p[1] || '#9aa0a6' : k === 'b' ? p[2] || p[1] || '#7b828a' : k === 'c' ? p[3] || p[2] || '#f4f1e8' : IFIX[k]), G = new Array(256).fill(undefined);
  const fix = v => (v && IFIX[v] ? IFIX[v] : v), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < 16 && y < 16) G[y * 16 + x] = c === null ? undefined : fix(c); };
  for (const t of T.split(' ')) {
    if (!t) continue;
    if (t[0] === '/') { const c = col(t[1]), x1 = hx1(t[2]), y1 = hx1(t[3]), x2 = hx1(t[4]), y2 = hx1(t[5]), w = hx1(t[6] || '1'), n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) || 1, o = (w - 1) >> 1;
      for (let i = 0; i <= n; i++) { const x = Math.round(x1 + (x2 - x1) * i / n), y = Math.round(y1 + (y2 - y1) * i / n); for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (w < 3 || !((a === 0 || a === w - 1) && (b === 0 || b === w - 1))) set(x + a - o, y + b - o, c); } }
    else if (t[0] === 'o') { const c = col(t[1]), cx = hx1(t[2]), cy = hx1(t[3]), rx = hx1(t[4]), ry = hx1(t[5]); for (let y = -ry; y < ry; y++) for (let x = -rx; x < rx; x++) { const u = (x + 0.5) / rx, v = (y + 0.5) / ry; if (u * u + v * v <= 1.02) set(cx + x, cy + y, c); } }
    else { const c = col(t[0]), x0 = hx1(t[1]), y0 = hx1(t[2]), w = hx1(t[3]), h = hx1(t[4]); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x0 + x, y0 + y, c); }
  }
  return G;
}
function iconPx(id) {                                   // 16×16 RGBA. 오른쪽·아래 가장자리는 살짝 어둡게, 바깥엔 테두리
  const it = ITEMS[id], def = id.slice(0, 2) === 'n:' ? 'paper #f1e9d2 #8d8676' : IDEF[it && it.base ? it.base : id] || ICAT[it && it.c] || ICAT['잡화'], G = iconGrid(def), D = new Uint8ClampedArray(1024), at = (x, y) => (x < 0 || y < 0 || x > 15 || y > 15 ? undefined : G[y * 16 + x]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = G[y * 16 + x], k = (y * 16 + x) * 4;
    if (c) { const v = parseInt(c.slice(1), 16), sh = !at(x + 1, y) || !at(x, y + 1) ? 0.8 : !at(x - 1, y) && !at(x, y - 1) ? 1.12 : 1; D[k] = Math.min(255, ((v >> 16) & 255) * sh); D[k + 1] = Math.min(255, ((v >> 8) & 255) * sh); D[k + 2] = Math.min(255, (v & 255) * sh); D[k + 3] = 255; }
    else if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1)) { D[k] = 34; D[k + 1] = 38; D[k + 2] = 43; D[k + 3] = 255; }
  }
  return D;
}
const ICU = {};
function iconURL(id) { if (ICU[id]) return ICU[id]; const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'), im = x.createImageData(16, 16); im.data.set(iconPx(id)); x.putImageData(im, 0, 0); return (ICU[id] = c.toDataURL()); }
function iconEl(id, cls) { const s = document.createElement('span'); s.className = cls || 'pic'; s.style.backgroundImage = 'url(' + iconURL(id) + ')'; return s; }
function findTarget() {
  target = null; let bd = 1.5;
  const fa = pl.dir * Math.PI / 4, fcx = Math.cos(fa), fcy = Math.sin(fa), sc = (x, y) => { const dx = x - pl.x, dy = y - pl.y, d = Math.hypot(dx, dy); return d >= 1.5 ? 9 : d - 0.45 * (dx * fcx + dy * fcy) / (d || 1); };   // 가까우면서 바라보는 쪽에 있는 것을 고른다
  if (hold) target = { place: 1, label: (hold.label || hold.n || '가구') + ' 내려놓기' };
  else if (S.scene === 'in') {
    {
    if (S.dev) for (const d of S.dev) { if (d.f !== S.floor) continue; const q = sc(d.x, d.y); if (q < bd && visNear(Math.floor(d.x), Math.floor(d.y))) { bd = q; target = { dev: d, label: d.k === 'candle' ? '양초 끄고 줍기' : '발전기 살피기' }; } }
    for (const o of IN.drops) { if (!S.conts[o.id] || !S.conts[o.id].length) continue; const d = sc(o.x + 0.5, o.y + 0.5);   // 다 턴 것은 더 잡히지 않는다
      if (d < bd && visNear(o.x, o.y)) { bd = d; target = { o, label: o.label + ' 뒤지기' }; } }
    for (const o of IN.list) { if ((!o.cont && !o.act) || !visNear(o.x, IN.t[o.y * IN.w + o.x] === 2 ? o.y + 1 : o.y)) continue; const slp = o.k === 'sofa' || o.k === 'bedf' || (o.k === 'bedh' && !o.cont); if (slp && S.fatigue > 70) continue; const d = sc(o.x + 0.5, o.y + 0.5) - (o.v === 'npc' ? 0.4 : 0) + (slp ? 0.3 : 0); if (d < bd) { bd = d; target = { o, label: o.cont ? o.label + ' 열기' : o.act }; } }   // 사람은 옆 서랍보다 먼저 잡힌다
    for (const dr of IN.doors) { if (dr.st === 'open') continue; const d = sc(dr.x + 0.5, dr.y + 0.5); if (d < bd) { bd = d; target = { door: dr, label: dr.n + ' 문 열기' }; } }
    }
  } else if (S.scene === 'world' && TIP && RIDE) { if (Math.abs(RS) < 1.6) target = { off: 1, label: '내리기' }; }
  else if (S.scene === 'world' && TIP) {
    const nb = nearBld(); if (nb) if (nb && nb.closed && S.br && S.br[nb.i]) nb.closed = false;
    if (nb) target = nb.closed ? { locked: nb, label: PRY.some(hasI) ? '자물쇠 따기' : '셔터가 내려져 있다' } : { enter: { f: 'b' + nb.i, n: bname(nb) }, label: bname(nb) + ' 들어가기' };
    let m = 1e9; const P = TIP.p; for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length; m = Math.min(m, distSeg(pl.x, pl.y, P[i], P[i + 1], P[j], P[j + 1])); }
    if (m < 3.5) target = { enter: 'tip', label: 'TIP 생활관 들어가기' };
    { let bv = null, bdv = 1.25; for (const o of vehNear(pl.x, pl.y, 4, tmpV)) { const T = VT[o.t], ca = Math.cos(o.a), sa = Math.sin(o.a), dx = pl.x - o.x, dy = pl.y - o.y, d = Math.hypot(Math.max(0, Math.abs(dx * ca + dy * sa) - T.L / 2), Math.max(0, Math.abs(-dx * sa + dy * ca) - T.W / 2)); if (d < bdv) { bdv = d; bv = o; } }
      if (bv) target = { veh: bv, label: vname(bv) + ' 살펴보기' }; }
    for (const p of PUMPS) if (Math.hypot(p.x - pl.x, p.y - pl.y) < 3.6) target = { pump: p, label: '주유기 쓰기' };
    for (const p of PLACES) if (Math.hypot(p.x - pl.x, p.y - pl.y) < 4.5 && !(target && (target.veh || target.pump))) target = { enter: p, label: p.n + ' 들어가기' };
    if (S.dev) for (const d of S.dev) if (d.f === 'w' && Math.hypot(d.x - pl.x, d.y - pl.y) < 1.8) target = { dev: d, label: d.k === 'candle' ? '양초 끄고 줍기' : '발전기 살피기' };
    for (const b of S.wd || []) if (Math.hypot(b.x - pl.x, b.y - pl.y) < 2.2) target = { wd: b, label: b.n ? b.n + ' 뒤지기' : b.d ? '내려놓은 물건 줍기' : '떨어진 가방 줍기' };
  }
  aimFind(); atkHud();
  const b = $('act'), L = $('actl'), cancel = busy > 0 && !!busyKey, on = cancel || (target && !busy && !sheetOpen), ic = cancel ? 'x' : !target ? 'none' : target.place ? 'put' : target.locked ? 'lock' : target.door ? 'door' : target.enter || target.veh || target.off ? 'enter' : target.pump ? 'water' : target.wd ? 'open' : target.dev ? 'look' : target.o.cont ? 'open' : target.o.k === 'stairs' ? 'stairs' : target.o.k === 'water' ? 'water' : 'look';
  if (b.dataset.ic !== ic) { b.dataset.ic = ic; b.firstElementChild.innerHTML = ICON[ic]; }
  const lab = cancel ? '그만두기' : on ? target.label : ''; b.className = on ? 'rb' : 'rb off'; L.style.display = on ? 'block' : 'none'; if (on && L.textContent !== lab) L.textContent = lab;
  const bb = $('busyb'); if (cancel) { bb.style.display = 'block'; const t = busyLab + ' · 움직이면 멈춘다'; if (bb.firstElementChild.textContent !== t) bb.firstElementChild.textContent = t; bb.lastElementChild.firstElementChild.style.width = (100 * (1 - busy / busyMax)).toFixed(1) + '%'; } else if (bb.style.display !== 'none') bb.style.display = 'none';
  $('look').style.display = S.scene === 'in' ? 'none' : 'flex';
  $('mvb').style.display = on && !cancel && !hold && target && canMove(target.o) ? 'flex' : 'none';
}
let atkKey = '';
function atkHud() {                                     // 공격 버튼: 든 것, 남은 내구나 탄, 지금 닿는 대상이 있는지
  const e = eqOf(), V = e && WVIS[e], cls = !e ? 'fist' : V ? V[0] : 'short', R0 = e && RANGED[e], d = e && WEAP[e] ? durOf(e) / WDUR[e] : -1, n = R0 ? ammoOf(e) : -1;
  const key = e + '|' + Math.round(d * 50) + '|' + n + '|' + (aim ? 1 : 0); if (key === atkKey) return; atkKey = key;
  const b = $('atk'); if (b.dataset.ic !== cls) { b.dataset.ic = cls; b.firstElementChild.innerHTML = ICON[cls]; }
  $('atkn').textContent = e ? ITEMS[e].n : '맨손'; const C0 = $('atkc'); C0.style.display = R0 ? 'block' : 'none'; if (R0) { C0.textContent = n; C0.className = n ? '' : 'none'; }
  const D0 = $('atkd'); D0.style.display = d >= 0 ? 'block' : 'none'; if (d >= 0) { D0.firstElementChild.style.width = Math.max(6, d * 100) + '%'; D0.className = d < 0.25 ? 'low' : ''; }
  b.className = aim ? 'rb hot' : 'rb';
}
function toast(t, ms) { { const now = Date.now(); if (now - tsndT > 250) for (const q of TSND) if (q[0].test(t)) { tsndT = now; sfx(q[1]); break; } } const e = $('msg'); e.textContent = t; e.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => e.style.opacity = 0, ms || 2200); }
function act() {
  if (busy > 0 && busyKey) return cancelBusy();
  if (!target || busy || sheetOpen) return; const T = target;
  if (T.place) return placeHold();
  if (T.off) return dismount(); if (T.veh) return vmenu(T.veh); if (T.pump) return pumpUse();
  if (T.locked) {                                       // 잠긴 상가: 빠루나 도끼로 딴다. 오래 걸리고 동네가 다 듣는다
    const tool = PRY.find(hasI) || null, b = T.locked;
    if (!tool) return toast('셔터에 자물쇠가 걸려 있다. 빠루나 도끼가 있으면 딸 수 있다.', 3200);
    toast(ITEMS[tool].n + '로 자물쇠를 딴다. 소리가 크게 난다.', 2800); noise(pl.x, pl.y, 30, true); sfx('shutter');
    startBusy(tool === 'halligan' ? 4 : tool === 'crowbar' ? 9 : 13, () => { noise(pl.x, pl.y, 30, true); sfx('shutter'); if (!S.br) S.br = {}; S.br[b.i] = 1; b.closed = false; toast('셔터가 올라갔다. 이제 들어갈 수 있다.', 2600); logAdd('잠긴 상가 셔터를 땄다.'); save(); }, 'lock' + b.i, '자물쇠 따는 중');
    return;
  }
  if (T.o && T.o.lock && !(S.ul && S.ul[T.o.id])) { const lk = T.o.lock, code = lk.slice(0, 2) === 'n:', pt = lk === 'pry' ? PRY.find(hasI) : null, ok = code ? S.notes[lk.slice(2)] : lk === 'pry' ? pt : S.inv.indexOf(lk) >= 0, U = S.ul || (S.ul = {});
    if (ok) { U[T.o.id] = 1; sfx(pt ? 'bang' : 'door'); if (pt) noise(pl.x, pl.y, 14, true); toast(pt ? ITEMS[pt].n + '로 문짝을 젖혔다. 소리가 났다.' : code ? '쪽지에 있던 번호를 돌렸다. 열렸다.' : '열쇠가 맞는다. 열렸다.', 2200); }
    else if (T.o.brk && eqOf() && WEAP[eqOf()]) { U[T.o.id] = 1; sfx('glass'); noise(pl.x, pl.y, 16, true); toast('유리를 깼다. 소리가 크게 났다.', 2200); }
    else return toast(T.o.lockMsg || '잠겨 있다.', 4200); save(); }
  if (T.o && T.o.cont) { busy = 0.45 * (has('quick') ? 0.5 : 1) * (has('coward') && zoms.some(z => Math.hypot(z.x - pl.x, z.y - pl.y) < 6) ? 2 : 1); busyFn = () => { sfx('open'); openSheet(T.o); }; noise(pl.x, pl.y, 2.5); }
  else if (T.door) { if (T.door.st === 'locked' && S.inv.indexOf(T.door.key || 'masterkey') < 0) sfx('locked'), toast(T.door.key ? T.door.n + ' 문은 ' + (T.door.key === 'armkey' ? '무기고 열쇠가' : '출입증이') + ' 있어야 열린다.' : T.door.n + ' 문은 잠겨 있다.'); else { T.door.st = 'open'; S.doors[T.door.id] = 1; noise(T.door.x + 0.5, T.door.y + 0.5, 4.5, true); sfx('door'); save(); } }
  else if (T.dev) devUse(T.dev);
  else if (T.wd) { sfx('pick'); const L = T.wd.L; for (const id of L.slice()) if (invWeight() + ITEMS[id].w <= carry()) { S.inv.push(id); L.splice(L.indexOf(id), 1); } scanInv(); if (!L.length) { S.wd.splice(S.wd.indexOf(T.wd), 1); toast(T.wd.d === 2 ? '쓸 만한 걸 챙겼다.' : T.wd.d ? '다시 챙겼다.' : '가방을 챙겼다.'); } else toast('다 못 든다. ' + L.length + '개는 두고 간다.'); save(); }
  else if (T.enter && T.enter !== 'tip') enterPlace(T.enter);
  else if (T.enter) fade('현관으로 들어갔다.', () => { S.wx = pl.x; S.wy = pl.y; S.scene = 'in'; S.floor = 1; buildFloor(); initZoms(); pl.x = camX = 17.5; pl.y = camY = 12.5; });
  else if (T.o.k === 'sofa' || T.o.k === 'bedf' || (T.o.k === 'bedh' && !T.o.cont)) sleep();
  else if (T.o.k === 'stairs') goStairs(T.o.dir);
  else if (T.o.k === 'exit' && out(S.floor)) fade(fname(S.floor) + '에서 나왔다.', () => { S.scene = 'world'; pl.x = camX = S.wx; pl.y = camY = S.wy; wz.length = 0; });
  else if (T.o.k2 === 'fix') benchFix();
  else if (T.o.k2 === 'gen' || T.o.k2 === 'track' || T.o.k2 === 'train') act2(T.o.k2);
  else if (T.o.k === 'exit' && S.inv.indexOf('masterkey') < 0 && !S.fl.act1) toast('현관 셔터가 내려와 있다. 사감실의 마스터키가 있어야 손으로 올릴 수 있다.', 3600);
  else if (T.o.v === 'npc') talk(T.o.npc);
  else if (T.o.v === 'kara') { if (!powerHere()) toast('전기가 나가서 켜지지 않는다.'); else if (karaT > 0) toast('이미 반주가 나오고 있다.'); else { karaT = 45; karaP = [T.o.x + 0.5, T.o.y + 0.5]; toast('반주가 쩌렁쩌렁 나온다. 이 층 감염자가 다 이쪽으로 온다.', 3600); } }
  else if (T.o.k2 === 'atm') toast('현금인출기 화면에 점검 중이라고 떠 있다.');
  else if (T.o.k === 'exit') fade('현관 밖으로 나왔다.', () => { const first = !S.fl.act1; S.fl.act1 = 1; S.scene = 'world'; if (!S.wx) findSpawn(); else { pl.x = S.wx; pl.y = S.wy; } camX = pl.x; camY = pl.y; if (first) { logAdd('생활관을 빠져나왔다. 1막 끝.'); CARDS = END1; storyI = 0; started = false; showStory(); } });
  else if (T.o.k === 'dirb') showDir();
  else if (T.o.k === 'elev') toast(S.fl.nopower ? '엘리베이터 표시등이 꺼져 있다.' : '엘리베이터는 1층에 멈춘 채 올라오지 않는다.');
  else if (T.o.k === 'vend') { const ci = S.inv.indexOf('coins'); if (!powerHere()) toast('자판기는 꺼져 있다. 전기가 들어와야 한다.'); else if (ci < 0) toast('자판기는 켜져 있다. 동전이 있어야 한다.'); else { const d = ['cola', 'cancoffee', 'water5'][(Math.random() * 3) | 0]; S.inv[ci] = d; sfx('pick'); scanInv(); save(); toast('동전을 넣었다. ' + ITEMS[d].n + ' 하나가 떨어졌다.', 2200); } }
  else if (T.o.k === 'water' && S.fl.nowater) toast('정수기에서 물이 나오지 않는다.');
  else if (T.o.k === 'water') { const i = S.inv.indexOf('pet'); if (i < 0) toast('물을 담을 빈 병이 없다.'); else { S.inv[i] = 'water5'; toast('빈 페트병에 물을 받았다.'); save(); } }
}
let fading = false;
function fade(text, fn) { fading = true; setTimeout(() => fading = false, 1600); const f = $('fade'); f.textContent = text; f.style.display = 'flex'; requestAnimationFrame(() => f.style.opacity = 1); setTimeout(() => { fn(); save(); f.style.opacity = 0; setTimeout(() => f.style.display = 'none', 450); }, 1100); }

/* ---------- 상태: 허기, 갈증, 피로 (100이 가장 좋다) ---------- */
/* 먹고 마실 수 있는 것: [허기, 갈증, 피로, 남는 것, 한마디] */
const FOOD = {
  rice: [30, 0, 0], tuna: [20, 0, 0], ham: [30, -4, 0], kimbap: [22, 0, 0], dosirak: [45, 0, 0], snack: [12, -5, 0], choco: [12, 0, 3], ebar: [15, 0, 4],
  cereal: [20, -3, 0], bread: [25, -3, 0], kimchi: [10, -8, 0], gim: [5, -2, 0], apple: [12, 8, 0], gyul: [8, 8, 0], jelly: [8, 0, 0], chicken: [25, 0, 0], protein: [15, -5, 0],
  cupramen: [15, -6, 0, '', '끓일 물이 없어 생으로 부숴 먹었다.'], ramen: [15, -6, 0, '', '생으로 부숴 먹었다.'],
  water5: [0, 35, 0, 'pet'], water2: [0, 70, 0, 'pet'], ion: [2, 38, 2], milk: [10, 20, 0], cola: [5, 25, 4], cancoffee: [2, 12, 15], edrink: [3, 12, 25],
  beer: [4, 10, -12, '', '긴장이 풀리면서 졸음이 온다.'], soju: [0, -5, -22, '', '속이 뜨겁고 머리가 멍해진다.'],
};
const eul = w => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? '을' : '를') : /[lmnLMN]$/.test(w) ? '을' : '를'); };
const clamp100 = v => Math.max(0, Math.min(100, v));
const runOk = () => S.fatigue >= 15 && !wearing('slippers');
function needs(dm) {                                    // dm: 지나간 게임 시간(분)
  const run = pl.moving && (pl.run || keys.ShiftLeft) && runOk();
  const fr = (run ? 3 + 2.5 * (wearing('trpants') ? 0.85 : 1) * (has('rider') ? 0.6 : 1) * (has('smoke') ? 1.5 : 1) : 3) * (has('dawn') ? 0.75 : 1) * (has('sleepy') ? 1.3 : 1);
  S.hunger = clamp100(S.hunger - dm * 3 * (has('glutton') ? 1.3 : 1) / 60); S.thirst = clamp100(S.thirst - dm * 5 * (has('solo') ? 0.8 : 1) * (has('dry') ? 1.3 : 1) / 60); S.fatigue = clamp100(S.fatigue - dm * fr / 60);
  if (S.infHold > 0) S.infHold -= dm; else if (S.inf > 0) S.inf = Math.min(100, S.inf + dm * 2 / 60);   // 감염은 한 번 시작되면 스스로 자란다
  lowTips();
  if (fading) return;
  if (S.inf >= 100) return die('turn'); if (S.hp <= 0) return die('hp');   // 회복보다 먼저 본다: 0이 된 체력이 회복으로 되살아나면 안 된다
  if (S.hunger > 40 && S.thirst > 40 && S.hp < 100) S.hp = Math.min(100, S.hp + dm * (has('aid') ? 4 : 2) / 60);
  if ((S.hunger <= 0 || S.thirst <= 0 || S.fatigue <= 0) && !collapsing) collapse();
}
let collapsing = false;
const lowT = {};
function lowTips() {                                    // 처음 떨어질 때 한 번씩 뭘 하면 되는지 알려 준다
  for (const [k, v, a, b] of [['f', S.fatigue, '졸리다. 침대나 소파 옆에 서면 눕기가 뜬다. 자면 기력이 다 찬다.', '눈이 감긴다. 이제 달리지도 못한다. 바닥나면 그 자리에서 뻗는다. 누울 데를 찾자.'], ['h', S.hunger, '배가 고프다. 가방에서 먹을 걸 눌러서 먹자.', '배가 너무 고파서 걸음이 느려진다.'], ['t', S.thirst, '목이 마르다. 가방에서 마실 걸 눌러서 마시자.', '목이 타서 걸음이 느려진다.']]) {
    const lv = v < 15 ? 2 : v < 35 ? 1 : 0; if (lv > (lowT[k] || 0) && started && !fading && !collapsing) toast(lv === 2 ? b : a, 4200); lowT[k] = lv; }
}
function collapse() {                                   // 한계에 닿으면 쓰러진다. 감염과 죽음은 좀비와 함께 붙는다
  collapsing = true; closeSheet(); const why = S.thirst <= 0 ? '목이 너무 말라서' : S.hunger <= 0 ? '배가 너무 고파서' : '너무 졸려서';
  fade(why + ' 그대로 뻗었다. 눈 떠 보니 몇 시간이 지나 있다.', () => { passTime(360); S.hunger = Math.max(S.hunger, 12); S.thirst = Math.max(S.thirst, 12); S.fatigue = Math.max(S.fatigue, 45); collapsing = false; });
}
function passTime(min) { gameMin += min; while (gameMin >= 1440) { gameMin -= 1440; gameDay++; } }
const MED = { painkiller: 360, coldmed: 240 };          // 해열제는 감염을 늦출 뿐이다 (분)
function useItem(id) {
  const i = S.inv.indexOf(id); if (i < 0) return;
  if (id.slice(0, 2) === 'n:') { readNote(id.slice(2)); return; }
  if (ITEMS[id].base) { const b = ITEMS[id].base, j = S.inv.indexOf(b); if (j >= 0 && S.du && S.du[b] != null) S.inv[j] = b + '~' + S.du[b]; if (!S.du) S.du = {}; S.du[b] = ITEMS[id].dur; S.inv[S.inv.indexOf(id)] = b; S.eq = b; S.eqOff = 0; S.eqM = 1; sfx('equip'); save(); renderSheet(); select(b); $('desc').textContent = eul(ITEMS[b].n) + ' 바꿔 들었다. ' + wstat(b) + '.'; return; }
  if (WEARS[id]) { const on = !wearing(id); wearSet(id, on, true); S.wearM = 1; sfx('equip'); save(); renderSheet(); select(id); const sl = WEARS[id][0], vb = sl === 'shoe' || sl === 'sock' ? ['신었다', '벗었다'] : sl === 'hand' ? ['꼈다', '뺐다'] : sl === 'head' ? ['썼다', '벗었다'] : ['입었다', '벗었다']; $('desc').textContent = eul(ITEMS[id].n) + ' ' + vb[on ? 0 : 1] + '. 지금 방어 ' + defOf() + '%.' + (on && WEARS[id][2] ? ' ' + WEARS[id][2] + '.' : ''); return; }
  if (BAGS[id]) { if (S.bag === id) { bagSet(null, true); S.bagOff = 1; } else { bagSet(id, true); S.bagM = 1; S.bagOff = 0; } sfx('equip'); save(); renderSheet(); select(id); const w = invWeight(); $('desc').textContent = S.bag === id ? eul(it0(id)) + (id === 'carrier' ? ' 끌고 간다. 바퀴 소리가 난다. ' : ' 멨다. ') + '이제 ' + carry() + 'kg까지 든다.' : eul(it0(id)) + (id === 'carrier' ? ' 놓았다. ' : ' 벗었다. ') + carry() + 'kg까지 든다.' + (w > carry() ? ' 지금 짐이 넘쳐서 걸음이 느려진다.' : ''); return; }
  if (WEAP[id] || RANGED[id]) { equip(id); renderSheet(); select(id); $('desc').textContent = S.eq === id ? eul(ITEMS[id].n) + ' 손에 들었다. ' + wstat(id) + '.' : eul(ITEMS[id].n) + ' 가방에 넣었다.'; return; }
  if (id === 'sample') {
    const n = S.inv.filter(v => v === 'sample').length, s = S.inv.indexOf('sanitizer');
    if (!S.notes.lab) { $('desc').textContent = '이걸로 뭘 하는지 모르겠다. 어디 적혀 있을 것 같은데.'; return; }
    if (n < 5 || s < 0) { $('desc').textContent = '검체 다섯 개와 손소독제 하나가 필요하다. 지금 검체는 ' + n + '개' + (s < 0 ? ', 손소독제는 없다.' : '.'); return; }
    S.inv.splice(s, 1); for (let k = 0; k < 5; k++) S.inv.splice(S.inv.indexOf('sample'), 1); S.inv.push('cure'); S.fl.cure = 1; sel = null; renderSheet(); $('desc').textContent = '임시 치료제를 만들었다.'; logAdd('선호의 노트대로 임시 치료제를 만들었다.'); save(); return;
  }
  if (id === 'cure') { S.inv.splice(i, 1); S.inf = 0; S.infHold = 0; sel = null; renderSheet(); $('desc').textContent = '열이 내렸다. 살 것 같다.'; save(); return; }
  if (MED[id]) { S.inv.splice(i, 1); S.infHold = Math.max(S.infHold, MED[id]); sel = null; renderSheet(); $('desc').textContent = S.inf > 0 ? '열이 좀 내렸다. 낫는 건 아니고 잠깐 멈춘 거다.' : '딱히 달라진 건 없다.'; save(); return; }
  if (id === 'firecracker') { if (S.scene !== 'world') { $('desc').textContent = '안에서 터뜨리면 전부 여기로 몰려온다. 밖에서 쓰자.'; return; } S.inv.splice(i, 1); const a = pl.dir * Math.PI / 4; LURE = { x: pl.x + Math.cos(a) * 9, y: pl.y + Math.sin(a) * 9, t: 28 }; closeSheet(); toast('폭죽을 던졌다. 30초쯤 터진다. 그동안 반대쪽으로 빠진다.', 3800); return; }
  if (id === 'radio') { radioPlay(); return; }
  if (id === 'candle') { if (S.inv.indexOf('lighter') < 0) { $('desc').textContent = '불 붙일 게 없다. 라이터가 있어야 한다.'; return; } S.inv.splice(i, 1); const left = S.cnd && S.cnd.length ? S.cnd.pop() : 360; devPut('candle', left); closeSheet(); toast('양초를 켜서 내려놓았다. ' + (left >= 90 ? Math.round(left / 60) + '시간쯤 탄다.' : '얼마 안 남았다.'), 2400); return; }
  if (id === 'pgen') { S.inv.splice(i, 1); const d = devPut('gen', S.genF || 0); S.genF = 0; closeSheet(); toast(S.scene === 'world' ? '발전기를 내려놓았다. 가까이서 행동 버튼을 누르면 기름을 넣고 켤 수 있다.' : '발전기를 내려놓았다. 안에서 돌리면 매연이 찬다. 건물 바로 밖에 둬도 전기는 들어온다.', 4600); return; }
  if (id === 'flash' || id === 'elight') { const C = chg(); if (S.lt === id) S.lt = null; else if (C[id] > 0) S.lt = id; sfx('ui'); save(); renderSheet(); select(id); lightHud();
    $('desc').textContent = S.lt === id ? eul(ITEMS[id].n) + ' 켰다. ' + Math.ceil(C[id]) + '% 남았다.' : C[id] > 0 ? eul(ITEMS[id].n) + ' 껐다. ' + Math.ceil(C[id]) + '% 남았다.' : id === 'flash' ? '건전지가 다 됐다. 건전지를 눌러서 갈아 끼우자.' : '불이 안 들어온다. 다 닳았다.'; return; }
  if (id === 'battery' && hasI('taser') && durOf('taser') < WDUR.taser && (eqOf() === 'taser' || !hasI('flash') || chg().flash > 90)) { S.inv.splice(i, 1); if (!S.du) S.du = {}; S.du.taser = WDUR.taser; sfx('equip'); sel = null; renderSheet(); $('desc').textContent = '전기충격기에 건전지를 갈아 끼웠다. 내구 ' + WDUR.taser + '/' + WDUR.taser + '.'; save(); return; }
  if (id === 'battery' && S.inv.indexOf('flash') >= 0) { const C = chg(); if (C.flash > 90) { $('desc').textContent = '손전등 건전지는 아직 넉넉하다. ' + Math.ceil(C.flash) + '%.'; return; } S.inv.splice(i, 1); C.flash = 100; sfx('equip'); save(); renderSheet(); $('desc').textContent = '손전등 건전지를 갈았다.'; return; }
  if (id === 'mapbook') { S.fl.mapb = 1; $('desc').textContent = '볼펜으로 X표 친 곳이 여럿 있다. 옆에 "경찰이 차로 막음"이라고 적혀 있다. 폰 지도에 옮겨 적었다. 차로 갈 때는 피해 가면 된다.'; save(); return; }
  if (USES[id]) { USES[id](i); return; }
  const f = FOOD[id]; if (!f) return;
  if (f[3]) S.inv[i] = f[3]; else S.inv.splice(i, 1); sfx(ITEMS[id].c === '음료' ? 'drink' : 'eat');
  S.hunger = clamp100(S.hunger + f[0] * (f[0] > 0 && has('cvs') ? 1.2 : 1) * (f[0] > 0 && S.fl.rdcook ? 1.15 : 1) * (f[0] > 0 && ((CANS[id] && hasI('opener')) || (NOODLE[id] && hasI('chopsticks'))) ? 1.2 : 1)); S.thirst = clamp100(S.thirst + f[1] * (f[1] > 0 && hasI('papercup') ? 1.1 : 1)); S.fatigue = clamp100(S.fatigue + f[2]);
  sel = null; renderSheet(); $('desc').textContent = f[4] || (eul(ITEMS[id].n) + (ITEMS[id].c === '음료' ? ' 마셨다.' : ' 먹었다.')); save();
}
const used = t => { sel = null; renderSheet(); $('desc').textContent = t; save(); }, hasI = k => S.inv.indexOf(k) >= 0, daily = k => { if (S.fl[k] === gameDay + 1) return false; S.fl[k] = gameDay + 1; return true; };
function craft(out, parts, tool, done, need) { if (parts.every(hasI) && (!tool || hasI(tool))) { for (const q of parts) S.inv.splice(S.inv.indexOf(q), 1); S.inv.push(out); sfx('equip'); scanInv(); used(done); } else $('desc').textContent = need; }
function rumor() { const k = ['rk1', 'rk2', 'rk3', 'rk4', 'rk5', 'rk7', 'rk6'].find(q => !S.notes[q]); if (!k) { $('desc').textContent = '에타를 끝까지 내려 봤다. 볼 만한 건 다 봤다.'; return; } S.notes[k] = 1; logAdd('에타에서 봤다: ' + NOTES[k][0]); closeSheet(); readNote(k); }
const ULAB = { whetstone: '날 갈기', woodglue: '무기에 바르기', jerryg: '엔진톱에 붓기', candle: '불 붙이기', pgen: '내려놓기', battery: '건전지 넣기', nails: '배트에 박기', ducttape: '감기', tape: '무기에 감기', mop: '창 만들기', detergent: '바닥에 쏟기', bleach: '뿌리기', box: '불 붙이기', booktoeic: '불 붙이기', bookaid: '읽기', cookbook: '읽기', bookmath: '읽기', novel: '읽기', boardgame: '한 판 하기', earbuds: '듣기', calc: '뜯기', laptop: '켜기', usb: '꽂기', blanket: '덮고 자기', rope: '짐 묶기', cable: '충전하기', postit: '지도에 표시', ointment: '바르기', betadine: '소독하기', pas: '붙이기', digest: '먹기', towel: '감기', wipes: '닦기' };   // 가방에서 누르면 나오는 단추 이름
const CANS = { tuna: 1, ham: 1 }, NOODLE = { ramen: 1, cupramen: 1, dosirak: 1, rice: 1, kimbap: 1 };
function nearZ(r, fn) { const A = S.scene === 'world' ? wz : zoms; let n = 0; for (const z of A) if (Math.hypot(z.x - pl.x, z.y - pl.y) < r) { fn(z); n++; } return n; }
function kindle(i, min, t) { if (!hasI('lighter')) return used('불쏘시개로 쓰기 좋은데 라이터가 없다.'); S.inv.splice(i, 1); devPut('candle', min); closeSheet(); toast(t, 2400); }
const BLADE = { katana: 1, knife: 1, cleaver: 1, sickle: 1, axe: 1, etool: 1, spear: 1, scissors: 1, cutter: 1 }, WOODW = { bat: 1, bokken: 1, lumber: 1, cue: 1, guitar: 1, nailbat: 1, umbrella: 1 }, NOFIX = { chainsaw: '엔진톱은 기름으로 돈다. 휘발유 말통을 누르면 채운다.', taser: '전기충격기는 건전지를 누르면 다시 찬다.' };
function fixable(say) { const e = eqOf(); if (!e || !WEAP[e]) { say('손에 든 무기가 있어야 한다.'); return null; } if (NOFIX[e]) { say(NOFIX[e]); return null; } if (durOf(e) >= WDUR[e]) { say(iga(ITEMS[e].n) + ' 아직 멀쩡하다.'); return null; } return e; }
function refill(e, k) { if (!S.du) S.du = {}; S.du[e] = Math.min(WDUR[e], durOf(e) + Math.ceil(WDUR[e] * k)); sfx('equip'); return ' 내구 ' + S.du[e] + '/' + WDUR[e] + '.'; }
function mend(i, k) { const e = fixable(used); if (!e) return; S.inv.splice(i, 1); used(ITEMS[e].n + '에 감았다.' + refill(e, k)); }
function benchFix() { const e = fixable(t => toast(t, 2600)); if (!e) return; noise(pl.x, pl.y, 9, true); sfx('hitMetal'); startBusy(6, () => { passTime(30); const t = refill(e, 1); toast(ITEMS[e].n + (BLADE[e] ? '의 날을 줄로 세웠다.' : WOODW[e] ? '의 금 간 데를 조이고 다듬었다.' : '의 휜 데를 바이스에 물려서 폈다.') + t + ' 30분 걸렸다.', 3200); save(); }, 'fix', '무기 손보는 중'); }
const USES = {
  detergent: i => { S.inv.splice(i, 1); const n = nearZ(3.5, z => { z.stun = Math.max(z.stun || 0, 4); }); closeSheet(); toast(n ? '세제를 바닥에 쏟았다. 다가오던 놈들이 미끄러진다.' : '세제를 바닥에 쏟았다. 근처에 아무도 없었다.', 2400); },
  bleach: i => { S.inv.splice(i, 1); const n = nearZ(9, z => { z.st = 'idle'; z.mem = 0; z.wt = 3; }); scentEnd = performance.now() + 9000; closeSheet(); toast(n ? '락스를 뿌렸다. 냄새가 독해서 쫓아오던 놈들이 방향을 잃었다.' : '락스를 뿌렸다. 코만 맵다.', 2400); },
  box: i => kindle(i, 40, '상자를 뜯어서 불을 붙였다. 오래는 못 간다.'),
  tape: i => mend(i, 0.3),
  whetstone: i => { const e = fixable(used); if (!e) return; if (!BLADE[e]) return used('숫돌은 날붙이에만 쓴다. ' + ITEMS[e].n + '에는 테이프나 작업대가 맞다.'); const t = refill(e, 1); S.wst = (S.wst || 3) - 1; if (S.wst <= 0) { S.inv.splice(i, 1); S.wst = 0; } used(ITEMS[e].n + '의 날을 갈았다.' + t + (S.wst ? ' 숫돌은 ' + S.wst + '번 더 쓴다.' : ' 숫돌이 다 닳았다.')); if (!S.wst) S.wst = 3; },
  woodglue: i => { const e = fixable(used); if (!e) return; if (!WOODW[e]) return used('목공풀은 나무로 된 무기에만 쓴다.'); S.inv.splice(i, 1); used(ITEMS[e].n + '의 금 간 데를 붙였다.' + refill(e, 0.7)); },
  jerryg: i => { if (!hasI('chainsaw')) return used('차 주유구나 발전기에 붓는다. 엔진톱이 있으면 여기서 바로 채운다.'); if (durOf('chainsaw') >= WDUR.chainsaw) return used('엔진톱 기름은 가득 차 있다.'); if (!S.du) S.du = {}; S.du.chainsaw = WDUR.chainsaw; S.jc = (S.jc || 0) + 1; if (S.jc >= 5) { S.inv[i] = 'jerry0'; S.jc = 0; } sfx('equip'); used('엔진톱에 기름을 채웠다. 내구 ' + WDUR.chainsaw + '/' + WDUR.chainsaw + '.' + (S.jc ? '' : ' 말통이 비었다.')); },
  rope: i => { if (S.fl.tied) return used('짐은 이미 묶어 놨다.'); S.inv.splice(i, 1); S.fl.tied = 1; used('짐을 묶어서 멨다. 이제 2kg을 더 든다.'); },
  cable: () => { if (!hasI('elight')) return used('충전할 비상조명등이 없다.'); if (!powerHere()) return used('전기가 들어오는 곳이어야 한다. 발전기를 돌려도 된다.'); if (chg().elight >= 100) return used('비상조명등은 이미 가득 차 있다.'); chg().elight = 100; used('비상조명등을 가득 채웠다.'); },
  postit: i => { S.inv.splice(i, 1); const P = S.pins || (S.pins = []); P.push(S.scene === 'world' ? [pl.x, pl.y] : pmMe().slice(0, 2)); if (P.length > 12) P.shift(); used('포스트잇을 붙였다. 폰 지도에 노란 표시로 남는다.'); },
  pen: () => used('책을 읽을 때 가방에 있으면 절반 시간에 읽는다.'), papercup: () => used('가방에 있으면 마실 것이 조금 더 찬다.'), opener: () => used('가방에 있으면 통조림을 더 든든하게 먹는다.'), chopsticks: () => used('가방에 있으면 라면과 도시락을 제대로 먹는다.'), coins: () => used('전기가 들어오는 자판기에 쓴다.'),
  ointment: i => { S.inv.splice(i, 1); S.hp = Math.min(100, S.hp + (S.fl.rdaid ? 15 : 10)); used('연고를 발랐다. 쓰라린 게 좀 가라앉는다.'); },
  betadine: i => { S.inv.splice(i, 1); S.infHold = Math.max(S.infHold, S.fl.rdaid ? 270 : 180); S.hp = Math.min(100, S.hp + 3); used(S.inf > 0 ? '물린 데를 소독했다. 열 오르는 게 좀 늦춰진다.' : '긁힌 데를 소독했다.'); },
  pas: i => { S.inv.splice(i, 1); S.fatigue = clamp100(S.fatigue + 8); used('어깨에 파스를 붙였다. 좀 살 것 같다.'); },
  digest: i => { S.inv.splice(i, 1); S.hunger = clamp100(S.hunger + 6); used('속이 편해졌다.'); },
  towel: i => { S.inv.splice(i, 1); S.hp = Math.min(100, S.hp + (S.fl.rdaid ? 9 : 6)); used('수건을 찢어서 다친 데를 감았다.'); },
  wipes: i => { S.inv.splice(i, 1); S.hp = Math.min(100, S.hp + 2); used('손이랑 긁힌 데를 닦았다.'); },
  bookaid: () => { if (S.fl.rdaid) return used('이미 다 읽었다.'); S.fl.rdaid = 1; passTime(hasI('pen') ? 30 : 60); used((hasI('pen') ? '밑줄 치면서 30분 만에' : '한 시간') + ' 읽었다. 이제 연고, 소독약, 수건을 제대로 쓴다. 치료 효과가 오른다.'); },
  cookbook: () => { if (S.fl.rdcook) return used('이미 다 읽었다.'); S.fl.rdcook = 1; passTime(hasI('pen') ? 30 : 60); used((hasI('pen') ? '밑줄 치면서 30분 만에' : '한 시간') + ' 읽었다. 같은 걸 먹어도 좀 더 든든하게 먹는 법을 알았다.'); },
  bookmath: () => { S.fl.drowsy = 1; passTime(20); used('세 쪽 읽었는데 눈이 감긴다. 지금은 기력이 남아 있어도 잘 수 있다.'); },
  booktoeic: i => kindle(i, 50, '몇 장 찢어서 불을 붙였다. 한 시간도 못 간다.'),
  novel: () => { if (!daily('nvd')) return used('오늘은 더 안 읽힌다.'); passTime(40); S.fatigue = clamp100(S.fatigue + 6); used('몇 장 읽으니 좀 살 것 같다.'); },
  boardgame: () => { if (!daily('bgd')) return used('오늘은 한 판 했다.'); passTime(40); S.fatigue = clamp100(S.fatigue + 5); used('혼자서 한 판 했다. 기분이 좀 나아졌다.'); },
  earbuds: () => { if (!daily('ebd')) return used('배터리를 아껴야 한다.'); passTime(10); S.fatigue = clamp100(S.fatigue + 4); used('노래 두 곡을 들었다.'); },
  calc: i => { S.inv[i] = 'battery'; sfx('equip'); scanInv(); used('계산기를 뜯어서 건전지를 뺐다.'); },
  laptop: () => { if (!powerHere() && !hasI('powerbank')) return used('배터리가 없다. 전기가 들어오는 데서 켜거나 보조배터리가 있어야 한다.'); rumor(); },
  usb: () => { if (!hasI('laptop')) return used('꽂을 데가 없다. 노트북이 있어야 한다.'); USES.laptop(); },
  blanket: () => { closeSheet(); sleep(); },
  nails: () => craft('nailbat', ['bat', 'nails'], 'hammer', '배트에 못을 박았다.', '야구 배트와 망치가 있으면 못 박은 배트를 만들 수 있다.'),
  ducttape: i => { if (hasI('mop') && hasI('knife')) craft('spear', ['mop', 'knife', 'ducttape'], null, '대걸레 자루에 칼을 감았다. 창이 됐다.', ''); else mend(i, 0.5); },
  mop: () => craft('spear', ['mop', 'knife', 'ducttape'], null, '대걸레 자루에 칼을 감았다. 창이 됐다.', '주방칼과 청테이프가 있으면 창을 만들 수 있다.'),
};
function sleepSpot() {                                  // 지금 선 곳에서 잘 수 있나: [되나, 한마디]
  if (S.scene !== 'in') return [0, '밖에서는 못 잔다.'];
  const w = IN.w, k = Math.floor(pl.x) + Math.floor(pl.y) * w;
  if (IN.safe && IN.safe[k]) return [1, '사람들 옆에서 눈을 붙였다.'];
  if (IN.room[k] === 'home') return [1, '문 잠그고 잤다.'];
  const F = bfs(Math.floor(pl.x), Math.floor(pl.y), 1); for (const z of zoms) { const d = F[Math.floor(z.x) + Math.floor(z.y) * w]; if (d >= 0 && d < 16) return [0, '가까이에 감염자가 돌아다녀서 못 잔다. 문을 닫거나 먼저 치워야 한다.']; }
  return [1, '문 닫고 잤다.'];
}
function sleep() {
  const say = t => { if (sheetOpen) { $('desc').textContent = t; $('dnm').textContent = ''; $('dchips').textContent = ''; $('dpic').style.display = 'none'; } else toast(t, 3000); };
  if (S.fatigue > 70 && !S.fl.drowsy) return say('아직 잠이 오지 않는다. 기력이 70 밑으로 내려가면 잘 수 있다.');
  const sp = sleepSpot(); if (!sp[0]) return say(sp[1]);
  if (sheetOpen) closeSheet(); if (talkOpen()) { $('talk').style.display = 'none'; TK = null; }
  fade(sp[1], () => { const hrs = Math.round((100 - S.fatigue) / 12); passTime(hrs * 60); S.fatigue = 100; S.fl.drowsy = 0; S.hunger = clamp100(S.hunger - hrs * 2); S.thirst = clamp100(S.thirst - hrs * 3); lowT.f = 0; });
}
let moodKey = '';
const statOpen = () => $('stat').style.display === 'flex';
function vitals() {                                     // 화면 왼쪽 위에 늘 떠 있는 네 줄
  const V = [S.hp, S.hunger, S.thirst, S.fatigue], R = $('vit').children;
  for (let i = 0; i < 4; i++) { const v = clamp(V[i], 0, 100), b = R[i].lastElementChild.firstElementChild, w = Math.round(v) + '%'; if (b.style.width !== w) b.style.width = w; const c = v < 25 ? 'low' : ''; if (R[i].className !== c) R[i].className = c; }
}
function moodList() {
  const L = []; const add = (v, a, b) => { if (v < 35) L.push([v < 15 ? b : a, v < 15]); };
  add(S.thirst, '목마름', '심한 갈증'); add(S.hunger, '배고픔', '굶주림'); add(S.fatigue, '졸림', '탈진');
  if (S.inf > 0) L.push(['감염 ' + Math.ceil(S.inf) + '%', S.inf >= 50]);
  if (S.hp < 60) L.push([S.hp < 30 ? '중상' : '다침', S.hp < 30]);
  if (invWeight() > carry() * 0.8) L.push([invWeight() > carry() ? '짐이 넘친다' : '짐이 무겁다', invWeight() > carry()]);
  return L;
}
function barCaps() {                                    // 막대마다 한 줄: 뭘 하면 차는지
  return [S.hp >= 100 ? '' : S.hunger > 40 && S.thirst > 40 ? '천천히 돌아오는 중이다' : '배부름과 수분이 둘 다 40을 넘어야 돌아온다',
    '먹으면 찬다. 바닥나면 쓰러진다', '마시면 찬다. 빈 페트병은 정수기에서 채운다',
    S.fatigue < 15 ? '지금은 못 달린다. 침대나 소파 옆에 서면 눕기가 뜬다' : S.fatigue > 70 ? '70 밑으로 내려가면 침대나 소파 옆에서 눕기가 뜬다' : '침대나 소파 옆에 서면 눕기가 뜬다. 자면 다 찬다',
    '해열제는 잠깐 멈추고, 치료제는 없앤다'];
}
function renderStat() {                                 // 내 상태 창
  $('stn').textContent = S.ch.name; $('sts').textContent = MAJORS[S.ch.mj] + ' 3학년 · ' + (S.deaths + 1) + '번째 학생 · 3월 ' + (2 + gameDay) + '일';
  const L = $('stl'), R = $('str'); L.textContent = ''; R.textContent = '';
  const bar = (n, v, bad, cap) => { const d = document.createElement('div'); d.className = 'pbar' + (bad || v < 25 ? ' bad' : ''); d.innerHTML = '<span></span><b></b><em><i></i></em><small></small>'; d.children[0].textContent = n; d.children[1].textContent = Math.round(v); d.children[2].firstChild.style.width = clamp(v, 0, 100) + '%'; d.children[3].textContent = cap || ''; L.appendChild(d); };
  { const C = barCaps(); bar('체력', S.hp, 0, C[0]); bar('배부름', S.hunger, 0, C[1]); bar('수분', S.thirst, 0, C[2]); bar('기력', S.fatigue, 0, C[3]); if (S.inf > 0) bar('감염', S.inf, 1, C[4]); }
  const M0 = moodList(), tg = document.createElement('div'); tg.className = 'tags'; if (!M0.length) M0.push(['지금은 괜찮다', false]); for (const [t, bad] of M0) { const s = document.createElement('span'); s.textContent = t; if (bad) s.className = 'bad'; tg.appendChild(s); } L.appendChild(tg);
  const row = (h, t, neg) => { const d = document.createElement('div'); d.className = neg ? 'pr neg' : 'pr'; const s = document.createElement('span'); s.textContent = h; const p = document.createElement('p'); p.textContent = t; d.append(s, p); R.appendChild(d); };
  const e = eqOf(), bg = bagOf(), w = invWeight();
  row('손에 든 것', e ? ITEMS[e].n + ' · ' + wstat(e) : '맨손 · 밀치기만 된다');
  { const L2 = WSLOT.map(q => S.wear && S.wear[q[0]]).filter(Boolean).map(id => ITEMS[id].n); row('입은 옷', L2.length ? '방어 ' + defOf() + '% · ' + L2.join(', ') : '따로 입은 게 없다 · 옷을 주워서 입으면 덜 다친다'); }
  row('가방', bg ? ITEMS[bg].n + ' · +' + BAGS[bg] + 'kg' + (bg === 'carrier' ? ' · 바퀴 소리가 난다' : '') : '없음 · 가방을 주워서 메면 더 든다');
  row('짐', w.toFixed(1) + ' / ' + carry() + 'kg' + (w > carry() ? ' · 넘쳐서 걸음이 느리다' : w > carry() * 0.8 ? ' · 무거워서 조금 느리다' : ''), w > carry());
  for (const k of S.ch.tr) { const t = TRAITS[k]; row(t[3] ? '장점' : '단점', t[0] + ' — ' + t[1], !t[3]); }
}
function toggleStat() { const on = !statOpen(); if (on) { if (sheetOpen) closeSheet(); if (phoneOpen()) togglePhone(); renderStat(); } $('stat').style.display = on ? 'flex' : 'none'; }
function moods() {                                      // 문제가 있을 때만 뜬다
  const L = moodList();
  const key = L.join('|'); if (key === moodKey) return; moodKey = key;
  const el = $('mood'); el.textContent = ''; for (const [t, bad] of L) { const s = document.createElement('span'); s.textContent = t; if (bad) s.className = 'bad'; el.appendChild(s); }
}

/* ---------- 가방과 보관함 화면 ---------- */
let sel = null, selFresh = false;
function takeOut(id, fresh) {                           // 가방에서 하나 꺼낸다. 쓰던 무기는 닳은 채로 나간다
  const i = S.inv.indexOf(id); if (i < 0) return null; S.inv.splice(i, 1);
  if (WDUR[id] && S.du && S.du[id] != null && (!fresh || S.inv.indexOf(id) < 0)) { const k = id + '~' + S.du[id]; delete S.du[id]; return k; }
  return id;
}
function normWorn() {                                   // 주운 쓰던 무기: 같은 종류에 쓰던 게 없으면 그게 쓰던 것이 된다
  for (let i = 0; i < S.inv.length; i++) { const it = ITEMS[S.inv[i]]; if (it && it.base && !(S.du && S.du[it.base] != null)) { if (!S.du) S.du = {}; S.du[it.base] = it.dur; S.inv[i] = it.base; } }
}
function dropItem(id) {                                 // 발밑에 내려놓는다. 없어지는 게 아니라 그 자리에 남는다
  if (id === 'phone') return; const out = takeOut(id, selFresh); if (!out) return;
  if (S.scene === 'in') { const tx = Math.floor(pl.x), ty = Math.floor(pl.y), d = S.drops.find(q => (q.f || 9) === S.floor && q.x === tx && q.y === ty && q.label === '내려놓은 물건' && S.conts[q.id]); if (d) S.conts[d.id].push(out); else addDrop(pl.x, pl.y, '내려놓은 물건', [out]); }
  else { if (!S.wd) S.wd = []; const b = S.wd.find(q => q.d && Math.hypot(q.x - pl.x, q.y - pl.y) < 1.5); if (b) b.L.push(out); else S.wd.push({ x: pl.x, y: pl.y, L: [out], d: 1 }); }
  sfx('put'); syncEqQuiet(); renderSheet(); if (S.inv.indexOf(id) >= 0) select(id); $('desc').textContent = eul(ITEMS[out].n) + ' 발밑에 내려놨다.';
}
function select(id, fresh) {
  sel = id; selFresh = !!fresh; const it = ITEMS[id], f = FOOD[id], b = $('useb'), note = id.slice(0, 2) === 'n:', wpn = WEAP[id] || RANGED[id], bg = BAGS[id], n = S.inv.filter(v => v === id).length;
  const wr = WEARS[id], lab = note ? '읽기' : wr ? (wearing(id) ? '벗기' : wr[0] === 'shoe' || wr[0] === 'sock' ? '신기' : wr[0] === 'hand' ? '끼기' : wr[0] === 'head' ? '쓰기' : '입기') : it.base ? '이걸로 바꿔 들기' : wpn ? (S.eq === id ? '집어넣기' : '손에 들기') : bg ? (id === 'carrier' ? (S.bag === id ? '놓기' : '끌고 가기') : S.bag === id ? '벗기' : '메기') : f ? (it.c === '음료' ? '마시기' : '먹기') : id === 'sample' ? '치료제 만들기' : MED[id] || id === 'cure' ? '쓰기' : ULAB[id] || '';
  detail(id, true, '', selFresh); b.style.display = lab ? 'block' : 'none'; b.textContent = lab;
  const db = $('dropb'); db.style.display = id === 'phone' || sheetObj ? 'none' : 'block'; db.textContent = n > 1 ? '1개 버리기' : '버리기';
  for (const c of $('ilist').children) if (c.dataset) c.classList.toggle('on', c.dataset.id === id && !!c.dataset.fresh === selFresh);
  $('hint').style.display = 'none';
}
let sheetOpen = false, sheetObj = null;
function rowsOf(list) { const m = new Map(); for (const id of list) m.set(id, (m.get(id) || 0) + 1); return [...m.entries()].sort((a, b) => ITEMS[a[0]].c.localeCompare(ITEMS[b[0]].c, 'ko') || ITEMS[a[0]].n.localeCompare(ITEMS[b[0]].n, 'ko')); }
const catOf = id => (id.slice(0, 2) === 'n:' ? '기록' : ITEMS[id].c);
const TINT = { '식량': '#f3e6d2', '음료': '#dde9f1', '의약': '#f3dcd9', '도구': '#e3e5e6', '무기': '#ecd9d3', '의류': '#e4e0ee', '가방': '#dde6da', '책': '#eee2d2', '전자': '#dadfe6', '잡화': '#e9e6dc', '기록': '#f1e8c9' };
const kg = v => v.toFixed(2).replace(/\.?0+$/, '') + 'kg';
function chipsOf(id, mine, fresh) {                     // 그림 옆에 붙는 짧은 딱지들
  const it = ITEMS[id], f = FOOD[id], C = [], split = mine && WDUR[id] && S.du && S.du[id] != null && S.inv.filter(v => v === id).length > 1;
  if (mine && !fresh && S.eq === id) C.push(['손에 듦', 1]); if (mine && S.bag === id) C.push([id === 'carrier' ? '끌고 있음' : '멘 가방', 1]);
  C.push([catOf(id)]); if (it.w) C.push([kg(it.w)]);
  if (split) C.push(fresh ? ['새것', 2] : ['쓰던 것', 3]);
  if (WEAP[id] || RANGED[id]) for (const t of wstat(id).split(' · ')) C.push([fresh && /^내구/.test(t) ? '내구 ' + WDUR[id] + '/' + WDUR[id] : t, 2]);
  if (it.base) C.push(['공격 ' + WEAP[it.base][0], 2], ['내구 ' + it.dur + '/' + WDUR[it.base], it.dur <= WDUR[it.base] * 0.25 ? 3 : 2]);
  if (BAGS[id]) C.push(['+' + BAGS[id] + 'kg 더 든다', 2]);
  if (WEARS[id]) { if (mine && wearing(id)) C.unshift(['입는 중', 1]); C.push([WSLOT.find(q => q[0] === WEARS[id][0])[1]]); if (WEARS[id][1]) C.push(['방어 +' + WEARS[id][1] + '%', 2]); if (WEARS[id][2]) C.push([WEARS[id][2], id === 'slippers' ? 3 : 2]); }
  if (f) { if (f[0]) C.push(['허기 ' + (f[0] > 0 ? '+' : '−') + Math.abs(f[0]), 2]); if (f[1]) C.push(['수분 ' + (f[1] > 0 ? '+' : '−') + Math.abs(f[1]), f[1] > 0 ? 2 : 3]); if (f[2]) C.push(['기력 +' + f[2], 2]); }
  if (MED[id]) C.push(['열을 잠깐 내린다', 2]); if (id === 'cure') C.push(['감염을 없앤다', 2]);
  return C;
}
function detail(id, mine, msg, fresh) {                        // 아래 설명 칸: 그림, 이름, 딱지, 설명
  const it = ITEMS[id], note = id.slice(0, 2) === 'n:', P = $('dpic'); P.style.display = 'block'; P.style.backgroundImage = 'url(' + iconURL(id) + ')'; P.style.backgroundColor = TINT[catOf(id)];
  $('dnm').textContent = it.n; const ch = $('dchips'); ch.textContent = ''; for (const [t, k] of chipsOf(id, mine, fresh)) { const s = document.createElement('span'); s.textContent = t; if (k) s.className = 'k' + k; ch.appendChild(s); }
  $('desc').textContent = msg || (note ? (mine ? '누르면 읽는다.' : '가방에 담으면 읽을 수 있다.') : it.d);
}
function fillList(el, list, onTap, empty) {
  el.textContent = ''; const mineL = el.id === 'ilist';
  const rows = rowsOf(list); if (!rows.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = empty; el.appendChild(p); return; }
  const cells = []; for (const [id, n] of rows) { if (mineL && WDUR[id] && S.du && S.du[id] != null && n > 1) cells.push([id, 1, 0], [id, n - 1, 1]); else cells.push([id, n, 0]); }   // 쓰던 것과 새것은 칸을 나눈다
  for (const [id, n, fresh] of cells) {
    const it = ITEMS[id], b = document.createElement('button'), mine = mineL && !fresh && (S.eq === id || S.bag === id || (WEARS[id] && wearing(id))); b.type = 'button'; b.className = 'row' + (mine ? ' eq' : '') + (mineL && sel === id && selFresh === !!fresh ? ' on' : ''); if (fresh) b.dataset.fresh = 1; b.style.background = TINT[catOf(id)]; b.dataset.id = id;
    const nm = document.createElement('b'); nm.textContent = it.n; b.append(iconEl(id), nm);
    if (n > 1) { const c = document.createElement('i'); c.textContent = n; b.appendChild(c); }
    if (mine) { const e = document.createElement('em'); e.textContent = S.eq === id ? '손' : S.bag === id ? '등' : '입음'; b.appendChild(e); }
    { const bw = it.base || id, mx = WDUR[bw]; if (mx) { const cur = it.base ? it.dur : mineL && !fresh ? durOf(id) : mx, d = document.createElement('u'), t = document.createElement('s'); d.style.width = Math.round(100 * cur / mx) + '%'; t.textContent = cur + '/' + mx; if (cur <= mx * 0.25) t.className = 'low'; b.append(d, t); } }   // 무기는 남은 내구를 숫자로 보여 준다
    let hold = 0, held = false;
    b.addEventListener('pointerdown', () => { held = false; hold = setTimeout(() => { held = true; if (mineL) select(id, fresh); else { detail(id, false); $('useb').style.display = 'none'; $('dropb').style.display = 'none'; } }, 380); });
    b.addEventListener('pointerup', () => clearTimeout(hold)); b.addEventListener('pointerleave', () => clearTimeout(hold));
    b.addEventListener('click', () => { if (held) return; onTap(id, fresh); });
    el.appendChild(b);
  }
}
function wornFill() {                                   // 지금 손에 든 것과 멘 가방
  const W = $('worn'); W.textContent = '';
  const slot = (lab, id, none, sub) => { const b = document.createElement('button'); b.type = 'button'; b.className = id ? 'ws' : 'ws no'; const p = id ? iconEl(id) : document.createElement('span'); if (!id) p.className = 'pic'; const t = document.createElement('span'); t.className = 'wt2'; const a = document.createElement('i'), n = document.createElement('b'), s = document.createElement('small'); a.textContent = lab; n.textContent = id ? ITEMS[id].n : none; s.textContent = sub; t.append(a, n, s); b.append(p, t); if (id) b.addEventListener('click', () => { if (!sheetObj) select(id); else detail(id, true); }); W.appendChild(b); };
  slot('손', S.eq, '맨손', S.eq ? wstat(S.eq).split(' · ').filter((t, i) => i !== 1).join(' · ') : '공격 8');
  slot('등', S.bag, '가방 없음', S.bag ? '+' + BAGS[S.bag] + 'kg · 모두 ' + carry() + 'kg' : carry() + 'kg까지 든다');
  const R = document.createElement('div'); R.id = 'wear';                           // 입은 옷 여섯 자리
  for (const [sl, nm] of WSLOT) { const id = S.wear && S.wear[sl], b = document.createElement('button'); b.type = 'button'; b.className = id ? 'wl' : 'wl no'; const p = id ? iconEl(id, 'pic s') : document.createElement('span'); if (!id) p.className = 'pic s'; const t = document.createElement('i'); t.textContent = nm; b.append(p, t); if (id) b.addEventListener('click', () => { if (!sheetObj) select(id); else detail(id, true); }); R.appendChild(b); }
  const d = document.createElement('b'); d.textContent = '방어 ' + defOf() + '%'; R.appendChild(d); W.appendChild(R);
}
const it0 = id => ITEMS[id].n;
const syncEqQuiet = () => { if (S.eq && S.inv.indexOf(S.eq) < 0) S.eq = null; if (S.bag && S.inv.indexOf(S.bag) < 0) bagSet(null, true); };
function renderSheet() {
  scanInv(); normWorn(); syncEqQuiet(); syncWear();
  const w = invWeight(); $('wt').textContent = w.toFixed(1) + ' / ' + carry() + 'kg'; $('wt').className = w > carry() * 0.8 ? 'heavy' : ''; $('capf').style.width = Math.min(100, 100 * w / carry()) + '%'; $('capf').className = w > carry() ? 'over' : w > carry() * 0.8 ? 'heavy' : ''; wornFill();
  const hasC = !!sheetObj; $('csec').style.display = hasC ? 'block' : 'none';
  if (hasC) {
    const L = lootOf(sheetObj); $('ctitle').textContent = sheetObj.label; $('takeall').style.display = L.length ? 'block' : 'none';
    fillList($('clist'), L, id => { $('useb').style.display = 'none'; if (invWeight() + ITEMS[id].w > carry()) { $('desc').textContent = '더는 들 수 없다. 가방이 ' + carry() + 'kg을 넘는다.'; return; } L.splice(L.indexOf(id), 1); S.inv.push(id); sfx('pick'); renderSheet(); }, '비어 있다.');
  }
  fillList($('ilist'), S.inv, (id, fresh) => { if (!sheetObj) { select(id, fresh); return; } const out = takeOut(id, fresh); if (out) lootOf(sheetObj).push(out); sfx('put'); syncEqQuiet(); renderSheet(); }, '가방이 비어 있다.');
  $('sleepb').style.display = hasC && (sheetObj.cont === 'bed' || sheetObj.cont === 'hbed') ? 'block' : 'none'; $('sleepb').textContent = S.fatigue > 70 ? '자기 (아직 안 졸림)' : '여기서 자기';
  if (!sel || S.inv.indexOf(sel) < 0) { sel = null; $('useb').style.display = 'none'; $('dropb').style.display = 'none'; $('dpic').style.display = 'none'; $('dnm').textContent = ''; $('dchips').textContent = ''; }
  if (hasC) $('dropb').style.display = 'none';
  $('hint').textContent = hasC ? '누르면 옮깁니다. 길게 누르면 뭔지 나옵니다.' : sel ? '' : '물건을 누르면 뭔지 나옵니다.'; $('hint').style.display = $('hint').textContent ? 'block' : 'none';
}
function openSheet(o) {
  if (o && o.label === '역무실 책상' && S.notes.r4 && !S.fl.memo) { const i = S.inv.indexOf('n:r4'); if (i >= 0) { S.inv.splice(i, 1); lootOf(o).push('n:r4'); } S.fl.memo = 1; toast('어린이집 알림장을 책상 위에 펴 놨다.', 3800); logAdd('역무실 책상에 어린이집 알림장을 두고 왔다.'); }
  sheetObj = o; sheetOpen = true; sel = null; $('desc').textContent = ''; $('dpic').style.display = 'none'; $('dnm').textContent = ''; $('dchips').textContent = ''; $('sheet').style.display = 'flex'; $('sbody').scrollTop = 0; renderSheet(); }
function closeSheet() { sheetOpen = false; sheetObj = null; $('sheet').style.display = 'none'; save(); }
$('sheetx').addEventListener('click', closeSheet);
$('useb').addEventListener('click', () => { if (sel) useItem(sel); });
$('sleepb').addEventListener('click', sleep);
press($('vit'), () => { if (started) { sfx('ui'); toggleStat(); } });
$('stx').addEventListener('click', toggleStat);
$('stat').addEventListener('click', e => { if (e.target === $('stat')) toggleStat(); });
press($('bag'), () => { if (started && !busy) { sfx(sheetOpen ? 'ui' : 'zip'); sheetOpen ? closeSheet() : openSheet(null); } });
$('dropb').addEventListener('click', () => { if (sel) dropItem(sel); });
$('takeall').addEventListener('click', () => { sfx('pick'); const L = lootOf(sheetObj); let left = false; for (const id of L.slice()) { if (invWeight() + ITEMS[id].w > carry()) { left = true; continue; } L.splice(L.indexOf(id), 1); S.inv.push(id); } renderSheet(); if (left) $('desc').textContent = '무거워서 일부는 두고 왔다.'; });
press($('act'), () => act());
$('atk').addEventListener('pointerdown', e => { e.preventDefault(); atkPress(); });
window.addEventListener('keydown', e => { if (!started) return; if (e.code === 'KeyE') sheetOpen ? closeSheet() : act(); if ((e.code === 'Space' || e.code === 'KeyF' || e.code === 'KeyJ') && !e.repeat) atkPress(); if (e.code === 'KeyC' && started) toggleStat(); if (e.code === 'KeyL' && !e.repeat) toggleLight(); if (e.code === 'KeyI' || e.code === 'Tab') { e.preventDefault(); sheetOpen ? closeSheet() : openSheet(null); } if (e.code === 'Escape' && sheetOpen) closeSheet(); });

/* ---------- 실내 그리기 ---------- */
const BQ = [0, 0, 0, 0, 0, 0, 0, 0], BXW = [{ i: 1, j: 2, len: 1, col: '' }, { i: 2, j: 3, len: 1, col: '' }];
let bare = false, dimF = false;
function box(x0, y0, x1, y1, z0, h, col, top) {
  BQ[0] = x0; BQ[1] = y0; BQ[2] = x1; BQ[3] = y0; BQ[4] = x1; BQ[5] = y1; BQ[6] = x0; BQ[7] = y1;
  if (dimF) { col = shade(col, 0.42); top = shade(top || col, top ? 0.42 : 1); }
  BXW[0].len = y1 - y0; BXW[0].col = shade(col, 0.74); BXW[1].len = x1 - x0; BXW[1].col = shade(col, 0.92);
  const lift = z0 * HK * Z, hz = h * HK * Z; OY -= lift;
  bare = !!box.bare; drawPrism(BQ, hz, BXW, 1, null); bare = false;
  roofPath(BQ, hz); g.fillStyle = top || col; g.fill(); if (!box.bare) { g.strokeStyle = 'rgba(20,24,30,.38)'; g.lineWidth = LW; g.stroke(); }
  OY += lift;
}
function face(x0, y0, x1, y1, z0, z1, col) {      // 벽면에 붙는 네모(창문)
  g.fillStyle = dimF ? shade(col, 0.42) : col; g.beginPath(); g.moveTo(SX(x0, y0), SY(x0, y0) - z0 * HK * Z); g.lineTo(SX(x1, y1), SY(x1, y1) - z0 * HK * Z); g.lineTo(SX(x1, y1), SY(x1, y1) - z1 * HK * Z); g.lineTo(SX(x0, y0), SY(x0, y0) - z1 * HK * Z); g.closePath(); g.fill();
}
function deco(x0, y0, x1, y1, z, h, c, k) {            // 보이는 두 면(남쪽·동쪽)에 그리는 무늬: s 나무 상자 살, d 서랍, g 유리
  const dk = shade(c, 0.62), z1 = z + h, mx = (x0 + x1) / 2;
  if (k === 's') { for (const t of [0.33, 0.66]) { face(x0, y1, x1, y1, z + h * t - 0.025, z + h * t + 0.025, dk); face(x1, y0, x1, y1, z + h * t - 0.025, z + h * t + 0.025, dk); } face(x0, y1, x0 + 0.07, y1, z, z1, dk); face(x1 - 0.07, y1, x1, y1, z, z1, dk); face(x1, y0, x1, y0 + 0.07, z, z1, dk); }
  else if (k === 'd') { face(x0, y1, x1, y1, z + h * 0.5 - 0.02, z + h * 0.5 + 0.02, dk); face(mx - 0.1, y1, mx + 0.1, y1, z + h * 0.7, z + h * 0.7 + 0.05, '#e9e4d8'); face(mx - 0.1, y1, mx + 0.1, y1, z + h * 0.22, z + h * 0.22 + 0.05, '#e9e4d8'); face(x1, y0, x1, y1, z + h * 0.5 - 0.02, z + h * 0.5 + 0.02, dk); }
  else if (k === 'p' || k === 'q') {                     // p 진열대 상품, q 유리 안 상품
    if (k === 'q') { face(x0 + 0.05, y1, x1 - 0.05, y1, z + 0.05, z1 - 0.05, '#d6eef2'); face(x1, y0 + 0.05, x1, y1 - 0.05, z + 0.05, z1 - 0.05, '#bfe0e6'); }
    const C = ['#c94f3d', '#3d7fc9', '#d9b13b', '#4f9f62', '#e8e4da', '#e08a3a', '#7a5a8a'], rows = Math.max(1, Math.round(h / 0.42)), seed = Math.round(x0 * 3 + y0 * 5);
    for (let r = 0; r < rows; r++) { const zb = z + 0.08 + r * (h / rows); for (let i = 0; i < 5; i++) { const hh2 = (h / rows) * (0.45 + ((i * 3 + r + seed) % 3) * 0.12); face(x0 + 0.06 + i * (x1 - x0 - 0.1) / 5, y1, x0 + 0.02 + (i + 1) * (x1 - x0 - 0.1) / 5, y1, zb, zb + hh2, C[(i * 2 + r * 3 + seed) % 7]); face(x1, y0 + 0.06 + i * (y1 - y0 - 0.1) / 5, x1, y0 + 0.02 + (i + 1) * (y1 - y0 - 0.1) / 5, zb, zb + hh2, shade(C[(i + r * 2 + seed) % 7], 0.82)); } }
  }
  else if (k === 'h') { face(mx - 0.015, y1, mx + 0.015, y1, z + 0.05, z1 - 0.05, dk); face(mx - 0.09, y1, mx - 0.05, y1, z + h * 0.42, z + h * 0.58, '#6b5a4a'); face(mx + 0.05, y1, mx + 0.09, y1, z + h * 0.42, z + h * 0.58, '#6b5a4a'); face(x0, y1, x1, y1, z, z + 0.1, dk); face(x1, y0, x1, y1, z, z + 0.1, dk); }
  else if (k === 'f') { face(x0, y1, x1, y1, z + h * 0.62 - 0.015, z + h * 0.62 + 0.015, dk); face(x0 + 0.08, y1, x0 + 0.12, y1, z + h * 0.68, z + h * 0.9, '#8c9499'); face(x0 + 0.08, y1, x0 + 0.12, y1, z + h * 0.3, z + h * 0.55, '#8c9499'); }
  else if (k === 'b') { for (let r = 0; r < 4; r++) { face(x0 + 0.05, y1, x1 - 0.05, y1, z + 0.12 + r * 0.45, z + 0.5 + r * 0.45, '#4a3a2a'); for (let i = 0; i < 7; i++) { const hh = 0.24 + ((i * 3 + r * 5) % 4) * 0.03; face(x0 + 0.07 + i * 0.12, y1, x0 + 0.17 + i * 0.12, y1, z + 0.13 + r * 0.45, z + 0.13 + r * 0.45 + hh, ['#b5482f', '#3d6fb0', '#d9b13b', '#4f7f52', '#e8e4da', '#7a5a8a'][(i * 5 + r * 3 + Math.round(x0)) % 6]); } } }
  else if (k === 'w') { face(x0, y1, x1, y1, z1 - 0.14, z1 - 0.02, '#aeb6bb'); face(x0 + 0.24, y1, x1 - 0.24, y1, z + 0.14, z + 0.6, '#4d5a66'); face(x0 + 0.3, y1, x1 - 0.3, y1, z + 0.2, z + 0.54, '#8fb4c4'); }
  else if (k === 'v') { face(x0 + 0.08, y1, x1 - 0.3, y1, z + 0.6, z1 - 0.15, '#f1ead8'); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) face(x0 + 0.11 + i * 0.13, y1, x0 + 0.2 + i * 0.13, y1, z + 0.7 + r * 0.36, z + 0.95 + r * 0.36, ['#c94f3d', '#3d7fc9', '#d9b13b', '#4f9f62'][(i + r) % 4]); face(x1 - 0.24, y1, x1 - 0.08, y1, z + 0.9, z + 1.3, '#2b2d31'); face(x0 + 0.1, y1, x1 - 0.1, y1, z + 0.15, z + 0.4, '#2b2d31'); }
  else if (k === 'g') { face(x0 + 0.05, y1, x1 - 0.05, y1, z + 0.05, z1 - 0.05, '#d6eef2'); face(x1, y0 + 0.05, x1, y1 - 0.05, z + 0.05, z1 - 0.05, '#bfe0e6'); }
}
function drawFur(o) {
  const x = o.x, y = o.y, c = o.c;
  if (o.v === 'npc') { if (dimF) return; const st = (S.q && S.q[o.npc]) || 0; g.fillStyle = 'rgba(20,26,34,.3)'; g.beginPath(); g.ellipse(SX(x + 0.5, y + 0.5), SY(x + 0.5, y + 0.5), Z * 0.42, Z * 0.21, 0, 0, 7); g.fill(); blit(npcSpr(o.npc, dir8(pl.x - x - 0.5, pl.y - y - 0.5)), x + 0.5, y + 0.5); tags.push([o.n, x + 0.5, y + 0.5, 'rgba(47,109,82,.92)']); if (st < 2) qmarks.push([x + 0.5, y + 0.5, st === 1 && needOk(NPCS[o.npc]) ? '✓' : st === 1 ? '…' : '!']); return; }
  if (o.k === 'fridge') {                               // 집 냉장고는 작게, 가게 냉장고는 유리문에 음료가 보이게
    const sm = { home: 1, dorm: 1, hroom: 1, hotel: 1, unit: 1, unitb: 1 }[o.room], hh = sm ? 0.95 : 1.8, y0 = y + (o.fy ? 0.18 : 0.12), y1 = y0 + 0.7; box(x + 0.1, y0, x + 0.9, y1, 0, hh, sm || o.room === 'elec' ? c : '#3a4148');
    if (sm || o.room === 'elec') deco(x + 0.1, y0, x + 0.9, y1, 0, hh, c, 'f');
    else { face(x + 0.15, y1, x + 0.85, y1, 0.15, hh - 0.12, '#cfe6ec'); for (let r = 0; r < 4; r++) { face(x + 0.15, y1, x + 0.85, y1, 0.15 + r * 0.4, 0.19 + r * 0.4, '#6f8794'); for (let i = 0; i < 5; i++) face(x + 0.19 + i * 0.13, y1, x + 0.28 + i * 0.13, y1, 0.2 + r * 0.4, 0.42 + r * 0.4, ['#c94f3d', '#3d7fc9', '#d9b13b', '#4f9f62', '#e8e4da'][(i + r * 2 + o.x) % 5]); } face(x + 0.9, y0 + 0.05, x + 0.9, y1 - 0.05, 0.15, hh - 0.12, '#a9c7d6'); }
    return;
  }
  if (o.parts) { const bl = BLANKET[(hash2(o.x * 7 + 3, strHash(o.room || '') % 50) * BLANKET.length) | 0]; for (const p of o.parts) { const x0 = x + p[0], x1 = x + p[2], y0 = y + (o.fy ? 1 - p[3] : p[1]), y1 = y + (o.fy ? 1 - p[1] : p[3]); box(x0, y0, x1, y1, p[4], p[5], p[6] === 'BL' ? bl : p[6]); if (p[7]) deco(x0, y0, x1, y1, p[4], p[5], p[6], p[7]); } return; }
  if (o.k === 'bedh' || o.k === 'bedf') { const b = BLANKET[Math.floor(hash2(o.x, Math.floor((o.y - (o.k === 'bedf' ? (IN.o[(o.y - 1) * IN.w + o.x] && IN.o[(o.y - 1) * IN.w + o.x].k === 'bedh' ? 1 : -1) : 0)))) * BLANKET.length)]; box(x + 0.04, y, x + 0.96, y + 1, 0, 0.32, '#8f7a5f'); box(x + 0.06, y, x + 0.94, y + 1, 0.32, 0.16, o.k === 'bedh' ? '#e6e2d8' : b); if (o.k === 'bedh') box(x + 0.2, y + 0.12, x + 0.8, y + 0.5, 0.48, 0.1, '#f2efe8'); }
  else if (o.k === 'desk' || o.k === 'sdesk') { box(x + 0.05, y + 0.05, x + 0.95, y + 0.95, 0, o.k === 'desk' ? 0.72 : 0.7, c, shade(c, 1.12)); if (o.k === 'sdesk') box(x + 0.05, y + 0.05, x + 0.95, y + 0.2, 0.7, 0.45, c); else if (o.rnd > 0.4) box(x + 0.3, y + 0.25, x + 0.7, y + 0.6, 0.72, 0.06, o.rnd > 0.7 ? '#3b3f46' : '#e8e4da'); }
  else if (o.k === 'washer') { box(x + 0.06, y + 0.1, x + 0.94, y + 0.9, 0, 0.85, c); box(x + 0.06, y + 0.1, x + 0.94, y + 0.9, 0.86, 0.84, shade(c, 0.96)); face(x + 0.25, y + 0.9, x + 0.75, y + 0.9, 0.2, 0.65, '#4d5a66'); face(x + 0.25, y + 0.9, x + 0.75, y + 0.9, 1.06, 1.5, '#4d5a66'); }
  else if (o.k === 'fridge') { box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 0, o.h, c); face(x + 0.9, y + 0.2, x + 0.9, y + 0.3, 0.3, 0.7, '#9aa0a6'); }
  else if (o.k === 'vend') { box(x + 0.05, y + 0.1, x + 0.95, y + 0.9, 0, o.h, c); face(x + 0.95, y + 0.2, x + 0.95, y + 0.8, 0.7, 1.7, '#e9dcc0'); }
  else if (o.k === 'elev') {                              // 벽에 박힌 문. 물건은 벽 칸에 있고 문은 벽 앞면(y + 1)에 붙는다
    const fy = y + 1, off = !PWH;
    face(x + 0.03, fy, x + 0.97, fy, 0, 2.3, '#565d65'); face(x + 0.09, fy, x + 0.5, fy, 0, 2.2, '#b4bbc1'); face(x + 0.5, fy, x + 0.91, fy, 0, 2.2, '#a6adb3'); face(x + 0.49, fy, x + 0.51, fy, 0, 2.2, '#5c6268');
    face(x + 0.09, fy, x + 0.91, fy, 0, 0.1, '#7b828a'); face(x + 0.13, fy, x + 0.46, fy, 0.25, 2.1, 'rgba(255,255,255,.1)');
    face(x + 0.28, fy, x + 0.72, fy, 2.33, 2.52, '#22262b'); face(x + 0.45, fy, x + 0.55, fy, 2.38, 2.47, off ? '#3a3f46' : '#e0802c');
    if ((x - 1) % 5 === 3) { face(x - 0.07, fy, x + 0.01, fy, 1.0, 1.3, '#e4e0d4'); face(x - 0.05, fy, x - 0.01, fy, 1.16, 1.22, off ? '#6b7078' : '#e2b93b'); face(x - 0.05, fy, x - 0.01, fy, 1.07, 1.13, off ? '#6b7078' : '#cfd4d8'); }   // 두 대 사이 호출 버튼
  }
  else if (o.k === 'dirb') {                              // 벽에 건 안내판: 파란 판에 층마다 한 줄
    const fy = y + 1; face(x + 0.06, fy, x + 0.94, fy, 0.85, 2.15, '#1f2a36'); face(x + 0.1, fy, x + 0.9, fy, 0.9, 2.1, '#2f4a66'); face(x + 0.1, fy, x + 0.9, fy, 1.9, 2.1, '#e2b93b');
    for (let i = 0; i < 5; i++) { face(x + 0.16, fy, x + 0.3, fy, 1.7 - i * 0.17, 1.8 - i * 0.17, '#f4f1e8'); face(x + 0.36, fy, x + 0.36 + 0.3 + ((i * 7) % 3) * 0.08, fy, 1.72 - i * 0.17, 1.78 - i * 0.17, '#c9d6e2'); }
  }
  else if (o.k === 'stairs') {
    const st = '#bdb8ab', dm = dimF ? 0.42 : 1;
    if (o.dir === 1) {                                    // 올라가는 계단: 뒤로 갈수록 높아지고 벽의 어두운 입구로 이어진다
      if (!o.act) { box(x + 0.04, y + 0.04, x + 0.96, y + 0.96, 0, 0.06, '#9a9488', '#a8a296'); return; }
      face(x + 0.04, y, x + 0.96, y, 1.3, 2.5, '#23262b'); face(x + 0.04, y, x + 0.96, y, 2.5, 2.6, '#8d8676');
      for (let i = 5; i >= 0; i--) { const y1 = y + 1 - i / 6; box(x + 0.04, y1 - 1 / 6, x + 0.96, y1, 0, (i + 1) * 0.22, st, i & 1 ? '#d8d3c6' : '#cdc8bb'); face(x + 0.04, y1, x + 0.96, y1, (i + 1) * 0.22 - 0.04, (i + 1) * 0.22, '#e2b93b'); }
    } else {                                              // 내려가는 계단: 바닥이 뚫려 있고 단이 뒤로 갈수록 어두워진다
      ground();
      if (!o.act) { g.fillStyle = shade('#8d9299', dm); g.fillRect(x + 0.04, y + 0.04, 0.9, 0.92); g.fillStyle = shade('#e2b93b', dm); for (let i = 0; i < 4; i++) g.fillRect(x + 0.1 + i * 0.22, y + 0.82, 0.12, 0.08); screen(); }
      else {
        for (let i = 0; i < 6; i++) { const yy = y + 1 - (i + 1) / 6; g.fillStyle = shade(st, dm * (0.9 - i * 0.13)); g.fillRect(x + 0.04, yy, 0.9, 1 / 6 + 0.02); g.fillStyle = shade(st, dm * (0.55 - i * 0.07)); g.fillRect(x + 0.04, yy, 0.9, 0.04); }
        g.fillStyle = shade('#e2b93b', dm); g.fillRect(x + 0.04, y + 0.96, 0.9, 0.05); screen();
        face(x + 0.04, y, x + 0.94, y, 0, 1.2, '#1c1f23');
      }
      box(x + 0.94, y, x + 1.0, y + 1, 0, 0.95, '#cfc9bb', '#e9e4d8');   // 두 계단 사이 난간벽
    }
  }
  else if (o.k === 'fire') { box(x + 0.15, y, x + 0.85, y + 0.28, 0.25, 1.1, c); face(x + 0.3, y + 0.28, x + 0.7, y + 0.28, 0.7, 1.15, '#e6d9c4'); }
  else if (o.k === 'trash') { box(x + 0.08, y + 0.2, x + 0.48, y + 0.8, 0, o.h, '#6f8f7a'); box(x + 0.52, y + 0.2, x + 0.92, y + 0.8, 0, o.h, '#6f7f9a'); }
  else if (o.k === 'sofa') { box(x, y + 0.1, x + 1, y + 0.9, 0, 0.42, c); box(x, y + 0.1, x + 1, y + 0.32, 0.42, 0.4, shade(c, 0.92)); }
  else if (o.k === 'books' || o.k === 'lshelf') { box(x + 0.02, y + 0.05, x + 0.98, y + 0.45, 0, o.h, c); for (let s = 0; s < 4; s++) face(x + 0.08, y + 0.45, x + 0.92, y + 0.45, 0.2 + s * 0.42, 0.5 + s * 0.42, o.k === 'books' ? ['#a85c4f', '#4f6f8a', '#c9b27a', '#5f7a5a'][s] : '#c9cdd1'); }
  else if (o.k === 'closet') { box(x + 0.05, y + 0.08, x + 0.95, y + 0.92, 0, o.h, c); face(x + 0.95, y + 0.49, x + 0.95, y + 0.51, 0.1, 1.8, '#8f7a5f'); }
  else if (o.k === 'water') { box(x + 0.22, y + 0.2, x + 0.78, y + 0.75, 0, o.h, c); box(x + 0.3, y + 0.28, x + 0.7, y + 0.66, o.h, 0.35, '#9fc4dc'); }
  else if (o.v === 'train') { const dr = o.x % 5 === 1; box(x, y + 0.15, x + 1, y + 1, 0.25, 2.05, c, '#c2c7cb'); if (dr) { face(x + 0.12, y + 0.15, x + 0.88, y + 0.15, 0.3, 1.9, '#3a4147'); } else { face(x, y + 0.15, x + 1, y + 0.15, 1.15, 1.85, '#5f7f95'); face(x, y + 0.15, x + 1, y + 0.15, 0.72, 0.9, '#3d6fb0'); } }
  else if (o.v === 'gate') { box(x + 0.3, y + 0.05, x + 0.7, y + 0.95, 0, 1.0, c, '#a5acb0'); }
  else if (o.v === 'gen') { box(x + 0.05, y + 0.1, x + 0.95, y + 0.9, 0, 1.0, c); box(x + 0.6, y + 0.3, x + 0.8, y + 0.5, 1.0, 0.5, '#3a3d42'); }
  else if (o.v === 'junk') { box(x + 0.1, y + 0.2, x + 0.9, y + 0.8, 0, 0.5, c); box(x + 0.2, y + 0.3, x + 0.7, y + 0.7, 0.5, o.h - 0.5, '#8a7a5a'); }
  else if (o.v === 'tread') { box(x + 0.15, y + 0.05, x + 0.85, y + 0.95, 0, 0.22, '#2f3136', '#3f4248'); box(x + 0.2, y + 0.05, x + 0.8, y + 0.2, 0.22, 1.0, '#4a4e55'); }
  else if (o.v === 'screen') { box(x, y, x + 1, y + 0.14, 0, o.h, c); }
  else if (o.v === 'plant') { box(x + 0.25, y + 0.25, x + 0.75, y + 0.75, 0, 0.4, '#8a6f52'); box(x + 0.12, y + 0.12, x + 0.88, y + 0.88, 0.4, o.h - 0.4, c, shade(c, 1.15)); }
  else if (o.v === 'kara') { box(x + 0.15, y + 0.05, x + 0.85, y + 0.5, 0, 1.1, c); box(x + 0.1, y + 0.05, x + 0.9, y + 0.18, 1.1, 0.5, '#1d1b24'); face(x + 0.16, y + 0.18, x + 0.84, y + 0.18, 1.15, 1.55, karaT > 0 ? '#d7a84a' : '#5a6a8a'); }
  else if (o.v === 'pp') { box(x, y + 0.1, x + 1, y + 0.9, 0.55, 0.2, c, '#3a86a8'); box(x + 0.45, y + 0.1, x + 0.55, y + 0.9, 0.75, 0.12, '#e9eef0'); }
  else if (o.k === 'exit') { box(x, y + 0.7, x + 1, y + 1, 0, o.h, c); for (let s = 0; s < 6; s++) face(x + 0.04, y + 0.7, x + 0.96, y + 0.7, 0.1 + s * 0.33, 0.14 + s * 0.33, shade(c, 0.82)); }
  else box(x + 0.06, y + 0.06, x + 0.94, y + 0.94, 0, o.h, c, shade(c, 1.1));
}
function floorTile(x, y, w) {                           // 바닥 한 칸
  const t = IN.t[y * w + x]; if (t !== 1 && t !== 3) return; const s = stOf(x, y); if (!s) return; const c = FLOORC[IN.room[y * w + x]] || '#b7bab5'; g.fillStyle = s === 2 ? c : shade(c, 0.42); g.fillRect(x, y, 1.03, 1.03); const fp = FLOORP[IN.room[y * w + x]];
    if (fp) { const dm = s === 2 ? 1 : 0.42, hh = hash2(x, y);
      if (fp === 1) { for (let k = 0; k < 3; k++) { g.fillStyle = shade(c, [1.03, 0.93, 0.98][(k + x * 2 + y) % 3] * dm); g.fillRect(x, y + k / 3, 1.03, 0.35); } g.fillStyle = shade(c, 0.78 * dm); for (let k = 0; k < 3; k++) { g.fillRect(x, y + k / 3, 1.03, 0.05); g.fillRect(x + ((x * 7 + y * 3 + k * 2) % 5) * 0.2, y + k / 3, 0.05, 0.34); } }
      else if (fp === 2) { if ((x + y) & 1) { g.fillStyle = shade(c, 0.94 * dm); g.fillRect(x, y, 1.03, 1.03); } g.fillStyle = shade(c, 0.82 * dm); g.fillRect(x, y, 1.03, 0.06); g.fillRect(x, y, 0.06, 1.03); g.fillRect(x, y + 0.5, 1.03, 0.04); g.fillRect(x + 0.5, y, 0.04, 1.03); }
      else if (fp === 3) { g.fillStyle = shade(c, 0.9 * dm); g.fillRect(x + hh * 0.6, y + hash2(y, x) * 0.6, 0.4, 0.25); g.fillStyle = shade(c, 0.8 * dm); g.fillRect(x + hash2(x + 9, y) * 0.8, y + hash2(y + 5, x) * 0.8, 0.14, 0.1); if (hh < 0.2) g.fillRect(x + 0.1, y + 0.45, 0.8, 0.04); if (y % 5 === 2) { g.fillStyle = shade('#d9b13b', 0.9 * dm); g.fillRect(x, y + 0.9, 0.6, 0.08); } }
      else { g.fillStyle = shade(c, 0.93 * dm); if ((x + y) & 1) g.fillRect(x, y, 1.03, 1.03); g.fillStyle = shade(c, 0.86 * dm); g.fillRect(x + hh * 0.7, y + hash2(y, x + 3) * 0.7, 0.12, 0.12); } }
    if (s && !IN.o[y * w + x]) { const hf = hash2(x * 11 + 5, y * 7 + 3 + IN.doors.length), dm2 = s === 2 ? 1 : 0.42, rm = IN.room[y * w + x];   // 바닥에 떨어진 것들
      if (hf < 0.035 && S.floor !== 9) { g.fillStyle = shade('#6e2323', dm2); g.fillRect(x + 0.2, y + 0.3, 0.5, 0.3); g.fillRect(x + 0.35, y + 0.2, 0.3, 0.55); g.fillRect(x + 0.7, y + 0.6, 0.15, 0.12); g.fillRect(x + 0.1, y + 0.75, 0.1, 0.08); }
      else if (hf < 0.11) { g.fillStyle = shade('#e8e4da', dm2); g.fillRect(x + hf * 6, y + 0.3, 0.22, 0.3); if (hf < 0.07) g.fillRect(x + 0.55, y + 0.6, 0.3, 0.2); g.fillStyle = shade('#9aa3a8', dm2); g.fillRect(x + hf * 6 + 0.04, y + 0.38, 0.14, 0.03); }
      else if (hf < 0.16 && WALLC[rm] === '#d9cdb8') { g.fillStyle = shade(['#3d6fb0', '#b5482f', '#4f7f52', '#8a8f96'][(hf * 400) & 3], dm2); g.fillRect(x + 0.25, y + 0.35, 0.45, 0.3); g.fillRect(x + 0.2, y + 0.45, 0.2, 0.3); }
      else if (hf > 0.94) { g.fillStyle = shade(c, 0.72 * dm2); g.fillRect(x + 0.1, y + 0.2, 0.7, 0.08); g.fillRect(x + 0.3, y + 0.5, 0.5, 0.06); } }
}
function safeTile(x, y, w) {                            // 안전지대: 바닥을 살짝 물들이고 가장자리에 테이프를 붙인다
    if (!IN.safe[y * w + x]) return; const s = stOf(x, y); if (!s) return; g.fillStyle = s === 2 ? 'rgba(86,150,96,.2)' : 'rgba(86,150,96,.1)'; g.fillRect(x, y, 1.03, 1.03);
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (y + ay) * w + x + ax, t = IN.t[k]; if (IN.safe[k] || (t !== 1 && t !== 3)) continue;
      for (let i = 0; i < 4; i++) { g.fillStyle = shade(i & 1 ? '#2b2f36' : '#e2b93b', s === 2 ? 1 : 0.45); if (ax) g.fillRect(ax > 0 ? x + 0.9 : x, y + i * 0.25, 0.12, 0.26); else g.fillRect(x + i * 0.25, ay > 0 ? y + 0.9 : y, 0.26, 0.12); } }
}
function inTile(x, y, cached) {                         // 한 칸의 벽·문·가구. cached면 사람(NPC)은 빼고 그린다
  const w = IN.w, h = IN.h, d = x + y, t = IN.t[y * w + x];
  if (t === 2) {
    const tall = y === 0 || x === 0;
    const s = Math.max(stOf(x + 1, y), stOf(x, y + 1), stOf(x - 1, y), stOf(x, y - 1), stOf(x + 1, y + 1), stOf(x - 1, y - 1), stOf(x + 1, y - 1), stOf(x - 1, y + 1));
    if (!s) return; dimF = s === 1;
    const wr = (y + 1 < h && IN.room[(y + 1) * w + x]) || (x + 1 < w && IN.room[y * w + x + 1]) || '', wc = WALLC[wr] || '#d8d1c1';
    box.bare = true; box(x, y, x + 1, y + 1, 0, tall ? 2.6 : 1.0, wc, tall ? '#ece7db' : shade(wc, 0.5)); box.bare = false;
    if (tall && y === 0 && tileAt(x, 1) === 1) { face(x, 1, x + 1, 1, 0.16, 0.95, shade(wc, 0.93)); face(x, 1, x + 1, 1, 0.95, 1.0, shade(wc, 0.8)); face(x, 1, x + 1, 1, 2.46, 2.6, shade(wc, 0.82)); face(x, 1, x + 1, 1, 0, 0.16, shade(wc, 0.55)); if (x % 5 === 4) { face(x + 0.15, 1, x + 0.85, 1, 2.05, 2.35, '#eef0ee'); face(x + 0.2, 1, x + 0.8, 1, 2.08, 2.14, '#9aa3a8'); } const hd = hash2(x * 5 + 3, wr.length * 7 + (out(S.floor) ? S.floor.length : S.floor)); if (x % 5 === 2 && hd < 0.6) { face(x + 0.2, 1, x + 0.8, 1, 1.25, 2.0, ['#b5482f', '#3d6fb0', '#d9b13b', '#4f7f52'][(hd * 40) & 3]); face(x + 0.26, 1, x + 0.74, 1, 1.32, 1.93, '#f1ead8'); face(x + 0.32, 1, x + 0.68, 1, 1.5, 1.75, ['#b5482f', '#3d6fb0', '#d9b13b', '#4f7f52'][(hd * 80) & 3]); } }
    if (tall && x === 0 && tileAt(1, y) === 1) { face(1, y, 1, y + 1, 0.16, 0.95, shade(wc, 0.86)); face(1, y, 1, y + 1, 2.46, 2.6, shade(wc, 0.75)); face(1, y, 1, y + 1, 0, 0.16, shade(wc, 0.5)); const hw2 = hash2(y * 9 + 1, wr.length + 3); if (hw2 < 0.3) { face(1, y + 0.2, 1, y + 0.8, 1.2, 1.9, ['#b5482f', '#3d6fb0', '#d9b13b', '#4f7f52'][(hw2 * 40) & 3]); face(1, y + 0.27, 1, y + 0.73, 1.28, 1.82, '#f1ead8'); } else if (hw2 < 0.45) { face(1, y + 0.1, 1, y + 0.9, 1.45, 1.52, '#7a6650'); for (let i = 0; i < 4; i++) face(1, y + 0.16 + i * 0.18, 1, y + 0.28 + i * 0.18, 1.52, 1.75 + (i % 2) * 0.1, ['#b5482f', '#3d6fb0', '#e8e4da', '#4f7f52'][i]); } else if (hw2 < 0.55) { face(1, y + 0.35, 1, y + 0.65, 1.6, 1.9, '#f1ead8'); face(1, y + 0.48, 1, y + 0.52, 1.72, 1.86, '#2b2d31'); } }
    if ((S.floor > 0 || out(S.floor)) && tall && y === 0 && tileAt(x, 1) === 1 && IN.room[w + x] !== 'core' && x % 5 !== 0 && x % 5 !== 2) { face(x + 0.08, 1, x + 0.92, 1, 0.96, 2.24, '#f1ede2'); face(x + 0.12, 1, x + 0.88, 1, 1.0, 2.2, '#a9c7d6'); face(x + 0.12, 1, x + 0.88, 1, 1.55, 1.6, '#e8eef0'); face(x + 0.48, 1, x + 0.52, 1, 1.0, 2.2, '#e8eef0'); if (WALLC[IN.room[w + x]] === '#d9cdb8') { const cc = ['#8a6f8a', '#6f8f7a', '#a8736f', '#6f8fa8'][(x + (out(S.floor) ? S.floor.length : S.floor)) & 3]; face(x + 0.12, 1, x + 0.3, 1, 1.0, 2.2, cc); face(x + 0.7, 1, x + 0.88, 1, 1.0, 2.2, cc); } face(x + 0.06, 1, x + 0.94, 1, 0.9, 0.97, '#d9d4c6'); }
    if (S.floor > 0 && tall && x === 0 && (y === 7 || y === 8)) { face(1, y + 0.1, 1, y + 0.9, 0.9, 2.2, '#a9c7d6'); }
    dimF = false;
  } else if (t === 3) {
    const dr = IN.dmap[y * w + x], s = Math.max(stOf(x, y), stOf(x, y - 1), stOf(x, y + 1));
    if (s) { dimF = s === 1;
      if (dr.st === 'open') { if (dr.n.endsWith('호')) box(x + 0.86, y - 0.75, x + 0.96, y + 0.2, 0, 2.0, '#9a7a55'); }
      else box(x + 0.04, y + 0.42, x + 0.96, y + 0.58, 0, 2.0, dr.st === 'locked' ? '#8a6f52' : '#9a7a55');
      dimF = false; }
  }
  const o = IN.o[y * w + x]; if (o && !(cached && o.v === 'npc')) { const s = t === 2 ? stOf(x, y + 1) : stOf(x, y); if (s) { dimF = s === 1; drawFur(o); dimF = false; } }
}
function drawDrop(o) { if (o.dev) { dimF = false; drawDev(o.dev, o.x + 0.5, o.y + 0.5); return; } dimF = stOf(o.x, o.y) === 1; if (o.body) { box(o.x + 0.12, o.y + 0.3, o.x + 0.88, o.y + 0.7, 0, 0.2, '#5d6658', '#6d7767'); box(o.x + 0.64, o.y + 0.36, o.x + 0.9, o.y + 0.64, 0, 0.24, '#a3b39c'); } else box(o.x + 0.3, o.y + 0.3, o.x + 0.7, o.y + 0.7, 0, 0.3, '#3b4034', '#4a503f'); dimF = false; }
function inDiag(d) {                                    // 대각선 한 줄: 칸들, 그다음 내려놓은 것
  const w = IN.w, h = IN.h;
  for (let x = Math.max(0, d - h + 1); x <= Math.min(w - 1, d); x++) inTile(x, d - x, false);
  for (const o of IN.drops) if (o.x + o.y === d && stOf(o.x, o.y)) drawDrop(o);
}

/* ---------- 실내 그림 모아 두기 ----------
   실내는 매 장 벽·가구를 수천 번 그리던 걸 그만두고, 칸마다 한 번 그려 둔 조각을 순서대로 붙인다.
   조각은 밝은 것·어두운 것을 따로 갖고 있어서, 시야가 바뀌면 그리는 게 아니라 바꿔 끼우기만 한다.
   다시 그리는 건 처음 보이는 칸, 문을 여닫거나 가구가 바뀐 칸뿐이다. 사람과 좀비는 매 장 제 줄에서 그린다. */
const IC = { on: !/[?&]live=1/.test(location.search), list: [], n: 0, redo: 0, tick: 0, full: 0 };
const mkCan = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return [c, x]; };
function onto(ctx, zb, x0, y0, fn) {                    // 다른 그림판에, 바닥 좌표 (x0,y0)이 왼쪽 위가 되게 그린다
  const g0 = g, z0 = Z, ox = OX, oy = OY, sk = SK; g = ctx; Z = zb / D; OX = (-x0 - PAD) / D; OY = (-y0 - PAD) / D; SK = 1;
  try { fn(); } finally { g = g0; Z = z0; OX = ox; OY = oy; SK = sk; dimF = false; bare = false; box.bare = false; }
}
const HSM = new Map();
const hstr = t => { let v = HSM.get(t); if (v === undefined) { v = 2166136261; for (let i = 0; i < t.length; i++) v = Math.imul(v ^ t.charCodeAt(i), 16777619); if (HSM.size > 6000) HSM.clear(); HSM.set(t, v |= 0); } return v; };
function objSig(o) { let v = 7; for (const k in o) { const q = o[k], t = typeof q; v = Math.imul(v ^ (t === 'number' ? (q * 1000) | 0 : t === 'string' ? hstr(q) : t === 'boolean' ? (q ? 3 : 5) : q && q.length !== undefined ? q.length + 11 : q ? 13 : 17), 16777619); } return v; }
let ICB = new Int32Array(0), ICG = new Int32Array(0), ICH = new Uint8Array(0), ICM = new Uint8Array(0);
function icNew(zb) {
  const w = IN.w, h = IN.h, TOP = Math.ceil(3.4 * HK * zb) + 3, BOT = Math.ceil(3.5 * zb) + 3, n = w * h;
  const c = { zb, t: IN.t, w, h, TOP, CW: 8 * zb + 4, CH: TOP + BOT, fx0: -(h + 4) * zb, fy0: -TOP, fw: (w + h + 8) * zb, fh: Math.ceil((w + h) / 2 * zb) + TOP + BOT, C: new Array(n).fill(null), sig: new Int32Array(n), fst: new Uint8Array(n).fill(255), ord: new Int32Array(n), ds: new Int32Array(w + h + 1), next: 0, done: false, dead: false, use: 0, npcs: IN.list.filter(o => o.v === 'npc'), P: [], px: 0, py: 0, ph: 0, free: new Map() };
  let i = 0; for (let d = 0; d <= w + h - 2; d++) { c.ds[d] = i; for (let x = Math.max(0, d - h + 1); x <= Math.min(w - 1, d); x++) c.ord[i++] = (d - x) * w + x; } c.ds[w + h - 1] = c.ds[w + h] = i;   // 그리는 순서: 대각선 줄, 줄 안에서는 왼쪽부터
  [c.fc, c.fx] = mkCan(c.fw, c.fh); [c.sc, c.sx] = mkCan(c.CW * 8, c.CH * 3);   // 바닥 한 장, 재 보는 판(24칸). 조각 모음판(c.P)은 512점짜리 쪽으로 늘려 간다(고친 쪽만 다시 읽히게)
  return c;
}
function icSigs(c) {                                    // 칸마다 지금 상태를 숫자로. ICB는 밝기까지, ICG는 모양만
  const w = c.w, h = c.h, n = w * h; if (ICB.length < n) { ICB = new Int32Array(n); ICG = new Int32Array(n); ICH = new Uint8Array(n); ICM = new Uint8Array(n); }
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const t = IN.t[k], o = IN.o[k]; let v = t * 4 + 1, has = t !== 1;
    if (o && o.v !== 'npc') { v = Math.imul(v ^ objSig(o), 16777619); has = true; }
    if (t === 3) { const dr = IN.dmap[k]; v = Math.imul(v ^ hstr(dr.st + dr.n), 16777619); }
    const st = stOf(x, y); ICG[k] = st ? v : ~v; ICB[k] = Math.imul(v ^ (st + 77), 16777619); ICH[k] = has ? 1 : 0;   // 모양 쪽에는 '본 적 있나'만 넣는다(처음 보이면 그릴 게 늘어난다)
  }
  for (const o of IN.drops) { const k = o.y * w + o.x, q = o.dev ? 0x7000 + (o.dev.k === 'gen' ? 16 : 0) + (o.dev.on ? 1 : 0) : o.body ? 0x5bd1 : 0x3c6e; ICG[k] = Math.imul(ICG[k] ^ q, 16777619); ICB[k] = Math.imul(ICB[k] ^ q, 16777619); ICH[k] = 1; }
}
function icSig(c, k, A) {                               // 둘레 여덟 칸까지 섞는다. 벽은 둘레 시야를, 침대는 옆 칸을 보고 그리니까
  if (!ICH[k]) return 1; const w = c.w, h = c.h, x = k % w, y = (k / w) | 0; let v = PWH ? 23 : 29;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; v = Math.imul(v ^ (X < 0 || Y < 0 || X >= w || Y >= h ? 0 : A[Y * w + X]), 16777619); }
  return v | 2;
}
function icKey(c, k) {                                  // 이 칸을 지금 어느 밝기로 붙일까: 벽·문(1)과 그 칸의 가구(2)는 따로 어두워진다. inTile이 고르는 기준과 같아야 한다
  const x = k % c.w, y = (k / c.w) | 0, t = IN.t[k]; let a = 0;
  if (t === 2) a = Math.max(stOf(x + 1, y), stOf(x, y + 1), stOf(x - 1, y), stOf(x, y - 1), stOf(x + 1, y + 1), stOf(x - 1, y - 1), stOf(x + 1, y - 1), stOf(x - 1, y + 1)) === 1 ? 1 : 0;
  else if (t === 3) a = Math.max(stOf(x, y), stOf(x, y - 1), stOf(x, y + 1)) === 1 ? 1 : 0;
  return a | ((t === 2 ? stOf(x, y + 1) : stOf(x, y)) === 1 ? 2 : 0);
}
function icTile(c, k) { const x = k % c.w, y = (k / c.w) | 0; screen(); inTile(x, y, true); for (const o of IN.drops) if (o.x === x && o.y === y && stOf(x, y)) { screen(); drawDrop(o); } }
const ICP = 512;
function icSlot(c, w, h) {                              // 모음판에 w×h 자리 하나(선반 쌓기). 비워 둔 같은 크기 자리가 있으면 그걸 쓴다. [쪽, x, y]
  const F = c.free.get(w * 4096 + h); if (F && F.length) { const q = F.pop(), A = c.P[q[0]][1]; A.setTransform(1, 0, 0, 1, 0, 0); A.clearRect(q[1], q[2], w, h); return q; }
  if (c.px + w + 1 > ICP) { c.px = 0; c.py += c.ph + 1; c.ph = 0; }
  if (!c.P.length || c.py + h + 1 > ICP) { if (c.P.length >= 20) { c.dead = true; return null; } c.P.push(mkCan(ICP, ICP)); c.px = c.py = c.ph = 0; }
  const q = [c.P.length - 1, c.px, c.py]; c.px += w + 1; if (h > c.ph) c.ph = h; return q;
}
function icDrop(c, e) { if (!e) return; const key = e.w * 4096 + e.h; let F = c.free.get(key); if (!F) c.free.set(key, F = []); for (const q of e.V) if (q) F.push(q); }
function icBatch(c, K) {                                // 처음 그리거나 모양이 바뀐 칸들: 재 보는 판에 나란히 그리고, 한 번에 읽어 칠해진 범위를 잰 뒤 모음판에 잘라 넣는다
  const w = c.w, zb = c.zb, CW = c.CW, CH = c.CH, X = c.sx, m = K.length, rows = Math.ceil(m / 8);
  X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, CW * 8, CH * rows);
  for (let i = 0; i < m; i++) { const k = K[i], x = k % w, y = (k / w) | 0, sx = (i & 7) * CW, sy = (i >> 3) * CH;
    X.save(); X.beginPath(); X.rect(sx, sy, CW, CH); X.clip(); onto(X, zb, (x - y - 4) * zb - 2 - sx, Math.floor((x + y) / 2 * zb) - c.TOP - sy, () => icTile(c, k)); X.restore(); }
  const SW = CW * 8, a = new Uint32Array(X.getImageData(0, 0, SW, CH * rows).data.buffer);
  for (let i = 0; i < m; i++) { const k = K[i], x = k % w, y = (k / w) | 0, sx = (i & 7) * CW, sy = (i >> 3) * CH; let x0 = CW, y0 = CH, x1 = -1, y1 = -1;
    for (let yy = 0; yy < CH; yy++) { let j = (sy + yy) * SW + sx, l = -1, r = -1; for (let xx = 0; xx < CW; xx++, j++) if (a[j] >>> 24) { if (l < 0) l = xx; r = xx; } if (l >= 0) { if (l < x0) x0 = l; if (r > x1) x1 = r; if (yy < y0) y0 = yy; y1 = yy; } }
    IC.n++; icDrop(c, c.C[k]); c.C[k] = null; if (x1 < 0) continue;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, q = icSlot(c, bw, bh); if (!q) return;
    { const A = c.P[q[0]][1]; A.setTransform(1, 0, 0, 1, 0, 0); A.drawImage(c.sc, sx + x0, sy + y0, bw, bh, q[1], q[2], bw, bh); }
    const e = { w: bw, h: bh, X: (x - y - 4) * zb - 2 + x0, Y: Math.floor((x + y) / 2 * zb) - c.TOP + y0, sh: icSig(c, k, ICG), V: [null, null, null, null], cur: icKey(c, k) }; e.V[e.cur] = q; c.C[k] = e; }
}
function icVar(c, k, key) {                             // 같은 모양의 다른 밝기: 잴 것 없이 모음판 새 자리에 바로 그린다
  const e = c.C[k], q = icSlot(c, e.w, e.h); if (!q) return false; const A = c.P[q[0]][1];
  A.setTransform(1, 0, 0, 1, 0, 0); A.save(); A.beginPath(); A.rect(q[1], q[2], e.w, e.h); A.clip(); onto(A, c.zb, e.X - q[1], e.Y - q[2], () => icTile(c, k)); A.restore();
  e.V[key] = q; IC.n++; return true;
}
function icFloor(c) {                                   // 바닥: 시야가 바뀐 칸과 그 둘레만 다시 칠한다
  const w = c.w, h = c.h, zb = c.zb, F = c.fst, ch = []; let full = false;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { const v = stOf(x, y) + (IN.o[k] ? 4 : 0); if (F[k] !== v) { if (F[k] === 255) full = true; else if (ch.length < 200) ch.push(x, y); F[k] = v; } }
  if (!full && !ch.length) return;
  const fx = c.fx; fx.setTransform(1, 0, 0, 1, 0, 0);
  if (full || ch.length > 120) { fx.clearRect(0, 0, c.fw, c.fh); onto(fx, zb, c.fx0, c.fy0, () => { ground(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) floorTile(x, y, w); if (IN.safe) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) safeTile(x, y, w); }); IC.redo++; return; }
  ICM.fill(0);
  fx.save(); fx.beginPath();                            // 바뀐 칸들의 네모만 뚫어 놓고, 그 둘레 두 칸까지를 원래 순서대로 다시 칠한다
  for (let i = 0; i < ch.length; i += 2) { const cx = ch[i], cy = ch[i + 1]; fx.rect((cx - cy - 1) * zb - c.fx0 - 2, Math.floor((cx + cy) / 2 * zb) - c.fy0 - 2, 2 * zb + 4, zb + 5);
    for (let y = Math.max(0, cy - 2); y <= Math.min(h - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(w - 1, cx + 2); x++) ICM[y * w + x] = 1; }
  fx.clip(); fx.clearRect(0, 0, c.fw, c.fh);
  onto(fx, zb, c.fx0, c.fy0, () => { ground(); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) if (ICM[k]) floorTile(x, y, w); if (IN.safe) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (ICM[y * w + x]) safeTile(x, y, w); });
  fx.restore();
}
function icSync(c) {                                    // 바뀐 칸을 맞춘다. 밝기만 바뀐 칸은 바꿔 끼우고, 새로 그릴 칸이 한꺼번에 몰리면 나머지는 다음 장으로 넘긴다
  icSigs(c); const n = c.w * c.h, K = []; let nv = 0;
  for (let k = 0; k < n; k++) { const v = icSig(c, k, ICB); if (c.sig[k] === v) continue; const e = c.C[k];
    if (e && e.sh === icSig(c, k, ICG)) { const key = icKey(c, k); if (!e.V[key]) { if (nv >= 32) continue; nv++; if (!icVar(c, k, key)) return; } e.cur = key; }
    else if (ICH[k]) { if (K.length >= 24) continue; K.push(k); }
    else { icDrop(c, e); c.C[k] = null; }
    c.sig[k] = v; }
  if (K.length) icBatch(c, K);
  if (!c.dead) icFloor(c);
}
function icUse() {                                      // 지금 쓸 그림 묶음. 새 묶음은 몇 장에 걸쳐 나눠 만들고, 그동안은 옛 묶음을 늘려 쓰거나(배율 바뀜) 예전 방식으로 그린다(처음)
  const zb = Math.round(zoomTo * D); let L = IC.list;
  if (L.length && L[0].t !== IN.t) L = IC.list = [];
  for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) { if (++IC.full > 4) throw new Error('indoor cache: atlas keeps filling up'); L.splice(i, 1); }   // 모음판이 꽉 찬 묶음은 버리고 새로 만든다
  let c = L.find(q => q.zb === zb); const old = L.filter(q => q.done && q !== c).sort((p, q) => q.use - p.use)[0];
  if (!c) { if (L.length >= 2) L.splice(L.indexOf(L.filter(q => q !== old).sort((p, q) => p.use - q.use)[0]), 1); c = icNew(zb); L.push(c); }
  if (!c.done) {
    const t0 = performance.now(), n = c.w * c.h; icSigs(c);
    while (c.next < n && !c.dead && performance.now() - t0 < (old ? 4 : 9)) { const K = []; while (c.next < n && K.length < 16) { const k = c.ord[c.next++]; c.sig[k] = icSig(c, k, ICB); if (ICH[k]) K.push(k); } if (K.length) icBatch(c, K); }
    if (c.dead) return null;
    if (c.next < n) { if (!old) return null; old.use = ++IC.tick; icSync(old); return old.dead ? null : old; }
    c.done = true;
  }
  c.use = ++IC.tick; icSync(c); return c.dead ? null : c;
}
const ICE = [];
function drawInCached() {
  const c = icUse(); if (!c) return false;
  const ck = Z * D / c.zb, fox = Math.round(OX * D) + PAD, foy = Math.round(OY * D) + PAD, cw = cv.width, chh = cv.height;
  g.setTransform(1, 0, 0, 1, 0, 0); if (ck === 1) g.drawImage(c.fc, fox + c.fx0, foy + c.fy0); else g.drawImage(c.fc, Math.round(fox + c.fx0 * ck), Math.round(foy + c.fy0 * ck), Math.round(c.fw * ck), Math.round(c.fh * ck));
  ground(); drawTrail();
  g.fillStyle = 'rgba(20,26,34,.28)'; g.beginPath(); g.ellipse(pl.x, pl.y, 0.42, 0.42, 0, 0, 7); g.fill();
  ICE.length = 0;                                       // 움직이는 것들을 줄 순서로
  if (hold) { const f = frontTile(); hold.x = f[0]; hold.y = f[1]; ICE.push([f[0] + f[1], 0, hold]); }
  for (const o of c.npcs) { if (IN.o[o.y * c.w + o.x] !== o) continue; const t = IN.t[o.y * c.w + o.x]; if ((t === 2 ? stOf(o.x, o.y + 1) : stOf(o.x, o.y)) === 2) ICE.push([o.x + o.y, 1, o]); }
  for (const z of zoms) if (stOf(Math.floor(z.x), Math.floor(z.y)) === 2) ICE.push([Math.floor(z.x) + Math.floor(z.y), 2, z]);
  ICE.push([Math.floor(pl.x) + Math.floor(pl.y), 3, pl]);
  ICE.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const ord = c.ord, C = c.C, ds = c.ds, P = c.P, nd = c.w + c.h - 1; let ei = 0, pei = -1; PLO.use = PLO.on;
  while (ei < ICE.length && ICE[ei][0] < 0) ICE[ei++][0] = 0;
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let d = 0; d < nd; d++) {                        // 뒤에서 앞으로: 그 줄의 조각들, 그다음 그 줄에 선 것들
    for (let i = ds[d], i1 = ds[d + 1]; i < i1; i++) { const e = C[ord[i]]; if (!e) continue; const q = e.V[e.cur];
      if (ck === 1) { const X = fox + e.X, Y = foy + e.Y; if (X < cw && Y < chh && X + e.w > 0 && Y + e.h > 0) g.drawImage(P[q[0]][0], q[1], q[2], e.w, e.h, X, Y, e.w, e.h); }
      else { const X = Math.round(fox + e.X * ck), Y = Math.round(foy + e.Y * ck), X1 = Math.round(fox + (e.X + e.w) * ck), Y1 = Math.round(foy + (e.Y + e.h) * ck); if (X < cw && Y < chh && X1 > 0 && Y1 > 0) g.drawImage(P[q[0]][0], q[1], q[2], e.w, e.h, X, Y, X1 - X, Y1 - Y); } }
    if (ei < ICE.length && (ICE[ei][0] === d || d === nd - 1)) {
      while (ei < ICE.length && (ICE[ei][0] === d || d === nd - 1)) { const kind = ICE[ei][1], e = ICE[ei][2]; ei++; screen();
        if (kind === 0) { g.globalAlpha = 0.8; drawFur(e); g.globalAlpha = 1; } else if (kind === 1) { dimF = false; drawFur(e); } else if (kind === 2) drawZom(e); else { plDraw(); pei = ei; } }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  if (PLO.want) plFront(() => {                         // 주인공 줄보다 앞줄의 조각, 그리고 주인공보다 나중에 그려진 것들
    let any = false; const bx = PLO.bx, by = PLO.by, bw = PLO.bw, bh = PLO.bh, pd = Math.max(0, Math.min(nd - 1, Math.floor(pl.x) + Math.floor(pl.y)));
    for (let i = ds[pd + 1]; i < ord.length; i++) { const e = C[ord[i]]; if (!e) continue; const q = e.V[e.cur];
      if (ck === 1) { const X = fox + e.X, Y = foy + e.Y; if (X < bx + bw && Y < by + bh && X + e.w > bx && Y + e.h > by) { PMX.drawImage(P[q[0]][0], q[1], q[2], e.w, e.h, X - bx, Y - by, e.w, e.h); any = true; } }
      else { const X = Math.round(fox + e.X * ck), Y = Math.round(foy + e.Y * ck), X1 = Math.round(fox + (e.X + e.w) * ck), Y1 = Math.round(foy + (e.Y + e.h) * ck); if (X < bx + bw && Y < by + bh && X1 > bx && Y1 > by) { PMX.drawImage(P[q[0]][0], q[1], q[2], e.w, e.h, X - bx, Y - by, X1 - X, Y1 - Y); any = true; } } }
    for (let i = pei; i >= 0 && i < ICE.length; i++) { const kind = ICE[i][1], e = ICE[i][2], ex = kind === 2 ? e.x : e.x + 0.5, ey = kind === 2 ? e.y : e.y + 0.5; if (Math.abs(SX(ex, ey) * D + PAD - bw / 2) > bw / 2 + 3.2 * Z * D || Math.abs(SY(ex, ey) * D + PAD - bh / 2) > bh / 2 + 4.5 * Z * D) continue;   // 여기서는 좌표가 이미 작은 판 기준이다
      screen(); if (kind === 0) drawFur(e); else if (kind === 1) { dimF = false; drawFur(e); } else if (kind === 2) drawZom(e); any = true; }
    return any;
  });
  screen(); return true;
}
/* ---------- 주인공은 따로 ----------
   배경은 반 점씩 밀어 부드럽게 흘리는데, 주인공까지 같이 밀면 화면 한가운데서 주인공이 달달 떤다.
   그래서 주인공만 선명한 겹에 '안 밀고' 그린다. 앞에 있는 가구·나무·좀비에 가려지는 자리는 그 모양대로 지운다. */
const PLO = { on: !/[?&]plbuf=1/.test(location.search), use: false, want: false, live: false, s: null, X: 0, Y: 0, bx: 0, by: 0, bw: 0, bh: 0, mask: false };
const [PMC, PMX] = mkCan(192, 224);
function sprPost(s) {                                   // 색 다듬은 사본(그림마다 한 번)
  if (s.pc) return s.pc; const w = s.c.width, h = s.c.height, q = mkCan(w, h); q[1].drawImage(s.c, 0, 0); const im = q[1].getImageData(0, 0, w, h); quant(new Uint32Array(im.data.buffer), w, h, 0, 0); q[1].putImageData(im, 0, 0); return s.pc = q[0];
}
function plDraw() {                                     // 주인공 그릴 차례: 따로 그리는 중이면 자리만 적어 둔다
  const s = plSpr(); if (!PLO.use) { blit(s, pl.x, pl.y); return; }
  PLO.want = true; PLO.mask = false; PLO.s = s; PLO.X = Math.round(SX(pl.x, pl.y) * D); PLO.Y = Math.round(SY(pl.x, pl.y) * D);
  PLO.bw = Math.min(192, Math.round(s.c.width * SK) + 2); PLO.bh = Math.min(224, Math.round(s.c.height * SK) + 2); PLO.bx = PLO.X + PAD - Math.round(s.ox * SK) - 1; PLO.by = PLO.Y + PAD - Math.round(s.oy * SK) - 1;
}
function plFront(fn) {                                  // 주인공보다 앞에 그려진 것들을 주인공 크기의 작은 판에 다시 그린다(가릴 모양)
  if (!PLO.want) return; PMX.setTransform(1, 0, 0, 1, 0, 0); PMX.globalAlpha = 1; PMX.globalCompositeOperation = 'source-over'; PMX.clearRect(0, 0, PLO.bw, PLO.bh);
  const g0 = g, ox = OX, oy = OY, n1 = tags.length, n2 = bangs.length, n3 = bars.length, n4 = qmarks.length, n5 = SGQ.length; g = PMX; OX -= PLO.bx / D; OY -= PLO.by / D;
  try { PLO.mask = !!fn(); } finally { g = g0; OX = ox; OY = oy; tags.length = n1; bangs.length = n2; bars.length = n3; qmarks.length = n4; SGQ.length = n5; dimF = false; }
}
function plShow() {                                     // 선명한 겹에: 주인공을 화면 한가운데 제자리에, 가리는 모양은 배경과 같이 민 자리에서 지운다
  PLO.live = false; if (!PLO.want) return; PLO.want = false; PLO.live = true;
  const s = PLO.s, pc = sprPost(s), w = SK === 1 ? s.c.width : Math.round(s.c.width * SK), h = SK === 1 ? s.c.height : Math.round(s.c.height * SK);
  uFixed(); u.imageSmoothingEnabled = false; u.drawImage(pc, (PLO.X - Math.round(s.ox * SK)) / D, (PLO.Y - Math.round(s.oy * SK)) / D, w / D, h / D);
  if (PLL < 0.97) { u.globalCompositeOperation = 'source-atop'; u.fillStyle = 'rgba(10,14,28,' + ((1 - PLL) * 0.86).toFixed(3) + ')'; u.fillRect((PLO.X - Math.round(s.ox * SK)) / D - 1, (PLO.Y - Math.round(s.oy * SK)) / D - 1, w / D + 2, h / D + 2); u.globalCompositeOperation = 'source-over'; }   // 이 겹에는 아직 주인공뿐이라 주인공만 어두워진다
  if (PLO.mask) { u.globalCompositeOperation = 'destination-out'; u.drawImage(PMC, 0, 0, PLO.bw, PLO.bh, (PLO.bx - PAD) / D + FX, (PLO.by - PAD) / D + FY, PLO.bw / D, PLO.bh / D); u.globalCompositeOperation = 'source-over'; }
  u.imageSmoothingEnabled = true;
}
function drawIn() {
  Z += (zoomTo - Z) * 0.3; if (Math.abs(zoomTo - Z) < 0.08) Z = zoomTo;
  useSprites(Math.round(zoomTo * D)); SK = Z * D / sprZ; sprMs = 0; wcMs = 0; wcTick++; skyNow(); LQ.length = LE.length = 0; PWH = powerHere();   // 그림은 도착할 배율 것을 쓰고, 넘어가는 몇 장 동안만 늘려 그린다
  aimCam();
  screen(); g.fillStyle = '#262a31'; g.fillRect(-4, -4, W + 8, H + 8);
  const w = IN.w, h = IN.h; computeVis();
  let ok = false; if (IC.on) { try { ok = drawInCached(); } catch (er) { IC.on = false; g = G0; console.error(er); } }
  if (!ok) {                                            // 모아 둔 게 아직 없거나 안 되면 예전처럼 전부 그린다
    ground();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) floorTile(x, y, w);
    if (IN.safe) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) safeTile(x, y, w);
    drawTrail();
    g.fillStyle = 'rgba(20,26,34,.28)'; g.beginPath(); g.ellipse(pl.x, pl.y, 0.42, 0.42, 0, 0, 7); g.fill();
    screen();
    const pd = Math.floor(pl.x) + Math.floor(pl.y);
    PLO.use = PLO.want = false; for (let d = 0; d <= w + h - 2; d++) { inDiag(d); drawZomsAt(d); if (d === pd) plDraw(); }
  }
  if (target && target.o && !sheetOpen) {            // 고른 대상 위에 작은 표시
    const o = target.o, ax = Math.round(SX(o.x + 0.5, o.y + 0.5) * D), ay = Math.round((SY(o.x + 0.5, o.y + 0.5) - (o.h + 0.5) * HK * Z) * D) + (Math.floor(performance.now() / 300) % 2);
    g.setTransform(1, 0, 0, 1, PAD, PAD); g.fillStyle = '#1b1e24'; g.fillRect(ax - 4, ay - 1, 9, 3); g.fillRect(ax - 3, ay + 2, 7, 2); g.fillRect(ax - 1, ay + 4, 3, 2);
    g.fillStyle = '#f4f1ea'; g.fillRect(ax - 3, ay, 7, 2); g.fillRect(ax - 2, ay + 2, 5, 1); g.fillRect(ax - 1, ay + 3, 3, 1); g.fillRect(ax, ay + 4, 1, 1); screen();
  }
  let gr = g.createRadialGradient(W / 2, H * 0.56, Math.min(W, H) * 0.42, W / 2, H * 0.56, Math.max(W, H) * 0.85); gr.addColorStop(0, 'rgba(40,46,52,0)'); gr.addColorStop(1, 'rgba(40,46,52,.34)'); g.fillStyle = gr; g.fillRect(-4, -4, W + 8, H + 8);
  lmApply(true);
  sprWarm(); posterize();
  uFixed(); u.clearRect(0, 0, W, H); plShow(); uWorld();
  if (Z >= 12) {
    u.font = '600 11px Pretendard, sans-serif'; u.textAlign = 'center'; u.textBaseline = 'middle';
    for (const L of IN.labels) {
      if (!Math.max(stOf(L.x, L.y), stOf(L.x, L.y - 1), stOf(L.x, L.y + 1))) continue;
      const sx = SX(L.x + 0.5, L.y + 0.5), sy = SY(L.x + 0.5, L.y + 0.5) - 2.3 * HK * Z; if (sx < 30 || sx > W - 30 || sy < 70 || sy > H - 30) continue;
      const tw = u.measureText(L.n).width + 10; u.fillStyle = L.st === 'locked' ? 'rgba(34,38,43,.9)' : 'rgba(244,241,234,.94)'; u.fillRect(Math.round(sx - tw / 2), Math.round(sy - 8), Math.round(tw), 16);
      u.fillStyle = L.st === 'locked' ? '#f4f1ea' : '#22262b'; u.fillText(L.n, sx, sy + 0.5);
    }
  }
  if (busy > 0 && !busyKey) { if (PLO.live) uFixed(); busyMax = Math.max(busyMax, busy); u.fillStyle = 'rgba(34,38,43,.85)'; u.fillRect(W / 2 - 41, H * 0.56 - 1.9 * HK * Z - 34, 82, 8); u.fillStyle = '#f4f1ea'; u.fillRect(W / 2 - 40, H * 0.56 - 1.9 * HK * Z - 33, 80 * (1 - busy / busyMax), 6); if (PLO.live) uWorld(); } else if (!(busy > 0)) busyMax = 0;
  drawFx();
  drawStick();
}

/* ---------- 이야기: 기록, 일지, 폰 ----------
   컷신 대신 물건으로 전한다. 층마다 한 장씩 놓인 기록이 건물에서 벌어진 일을 이어 붙이고, 일지는 우리가 겪은 일을 저절로 적는다.
   NOTES: id → [제목, 본문, 층, 방 종류, 가구, 그 방의 몇 번째 가구]. 층이 null이면 다른 경로로 얻는다. */
const NOTES = {
  taxi: ['택시 운행 메모', '3/1 21:40 정왕역 → 시화병원. 손님이 뒷자리에서 계속 기침함.\n3/1 22:15 병원 응급실 앞. 줄이 주차장까지 서 있음. 내려 주고 바로 뺌.\n3/2 00:30 콜이 하나도 안 잡힘. 라디오에서는 집에 있으라는 말만 함.\n기름 넣어야 하는데 주유소에 사람이 없음. 정전되면 주유기도 안 돈다던데.', 'x', '', '', 0],
  kidvan: ['어린이집 차량 운행 기록', '3/2 08:10 햇님반 6명 승차.\n원장님이 오늘은 등원시키지 말라고 전화함. 이미 태웠다고 하니 역 대합실로 가라고 함.\n08:40 큰길이 막혀서 애들 데리고 걸어감. 차는 여기 둠.\n열쇠는 선생님이 가지고 감.', 'x', '', '', 0],
  patrol: ['순찰 일지', '3/1 23:10 정왕역 광장 집단 폭행 신고. 출동.\n23:40 가해자가 말을 안 들음. 물린 사람 2명.\n3/2 01:00 지구대 복귀. 장비 보관함 열어 둠. 필요한 사람은 가져가라고 문에 써 붙임.\n02:20 큰길 몇 군데를 차로 막음. 걸어서는 지나갈 수 있음.', 'x', '', '', 0],
  amb: ['구급 활동 일지', '3/1 환자 11명 이송. 전부 고열, 기침, 물린 자국.\n물리고 반나절이면 열이 남. 하루면 말을 못 알아들음.\n해열제를 먹이면 조금 늦춰짐. 낫지는 않음.\n3/2 병원이 문을 닫음. 선별진료소 천막에 약 상자를 두고 옴.', 'x', '', '', 0],
  bus: ['버스 기사 메모', '손님이 차 안에서 쓰러짐. 119가 안 받음.\n다들 내려서 걸어감. 짐을 두고 간 사람이 많음.\n시동 끄고 문 열어 둠. 찾으러 오면 가져가세요.', 'x', '', '', 0],
  truck: ['배송 메모', '정왕 철물: 말통 20개, 호스 10롤 납품 완료.\n시화 공구상사: 수동 펌프 5대 납품 완료.\n오동 편의점: 폭죽 2박스 납품 완료. (여름 물량을 벌써 받는다고 함)\n\n다음 배송지는 못 감. 길이 막힘.', 'x', '', '', 0],
  rider: ['배달 앱 화면', '마지막 주문 3/1 23:52\n치킨 1, 콜라 1.25L\n요청 사항: "문 앞에 두고 벨 누르지 마세요. 밖에 이상한 사람 있어요."\n\n상태: 배달 중', 'x', '', '', 0],
  post: ['선호의 포스트잇', '"랩에서 며칠 못 올라갈 듯. 냉장고 내 칸 건드리지 마라 ㅡㅡ\n급하면 5층 루멘바이오로 와. — 유사뿐"\n\n3월 1일에 쓴 거다.', 9, 'home', 'desk', 0],
  ra: ['9층 공지', '3/1 밤 10시부터 7층 아래로 내려가지 마세요.\n6층부터는 외부인도 드나드는 층입니다. 어제 스포츠플라자에서 누가 쓰러졌대요.\n물은 다목적실 정수기 쓰시고요.\n\n9층 층장', 9, 'lounge', 'counter', 0],
  share: ['냉장고에 붙은 종이', '먹을 거 여기 모아서 같이 나눠 먹어요!\n\n(다른 글씨) 누가 다 가져감\n(또 다른 글씨) 812호가 들고 가는 거 봄', 8, 'lounge', 'fridge', 0],
  bar: ['7층 회의록', '안건: 계단 막을지 말지\n찬성 11 / 반대 4\n\n- 밑에서 누가 올라오려고 하면? → 결론 못 냄\n- 책상이랑 캐비닛은 705, 706호에서 뺌', 7, 'study', 'sdesk', 0],
  kara: ['코인노래방 예약 장부', '3/1 19:00 3번방 4명. 한 명 계속 기침함. 마스크 써 달라니까 짜증 냄\n3/1 21:40 3번방 한 명이 안 나옴. 문 잠겨 있음\n3/1 22:10 사감실 전화함. 안 받음', 6, 'kara', 'counter', 0],
  lab: ['선호의 실험 노트', '보건소에서 넘어온 검체 40개. 키트가 전부 두 줄 뜬다. 불량인 줄 알고 세 번 다시 함.\n\n검체를 에탄올로 불활화해서 농축하면 항체 반응이 남음. 5개면 1인분.\n낫는 건 아니고 가라앉히는 정도.\n손소독제로도 됨. 방금 내 팔에 놔 봤는데 열이 좀 내림.\n\n검체를 다 써서 더는 못 만듦.', 5, 'lab', 'desk', 4],
  board: ['화이트보드 옮겨 적은 것', '1. 옥상: 헬기 기다리기. 18층 사람들이 올라가 있음\n2. 지하 식당: 대기소로 쓰던 곳. 가지 말 것\n3. 정왕역: 4호선 열차 한 대 서 있음. 그냥은 안 움직임. 기관사 열쇠, 전기, 선로 필요\n\n3번에 동그라미가 쳐져 있다.', 4, 'seminar', 'counter', 0],
  drone: ['드론 촬영 메모', '배터리 한 팩으로 정왕역 왕복 가능.\n역 광장에 사람 많음. 근데 움직임이 이상함.\n승강장에 열차 있음. 문 열려 있음.\n\n두 번째 비행에서 드론이 역 광장 쪽에 떨어짐.', 3, 'startup', 'lshelf', 0],
  cast: ['방송 원고', '"생활관생은 호실에서 대기해 주십시오. 곧 버스가 도착할 예정입니다."\n\n(뒷장에 연필로)\n버스는 안 온다고 함. 그래도 그렇게 읽으라고 해서 읽음.\n두 번째 방송은 안 하기로 함.', 2, 'study', 'sdesk', 0],
  warden: ['사감 일지', '3/2 06:10 로비에서 학생 둘 쓰러짐. 건강지원실로 옮김\n3/2 07:30 건강지원실 문 밖에서 잠금\n3/2 08:05 현관 셔터 내림. 안에 있는 사람이 못 나가게 하라는 지시였음\n3/2 08:20 마스터키는 보관함에 둠. 필요한 사람은 쓰세요', 1, 'office', 'desk', 0],
  fever: ['발열 학생 명단', '3/1 20:15 902호 38.9\n3/1 21:00 1104호 39.4\n3/1 23:30 912호 선호 38.2 ("연구소에서 잔다고 함")\n3/2 05:50 (이후 기록 없음)', 1, 'health', 'desk', 0],
  roof: ['리셉션홀에 남은 쪽지', '방역 헬기가 온다는 방송을 들었다는 사람이 있어서 여기서 기다리는 중.\n창가에 의자 놓고 돌아가면서 하늘 보고 있음.\n\n물은 탕비실에 있는 게 전부임. 이틀이면 떨어질 것 같음.', 18, 'recep', 'counter', 0],
  mess: ['영양사 메모', '3/2 조식 320인분 준비했는데 배식 전에 격리 통보.\n식당을 임시 대기소로 쓴다고 함. 열 나는 학생들이 계속 내려옴.\n문은 밖에서 잠근다고 해서 나는 주방 뒷문으로 나감.\n\n창고에 쌀이랑 김 남아 있음.', 0, 'mess', 'counter', 0],
  stlog: ['역 운행 일지', '3/2 05:40 4호선 상행 첫차, 정왕역 정차 중 관제에서 대기 지시\n3/2 06:15 전차선 단전. 비상발전기 돌리면 한 편성은 움직임\n3/2 06:30 발전기에 경유 없음. 지난달에 신청했는데 안 옴\n3/2 07:00 기관사가 열쇠 맡기고 화장실 갔는데 안 돌아옴. 열쇠는 열쇠함에 넣어 둠', 'st1', 'soffice', 'desk', 0],
  gas: ['주유소 알바 메모', '사장님 연락 안 됨. 경유 말통 하나는 보관함에 넣어 둠.\n휘발유는 정전되면 펌프가 안 돌아서 못 뽑음.\n저 이제 집에 갑니다. 시급은 계좌로 주세요.', 'gs', 'gasr', 'counter', 0],
  pol: ['지구대 근무 일지', '02:10 정왕시장 앞 소란 신고 3건\n02:40 출동 인원 복귀 안 함\n03:30 무전 응답 없음\n\n장비 보관함은 열어 둠. 필요한 사람 쓰세요.', 'pol', 'police', 'desk', 0],
  cvn: ['편의점 인수인계', '폐기 시간 지난 삼각김밥은 드셔도 됩니다.\n밤에 누가 문을 계속 두드려서 잠가 놨어요. 열어 주지 마세요.\n도시락 발주는 안 넣었습니다. 배송 기사님이 연락이 안 돼요.', 'cv', 'cvs', 'register', 0],
  phn: ['의원 접수대 메모', '오늘 발열 환자만 40명 넘음. 해열제 떨어짐.\n원장님이 보건소에 전화했는데 계속 통화 중.\n\n(뒷면) 약품장 열쇠 안 잠갔어요. 필요한 분 가져가세요.', 'ph', 'clinic', 'register', 0],
  r1: ['찢어진 전단', '[시흥시] 임시 대피 열차 운행 안내\n4호선 정왕역 상행 승강장, 3월 2일 06시부터.\n차량은 통제 중입니다. 걸어서 이동하십시오.\n\n(매직으로) 차 다 막힘. 큰길 따라 걸어가는 게 제일 빠름', null],
  r2: ['캐리어 이름표 뒷면', '엄마, 나 역으로 가. 폰이 꺼져서 여기 적어 둠.\n앞에 가는 아저씨가 바닥에 스프레이로 화살표 그리면서 가고 있어.\n주황색 보이면 그게 맞는 길이래.\n\n캐리어는 바퀴 소리 때문에 여기 두고 감.', null],
  r3: ['영수증 뒷면', '생수 2, 삼각김밥 3, 건전지.\n\n(볼펜으로) 골목으로 질러가다가 큰일 날 뻔함.\n파란 표지판 있는 큰길로만 갈 것. 돌아가도 그게 빠름.', null],
  r4: ['어린이집 알림장', '학부모님께.\n정왕역 광장에서 기다리겠습니다. 못 만나면 역무실에 메모 남겨 주세요.\n아이들 물이랑 간식은 제가 챙겼습니다.\n\n해님반 담임', null],
  r5: ['택배 송장', '받는 곳: 정왕역 역무실\n내용물: 비상발전기용 경유 20L\n배송 상태: 지연\n\n(뒤에) 기사님이 못 온다고 함. 급하면 근처 주유소에서 말통으로 받아 가라고 함.', null],
  r6: ['빈 스프레이 통에 감긴 테이프', '화살표 그리던 사람입니다.\n페인트가 여기서 떨어졌습니다. 죄송합니다.\n여기부터는 파란 표지판이랑 고가 선로를 보고 가면 됩니다. 역은 선로 바로 밑이에요.\n\n다들 무사히 타세요.', null],
  sd: ['드론 메모리 카드', '마지막 영상.\n역 광장. 사람들이 서 있는데 아무도 안 움직인다.\n대합실 유리문 안쪽에서 역무원 조끼 입은 사람이 계속 문에 부딪힌다.\n승강장에 열차. 불은 꺼져 있음.\n\n영상은 광장 가로등에 부딪히면서 끝난다.', null],
  h812: ['812호 문 안쪽 메모', '8층 냉장고에 있던 거 내가 다 가져온 거 맞음. 미안.\n다 같이 나눠 먹으면 사흘이면 끝나서 그랬음.\n문은 안 열 거임. 마스터키 있는 사람이 열고 들어오면 가져가도 됨.', null],
  doyun: ['선호의 휴대폰', '잠금화면에 안 보내진 메시지가 떠 있다.\n\n"야 너네 내려오지 마. 꼭 내려와야 되면 계단으로만 와.\n1층 사감실 열쇠 보관함에 마스터키 있음. 현관 셔터 그걸로 열려.\n냉장고 내 칸에 있는 거 그냥 너네 먹어라."', null],
};
GNOTE.forEach((n, i) => { NOTES['g' + (i + 1)] = n; });
for (const id in NOTES) ITEMS['n:' + id] = { id: 'n:' + id, n: NOTES[id][0], c: '기록', w: 0, d: NOTES[id][1] };
const FLAVOR = {
  8: '8층. 복도에 캐리어가 넘어져 있다. 짐 싸다 만 것 같다.', 7: '7층. 바닥에 가구 끈 자국이 계단 쪽으로 나 있다.', 6: '6층. 러닝머신 한 대가 켜진 채 돌아가고 있다.',
  5: '5층. 복도 안쪽 연구소에 불이 켜져 있다.', 4: '4층. 세미나실 화이트보드에 누가 뭘 잔뜩 적어 놨다.', 3: '3층. 창가에 드론 충전기만 있고 드론은 없다.',
  2: '2층. 방송실 문이 열려 있다. 마이크가 켜져 있다.', 1: '1층 로비. 현관 셔터가 내려와 있다.', 0: '지하. 밥 냄새가 아직 난다. 발소리가 많다.',
  st1: '정왕역 대합실. 개찰구가 전부 열려 있다. 전광판은 꺼졌다.', st2: '승강장. 열차가 문을 연 채 서 있다.', gs: '주유소 사무실. 계산대 위 라디오에서 잡음만 난다.', pol: '지구대. 무전기에서 잡음이 난다.', cv: '편의점. 문에 달린 종이 딸랑거렸다.', ph: '의원. 대기실 번호표 기계가 아직 켜져 있다.', mt: '마트. 카트가 통로에 아무렇게나 서 있다.',
  18: '18층. 리셉션홀 의자들이 전부 창 쪽으로 돌려져 있다.', 10: '10층. 9층이랑 똑같이 생겼는데 문이 다 열려 있다.', w: '여학우 생활관 층. 복도 불이 절반만 켜져 있다.',
};
function logAdd(t) { S.log.push([gameDay, Math.floor(gameMin), t]); if (S.log.length > 120) S.log.shift(); }
function scanInv() {                                    // 가방에 새로 들어온 것 가운데 이야기와 얽힌 것을 챙긴다
  for (const id of S.inv) {
    if (id.slice(0, 2) === 'n:' && !S.notes[id.slice(2)]) { const k = id.slice(2); S.notes[k] = 1; logAdd('기록을 주웠다: ' + NOTES[k][0]); readNote(k); }
    if (id === 'pistol' && !S.fl.gun) { S.fl.gun = 1; logAdd('지구대 보관함에서 권총을 챙겼다.'); }
    if (id === 'masterkey' && !S.fl.key) { S.fl.key = 1; logAdd('마스터키 획득. 잠긴 문이랑 현관 셔터가 열린다.'); }
  }
}
/* ---------- 장면 그림 ----------
   이야기 카드, 처음 화면, 폰 배경에 쓰는 120×80 도트 그림. 사람은 게임 스프라이트를 그대로 쓴다. */
const mkPal = p => ({ pants: hex(p[0]), shoe: hex(p[1]), jacket: hex(p[2]), sleeve: hex(p[3]), skin: hex(p[4]), hood: hex(p[5]), pack: hex('#3b4034'), hair: hex(p[6]), mask: hex(p[7]), eye: hex('#2a2420'), rib: hex(shade(p[2], 0.8)) });
/* 912호 넷: 이름과 기본 차림 [머리, 머리색, 과잠, 바지]. 한 명을 고르면 나머지 셋이 룸메이트로 나온다 */
const PPL = [['방찬우', 0, 0, 0, 0, '#e2b895'], ['윤원규', 0, 1, 2, 2, '#e6bc9a'], ['신영준', 3, 0, 5, 1, '#e0b48e'], ['최재우', 0, 0, 3, 3, '#e2b895']];
const pplPal = q => [mkPal([PCOL[q[4]], '#e9e6df', JCOL[q[3]], '#e6decd', q[5], '#8d9299', HCOL[q[2]], '#f3f4f2']), q[1]];
const MATES = new Proxy([], { get(t, k) { if (k === 'length') return 3; const i = +k; if (isNaN(i)) return undefined; const me = S.ch && S.ch.pi != null ? S.ch.pi : 0, L = PPL.filter((q, j) => j !== me); return pplPal(L[i % L.length]); } });
const SCN = {
  tower(R, T) {
    R(0, 0, 120, 80, '#cfe0e6'); R(0, 44, 120, 20, '#dfe6dc'); R(96, 10, 9, 9, '#f6e7a8'); R(0, 62, 120, 18, '#b9b39f'); R(0, 70, 120, 10, '#8d8f8c'); for (let i = 0; i < 8; i++) R(4 + i * 16, 74, 8, 1, '#e9e6df');
    R(6, 38, 30, 26, '#c9c1ae'); R(6, 36, 30, 2, '#9a927e'); for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) R(9 + c * 5, 41 + r * 5, 3, 3, '#7f93a6');
    R(86, 46, 28, 18, '#bfc5c2'); R(86, 44, 28, 2, '#8d9590'); for (let c = 0; c < 4; c++) R(89 + c * 6, 50, 4, 4, '#7f93a6');
    R(44, 6, 30, 58, '#ddd7c7'); R(70, 6, 8, 58, '#b9b2a0'); R(42, 4, 38, 3, '#8a8474');
    for (let r = 0; r < 13; r++) for (let c = 0; c < 5; c++) R(46 + c * 5, 10 + r * 4, 3, 2, (r * 7 + c * 3) % 11 === 0 ? '#f2d98a' : '#6f8296');
    R(54, 56, 10, 8, '#5a6068'); R(50, 54, 18, 2, '#c8473c');
    for (const [a, b] of [[38, 58], [80, 58], [22, 60], [104, 60]]) { R(a + 2, b + 4, 2, 4, '#6a4628'); R(a, b - 2, 6, 6, '#6f9a62'); R(a + 1, b - 4, 4, 3, '#86ad74'); }
  },
  tv(R, T) {
    R(0, 0, 120, 80, '#d9d4c6'); R(0, 64, 120, 16, '#b9a88c'); R(20, 10, 80, 50, '#22262b'); R(23, 13, 74, 44, '#3d5a78'); R(23, 13, 74, 6, '#2f4a66');
    R(55, 23, 10, 10, '#e6bc9a'); R(54, 21, 12, 4, '#2a211c'); R(49, 33, 22, 16, '#2b2f3a'); R(58, 33, 4, 6, '#f4f1e8'); R(82, 21, 12, 7, '#c8473c'); T('LIVE', 88, 24.5, '#fff', 4, 'center');
    R(23, 49, 74, 8, '#c8473c'); R(23, 49, 14, 8, '#f4f1e8'); T('속보', 30, 53, '#c8473c', 5, 'center'); T('변이 바이러스, 수도권 확산', 40, 53, '#fff', 4.6);
    R(52, 60, 16, 3, '#22262b'); R(38, 63, 44, 2, '#5e3d24'); R(34, 65, 52, 6, '#8a6a4a');
  },
  ward(R, T, who) {
    R(0, 0, 120, 80, '#c4cdcb'); R(0, 54, 120, 26, '#a3aaa6'); R(0, 52, 120, 2, '#8d9590'); R(86, 8, 22, 26, '#dfeaf2'); R(96, 8, 2, 26, '#c4cdcb'); R(86, 20, 22, 2, '#c4cdcb');
    R(10, 44, 46, 3, '#7b828a'); R(10, 47, 2, 14, '#7b828a'); R(54, 47, 2, 14, '#7b828a'); R(12, 38, 42, 7, '#f4f1e8'); R(12, 35, 10, 5, '#e4e0d4'); R(30, 40, 26, 12, '#dfeaf2'); R(44, 48, 14, 10, '#dfeaf2');
    R(64, 16, 1, 46, '#7b828a'); R(60, 62, 9, 1, '#7b828a'); R(61, 16, 7, 10, '#eef3f6'); R(62, 20, 5, 5, '#e9b7a0');
    for (const [a, b, w] of [[38, 60, 6], [47, 64, 4], [58, 68, 8], [70, 66, 3]]) R(a, b, w, 2, '#8f3524');
    who('z', 92, 72, Math.PI * 0.75, 12);
  },
  chat(R, T) {
    R(0, 0, 120, 80, '#c9d6e2'); R(0, 0, 120, 11, '#aebdcc'); T('912호 (4)', 6, 5.5, '#22262b', 5); T('09:02', 114, 5.5, '#4a5560', 4.2, 'right');
    const B = (l, y, t, w) => { R(l ? 8 : 112 - w, y, w, 10, l ? '#f4f1e8' : '#f2d54a'); T(t, l ? 11 : 115 - w, y + 5, '#22262b', 5); };
    B(1, 15, '오전 수업 휴강이래', 52); B(0, 27, '개꿀', 20); B(1, 39, '개꿀ㅋㅋㅋ', 32); B(0, 51, '개꿀', 20); R(34, 67, 52, 1, '#9aa9b8'); T('09:12 이후 대화 없음', 60, 73, '#5a6876', 4.4, 'center');
  },
  room(R, T, who, ico) {
    R(0, 0, 120, 80, '#d9d4c6'); R(0, 50, 120, 30, '#b9a88c'); R(0, 48, 120, 2, '#9a8a70'); R(50, 10, 20, 38, '#8a6a4a'); R(52, 12, 16, 34, '#9a7a58'); R(65, 28, 2, 3, '#e2b93b'); R(54, 4, 12, 5, '#f4f1e8'); T('912', 60, 6.5, '#22262b', 4, 'center');
    R(4, 22, 30, 4, '#8a6a4a'); R(4, 26, 2, 24, '#8a6a4a'); R(32, 26, 2, 24, '#8a6a4a'); R(6, 36, 26, 5, '#7f93a6'); R(86, 22, 30, 4, '#8a6a4a'); R(86, 26, 2, 24, '#8a6a4a'); R(114, 26, 2, 24, '#8a6a4a'); R(88, 36, 26, 5, '#b9772e');
    who('m0', 20, 68, Math.PI * 0.3, 11); who('m1', 44, 69, Math.PI * 0.45, 11); who('me', 72, 70, Math.PI * 0.5, 11); who('m2', 98, 68, Math.PI * 0.7, 11);
    R(34, 70, 52, 3, '#70492a'); for (let i = 0; i < 4; i++) ico('water5', 34 + i * 6, 56, 0.75); ico('cupramen', 60, 58, 0.75); ico('cupramen', 67, 58, 0.75); ico('rice', 75, 59, 0.75);
  },
  bunk(R, T, who, ico) {
    R(0, 0, 120, 80, '#d9d4c6'); R(0, 62, 120, 18, '#b9a88c'); R(14, 8, 4, 56, '#8a6a4a'); R(98, 8, 4, 56, '#8a6a4a'); R(14, 24, 88, 4, '#8a6a4a'); R(14, 50, 88, 4, '#8a6a4a');
    R(18, 18, 80, 6, '#e4e0d4'); R(20, 14, 16, 5, '#f4f1e8'); R(18, 44, 80, 6, '#e4e0d4'); R(20, 40, 16, 5, '#f4f1e8'); R(44, 38, 40, 8, '#6f8296'); R(40, 42, 8, 4, '#6f8296'); R(80, 41, 10, 5, '#5f7286');
    R(60, 28, 30, 7, '#f2e36a'); T('유사뿐', 75, 31.5, '#22262b', 4.4, 'center'); ico('phone', 50, 26, 1); R(62, 26, 7, 7, '#d23c2e'); T('1', 65.5, 29.7, '#fff', 5, 'center');
    R(22, 66, 12, 4, '#2b2f36'); R(36, 67, 10, 3, '#2b2f36');
  },
  door(R, T, who) {
    R(0, 0, 120, 80, '#bdb8aa'); R(0, 60, 120, 20, '#9a9484'); R(40, 6, 40, 56, '#5a5448'); R(44, 10, 32, 52, '#f4ecd0'); R(44, 10, 14, 52, '#8a6a4a'); R(55, 36, 2, 4, '#e2b93b');
    for (let i = 0; i < 9; i++) R(58 - i * 2, 62 + i * 2, 18 + i * 5, 2, '#e9e0c0'); R(84, 22, 12, 8, '#f4f1e8'); T('912', 90, 26, '#22262b', 4, 'center');
    who('me', 66, 74, -Math.PI * 0.6, 12);
  },
  shutter(R, T, who) {
    R(0, 0, 120, 80, '#c4cdcb'); R(0, 58, 120, 22, '#a8a294'); R(56, 6, 58, 54, '#5a6068'); R(60, 10, 50, 50, '#dfeaf2'); for (let i = 0; i < 6; i++) R(60, 10 + i * 4, 50, 3, i % 2 ? '#8d9299' : '#a3a8ad'); R(60, 34, 50, 2, '#6b7078'); R(84, 36, 2, 24, '#8d9590');
    R(4, 14, 30, 4, '#8a8474'); T('TIP 로비', 19, 10, '#22262b', 4.4, 'center');
    who('z', 14, 70, Math.PI * 0.05, 10); who('z', 28, 74, 0, 10); who('z', 6, 76, Math.PI * 0.1, 10); who('me', 86, 72, Math.PI, 11);
  },
  street(R, T) {
    R(0, 0, 120, 80, '#cfe0e6'); R(0, 30, 120, 14, '#c9c1ae'); for (let c = 0; c < 9; c++) R(6 + c * 13, 34, 6, 5, '#7f93a6'); R(0, 44, 120, 6, '#b9b39f'); R(0, 50, 120, 30, '#8d8f8c'); for (let i = 0; i < 7; i++) R(2 + i * 18, 64, 10, 1, '#e9e6df');
    R(40, 60, 30, 5, '#c8473c'); R(36, 58, 10, 10, '#2b2f36'); R(39, 61, 4, 4, '#7b828a'); R(66, 58, 10, 10, '#2b2f36'); R(69, 61, 4, 4, '#7b828a'); R(50, 52, 14, 8, '#f4f1e8'); R(52, 54, 10, 1, '#c8473c'); R(72, 56, 6, 2, '#2b2f36');
    R(80, 54, 4, 3, '#dfe6ea'); R(86, 51, 5, 4, '#e9eef0'); R(93, 47, 6, 5, '#f1f4f5');
    R(100, 22, 2, 28, '#7b828a'); R(92, 16, 18, 8, '#2f6fb0'); T('정왕역 →', 101, 20, '#fff', 4, 'center');
  },
  board(R, T) {
    R(0, 0, 120, 80, '#d9d4c6'); R(8, 8, 104, 58, '#8d9299'); R(10, 10, 100, 54, '#f7f6f1'); R(40, 66, 40, 3, '#8d9299'); R(46, 64, 8, 2, '#2f6fb0'); R(58, 64, 8, 2, '#c8473c');
    T('1. 옥상', 16, 20, '#2f6fb0', 5.4); T('2. 지하 식당', 16, 30, '#2f6fb0', 5.4); R(14, 30, 34, 1, '#c8473c'); T('3. 정왕역', 16, 40, '#c8473c', 6);
    R(62, 30, 40, 16, '#22262b'); R(63, 31, 38, 14, '#f7f6f1'); for (let i = 0; i < 4; i++) R(66 + i * 9, 34, 6, 5, '#22262b'); R(62, 41, 40, 1, '#2f6fb0'); R(68, 47, 5, 3, '#22262b'); R(90, 47, 5, 3, '#22262b'); R(56, 51, 52, 1, '#22262b');
    T('열차 1대 서 있음', 82, 57, '#c8473c', 4.6, 'center');
  },
  sign(R, T, who) {
    R(0, 0, 120, 80, '#cfe0e6'); R(0, 34, 120, 8, '#b9c7c0'); R(0, 42, 120, 38, '#8d8f8c'); for (let i = 0; i < 6; i++) R(56 + i * 1 - i * 3, 44 + i * 6, 4 + i * 2, 3, '#e9e6df');
    R(0, 42, 26, 38, '#b9b39f'); R(94, 42, 26, 38, '#b9b39f'); R(4, 14, 22, 28, '#c9c1ae'); R(96, 20, 20, 22, '#bfc5c2'); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R(7 + c * 6, 18 + r * 7, 4, 4, '#7f93a6');
    R(84, 8, 2, 40, '#7b828a'); R(62, 6, 46, 14, '#2f6fb0'); R(63, 7, 44, 12, '#3a7fc4'); T('정왕역 1.8km', 85, 13, '#fff', 5, 'center');
    R(30, 60, 10, 2, '#e0802c'); R(38, 58, 2, 6, '#e0802c'); R(40, 60, 2, 2, '#e0802c');
    who('me', 54, 76, -Math.PI * 0.5, 9);
  },
  gen(R, T, who) {
    R(0, 0, 120, 80, '#c4cdcb'); R(0, 58, 120, 22, '#a3aaa6'); R(70, 30, 36, 26, '#e2b93b'); R(70, 30, 36, 4, '#c79a2a'); R(74, 38, 12, 10, '#22262b'); R(90, 38, 12, 3, '#22262b'); R(90, 44, 12, 3, '#22262b'); R(72, 56, 6, 4, '#2b2f36'); R(98, 56, 6, 4, '#2b2f36'); R(100, 22, 3, 8, '#5f666e');
    R(104, 16, 5, 4, '#dfe6ea'); R(108, 10, 7, 5, '#eef3f6'); for (const [a, b, h] of [[62, 34, 10], [58, 30, 18], [54, 26, 26]]) R(a, b, 1, h, '#c8473c');
    who('z', 12, 70, 0, 10); who('z', 24, 74, 0, 10); who('z', 36, 70, 0, 10); who('z', 4, 76, 0, 10);
  },
  train(R, T, who) {
    R(0, 0, 120, 80, '#c4cdcb'); R(0, 4, 120, 6, '#8d9590'); R(0, 18, 120, 38, '#e9eaec'); R(0, 18, 120, 3, '#cfd4d8'); R(0, 46, 120, 4, '#35a8d8'); for (let i = 0; i < 4; i++) { R(6 + i * 30, 24, 16, 14, '#f2e7b8'); R(6 + i * 30, 24, 16, 1, '#8d9299'); }
    R(24, 22, 5, 32, '#cfd4d8'); R(84, 22, 5, 32, '#cfd4d8'); R(0, 56, 120, 3, '#2b2f36'); R(0, 59, 120, 21, '#a8a294'); R(0, 61, 120, 2, '#e2b93b'); T('4호선 · 당고개행', 60, 12, '#22262b', 4.4, 'center');
  },
  line(R, T) {
    R(0, 0, 120, 80, '#f1eee4'); R(10, 38, 72, 3, '#35a8d8'); R(82, 38, 28, 3, '#3cb44a');
    const st = (a, t, on, big) => { R(a - 3, 36, 7, 7, '#22262b'); R(a - 2, 37, 5, 5, on ? '#c8473c' : '#f4f1e8'); T(t, a, big ? 28 : 51, '#22262b', 5, 'center'); };
    st(14, '정왕', 1, 1); st(34, '신길온천', 0, 0); T('···', 56, 33, '#5a6068', 6, 'center'); st(82, '사당', 0, 1); st(108, '신림', 0, 0);
    T('4호선', 40, 20, '#35a8d8', 4.6, 'center'); T('2호선', 96, 20, '#3cb44a', 4.6, 'center'); T('환승', 82, 58, '#5a6068', 4.2, 'center');
  },
  rail(R, T) {
    R(0, 0, 120, 80, '#e6d9c4'); R(0, 0, 120, 26, '#d9c2a0'); R(54, 14, 12, 12, '#f2d98a'); R(0, 40, 120, 40, '#a8a294');
    for (let i = 0; i < 10; i++) { const y = 42 + i * 4, w = 6 + i * 7; R(60 - w / 2, y, w, 2, '#70492a'); } for (let i = 0; i < 40; i++) { R(58 - i * 0.9, 40 + i, 1, 1, '#5f666e'); R(61 + i * 0.9, 40 + i, 1, 1, '#5f666e'); }
    R(0, 32, 30, 8, '#bfb6a0'); R(86, 30, 34, 10, '#c9c1ae');
  },
  car(R, T, who, ico, arg) {
    R(0, 0, 120, 80, '#e4e6e3'); R(0, 6, 120, 2, '#8d9299'); for (let i = 0; i < 8; i++) { R(8 + i * 15, 8, 1, 8, '#8d9299'); R(6 + i * 15, 16, 5, 4, '#f4f1e8'); R(7 + i * 15, 17, 3, 2, '#e4e6e3'); }
    R(8, 20, 46, 20, '#f2e7b8'); R(66, 20, 46, 20, '#f2e7b8'); R(0, 48, 120, 10, '#35a8d8'); R(0, 58, 120, 4, '#2a88b0'); R(0, 62, 120, 18, '#b9b39f');
    const q = arg || {}; if (q.teacher) { who('n:teacher', 22, 60, Math.PI * 0.5, 10); for (let i = 0; i < 4; i++) who(i % 2 ? 'm0' : 'm1', 32 + i * 6, 61, Math.PI * 0.5, 6); }
    if (q.seoyeon) who('n:seoyeon', 74, 60, Math.PI * 0.5, 10); if (q.park) { who('n:park', 96, 62, Math.PI * 0.5, 10); who('m1', 106, 62, Math.PI * 0.5, 10); }
    who('me', 60, 76, -Math.PI * 0.5, 11);
  },
};
function scene(cv, k, arg) {
  const dpr = Math.min(3, Math.ceil(window.devicePixelRatio || 1)), sc = 3 * dpr; cv.width = 120 * sc; cv.height = 80 * sc; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.setTransform(sc, 0, 0, sc, 0, 0);
  const R = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  const T = (t, a, b, c, px, al) => { x.fillStyle = c; x.font = '700 ' + px + 'px Pretendard, "Apple SD Gothic Neo", sans-serif'; x.textAlign = al || 'left'; x.textBaseline = 'middle'; x.fillText(t, a, b); };
  const who = (kd, a, b, phi, zb) => { let s; const keep = [CN, HAIRN];
    if (kd === 'me') s = renderChar(zb, phi, 0, 0); else if (kd === 'z') s = renderChar(zb, phi, 0.9, 0, 1); else { if (kd[0] === 'm') { CN = MATES[+kd[1]][0]; HAIRN = MATES[+kd[1]][1]; } else { const N = NPCS[kd.slice(2)]; CN = N.C; HAIRN = N.hair; } s = renderChar(zb, phi, 0, 0, 2, '', 'scn'); }
    CN = keep[0]; HAIRN = keep[1]; R(a - zb * 0.42, b - 1, zb * 0.84, 2, 'rgba(34,38,43,.22)'); x.drawImage(s.c, Math.round(a - s.ox), Math.round(b - s.oy)); };
  const ico = (id, a, b, z) => { const c = document.createElement('canvas'); c.width = c.height = 16; const cx = c.getContext('2d'), im = cx.createImageData(16, 16); im.data.set(iconPx(id)); cx.putImageData(im, 0, 0); x.drawImage(c, a, b, 16 * (z || 1), 16 * (z || 1)); };
  try { SCN[k](R, T, who, ico, arg); } catch (e) { R(0, 0, 120, 80, '#d9d4c6'); }
}
/* 기록 종이: 종류마다 다르게 생겼다 */
const NKIND = { post: 'postit', ra: 'notice', share: 'memo', bar: 'ruled', kara: 'ledger', lab: 'ruled', board: 'ruled', drone: 'memo', cast: 'notice', warden: 'ledger', fever: 'ledger', roof: 'memo', mess: 'memo', stlog: 'ledger', gas: 'memo', pol: 'ledger', cvn: 'memo', phn: 'memo', r1: 'flyer', r2: 'tag', r3: 'receipt', r4: 'notice', r5: 'receipt', r6: 'tape', sd: 'screen', h812: 'memo', doyun: 'screen' };
const NKN = { postit: '포스트잇', notice: '안내문', memo: '쪽지', ruled: '노트', ledger: '장부', flyer: '전단', receipt: '영수증', tag: '이름표', tape: '테이프', screen: '화면' };
function noteBody(el, txt) {                            // (연필로) 같은 말은 작은 딱지로, 나머지는 줄 그대로
  el.textContent = '';
  for (const ln of txt.split('\n')) {
    const p = document.createElement('p'); if (!ln) { p.className = 'gap'; el.appendChild(p); continue; }
    const m = ln.match(/^\(([^)]+)\)\s*(.*)$/); if (m) { const a = document.createElement('span'); a.className = 'ann'; a.textContent = m[1]; p.appendChild(a); if (m[2]) p.appendChild(document.createTextNode(m[2])); p.className = 'hand'; } else p.textContent = ln;
    el.appendChild(p);
  }
}
/* ---------- 시작 화면 ----------
   개강 첫날 아침의 캠퍼스. 환영 현수막 위에 누가 빨간 락카로 휴강이라고 써 놨다. 도트로 한 번 그려 두고, 감염자와 종이만 움직인다. */
function titleInit() {
  const cv = $('titlebg'); if (!cv) return; const W0 = 422, H0 = 195; cv.width = W0; cv.height = H0; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const base = document.createElement('canvas'); base.width = W0; base.height = H0; const b = base.getContext('2d');
  const paint = () => {
    const R = (a, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(a), Math.round(y), Math.round(w), Math.round(h)); }, rnd = mulberry(20210302);
    ['#c9d9de', '#d1dee0', '#dae4e2', '#e3e8df', '#ebe9db', '#f1e9d6'].forEach((c, i) => R(0, i * 20, W0, 21, c));
    R(322, 26, 22, 30, '#f8f3e0'); R(316, 32, 34, 18, '#f8f3e0');                                   // 흐린 해
    for (const [cx, cy, w] of [[70, 20, 44], [168, 12, 28], [236, 30, 50], [366, 16, 40]]) { R(cx, cy, w, 5, '#eef1ec'); R(cx + 7, cy - 4, w - 18, 5, '#eef1ec'); }
    for (let i = 0, px = -8; px < W0; i++) { const w = 14 + (rnd() * 22 | 0), h = 16 + (rnd() * 34 | 0), c = i % 2 ? '#bcc9cd' : '#c7d1d3'; R(px, 120 - h, w, h, c); for (let wy = 123 - h; wy < 116; wy += 5) for (let wx = px + 2; wx < px + w - 2; wx += 4) if (rnd() < 0.5) R(wx, wy, 2, 2, '#d9e2e2'); px += w + (rnd() * 6 | 0); }   // 먼 아파트
    R(0, 114, W0, 8, '#9fb59a'); for (let px = 0; px < W0; px += 9) R(px + (rnd() * 4 | 0), 109 + (rnd() * 4 | 0), 8, 7, rnd() < 0.5 ? '#8fa98b' : '#a5ba9f');                                    // 뒷산 나무 띠
    const bld = (x0, y0, w, h, wall, side, win, o) => { o = o || {}; R(x0, y0, w, h, wall); R(x0 + w, y0 + 2, o.sw || 5, h - 2, side); R(x0 - 1, y0 - 2, w + (o.sw || 5) + 1, 3, o.cap || shade(wall, 0.78)); const gx = o.gx || 5, gy = o.gy || 6; for (let wy = y0 + 4; wy < y0 + h - (o.base || 4); wy += gy) for (let wx = x0 + 3; wx < x0 + w - 3; wx += gx) { const r = rnd(); R(wx, wy, gx - 2, gy - 3, r < 0.07 ? '#efece2' : r < 0.1 ? '#2e3338' : win); } };
    bld(250, 92, 66, 38, '#aeb6bd', '#8d959c', '#6f8ea6', { gx: 6 });                              // 종합교육관
    bld(322, 82, 92, 48, '#a8503c', '#873f30', '#5f9aa0', { gx: 7, gy: 7 }); for (const wy of [96, 110]) R(322, wy, 92, 1, '#e9e2d2');   // 공학관
    bld(14, 102, 96, 28, '#b9c6cc', '#93a2a9', '#7fa3b5', { gx: 6, gy: 5, sw: 6 });                 // TIP 저층부
    bld(22, 16, 34, 88, '#cbb89f', '#a99780', '#6f8698', { cap: '#8a7c6a' }); bld(66, 30, 30, 74, '#cbb89f', '#a99780', '#6f8698', { cap: '#8a7c6a' }); R(56, 24, 10, 80, '#8fb3c4'); for (let wy = 28; wy < 102; wy += 6) R(56, wy, 10, 1, '#6f93a5');   // 두 동과 가운데 유리 통로
    R(26, 10, 14, 6, '#8a7c6a'); R(70, 25, 12, 5, '#8a7c6a'); b.fillStyle = '#f4f1ea'; b.font = '800 7px Pretendard, sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText('TIP', 39, 22);
    R(36, 58, 8, 5, '#f4f1ea'); R(74, 66, 7, 4, '#f4f1ea');                                         // 창밖에 내건 수건
    R(0, 130, W0, 22, '#d9cfbb'); for (let px = 0; px < W0; px += 12) R(px, 130, 1, 22, '#cfc5b0'); R(0, 140, W0, 1, '#cfc5b0');           // 광장 보도블록
    R(0, 152, W0, 20, '#8e9194'); R(0, 152, W0, 1, '#bfc2c0'); R(0, 171, W0, 1, '#bfc2c0'); for (let px = 6; px < W0; px += 26) R(px, 161, 12, 1, '#e3e0d6');                                    // 찻길
    for (let k = 0; k < 6; k++) R(346 + k * 5, 153, 3, 18, '#e6e3da');                              // 횡단보도
    R(0, 172, W0, 23, '#d2c8b4'); for (let px = -4; px < W0; px += 14) R(px, 172, 1, 23, '#c7bda8'); R(0, 183, W0, 1, '#c7bda8');
    const tree = (tx, ty, k) => { R(tx - 1, ty - 9 * k, 2, 9 * k, '#6b5a45'); R(tx - 6 * k, ty - 20 * k, 12 * k, 9 * k, '#6f9a62'); R(tx - 4 * k, ty - 24 * k, 8 * k, 6 * k, '#7fa871'); R(tx - 6 * k, ty - 14 * k, 12 * k, 3 * k, '#5a8452'); };
    for (const [tx, k] of [[122, 1], [236, 1.1], [262, 0.9], [306, 1], [398, 1.1]]) tree(tx, 132, k);
    /* 환영 현수막과 그 위에 뿌려 쓴 글씨 */
    R(100, 30, 2, 106, '#7b828a'); R(334, 30, 2, 106, '#7b828a'); R(98, 134, 6, 3, '#5d646c'); R(332, 134, 6, 3, '#5d646c');
    R(102, 40, 232, 1, '#8d949b'); R(102, 104, 232, 1, '#8d949b'); R(106, 34, 224, 76, '#f4f1ea'); R(106, 34, 224, 7, '#2f5f9a'); R(106, 107, 224, 3, '#d9d4c6'); R(106, 34, 1, 76, '#cfc9bb'); R(329, 34, 1, 76, '#cfc9bb');
    b.fillStyle = '#2f4f7a'; b.font = '800 10px Pretendard, "Apple SD Gothic Neo", sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText('2021학년도 1학기 개강을 환영합니다', 218, 99);
    const sp = mkSpray('휴강', { seed: 21, drip: 0.35, jit: 0.03, vary: 0.08, tilt: 0.1 }), sz = 46; b.save(); b.translate(218 - sp.w * sz / 2, 41); drawSpray(b, sp, sz, '#b3241c', 0.125); b.restore();
    /* 버려진 것들 */
    R(150, 146, 5, 3, '#f4f1ea'); R(203, 176, 6, 4, '#f4f1ea'); R(88, 166, 4, 3, '#efece2'); R(330, 180, 5, 3, '#f4f1ea'); R(284, 142, 3, 5, '#d0552f'); R(283, 146, 5, 1, '#f4f1ea');
    R(64, 178, 14, 3, '#3a3f46'); R(62, 172, 2, 8, '#3a3f46'); R(76, 172, 2, 8, '#3a3f46'); R(66, 170, 8, 2, '#b5332a');                 // 넘어진 자전거
    try { const ic = document.createElement('canvas'); ic.width = ic.height = 16; const ix = ic.getContext('2d'), im = ix.createImageData(16, 16); im.data.set(iconPx('backpack')); ix.putImageData(im, 0, 0); b.drawImage(ic, 292, 172); } catch (e) {}
  };
  paint(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint).catch(() => {});
  const SC = new Map(), spr = (kind, zb, phi, ph, mode) => { const k = kind + '|' + zb + '|' + phi.toFixed(2) + '|' + ph; let s = SC.get(k); if (!s) { const keep = [CN, HAIRN, CZV]; if (kind === 'me') { const q = pplPal(PPL[0]); CN = q[0]; HAIRN = q[1]; s = renderChar(zb, phi, 0, 0, 2, '', 'ttl'); } else if (kind[0] === 'm') { const q = pplPal(PPL[+kind[1] + 1]); CN = q[0]; HAIRN = q[1]; s = renderChar(zb, phi, 0, 0, 2, '', 'ttl'); } else { CZV = kind === 'zr' ? ZK.run.C : kind === 'zb' ? ZK.brute.C : null; s = renderChar(zb, phi, ph / 8 * 6.2832, mode, 1); } CN = keep[0]; HAIRN = keep[1]; CZV = keep[2]; SC.set(k, s); } return s; };
  const Zs = [{ k: 'z', x: 40, y: 150, v: 2.2, zb: 11 }, { k: 'z', x: 170, y: 166, v: -1.8, zb: 13 }, { k: 'zb', x: 330, y: 148, v: -1.4, zb: 12 }, { k: 'z', x: 250, y: 158, v: 1.6, zb: 12 }, { k: 'zr', x: 395, y: 168, v: -3.4, zb: 13 }, { k: 'z', x: 100, y: 144, v: 1.2, zb: 10 }];
  const paper = { x: 60, y: 150, t: 0 }; let n = 0;
  const draw = () => { n++; x.drawImage(base, 0, 0);
    paper.x += 1.6; paper.t += 0.5; if (paper.x > W0 + 10) paper.x = -10; x.fillStyle = '#f4f1ea'; x.fillRect(Math.round(paper.x), Math.round(paper.y + Math.sin(paper.t) * 3), n % 4 < 2 ? 4 : 3, n % 4 < 2 ? 3 : 4);
    for (const z of Zs.slice().sort((p, q) => p.y - q.y)) { z.x += z.v * 0.45; if (z.x > W0 + 14) z.x = -14; if (z.x < -14) z.x = W0 + 14; const s = spr(z.k, z.zb, z.v > 0 ? -Math.PI / 4 : Math.PI * 0.75, (n + (z.zb | 0)) % 8, z.k === 'zr' ? 2 : 1); x.fillStyle = 'rgba(34,38,43,.2)'; x.fillRect(Math.round(z.x - z.zb * 0.4), Math.round(z.y - 1), Math.round(z.zb * 0.8), 2); x.drawImage(s.c, Math.round(z.x - s.ox), Math.round(z.y - s.oy)); }
    [['m0', 170], ['m1', 198], ['me', 226], ['m2', 254]].forEach(([k, fx]) => { const s = spr(k, 24, -Math.PI * 0.75, 0, 0); x.fillStyle = 'rgba(34,38,43,.22)'; x.fillRect(fx - 10, 188, 20, 2); x.drawImage(s.c, Math.round(fx - s.ox), Math.round(189 - s.oy)); }); };
  draw(); const iv = setInterval(() => { if ($('start').style.display === 'none') { clearInterval(iv); return; } try { draw(); } catch (e) { clearInterval(iv); } }, 150);
}
setTimeout(() => { try { titleInit(); } catch (e) { console.error(e); } }, 0);   // 글씨 획 표가 아래에서 만들어진 뒤에 그린다
{ const h = $('how'), o = $('howb'), c = $('howx'); if (h && o && c) { o.addEventListener('click', () => { h.style.display = 'block'; }); c.addEventListener('click', () => { h.style.display = 'none'; }); } }
function dirRows() {                                    // 이 건물 층마다 뭐가 있는지: 실제로 그 층에 깔리는 방 이름을 그대로 모은다
  const F = S.floor, names = pl2 => { const L = [], ho = []; for (const sd of [0, 1]) for (let i = 0; i < 7; i++) { let t = pl2[sd][i]; if (!t || t === 'none') continue; const cont = i > 0 && pl2[sd][i - 1] && pl2[sd][i - 1].slice(-1) === '>'; t = t.replace('>', ''); if (t === 'core' || cont) continue; let n = (pl2.names && pl2.names[sd + ':' + i]) || (t === 'dorm' || t === 'home' ? '생활실' : t.slice(0, 4) === 'unit' ? '주택' : RNAME[t]); if (!n) continue; if (/^\d+호$/.test(n)) n = '주택'; if (L.indexOf(n) < 0) L.push(n); } return L; };
  const R0 = [];
  if (isB(F)) { const b = bOf(F); for (let fl = blv(b); fl >= 1; fl--) R0.push([fl + 'F', names(bplan('b' + b.i + (fl > 1 ? '_' + fl : ''))), fl === bFl(F)]); }
  else for (const f of [18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) R0.push([f ? f + 'F' : 'B1', names(planOf(f)), f === F]);
  const R = [];                                          // 똑같은 층이 이어지면 한 줄로 묶는다
  for (const r of R0) { const q = R[R.length - 1]; if (q && q[1].join() === r[1].join() && !r[2] && !q[2]) q[3] = r[0]; else R.push(r.concat([null])); }
  return R.map(r => [r[3] ? r[3].replace('F', '') + '~' + r[0] : r[0], r[1], r[2]]);
}
function showDir() {
  const R = dirRows(), el = $('rdb'); $('rdpp').className = 'pp k-dir'; $('rdt').textContent = (isB(S.floor) ? bname(bOf(S.floor)) : 'TIP 생활관') + ' 층별 안내'; $('rdk').textContent = '안내판'; $('rdn').textContent = ''; el.textContent = '';
  for (const [f, L, cur] of R) { const p = document.createElement('p'); p.className = cur ? 'dr cur' : 'dr'; const a = document.createElement('b'), t = document.createElement('span'); a.textContent = f; t.textContent = (L.length ? L.join(' · ') : '비어 있음') + (cur ? '  ← 지금 여기' : ''); p.append(a, t); el.appendChild(p); }
  sfx('ui'); $('reader').style.display = 'flex'; $('rdpp').scrollTop = 0;
}
function readNote(k) { const kd = NKIND[k] || 'memo', K = Object.keys(S.notes); $('rdpp').className = 'pp k-' + kd; $('rdt').textContent = NOTES[k][0]; $('rdk').textContent = NKN[kd]; $('rdn').textContent = K.indexOf(k) >= 0 ? '기록 ' + (K.indexOf(k) + 1) + ' / ' + Object.keys(NOTES).length : ''; noteBody($('rdb'), NOTES[k][1]); $('reader').style.display = 'flex'; $('rdpp').scrollTop = 0; }
$('rdx').addEventListener('click', () => { $('reader').style.display = 'none'; });
/* ---------- 폰 ----------
   폰 버튼을 누르면 손에 든 폰이 화면에 뜬다. 기능은 전부 앱으로 들어 있다. */
const APPS = [['todo', '할 일', '#b5482f', 'check'], ['log', '일지', '#d9a520', 'note'], ['notes', '기록', '#5b7a99', 'folder'], ['sms', '문자', '#4f9a61', 'bubble'], ['map', '지도', '#c2664a', 'map'], ['body', '건강', '#c94f5a', 'heart'], ['id', '학생증', '#27406a', 'card'], ['call', '전화', '#3f9a8a', 'call'], ['set', '설정', '#6b7078', 'gear']];
let phApp = '', callMsg = '';
const phoneOpen = () => $('phone').style.display === 'flex';
const smsGot = () => EVENTS.filter(e => e.sms && S.ev[e.id]);
function renderPhone() {
  const hh = Math.floor(gameMin / 60), mm = Math.floor(gameMin % 60), clk = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), now = gameDay * 1440 + gameMin, noNet = now > 3.5 * 1440;
  $('phclk').textContent = clk; $('phs').textContent = (S.mute ? '무음 · ' : '') + (noNet ? '서비스 없음' : 'LTE');
  const home = !phApp; $('phh').style.display = home ? 'flex' : 'none'; $('pha').style.display = home ? 'none' : 'flex';
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NQ = Object.keys(NPCS).filter(id => S.q && S.q[id]).map(id => ['s', NPCS[id].q, NPCS[id].n + (needOk(NPCS[id]) && S.q[id] < 2 ? ' · 다 모았다. 가져다주면 된다.' : '에게 가져다준다.'), () => true, () => S.q[id] === 2, id, NPCS[id].end]);
  const M0 = QUESTS.filter(q => q[0] === 'm' && q[3]()), S0 = QUESTS.filter(q => q[0] === 's' && q[3]()).concat(NQ), cur = M0.filter(q => !q[4]()), old = M0.filter(q => q[4]());
  if (home) {
    $('phdev').className = 'dev';
    if (!$('phh').dataset.wp) { const c = document.createElement('canvas'); scene(c, 'tower'); $('phh').style.backgroundImage = 'linear-gradient(rgba(233,238,236,.5),rgba(233,238,236,.82) 55%,rgba(233,238,236,.94)),url(' + c.toDataURL() + ')'; $('phh').dataset.wp = 1; }
    $('phT').textContent = clk; $('phD').textContent = '3월 ' + (2 + gameDay) + '일 ' + DAYS[gameDay % 7] + '요일';
    const w = $('phw'), q = cur[0] || S0.find(q => !q[4]()); w.style.display = q ? 'block' : 'none'; if (q) { w.firstChild.textContent = q[0] === 'm' ? '지금 할 일' : '곁가지'; w.lastChild.textContent = q[1]; }
    const G = $('apps');
    if (!G.children.length) for (const [k, n, col, ic] of APPS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.innerHTML = '<i style="background:' + col + '">' + ICON[ic] + '<em></em></i><span>' + n + '</span>'; b.addEventListener('click', () => openApp(k)); G.appendChild(b); }
    const bad = { sms: smsGot().length - (S.rdS || 0), notes: Object.keys(S.notes).length - (S.rdN || 0), todo: S0.filter(q => q[5] && S.q[q[5]] === 1 && needOk(NPCS[q[5]])).length };
    for (const b of G.children) { const n = bad[b.dataset.k] || 0, em = b.querySelector('em'); em.textContent = n > 0 ? n : ''; em.style.display = n > 0 ? 'block' : 'none'; }
    return;
  }
  const isMap = phApp === 'map'; $('phm').style.display = isMap ? 'block' : 'none'; $('phl').style.display = isMap ? 'none' : ''; $('phdev').className = isMap ? 'dev land' : 'dev';
  const el = $('phl'); el.textContent = ''; el.className = 'a-' + phApp; $('phn').textContent = APPS.find(a => a[0] === phApp)[1]; $('phc').textContent = '';
  const stamp = (d, m) => '3월 ' + (2 + d) + '일 ' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  const add = (h, t, fn) => { const b = document.createElement(fn ? 'button' : 'div'); b.className = 'pr'; const s = document.createElement('span'); s.textContent = h; const p = document.createElement('p'); p.textContent = t; b.append(s, p); if (fn) b.addEventListener('click', fn); el.appendChild(b); return b; };
  const empty = t => el.appendChild(mk('p', 'pe', t));
  if (isMap) { $('phc').textContent = S.scene === 'world' ? '' : '건물 안'; pmDraw(); return; }
  if (phApp === 'todo') {
    const all = M0.concat(S0), dn = all.filter(q => q[4]()).length; $('phc').textContent = dn + ' / ' + all.length;
    const pb = mk('div', 'qbar'); pb.appendChild(mk('i')).style.width = (all.length ? 100 * dn / all.length : 0) + '%'; el.appendChild(pb);
    const row = q => {
      const done = !!q[4](), r = mk('div', 'qr' + (done ? ' done' : q[0] === 'm' ? ' main' : '')), c = mk('i', 'ck', done ? '✓' : ''), b = mk('div', 'qb'); b.append(mk('span', 'qk', done ? '끝남' : q[0] === 'm' ? '지금 할 일' : '곁가지'), mk('b', '', q[1])); if (!done) b.appendChild(mk('p', '', q[2])); else if (q[6]) b.appendChild(mk('p', '', q[6]));
      if (q[5] && !done) { const nd = mk('div', 'qn'); for (const [k, n] of NPCS[q[5]].need) { const t = mk('span', needHave(k) >= n ? 'ok' : ''); t.append(iconEl(k === 'c:음료' ? 'water5' : k === 'c:식량' ? 'kimbap' : k.slice(0, 2) === 'f:' ? 'bat' : k, 'pic s'), mk('em', '', needName(k) + ' ' + Math.min(n, needHave(k)) + '/' + n)); nd.appendChild(t); } b.appendChild(nd); }
      r.append(c, b); el.appendChild(r);
    };
    for (const q of cur) row(q); const open = S0.filter(q => !q[4]()); if (open.length) el.appendChild(mk('h6', '', '곁가지 · 해도 되고 안 해도 된다')); for (const q of open) row(q);
    const fin = old.concat(S0.filter(q => q[4]())); if (fin.length) el.appendChild(mk('h6', '', '끝난 일')); for (const q of fin) row(q);
    if (!S0.length) empty('기록을 읽거나 사람을 만나면 할 일이 더 생긴다.');
  }
  if (phApp === 'log') {
    if (!S.log.length) empty('아직 적힌 것이 없다.'); let day = -1;
    for (let i = S.log.length - 1; i >= 0; i--) { const L = S.log[i]; if (L[0] !== day) { day = L[0]; el.appendChild(mk('h6', '', '3월 ' + (2 + day) + '일 ' + DAYS[day % 7] + '요일')); } const r = mk('div', 'lg'); r.append(mk('time', '', hm(L[1])), mk('p', '', L[2])); el.appendChild(r); }
  }
  if (phApp === 'notes') {
    const K = Object.keys(S.notes); if (!K.length) empty('주운 기록이 없다. 층마다 누군가 남긴 것이 있다.'); $('phc').textContent = K.length + ' / ' + Object.keys(NOTES).length;
    for (let i = K.length - 1; i >= 0; i--) { const k = K[i], kd = NKIND[k] || 'memo', b = mk('button', 'nt'); b.type = 'button'; const th = mk('i', 'th k-' + kd); th.append(mk('u'), mk('u'), mk('u')); const t = mk('div', ''); t.append(mk('b', '', NOTES[k][0]), mk('span', '', NKN[kd] + ' · ' + NOTES[k][1].replace(/\s+/g, ' ').slice(0, 22) + '…')); b.append(th, t); b.addEventListener('click', () => readNote(k)); el.appendChild(b); }
  }
  if (phApp === 'sms') {
    const E = smsGot(); if (!E.length) empty('받은 문자가 없다.');
    for (let i = E.length - 1; i >= 0; i--) { const m = E[i].sms.match(/^\[([^\]]+)\]\s*(.*)$/), c = mk('div', 'sm'), hd = mk('div', 'sh'); hd.append(mk('i', '', '!'), mk('b', '', m ? m[1] : '안전 안내 문자'), mk('time', '', stamp(Math.floor(E[i].t / 1440), E[i].t % 1440))); c.append(hd, mk('p', '', m ? m[2] : E[i].sms)); el.appendChild(c); }
  }
  if (phApp === 'body') {
    const top = mk('div', 'bd'), cv2 = document.createElement('canvas'), s = renderChar(11, Math.PI / 4, 0, 0); cv2.width = 26; cv2.height = 40; const x = cv2.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s.c, 13 - s.ox, 33 - s.oy);
    const st = mk('div', ''); st.append(mk('b', '', S.ch.name), mk('span', '', moodList().join(' · ') || '지금은 괜찮다')); top.append(cv2, st); el.appendChild(top);
    const bar = (n, v, bad, cap) => { const d = document.createElement('div'); d.className = 'pbar' + (bad || v < 25 ? ' bad' : ''); d.innerHTML = '<span></span><b></b><em><i></i></em><small></small>'; d.children[0].textContent = n; d.children[1].textContent = Math.round(v); d.children[2].firstChild.style.width = clamp(v, 0, 100) + '%'; d.children[3].textContent = cap || ''; el.appendChild(d); };
    { const C = barCaps(); bar('체력', S.hp, 0, C[0]); bar('배부름', S.hunger, 0, C[1]); bar('수분', S.thirst, 0, C[2]); bar('기력', S.fatigue, 0, C[3]); if (S.inf > 0) bar('감염', S.inf, 1, C[4]); }
    const e = eqOf(), eq = mk('div', 'be'); const one = (id, lab, t) => { const r = mk('div', ''); r.append(id ? iconEl(id, 'pic s') : mk('span', 'pic s no'), mk('span', '', lab), mk('b', '', t)); eq.appendChild(r); };
    one(e, '손', e ? ITEMS[e].n : '맨손'); one(S.bag, '등', invWeight().toFixed(1) + ' / ' + carry() + 'kg'); one(S.wear && (S.wear.top || S.wear.bot), '옷', '방어 ' + defOf() + '%'); el.appendChild(eq);
    empty(S.inf > 0 ? (S.infHold > 0 ? '약 기운으로 열이 잠깐 멈췄다.' : '열이 조금씩 오른다. 그냥 두면 계속 오른다.') : S.hp < 60 ? '먹고 마신 게 충분하면 체력은 천천히 돌아온다.' : '먹고 마시면 체력은 천천히 돌아온다.');
  }
  if (phApp === 'id') {
    const d = mk('div', 'idc'), hd = mk('div', 'ih', '한국산업기술대학교 학생증'), bd = mk('div', 'ib'), cv2 = document.createElement('canvas'), s = renderChar(16, Math.PI / 2, 0, 0); cv2.width = 22; cv2.height = 24; const x = cv2.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#cfdbe6'; x.fillRect(0, 0, 22, 24); x.drawImage(s.c, 11 - s.ox, 47 - s.oy);
    const t = mk('div', ''); t.append(mk('b', '', S.ch.name), mk('span', '', MAJORS[S.ch.mj] + ' · 3학년'), mk('span', '', 'TIP 912호'), mk('em', '', '2019' + String(150000 + (S.ch.name.charCodeAt(0) * 37) % 50000).slice(1))); bd.append(cv2, t); d.append(hd, bd, mk('div', 'bc')); el.appendChild(d);
    const tr = mk('div', 'trs'); for (const k of S.ch.tr) { const T0 = TRAITS[k], c = mk('div', T0[3] ? 'trt' : 'trt neg'); c.append(mk('i', '', T0[3] ? '장점' : '단점'), mk('b', '', T0[0]), mk('span', '', T0[1])); tr.appendChild(c); } el.appendChild(tr);
    empty(S.deaths ? '이 폰을 쓰는 ' + (S.deaths + 1) + '번째 학생이다.' : '아직 한 번도 안 쓰러졌다.');
  }
  if (phApp === 'call') {
    if (callMsg) el.appendChild(mk('p', 'cm', callMsg));
    const ring = (n, t, col) => { const b = mk('button', 'ct'); b.type = 'button'; const a = mk('i', '', n[0]); a.style.background = col; b.append(a, mk('b', '', n), mk('span', '', '전화 걸기')); b.addEventListener('click', () => { sfx('call'); callMsg = n + ': ' + (noNet ? '서비스 없음이라고만 뜬다.' : t); renderPhone(); }); el.appendChild(b); };
    ring('엄마', '신호는 가는데 안 받는다.', '#c2664a'); ring('유사뿐', S.fl.doyun ? '선호 폰은 연구소 바닥에 있었다.' : '전원이 꺼져 있다고 나온다.', '#5b7a99'); ring('119', '통화량이 많아 연결이 어렵다는 안내만 되풀이된다.', '#b5482f');
  }
  if (phApp === 'set') {
    const sw = (n, on, t, fn) => { const b = mk('button', 'sw' + (on ? ' on' : '')); b.type = 'button'; const tx = mk('div', ''); tx.append(mk('b', '', n), mk('span', '', t)); b.append(tx, mk('i')); b.addEventListener('click', fn); el.appendChild(b); };
    sw('효과음', OPT.snd, OPT.snd ? '켜져 있다' : '꺼져 있다', () => { OPT.snd = OPT.snd ? 0 : 1; optSave(); if (OPT.snd) { auOn(); setTimeout(() => sfx('ui'), 120); } renderPhone(); });
    sw('재난문자 소리', !S.mute, S.mute ? '무음. 내 폰은 안 울린다' : '문자가 오면 주변이 듣는다', () => { S.mute = !S.mute; save(); renderPhone(); });
    sw('길 화살표', OPT.arrow, OPT.arrow ? '역 방향을 화면 가장자리에 띄운다' : '표지판과 흔적만 보고 간다', () => { OPT.arrow = OPT.arrow ? 0 : 1; optSave(); renderPhone(); });
    sw('배경음악', OPT.bgm !== 0, OPT.bgm !== 0 ? '낮, 밤, 쫓길 때 곡이 바뀐다' : '꺼져 있다', () => { OPT.bgm = OPT.bgm === 0 ? 1 : 0; optSave(); auOn(); bgmKick(); renderPhone(); });
    sw('소리 시험', AU.c && AU.c.state === 'running', AU.c ? (AU.c.state === 'running' ? '누르면 소리가 난다' : '소리가 아직 안 풀렸다. 한 번 더 눌러 본다') : '아직 안 켜졌다. 눌러서 켠다', () => { OPT.snd = 1; optSave(); auOn(); setTimeout(() => { sfx('pick'); setTimeout(() => sfx('equip'), 260); renderPhone(); }, 150); });
    empty('무음 스위치가 켜져 있어도 효과음은 난다. 그래도 안 나면 폰 음량을 올리고 소리 시험을 눌러 본다.');
    add('나가기', '저장하고 처음 화면으로', () => { save(); location.reload(); });
  }
}
/* ---------- 폰 지도 앱 ----------
   폰을 가로로 눕혀서 본다. 한 손가락으로 끌고, 두 손가락으로 벌려서 키운다. 방향은 게임 화면과 같다. */
const PM = { s: 0, cu: 0, cd: 0, min: 0.1 }, mA = [], mL = [], mR = [], mB2 = [], PMP = new Map();
const pmMe = () => (S.scene === 'world' ? [pl.x, pl.y] : isB(S.floor) ? [bOf(S.floor).cx, bOf(S.floor).cy] : out(S.floor) && PLACES.find(p => p.f === S.floor || (S.floor === 'st2' && p.f === 'st1')) ? (q => [q.x, q.y])(PLACES.find(p => p.f === S.floor || (S.floor === 'st2' && p.f === 'st1'))) : TIP ? [TIP.cx, TIP.cy] : [pl.x, pl.y]);
function pmOpen() { const m = pmMe(); PM.cu = m[0] - m[1]; PM.cd = m[0] + m[1]; if (!PM.s) PM.s = 0.9; }
function pmDraw() {
  const c = $('phmc'), w = c.clientWidth, h = c.clientHeight; if (!w || !h || !M.ext) return; const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  { const E = M.ext; let u0 = 1e9, u1 = -1e9, d0 = 1e9, d1 = -1e9; for (let i = 0; i < E.length; i += 2) { const uu = E[i] - E[i + 1], dd = E[i] + E[i + 1]; u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); d0 = Math.min(d0, dd); d1 = Math.max(d1, dd); } PM.min = Math.min(w / (u1 - u0), h / (d1 - d0)) * 0.95; PM.s = clamp(PM.s, PM.min, 5); PM.cu = clamp(PM.cu, u0, u1); PM.cd = clamp(PM.cd, d0, d1); }
  const x = c.getContext('2d'), s = PM.s, tx = w / 2 - PM.cu * s, ty = h / 2 - PM.cd * s, sc = (wx, wy) => [(wx - wy) * s + tx, (wx + wy) * s + ty];
  const inv = (sx, sy) => { const uu = (sx - tx) / s, dd = (sy - ty) / s; return [(uu + dd) / 2, (dd - uu) / 2]; }, C = [inv(0, 0), inv(w, 0), inv(0, h), inv(w, h)];
  const x0 = Math.min(C[0][0], C[1][0], C[2][0], C[3][0]) - 8, x1 = Math.max(C[0][0], C[1][0], C[2][0], C[3][0]) + 8, y0 = Math.min(C[0][1], C[1][1], C[2][1], C[3][1]) - 8, y1 = Math.max(C[0][1], C[1][1], C[2][1], C[3][1]) + 8;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#dfe3dd'; x.fillRect(0, 0, w, h);
  x.setTransform(dpr * s, dpr * s, -dpr * s, dpr * s, dpr * tx, dpr * ty); x.lineJoin = 'round'; x.lineCap = 'round';
  const P = (p, cl) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); if (cl) x.closePath(); };
  x.fillStyle = '#f1eee6'; P(M.ext, true); x.fill();
  const AC = { grass: '#cfe2bd', forest: '#b8d2a2', water: '#a9d1de', pitch: '#bcdcc2', parking: '#e2e2de', farm: '#e6e3c6', play: '#ecdfbf', plat: '#d9d9d4', plaza: '#ebe5d6', dirt: '#e2d8c2' };
  for (const a of query(IX.a, M.areas, x0, y0, x1, y1, mA).sort((p, q) => p.ord - q.ord)) { if (!AC[a.k]) continue; x.fillStyle = AC[a.k]; P(a.p, true); x.fill(); }
  query(IX.l, M.lines, x0, y0, x1, y1, mL); for (const l of mL) if (l.k === 'water') { x.strokeStyle = '#a9d1de'; x.lineWidth = l.w; P(l.p); x.stroke(); }
  query(IX.r, M.roads, x0, y0, x1, y1, mR).sort((p, q) => p.c - q.c); const minC = s < 0.22 ? 2 : s < 0.5 ? 1 : 0, rw = r => Math.max(r.w, (r.c >= 3 ? 3.2 : r.c === 2 ? 2 : 1.2) / s);
  for (const r of mR) if (r.c >= Math.max(1, minC)) { x.strokeStyle = r.c >= 3 ? '#cdb46a' : '#c4c0b6'; x.lineWidth = rw(r) + 1.6 / s; P(r.p); x.stroke(); }
  for (const r of mR) if (r.c >= minC) { x.strokeStyle = r.c >= 4 ? '#fbe29a' : r.c === 3 ? '#fff3c4' : r.c ? '#ffffff' : '#e6e1d5'; x.lineWidth = rw(r); P(r.p); x.stroke(); }
  for (const l of mL) if (l.k === 'rail') { x.strokeStyle = '#6f6b64'; x.lineWidth = Math.max(2.4, 3 / s); P(l.p); x.stroke(); x.strokeStyle = '#f1eee6'; x.lineWidth = Math.max(1.2, 1.5 / s); x.setLineDash([5 / Math.min(1, s), 5 / Math.min(1, s)]); x.stroke(); x.setLineDash([]); }
  if (s >= 0.22) { query(IX.b, M.blds, x0, y0, x1, y1, mB2); x.lineWidth = 0.6 / s; x.strokeStyle = '#b9b3a6';
    for (const b of mB2) { x.fillStyle = b === TIP ? '#d98a78' : b.k === 'station' ? '#9fb7d6' : b.k === 'univ' || b.k === 'school' ? '#e6d2c2' : b.k === 'apt' ? '#d6d2c8' : b.k === 'ind' || b.k === 'shed' ? '#d4d6dc' : b.k === 'comm' ? '#e9d9c4' : '#dedad0'; P(b.p, true); x.fill(); if (s >= 0.6) x.stroke(); } }
  /* 글자와 표시는 화면 좌표로 */
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle'; const used = [];
  const free = (cx, cy, tw, th) => { for (const q of used) if (Math.abs(q[0] - cx) < (q[2] + tw) / 2 + 3 && Math.abs(q[1] - cy) < (q[3] + th) / 2 + 2) return false; used.push([cx, cy, tw, th]); return true; };
  const label = (t, cx, cy, px, col, bold, halo) => { x.font = (bold ? '800 ' : '600 ') + px + 'px Pretendard, sans-serif'; const tw = x.measureText(t).width; if (cx < -tw || cx > w + tw || cy < -10 || cy > h + 10 || !free(cx, cy, tw, px + 2)) return false; if (halo !== 0) { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3; x.lineJoin = 'round'; x.strokeText(t, cx, cy); } x.fillStyle = col; x.fillText(t, cx, cy); return true; };
  const me = pmMe(), mp = sc(me[0], me[1]);
  if (!has('lost')) used.push([mp[0], mp[1], 26, 26]);
  { const st = PLACES[0]; if (st) { const q = sc(st.x, st.y); x.fillStyle = '#2f6fb0'; x.fillRect(q[0] - 6, q[1] - 6, 12, 12); x.fillStyle = '#fff'; x.font = '800 8px Pretendard, sans-serif'; x.fillText('4', q[0], q[1] + 0.5); used.push([q[0], q[1], 14, 14]); label('정왕역', q[0], q[1] - 19, 13, '#1f4f86', 1); } }
  if (TIP) { const q = sc(TIP.cx, TIP.cy); label('TIP 생활관', q[0], q[1] - 12, 12, '#8f3524', 1); }
  for (const p of PLACES) { if (p.f === 'st1') continue; const q = sc(p.x, p.y); if (q[0] < -20 || q[0] > w + 20 || q[1] < -20 || q[1] > h + 20) continue; x.fillStyle = '#b5482f'; x.beginPath(); x.arc(q[0], q[1], 4.5, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(q[0], q[1], 1.8, 0, 7); x.fill(); label(p.n, q[0], q[1] - 13, s < 0.3 ? 10.5 : 11.5, '#8f3524', 1); }
  for (const b of S.wd || []) { if (b.d === 2 && !b.seen) continue; const q = sc(b.x, b.y); x.fillStyle = '#3d5a80'; x.fillRect(q[0] - 3.5, q[1] - 3.5, 7, 7); if (s >= 0.5) label(b.d ? '내려놓은 물건' : '떨어진 가방', q[0], q[1] - 10, 10.5, '#2c4463'); }
  if (s >= 0.3) { const seen = {}; for (const r of mR) { if (!r.n || r.c < (s < 0.8 ? 3 : 2) || r.len < 60) continue; const k = r.n + '|' + Math.round((r.p[0] - r.p[1]) * s / 170) + '|' + Math.round((r.p[0] + r.p[1]) * s / 170); if (seen[k]) continue; const P2 = r.p, m = (P2.length >> 2) << 1, a = sc(P2[Math.max(0, m - 2)], P2[Math.max(1, m - 1)]), b = sc(P2[m], P2[m + 1]); if (m < 2) continue; const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI; x.font = '600 10px Pretendard, sans-serif'; const tw = x.measureText(r.n).width; if (cx < 0 || cx > w || cy < 0 || cy > h || !free(cx, cy, tw * Math.abs(Math.cos(ang)) + 12, tw * Math.abs(Math.sin(ang)) + 12)) continue; seen[k] = 1; x.save(); x.translate(cx, cy); x.rotate(ang); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3; x.strokeText(r.n, 0, 0); x.fillStyle = '#6b6658'; x.fillText(r.n, 0, 0); x.restore(); } }
  if (s >= 1.0) { let n = 0; for (const b of mB2) { if (n > 70) break; const nm = b.n && b !== TIP ? b.n : s >= 2 && b.shops && b.shops.length ? bshops(b)[0].n : null; if (!nm || (b.area < 150 && s < 2.4)) continue; const q = sc(b.cx, b.cy); if (label(nm, q[0], q[1], b.n ? 10.5 : 9.5, b.n ? '#4a4f57' : '#7a6a52', 0)) n++; } }
  for (const r of [['rk1', 'lg1', '공학관E동', '진열장'], ['rk2', 'lg2', '체육관', '양궁부'], ['rk2', 'lg2', '학생회관', '동아리방', 'rk2b'], ['rk3', 'lg3', '종합교육관', '시설관리실'], ['rk4', 'lg4', '시흥소방서', '구조 장비함'], ['rk5', 'lg5', '대학본부', '예비군 연대'], ['rk6', 'lg6', '@호텔 엘리시움', '프런트 금고'], ['rk7', 'lg7', '@st', '기계실']]) { if (!S.notes[r[0]] || S.fl[r[1]] || (r[4] && S.notes[r[4]])) continue; const b = r[2] === '@st' ? (PLACES[0] ? { cx: PLACES[0].x, cy: PLACES[0].y } : null) : r[2][0] === '@' ? M.blds.find(q => q.shops && q.shops.some(v => v.n === r[2].slice(1))) : M.blds.find(q => q.n === r[2]); if (!b) continue; const q = sc(b.cx, b.cy); x.strokeStyle = '#b0741a'; x.lineWidth = 2; x.beginPath(); x.arc(q[0], q[1], 7, 0, 7); x.stroke(); x.fillStyle = '#b0741a'; x.font = '800 9px Pretendard, sans-serif'; x.fillText('?', q[0], q[1] + 0.5); label(r[3], q[0], q[1] + 14, 10.5, '#7a4f10', 1); }   // 소문으로 들은 곳
  for (const o of SOSL) { if (!S.fl[o.id] || (S.q && S.q[o.npc] === 2)) continue; const b = M.blds[o.b]; if (!b) continue; const q = sc(b.cx, b.cy); x.fillStyle = '#c8362b'; x.fillRect(q[0] - 11, q[1] - 6, 22, 12); x.fillStyle = '#fff'; x.font = '800 8px Pretendard, sans-serif'; x.fillText('SOS', q[0], q[1] + 0.5); used.push([q[0], q[1], 24, 14]); }
  for (const p of S.pins || []) { const q = sc(p[0], p[1]); x.fillStyle = '#e2b93b'; x.fillRect(q[0] - 5, q[1] - 5, 10, 10); x.strokeStyle = '#8a6a14'; x.lineWidth = 1; x.strokeRect(q[0] - 5, q[1] - 5, 10, 10); }
  if (S.fl.mapb) { x.strokeStyle = '#c8362b'; x.lineWidth = 2; for (const e of SPEC) { if (!e.veh || e.id.slice(0, 2) !== 'rb' || e.id.slice(-2) !== '_0') continue; const q = sc(e.x, e.y); x.beginPath(); x.moveTo(q[0] - 4, q[1] - 4); x.lineTo(q[0] + 4, q[1] + 4); x.moveTo(q[0] + 4, q[1] - 4); x.lineTo(q[0] - 4, q[1] + 4); x.stroke(); } }   // 안내 지도에 표시돼 있던 막힌 길
  if (s >= 1.4) for (const p of M.pois) { if (p.k !== 'bus') continue; const q = sc(p.x, p.y); if (q[0] < 0 || q[0] > w || q[1] < 0 || q[1] > h) continue; x.fillStyle = '#3a5f8a'; x.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5); }
  if (!has('lost')) { const a = pl.dir * Math.PI / 4, fx = Math.cos(a) - Math.sin(a), fy = Math.cos(a) + Math.sin(a), fl = Math.hypot(fx, fy) || 1;   // 내 위치와 바라보는 쪽
    if (S.scene === 'world') { x.fillStyle = 'rgba(47,111,176,.25)'; x.beginPath(); x.moveTo(mp[0], mp[1]); x.arc(mp[0], mp[1], 26, Math.atan2(fy, fx) - 0.5, Math.atan2(fy, fx) + 0.5); x.closePath(); x.fill(); }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(mp[0], mp[1], 8, 0, 7); x.fill(); x.fillStyle = '#2f6fb0'; x.beginPath(); x.arc(mp[0], mp[1], 5.5, 0, 7); x.fill(); }
  else { x.font = '700 11px Pretendard, sans-serif'; x.fillStyle = 'rgba(34,38,43,.75)'; x.fillRect(w / 2 - 92, 8, 184, 22); x.fillStyle = '#fff'; x.fillText('길치라 내 위치를 못 짚는다', w / 2, 19.5); }
  { const m = [10, 20, 50, 100, 200, 500, 1000].find(v => v * s * 1.414 >= 46) || 1000, L = m * s * 1.414; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(8, h - 24, L + 12, 18); x.fillStyle = '#22262b'; x.fillRect(14, h - 11, L, 2); x.fillRect(14, h - 15, 1.5, 6); x.fillRect(14 + L - 1.5, h - 15, 1.5, 6); x.font = '600 9.5px Pretendard, sans-serif'; x.textAlign = 'left'; x.fillText(m >= 1000 ? '1km' : m + 'm', 18, h - 17); }
}
let pmQ = false; const pmLater = () => { if (pmQ) return; pmQ = true; requestAnimationFrame(() => { pmQ = false; if (phoneOpen() && phApp === 'map') pmDraw(); }); };
function pmZoom(pt, f) { const c = $('phmc'), w = c.clientWidth, h = c.clientHeight, s0 = PM.s, s1 = clamp(s0 * f, PM.min, 5), uu = (pt[0] - w / 2) / s0 + PM.cu, dd = (pt[1] - h / 2) / s0 + PM.cd; PM.s = s1; PM.cu = uu - (pt[0] - w / 2) / s1; PM.cd = dd - (pt[1] - h / 2) / s1; pmLater(); }
{ const c = $('phmc'), rel = e => { const r = c.getBoundingClientRect(); return ROT ? [PX(e) - r.top, PY(e) - (window.innerWidth - r.right)] : [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } PMP.set(e.pointerId, rel(e)); e.preventDefault(); });
  c.addEventListener('pointermove', e => { const o = PMP.get(e.pointerId); if (!o) return; const q = rel(e);
    if (PMP.size === 1) { PM.cu -= (q[0] - o[0]) / PM.s; PM.cd -= (q[1] - o[1]) / PM.s; }
    else { let ot = null; for (const [k, v] of PMP) if (k !== e.pointerId) ot = v; const d0 = Math.hypot(o[0] - ot[0], o[1] - ot[1]) || 1, d1 = Math.hypot(q[0] - ot[0], q[1] - ot[1]) || 1; PM.cu -= (q[0] - o[0]) / 2 / PM.s; PM.cd -= (q[1] - o[1]) / 2 / PM.s; pmZoom([(q[0] + ot[0]) / 2, (q[1] + ot[1]) / 2], d1 / d0); }
    PMP.set(e.pointerId, q); pmLater(); e.preventDefault(); });
  const up = e => PMP.delete(e.pointerId); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('lostpointercapture', up);
  c.addEventListener('wheel', e => { pmZoom(rel(e), e.deltaY < 0 ? 1.25 : 0.8); e.preventDefault(); }, { passive: false });
  const mid = () => [c.clientWidth / 2, c.clientHeight / 2];
  $('mzin').addEventListener('click', () => { sfx('ui'); pmZoom(mid(), 1.5); }); $('mzout').addEventListener('click', () => { sfx('ui'); pmZoom(mid(), 1 / 1.5); });
  $('mzme').addEventListener('click', () => { sfx('ui'); pmOpen(); if (PM.s < 0.9) PM.s = 0.9; pmLater(); }); }
function openApp(k) { sfx('ui'); if (k === 'map') pmOpen(); phApp = k; callMsg = ''; if (k === 'sms') S.rdS = smsGot().length; if (k === 'notes') S.rdN = Object.keys(S.notes).length; renderPhone(); $('phl').scrollTop = 0; }
function togglePhone() { const on = !phoneOpen(); if (on && sheetOpen) closeSheet(); $('phone').style.display = on ? 'flex' : 'none'; if (on) { phApp = ''; renderPhone(); } }
press($('phb'), () => { if (started) { sfx('ui'); togglePhone(); } });
press($('ltb'), toggleLight);
$('phq').addEventListener('click', togglePhone);
$('phone').addEventListener('click', e => { if (e.target === $('phone')) togglePhone(); });
$('phx').addEventListener('click', () => { sfx('ui'); if (phApp) { phApp = ''; renderPhone(); } else togglePhone(); });
$('phk').addEventListener('click', () => { sfx('ui'); phApp = ''; renderPhone(); });

/* ---------- 가구 옮기기 ----------
   거처를 꾸미는 기능의 첫 조각. 가구를 끌어다 다른 자리에 놓는다. 문 앞에 놓으면 감염자가 못 지나간다.
   옮긴 자리는 S.mv에 가구 id별로 남는다(같은 층 안에서만). 제작한 가구나 울타리도 나중에 같은 틀에 얹는다. */
let hold = null;
const MV = { desk: 1, sdesk: 1, table: 1, sofa: 1, closet: 1, shoe: 1, lshelf: 1, counter: 1, books: 1, fridge: 1, trash: 1, prop: 1 }, HEAVY = { closet: 1, fridge: 1, counter: 1, lshelf: 1, books: 1 };
const canMove = o => !!o && MV[o.k] && (!o.v || o.v === 'plant' || o.v === 'pp') && !o.fix;
function frontTile() { const a = pl.dir * Math.PI / 4, px = Math.floor(pl.x), py = Math.floor(pl.y); for (const r of [0.9, 1.3, 1.7]) { const tx = Math.floor(pl.x + Math.cos(a) * r), ty = Math.floor(pl.y + Math.sin(a) * r); if (tx !== px || ty !== py) return [tx, ty]; } return [px + 1, py]; }
function grab(o) {
  if (!canMove(o) || hold) return; hold = o; IN.o[o.y * IN.w + o.x] = null; visKey = ''; flowT = 0;
  if (!S.fl.mvTip) { S.fl.mvTip = 1; toast('끌고 가서 큰 버튼으로 내려놓는다. 문 앞을 막을 수도 있다. 끄는 소리가 난다.', 4600); }
}
function placeHold(force) {
  if (!hold) return; const w = IN.w; let [tx, ty] = frontTile();
  const free = (x, y) => tileAt(x, y) === 1 && !IN.o[y * w + x] && !(Math.floor(pl.x) === x && Math.floor(pl.y) === y) && !zoms.some(z => Math.floor(z.x) === x && Math.floor(z.y) === y);
  if (!free(tx, ty)) {
    if (!force) { toast('여기는 못 놓는다.'); return; }
    let ok = false; for (let r = 1; r < 6 && !ok; r++) for (let dy = -r; dy <= r && !ok; dy++) for (let dx = -r; dx <= r && !ok; dx++) if (free(Math.floor(pl.x) + dx, Math.floor(pl.y) + dy)) { tx = Math.floor(pl.x) + dx; ty = Math.floor(pl.y) + dy; ok = true; }
    if (!ok) return;
  }
  hold.x = tx; hold.y = ty; IN.o[ty * w + tx] = hold; S.mv[hold.id] = [tx, ty]; hold = null; visKey = ''; flowT = 0; save();
}
$('mvb').addEventListener('click', () => { if (target && target.o && !busy && !sheetOpen) grab(target.o); });

/* ---------- 2막: 정왕역까지 ----------
   바깥 지도의 실제 장소(지도 데이터의 역, 편의점, 약국, 주유소, 지구대)에 들어갈 수 있다. 안은 생활관과 같은 방식으로 돈다.
   열차를 움직이려면 셋이 필요하다: 기관사 열쇠(역무실), 전기(주유소 경유 → 기계실 발전기), 선로(승강장의 손수레 치우기). */
let PLACES = [], wz = [], wzT = 0, trainAsk = 0;
function setupPlaces() {
  const st = M.pois.find(p => p.k === 'station'); if (!st || !TIP) return;
  const ax = (TIP.bb[0] + TIP.bb[2]) / 2, ay = (TIP.bb[1] + TIP.bb[3]) / 2, bx = st.x, by = st.y, at = t => [ax + (bx - ax) * t, ay + (by - ay) * t], used = new Set();
  const spot = (x, y) => { const b = insideBuilding(x, y); if (!b) return [x, y]; let best = null, bd = 1e9; for (const r of M.roads) for (let i = 0; i < r.p.length; i += 2) { const d = Math.hypot(r.p[i] - x, r.p[i + 1] - y); if (d < bd && !insideBuilding(r.p[i], r.p[i + 1])) { bd = d; best = [r.p[i], r.p[i + 1]]; } } return best || [x, y]; };
  const pick = (k, t) => { const c = at(t); let best = null, bd = 1e9; for (const p of M.pois) { if (p.k !== k || used.has(p)) continue; const d = Math.hypot(p.x - c[0], p.y - c[1]); if (d < bd) { bd = d; best = p; } } if (best) used.add(best); return best; };
  const add = (f, n, p) => { if (!p) return; const s = spot(p.x, p.y); PLACES.push({ f, n, x: s[0], y: s[1] }); };
  add('st1', '정왕역', st); GAS.map(q => ({ n: q[0] + ' 주유소', x: q[1], y: q[2] })).sort((p, q) => Math.hypot(p.x - ax, p.y - ay) - Math.hypot(q.x - ax, q.y - ay)).forEach((q, i) => { const f = 'gs' + (i ? i + 1 : ''); PLAN[f] = PLAN.gs; PLN[f] = q.n; add(f, q.n, q); });   // 나머지 가게는 이제 건물마다 들어간다
}
function enterPlace(p) {
  fade(p.n + '에 들어갔다.', () => { S.wx = pl.x; S.wy = pl.y; S.scene = 'in'; wz.length = 0; if (p.f === 'st1' && !S.fl.seenSt) { S.fl.seenSt = 1; logAdd('정왕역에 도착했다.'); } switchFloor(p.f); });
}
function act2(k) {
  const I = id => S.inv.indexOf(id);
  if (k === 'gen') {
    if (S.fl.power) return toast('발전기는 이미 돌고 있다.'); if (I('diesel') < 0) return toast('연료통이 비어 있다. 경유가 있어야 한다. 주유소에 있을 것이다.', 3600);
    S.inv.splice(I('diesel'), 1); S.fl.power = 1; noise(pl.x, pl.y, 14, true); toast('발전기가 돈다. 역에 불이 들어왔다. 꽤 시끄럽다.', 3600); logAdd('역 기계실 발전기에 경유를 넣었다. 불이 들어왔다.'); save(); return;
  }
  if (k === 'track') {
    if (S.fl.track) return toast('선로는 이미 비어 있다.');
    toast('손수레를 선로 밖으로 끌어낸다. 바퀴 소리가 승강장에 울린다.', 3200); noise(pl.x, pl.y, 18, true);
    startBusy(8, () => { S.fl.track = 1; noise(pl.x, pl.y, 18, true); toast('선로가 비었다.'); logAdd('승강장 선로를 막고 있던 손수레를 치웠다.'); save(); }, 'track', '손수레 끌어내는 중'); return;
  }
  if (k === 'train') {
    const need = []; if (I('trainkey') < 0) need.push('기관사 열쇠'); if (!S.fl.power) need.push('전기'); if (!S.fl.track) need.push('선로 정리');
    if (need.length) return toast('아직 못 움직인다. 필요한 것: ' + need.join(', '), 3600);
    if (!(trainAsk > Date.now())) { trainAsk = Date.now() + 8000; return toast('열차가 떠나면 정왕동으로는 못 돌아온다. 챙길 걸 다 챙겼으면 한 번 더 누른다.', 5200); }
    S.fl.act2 = 1; S.fl.left = 1; logAdd('정왕역에서 열차를 출발시켰다. 2막 끝.'); sfx('train'); CARDS = END2.slice(0, 3).concat(endExtra(), END2.slice(3)); CARDS.e2 = 1; CARDS.forEach((c, i) => { if (!c.art) c.art = E2ART[i < 3 ? i : 3]; }); storyI = 0; started = false; showStory(); save();
  }
}
/* SOS: 옥상이나 바닥에 써 놓은 글씨. 가까이 가면 눈에 띄고, 그 건물에 사람이 있다 */
/* ---------- 락카 글씨 ----------
   손으로 뿌려 쓴 글씨를 획으로 만든다. 한글은 자모 획을 음절 틀에 끼워 맞춘다. 쓸 때마다 씨앗값이 달라서 같은 글자도 다르게 나온다. */
const circ = (cx, cy, rx, ry) => { const L = []; for (let i = 0; i <= 11; i++) { const a = i / 11 * 6.2832 - 1.2; L.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return L; };
const JC = {
  'ㄱ': [[[.08, .14], [.9, .14], [.82, .92]]], 'ㄴ': [[[.14, .08], [.14, .86], [.92, .86]]], 'ㄷ': [[[.9, .14], [.14, .14], [.14, .86], [.92, .86]]],
  'ㄹ': [[[.1, .1], [.88, .1], [.88, .5], [.12, .5], [.12, .9], [.92, .9]]], 'ㅁ': [[[.14, .14], [.86, .14], [.86, .86], [.14, .86], [.14, .14]]],
  'ㅂ': [[[.14, .06], [.14, .88], [.86, .88], [.86, .06]], [[.14, .46], [.86, .46]]], 'ㅅ': [[[.5, .08], [.08, .92]], [[.42, .4], [.92, .92]]],
  'ㅆ': [[[.28, .1], [.04, .9]], [[.24, .4], [.48, .9]], [[.76, .1], [.52, .9]], [[.72, .4], [.96, .9]]], 'ㅇ': [circ(.5, .5, .4, .4)],
  'ㅈ': [[[.08, .14], [.92, .14]], [[.5, .14], [.08, .92]], [[.44, .45], [.92, .92]]], 'ㅊ': [[[.5, 0], [.5, .14]], [[.08, .24], [.92, .24]], [[.5, .24], [.08, .94]], [[.44, .52], [.92, .94]]],
  'ㅋ': [[[.08, .14], [.9, .14], [.82, .92]], [[.1, .5], [.84, .5]]], 'ㅌ': [[[.9, .12], [.14, .12], [.14, .88], [.92, .88]], [[.14, .5], [.84, .5]]],
  'ㅍ': [[[.06, .14], [.94, .14]], [[.3, .14], [.3, .86]], [[.7, .14], [.7, .86]], [[.06, .86], [.94, .86]]], 'ㅎ': [[[.5, 0], [.5, .12]], [[.1, .24], [.9, .24]], circ(.5, .66, .3, .28)],
};
JC['ㄲ'] = JC['ㄱ']; JC['ㄸ'] = JC['ㄷ']; JC['ㅃ'] = JC['ㅂ']; JC['ㅉ'] = JC['ㅈ'];
const JV = {   // 세로 모음
  'ㅏ': [[[.35, 0], [.35, 1]], [[.35, .5], [.95, .5]]], 'ㅐ': [[[.2, .04], [.2, .96]], [[.2, .5], [.72, .5]], [[.72, 0], [.72, 1]]], 'ㅑ': [[[.35, 0], [.35, 1]], [[.35, .34], [.95, .34]], [[.35, .66], [.95, .66]]],
  'ㅓ': [[[.7, 0], [.7, 1]], [[.05, .5], [.7, .5]]], 'ㅔ': [[[.05, .5], [.4, .5]], [[.4, .04], [.4, .96]], [[.85, 0], [.85, 1]]], 'ㅕ': [[[.7, 0], [.7, 1]], [[.05, .34], [.7, .34]], [[.05, .66], [.7, .66]]], 'ㅣ': [[[.5, 0], [.5, 1]]],
};
JV['ㅒ'] = JV['ㅐ']; JV['ㅖ'] = JV['ㅔ'];
const JH = {   // 가로 모음
  'ㅗ': [[[.5, .05], [.5, .6]], [[.03, .6], [.97, .6]]], 'ㅛ': [[[.34, .05], [.34, .6]], [[.66, .05], [.66, .6]], [[.03, .6], [.97, .6]]],
  'ㅜ': [[[.03, .35], [.97, .35]], [[.5, .35], [.5, 1]]], 'ㅠ': [[[.03, .35], [.97, .35]], [[.34, .35], [.3, 1]], [[.66, .35], [.66, 1]]], 'ㅡ': [[[.03, .5], [.97, .5]]],
};
const JX = { 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ' };
const JL = {   // 라틴 글자, 숫자, 화살표
  S: [[[.85, .2], [.62, .05], [.32, .06], [.14, .24], [.3, .44], [.7, .56], [.86, .76], [.68, .94], [.36, .95], [.12, .8]]], O: [circ(.5, .5, .4, .46)], '0': [circ(.5, .5, .36, .46)],
  F: [[[.86, .08], [.2, .08], [.2, .95]], [[.2, .5], [.72, .5]]], X: [[[.12, .08], [.88, .94]], [[.88, .08], [.12, .94]]],
  '1': [[[.28, .26], [.56, .05], [.56, .95]]], '2': [[[.14, .26], [.34, .07], [.66, .07], [.86, .26], [.8, .46], [.14, .93], [.9, .93]]], '3': [[[.15, .1], [.82, .1], [.46, .45], [.8, .56], [.86, .8], [.6, .95], [.15, .86]]],
  '4': [[[.68, .95], [.68, .05], [.12, .66], [.92, .66]]], '5': [[[.84, .08], [.24, .08], [.2, .46], [.6, .4], [.86, .6], [.8, .85], [.5, .95], [.15, .86]]],
  '6': [[[.8, .1], [.4, .3], [.18, .62], [.3, .9], [.62, .94], [.84, .74], [.66, .52], [.24, .58]]], '7': [[[.12, .08], [.88, .08], [.42, .95]]], '8': [circ(.5, .28, .3, .22), circ(.5, .72, .36, .24)],
  '9': [[[.76, .42], [.34, .48], [.16, .26], [.38, .06], [.7, .1], [.82, .38], [.6, .7], [.2, .9]]], '!': [[[.5, .05], [.5, .66]], [[.5, .88], [.5, .94]]], '-': [[[.15, .5], [.85, .5]]], '.': [[[.5, .86], [.5, .94]]],
  '↑': [[[.5, .96], [.5, .06]], [[.16, .4], [.5, .06], [.84, .4]]], '↓': [[[.5, .04], [.5, .94]], [[.16, .6], [.5, .94], [.84, .6]]], '→': [[[.04, .5], [.96, .5]], [[.62, .18], [.96, .5], [.62, .82]]], '←': [[[.96, .5], [.04, .5]], [[.38, .18], [.04, .5], [.38, .82]]],
};
const fit = (G, b) => G.map(L => L.map(p => [b[0] + p[0] * (b[2] - b[0]), b[1] + p[1] * (b[3] - b[1])]));
const GLY = {};
function glyph(ch) {
  if (GLY[ch] !== undefined) return GLY[ch]; let G = null; const c = ch.charCodeAt(0) - 0xAC00;
  if (c >= 0 && c < 11172) {
    const ci = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[(c / 588) | 0], vi = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'[((c % 588) / 28) | 0], ji = ' ㄱㄲㄱㄴㄴㄴㄷㄹㄹㄹㄹㄹㄹㄹㄹㅁㅂㅂㅅㅆㅇㅈㅊㅋㅌㅍㅎ'[c % 28], jo = ji !== ' ';
    let s = [];
    if (JX[vi]) { s = s.concat(fit(JC[ci], jo ? [.04, 0, .56, .36] : [.04, .02, .58, .5]), fit(JH[JX[vi][0]], jo ? [0, .34, .62, .64] : [0, .48, .64, 1]), fit(JV[JX[vi][1]], jo ? [.62, 0, 1, .62] : [.62, 0, 1, 1])); if (jo) s = s.concat(fit(JC[ji], [.14, .68, .96, 1])); }
    else if (JV[vi]) { s = s.concat(fit(JC[ci], jo ? [.04, .04, .56, .54] : [.04, .1, .58, .9]), fit(JV[vi], jo ? [.58, 0, 1, .6] : [.58, 0, 1, 1])); if (jo) s = s.concat(fit(JC[ji], [.14, .64, .96, 1])); }
    else { s = s.concat(fit(JC[ci], jo ? [.2, 0, .8, .36] : [.16, 0, .84, .5]), fit(JH[vi], jo ? [0, .36, 1, .66] : [0, .5, 1, 1])); if (jo) s = s.concat(fit(JC[ji], [.16, .68, .84, 1])); }
    G = { w: 1, s };
  } else if (JL[ch]) G = { w: ch === '↑' || ch === '↓' || ch === '→' || ch === '←' ? 0.7 : ch === '.' || ch === '!' || ch === '1' ? 0.4 : 0.62, s: JL[ch] };
  return GLY[ch] = G;
}
/* o: seed 씨앗, jit 손떨림, vary 글자 크기 들쭉날쭉, tilt 기울기 흔들림, drip 흘러내릴 확률(벽에만) */
function mkSpray(text, o) {
  o = o || {}; const R = mulberry(strHash('sp' + (o.seed || 0) + text)), jit = o.jit == null ? 0.045 : o.jit, S = []; let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 0.42; continue; } const G = glyph(ch); if (!G) { x += 0.4; continue; }
    const gw = G.w, sc = 1 + (R() - 0.5) * (o.vary == null ? 0.16 : o.vary), dy = (R() - 0.5) * 0.14, rot = (R() - 0.5) * (o.tilt == null ? 0.14 : o.tilt), cs = Math.cos(rot), sn = Math.sin(rot);
    for (const L of G.s) { const P = []; for (const p of L) { const px = (p[0] - 0.5) * gw * sc, py = (p[1] - 0.5) * sc; P.push(x + gw * sc / 2 + px * cs - py * sn + (R() - 0.5) * jit, 0.5 + dy + px * sn + py * cs + (R() - 0.5) * jit); }
      S.push({ P, w: 0.85 + R() * 0.35, drip: R() < (o.drip || 0) ? 0.15 + R() * 0.6 : 0, dots: R() < 0.5 ? [R(), R(), R()] : null }); }
    x += gw * sc + 0.13 + (R() - 0.5) * 0.06;
  }
  return { S, w: Math.max(0.1, x - 0.13) };
}
function drawSpray(c, sp, size, col, lw) {             // (0,0)이 글씨 왼쪽 위, size가 글자 높이
  const W = size * (lw || 0.1); c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.fillStyle = col;
  for (const pass of [0, 1]) { c.globalAlpha = pass ? 0.94 : 0.06; for (const s of sp.S) { c.lineWidth = W * s.w * (pass ? 1 : 1.9); c.beginPath(); c.moveTo(s.P[0] * size, s.P[1] * size); for (let i = 2; i < s.P.length; i += 2) c.lineTo(s.P[i] * size, s.P[i + 1] * size); if (s.P.length === 2) c.lineTo(s.P[0] * size + 0.01, s.P[1] * size); c.stroke(); } }
  for (const s of sp.S) {
    if (s.drip) { let bi = 0; for (let i = 0; i < s.P.length; i += 2) if (s.P[i + 1] > s.P[bi + 1]) bi = i; const x = s.P[bi] * size, y = s.P[bi + 1] * size; c.globalAlpha = 0.9; c.lineWidth = W * 0.36; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + s.drip * size); c.stroke(); c.beginPath(); c.arc(x, y + s.drip * size, W * 0.28, 0, 7); c.fill(); }
    if (s.dots) { c.globalAlpha = 0.5; const i = ((s.dots[0] * (s.P.length / 2)) | 0) * 2; c.beginPath(); c.arc(s.P[i] * size + (s.dots[1] - 0.5) * W * 5, s.P[i + 1] * size + (s.dots[2] - 0.5) * W * 5, W * (0.18 + s.dots[1] * 0.3), 0, 7); c.fill(); }
  }
  c.restore();
}
/* 바깥의 락카칠: 벽, 옥상, 바닥. SOS는 그 건물에 사람이 있다는 뜻이고 나머지는 지나간 사람들이 남긴 말이다 */
const RED = ['#b3241c', '#a81f1a', '#bf2a1f', '#9c1c18'];
const SOSL = [
  { id: 'sos1', b: 733, npc: 'sujin', see: '건물 벽에 빨간 락카로 뭐라고 써 있다. 옥상에 사람이 있다는 얘기다.', marks: [['roof', 'SOS', 0, { seed: 3, jit: 0.07 }], ['wall', '옥상에 사람 있음 ↑', 1.5, { seed: 5, drip: 0.5 }], ['ground', 'SOS', 3.4, { seed: 9, jit: 0.09, vary: 0.3 }, -0.5]] },
  { id: 'sos2', b: 786, npc: 'hyunwoo', see: '호텔 벽에 빨간 락카로 502 살려주세요라고 써 있다.', marks: [['wall', '502 살려주세요', 1.7, { seed: 2, drip: 0.6, tilt: 0.22 }], ['ground', '502 ↑', 2.6, { seed: 4, jit: 0.08 }, -0.9]] },
  { id: 'sos3', b: 771, npc: 'junho', see: '바닥에 빨간 락카로 SOS 3층이라고 써 있다.', marks: [['ground', 'SOS 3층', 3.0, { seed: 7, jit: 0.12, vary: 0.45, tilt: 0.4 }, -0.7], ['wall', '피시방에 애들 있음', 1.3, { seed: 8, drip: 0.3, vary: 0.3 }]] },
];
const AMB = ['들어가지 마', '안에 감염자', '다 털림', '여기 사람 있음', '살려주세요', '문 열지 마', '헬기 안 옴', '개강 언제 함', '출석 인정 좀', 'X', '엄마 학교로 감', '조용히', '물 주세요', '위층에 있음 ↑', '3.2', '닫아 둠', '역으로 감 →', '여기 다 죽음'];
const GFG = []; let gfOk = false;
function freeSpot(b, r, a0) { const free = (x, y) => { for (let a = 0; a < 6.28; a += 0.785) if (insideBuilding(x + Math.cos(a) * r, y + Math.sin(a) * r) || blocked(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false; return !insideBuilding(x, y); };
  for (let d = 8; d < 70; d += 2) for (let a = a0; a < a0 + 6.3; a += 0.4) { const x = b.cx + Math.cos(a) * d, y = b.cy + Math.sin(a) * d; if (free(x, y)) return [x, y]; } return null; }
function gfWall(b, text, size, o, col) { if (!b.walls || !b.walls.length || b.vol) return false; const C = b.walls.filter(q => q.len >= 7), A = C.length ? C : b.walls, wl = A.reduce((m, q) => q.dep > m.dep ? q : m, A[0]), sp = mkSpray(text, o); if (wl.len < 5) return false;   // 카메라에 제일 가까운 긴 벽: 제 건물에 가려질 일이 없다
  const sz = Math.min(size, (wl.len - 1) / sp.w), t0 = 0.5 + (wl.len - 1 - sp.w * sz) * hr(b.i, 71); (b.gf || (b.gf = [])).push({ k: 'wall', wl, sp, size: sz, col, t0, z0: Math.min(b.h - 0.3, 1.1 + sz + hr(b.i, 72) * 0.9) }); return true; }
function gfInit() { gfOk = true;
  for (const q of SOSL) { const b = M.blds[q.b]; if (!b) continue; q.at = [b.cx, b.cy];
    for (const m of q.marks) { const col = RED[(hr(q.b, m[1].length) * RED.length) | 0]; if (m[0] === 'roof') (b.gf || (b.gf = [])).push({ k: 'roof', sp: mkSpray(m[1], m[3]), size: clamp(Math.sqrt(b.area) / 3.4, 4, 8), col }); else if (m[0] === 'wall') gfWall(b, m[1], m[2], m[3], col); else { const a = freeSpot(b, m[2] * 0.9, 0.6 + m[1].length); if (a) GFG.push({ x: a[0], y: a[1], sp: mkSpray(m[1], m[3]), size: m[2], col, rot: m[4] }); } } }
  for (const b of M.blds) { if (!b.z49 || b.gf || hr(b.i, 77) > 0.24) continue; const t = AMB[(hr(b.i, 78) * AMB.length) | 0], r = hr(b.i, 79), col = r < 0.78 ? RED[(r * 40 | 0) % RED.length] : r < 0.9 ? '#22262b' : '#ece8de'; gfWall(b, t, 1.0 + hr(b.i, 80) * 0.8, { seed: b.i, drip: 0.45, vary: 0.25, tilt: 0.2, jit: 0.06 }, col); }
}
function gfDraw(b) { for (const m of b.gf) { g.save();
    if (m.k === 'roof') { g.setTransform(D * Z, D * Z * 0.5, -D * Z, D * Z * 0.5, D * OX + PAD, D * (OY - (flat ? Math.min(b.h, 4) : b.h) * HK * Z) + PAD); g.translate(b.cx, b.cy); g.rotate(-Math.PI / 4); g.translate(-m.sp.w * m.size / 2, -m.size / 2); drawSpray(g, m.sp, m.size, m.col, 0.12); }
    else if (Z >= 6) { const P = b.p, wl = m.wl, x0 = P[2 * wl.j], y0 = P[2 * wl.j + 1], ux = (P[2 * wl.i] - x0) / wl.len, uy = (P[2 * wl.i + 1] - y0) / wl.len; g.setTransform(D * (ux - uy) * Z, D * (ux + uy) * Z * 0.5, 0, D * HK * Z, D * SX(x0, y0) + PAD, D * (SY(x0, y0) - m.z0 * HK * Z) + PAD); g.translate(m.t0, 0); drawSpray(g, m.sp, m.size, m.col); }
    g.restore(); } screen(); }
function gfGround() { if (!gfOk) gfInit(); for (const m of GFG) { const sx = SX(m.x, m.y), sy = SY(m.x, m.y); if (sx < -260 || sx > W + 260 || sy < -140 || sy > H + 140) continue; g.save(); g.setTransform(D * Z, D * Z * 0.5, -D * Z, D * Z * 0.5, D * OX + PAD, D * OY + PAD); g.translate(m.x, m.y); g.rotate(m.rot == null ? -Math.PI / 4 : m.rot); g.translate(-m.sp.w * m.size / 2, -m.size / 2); drawSpray(g, m.sp, m.size, m.col, 0.12); g.restore(); } screen(); }
function sosTick() { if (!S.fl.act1) return; if (!S.fl.in49 && IN49()) { const c = A49C(); if (c && Math.hypot(c[0] - pl.x, c[1] - pl.y) < 170) { S.fl.in49 = 1; toast('49블럭이다. 가게 간판 불이 전부 꺼져 있다.', 4200); logAdd('49블럭에 들어왔다. 술집이랑 노래방이 많은 골목이다.'); } }
  if (!gfOk) gfInit(); for (const q of SOSL) { if (S.fl[q.id]) continue; const a = q.at; if (a && Math.hypot(a[0] - pl.x, a[1] - pl.y) < 48) { S.fl[q.id] = 1; toast(q.see, 4200); logAdd(q.see); save(); } } }
/* 바깥에서 자리를 지키는 사연 있는 감염자: [기준 건물 찾기, 건물 중심에서 얼마나 떨어져 설지] */
const WSP = { mascot: [() => A49C(), 0], rider: [() => { const b = M.blds.find(q => q.shops && q.shops.some(v => v.n === '호텔 엘리시움')); return b ? [b.cx, b.cy] : null; }, 0] }, WSPC = {};
function A49C() { const A = M.blds.filter(b => b.z49); if (!A.length) return null; let x = 0, y = 0; for (const b of A) { x += b.cx; y += b.cy; } return [x / A.length, y / A.length]; }
let in49T = 0, in49V = false; function IN49() { if (performance.now() > in49T) { in49T = performance.now() + 1500; const c = A49C(); in49V = !!c && Math.hypot(c[0] - pl.x, c[1] - pl.y) < 230; } return in49V; }
function wspAt(id) { if (id in WSPC) return WSPC[id]; const c = WSP[id][0](); let r = null; if (c) for (let d = 0; d < 60 && !r; d += 2) for (let a = 0; a < 6.28 && !r; a += 0.5) { const x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d; if (!insideBuilding(x, y) && !blocked(x, y)) r = [x, y]; } return WSPC[id] = r; }
/* 바깥의 감염자: 저장하지 않고 주변에만 둔다. 역에 가까울수록 많다 */
function worldTick(dt) {
  if (atkCd > 0) atkCd -= dt; if (hitT > 0) hitT -= dt;
  const st = PLACES[0], ds = st ? Math.hypot(st.x - pl.x, st.y - pl.y) : 1500, want = S.fl.act1 ? Math.round(4 + 9 * (1 - Math.min(1, ds / 1500))) + (RIDE && VT[RIDE.t].noise > 6 && Math.abs(RS) > 2 ? 4 : 0) : 0, shell = RIDE && !VT[RIDE.t].open && RIDE.hp > 25;
  if (LURE) { LURE.t -= dt; LURE.s = (LURE.s || 0) - dt; if (LURE.s <= 0) { LURE.s = LURE.al ? 0.5 : 0.35 + Math.random() * 0.5; const dd = Math.hypot(LURE.x - pl.x, LURE.y - pl.y); if (dd < 90 && !LURE.q) sfx(LURE.al ? 'alarm' : 'bang', clamp(1.2 - dd / 80, 0.15, 1)); for (const z of wz) if (Math.hypot(LURE.x - z.x, LURE.y - z.y) < (LURE.q ? 26 : 60)) { z.st = 'chase'; z.mem = 3; } } if (LURE.t <= 0) LURE = null; }
  wzT -= dt;
  if (wzT <= 0) { wzT = 1.2;
    for (let i = wz.length - 1; i >= 0; i--) if (Math.hypot(wz[i].x - pl.x, wz[i].y - pl.y) > 75) wz.splice(i, 1);
    sosTick();
    if (S.fl.act1) for (const id in WSP) { if (S.fl['zk_' + id] || wz.some(z => z.zs === id)) continue; const a = wspAt(id); if (!a) continue; const d = Math.hypot(a[0] - pl.x, a[1] - pl.y); if (d < 62 && d > 12) { const D = ZSTORY[id]; wz.push({ wz: 1, x: a[0], y: a[1], hp: D.hp, mh: D.hp, who: D.who, k: D.k, zs: id, st: 'idle', dir: 2, step: 0, stun: 0, cd: 0, mem: 0, wt: 2, wa: 0, keep: 1 }); } }
    if (wz.length < want) { const a = Math.random() * 6.283, r = 42 + Math.random() * 14, x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r; if (!insideBuilding(x, y) && !blocked(x, y)) { const k = zkRoll(Math.random(), IN49()), z = { wz: 1, x, y, hp: k ? ZK[k].hp : 100, st: 'idle', dir: (Math.random() * 8) | 0, step: 0, stun: 0, cd: 0, mem: 0, wt: Math.random() * 3, wa: a + 3.14 }; if (k) { z.k = k; z.mh = z.hp; } wz.push(z); } }
  }
  const mask = S.inv.indexOf('mask') >= 0;
  for (const z of wz) {
    if (z.at > 0) z.at -= dt; if (z.hb > 0) z.hb -= dt;
    if (z.stun > 0) { z.stun -= dt; z.wu = 0; continue; } if (z.cd > 0) z.cd -= dt;
    const dx = pl.x - z.x, dy = pl.y - z.y, d = Math.hypot(dx, dy);
    if (z.wu > 0) { z.wu -= dt; if (z.wu <= 0) zHit(z, d); continue; }
    if (z.st === 'chase' && d < 13) { z.gt = (z.gt || 1 + Math.random() * 3) - dt; if (z.gt <= 0) { z.gt = 3 + Math.random() * 5; sfx('groan', clamp(1.3 - d / 11, 0.15, 1)); } }
    if (d < 16 * SEEK * (performance.now() < scentEnd ? 0.12 : 1)) { if (z.st !== 'chase' && d < 14) zScream(z); z.st = 'chase'; z.mem = 7; if (d < 1.8 && !shell) S.inf = Math.min(100, S.inf + (mask ? 0.25 : 1.2) * dt); } else if (z.st === 'chase') { z.mem -= dt; if (z.mem <= 0) z.st = 'idle'; }
    if (z.st === 'chase' && d < (shell ? 1.75 : RIDE ? 1.15 : 0.8)) { if (shell) { const h0 = RIDE.hp; RIDE.hp = Math.max(0, RIDE.hp - dt * 1.3); z.step += dt * 9; if (Math.random() < dt * 1.2) sfx('bang', 0.6); if (h0 > 25 && RIDE.hp <= 25) toast('창이 다 깨졌다. 이제 차 안도 안전하지 않다.', 3600); } else if (z.cd <= 0) zWind(z); continue; }
    let vx, vy, sp; if (z.st === 'chase') { const lu = LURE && d > 4 && Math.hypot(LURE.x - z.x, LURE.y - z.y) < 70 ? LURE : null; if (lu) { const lx = lu.x - z.x, ly = lu.y - z.y, ld = Math.hypot(lx, ly) || 1; if (ld < 1.8) { z.step += dt * 5; continue; } vx = lx / ld; vy = ly / ld; } else { vx = dx / d; vy = dy / d; } sp = 2.5 * zsp(z); } else { z.wt -= dt; if (z.wt <= 0) { z.wt = 2 + Math.random() * 4; z.wa += (Math.random() - 0.5) * 2; } vx = Math.cos(z.wa); vy = Math.sin(z.wa); sp = 0.6; }
    const nx = z.x + vx * sp * dt, ny = z.y + vy * sp * dt, bad = (x, y) => !!insideBuilding(x, y) || blocked(x, y);
    if (!bad(nx, ny)) { z.x = nx; z.y = ny; } else if (!bad(nx, z.y)) z.x = nx; else if (!bad(z.x, ny)) z.y = ny; else z.wa += 1.5;
    z.step += sp * dt / 1.6 * 6.283; z.dir = ((Math.round(Math.atan2(vy, vx) / (Math.PI / 4)) % 8) + 8) % 8;
  }
}
function drawWz(z) {
  g.fillStyle = 'rgba(20,26,34,.3)'; g.beginPath(); g.ellipse(SX(z.x, z.y), SY(z.x, z.y), Z * 0.42, Z * 0.21, 0, 0, 7); g.fill();
  zBlit(z); if (z.wu > 0) bangs.push([z.x, z.y]); if (z.hb > 0 && z.hp > 0) bars.push([z.x, z.y, z.hp / (z.mh || 100)]);
}
const propCache = new Map(), tmpP = [];
/* ---------- 탈것 ----------
   길가와 주차장의 차는 전부 진짜 물건이다: 문이 잠겼는지, 열쇠가 어디 있는지, 기름이 얼마나 남았는지가 차마다 다르다.
   굴러가는 건 소리가 난다. 엔진 소리는 멀리까지 감염자를 깨운다. 자전거만 조용하다. */
const VT = {
  mini: { n: '경차', L: 3.6, W: 1.6, H: 1.5, max: 12, acc: 5, noise: 11, tank: 30, mpl: 190, room: 'car' },
  sedan: { n: '승용차', L: 4.6, W: 1.8, H: 1.4, max: 15, acc: 6, noise: 12, tank: 50, mpl: 150, room: 'car' },
  suv: { n: 'SUV', L: 4.6, W: 1.9, H: 1.65, max: 14, acc: 5.5, noise: 13, tank: 55, mpl: 125, room: 'car' },
  taxi: { n: '택시', L: 4.6, W: 1.8, H: 1.5, max: 15, acc: 6, noise: 12, tank: 50, mpl: 150, room: 'taxi' },
  truck: { n: '1톤 트럭', L: 5.0, W: 1.75, H: 2.0, max: 12, acc: 4, noise: 15, tank: 55, mpl: 110, room: 'truck', bed: '짐칸' },
  van: { n: '승합차', L: 5.0, W: 1.9, H: 1.95, max: 13, acc: 4.5, noise: 14, tank: 60, mpl: 115, room: 'van' },
  kid: { n: '어린이집 차', L: 5.0, W: 1.9, H: 1.95, max: 13, acc: 4.5, noise: 14, tank: 60, mpl: 115, room: 'kid' },
  police: { n: '순찰차', L: 4.6, W: 1.8, H: 1.5, max: 16, acc: 6.5, noise: 12, tank: 50, mpl: 150, room: 'police' },
  amb: { n: '구급차', L: 5.2, W: 1.9, H: 2.2, max: 14, acc: 5, noise: 14, tank: 60, mpl: 115, room: 'amb' },
  bus: { n: '마을버스', L: 7.4, W: 2.3, H: 2.9, max: 0, acc: 0, noise: 0, tank: 0, mpl: 1, room: 'bus', fix: 1, bed: '승객 짐' },
  moto: { n: '배달 오토바이', L: 1.9, W: 0.7, H: 1.3, max: 15, acc: 7, noise: 15, tank: 8, mpl: 320, room: 'moto', open: 1, bed: '배달통' },
  kick: { n: '전동킥보드', L: 1.1, W: 0.5, H: 1.2, max: 6.2, acc: 5, noise: 4, tank: 100, mpl: 16, open: 1, elec: 1 },
  bike: { n: '자전거', L: 1.7, W: 0.55, H: 1.05, max: 6.6, acc: 4, noise: 1.5, tank: 0, mpl: 1, open: 1, pedal: 1 },
};
const VCOL = [['#e9eaec', '흰색'], ['#2b2f35', '검은색'], ['#8d9297', '회색'], ['#b5332a', '빨간'], ['#3a5f8a', '파란'], ['#d9d6cf', '진주색'], ['#4f6f55', '초록'], ['#c9ccd0', '은색']];
const VFIX = { taxi: [['#c9ccd0', '은색'], ['#e08a2c', '주황'], ['#e9eaec', '흰색']], truck: [['#e9eaec', '흰색'], ['#3f6fb0', '파란']], kid: [['#e9b62a', '노란']], police: [['#f1f2f4', '']], amb: [['#f1f2f4', '']], bus: [['#4f9a5a', '']], kick: [['#3fbf8f', '민트색'], ['#d9d13a', '노란'], ['#7a4fd0', '보라색']], bike: [['#3a5f8a', '파란'], ['#b5332a', '빨간'], ['#3fbf8f', '공유'], ['#2b2f35', '검은']], moto: [['#b5332a', '빨간'], ['#2b2f35', '검은'], ['#e9eaec', '흰']] };
let RIDE = null, RS = 0, engT = 0, nzT = 0, drvT = 0, LURE = null, VMOV = [], SPEC = [], PUMPS = [];
const vcolOf = v => (VFIX[v.t] || VCOL)[v.ci % (VFIX[v.t] || VCOL).length];
const vname = v => { const c = vcolOf(v)[1]; return (c ? c + ' ' : '') + VT[v.t].n; };
function vehMake(id, t, x, y, a, hv) {
  const v = { veh: 1, pr: 30, id, t, x, y, a, v: hv, r: 1, ci: Math.floor(hv * 977) % 16 };
  const T = VT[t], q = S.veh && S.veh[id]; if (q) return Object.assign(v, q);
  const h2 = hash2(Math.round(x * 3) + 11, Math.round(y * 7)), h3 = hash2(Math.round(y * 5) + 3, Math.round(x * 11)), h4 = hash2(Math.round(x * 13), Math.round(y * 17) + 5);
  v.hp = 100; v.hw = 0; v.br = 0; v.m = 0; v.key = 0; v.lk = 0; v.al = 0; v.f = 0; v.c = 0;
  if (T.pedal) { v.c = h2 < 0.2 ? 1 : 0; v.lk = h3 < 0.45 ? 1 : 0; }                                   // 자전거: 바람 빠짐, 자물쇠
  else if (T.elec) { v.lk = h3 < 0.5 ? 1 : 0; v.f = h2 < 0.3 ? 0 : Math.round(15 + h2 * 85); }          // 킥보드: 잠금, 배터리 %
  else if (T.fix) v.c = 2;
  else if (t === 'moto') { v.c = h2 < 0.7 ? 0 : 2; v.key = h3 < 0.32 ? 1 : 0; v.f = h4 < 0.3 ? 0 : +(1 + h4 * 6).toFixed(1); }
  else { v.c = h2 < 0.52 ? 0 : h2 < 0.64 ? 1 : h2 < 0.92 ? 2 : 3;                                        // 멀쩡, 배터리 방전, 사고 난 차, 불탄 차
    v.key = v.c === 3 ? 0 : h3 < 0.13 ? 1 : h3 < 0.29 ? 2 : h3 < 0.43 ? 3 : 0;                           // 꽂혀 있음, 차 안 어딘가, 근처에 떨어져 있음, 없음
    v.lk = v.c >= 2 || v.key === 1 ? 0 : h4 < 0.8 ? 1 : 0; v.al = v.lk && hv * 7 % 1 < 0.3 ? 1 : 0;
    v.f = v.c === 3 ? 0 : h4 * 3 % 1 < 0.35 ? +(h4 * 3).toFixed(1) : Math.round(3 + (h4 * 5 % 1) * 0.45 * T.tank); }
  return v;
}
function vsave(v) { if (!S.veh) S.veh = {}; S.veh[v.id] = { t: v.t, ci: v.ci, x: +v.x.toFixed(2), y: +v.y.toFixed(2), a: +v.a.toFixed(3), c: v.c, lk: v.lk, key: v.key, al: v.al, f: +(+v.f).toFixed(2), hp: Math.round(v.hp), hw: v.hw, br: v.br, m: v.m, kd: v.kd, kg: v.kg, rk: v.rk }; }
function vehReset() { propCache.clear(); VMOV = []; RIDE = null; RS = 0; LURE = null; if (!S.veh) S.veh = {}; if (!S.keys) S.keys = {}; vehSetup();
  for (const id in S.veh) { const q = S.veh[id]; if (q.m) VMOV.push(vehMake(id, q.t, q.x, q.y, q.a, 0.5)); }
  if (S.ride) { RIDE = VMOV.find(v => v.id === S.ride) || null; if (!RIDE) S.ride = null; } rideHud(); }
const tmpV = [];
function vehNear(x, y, r, out) {                        // 근처의 탈것들
  out.length = 0; const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), d0 = Math.floor((y - r) / CELL), d1 = Math.floor((y + r) / CELL);
  for (let cy = d0; cy <= d1; cy++) for (let cx = c0; cx <= c1; cx++) for (const e of propsOf(cx, cy)) if (e.veh && !e.m && Math.abs(e.x - x) < r + 4 && Math.abs(e.y - y) < r + 4) out.push(e);
  for (const e of VMOV) if (Math.abs(e.x - x) < r + 4 && Math.abs(e.y - y) < r + 4) out.push(e);
  return out;
}
function vehHit(v, px, py, pad) {                       // 점이 차 몸통(돌아간 네모) 안에 있나. 있으면 가장 가까운 바깥쪽으로 밀어낼 양을 cp에 적는다
  const T = VT[v.t], ca = Math.cos(v.a), sa = Math.sin(v.a), dx = px - v.x, dy = py - v.y, f = dx * ca + dy * sa, r = -dx * sa + dy * ca, hl = T.L / 2 + pad, hw = T.W / 2 + pad;
  if (Math.abs(f) >= hl || Math.abs(r) >= hw) return false;
  const pf = hl - Math.abs(f), pr2 = hw - Math.abs(r); let nf = f, nr = r; if (pf < pr2) nf = Math.sign(f || 1) * hl; else nr = Math.sign(r || 1) * hw;
  cp[0] = v.x + nf * ca - nr * sa; cp[1] = v.y + nf * sa + nr * ca; return true;
}
/* 상자를 쌓아 만든 모형. 축: x 오른쪽, y 앞, z 위. 단위 m */
function vehBoxes(v, ride) {
  const t = v.t, B = [], burnt = v.c === 3, wreck = v.c === 2 || burnt, H0 = hex(burnt ? '#3b3836' : vcolOf(v)[0]), col = wreck && !burnt ? H0.map(c => c * 0.86) : H0;
  const dk = hex('#23262b'), tire = hex(burnt ? '#2a2826' : '#1d1f22'), hub = hex(burnt ? '#4a4643' : '#9aa0a6'), glass = hex(burnt || v.br ? '#20242a' : '#4d6274'), glassD = hex('#33414f'), lamp = hex(burnt ? '#4a4643' : '#f3e7b0'), red = hex(burnt ? '#4a4643' : '#c8362b'), white = hex('#f1f2f4'), grey = hex('#8d9297');
  const add = (x, y, z, hx, hy, hz, c) => B.push([x, y, z, hx, hy, hz, c]);
  const wheel = (x, y, r, w) => { if (burnt) { add(x, y, r * 0.5, w, r * 0.8, r * 0.5, tire); return; } add(x, y, r, w, r * 0.7, r, tire); add(x, y, r, w, r, r * 0.7, tire); add(x + Math.sign(x) * 0.02, y, r, w, r * 0.42, r * 0.42, hub); };
  const lights = (w, yf, yr, z) => { for (const sd of [-1, 1]) { add(sd * (w - 0.25), yf, z, 0.2, 0.02, 0.08, lamp); add(sd * (w - 0.25), yr, z + 0.04, 0.22, 0.02, 0.07, red); } add(0, yf, z - 0.04, w * 0.42, 0.02, 0.07, dk); add(0, yf + 0.03, z - 0.2, 0.22, 0.012, 0.06, t === 'taxi' || t === 'bus' ? hex('#e9c84a') : white); add(0, yr - 0.03, z - 0.14, 0.22, 0.012, 0.06, white); };
  if (t === 'mini' || t === 'sedan' || t === 'suv' || t === 'taxi' || t === 'police') {
    const mini = t === 'mini', suv = t === 'suv', hl = mini ? 1.8 : 2.3, w = mini ? 0.8 : suv ? 0.95 : 0.9, bz = suv ? 0.6 : 0.54, bh = suv ? 0.32 : 0.27, top = bz + bh;
    add(0, 0, bz, w, hl, bh, col); add(0, hl - 0.02, bz - bh + 0.1, w - 0.02, 0.07, 0.11, dk); add(0, -hl + 0.02, bz - bh + 0.1, w - 0.02, 0.07, 0.11, dk);
    const cy = mini ? -0.12 : suv ? -0.42 : -0.25, chl = mini ? 1.2 : suv ? 1.78 : 1.15, ch = mini ? 0.31 : suv ? 0.35 : 0.28, cz = top + ch;
    add(0, cy, cz, w - 0.07, chl, ch, col);
    for (const sd of [-1, 1]) { add(sd * (w - 0.06), cy, cz + 0.02, 0.012, chl - 0.2, ch - 0.11, glass); add(sd * (w - 0.055), cy + (mini ? 0 : 0.05), cz + 0.02, 0.014, 0.05, ch - 0.09, col); add(sd * (w + 0.06), cy + chl - 0.22, top + 0.16, 0.07, 0.05, 0.05, col); }
    add(0, cy + chl + 0.01, cz + 0.01, w - 0.17, 0.02, ch - 0.09, glass); add(0, cy + chl + 0.14, top + 0.07, w - 0.15, 0.13, 0.07, glassD); add(0, cy - chl - 0.01, cz + 0.01, w - 0.17, 0.02, ch - 0.09, glass);
    lights(w, hl + 0.01, -hl - 0.01, bz + 0.1);
    const wr = suv ? 0.36 : mini ? 0.28 : 0.31, wy = hl - (mini ? 0.62 : 0.85); for (const sx of [-1, 1]) for (const sy of [-1, 1]) if (!(wreck && sx < 0 && sy > 0)) wheel(sx * (w - 0.04), sy * wy, wr, 0.11);
    if (suv) for (const sd of [-1, 1]) add(sd * 0.68, cy, cz + ch + 0.02, 0.03, chl - 0.4, 0.02, dk);
    if (t === 'taxi') add(0, cy + 0.1, cz + ch + 0.07, 0.2, 0.09, 0.07, hex('#f2d24a'));
    if (t === 'police') { for (const sd of [-1, 1]) add(sd * (w + 0.006), 0, bz + 0.03, 0.006, hl - 0.25, 0.08, hex('#2f5fb0')); add(-0.24, cy + 0.1, cz + ch + 0.05, 0.22, 0.08, 0.05, hex('#c8362b')); add(0.24, cy + 0.1, cz + ch + 0.05, 0.22, 0.08, 0.05, hex('#2f5fb0')); }
    if (wreck && !burnt) add(0, hl - 0.75, top + 0.12, w - 0.1, 0.5, 0.025, col.map(c => c * 0.8));   // 들린 보닛
  } else if (t === 'van' || t === 'kid' || t === 'amb') {
    const hl = t === 'amb' ? 2.6 : 2.5, w = 0.95, top = t === 'amb' ? 2.1 : 1.88;
    add(0, -0.18, (0.3 + top) / 2, w, hl - 0.18, (top - 0.3) / 2, col); add(0, hl - 0.2, 0.74, w - 0.02, 0.2, 0.44, col); add(0, hl, 0.42, w - 0.02, 0.06, 0.12, dk); add(0, -hl, 0.42, w - 0.02, 0.06, 0.12, dk);
    add(0, hl - 0.34, 1.5, w - 0.13, 0.02, 0.27, glass); add(0, hl - 0.2, 1.21, w - 0.1, 0.16, 0.04, glassD);
    for (const sd of [-1, 1]) { add(sd * (w + 0.006), t === 'amb' ? 1.6 : -0.1, 1.48, 0.008, t === 'amb' ? 0.5 : 1.95, 0.22, glass); add(sd * (w + 0.08), hl - 0.55, 1.3, 0.07, 0.05, 0.07, dk);
      if (t === 'kid') add(sd * (w + 0.01), -0.3, 0.95, 0.006, 1.8, 0.07, hex('#2b2f35'));
      if (t === 'amb') { add(sd * (w + 0.01), -0.3, 1.0, 0.006, 2.0, 0.09, hex('#c8362b')); add(sd * (w + 0.012), -0.9, 1.5, 0.006, 0.22, 0.07, hex('#2f8f5a')); add(sd * (w + 0.012), -0.9, 1.5, 0.006, 0.07, 0.22, hex('#2f8f5a')); } }
    add(0, -hl - 0.005, 1.5, w - 0.2, 0.012, 0.24, glass); lights(w, hl + 0.01, -hl - 0.01, 0.72);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) if (!(wreck && sx > 0 && sy > 0)) wheel(sx * (w - 0.04), sy * (hl - 0.95), 0.33, 0.12);
    if (t === 'kid') add(0, 0.4, top + 0.07, 0.34, 0.14, 0.07, hex('#f1f2f4'));
    if (t === 'amb') { add(-0.3, 1.4, top + 0.05, 0.25, 0.09, 0.05, hex('#c8362b')); add(0.3, 1.4, top + 0.05, 0.25, 0.09, 0.05, hex('#2f5fb0')); }
  } else if (t === 'truck') {
    const w = 0.86, bedc = hex(burnt ? '#3b3836' : '#5a6570');
    add(0, -0.5, 0.52, 0.5, 1.95, 0.1, dk); add(0, 1.78, 1.2, w, 0.72, 0.74, col); add(0, 2.5, 0.52, w - 0.02, 0.05, 0.12, dk);
    add(0, 2.505, 1.5, w - 0.12, 0.012, 0.27, glass); for (const sd of [-1, 1]) { add(sd * (w + 0.006), 1.95, 1.52, 0.008, 0.42, 0.23, glass); add(sd * (w + 0.1), 2.3, 1.45, 0.07, 0.05, 0.1, dk); }
    add(0, -0.78, 0.82, w, 1.76, 0.06, bedc); for (const sd of [-1, 1]) add(sd * (w - 0.03), -0.78, 1.03, 0.03, 1.76, 0.16, bedc); add(0, -2.51, 1.03, w, 0.03, 0.16, bedc); add(0, 0.95, 1.2, w, 0.03, 0.34, bedc);
    lights(w, 2.52, -2.55, 0.75);
    for (const sx of [-1, 1]) { if (!(wreck && sx < 0)) wheel(sx * (w - 0.05), 1.65, 0.3, 0.11); wheel(sx * (w - 0.05), -1.5, 0.3, 0.13); }
    if (!burnt) { const k = v.ci % 3; if (k === 0) add(0, -0.9, 1.3, w - 0.1, 1.5, 0.22, hex('#2d5fa8')); else if (k === 1) { add(-0.35, -0.3, 1.13, 0.4, 0.5, 0.25, hex('#c4a574')); add(0.3, -1.3, 1.08, 0.45, 0.6, 0.2, hex('#b8996a')); add(0.4, -0.2, 1.05, 0.3, 0.35, 0.17, hex('#d2b684')); } }
  } else if (t === 'bus') {
    const w = 1.15, hl = 3.7; add(0, 0, 1.62, w, hl, 1.3, col); add(0, 0, 0.5, w - 0.03, hl - 0.05, 0.2, hex('#3a3f46')); add(0, 0, 2.95, w - 0.2, hl - 0.6, 0.06, hex('#d9d6cf'));
    for (const sd of [-1, 1]) { add(sd * (w + 0.006), -0.2, 2.0, 0.008, hl - 0.7, 0.4, glass); add(sd * (w + 0.008), 0, 1.25, 0.006, hl - 0.2, 0.06, hex('#f1f2f4')); for (let k = -2; k <= 2; k++) add(sd * (w + 0.01), k * 1.25 - 0.2, 2.0, 0.006, 0.04, 0.4, col); }
    add(w + 0.01, hl - 1.1, 1.3, 0.006, 0.42, 0.92, hex('#2b3038')); add(0, hl + 0.005, 2.0, w - 0.12, 0.012, 0.5, glass); add(0, hl + 0.007, 2.68, w - 0.3, 0.012, 0.11, hex('#1d1f22')); add(0, -hl - 0.005, 2.1, w - 0.2, 0.012, 0.38, glass);
    lights(w, hl + 0.01, -hl - 0.01, 0.9); for (const sx of [-1, 1]) { wheel(sx * (w - 0.05), hl - 1.5, 0.42, 0.14); wheel(sx * (w - 0.05), -hl + 1.7, 0.42, 0.14); }
  } else if (t === 'moto') {
    wheel(0.001, 0.62, 0.27, 0.07); wheel(0.001, -0.62, 0.27, 0.08); add(0, 0.02, 0.5, 0.15, 0.42, 0.15, col); add(0, 0.3, 0.72, 0.17, 0.2, 0.2, col); add(0, -0.25, 0.76, 0.15, 0.32, 0.05, dk);
    add(0, 0.55, 0.82, 0.035, 0.05, 0.3, grey); add(0, 0.5, 1.1, 0.3, 0.03, 0.03, dk); add(0, 0.64, 0.95, 0.09, 0.03, 0.08, lamp); add(0, -0.86, 0.6, 0.08, 0.03, 0.05, red);
    if (v.c !== 2) add(0, -0.66, 1.03, 0.25, 0.23, 0.23, hex(v.ci % 2 ? '#f1f2f4' : '#c8362b')); else add(0.2, -0.5, 0.2, 0.3, 0.25, 0.2, hex('#f1f2f4'));
  } else if (t === 'kick') {
    add(0, 0, 0.14, 0.09, 0.42, 0.03, dk); add(0, 0, 0.18, 0.07, 0.26, 0.02, col); add(0, 0.47, 0.1, 0.04, 0.1, 0.1, tire); add(0, -0.45, 0.1, 0.04, 0.1, 0.1, tire);
    add(0, 0.44, 0.62, 0.03, 0.03, 0.48, col); add(0, 0.44, 1.1, 0.24, 0.03, 0.03, dk); add(0, 0.47, 0.98, 0.05, 0.03, 0.06, hex('#2b2f35'));
  } else {
    const basket = v.ci % 4 === 2; for (const y of [0.52, -0.52]) { add(0, y, 0.34, 0.022, 0.24, 0.34, tire); add(0, y, 0.34, 0.022, 0.34, 0.24, tire); add(0, y, 0.34, 0.026, 0.2, 0.2, hex('#b9bec3')); }
    add(0, 0.02, 0.56, 0.03, 0.44, 0.035, col); add(0, -0.12, 0.42, 0.03, 0.2, 0.035, col); add(0, -0.22, 0.78, 0.022, 0.022, 0.2, grey); add(0, -0.24, 0.99, 0.07, 0.13, 0.03, dk);
    add(0, 0.42, 0.8, 0.022, 0.022, 0.27, grey); add(0, 0.42, 1.07, 0.24, 0.022, 0.022, dk); if (basket) add(0, 0.62, 0.9, 0.15, 0.1, 0.1, grey);
    if (v.c === 1) add(0, -0.52, 0.06, 0.05, 0.3, 0.05, tire);
  }
  if (ride && VT[t].open) {                             // 탄 사람
    const R = bodyBoxes(0, 0, 0, 'p1'), P = C;
    if (t === 'kick') for (const q of R) B.push([q[0], q[1] - 0.08, q[2] + 0.19, q[3], q[4], q[5], q[6]]);
    else { const seat = t === 'moto' ? 0.8 : 1.0, dz = seat - 0.8, dy = t === 'moto' ? -0.2 : -0.2;
      for (const q of R) if (q[2] > 0.82) B.push([q[0], q[1] + dy + (q[2] - 0.8) * 0.16, q[2] + dz, q[3], q[4], q[5], q[6]]);
      for (const sd of [-1, 1]) { add(sd * 0.13, dy + 0.18, seat + 0.02, 0.075, 0.2, 0.075, P.pants); add(sd * 0.15, dy + 0.34, seat - 0.24, 0.065, 0.075, 0.22, P.pants); add(sd * 0.15, dy + 0.4, seat - 0.5, 0.07, 0.12, 0.045, P.shoe); } }
  }
  return B;
}
function renderBoxes(zb, phi, B, R, Hm) {               // 사람 그리는 것과 같은 방식(상자에 빛을 쏴 맨 앞 면을 찍는다)인데, 상자마다 자기가 걸치는 점만 본다
  const hw = Math.ceil(1.42 * R * zb) + 3, top = Math.ceil((0.71 * R + Hm * HK) * zb) + 3, bot = Math.ceil(0.71 * R * zb) + 3, w = hw * 2, h = top + bot;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  const fx = Math.cos(phi), fy = Math.sin(phi), rx = -fy, ry = fx, dl = [rx + ry, fx + fy, 1 / HK], dep = new Float32Array(w * h).fill(-1e9), sg0 = Math.sign(dl[0]), sg1 = Math.sign(dl[1]);
  const sh0 = 0.7 + 0.28 * Math.max(0, rx * sg0 * -0.5547 + ry * sg0 * 0.832), sh1 = 0.7 + 0.28 * Math.max(0, fx * sg1 * -0.5547 + fy * sg1 * 0.832);
  for (const q of B) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let k = 0; k < 8; k++) { const r = q[0] + (k & 1 ? q[3] : -q[3]), f = q[1] + (k & 2 ? q[4] : -q[4]), z = q[2] + (k & 4 ? q[5] : -q[5]), gx = r * rx + f * fx, gy = r * ry + f * fy, sx = (gx - gy) * zb + hw, sy = (gx + gy) / 2 * zb - z * HK * zb + top; if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy; }
    const px0 = Math.max(0, Math.floor(x0) - 1), px1 = Math.min(w - 1, Math.ceil(x1) + 1), py0 = Math.max(0, Math.floor(y0) - 1), py1 = Math.min(h - 1, Math.ceil(y1) + 1), c0 = q[6];
    for (let py = py0; py <= py1; py++) for (let px = px0; px <= px1; px++) {
      const a = (px - hw + 0.5) / zb, b = 2 * (py - top + 0.5) / zb, gx = (a + b) / 2, gy = (b - a) / 2, o0 = gx * rx + gy * ry, o1 = gx * fx + gy * fy;
      let t0 = -1e9, t1 = 1e9, ax = 0, ta, tb, lo, hi;
      if (Math.abs(dl[0]) < 1e-9) { if (Math.abs(o0 - q[0]) > q[3]) continue; } else { ta = (q[0] - q[3] - o0) / dl[0]; tb = (q[0] + q[3] - o0) / dl[0]; lo = ta < tb ? ta : tb; hi = ta < tb ? tb : ta; if (lo > t0) t0 = lo; if (hi < t1) { t1 = hi; ax = 0; } }
      if (Math.abs(dl[1]) < 1e-9) { if (Math.abs(o1 - q[1]) > q[4]) continue; } else { ta = (q[1] - q[4] - o1) / dl[1]; tb = (q[1] + q[4] - o1) / dl[1]; lo = ta < tb ? ta : tb; hi = ta < tb ? tb : ta; if (lo > t0) t0 = lo; if (hi < t1) { t1 = hi; ax = 1; } }
      ta = (q[2] - q[5]) / dl[2]; tb = (q[2] + q[5]) / dl[2]; if (ta > t0) t0 = ta; if (tb < t1) { t1 = tb; ax = 2; }
      const i = py * w + px; if (t0 > t1 || t1 <= dep[i]) continue; dep[i] = t1;
      const sh = ax === 2 ? 1.08 : ax === 0 ? sh0 : sh1, j = i * 4; d[j] = Math.min(255, c0[0] * sh); d[j + 1] = Math.min(255, c0[1] * sh); d[j + 2] = Math.min(255, c0[2] * sh); d[j + 3] = 255;
    }
  }
  outline(d, w, h, 27, 30, 36); x.putImageData(im, 0, 0); return { c, ox: hw, oy: top };
}
function vehSprOf(v, ride, force) {                     // 16방향. 한 장에 하나씩만 새로 그리고, 아직 없으면 비슷한 방향 그림으로 때운다
  const di = ((Math.round(v.a / (Math.PI / 8)) % 16) + 16) % 16, base = v.t + '|' + v.ci + '|' + v.c + (v.br ? 'b' : '') + '|' + (ride ? 1 : 0) + '|', k = 'veh|' + base + di; let s = SET.SC.get(k);
  if (!s) { if (!force && sprMs > 2.5) { for (let j = 1; j < 9; j++) { s = SET.SC.get('veh|' + base + ((di + j) % 16)) || SET.SC.get('veh|' + base + ((di + 16 - j) % 16)); if (s) return s; } return null; }
    const t0 = performance.now(), T = VT[v.t]; s = renderBoxes(sprZ, di * Math.PI / 8, vehBoxes(v, ride), Math.hypot(T.L / 2, T.W / 2) + (ride ? 0.25 : 0.08), T.H + (ride && v.t !== 'moto' ? 0.9 : ride ? 0.55 : 0.12)); sprMs += performance.now() - t0; SET.SC.set(k, s); }
  return s;
}
function vehShadow(v) { const T = VT[v.t], ca = Math.cos(v.a), sa = Math.sin(v.a), hl = T.L / 2 + 0.1, hw = T.W / 2 + 0.1, ox = 0.28, oy = 0.28; ground(); g.fillStyle = 'rgba(20,26,34,.26)'; g.beginPath();
  g.moveTo(v.x + ox + ca * hl - sa * hw, v.y + oy + sa * hl + ca * hw); g.lineTo(v.x + ox - ca * hl - sa * hw, v.y + oy - sa * hl + ca * hw); g.lineTo(v.x + ox - ca * hl + sa * hw, v.y + oy - sa * hl - ca * hw); g.lineTo(v.x + ox + ca * hl + sa * hw, v.y + oy + sa * hl - ca * hw); g.fill(); screen(); }
function drawVeh(v) {
  vehShadow(v); const s = vehSprOf(v, false);
  if (s) blit(s, v.x, v.y); else { const T = VT[v.t], r = Math.max(T.L, T.W) * 0.36; box(v.x - r, v.y - r, v.x + r, v.y + r, 0.25, Math.min(1.2, T.H * 0.6), v.c === 3 ? '#3b3836' : vcolOf(v)[0]); }
  if (LURE && LURE.v === v) bangs.push([v.x, v.y]);
}
/* 차에 딸린 수납: 트렁크(짐칸·배달통)와 조수석 수납함 */
const vcont = (v, k) => ({ id: 'v' + v.id + k, room: VT[v.t].room, cont: k === 't' ? 'trunk' : 'glove', label: vname(v) + ' ' + (k === 't' ? VT[v.t].bed || '트렁크' : '수납함') });
const VNOTE = { taxi: 'taxi', kid: 'kidvan', police: 'patrol', amb: 'amb', bus: 'bus', truck: 'truck', moto: 'rider' };
function vehOpen(v, k) { const o = vcont(v, k), fresh = !S.conts[o.id], L = lootOf(o); if (fresh && VNOTE[v.t] && (k === 'g' || VT[v.t].open || VT[v.t].fix) && !S.notes[VNOTE[v.t]] && !S.fl['vn' + v.t]) { S.fl['vn' + v.t] = 1; L.push('n:' + VNOTE[v.t]); } if (fresh && k === 'g' && v.key === 2 && !v.kg) { v.kg = 1; L.push(keyOf(v)); vsave(v); } sfx('open'); openSheet(o); }
const keyOf = v => { if (!S.keys) S.keys = {}; S.keys[v.id] = vname(v); return 'ck:' + v.id; };
const hasKey = v => S.inv.indexOf('ck:' + v.id) >= 0;
const canStart = v => v.key === 1 || v.hw || hasKey(v);
const fuelWord = v => { const T = VT[v.t]; if (T.pedal) return ''; if (T.elec) return '배터리 ' + Math.round(v.f) + '%'; const r = v.f / T.tank; return v.f < 0.3 ? '기름 없음' : '기름 ' + (v.f < 10 ? v.f.toFixed(1) : Math.round(v.f)) + 'L' + (r < 0.15 ? ' (바닥)' : ''); };
function vmenu(v) {
  const T = VT[v.t], I = id => S.inv.indexOf(id), has = id => I(id) >= 0, close = () => { $('talk').style.display = 'none'; TK = null; save(); }; if (sheetOpen) closeSheet();
  TK = { veh: v }; const cv2 = $('tkp'), x = cv2.getContext('2d'); cv2.width = 44; cv2.height = 58; x.imageSmoothingEnabled = false; x.clearRect(0, 0, 44, 58);
  { const keep = [v.a, sprZ, SET]; v.a = Math.PI / 4; useSprites(T.L > 3 ? 5 : 12); const s = vehSprOf(v, false, true); x.drawImage(s.c, 22 - s.ox, 36 - s.oy + (T.L > 3 ? 0 : 12)); v.a = keep[0]; sprZ = keep[1]; SET = keep[2]; }
  const st = [], B = [], gas = !T.elec && !T.pedal && !T.fix, dead = v.hp <= 0, enc = !T.open && !T.fix;
  let txt = '';
  if (v.c === 3) txt = '불에 타서 뼈대만 남았다. 건질 게 없다.';
  else if (T.fix) txt = '시동이 꺼진 채 서 있다. 문은 열려 있고 좌석에 짐이 그대로 있다.';
  else if (v.c === 2) txt = T.open ? '넘어져서 앞바퀴가 휘었다. 탈 수는 없다.' : '어디를 들이받고 멈춘 차다. 창이 깨져 있어서 안을 뒤질 수는 있다.';
  else if (T.pedal) txt = v.c === 1 ? '바퀴에 바람이 빠졌다. 자전거 펌프가 있으면 탈 수 있다.' : v.lk ? '자물쇠로 묶여 있다.' : '멀쩡하다. 소리가 거의 안 난다.';
  else if (T.elec) txt = v.lk ? '앱으로 푸는 잠금이 걸려 있다. 바퀴가 안 돈다.' : v.f < 1 ? '배터리가 다 됐다.' : '켜진다. 모터 소리가 조금 난다.';
  else if (v.lk) txt = '문이 잠겨 있다.' + (hasKey(v) ? ' 이 차 열쇠가 있다.' : '');
  else if (dead) txt = '엔진이 퍼졌다. 공구 세트가 있으면 한 번은 살릴 수 있다.';
  else if (v.c === 1) txt = '문은 열리는데 시동이 안 걸린다. 배터리가 나갔다.';
  else txt = v.key === 1 ? '열쇠가 꽂혀 있다.' : v.hw ? '시동선을 따 놓은 차다.' : hasKey(v) ? '이 차 열쇠가 있다.' : '문은 열린다. 열쇠는 안 보인다.';
  if (gas && v.c !== 3) st.push(fuelWord(v)); if (T.elec) st.push(fuelWord(v)); if (enc && v.c < 2) st.push('차체 ' + Math.round(v.hp) + '%'); if (v.al && v.lk) st.push('경보기 달림');
  const go = (sec, lab, fn, r) => { close(); if (r) noise(pl.x, pl.y, r, true); startBusy(sec, fn, 'veh' + v.id, lab); };
  if (v.c !== 3) {
    if (enc && v.lk) {
      if (hasKey(v)) B.push(['열쇠로 열기', () => { v.lk = 0; vsave(v); sfx('door'); vmenu(v); }, 1]);
      B.push(['창문 깨고 열기', () => { const w = eqOf() || ['hammer', 'crowbar', 'wrench', 'bat', 'pipe', 'axe', 'ext', 'dumbbell', 'driver'].find(has); if (!w) { toast('맨손으로는 안 깨진다. 단단한 걸 들어야 한다.'); return; }
        close(); sfx('glass'); noise(pl.x, pl.y, 16, true); v.lk = 0; v.br = 1; if (v.al) { v.al = 0; LURE = { x: v.x, y: v.y, t: 22, v, al: 1 }; toast('경보기가 울린다. 동네 감염자가 전부 이 차로 온다. 지금 빠져야 한다.', 4600); logAdd(vname(v) + ' 창을 깼더니 경보기가 울렸다.'); } else toast('창이 깨졌다. 손을 넣어 문을 열었다.'); vsave(v); save(); }]);
    } else {
      const usable = v.c === 0 && !dead;
      if (T.pedal) { if (v.c === 1) B.push(['바람 넣기', () => { if (!has('tirepump')) return toast('자전거 펌프가 없다.'); go(6, '바람 넣는 중', () => { v.c = 0; vsave(v); toast('바퀴가 탱탱해졌다.'); }); }]);
        else if (v.lk) B.push(['자물쇠 부수기', () => { const w = ['crowbar', 'axe', 'hammer', 'pipe', 'wrench'].find(has); if (!w) return toast('빠루나 망치 같은 게 있어야 한다.'); go(5, '자물쇠 부수는 중', () => { v.lk = 0; vsave(v); sfx('bang'); noise(pl.x, pl.y, 10, true); toast('자물쇠가 떨어졌다.'); }, 10); }]);
        else B.push(['타기', () => { close(); mount(v); }, 1]); }
      else if (T.elec) { if (v.lk) B.push(['잠금 장치 뜯기', () => { if (!has('driver')) return toast('드라이버가 있으면 제어함을 뜯을 수 있다.'); go(7, '제어함 뜯는 중', () => { v.lk = 0; vsave(v); toast('잠금이 풀렸다.'); }, 4); }]);
        else if (v.f >= 1) B.push(['타기', () => { close(); mount(v); }, 1]);
        if (has('powerbank') && v.f < 70) B.push(['보조배터리로 충전', () => go(5, '충전하는 중', () => { S.inv.splice(I('powerbank'), 1); v.f = Math.min(100, v.f + 40); vsave(v); toast('보조배터리 하나를 다 썼다. 배터리 ' + Math.round(v.f) + '%.'); })]); }
      else if (!T.fix) {
        if (usable && canStart(v)) B.push([v.f < 0.3 ? '타기 (기름 없음)' : '타고 시동 걸기', () => { close(); if (v.f < 0.3) return toast('시동은 걸리는데 금방 꺼진다. 기름이 없다.', 3200); mount(v); }, 1]);
        else if (usable) B.push(['시동선 따 보기', () => { if (!has('driver')) return toast('드라이버가 있어야 핸들 밑을 뜯는다.'); const p = 0.4 + (has('bookcircuit') ? 0.3 : 0) + (S.fl.hwN ? 0.15 : 0);
          go(8, '시동선 따는 중', () => { if (Math.random() < p) { v.hw = 1; S.fl.hwN = 1; vsave(v); sfx('starter'); toast('걸렸다. 이제 이 차는 열쇠 없이 움직인다.', 3200); logAdd(vname(v) + ' 시동선을 땄다.'); } else { sfx('horn'); noise(pl.x, pl.y, 18, true); toast('선을 잘못 건드려서 경적이 울렸다. 다시 해 볼 수는 있다.' + (has('bookcircuit') ? '' : ' 회로이론 책이 있으면 덜 헤맨다.'), 4200); } }, 3); }]);
        if (v.c === 1 || dead) B.push(['공구 세트로 수리', () => { if (!has('carkit')) return toast('차량 공구 세트가 없다. 트럭 짐칸이나 트렁크에 가끔 있다.', 3400); go(12, '수리하는 중', () => { S.inv.splice(I('carkit'), 1); if (v.c === 1) v.c = 0; v.hp = Math.max(v.hp, 60); vsave(v); toast(v.c === 0 ? '시동이 걸릴 것 같다.' : '고쳤다.'); logAdd(vname(v) + '를 손봤다.'); }, 6); }]);
      }
      if (!T.elec && !T.pedal) { B.push([T.bed || '트렁크', () => { close(); vehOpen(v, 't'); }]); if (enc) B.push(['수납함', () => { close(); vehOpen(v, 'g'); }]); }
      if (gas) {
        if ((has('jerryg') || has('jerryh')) && v.f < T.tank - 1) B.push(['말통 기름 넣기', () => go(5, '기름 붓는 중', () => { const k = has('jerryg') ? 'jerryg' : 'jerryh'; S.inv[I(k)] = 'jerry0'; v.f = Math.min(T.tank, v.f + (k === 'jerryg' ? 10 : 5)); vsave(v); sfx('pour'); toast('부었다. ' + fuelWord(v) + '.'); })]);
        if (has('jerry0') && v.f >= 3) B.push(['기름 빼기', () => { if (!has('hose')) return toast('호스가 없다. 호스와 빈 말통이 같이 있어야 한다.'); go(9, '기름 빼는 중', () => { const n = Math.min(10, v.f), k = n >= 8 ? 'jerryg' : 'jerryh'; S.inv[I('jerry0')] = k; v.f = Math.max(0, v.f - (k === 'jerryg' ? 10 : 5)); vsave(v); sfx('pour'); toast('말통에 ' + (k === 'jerryg' ? '10' : '5') + '리터쯤 받았다.'); }); }]);
      }
    }
  }
  B.push(['닫기', close]);
  $('tkn').textContent = vname(v); $('tkr').textContent = st.join(' · ') || ' '; $('tkt').textContent = txt; $('tkq').style.display = 'none';
  const E = $('tkb'); E.textContent = ''; for (const b of B) { const e = document.createElement('button'); e.type = 'button'; e.textContent = b[0]; if (b[2]) e.className = 'pri'; e.addEventListener('click', () => { sfx('ui'); b[1](); }); E.appendChild(e); }
  $('talk').style.display = 'flex';
  if (v.key === 3 && !v.kd) { v.kd = 1; const a = v.a + 2, d = 3 + v.v * 3; if (!S.wd) S.wd = []; S.wd.push({ x: v.x + Math.cos(a) * d, y: v.y + Math.sin(a) * d, n: '떨어진 손가방', d: 2, L: [keyOf(v), 'wipes', 'coins'] }); vsave(v); }
}
function rideHud() { const e = $('drv'); if (!e) return; e.style.display = RIDE ? 'block' : 'none'; const r = $('run'); if (r) r.lastElementChild.textContent = RIDE && !VT[RIDE.t].open ? '경적' : RIDE ? '따릉' : '달리기'; }
function mount(v) {
  if (hold) return toast('들고 있는 걸 먼저 내려놓는다.');
  if (!v.m) { v.m = 1; for (const T of propCache.values()) { const i = T.indexOf(v); if (i >= 0) T.splice(i, 1); } VMOV.push(v); }
  RIDE = v; S.ride = v.id; RS = 0; pl.x = v.x; pl.y = v.y; pl.run = false; $('run').className = 'rb'; const T = VT[v.t];
  if (!T.open) { sfx('starter'); setTimeout(() => sfx('vroom'), 520); noise(v.x, v.y, 14, true); }
  if (!S.fl.rode) { S.fl.rode = 1; toast(T.pedal ? '스틱을 미는 쪽으로 간다. 조용해서 감염자가 잘 모른다.' : T.elec ? '스틱을 미는 쪽으로 간다. 부딪히면 넘어진다.' : '스틱을 미는 쪽으로 간다. 엔진 소리를 듣고 감염자가 따라온다. 멈추면 금방 둘러싸인다.', 5200); }
  logAdd(vname(v) + (T.open ? '에 올라탔다.' : '에 탔다.')); vsave(v); rideHud(); save();
}
function dismount(fall) {
  const v = RIDE; if (!v) return; const T = VT[v.t], hw = T.W / 2 + 0.75;
  for (const [a, d] of [[Math.PI / 2, hw], [-Math.PI / 2, hw], [Math.PI, T.L / 2 + 0.8], [0, T.L / 2 + 0.8]]) { const x = v.x + Math.cos(v.a + a) * d, y = v.y + Math.sin(v.a + a) * d; if (!blocked(x, y) && !insideBuilding(x, y)) { pl.x = x; pl.y = y; break; } }
  RIDE = null; S.ride = null; RS = 0; vsave(v); rideHud(); if (!fall && !T.open) sfx('door'); save();
}
function vblock(v, x, y) {                              // 차가 이 자리에 갈 수 있나
  if (blocked(x, y) || insideBuilding(x, y)) return true;
  for (const o of vehNear(x, y, 5, tmpV)) if (o !== v && vehHit(o, x, y, VT[v.t].W / 2 - 0.1)) return true;
  return false;
}
function driveTick(ix, iy, m, dt) {
  const v = RIDE, T = VT[v.t]; pl.moving = false; let wx = 0, wy = 0;
  if (m > 0.2) { const nx = ix / m, ny = iy / m; wx = nx * 0.5 + ny; wy = -nx * 0.5 + ny; const wl = Math.hypot(wx, wy); wx /= wl; wy /= wl; }
  const power = v.hp > 0 && (T.pedal ? S.fatigue > 4 : v.f > 0), road = nearRoad(v.x, v.y, 1.5, 0), vmax = T.max * (road ? 1 : T.open ? 0.7 : 0.5) * (v.hp < 30 ? 0.6 : 1); let tgt = 0;
  if (m > 0.2 && power) {
    const ta = Math.atan2(wy, wx); let df = Math.atan2(Math.sin(ta - v.a), Math.cos(ta - v.a));
    if (!T.open && Math.abs(df) > 2.3 && RS < 2.5) { tgt = -3.2; const d2 = Math.atan2(Math.sin(ta + Math.PI - v.a), Math.cos(ta + Math.PI - v.a)); v.a += clamp(d2, -1.8 * dt, 1.8 * dt) * Math.min(1, Math.abs(RS) / 1.2); }   // 반대로 밀면 후진
    else { tgt = vmax * Math.min(1, m) * (Math.abs(df) > 1.2 ? 0.45 : 1); const tr = (T.open ? 3.8 : 2.5) * Math.min(1, (Math.abs(RS) + (T.open ? 1.6 : 0.25)) / 3); v.a += clamp(df, -tr * dt, tr * dt); }
  }
  RS += clamp(tgt - RS, -(RS > 0.2 ? 11 : T.acc * 0.7) * dt, (RS < -0.2 ? 11 : T.acc) * dt);
  const step = RS * dt, ca = Math.cos(v.a), sa = Math.sin(v.a), sg = RS >= 0 ? 1 : -1, nx = v.x + ca * step, ny = v.y + sa * step, fx0 = nx + ca * sg * (T.L / 2 - 0.25), fy0 = ny + sa * sg * (T.L / 2 - 0.25);
  if (Math.abs(RS) > 0.05 && (vblock(v, fx0, fy0) || vblock(v, nx, ny))) {
    const hit = Math.abs(RS); if (hit > 3.5) { sfx('crash'); noise(v.x, v.y, 20, true); if (T.open) { S.hp -= hit * 1.6; hitT = 0.5; toast('들이받고 넘어졌다.'); RS = 0; dismount(true); return; } v.hp -= (hit - 3) * 2.4; if (v.hp <= 0) { v.hp = 0; toast('엔진에서 김이 난다. 차가 퍼졌다.', 3600); } }
    RS = -RS * 0.2;
  } else { v.x = nx; v.y = ny; }
  pl.x = v.x; pl.y = v.y; pl.dir = dir8(ca, sa);
  if (Math.abs(step) > 0) { if (T.pedal) S.fatigue = Math.max(0, S.fatigue - Math.abs(step) * 0.003); else { const f0 = v.f; v.f = Math.max(0, v.f - Math.abs(step) / T.mpl); if (f0 > 0 && v.f <= 0) toast(T.elec ? '배터리가 다 됐다.' : '기름이 떨어졌다. 차가 선다.', 3400); } }
  for (let i = wz.length - 1; i >= 0; i--) { const z = wz[i], d = Math.hypot(z.x - fx0, z.y - fy0); if (d > T.W / 2 + 0.6 || Math.abs(RS) < 2.5 || z.stun > 0.8) continue;
    if (T.open) { S.hp -= 5 + Math.abs(RS); hitT = 0.5; z.stun = 1.4; RS = 0; sfx('crash'); toast('감염자를 들이받고 넘어졌다.'); dismount(true); return; }
    z.hp -= Math.abs(RS) * 13; z.stun = 1.8; z.hb = 2; z.x += -sa * 1.1 * (i & 1 ? 1 : -1) + ca * sg * 0.8; z.y += ca * 1.1 * (i & 1 ? 1 : -1) + sa * sg * 0.8; v.hp -= 1 + Math.abs(RS) * 0.14; RS *= 0.7; sfx('bang');
    if (z.hp <= 0) { wz.splice(i, 1); S.rdN = (S.rdN || 0) + 1; } if (v.hp <= 0) { v.hp = 0; toast('엔진에서 김이 난다. 차가 퍼졌다.', 3600); } }
  engT -= dt; if (engT <= 0) { engT = 0.23; if (!T.pedal && power) { if (T.elec) { if (Math.abs(RS) > 0.6) sfx('whirr', 0.8 + Math.abs(RS) / T.max * 0.6); } else sfx('engine', 0.85 + Math.abs(RS) / T.max * 0.9); } }
  nzT -= dt; if (nzT <= 0) { nzT = 0.5; if (power || Math.abs(RS) > 1) noise(v.x, v.y, T.pedal ? 1.5 : T.noise * (Math.abs(RS) > 1 ? 1 : 0.55)); }
  drvT -= dt; if (drvT <= 0) { drvT = 0.2; const e = $('drv'); e.firstElementChild.textContent = '시속 ' + Math.round(Math.abs(RS) * 3.6) + (RS < -0.3 ? ' (후진)' : ''); e.lastElementChild.textContent = (T.pedal ? '소리 거의 없음' : fuelWord(v)) + (!T.open ? ' · 차체 ' + Math.round(v.hp) + '%' : ''); e.className = 'chip' + (!T.pedal && v.f / T.tank < 0.12 ? ' low' : ''); }
}
const RADIO = ['재난방송입니다. 시흥시 정왕동 일대에 외출 금지령이 내려졌습니다. 창문과 출입문을 잠그고 방송을 계속 들어 주십시오.',
  '차량으로 이동하는 분께 알립니다. 정왕대로와 역 주변은 사고 차량으로 막혀 있습니다. 엔진 소리와 경적은 감염자를 부릅니다.',
  '수도권 전철은 운행을 중단했습니다. 정왕역에는 회송 열차 한 편성이 남아 있습니다. (잡음) 기관사는 복귀하지 않았습니다.',
  '주유소 이용 안내입니다. 전기가 들어오는 동안은 주유기가 작동합니다. 정전 뒤에는 수동 펌프가 있어야 합니다.',
  '오늘부터 단수가 시작됩니다. 받아 둔 물을 아껴 쓰십시오.',
  '오늘 오후 헬기가 정왕동 위를 지납니다. 구조가 아닙니다. 소리가 나는 쪽으로 감염자가 움직이니 건물 안에 계십시오.',
  '전력 공급이 내일 저녁 끊길 예정입니다. 손전등과 건전지를 준비하십시오.',
  '(잡음이 심하다. 같은 말이 되풀이된다.) 서울 방면 ... 신림 ... 임시 대피소 ... 열차가 닿는 곳까지 ...'];
function radioPlay() { $('desc').textContent = '라디오: "' + RADIO[Math.min(gameDay, RADIO.length - 1)] + '"'; sfx('sms'); if (S.scene === 'in') noise(pl.x, pl.y, 3); if (!S.fl.radio) { S.fl.radio = 1; logAdd('라디오에서 재난방송이 아직 나온다.'); save(); } }
function horn() { const T = VT[RIDE.t]; if (T.open) { sfx('ui'); noise(pl.x, pl.y, 5, true); return; } sfx('horn'); noise(pl.x, pl.y, 30, true); }
/* 주유기: 전기가 살아 있으면 그냥 나온다. 정전 뒤에는 수동 펌프로 탱크에서 퍼 올린다 */
function pumpUse() {
  const man = !powerAt(pl.x, pl.y); if (man && S.inv.indexOf('handpump') < 0) return toast('전기가 나가서 주유기가 안 돈다. 수동 펌프가 있으면 지하 탱크에서 직접 퍼 올릴 수 있다. 주유소 안 보관함에 있을 것이다.', 5200);
  const near = vehNear(pl.x, pl.y, 9, tmpV).filter(o => { const T = VT[o.t]; return !T.elec && !T.pedal && !T.fix && o.c !== 3 && o.f < T.tank - 1 && Math.hypot(o.x - pl.x, o.y - pl.y) < 9; }).sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y));
  const can = S.inv.indexOf('jerry0') >= 0 || S.inv.indexOf('jerryh') >= 0, v = near.find(o => o.m) || (can ? null : near[0]);
  if (v) { sfx('pour'); noise(pl.x, pl.y, man ? 3 : 7, true); return startBusy(man ? 14 : 6, () => { v.f = VT[v.t].tank; vsave(v); sfx('pour'); toast(vname(v) + '에 기름을 가득 넣었다.'); logAdd('주유소에서 ' + vname(v) + '에 기름을 채웠다.'); if (!S.fl.fuel1) S.fl.fuel1 = 1; save(); }, 'pump', man ? '수동 펌프로 넣는 중' : '기름 넣는 중'); }
  const k = S.inv.indexOf('jerry0') >= 0 ? 'jerry0' : S.inv.indexOf('jerryh') >= 0 ? 'jerryh' : null;
  if (!k) return toast('담아 갈 빈 말통이 없다. 차를 주유기 옆에 세우면 바로 넣을 수도 있다.', 4200);
  sfx('pour'); noise(pl.x, pl.y, man ? 3 : 7, true); startBusy(man ? 10 : 4, () => { S.inv[S.inv.indexOf(k)] = 'jerryg'; toast('말통에 휘발유 10리터를 받았다. 무겁다.'); if (!S.fl.fuel1) { S.fl.fuel1 = 1; logAdd('주유소에서 말통에 휘발유를 받았다.'); } save(); }, 'pump', '말통 채우는 중');
}
/* 따로 세워 두는 것들: 주유소 지붕과 주유기, 지구대 순찰차, 병원 구급차, 정류장에 선 버스 */
function vehSetup() {
  SPEC = []; PUMPS = [];
  const free = (x, y, need) => { for (let r = 0; r < 26; r += 2) for (let k = 0; k < 8; k++) { const a = k * 0.785 + r, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (!insideBuilding(px, py) && !blocked(px, py) && (!need || !insideBuilding(px + 2.6, py) && !insideBuilding(px - 2.6, py) && !insideBuilding(px, py + 2.6) && !insideBuilding(px, py - 2.6))) return [px, py]; } return null; };
  const rdir = (x, y) => { const r = nearRoad(x, y, 12, 0); if (!r) return 0; let bd = 1e9, a = 0; const P = r.p; for (let i = 0; i + 3 < P.length; i += 2) { const d = distSeg(x, y, P[i], P[i + 1], P[i + 2], P[i + 3]); if (d < bd) { bd = d; a = Math.atan2(P[i + 3] - P[i + 1], P[i + 2] - P[i]); } } return a; };
  PLACES.forEach(p => { if (p.f.slice(0, 2) !== 'gs') return; const q = free(p.x + 6, p.y + 6, 1); if (!q) return; const pr = { pr: 31, x: q[0], y: q[1], v: 0.5, r: 1, f: p.f, n: p.n }; PUMPS.push(pr); SPEC.push(pr);
    const c = free(q[0] + 4.5, q[1] - 1, 0); if (c) { const v = vehMake(p.f, 'sedan', c[0], c[1], Math.PI / 2, 0.37); if (!S.veh || !S.veh[p.f]) { v.c = 0; v.lk = 1; v.key = 0; v.al = 0; v.f = 0; v.hp = 100; } if (!v.m) SPEC.push(v); } });
  let n = 0; for (const p of M.pois) { const t = p.k === 'police' ? 'police' : p.k === 'hospital' ? 'amb' : p.k === 'kindergarten' ? 'kid' : p.k === 'bus' && (n++ % 6 === 2) ? 'bus' : null; if (!t) continue;
    const r0 = nearRoad(p.x, p.y, 14, 1), q = t === 'bus' && r0 ? (() => { let bd = 1e9, b = null; const P = r0.p; for (let i = 0; i + 3 < P.length; i += 2) { distSeg(p.x, p.y, P[i], P[i + 1], P[i + 2], P[i + 3], cp); const d = Math.hypot(cp[0] - p.x, cp[1] - p.y); if (d < bd) { bd = d; b = [cp[0], cp[1]]; } } return b && !insideBuilding(b[0], b[1]) ? b : null; })() : free(p.x, p.y, 1); if (!q) continue;
    const id = 's' + t + Math.round(p.x) + '_' + Math.round(p.y), v = vehMake(id, t, q[0], q[1], rdir(q[0], q[1]) + (t === 'bus' ? 0.12 : 0), hash2(Math.round(p.x), Math.round(p.y)));
    if (!S.veh || !S.veh[id]) { if (t === 'police' || t === 'amb') { v.c = v.c === 3 ? 2 : v.c; } } if (!v.m) SPEC.push(v); }
  const fixed = (id, t, x, y, a, hv, st) => { const v = vehMake(id, t, x, y, a, hv); if (!S.veh || !S.veh[id]) Object.assign(v, st); if (!v.m && !insideBuilding(x, y)) SPEC.push(v); return v; };
  { const g2 = PUMPS.find(q => q.f === 'gs2'); if (g2) { const c = free(g2.x - 5.5, g2.y + 1, 0); if (c) { fixed('gs2t', 'truck', c[0], c[1], -Math.PI / 2, 0.52, { c: 0, lk: 1, key: 0, al: 0, f: 26, hp: 100 }).ci = 1; S.keys.gs2t = '주유소 사장의 파란 1톤 트럭'; } } }
  for (const p of M.pois) { if (p.k === 'bus' && !insideBuilding(p.x, p.y)) { const a = rdir(p.x, p.y); SPEC.push({ pr: 32, x: p.x, y: p.y, v: hash2(Math.round(p.x), Math.round(p.y)), r: 1, lx: Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) }); }
    if (p.k === 'hospital' || p.k === 'townhall') { const q = free(p.x + 7, p.y + 5, 1); if (q) SPEC.push({ pr: 34, x: q[0], y: q[1], v: 0.5, r: 1 }); } }
  { const seen = new Set(); for (const r of M.roads) { if (r.c < 2 || r.w < 9) continue; const P = r.p, n = P.length;
      for (const e of [0, 1]) { if (!(e ? r.j1 : r.j0)) continue; const i = e ? n - 2 : 0, j = e ? n - 4 : 2, L = Math.hypot(P[j] - P[i], P[j + 1] - P[i + 1]) || 1, ux = (P[j] - P[i]) / L, uy = (P[j + 1] - P[i + 1]) / L, back = Math.min(L * 0.8, (e ? r.j1 : r.j0) / 2 + 3), x = P[i] + ux * back - uy * (r.w / 2 + 0.9), y = P[i + 1] + uy * back + ux * (r.w / 2 + 0.9), k = Math.round(x / 5) + ',' + Math.round(y / 5);
        if (seen.has(k) || insideBuilding(x, y)) continue; seen.add(k); SPEC.push({ pr: 33, x, y, v: 0.5, r: 1, lx: Math.abs(ux) < Math.abs(uy), sg: (Math.abs(ux) < Math.abs(uy) ? uy * 0 + (ux * 0 - uy) : ux) > 0 ? 1 : -1, ax: uy, ay: -ux }); } } }
  { let k = 0; for (const r of M.roads) { if (r.c < 2 || r.w < 9 || r.len < 110) continue; const hv = hash2(Math.round(r.p[0]), Math.round(r.p[1])); if (hv > 0.13) continue;   // 경찰이 차로 막아 놓은 길
      const P = r.p; let acc = 0, mid = r.len * (0.35 + hv * 2); for (let i = 0; i + 3 < P.length; i += 2) { const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]); if (acc + L < mid) { acc += L; continue; } const t = (mid - acc) / L, ux = (P[i + 2] - P[i]) / L, uy = (P[i + 3] - P[i + 1]) / L, mx = P[i] + (P[i + 2] - P[i]) * t, my = P[i + 1] + (P[i + 3] - P[i + 1]) * t, a = Math.atan2(uy, ux), n = Math.max(2, Math.round(r.w / 4.6));
        for (let q = 0; q < n; q++) { const o = (q - (n - 1) / 2) * 4.5, x = mx - uy * o + ux * (q % 2 ? 0.6 : -0.6), y = my + ux * o + uy * (q % 2 ? 0.6 : -0.6); fixed('rb' + k + '_' + q, q === 0 ? 'police' : ['sedan', 'suv', 'van', 'truck', 'taxi'][(k + q) % 5], x, y, a + Math.PI / 2 + (q % 2 ? 0.25 : -0.2), 0.2 + q * 0.17 + k * 0.03, { c: q === 0 ? 0 : 2, lk: q === 0 ? 1 : 0, key: 0, al: 0, f: q === 0 ? 14 : 4, hp: 100 }); }
        for (const d of [-5, 5]) for (let q = 0; q < 3; q++) { const o = (q - 1) * r.w * 0.33; SPEC.push({ pr: 37, x: mx - uy * o + ux * d, y: my + ux * o + uy * d, v: 0.5, r: 1, lx: Math.abs(ux) < Math.abs(uy) }); }
        k++; break; } } }
  for (const a of M.areas) { const cx = (a.bb[0] + a.bb[2]) / 2, cy = (a.bb[1] + a.bb[3]) / 2; if (a.k === 'play' && inPoly(cx, cy, a.p) && !insideBuilding(cx, cy)) SPEC.push({ pr: 35, x: cx, y: cy, v: hash2(Math.round(cx), Math.round(cy)), r: 1 });
    if (a.k === 'pitch' && a.bb[2] - a.bb[0] > 18 && a.bb[3] - a.bb[1] > 18) { const lx = a.bb[2] - a.bb[0] > a.bb[3] - a.bb[1]; for (const sd of [-1, 1]) { const x = lx ? cx + sd * ((a.bb[2] - a.bb[0]) / 2 - 2.5) : cx, y = lx ? cy : cy + sd * ((a.bb[3] - a.bb[1]) / 2 - 2.5); if (inPoly(x, y, a.p)) SPEC.push({ pr: 36, x, y, v: 0.5, r: 1, lx: !lx }); } } }
  { const st = PLACES[0]; if (st) { const q = free(st.x + 9, st.y + 9, 1); if (q) { SPEC.push({ pr: 34, x: q[0], y: q[1], v: 0.5, r: 1 }); for (let k = 0; k < 5; k++) SPEC.push({ pr: 37, x: q[0] - 6 + k * 2.2, y: q[1] + 4.5, v: 0.5, r: 1, lx: true }); const c = free(q[0] + 6, q[1] - 3, 0); if (c) fixed('stpol', 'police', c[0], c[1], 0.6, 0.31, { c: 0, lk: 0, key: 1, al: 0, f: 0.2, hp: 100 }); } } }
  barProps();
}
function drawProp2(e) {                                 // 정류장, 신호등, 천막, 놀이터, 골대, 바리케이드
  const x = e.x, y = e.y, k = e.pr, off = !powerAt(e.x, e.y);
  if (k === 45 || k === 46) return drawDev(e.dev, x, y);
  if (SKY.dark > 0.4 && !off) { if (k === 32) lit(x, y, 5, '220,236,255', 0.65); else if (k === 33) lit(x, y, 3.5, '255,200,90', 0.3); }
  if (k === 32) { const a = e.lx ? 1.7 : 0.12, b = e.lx ? 0.12 : 1.7, c = e.lx ? 1.7 : 0.75, d = e.lx ? 0.75 : 1.7;
    for (const s of [-1, 1]) box(x + (e.lx ? s * 1.6 : -0.6) - 0.06, y + (e.lx ? -0.6 : s * 1.6) - 0.06, x + (e.lx ? s * 1.6 : -0.6) + 0.06, y + (e.lx ? -0.6 : s * 1.6) + 0.06, 0, 2.4, '#6f777d');
    box(x - (e.lx ? a : 0.66), y - (e.lx ? 0.66 : b), x + (e.lx ? a : -0.54), y + (e.lx ? -0.54 : b), 0.5, 1.6, '#9fb4c2'); box(x - (e.lx ? 1.2 : 0.4), y - (e.lx ? 0.4 : 1.2), x + (e.lx ? 1.2 : 0.05), y + (e.lx ? 0.05 : 1.2), 0, 0.45, '#8a6a44');
    box(x - c, y - d, x + c, y + d, 2.4, 0.12, '#3a5f8a'); box(x + (e.lx ? 2.1 : 0.5) - 0.05, y + (e.lx ? 0.5 : 2.1) - 0.05, x + (e.lx ? 2.1 : 0.5) + 0.05, y + (e.lx ? 0.5 : 2.1) + 0.05, 0, 2.6, '#6f777d'); box(x + (e.lx ? 2.1 : 0.5) - 0.22, y + (e.lx ? 0.5 : 2.1) - 0.04, x + (e.lx ? 2.1 : 0.5) + 0.22, y + (e.lx ? 0.5 : 2.1) + 0.04, 2.0, 0.6, '#3a5f8a'); }
  else if (k === 33) { box(x - 0.1, y - 0.1, x + 0.1, y + 0.1, 0, 5.6, '#5d656b'); const ax = Math.abs(e.ax) > Math.abs(e.ay) ? Math.sign(e.ax) : 0, ay = ax ? 0 : Math.sign(e.ay), L = 3.4;
    box(Math.min(x, x + ax * L) - (ax ? 0 : 0.06), Math.min(y, y + ay * L) - (ay ? 0 : 0.06), Math.max(x, x + ax * L) + (ax ? 0 : 0.06), Math.max(y, y + ay * L) + (ay ? 0 : 0.06), 5.4, 0.12, '#5d656b');
    const hx = x + ax * (L - 0.6), hy = y + ay * (L - 0.6); box(hx - (ax ? 0.6 : 0.14), hy - (ay ? 0.6 : 0.14), hx + (ax ? 0.6 : 0.14), hy + (ay ? 0.6 : 0.14), 4.85, 0.5, '#23262b');
    const lit = !off && (performance.now() / 700 | 0) % 2 === 0; for (let i = -1; i <= 1; i++) { const c = off ? '#3a3f46' : i === 0 ? (lit ? '#f2c230' : '#6b5a1e') : '#3a3f46'; if (ax) face(hx + i * 0.38 - 0.13, hy + 0.14, hx + i * 0.38 + 0.13, hy + 0.14, 4.97, 5.23, c); else face(hx + 0.14, hy + i * 0.38 - 0.13, hx + 0.14, hy + i * 0.38 + 0.13, 4.97, 5.23, c); } }
  else if (k === 34) { for (const [dx, dy] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) box(x + dx - 0.05, y + dy - 0.05, x + dx + 0.05, y + dy + 0.05, 0, 2.2, '#c9ccd0');
    box(x - 1.1, y - 0.5, x + 0.6, y + 0.1, 0, 0.75, '#d9d6cf'); box(x - 0.9, y - 0.35, x - 0.5, y - 0.05, 0.75, 0.28, '#f4f1e8'); box(x + 0.1, y - 0.3, x + 0.4, y, 0.75, 0.2, '#3f7fb0'); box(x + 0.9, y + 0.5, x + 1.3, y + 0.9, 0, 0.5, '#e8e8e4');
    box(x - 2.1, y + 2.0, x - 2.0, y + 2.1, 0, 1.5, '#6f777d'); box(x - 2.5, y + 2.0, x - 1.6, y + 2.08, 0.9, 0.6, '#f1f2f4'); face(x - 2.15, y + 2.08, x - 1.95, y + 2.08, 1.0, 1.4, '#c8362b'); face(x - 2.3, y + 2.08, x - 1.8, y + 2.08, 1.12, 1.28, '#c8362b');
    if (Math.hypot(pl.x - x, pl.y - y) > 3.2) { box(x - 1.7, y - 1.7, x + 1.7, y + 1.7, 2.2, 0.35, '#f4f4f0'); box(x - 0.9, y - 0.9, x + 0.9, y + 0.9, 2.55, 0.3, '#e9eaec'); } }
  else if (k === 35) { box(x - 2.6, y - 2.2, x + 2.6, y + 2.2, 0, 0.06, '#d9c9a0'); box(x - 1.9, y - 1.4, x - 0.9, y - 0.4, 0, 1.5, '#c8473c'); for (let i = 0; i < 4; i++) box(x - 0.9 + i * 0.5, y - 1.2, x - 0.4 + i * 0.5, y - 0.6, 0, 1.3 - i * 0.36, '#e2b93b'); box(x - 1.9, y - 1.4, x - 0.9, y - 0.4, 2.3, 0.1, '#3f7fb0'); for (const s of [[-1.9, -1.4], [-0.95, -1.4], [-1.9, -0.45], [-0.95, -0.45]]) box(x + s[0], y + s[1], x + s[0] + 0.07, y + s[1] + 0.07, 1.5, 0.8, '#6f777d');
    for (const sx of [0.6, 2.2]) { box(x + sx - 0.05, y + 0.6, x + sx + 0.05, y + 0.7, 0, 2.1, '#3f7fb0'); box(x + sx - 0.05, y + 1.6, x + sx + 0.05, y + 1.7, 0, 2.1, '#3f7fb0'); } box(x + 0.55, y + 1.1, x + 2.25, y + 1.2, 2.05, 0.1, '#3f7fb0'); for (const sx of [1.0, 1.8]) { box(x + sx - 0.02, y + 1.13, x + sx + 0.02, y + 1.17, 0.55, 1.5, '#8d9297'); box(x + sx - 0.2, y + 1.02, x + sx + 0.2, y + 1.28, 0.5, 0.06, '#2b2f35'); }
    box(x - 2.3, y + 1.0, x - 0.6, y + 1.4, 0, 0.42, '#8a6a44'); }
  else if (k === 36) { const a = e.lx ? 2.4 : 0.06, b = e.lx ? 0.06 : 2.4; for (const s of [-1, 1]) box(x + (e.lx ? s * 2.4 : 0) - 0.06, y + (e.lx ? 0 : s * 2.4) - 0.06, x + (e.lx ? s * 2.4 : 0) + 0.06, y + (e.lx ? 0 : s * 2.4) + 0.06, 0, 2.0, '#f1f2f4'); box(x - a, y - b, x + a, y + b, 1.94, 0.1, '#f1f2f4'); }
  else if (k === 37) { const a = e.lx ? 0.95 : 0.2, b = e.lx ? 0.2 : 0.95; box(x - a, y - b, x + a, y + b, 0, 0.85, '#e0662a'); box(x - a * 0.98, y - b * 0.98, x + a * 0.98, y + b * 0.98, 0.5, 0.14, '#f1ede2'); box(x - a * 0.4, y - b * 0.4, x + a * 0.4, y + b * 0.4, 0.85, 0.08, '#c85a22'); }
  else if (k >= 38 && Z < 12) { box.bare = true; if (k === 38) box(x - 0.3, y - 0.3, x + 0.3, y + 0.3, 0, 0.9, BARC[(e.v * 12) | 0]); else if (k === 39) box(x - 0.25, y - 0.25, x + 0.25, y + 0.25, 0, off ? 0.3 : 2.4, BARC[(e.v * 12) | 0]); else if (k === 40) box(x - 0.45, y - 0.45, x + 0.45, y + 0.45, 0, 0.7, '#c8362b'); else box(x - 0.3, y - 0.3, x + 0.4, y + 0.5, 0, 0.36, '#d9d6cf'); box.bare = false; }
  else if (k === 38) { const c = BARC[(e.v * 12) | 0], near = Z >= 10;      // 입간판. 넷 중 하나는 쓰러져 있다
    if (e.v * 7 % 1 < 0.25) box(x - 0.32, y - 0.45, x + 0.32, y + 0.45, 0, 0.07, c);
    else if (e.lx) { box(x - 0.32, y - 0.06, x + 0.32, y + 0.06, 0.1, 0.92, c); if (near) face(x - 0.26, y + 0.06, x + 0.26, y + 0.06, 0.3, 0.94, '#f4f1e8'); }
    else { box(x - 0.06, y - 0.32, x + 0.06, y + 0.32, 0.1, 0.92, c); if (near) face(x + 0.06, y - 0.26, x + 0.06, y + 0.26, 0.3, 0.94, '#f4f1e8'); } }
  else if (k === 39) { const c = BARC[(e.v * 12) | 0];                      // 에어간판. 전기가 나가면 바람이 빠져 누워 있다
    box(x - 0.28, y - 0.28, x + 0.28, y + 0.28, 0, 0.3, '#3a3f46');
    if (off) box(x - 0.2, y + 0.28, x + 0.2, y + 2.1, 0, 0.1, c); else { box(x - 0.2, y - 0.2, x + 0.2, y + 0.2, 0.3, 2.3, c); if (Z >= 10) { face(x - 0.2, y + 0.2, x + 0.2, y + 0.2, 1.9, 2.4, '#f4f1e8'); face(x + 0.2, y - 0.2, x + 0.2, y + 0.2, 1.9, 2.4, '#f4f1e8'); } } }
  else if (k === 40) { const tip = e.v * 5 % 1 < 0.3, sc = e.v * 3 % 1 < 0.5 ? '#2f6fb5' : '#d9d6cf', st = (dx, dy, i) => { if (e.v * (11 + i * 4) % 1 < 0.22) return; const dn = e.v * (17 + i * 6) % 1 < 0.3; box(x + dx - 0.14, y + dy - 0.14, x + dx + (dn ? 0.3 : 0.14), y + dy + 0.14, 0, dn ? 0.26 : 0.42, sc); };   // 포차 탁자와 의자
    st(-0.72, 0, 0); st(0, -0.72, 1);
    if (tip) box(x - 0.42, y - 0.42, x + 0.42, y + 0.42, 0, 0.1, '#c8362b'); else { box(x - 0.06, y - 0.06, x + 0.06, y + 0.06, 0, 0.64, '#d9d6cf'); box(x - 0.42, y - 0.42, x + 0.42, y + 0.42, 0.64, 0.06, '#c8362b'); if (Z >= 10) { box(x - 0.2, y - 0.1, x - 0.12, y - 0.02, 0.7, 0.24, '#3f8f5a'); box(x + 0.08, y + 0.1, x + 0.16, y + 0.18, 0.7, 0.24, '#3f8f5a'); box(x - 0.05, y + 0.15, x + 0.08, y + 0.28, 0.7, 0.1, '#e8e8e4'); } }
    st(0.72, 0, 2); st(0, 0.72, 3); }
  else if (k === 41) { box(x - 0.32, y - 0.28, x + 0.08, y + 0.12, 0, 0.36, '#e8e8e4'); box(x - 0.15, y + 0.18, x + 0.35, y + 0.62, 0, 0.42, '#b8946a'); box(x + 0.1, y - 0.1, x + 0.48, y + 0.28, 0, 0.3, '#3f7fb0'); }
}
function drawPump(e) {                                  // 주유소: 기둥 넷에 지붕, 그 밑에 주유기 둘
  const x = e.x, y = e.y, off = !powerAt(e.x, e.y); if (lampAt(x, y)) lit(x, y, 11, '244,248,255', 0.95);
  for (const [dx, dy] of [[-2.6, -1.6], [2.6, -1.6], [-2.6, 1.6], [2.6, 1.6]]) box(x + dx - 0.14, y + dy - 0.14, x + dx + 0.14, y + dy + 0.14, 0, 4.2, '#d9d6cf');
  box(x - 2.4, y - 0.35, x + 2.4, y + 0.35, 0, 0.16, '#9aa0a2');
  for (const dx of [-1.3, 1.3]) { box(x + dx - 0.3, y - 0.22, x + dx + 0.3, y + 0.22, 0.16, 1.5, '#e9eaec'); face(x + dx - 0.24, y + 0.22, x + dx + 0.24, y + 0.22, 1.1, 1.5, off ? '#2b3038' : '#9fd6a8'); face(x + dx - 0.24, y + 0.22, x + dx + 0.24, y + 0.22, 0.5, 0.95, '#c8362b'); box(x + dx + 0.3, y - 0.05, x + dx + 0.38, y + 0.05, 0.7, 0.5, '#23262b'); }
  if (Math.hypot(pl.x - x, pl.y - y) > 7.5) { box(x - 3.2, y - 2.2, x + 3.2, y + 2.2, 4.2, 0.45, '#f1f2f4'); face(x - 3.2, y + 2.2, x + 3.2, y + 2.2, 4.3, 4.5, '#c8362b'); face(x + 3.2, y - 2.2, x + 3.2, y + 2.2, 4.3, 4.5, '#c8362b'); }   // 지붕 밑에 들어가면 지붕은 안 그린다
}

/* ---------- 길잡이 ----------
   역까지 가는 길은 화면 화살표 대신 길에 남은 것들로 알려 준다: 바닥의 스프레이 화살표, 파란 표지판, 사람들이 두고 간 짐. */
let WAY = null, RG = null; const signQ = [];
function roadGraph() {
  if (RG) return RG; RG = new Map();
  const node = (x, y) => { const k = Math.round(x) * 8192 + Math.round(y); let n = RG.get(k); if (!n) { n = { x, y, e: [] }; RG.set(k, n); } return n; };
  for (const r of M.roads) {
    if (r.s === 'steps' || r.s === 'motorway' || r.s === 'motorway_link') continue; const P = r.p, cost = r.c >= 3 ? 0.8 : r.c === 2 ? 1 : r.c === 1 ? 1.25 : 1.5;   // 큰길을 조금 더 쳐준다
    for (let i = 0; i + 3 < P.length; i += 2) { const a = node(P[i], P[i + 1]), b = node(P[i + 2], P[i + 3]); if (a === b) continue; const L = Math.hypot(b.x - a.x, b.y - a.y); a.e.push([b, L * cost, r.w]); b.e.push([a, L * cost, r.w]); }
  }
  return RG;
}
function wayPath(sx, sy, tx, ty) {                      // 길을 따라 가장 덜 돌아가는 경로: [x, y, 길 너비]
  const G = roadGraph(); let s = null, t = null, sd = 1e9, td = 1e9;
  for (const n of G.values()) { let d = Math.hypot(n.x - sx, n.y - sy); if (d < sd) { sd = d; s = n; } d = Math.hypot(n.x - tx, n.y - ty); if (d < td) { td = d; t = n; } }
  if (!s || !t) return null; const D0 = new Map([[s, 0]]), P = new Map(), W0 = new Map(), Q = [[0, s]], done = new Set();
  while (Q.length) {
    let bi = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[bi][0]) bi = i; const [dd, n] = Q.splice(bi, 1)[0]; if (done.has(n)) continue; done.add(n); if (n === t) break;
    for (const [m, c, w] of n.e) { const nd = dd + c; if (!(D0.get(m) <= nd)) { D0.set(m, nd); P.set(m, n); W0.set(m, w); Q.push([nd, m]); } }
  }
  if (!done.has(t)) return null; const out = []; let c = t; while (c) { out.push([c.x, c.y, W0.get(c) || 6]); c = P.get(c); } return out.reverse();
}
function wayLine(P) {                                   // 경로 위에서 d미터 간 지점의 위치와 방향
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const len = cum[cum.length - 1], at = d => { d = clamp(d, 0, len - 0.01); let i = 1; while (cum[i] < d) i++; const a = P[i - 1], b = P[i], L = (cum[i] - cum[i - 1]) || 1, k = (d - cum[i - 1]) / L; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L, w: b[2] }; };
  return { cum, len, at };
}
function waySigns(P, label, col, every) {               // 표지판: 꺾이는 곳마다 하나, 곧게 갈 때는 띄엄띄엄
  const Ln = wayLine(P), marks = [8];
  for (let i = 1; i + 1 < P.length; i++) { const a = P[i - 1], b = P[i], c = P[i + 1]; let dt = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])); if (dt > Math.PI) dt = 2 * Math.PI - dt; if (dt > 0.5) marks.push(Ln.cum[i]); }
  const all = []; let last = -1e9;
  for (const m of marks) { while (last > 0 && m - last > every * 1.5) { last += every; all.push(last); } if (m - last > 30) { all.push(m); last = m; } }
  while (Ln.len - last > every * 1.4) { last += every; all.push(last); }
  for (const d of all) {
    if (d > Ln.len - 25) continue; const q = Ln.at(Math.max(1, d - 4)), f = Ln.at(Math.min(Ln.len - 1, d + 7)), off = q.w / 2 + 1.5; let x = q.x - q.uy * off, y = q.y + q.ux * off;
    if (insideBuilding(x, y)) { x = q.x + q.uy * off; y = q.y - q.ux * off; } if (insideBuilding(x, y)) { x = q.x; y = q.y; }
    WAY.signs.push({ pr: 20, x, y, ux: f.ux, uy: f.uy, v: 0.3, r: 1, lab: label, col, left: Math.max(50, Math.round((Ln.len - d) / 50) * 50) });
  }
}
function wayInit() {
  if (WAY || !M.roads.length || !PLACES.length || !TIP) return; WAY = { arrows: [], signs: [], L: null };
  const st = PLACES[0], P = wayPath(TIP.cx, TIP.cy, st.x, st.y); if (!P || P.length < 2) return;
  const Ln = WAY.L = wayLine(P);
  for (let d = 16; d < Ln.len - 280; d += 44 + hash2(d | 0, 7) * 16) {       // 화살표는 역 300m 앞에서 끊긴다(페인트가 떨어졌다)
    const q = Ln.at(d), f = Ln.at(d + 7), off = Math.max(0.6, q.w / 2 - 1.3), x = q.x - q.uy * off, y = q.y + q.ux * off; if (insideBuilding(x, y)) continue;
    WAY.arrows.push({ x, y, a: Math.atan2(f.uy, f.ux) + (hash2(d | 0, 3) - 0.5) * 0.25 });
  }
  waySigns(P, '정왕역', '#2f6db5', 300);
  let gp = null, gd = 1e9; for (const p of PLACES) if (String(p.f).slice(0, 2) === 'gs') { const d = Math.hypot(p.x - st.x, p.y - st.y); if (d < gd) { gd = d; gp = p; } }
  if (gp) { const P2 = wayPath(st.x, st.y, gp.x, gp.y); if (P2 && P2.length > 1) waySigns(P2, '주유소', '#c9701f', 260); }
  propCache.clear();
}
function wayTick() {                                    // 밖에 처음 나왔을 때 짐을 놓고, 화살표를 처음 보면 한 번 알려 준다
  if (!S.fl.act1 || S.scene !== 'world') return; wayInit(); seedCrumbs();
  if (!S.fl.tipWay && WAY) for (const a of WAY.arrows) if (Math.hypot(a.x - pl.x, a.y - pl.y) < 9) { S.fl.tipWay = 1; toast('길바닥에 누가 주황색 스프레이로 화살표를 그려 놨다.', 3800); logAdd('길바닥에 주황색 화살표가 있다. 누가 역 쪽으로 그려 놓고 간 것 같다.'); break; }
}
function seedCrumbs() {                                 // 역으로 걸어간 사람들이 두고 간 짐. 한 판에 한 번만 놓는다
  if (S.fl.crumb || !WAY || !WAY.L) return; S.fl.crumb = 1; if (!S.wd) S.wd = [];
  const Ln = WAY.L, R = mulberry(strHash(S.seed + 'crumb')), POOL = 'water5 water5 snack choco ebar band mask socks towel battery lighter umbrella sneakers cupramen wipes cap'.split(' ');
  const NAMES = ['버려진 캐리어', '누가 두고 간 배낭', '길가의 쇼핑백', '떨어진 등산 가방', '버려진 손수레', '놓고 간 보따리'], NOTE = { 0: 'r1', 1: 'r2', 3: 'r3', 5: 'r4', 6: 'r5' };
  const put = (d, items, n) => { const q = Ln.at(d), off = q.w / 2 + 0.9; let x = q.x - q.uy * off, y = q.y + q.ux * off; if (insideBuilding(x, y)) { x = q.x; y = q.y; } S.wd.push({ x, y, L: items, d: 2, n }); };
  let i = 0; for (let d = 70; d < Ln.len - 330; d += 150 + R() * 70, i++) { const L = [], k = 1 + ((R() * 3) | 0); for (let j = 0; j < k; j++) L.push(POOL[(R() * POOL.length) | 0]); if (NOTE[i]) L.push('n:' + NOTE[i]); put(d, L, NAMES[i % NAMES.length]); }
  put(Ln.len - 285, ['n:r6', 'tape'], '빈 스프레이 통'); put(Ln.len - 55, ['n:sd', 'battery', 'powerbank'], '떨어진 드론');
}
function drawWayGround(x0, y0, x1, y1) {                // 길바닥 화살표: 바닥 그림과 같은 좌표에 그려서 길에 붙어 보인다
  if (!WAY || Z < 5) return; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 0.3; g.strokeStyle = 'rgba(236,104,44,.92)';
  for (const a of WAY.arrows) { if (a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1) continue; const c = Math.cos(a.a), s = Math.sin(a.a), hx = a.x + c * 1.5, hy = a.y + s * 1.5;
    g.beginPath(); g.moveTo(a.x - c * 1.5, a.y - s * 1.5); g.lineTo(hx, hy); g.moveTo(hx - c * 0.9 - s * 0.7, hy - s * 0.9 + c * 0.7); g.lineTo(hx, hy); g.lineTo(hx - c * 0.9 + s * 0.7, hy - s * 0.9 - c * 0.7); g.stroke(); }
}
function drawSignTags() {                               // 표지판 글자는 선명한 겹에: 이름, 남은 거리, 가야 할 쪽 화살표
  u.font = '700 12px Pretendard, sans-serif'; u.textAlign = 'left'; u.textBaseline = 'middle';
  for (const e of signQ) {
    const sx = SX(e.x, e.y), sy = SY(e.x, e.y) - 3.75 * HK * Z; if (sx < 50 || sx > W - 50 || sy < 66 || sy > H - 30) continue;
    const t = e.lab + ' ' + (e.left >= 1000 ? (e.left / 1000).toFixed(1) + 'km' : e.left + 'm'), w = Math.round(u.measureText(t).width + 36), x0 = Math.round(sx - w / 2), y0 = Math.round(sy - 11);
    u.fillStyle = e.col; u.fillRect(x0, y0, w, 22); u.strokeStyle = '#fff'; u.lineWidth = 1.5; u.strokeRect(x0 + 2.5, y0 + 2.5, w - 5, 17); u.fillStyle = '#fff'; u.fillText(t, x0 + 27, sy + 0.5);
    u.save(); u.translate(x0 + 15, sy); u.rotate(Math.atan2((e.ux + e.uy) / 2, e.ux - e.uy)); u.beginPath(); u.moveTo(7, 0); u.lineTo(0, -5.5); u.lineTo(0, -2); u.lineTo(-7, -2); u.lineTo(-7, 2); u.lineTo(0, 2); u.lineTo(0, 5.5); u.closePath(); u.fill(); u.restore();
  }
  signQ.length = 0; u.textAlign = 'center';
}
/* 건물 안 흔적: 가야 할 방까지 바닥에 남은 것. 9층은 급히 나가며 흘린 것, 5층은 핏자국, 1층은 발자국 */
function pathIn(sx, sy, tx, ty) {                       // 가구를 피해 걷는 길. 문은 닫혀 있어도 지나간다고 본다
  const w = IN.w, h = IN.h, D0 = new Int16Array(w * h).fill(-1), q = [tx + ty * w]; D0[q[0]] = 0;
  for (let i = 0; i < q.length; i++) { const c = q[i], x = c % w, y = (c - x) / w; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = nx + ny * w, t = IN.t[k]; if (D0[k] >= 0 || (t !== 1 && t !== 3) || (IN.o[k] && !(nx === sx && ny === sy))) continue; D0[k] = D0[c] + 1; q.push(k); } }
  if (D0[sx + sy * w] < 0) return []; const out = []; let x = sx, y = sy;
  while (D0[x + y * w] > 0) { let bx = x, by = y; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, k = nx + ny * w; if (nx >= 0 && ny >= 0 && nx < w && ny < h && D0[k] >= 0 && D0[k] < D0[bx + by * w]) { bx = nx; by = ny; } } out.push([bx, by, bx - x, by - y]); x = bx; y = by; }
  return out;
}
function mkTrail() {
  IN.trail = []; IN.trailK = 0; const F = S.floor; if (typeof F !== 'number' || S.fl.act1) return;
  const st = IN.list.find(o => o.k === 'stairs' && o.dir === -1) || IN.list.find(o => o.k === 'stairs'), mk = S.inv.indexOf('masterkey') >= 0; let a = null, b = null, k = 0;
  if (F === 9 && !S.fl.doyun) { a = IN.list.find(o => o.note === 'post'); b = st; k = 1; }
  else if (F === 5 && !S.fl.doyun) { a = st; b = { x: 22, y: 3 }; k = 2; }
  else if (F === 1) { a = st; b = mk ? IN.list.find(o => o.k === 'exit') : IN.list.find(o => o.fix === 'keybox'); k = 3; }
  if (!a || !b) return; IN.trail = pathIn(a.x, a.y, b.x, b.y).filter(p => !IN.o[p[0] + p[1] * IN.w]); IN.trailK = k;
}
function drawTrail() {
  const tk = S.floor + '|' + (S.fl.doyun ? 1 : 0) + (S.inv.indexOf('masterkey') >= 0 ? 1 : 0) + (S.fl.act1 ? 1 : 0) + '|' + IN.list.length; if (IN.tk !== tk) { IN.tk = tk; mkTrail(); }
  const T = IN.trail, K = IN.trailK; if (!T || !T.length) return;
  for (let i = 0; i < T.length; i++) {
    const [x, y, dx, dy] = T[i], s = stOf(x, y); if (!s) continue; const dm = s === 2 ? 1 : 0.42, hv = hash2(x * 5 + 1, y * 9 + 2), cx = x + 0.5, cy = y + 0.5;
    if (K === 1) { if (i % 3 === 2) continue; const c0 = ['#5d7fae', '#e0b93c', '#c9584a', '#f1efe9'][i % 4]; g.fillStyle = shade(c0, dm); g.fillRect(cx - 0.26 + hv * 0.2, cy - 0.16, 0.4, 0.26); g.fillStyle = shade(c0, dm * 0.8); g.fillRect(cx - 0.26 + hv * 0.2, cy + 0.06, 0.4, 0.04); if (hv < 0.6) { g.fillStyle = shade('#e8e4da', dm); g.fillRect(cx + 0.18, cy + 0.14, 0.2, 0.14); } }   // 양말, 마스크, 종이 같은 것
    else if (K === 2) { g.fillStyle = shade('#8a1f1f', dm); g.fillRect(cx - 0.16 + hv * 0.2, cy - 0.14, 0.24, 0.2); g.fillRect(cx + 0.12 - hv * 0.25, cy + 0.14, 0.14, 0.12); if (i % 3 === 1) g.fillRect(cx - (dx ? 0.46 : 0.09), cy - (dy ? 0.46 : 0.09), dx ? 0.92 : 0.18, dy ? 0.92 : 0.18); }
    else { g.fillStyle = shade('#3f3a35', dm); for (const sd of [0.17, -0.17]) { const o2 = sd > 0 ? 0.12 : -0.12; if (dx) g.fillRect(cx - 0.17 + o2, cy + sd - 0.07, 0.34, 0.14); else g.fillRect(cx + sd - 0.07, cy - 0.17 + o2, 0.14, 0.34); } }
  }
}
/* ---------- 살아 있는 사람들 ----------
   도와도 되고 그냥 지나가도 된다. 도우면 쓸 만한 걸 내준다. need의 c는 종류로 세는 것(음료, 식량). */
const NPCS = {
  mansu: { n: '만수', role: '주유소 사장', q: '사장님의 담배', F: 'gs2', room: 'gasr', hair: 0, pal: ['#5a4a3a', '#d9d6cf', '#3a3f46', '#d9d2c2', '#d9a987', '#8d9299', '#3a3a3a', '#f3f4f2'],
    meet: ['거기 서. 물렸어? 팔 걷어 봐.', '안 물렸네. 됐다.', '여기 사장이다. 알바는 어제 집에 갔고 나는 주유소 때문에 남았다.', '차 끌고 다닐 거면 알아 둬라. 엔진 소리 나면 저것들이 따라온다. 세울 때는 멀찍이 세우고 걸어서 들어가라.'],
    ask: '담배가 떨어졌다. 담배 하나랑 캔커피 두 개만 구해다 주면 밖에 세워 둔 트럭 열쇠를 준다. 기름도 반은 차 있다.', need: [['cigar', 1], ['cancoffee', 2]],
    yes: '담배는 편의점 계산대 뒤에 있을 거다. 조심히 다녀와라.', no: '그래, 급한 건 아니다.',
    wait: '담배는 편의점 계산대, 캔커피는 냉장고에 있다. 택시 안에도 많이들 넣어 둔다.',
    done: ['구해 왔네. 고맙다.', '밖에 세워 둔 파란 트럭이다. 짐칸에 말통도 실려 있다. 정전되면 주유기가 안 도니까 수동 펌프도 가져가라.', '역까지 큰길로만 가지는 마라. 경찰이 차로 막아 놓은 데가 있다. 막히면 돌아가든가 내려서 걸어라.'], reward: ['ck:gs2t', 'handpump', 'jerry0'],
    after: '나는 여기 남는다. 문 잠그고 있으면 괜찮다.', end: '주유소 사장은 담배를 받고 트럭 열쇠를 내줬다.' },
  jiwoo: { n: '지우', role: '902호 · 1학년', q: '지우의 발목', F: 9, door: '902호', hair: 1, pal: ['#3b3f4a', '#e9e6df', '#c4a23a', '#e9e2d2', '#e6bc9a', '#8d9299', '#2a211c', '#f3f4f2'],
    meet: ['문 좀 닫아 주세요. 빨리요.', '902호 지우예요. 1학년이고 그저께 입사했어요.', '룸메 언니는 그저께 밤에 열이 나서 1층 건강지원실에 내려갔는데 안 올라왔어요.', '저는 아침에 복도에서 뛰다가 발목을 접질렸어요. 부어서 신발이 안 들어가요.'],
    ask: '혹시 밴드 두 개랑 진통제 하나만 나눠 줄 수 있어요? 없으면 어쩔 수 없고요.', need: [['band', 2], ['painkiller', 1]],
    yes: '고마워요. 저는 방에 있을게요.', no: '네, 괜찮아요.',
    wait: '책상 서랍에 밴드나 약 넣어 두는 애들 많아요. 빈 방부터 봐요.',
    done: ['고마워요. 이제 좀 덜 아파요.', '이거 가져가요. 등산 동아리 들어가려고 산 배낭인데 저는 지금 쓸 일이 없어요.', '아, 7층 계단은 선배들이 가구로 막아 놨대요. 치우면 소리가 엄청 날 거예요.', '그리고 그저께 밤에 912호 선배 한 분이 아이스박스 들고 계단으로 내려가는 거 봤어요. 엘리베이터 놔두고요.'], reward: ['hikepack', 'ebar', 'ebar'],
    after: '발목은 좀 나았어요. 저는 방에서 헬기 기다릴게요. 조심해서 다녀요.', end: '지우는 902호에 남아 헬기를 기다린다. 등산 배낭을 받았다.' },
  minjae: { n: '민재', role: '코인노래방 알바', q: '카운터 밑의 민재', F: 6, room: 'kara', hair: 0, pal: ['#2b2f3a', '#3a3a3a', '#a0326e', '#a0326e', '#e0b48e', '#8d9299', '#1d1b1c', '#2b2f36'],
    meet: ['쉿. 3번방 문은 건드리지 마요.', '여기 알바 민재예요. 어젯밤에 3번방 손님이 안 나와서 문을 잠갔는데, 아직도 안에서 벽을 긁어요.', '그 전에 5층 연구소 사람들이 와서 에너지드링크를 박스로 사 갔어요. 며칠째 밤샌다고 했어요.', '저는 카운터 밑에서 과자만 먹었어요. 마실 게 다 떨어졌어요.'],
    ask: '마실 거 두 개랑 먹을 거 하나만 구해다 줄 수 있어요? 뭐든 괜찮아요.', need: [['c:음료', 2], ['c:식량', 1]],
    yes: '고마워요. 저는 여기 있을게요.', no: '네, 괜찮아요.',
    wait: '8층이랑 9층 다목적실 냉장고에 뭐가 좀 남아 있을 거예요.',
    done: ['와, 살았다.', '사장님 공구함에 이게 있더라고요. 잠긴 문 딸 때 쓰는 거. 저는 쓸 일이 없으니까 가져가요.', '그리고 저 노래방 기계 켜면 이 층에 있는 것들이 다 이쪽으로 와요. 다른 데로 빠질 때 써먹을 수는 있어요. 켤 거면 말은 하고 켜요.'], reward: ['crowbar', 'earplug'],
    after: '3번방은 아직도 안에서 긁는 소리가 나요. 문은 안 열었어요.', end: '민재는 카운터 밑에 남았다. 빠루를 받았다.' },
  park: { n: '박 주임', role: '생활관 경비', q: '18층의 물', F: 18, room: 'recep', hair: 3, pal: ['#2f3338', '#2b2b2b', '#3d4a5c', '#3d4a5c', '#d9a982', '#8d9299', '#8d8d8d', '#f3f4f2'],
    meet: ['학생, 어디서 올라왔어. 9층? 거긴 아직 괜찮나.', '경비실 박 주임이야. 여기 열두 명 있어. 헬기 온다는 방송 듣고 다 같이 올라왔지.', '근데 헬기는 아직 안 왔어. 탕비실 물도 다 떨어졌고.'],
    ask: '마실 것 좀 구해다 줄 수 있겠나. 네 병이면 오늘은 넘겨. 무리는 하지 말고.', need: [['c:음료', 4]],
    yes: '고맙네. 계단 조심하고.', no: '그래, 알았어. 내려갈 때 조심해.',
    wait: '층마다 다목적실에 정수기랑 냉장고가 있어. 아직 남아 있으면 다행이고.',
    done: ['고맙네. 다 같이 나눠 마실게.', '이건 소방함에서 꺼낸 도끼야. 나는 쓸 일이 없으니까 학생이 가져가.', '나갈 거면 1층 사감실부터 들러. 사감 선생이 급하게 나가느라 열쇠 보관함을 안 잠갔을 거야.'], reward: ['axe'],
    after: '헬기는 아직 안 왔어. 계속 기다려 보려고.', end: '18층 사람들에게 물을 갖다줬다. 소방 도끼를 받았다.' },
  seoyeon: { n: '서연', role: '창업동아리 · 드론 주인', q: '서연의 메모리 카드', F: 'st1', room: 'hall', hair: 2, pal: ['#34506e', '#e9e6df', '#2f5d48', '#e6decd', '#e2b895', '#8d9299', '#4a3426', '#f3f4f2'],
    meet: ['어, 사람이다. 물린 데 없죠?', '생활관 3층 창업동아리 서연이에요. 드론이 역 광장에 떨어져서 주우러 나왔다가 여기 갇혔어요.', '드론은 포기했는데 메모리 카드는 아까워요. 광장 쪽 가로등 밑에 떨어졌을 거예요.'],
    ask: '오가다 보이면 카드만 좀 주워다 줄래요? 뭐가 찍혔는지 저도 봐야 해서요.', need: [['n:sd', 1]],
    yes: '고마워요. 저는 이 매표소 뒤에 있을게요.', no: '네, 밖이 위험하긴 해요. 생각 바뀌면 말해 줘요.',
    wait: '역 들어오기 바로 전 길가예요. 가로등에 부딪혔으니까 그 밑일 거예요.',
    done: ['광장에 감염자가 엄청 많네요. 저는 여기 있어야겠어요.', '이건 부스 만들 때 쓰던 건데, 멀리서 쏘면 꽤 아파요. 핀도 같이 가져가요.', '역무원 아저씨는 대합실 안쪽에 있어요. 조끼 입은 사람. 역무실 출입증은 그 사람이 차고 있어요.'], reward: ['nailgun'].concat(new Array(15).fill('nails')),
    after: '열차가 움직이면 저도 탈게요. 그때까지 여기 있을게요.', end: '서연은 마지막 영상을 확인했다. 충전 타카를 받았다.' },
  teacher: { n: '해님반 선생님', role: '어린이집 교사', q: '아이들 간식', F: 'st2', room: 'plat', hair: 2, pal: ['#4a4038', '#e9e6df', '#d9a520', '#f1e6c8', '#e6bc9a', '#8d9299', '#2a211c', '#f3f4f2'],
    meet: ['조용히요. 애들 방금 잠들었어요.', '어린이집 해님반 담임이에요. 광장에서 부모님들 기다리다가 여기까지 올라왔어요. 아이는 넷이고요.', '승강장 끝이라 그나마 조용해요. 근데 간식이 아침에 떨어졌어요.'],
    ask: '먹을 거 세 개랑 마실 거 두 개만 부탁해도 될까요. 애들 것만이라도요.', need: [['c:식량', 3], ['c:음료', 2]],
    yes: '감사합니다. 애들 깨기 전에 오시면 더 좋고요.', no: '네, 괜찮아요. 무리한 부탁이었어요.',
    wait: '역 앞 편의점이나 대합실 자판기에 뭐가 남아 있을지도 몰라요.',
    done: ['감사합니다. 애들 깨면 먹일게요.', '이건 보건소에서 나눠 준 건데, 저희는 열 나는 사람이 없어서요. 물리면 쓰세요.', '기관사님은 열쇠를 역무실에 두고 나갔어요. 금방 온다고 했는데 안 왔어요.'], reward: ['cure', 'band', 'band'],
    after: '열차가 움직이면 저희도 탈게요.', end: '아이들이 간식을 먹었다. 임시 치료제를 받았다.' },
  sujin: { n: '수진', role: '메가박스 매니저', q: '상영관의 혈압약', F: 'b733_1', room: 'cinema', hair: 1, pal: ['#22262b', '#22262b', '#3b3440', '#3b3440', '#e6bc9a', '#8d9299', '#2a211c', '#f3f4f2'],
    meet: ['잠깐만요. 물린 데 없죠? 소매 좀 걷어 봐요.', '됐어요. 저 여기 매니저예요. 심야 상영 보던 손님 아홉 분이랑 2관에 있어요.', '옥상이랑 벽에 SOS는 제가 썼어요. 간판 칠하던 빨간 락카로요. 헬기가 두 번 지나갔는데 그냥 갔어요.', '먹을 건 매점 팝콘이랑 콜라밖에 없어요.'],
    ask: '손님 중에 할머니 한 분이 혈압약이 떨어졌어요. 같은 층 약국에 있을 텐데 은행 앞에 감염된 경비 아저씨가 서 있어서 못 가요. 혈압약 하나랑 마실 것 두 개만 부탁해요.', need: [['bpmed', 1], ['c:음료', 2]],
    yes: '약국은 복도 끝이에요. 경비 아저씨는 조심하세요. 가스총을 차고 계셨어요.', no: '네, 알겠어요.',
    wait: '혈압약은 약국 약장에 있을 거예요. 은행 앞은 돌아서 가요.',
    done: ['가져왔네요. 고마워요. 할머니께 바로 드릴게요.', '이거 가져가요. 영사실 공구함에 있던 거예요. 저는 쓸 줄을 몰라서요.', '역 쪽으로 갈 거면 호텔 골목은 조심해요. 엘리시움 앞에 배달 기사님이 아직 서 있어요.'], reward: ['ducttape', 'ducttape', 'whetstone', 'flash', 'battery'],
    after: '헬기가 또 지나가면 옥상에 올라가서 손을 흔들어 보려고요.', end: '메가박스 매니저는 손님들과 상영관에 남았다. 영사실 공구를 받았다.' },
  hyunwoo: { n: '현우', role: '호텔 엘리시움 502호', q: '5층 복도', F: 'b786_5', room: 'hroom', hair: 0, pal: ['#3f5f8a', '#e9e6df', '#7b828a', '#7b828a', '#e0b48e', '#8d9299', '#1d1b1c', '#f3f4f2'],
    meet: ['누구세요. 사람이에요?', '502호예요. 여자친구랑 시험 끝나고 놀러 왔다가 못 나갔어요. 여자친구는 지금 자고 있어요.', '건물 벽에 502 써 놓은 거 봤죠. 주차장에 굴러다니던 락카로 창문 밖으로 팔 뻗어서 쓴 거예요.', '어젯밤에 햄버거를 시켰는데 안 왔어요. 먹을 게 없어요.'],
    ask: '복도에 돌아다니는 것들 때문에 계단까지 못 가요. 이 층에 있는 것들만 정리해 주면 차 트렁크에서 빼 온 걸 드릴게요. 기름 든 말통이에요.', need: [['f:clr786', 1]],
    yes: '조심해요. 복도 끝 방에도 하나 있는 것 같아요.', no: '네, 알겠어요.',
    wait: '아직 소리가 나요. 방 안에 있는 것까지 다 봐 줘요.',
    done: ['복도가 조용해졌네요. 고마워요.', '이거요. 차에 기름 떨어질까 봐 받아 놓은 거예요. 호스도 있어요. 차는 버리고 왔으니까 우리는 필요 없어요.', '우리는 해 지면 옥상으로 올라가 보려고요. 메가박스 옥상에도 누가 락카로 SOS를 써 놨더라고요.'], reward: ['jerryg', 'hose', 'cola'],
    after: '이제 계단으로 나갈 수 있겠어요. 고마워요.', end: '502호 커플은 호텔에 남았다. 휘발유 말통을 받았다.' },
  junho: { n: '준호', role: 'PC방 야간 알바', q: 'PC방의 보조배터리', F: 'b771_3', room: 'pc', hair: 0, pal: ['#22262b', '#e9e6df', '#1f2a44', '#1f2a44', '#e0b48e', '#8d9299', '#4a3526', '#2b2f36'],
    meet: ['어, 손님은 아니죠. 들어와요. 문 닫고요.', '여기 야간 알바 준호예요. 새벽에 게임하던 중학생 넷이랑 같이 있어요. 집에 보내야 되는데 밖이 저래서요.', '바닥에 SOS 써 놓은 거 봤죠. 애들이 창고에 있던 락카 들고 나가서 쓰고 왔어요. 위험하다고 혼냈어요.', '애들 폰이 다 꺼졌어요. 부모님한테 문자 한 통만 보내게 해 주고 싶은데 전기가 나가서 충전이 안 돼요.'],
    ask: '보조배터리 두 개만 구해다 줄 수 있어요? 대신 인테리어 아저씨들이 두고 간 타카를 줄게요. 못도 있어요.', need: [['powerbank', 2]],
    yes: '독서실이나 PC 자리에 많이들 두고 가요. 스터디카페도 봐요.', no: '네, 알겠어요.',
    wait: '보조배터리는 책상 서랍이나 PC 자리에 있어요.',
    done: ['고마워요. 애들 폰부터 충전할게요.', '이거 타카예요. 못 넣고 쏘는 거. 소리는 좀 나요.', '역으로 갈 거면 큰길만 타지는 마요. 버스가 가로로 서 있는 데가 있어요.'], reward: ['nailgun', 'nails', 'nails', 'nails', 'nails', 'nails', 'nails', 'nails', 'nails', 'nails', 'nails'],
    after: '한 명은 엄마랑 연락이 됐어요. 나머지 애들도 계속 문자 보내 보고 있어요.', end: 'PC방 알바는 중학생들과 남았다. 타카를 받았다.' },
};
let CN = null, HAIRN = 0;
for (const id in NPCS) { const p = NPCS[id].pal; NPCS[id].C = { pants: hex(p[0]), shoe: hex(p[1]), jacket: hex(p[2]), sleeve: hex(p[3]), skin: hex(p[4]), hood: hex(p[5]), pack: hex('#3b4034'), hair: hex(p[6]), mask: hex(p[7]), eye: hex('#2a2420'), rib: hex(shade(p[2], 0.8)) }; }
function npcSpr(id, dir) { const N = NPCS[id]; CN = N.C; HAIRN = N.hair; return sprOf(2, dir, 0, '', 'npc:' + id); }
const NOGIVE = ['pet', 'sample', 'soju', 'beer', 'cure'];
const FNEED = { clr786: ['5층 감염자 정리', () => !!(S.zf && S.zf.b786_5 && S.zf.b786_5.length === 0)] };
const needName = k => k.slice(0, 2) === 'f:' ? FNEED[k.slice(2)][0] : (k.slice(0, 2) === 'c:' ? (k.slice(2) === '음료' ? '마실 것' : '먹을 것') : ITEMS[k].n);
const needHave = k => k.slice(0, 2) === 'f:' ? (FNEED[k.slice(2)][1]() ? 1 : 0) : (k.slice(0, 2) === 'c:' ? S.inv.filter(v => ITEMS[v].c === k.slice(2) && NOGIVE.indexOf(v) < 0).length : S.inv.filter(v => v === k).length);
const needOk = N => N.need.every(([k, n]) => needHave(k) >= n);
const needText = N => N.need.map(([k, n]) => needName(k) + ' ' + Math.min(n, needHave(k)) + '/' + n).join(' · ');
function npcPlace(F, put) {                             // 방 제일 안쪽 빈자리에 세운다. 그 둘레는 감염자가 못 들어오는 안전지대
  const w = IN.w, h = IN.h; IN.safe = new Uint8Array(w * h);
  for (const id in NPCS) {
    const N = NPCS[id]; if (N.F !== F) continue; let best = null, bs = -1; const d = N.door ? IN.doors.find(q => q.n === N.door) : null;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x; if (IN.t[k] !== 1 || IN.o[k]) continue; if (d ? Math.abs(x - d.x) > 2 || (d.y < 7 ? y > 5 : y < 10) : IN.room[k] !== N.room) continue;
      let fr = 0; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (y + ay) * w + x + ax; if (IN.t[q] === 1 && !IN.o[q]) fr++; } if (fr < 2) continue;
      const sc = Math.abs(y - 7.5) * 3 + hash2(x * 3 + 1, y * 5 + 2) + (F === 'st1' ? Math.hypot(x - 16.5, y - 12.5) * 0.6 : 0); if (sc > bs) { bs = sc; best = [x, y]; }
    }
    if (!best) continue; put('prop', best[0], best[1], IN.room[best[1] * w + best[0]], { v: 'npc', npc: id, n: N.n, h: 1.7, act: N.n + (jong(N.n) ? '과' : '와') + ' 이야기하기' });
    if (d) { d.n = N.door + ' · 안에 사람 있어요'; if (d.st === 'locked') d.st = 'closed'; }
    const q = [best[0] + best[1] * w]; IN.safe[q[0]] = 1;
    for (let i = 0; i < q.length; i++) { const c = q[i], x = c % w, y = (c - x) / w; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, k = nx + ny * w; if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1 || IN.safe[k] || IN.t[k] !== 1 || Math.hypot(nx - best[0], ny - best[1]) > 5.2) continue; IN.safe[k] = 1; q.push(k); } }
  }
}
/* 대화 창 */
let TK = null;
const talkOpen = () => $('talk').style.display === 'flex';
function talkShow() {
  const N = NPCS[TK.id], pg = TK.pages[TK.i], last = TK.i === TK.pages.length - 1; $('tkn').textContent = N.n; $('tkr').textContent = N.role; $('tkt').textContent = pg;
  const B = $('tkb'); B.textContent = ''; const btn = (t, fn, pri) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (pri) b.className = 'pri'; b.addEventListener('click', () => { sfx('ui'); fn(); }); B.appendChild(b); };
  if (!last) btn('다음', () => { TK.i++; talkShow(); }, 1); else { if (S.fatigue <= 70) btn('여기서 눈 좀 붙인다', sleep); if (TK.ch) for (const c of TK.ch) btn(c[0], c[1], c[2]); else btn('닫기', talkClose, 1); }
  $('tkq').textContent = last && TK.info ? TK.info : ''; $('tkq').style.display = last && TK.info ? 'block' : 'none';
}
function talkSet(pages, ch, info) { TK.pages = pages; TK.i = 0; TK.ch = ch || null; TK.info = info || ''; talkShow(); }
function talkClose() { $('talk').style.display = 'none'; TK = null; save(); }
function talk(id) {
  const N = NPCS[id], st = (S.q || (S.q = {}))[id] || 0; TK = { id }; if (sheetOpen) closeSheet();
  CN = N.C; HAIRN = N.hair; const cv2 = $('tkp'), s = renderChar(14, Math.PI / 4, 0, 0, 2, '', 'npc:' + id); cv2.width = 44; cv2.height = 58; const x = cv2.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 44, 58); x.drawImage(s.c, 22 - s.ox, 47 - s.oy);
  $('talk').style.display = 'flex';
  const give = () => {
    for (const [k, n] of N.need) for (let i = 0; i < n; i++) { let j = -1; if (k.slice(0, 2) === 'c:') { let bv = 1e9; S.inv.forEach((v, q) => { if (ITEMS[v].c !== k.slice(2) || NOGIVE.indexOf(v) >= 0) return; const f = FOOD[v], val = f ? f[0] + f[1] + f[2] : 0; if (val < bv) { bv = val; j = q; } }); } else j = S.inv.indexOf(k); if (j >= 0) S.inv.splice(j, 1); }   // 종류로 받는 건 제일 덜 아까운 것부터 건넨다
    for (const r of N.reward) S.inv.push(r); S.q[id] = 2; sfx('equip'); syncEqQuiet(); const cnt = {}; for (const r of N.reward) cnt[r] = (cnt[r] || 0) + 1;
    logAdd(N.n + (jong(N.n) ? '을' : '를') + ' 도왔다. ' + Object.keys(cnt).map(r => ITEMS[r].n + (cnt[r] > 1 ? ' ' + cnt[r] + '개' : '')).join(', ') + (jong(ITEMS[N.reward[N.reward.length - 1]].n) ? '을' : '를') + ' 받았다.');
    talkSet(N.done, id === 'park' && S.notes.board && !S.fl.told18 ? [['정왕역에 열차가 서 있다고 알려 준다', () => { S.fl.told18 = 1; logAdd('18층 사람들에게 정왕역 열차 얘기를 했다.'); talkSet(['열차? 정왕역에?', '다리 아픈 사람이 많아서 다 같이는 못 가. 그래도 걸을 수 있는 사람들한테는 말해 둘게. 고맙네.']); }, 1], ['그냥 간다', talkClose]] : null, '받은 것: ' + Object.keys(cnt).map(r => ITEMS[r].n + (cnt[r] > 1 ? ' ×' + cnt[r] : '')).join(', '));
  };
  if (st === 2) return talkSet([N.after], id === 'park' && S.notes.board && !S.fl.told18 ? [['정왕역에 열차가 서 있다고 알려 준다', () => { S.fl.told18 = 1; logAdd('18층 사람들에게 정왕역 열차 얘기를 했다.'); talkSet(['열차? 정왕역에?', '다리 아픈 사람이 많아서 다 같이는 못 가. 그래도 걸을 수 있는 사람들한테는 말해 둘게. 고맙네.']); }, 1], ['닫기', talkClose]] : null);
  if (st === 1) return needOk(N) ? talkSet([id === 'park' ? '구했나?' : '구했어요?'], [['건넨다', give, 1], ['아직 아니다', talkClose]], needText(N)) : talkSet([N.wait], null, '필요한 것: ' + needText(N));
  const pages = (S.met && S.met[id] ? [] : N.meet).concat(id === 'teacher' && S.fl.memo && !(S.met && S.met[id]) ? ['역무실 책상에 알림장 펴 놓은 거, 그쪽이죠? 부모님들이 보면 좋겠네요.'] : [], [N.ask]); if (!S.met) S.met = {}; S.met[id] = 1;
  talkSet(pages, needOk(N) ? [['지금 건넨다', give, 1], ['나중에', talkClose]] : [['구해다 주겠다', () => { S.q[id] = 1; logAdd(N.n + '에게 ' + N.need.map(([k, n]) => needName(k) + ' ' + n + '개').join(', ') + '를 구해다 주기로 했다.'); talkSet([N.yes], null, '할 일에 적어 뒀다: ' + needText(N)); }, 1], ['지금은 어렵다', () => talkSet([N.no])]], '부탁: ' + needText(N));
}
/* ---------- 할 일 ----------
   본 줄기는 처음부터 보이고, 곁가지는 관련 기록을 읽어야 생긴다. */
const QUESTS = [
  ['s', '굴러가는 것 구하기', '역까지 걸어가기엔 멀다. 열쇠가 꽂힌 차나 안 묶인 자전거, 킥보드를 찾는다. 엔진 달린 건 시끄럽다.', () => S.fl.act1, () => S.fl.rode, 0, '탈것을 구해서 탔다.'],
  ['s', '기름 구하기', '빈 말통을 들고 주유소 주유기로 간다. 호스가 있으면 다른 차에서 빼낼 수도 있다.', () => S.fl.rode || S.notes.gas || S.notes.taxi, () => S.fl.fuel1, 0, '주유소에서 기름을 받았다.'],
  ['m', '선호 찾기', '5층 연구소 루멘바이오.', () => true, () => S.fl.doyun],
  ['m', '마스터키 챙기기', '1층 사감실 열쇠 보관함. 선호 폰에 적혀 있었다.', () => S.fl.doyun, () => S.fl.key],
  ['m', '생활관 나가기', '1층 로비 현관 셔터.', () => S.fl.key, () => S.fl.act1],
  ['m', '정왕역까지 걸어가기', '길에 남은 화살표와 표지판을 따라간다.', () => S.fl.act1, () => S.fl.seenSt],
  ['m', '기관사 열쇠 찾기', '대합실 역무원의 출입증으로 역무실에 들어간다.', () => S.fl.seenSt, () => S.inv.indexOf('trainkey') >= 0 || S.fl.power || S.fl.act2],
  ['m', '발전기 돌리기', '주유소에서 경유 말통을 구해 역 기계실에 넣는다.', () => S.fl.seenSt, () => S.fl.power],
  ['m', '선로 치우기', '승강장 선로를 막은 손수레.', () => S.fl.seenSt, () => S.fl.track],
  ['m', '열차 출발', '떠나면 정왕동으로는 못 돌아온다.', () => S.fl.seenSt, () => S.fl.act2 || S.fl.left],
  ['s', '가라앉히는 약 만들기', '검체 다섯 개와 손소독제 하나. 선호 실험 노트대로.', () => S.notes.lab, () => S.fl.cure, 0, '선호 노트대로 만들었다.'],
  ['s', '812호', '8층 냉장고 먹을 걸 812호가 다 들고 갔다고 한다. 문은 잠겨 있다.', () => S.notes.share, () => S.notes.h812, 0, '812호는 비어 있었다. 먹을 건 거의 그대로 남아 있었다.'],
  ['s', '18층 사람들', '리셉션홀에서 헬기를 기다린다고 했다.', () => S.notes.board || S.notes.roof, () => S.seenF[18], 0, '18층 리셉션홀에 열두 명이 모여 있다.'],
  ['s', '지하 식당 창고', '쌀이랑 김이 남아 있다. 대기소로 쓰던 곳이라 위험하다.', () => S.notes.mess || S.notes.board, () => S.seenF[0], 0, '대기소로 쓰던 식당이다. 창고는 아무도 안 털었다.'],
  ['s', '지구대 장비 보관함', '근무 일지에 열어 뒀다고 적혀 있다.', () => S.notes.pol, () => S.fl.gun, 0, '보관함은 열려 있었다. 권총이 한 자루 있었다.'],
  ['s', '돌아오지 않은 드론', '역 광장 쪽에서 떨어졌다. 찍힌 게 남아 있을지도 모른다.', () => S.notes.drone, () => S.notes.sd, 0, '드론은 못 찾았다. 가로등 밑에서 메모리 카드만 주웠다.'],
  ['s', '역무실에 메모 남기기', '어린이집 선생님이 못 만나면 역무실에 메모를 남겨 달라고 했다.', () => S.notes.r4, () => S.fl.memo, 0, '알림장을 역무실 책상에 펴 놨다.'],
];
function propsOf(cx, cy) {                              // 길가 소품: 가로등, 전봇대, 주차된 차. 길을 따라 24m마다 하나씩, 자리는 늘 같다
  const key = cx * 4096 + cy; let T = propCache.get(key); if (T) return T; T = []; propCache.set(key, T);
  const x0 = cx * CELL, y0 = cy * CELL; if (WAY) for (const q of WAY.signs) if (q.x >= x0 && q.x < x0 + CELL && q.y >= y0 && q.y < y0 + CELL) T.push(q); query(IX.r, M.roads, x0, y0, x0 + CELL, y0 + CELL, tmpP);
  let vi = 0; for (const e of SPEC) if (e.x >= x0 && e.x < x0 + CELL && e.y >= y0 && e.y < y0 + CELL && !(e.veh && S.veh && S.veh[e.id] && S.veh[e.id].m)) T.push(e);
  for (const r of tmpP) { if (r.c < 1 || !(r.w > 3)) continue; const P = r.p; let acc = hash2(P.length, Math.round(P[0])) * 20;
    for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], ay = P[i + 1], bx = P[i + 2], by = P[i + 3], L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
      for (let d = 13 - acc % 13; d < L; d += 13) { const n = Math.round((acc + d) / 13), side = n & 1 ? 1 : -1, hv = hash2(n * 7 + P.length, Math.round(ax + ay)), kind = hv < 0.1 ? 2 : hv < 0.22 ? 1 : hv < 0.4 ? 3 : hv < 0.55 ? 4 : hv < 0.63 ? 5 : hv < 0.73 ? 6 : hv < 0.82 ? 7 : hv < 0.9 ? 8 : hv < 0.95 ? 10 : 11, off = kind === 3 ? Math.max(0.4, r.w / 2 - 1.2) : kind === 11 ? r.w * 0.15 : kind === 5 ? r.w / 2 - 0.4 : kind === 1 || kind === 2 || kind === 6 ? r.w / 2 + 0.8 : r.w / 2 + 1.6;
        const px = ax + ux * d - uy * off * side, py = ay + uy * d + ux * off * side; if (px < x0 || px >= x0 + CELL || py < y0 || py >= y0 + CELL || insideBuilding(px, py) || (kind === 3 && r.w < 6)) continue;
        if (kind === 3 || kind === 8) { const id = 'c' + cx + '_' + cy + '_' + (vi++), u = hash2(n * 13 + 5, Math.round(ax - ay)); if (S.veh && S.veh[id] && S.veh[id].m) continue;   // 몰고 간 차는 원래 자리에 없다
          const t = kind === 3 ? (u < 0.2 ? 'mini' : u < 0.5 ? 'sedan' : u < 0.68 ? 'suv' : u < 0.76 ? 'taxi' : u < 0.88 ? 'truck' : u < 0.97 ? 'van' : 'sedan') : u < 0.3 ? 'moto' : u < 0.62 ? 'bike' : 'kick';
          T.push(vehMake(id, t, px, py, Math.atan2(uy, ux) + (kind === 8 ? 1.2 + u : hv * 100 % 1 < 0.5 ? Math.PI : 0) + (hv * 1000 % 1 - 0.5) * 0.12, hv)); continue; }
        T.push({ pr: kind, x: px, y: py, ux, uy, v: hv, r: 1 }); }
      acc += L; } }
  query(IX.a, M.areas, x0, y0, x0 + CELL, y0 + CELL, tmpP);   // 주차장: 칸마다 세워 둔 차
  for (const a of tmpP) { if (a.k !== 'parking') continue;
    for (let gy = Math.ceil(Math.max(a.bb[1], y0) / 6.2); gy * 6.2 < Math.min(a.bb[3], y0 + CELL); gy++) for (let gx = Math.ceil(Math.max(a.bb[0], x0) / 2.8); gx * 2.8 < Math.min(a.bb[2], x0 + CELL); gx++) {
      const px = gx * 2.8, py = gy * 6.2, hv = hash2(gx * 3 + 1, gy * 5 + 2); if (hv > 0.4 || !inPoly(px, py, a.p) || !inPoly(px + 1, py + 2.3, a.p) || !inPoly(px - 1, py - 2.3, a.p) || insideBuilding(px, py) || insideBuilding(px, py + 2.2) || insideBuilding(px, py - 2.2)) continue;
      const id = 'k' + gx + '_' + gy, u = hash2(gx * 7 + 3, gy * 11 + 1); if (S.veh && S.veh[id] && S.veh[id].m) continue;
      T.push(vehMake(id, u < 0.22 ? 'mini' : u < 0.55 ? 'sedan' : u < 0.78 ? 'suv' : u < 0.9 ? 'van' : 'truck', px, py, (hv * 100 % 1 < 0.5 ? 1 : -1) * Math.PI / 2 + (hv * 1000 % 1 - 0.5) * 0.08, hv * 2.5)); } }
  return T;
}
function drawProp(e) {
  if (e.veh) return drawVeh(e); if (e.pr === 31) return drawPump(e); if (e.pr >= 32) return drawProp2(e);
  const x = e.x, y = e.y, lf = e.v * 10 % 1 < 0.5;
  if (e.pr === 20) { const lx = Math.abs(e.ux) > Math.abs(e.uy); box(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 0, 3.3, '#7d858b'); box(lx ? x - 0.06 : x - 0.95, lx ? y - 0.95 : y - 0.06, lx ? x + 0.06 : x + 0.95, lx ? y + 0.95 : y + 0.06, 2.45, 0.8, e.col); signQ.push(e); return; }   // 길 안내 표지판
  if (e.pr === 1 && lampAt(x, y)) { lit(lf ? x - 0.82 : x + 0.82, y, 12, '255,214,150', 0.9); LE.push([lf ? x - 0.82 : x + 0.82, y, 5.1]); }
  else if (e.pr === 2 && lampAt(x, y)) { lit(x, y, 8, '226,236,255', 0.6); LE.push([x, y, 5.9]); }
  if (e.pr === 1) { box(x - 0.08, y - 0.08, x + 0.08, y + 0.08, 0, 5.2, '#6f777d'); box(lf ? x - 1 : x - 0.08, y - 0.07, lf ? x + 0.08 : x + 1, y + 0.07, 5.2, 0.12, '#5d656b'); box(lf ? x - 1.05 : x + 0.6, y - 0.14, lf ? x - 0.6 : x + 1.05, y + 0.14, 5.02, 0.16, '#f1e7b8'); }
  else if (e.pr === 2) { box(x - 0.13, y - 0.13, x + 0.13, y + 0.13, 0, 8, '#8a7f72'); box(x - 0.26, y - 0.26, x + 0.26, y + 0.26, 5.6, 0.75, '#9aa0a2'); box(x - 1.1, y - 0.07, x + 1.1, y + 0.07, 7.3, 0.12, '#6b6258'); }
  else if (e.pr === 3) { const lx = Math.abs(e.ux) > Math.abs(e.uy), a = lx ? 2.15 : 0.9, b2 = lx ? 0.9 : 2.15, col = ['#e9eaec', '#2b2f35', '#8d9297', '#b5332a', '#3a5f8a', '#d9d6cf'][Math.floor(e.v * 60) % 6];
    g.fillStyle = 'rgba(20,26,34,.25)'; g.beginPath(); g.ellipse(SX(x, y), SY(x, y), Z * (a + b2) * 0.75, Z * (a + b2) * 0.38, 0, 0, 7); g.fill();
    if (lx) { box(x - 1.5, y - 0.92, x - 0.9, y + 0.92, 0, 0.32, '#1f2124'); box(x + 0.9, y - 0.92, x + 1.5, y + 0.92, 0, 0.32, '#1f2124'); } else { box(x - 0.92, y - 1.5, x + 0.92, y - 0.9, 0, 0.32, '#1f2124'); box(x - 0.92, y + 0.9, x + 0.92, y + 1.5, 0, 0.32, '#1f2124'); }
    box(x - a, y - b2, x + a, y + b2, 0.28, 0.55, col);
    const cx0 = lx ? x - 1.05 : x - 0.8, cx1 = lx ? x + 1.2 : x + 0.8, cy0 = lx ? y - 0.8 : y - 1.05, cy1 = lx ? y + 0.8 : y + 1.2; box(cx0, cy0, cx1, cy1, 0.83, 0.5, shade(col, 0.93)); deco(cx0, cy0, cx1, cy1, 0.83, 0.5, col, 'g'); }
  else if (e.pr === 4) { box(x - 0.5, y - 0.3, x, y + 0.2, 0, 0.45, '#e8e8e4'); box(x, y - 0.2, x + 0.5, y + 0.3, 0, 0.4, '#4a78b5'); box(x - 0.2, y + 0.1, x + 0.3, y + 0.6, 0, 0.35, '#2b2f35'); box(x - 0.42, y - 0.22, x - 0.1, y + 0.1, 0.45, 0.12, '#f4f4f0'); }
  else if (e.pr === 5) { box(x - 0.2, y - 0.2, x + 0.2, y + 0.2, 0, 0.06, '#2b2f35'); box(x - 0.12, y - 0.12, x + 0.12, y + 0.12, 0.06, 0.55, '#e0662a'); box(x - 0.13, y - 0.13, x + 0.13, y + 0.13, 0.3, 0.1, '#f1ede2'); }
  else if (e.pr === 6) { for (const k of [0, 1.3]) { const bx = x + e.ux * k, by = y + e.uy * k; box(bx - 0.1, by - 0.1, bx + 0.1, by + 0.1, 0, 0.9, '#d9b13b'); box(bx - 0.11, by - 0.11, bx + 0.11, by + 0.11, 0.6, 0.1, '#2b2f35'); } }
  else if (e.pr === 7) { const sc = ['#b5482f', '#3a5f8a', '#2f6f4a', '#c79a1e'][Math.floor(e.v * 80) % 4]; box(x - 0.32, y - 0.08, x + 0.32, y + 0.08, 0, 1.05, sc); face(x - 0.26, y + 0.08, x + 0.26, y + 0.08, 0.3, 0.95, '#f6f3ea'); face(x - 0.2, y + 0.08, x + 0.2, y + 0.08, 0.7, 0.8, sc); face(x - 0.2, y + 0.08, x + 0.1, y + 0.08, 0.5, 0.56, '#8c9499'); }
  else if (e.pr === 8) { box(x - 0.85, y - 0.05, x - 0.4, y + 0.05, 0, 0.62, '#1f2124'); box(x + 0.4, y - 0.05, x + 0.85, y + 0.05, 0, 0.62, '#1f2124'); box(x - 0.65, y - 0.04, x + 0.65, y + 0.04, 0.3, 0.42, ['#3a5f8a', '#b5332a', '#4f7f52'][Math.floor(e.v * 70) % 3]); box(x - 0.45, y - 0.1, x - 0.2, y + 0.1, 0.72, 0.1, '#2b2f35'); box(x + 0.55, y - 0.2, x + 0.62, y + 0.2, 0.72, 0.2, '#8c9499'); }
  else if (e.pr === 10) { box(x - 0.45, y - 0.45, x + 0.2, y + 0.2, 0, 0.5, '#c4a574'); deco(x - 0.45, y - 0.45, x + 0.2, y + 0.2, 0, 0.5, '#c4a574', 's'); box(x - 0.05, y - 0.05, x + 0.55, y + 0.55, 0, 0.36, '#b8996a'); box(x - 0.35, y - 0.35, x + 0.1, y + 0.1, 0.5, 0.3, '#d2b684'); }
  else { g.fillStyle = 'rgba(105,32,32,.5)'; g.beginPath(); g.ellipse(SX(x, y), SY(x, y), Z * 1.1, Z * 0.5, 0, 0, 7); g.ellipse(SX(x + 0.9, y + 0.4), SY(x + 0.9, y + 0.4), Z * 0.4, Z * 0.2, 0, 0, 7); g.fill(); }
}
function drawPlaceMarks() {                             // 바깥 화면: 들어갈 수 있는 곳의 이름표와 역 방향 화살표
  u.font = '700 12px Pretendard, sans-serif'; u.textAlign = 'center';
  query(IX.b, M.blds, pl.x - 38, pl.y - 38, pl.x + 38, pl.y + 38, tmpS); let drawn = 0, locks = 0;
  tmpS.sort((a, b) => Math.hypot(a.cx - pl.x, a.cy - pl.y) - Math.hypot(b.cx - pl.x, b.cy - pl.y));
  for (const b of tmpS) {                               // 간판: 가까운 가게부터
    if (b === TIP) continue;
    if (b.closed) { const lx = SX(b.cx, b.cy), ly = SY(b.cx, b.cy) - Math.min(b.h || 6, 8) * HK * Z * 0.5; if (locks < 6 && Math.hypot(b.cx - pl.x, b.cy - pl.y) < 26 && lx > 40 && lx < W - 40 && ly > 80 && ly < H - 30) { locks++; u.fillStyle = '#22262b'; u.fillRect(Math.round(lx - 25), Math.round(ly - 10), 50, 20); u.fillStyle = 'rgba(244,241,234,.96)'; u.fillRect(Math.round(lx - 24), Math.round(ly - 9), 48, 18); u.fillStyle = '#b3241c'; u.fillRect(Math.round(lx - 18), Math.round(ly - 2), 9, 7); u.strokeStyle = '#b3241c'; u.lineWidth = 1.6; u.beginPath(); u.arc(Math.round(lx - 13.5), Math.round(ly - 2), 3, Math.PI, 0); u.stroke(); u.fillStyle = '#22262b'; u.font = '700 11px Pretendard, sans-serif'; u.fillText('잠김', lx + 7, ly + 4); } continue; }
  }
  u.font = '600 10px Pretendard, sans-serif';
  for (const p of M.pois) { if (p.k !== 'bus' || Math.abs(p.x - pl.x) > 30 || Math.abs(p.y - pl.y) > 30) continue; const sx = SX(p.x, p.y), sy = SY(p.x, p.y); if (sx < 40 || sx > W - 40 || sy < 80 || sy > H - 20) continue; const t = (p.n || '버스') + ' 정류장', tw = u.measureText(t).width + 10; u.fillStyle = '#3a5f8a'; u.fillRect(sx - 1, sy - 22, 2, 22); u.fillRect(Math.round(sx - tw / 2), Math.round(sy - 36), Math.round(tw), 15); u.fillStyle = '#fff'; u.fillText(t, sx, sy - 25); }
  u.font = '700 12px Pretendard, sans-serif';
  for (const b of S.wd || []) { const sx = SX(b.x, b.y), sy = SY(b.x, b.y); if (sx < -40 || sx > W + 40 || sy < 0 || sy > H + 20) continue; const t = b.n || (b.d ? '내려놓은 물건' : '떨어진 가방'), tw = Math.round(u.measureText(t).width / 2) + 7; u.fillStyle = b.d === 2 ? '#8a5a3c' : '#3d5a80'; u.fillRect(sx - 7, sy - 12, 14, 12); u.fillStyle = b.d === 2 ? '#5f3d28' : '#2c4463'; u.fillRect(sx - 3, sy - 15, 6, 3); u.fillStyle = '#22262b'; u.fillRect(sx - tw - 1, sy - 35, tw * 2 + 2, 19); u.fillStyle = 'rgba(244,241,234,.96)'; u.fillRect(sx - tw, sy - 34, tw * 2, 17); u.fillStyle = '#22262b'; u.fillText(t, sx, sy - 21); }
  for (const p of PLACES) { const sx = SX(p.x, p.y), sy = SY(p.x, p.y); if (sx < -40 || sx > W + 40 || sy < 0 || sy > H) continue; const tw = u.measureText(p.n).width + 14; u.fillStyle = '#b5482f'; u.fillRect(sx - tw / 2, sy - 44, tw, 20); u.fillRect(sx - 1, sy - 24, 2, 20); u.fillStyle = '#fff'; u.fillText(p.n, sx, sy - 30); }
  const st = PLACES[0]; if (!st || !S.fl.act1 || S.fl.act2 || !OPT.arrow) return;   // 화면 화살표는 설정에서 켰을 때만
  const sx = SX(st.x, st.y), sy = SY(st.x, st.y); if (sx > 60 && sx < W - 60 && sy > 60 && sy < H - 60) return;
  uFixed();                                             // 방향 화살표는 화면에 붙는다
  const a = Math.atan2(sy - H / 2, sx - W / 2), r = Math.min(W, H) / 2 - 46, cx = W / 2 + Math.cos(a) * r * (W / H) * 0.82, cy = H / 2 + Math.sin(a) * r, d = Math.hypot(st.x - pl.x, st.y - pl.y);
  u.save(); u.translate(cx, cy); u.rotate(a); u.fillStyle = '#b5482f'; u.beginPath(); u.moveTo(14, 0); u.lineTo(-8, -9); u.lineTo(-8, 9); u.fill(); u.restore();
  const t = '정왕역 ' + (d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d / 10) * 10 + 'm'), tw = u.measureText(t).width + 12; u.fillStyle = '#22262b'; u.fillRect(cx - tw / 2 - 1, cy + 13, tw + 2, 20); u.fillStyle = 'rgba(244,241,234,.96)'; u.fillRect(cx - tw / 2, cy + 14, tw, 18); u.fillStyle = '#22262b'; u.fillText(t, cx, cy + 27); uWorld();
}

/* ---------- 층 이동과 1막 ----------
   9층에서 1층 현관까지. 6층 계단은 누군가 쌓아 둔 가구로 막혀 있고, 1층 방화문은 5층 사감실의 마스터키로 연다. */
function switchFloor(nf) { karaT = 0; S.floor = nf; buildFloor(); initZoms(); const ar = arrive(nf); pl.x = camX = ar[0]; pl.y = camY = ar[1]; pl.dir = 2; if (!S.seenF[nf]) { S.seenF[nf] = 1; const t = FLAVOR[nf] || (nf >= 15 && nf <= 17 ? FLAVOR.w : null); if (t) { toast(t, 4200); logAdd(t); } } }
function goStairs(dir) {
  if (hold) { toast('이걸 들고 계단은 못 간다.'); return; }
  if (!(dir < 0 && S.floor === 7 && !S.fl.bar && !isB(S.floor) && !out(S.floor))) sfx('stairs');
  if (isB(S.floor)) { const b = bOf(S.floor), n = bFl(S.floor) + dir; if (n < 1 || n > blv(b)) return; fade(n + '층으로 ' + (dir < 0 ? '내려갔다.' : '올라갔다.'), () => { viaStairs = 1; switchFloor('b' + b.i + (n > 1 ? '_' + n : '')); viaStairs = 0; }); return; }
  if (out(S.floor)) { const nx = S.floor === 'st1' ? 'st2' : 'st1'; fade(fname(nx) + '으로 ' + (dir < 0 ? '내려갔다.' : '올라갔다.'), () => { viaStairs = 1; switchFloor(nx); viaStairs = 0; }); return; }
  const nf = S.floor + dir;
  if (dir < 0 && S.floor === 7 && !S.fl.bar) {             // 생활관 구역과 아래 공용층 사이: 누군가 계단참을 막아 두었다
    toast('계단에 책상이랑 캐비닛이 쌓여 있다. 치우는 중. 소리가 엄청 크다.', 3200); noise(pl.x, pl.y, 16, true);
    startBusy(6, () => { S.fl.bar = 1; noise(pl.x, pl.y, 16, true); toast('한 명 지나갈 틈이 생겼다.'); logAdd('7층 계단 가구를 치웠다. 엄청 시끄러웠다.'); save(); }, 'bar', '계단 가구 치우는 중'); return;
  }
  if (nf === 0 && S.inv.indexOf('masterkey') < 0) { toast('지하로 내려가는 방화셔터가 내려와 있다. 마스터키가 있어야 한다.', 3200); return; }
  fade(fname(nf) + '으로 ' + (dir < 0 ? '내려갔다.' : '올라갔다.'), () => switchFloor(nf));
}
function goalText() {
  if (S.fl.act2) return '신림 편은 준비 중';
  if (S.fl.act1) { const I = k => S.inv.indexOf(k) >= 0; if (!S.fl.seenSt) return '정왕역까지 걸어간다'; if (!I('trainkey')) return I('stationcard') ? '역무실에서 기관사 열쇠를 찾는다' : '대합실의 역무원에게서 출입증을 얻는다'; if (!S.fl.power) return I('diesel') ? '역 기계실 발전기에 경유를 넣는다' : '주유소에서 경유 말통을 구해 온다'; if (!S.fl.track) return '승강장에서 선로를 치운다'; return '열차를 출발시킨다'; }
  if (S.inv.indexOf('masterkey') >= 0) return S.floor === 1 ? '로비 현관 셔터를 열고 나간다' : '1층 로비 현관으로 간다';
  if (!S.fl.doyun && S.floor >= 5 && S.floor <= 9) return S.floor === 5 ? '불 켜진 연구소에서 선호를 찾는다' : '5층 연구소로 선호를 찾으러 간다';
  if (S.floor === 7 && !S.fl.bar) return '계단을 막은 가구를 치운다';
  return S.floor === 1 ? '사감실에서 마스터키를 찾는다' : '1층까지 내려간다';
}
let karaT = 0, karaP = null;
/* 날짜에 걸린 사건: 재난문자는 꺼 두지 않은 모든 폰을 울린다 */
const EVENTS = [
  { id: 'a1', t: 560, sms: '[시흥시청] 정왕동 일대에서 원인 불명의 집단 폭력 사태가 발생했습니다. 외출을 삼가고 출입문을 잠그십시오.' },
  { id: 'a2', t: 840, sms: '[중대본] 수도권 전역에 이동 중지를 권고합니다. 발열, 기침 증상이 있는 사람과의 접촉을 피하십시오.' },
  { id: 'a3', t: 1440 + 540, sms: '[한국산업기술대] 전 강좌 무기한 휴강. 생활관 사생은 호실에서 대기하십시오. 식당 운영을 중단합니다.' },
  { id: 'a4', t: 2 * 1440 + 720, sms: '[시흥시청] 통신 장애가 예상됩니다. 물과 식량을 확보하고 구조를 기다리십시오.' },
  { id: 'c1', t: 1440 + 380, sms: '[시흥시청] 차량 이동을 자제하십시오. 주요 도로가 사고 차량으로 막혀 있습니다. 엔진 소리는 감염자를 부릅니다.' },
  { id: 'c2', t: 1440 + 1290, msg: '멀리서 차 경보기가 한참 울리다 멎었다.', fn: () => { if (S.scene === 'world') LURE = { x: pl.x + 70, y: pl.y - 50, t: 18, al: 1 }; } },
  { id: 'c3', t: 3 * 1440 + 840, fn: () => { if (S.scene === 'world') { LURE = { x: pl.x - 90, y: pl.y + 60, t: 40 }; toast('어디서 폭죽 터지는 소리가 난다. 누가 일부러 터뜨리는 것 같다. 바깥 감염자가 그쪽으로 간다.', 5200); } } },
  { id: 'w', t: 4 * 1440 + 480, msg: '물이 안 나온다. 받아 둔 물이 전부다.', fn: () => S.fl.nowater = 1 },
  { id: 'h', t: 5 * 1440 + 900, msg: '헬기 소리가 난다. 건물 안 감염자들이 한꺼번에 움직인다.', fn: () => { for (const z of zoms) { z.st = 'inv'; z.slow = 0; z.tx = 2 + ((Math.random() * 32) | 0); z.ty = 7 + ((Math.random() * 2) | 0); zf.delete(z); } } },
  { id: 'p', t: 7 * 1440 + 1200, msg: '정전이다. 전기가 다 나갔다.', fn: () => S.fl.nopower = 1 },
];
function events() {
  const now = gameDay * 1440 + gameMin;
  for (const e of EVENTS) { if (S.ev[e.id] || now < e.t) continue; S.ev[e.id] = 1;
    if (e.fn) e.fn(); if (e.msg) toast(e.msg, 4200);
    if (e.sms) { showSms(e.sms);
      if (S.scene === 'in') { if (!S.mute) noise(pl.x, pl.y, 9, true);          // 내 폰
        for (let k = 0; k < 3; k++) { const x = 2 + ((Math.random() * 32) | 0), y = Math.random() < 0.5 ? 3 : 12; noise(x + 0.5, y + 0.5, 6, true); } } }   // 주인 없는 방의 폰들
    save(); }
}
function showSms(t) { if (!S.mute) sfx('sms'); $('smst').textContent = t; $('smsm').style.display = S.mute ? 'none' : 'block'; $('sms').style.display = 'block'; clearTimeout(showSms.h); showSms.h = setTimeout(() => $('sms').style.display = 'none', 9000); }
$('smsx').addEventListener('click', () => { $('sms').style.display = 'none'; });
$('smsm').addEventListener('click', () => { S.mute = true; $('sms').style.display = 'none'; toast('폰을 무음으로 돌렸다. 다음부터 내 폰은 울리지 않는다.', 3000); save(); });

/* ---------- 감염자 ----------
   눈(시선이 닿을 때)과 귀(소리 반경)로 쫓는다. 문은 열지 못하고, 닫힌 문 앞에서는 두드린다. */
const zf = new WeakMap();                              // 감염자마다의 길 찾기 지도 (저장하지 않는다)
let sneezeT = 40;
let zoms = [], fx = [], stepT = 0, atkCd = 0, flow = null, flowT = 0, hitT = 0;
function losT(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) * 4), ex = Math.floor(x1), ey = Math.floor(y1);
  for (let i = 1; i < n; i++) { const cx = Math.floor(x0 + dx * i / n), cy = Math.floor(y0 + dy * i / n); if (cx === ex && cy === ey) break; const t = tileAt(cx, cy); if (t === 2 || t === 0 || (t === 3 && IN.dmap[cy * IN.w + cx].st !== 'open')) return false; }
  return true;
}
function bfs(tx, ty, zo) {                              // 목적지에서 퍼져 나가는 거리 지도. zo: 감염자용, 안전지대는 막힌 곳으로 친다
  const w = IN.w, h = IN.h, D2 = new Int16Array(w * h).fill(-1), q = [tx + ty * w]; D2[q[0]] = 0;
  for (let i = 0; i < q.length; i++) { const c = q[i], x = c % w, y = (c - x) / w, d = D2[c] + 1;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = nx + ny * w; if (D2[k] >= 0 || solidIn(nx, ny) || (zo && IN.safe && IN.safe[k])) continue; D2[k] = d; q.push(k); } }
  return D2;
}
function restoreDrops() { IN.drops = []; for (const d of S.drops) if ((d.f || 9) === S.floor) IN.drops.push({ k: 'drop', x: d.x, y: d.y, id: d.id, cont: 'drop', label: d.label, body: d.body }); if (S.dev) for (const d of S.dev) if (d.f === S.floor) IN.drops.push({ k: 'drop', x: Math.floor(d.x), y: Math.floor(d.y), dev: d }); }
function addDrop(x, y, label, items, body) {
  const tx = Math.floor(x), ty = Math.floor(y), id = 'drop:' + S.seed + ':' + S.drops.length + ':' + ((gameDay * 1440 + gameMin) | 0);
  S.conts[id] = items; S.drops.push({ x: tx, y: ty, id, label, body: body ? 1 : 0, f: S.floor }); restoreDrops();
}
function initZoms() {
  restoreDrops(); fx = [];
  const F = S.floor; if (!S.zf) S.zf = {};
  if (!S.zf[F]) {
    const A0 = S.zf[F] = [], R = mulberry(strHash(S.seed + 'zoms' + F)), w = IN.w, cor = [], rooms = [], off = [];
    for (let y = 1; y < IN.h - 1; y++) for (let x = 1; x < w - 1; x++) { if (IN.t[y * w + x] !== 1 || IN.o[y * w + x]) continue; const r = IN.room[y * w + x]; if (r === 'home' || r === 'core' || (IN.home ? Math.hypot(x - IN.home.x, y - IN.home.y) < 9 : (out(F) ? Math.hypot(x - arrive(F)[0], y - arrive(F)[1]) < 7 : Math.hypot(x - 17.5, y - 5) < 6))) continue; (r === 'corridor' ? cor : r === 'office' ? off : rooms).push([x, y]); }
    const pick = (A, n) => { for (let i = 0; i < n && A.length; i++) { const p = A.splice((R() * A.length) | 0, 1)[0]; const k = zkRoll(R(), isB(F) && bOf(F).zc), z = { x: p[0] + 0.5, y: p[1] + 0.5, hp: k ? ZK[k].hp : 100 }; if (k) { z.k = k; z.mh = z.hp; } A0.push(z); } };
    if (out(F)) { pick(cor, F === 'st1' ? 2 : 1); pick(rooms, F === 'st2' ? 9 : F === 'st1' ? 6 : isB(F) ? 2 + (bOf(F).area > 400 ? 2 : 0) : 3); if (F === 'pol' || (isB(F) && bOf(F).m === 'police' && bFl(F) === 1)) A0.push({ x: 7.5, y: 12.5, hp: 140, who: '경찰관' }); if (F === 'st1') A0.push({ x: 16.5, y: 12.5, hp: 130, who: '역무원' }); }
    else pick(cor, F >= 9 ? 2 : F === 0 ? 5 : Math.min(5, 2 + ((10 - F) >> 1))); if (!out(F)) pick(rooms, F === 0 ? 14 : F <= 5 ? 7 : F > 9 ? 4 : 5); pick(off, 2);
    if (F === 5) A0.push({ x: 22.5, y: 3.5, hp: 170, who: '선호' });
    if (F === 'b786_5') pick(cor, 8);
    if (isB(F) && martOf(bOf(F), bFl(F))) { pick(rooms, 12); pick(cor, 3); }   // 대형마트: 물건이 많은 만큼 많다   // 502호 사람들이 못 나오는 이유
    for (const id in ZSTORY) { const D = ZSTORY[id]; if (!D.room || R() >= D.p) continue; let hasNpc = false; for (const q in NPCS) if (NPCS[q].F === F && NPCS[q].room === D.room) hasNpc = true; if (hasNpc) continue;
      const C = []; for (let y = 1; y < IN.h - 1; y++) for (let x = 1; x < w - 1; x++) if (IN.room[y * w + x] === D.room && IN.t[y * w + x] === 1 && !IN.o[y * w + x] && !(IN.safe && IN.safe[y * w + x])) C.push([x, y]); if (!C.length) continue;
      const c = C[(R() * C.length) | 0]; A0.push({ x: c[0] + 0.5, y: c[1] + 0.5, hp: D.hp, mh: D.hp, who: D.who, k: D.k, zs: id }); }
    { const NP = IN.list.filter(o => o.v === 'npc'); if (NP.length) S.zf[F] = A0.filter(z => z.who || !NP.some(o => Math.hypot(o.x + 0.5 - z.x, o.y + 0.5 - z.y) < 5.5 || (!OPENR[o.room] && IN.room[Math.floor(z.y) * IN.w + Math.floor(z.x)] === o.room))); }   // 사람이 숨어 있는 곳 근처에는 처음부터 없다                       // 불 켜진 연구소 안   // 아래층일수록 많다. 사감실에는 반드시 둘
  }
  if (IN.safe) S.zf[F] = S.zf[F].filter(z => z.who || !IN.safe[Math.floor(z.x) + Math.floor(z.y) * IN.w]);
  zoms = S.zf[F]; for (const z of zoms) { if (z.who === '도윤 선배') z.who = '선호'; z.st = 'idle'; z.dir = z.dir || 0; z.step = 0; z.stun = 0; z.cd = 0; z.mem = 0; z.wt = 1 + Math.random() * 3; z.bt = 0; z.ht = 0; }
}
function noise(x, y, r, show) {                         // 소리: 벽 너머로는 절반쯤만 간다
  if (S.scene === 'world') { for (const z of wz) if (Math.hypot(z.x - x, z.y - y) < r * 2.2) z.st = 'chase', z.mem = 8; return; }
  if (show) fx.push({ x, y, r, t: 0, a: 0.5 });
  for (const z of zoms) { const d = Math.hypot(z.x - x, z.y - y); if (d < (losT(x, y, z.x, z.y) ? r : r * 0.55) && z.st !== 'chase') { z.st = 'inv'; z.slow = 0; z.tx = Math.floor(x); z.ty = Math.floor(y); zf.delete(z); } }
}
const PRY = ['halligan', 'crowbar', 'axe'];   // 셔터 자물쇠나 캐비닛을 젖힐 수 있는 것(빠른 순)
const WEAP = { halligan: [72, 0.8], etool: [64, 0.6], taser: [18, 0.9], railhammer: [105, 1.25], katana: [92, 0.5], chainsaw: [130, 0.4], bokken: [36, 0.55], sickle: [38, 0.5], pickaxe: [60, 1.1], cleaver: [34, 0.48], lumber: [30, 0.75], nailbat: [58, 0.85], spear: [50, 0.6], axe: [55, 0.95], bat: [40, 0.8], hammer: [34, 0.6], pipe: [42, 0.9], crowbar: [50, 1.0], shovel: [44, 1.0], cue: [22, 0.5], baton: [34, 0.55], dumbbell: [46, 0.95], ext: [38, 0.85], golfclub: [36, 0.7], wrench: [32, 0.65], pan: [28, 0.6], knife: [26, 0.42], scissors: [14, 0.5], guitar: [24, 0.9], stand: [20, 0.7], umbrella: [16, 0.6], cutter: [12, 0.4], driver: [15, 0.45] };   // [피해, 다음 공격까지]
const WDUR = { halligan: 220, etool: 170, taser: 25, railhammer: 240, katana: 180, chainsaw: 60, bokken: 70, sickle: 45, pickaxe: 70, cleaver: 55, lumber: 25, nailbat: 50, spear: 35, axe: 70, bat: 45, hammer: 80, pipe: 90, crowbar: 120, shovel: 60, cue: 12, baton: 100, dumbbell: 150, ext: 40, golfclub: 25, wrench: 110, pan: 50, knife: 30, scissors: 18, guitar: 6, stand: 10, umbrella: 14, cutter: 10, driver: 40 };   // 몇 번 치면 망가지나
QUESTS.push(['s', '옥상의 SOS', '49블럭 메가박스 건물 벽과 옥상에 누가 빨간 락카로 SOS를 써 놨다. 1층 영화관에 사람이 있는 것 같다.', () => S.fl.sos1, () => S.met && S.met.sujin, 0, '메가박스에서 매니저를 만났다.'],
  ['s', '벽에 쓴 502', '호텔 엘리시움 벽에 빨간 락카로 502 살려주세요라고 써 있다. 5층 502호다.', () => S.fl.sos2, () => S.met && S.met.hyunwoo, 0, '엘리시움 502호에서 사람을 만났다.'],
  ['s', '바닥의 SOS 3층', '49블럭 큰 카페 건물 앞 바닥에 빨간 락카로 SOS 3층이라고 써 있다. 3층 PC방이다.', () => S.fl.sos3, () => S.met && S.met.junho, 0, 'PC방에서 알바와 중학생들을 만났다.']);
QUESTS.push(['s', '소방서 할리건', '시흥소방서 1층 차고 구조 장비함. 열쇠는 상황실 책상에 있다고 한다.', () => S.notes.rk4, () => S.fl.lg4, 0, '구조 장비함을 열었다.'],
  ['s', '예비군 연대 야전삽', '대학본부 1층 예비군 연대 캐비닛. 빠루나 도끼로 젖혀야 한다.', () => S.notes.rk5, () => S.fl.lg5, 0, '예비군 캐비닛을 젖혔다.'],
  ['s', '엘리시움 프런트 금고', '49블럭 호텔 엘리시움 1층 프런트 금고. 번호는 쪽지에 있다.', () => S.notes.rk6, () => S.fl.lg6, 0, '프런트 금고를 열었다.'],
  ['s', '선로 점검 해머', '정왕역 기계실 선로 장비함.', () => S.notes.rk7, () => S.fl.lg7, 0, '선로 장비함을 열었다.']);
QUESTS.push(['s', '사무라이 교수의 칼', '공학관 E동 4층 교수 연구실 진열장. 열쇠는 E동 1층 조교 책상에 있다고 한다.', () => S.notes.rk1, () => S.fl.lg1, 0, '교수 연구실 진열장을 열었다.'],
  ['s', '양궁부 장비', '체육관 2층 장비실 캐비닛. 번호는 학생회관 3층 동아리방 책상에 적혀 있다고 한다.', () => S.notes.rk2, () => S.fl.lg2, 0, '양궁부 캐비닛을 열었다.'],
  ['s', '조경 반장의 엔진톱', '종합교육관 1층 시설관리실 공구 선반.', () => S.notes.rk3, () => S.fl.lg3, 0, '시설관리실에서 엔진톱을 찾았다.']);
const WNOISE = { chainsaw: 22, taser: 2.5, railhammer: 8 };   // 휘두를 때 나는 소리(없으면 5.5)
const WHIT = { etool: 'hitBlade', taser: 'taser', katana: 'hitBlade', chainsaw: 'saw', broom: 'hitWood', mop: 'hitWood', sickle: 'hitBlade', cleaver: 'hitBlade', spear: 'hitBlade', bokken: 'hitWood', lumber: 'hitWood', knife: 'hitBlade', scissors: 'hitBlade', cutter: 'hitBlade', axe: 'hitBlade', cue: 'hitWood', guitar: 'hitWood', umbrella: 'hitWood', stand: 'hitWood' };
const eqOf = () => (S.eq && S.inv.indexOf(S.eq) >= 0 ? S.eq : null);
const durOf = id => (S.du && S.du[id] != null ? S.du[id] : WDUR[id]);          // 같은 종류가 여러 개여도 쓰던 것 하나의 내구만 따로 센다
const ammoOf = id => S.inv.filter(v => v === RANGED[id][0]).length;
const dir8 = (dx, dy) => ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
function bestWeapon() { let b = null; for (const k in WEAP) if (S.inv.indexOf(k) >= 0 && (!b || WEAP[k][0] > WEAP[b][0])) b = k; return b; }
function syncEq() {                                     // 든 것이 가방에서 없어졌으면 맨손. 일부러 집어넣은 게 아니면 가진 것 중 제일 센 걸 든다
  normWorn();
  if (S.eq && S.inv.indexOf(S.eq) < 0) S.eq = null;
  if (!S.eqM && !S.eqOff) { const b = bestWeapon(); if (b && b !== S.eq && (!S.eq || !WEAP[S.eq] || WEAP[b][0] > WEAP[S.eq][0])) { S.eq = b; if (started && !sheetOpen && !fading) toast(eul(ITEMS[b].n) + ' 손에 들었다.', 1600); } }   // 직접 고른 적이 없으면 더 센 걸 주울 때마다 바꿔 든다
}
function bagSet(id, quiet) {                             // 가방을 메거나 벗는다
  S.bag = id; PACK = (id && PACKV[id]) || [0.075, 0.2]; sprReset();
  if (!quiet && id) toast(eul(ITEMS[id].n) + ' 멨다. 이제 ' + carry() + 'kg까지 든다.', 2400);
}
function syncBag() {                                    // 직접 고른 적이 없으면 주운 것 중 제일 큰 가방을 멘다. 캐리어는 시끄러워서 알아서 메지는 않는다
  if (S.bag && S.inv.indexOf(S.bag) < 0) bagSet(null, true);
  if (S.bagM || S.bagOff) return; let b = null; for (const k in BAGS) if (k !== 'carrier' && S.inv.indexOf(k) >= 0 && (!b || BAGS[k] > BAGS[b])) b = k;
  if (b && b !== S.bag && (!S.bag || BAGS[b] > BAGS[S.bag])) bagSet(b, !started || sheetOpen || fading);
}
function equip(id) { if (S.eq === id) { S.eq = null; S.eqOff = 1; } else { S.eq = id; S.eqOff = 0; S.eqM = 1; } sfx('equip'); save(); }
function wstat(id) {                                    // 가방과 설명에 쓰는 한 줄
  if (WEAP[id]) return '공격 ' + WEAP[id][0] + ' · 간격 ' + WEAP[id][1] + '초 · 내구 ' + durOf(id) + '/' + WDUR[id];
  if (RANGED[id]) { const R0 = RANGED[id]; return '공격 ' + R0[1] + ' · 사거리 ' + R0[2] + 'm · ' + (id === 'baseball' ? '' : ITEMS[R0[0]].n + ' ') + ammoOf(id) + (id === 'baseball' ? '개' : '발'); }
  return '';
}
function wear(wp) {                                     // 칠 때마다 닳는다. 다 닳으면 부서지고 다음 것을 든다
  if (!S.du) S.du = {}; const d = durOf(wp) - 1;
  if (d > 0) { S.du[wp] = d; if (d === Math.ceil(WDUR[wp] * 0.2)) toast(wp === 'taser' ? '전기충격기가 거의 방전됐다. 건전지를 넣어야 한다.' : wp === 'chainsaw' ? '엔진톱 기름이 거의 떨어졌다. 휘발유 말통으로 채운다.' : iga(ITEMS[wp].n) + ' 곧 망가질 것 같다. 테이프를 감거나 작업대에서 손본다.', 2800); return; }
  delete S.du[wp]; S.inv.splice(S.inv.indexOf(wp), 1); S.eq = null; sfx('brk'); const nx = bestWeapon(); S.eqM = 0; if (nx) { S.eq = nx; S.eqOff = 0; }
  toast(iga(ITEMS[wp].n) + ' 망가졌다. ' + (nx ? ro(ITEMS[nx].n) + ' 바꿔 들었다.' : '이제 맨손이다.'), 2800);
}
let aim = null;
function aimFind() {                                    // 공격 버튼이 노릴 감염자: 쏘는 걸 들었으면 사거리 안 가장 가까운 것, 아니면 팔 닿는 곳에서 바라보는 쪽
  aim = null; if (!started || hold) return;
  const inS = S.scene === 'in', A = inS ? zoms : wz, e = eqOf(), R0 = e && RANGED[e] && S.inv.indexOf(RANGED[e][0]) >= 0 ? RANGED[e] : null;
  const fa = pl.dir * Math.PI / 4, fcx = Math.cos(fa), fcy = Math.sin(fa), reach = e && WEAP[e] && WVIS[e] && WVIS[e][0] === 'long' ? 2.05 : 1.9;
  let bd = 99, bz = null;
  if (R0) {
    for (const z of A) { const d = Math.hypot(z.x - pl.x, z.y - pl.y); if (d < bd && d < R0[2] && (!inS || (visNear(Math.floor(z.x), Math.floor(z.y)) && losT(pl.x, pl.y, z.x, z.y)))) { bd = d; bz = z; } }
    if (bz) { aim = { z: bz, rw: e, label: ITEMS[e].n + (e === 'baseball' ? ' 던지기' : ' 쏘기') + ' (' + ammoOf(e) + ')' }; return; }
  }
  for (const z of A) { const dx = z.x - pl.x, dy = z.y - pl.y, d = Math.hypot(dx, dy); if (d >= reach || (inS && !losT(pl.x, pl.y, z.x, z.y))) continue; const sc = d - 0.35 * (dx * fcx + dy * fcy) / (d || 1); if (sc < bd) { bd = sc; bz = z; } }
  if (bz) { const wp = e && WEAP[e] ? e : null; aim = { z: bz, label: wp ? ITEMS[wp].n + ' 휘두르기' : '밀치기' }; }
}
function atkPress() {                                   // 공격 버튼: 노릴 게 없어도 휘두른다
  if (RIDE && started) return toast('타고 있을 때는 못 휘두른다. 내려서 싸우거나 그냥 밟는다.');
  if (!started || fading || sheetOpen || mapOpen || phoneOpen() || statOpen() || talkOpen() || $('cc').style.display === 'block') return;
  if (busy > 0) { if (busyKey) cancelBusy(); else return; }
  if (hold) { toast('들고 있는 것부터 내려놔야 한다.', 1400); return; }
  if (atkCd > 0) return;
  aimFind(); const e = eqOf();
  if (aim && aim.rw) return shoot(aim.z, aim.rw);
  if (aim) return attack(aim.z);
  if (e && RANGED[e]) { atkCd = 0.35; toast(S.inv.indexOf(RANGED[e][0]) < 0 ? iga(ITEMS[RANGED[e][0]].n) + ' 없다.' : '쏠 만한 게 안 보인다.', 1100); return; }
  const wp = e && WEAP[e] ? e : null; atkCd = (wp ? WEAP[wp][1] : 0.7) * 0.7; swing(wp ? 'melee' : 'push', wp); sfx('swing'); noise(pl.x, pl.y, 2.5); S.fatigue = clamp100(S.fatigue - 0.1);
}
function attack(z) {                                    // 휘두르면 앞쪽에 몰려 있는 것들이 같이 맞는다: 긴 것과 맨손 밀치기는 셋까지, 짧은 것은 둘까지
  if (atkCd > 0) return; const e = eqOf(), wp = e && WEAP[e] ? e : null, dmg = Math.round((wp ? WEAP[wp][0] : 6 + (wearing('gloves') ? 3 : 0)) * (has('brawl') ? 1.15 : 1)); atkCd = wp ? WEAP[wp][1] : 0.7;
  const long = wp && WVIS[wp] && WVIS[wp][0] === 'long', cap = !wp || long ? 3 : 2, reach = wp === 'spear' ? 2.6 : long ? 2.05 : 1.9, inW = S.scene === 'world', A = inW ? wz : zoms;
  let fx0 = z.x - pl.x, fy0 = z.y - pl.y; const l0 = Math.hypot(fx0, fy0) || 1; fx0 /= l0; fy0 /= l0; pl.dir = dir8(fx0, fy0);
  const more = []; for (const o of A) { if (o === z) continue; const ox = o.x - pl.x, oy = o.y - pl.y, od = Math.hypot(ox, oy); if (od < reach && ((ox * fx0 + oy * fy0) / (od || 1) > 0.45 || Math.hypot(o.x - z.x, o.y - z.y) < 0.9) && (inW || losT(pl.x, pl.y, o.x, o.y))) more.push([od, o]); }
  more.sort((p, q) => p[0] - q[0]); const hit = [z].concat(more.slice(0, cap - 1).map(p => p[1]));
  for (const t of hit) {
    let dx = t.x - pl.x, dy = t.y - pl.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    for (let s = 0; s < (wp ? 4 : 9); s++) { const nx = t.x + dx * 0.15, ny = t.y + dy * 0.15; if (inW ? !!insideBuilding(nx, ny) : solidIn(Math.floor(nx), Math.floor(ny))) break; t.x = nx; t.y = ny; }
    if (!t.mh) t.mh = Math.max(100, t.hp); t.hb = 3; t.wu = 0;                                        // 맞으면 덮치려던 동작이 끊긴다
    t.stun = (wp === 'taser' ? 3.5 : (wp ? 0.7 : 1.5) * (has('brawl') ? 1.5 : 1)) * ((zkOf(t) || {}).hold || 1); t.hp -= dmg; t.st = 'chase'; t.mem = 8; marks.push({ x: t.x, y: t.y, t0: performance.now(), txt: '-' + dmg });
  }
  S.fatigue = clamp100(S.fatigue - (wp ? 0.5 : 0.3) - (hit.length - 1) * 0.15); noise(pl.x, pl.y, wp ? WNOISE[wp] || 5.5 : 3.5, true); if (wp === 'chainsaw') sfx('engine', 1);
  swing(wp ? 'melee' : 'push', wp); sfx('swing'); sfx(wp ? WHIT[wp] || 'hitMetal' : 'shove');
  if (wp) wear(wp);
  for (const t of hit) zfin(t);
}
function zScream(z) { const K = zkOf(z); if (!K || !K.scream || z.scr) return; z.scr = 1; z.stun = 0.9; sfx('scream'); fx.push({ x: z.x, y: z.y, r: 3, t: 0, a: 0.9 }); bangs.push([z.x, z.y]); noise(z.x, z.y, 20, true); toast('한 놈이 소리를 질렀다. 둘레에 있던 놈들이 듣는다.', 2200); }
function zWind(z) { if (!S.fl.tipW) { S.fl.tipW = 1; toast('느낌표가 뜨면 곧 덮친다. 그 사이에 물러나면 피한다.', 3600); } z.wu = 0.38; z.ak = Math.random() < 0.3 ? 'bite' : 'claw'; z.dir = dir8(pl.x - z.x, pl.y - z.y); sfx((zkOf(z) || {}).big ? 'roar' : 'snarl'); }
function zHit(z, d) {                                   // 팔을 들었다가 덮친다. 그 틈에 물러나면 헛친다
  z.wu = 0; z.cd = 1.6; z.at = 0.4; z.dir = dir8(pl.x - z.x, pl.y - z.y);
  if (d > 1.25) { marks.push({ x: pl.x, y: pl.y, t0: performance.now(), txt: '피했다', col: '#f4f1ea' }); return; }
  const bite = z.ak === 'bite';
  const df = defOf(), blk = !bite && Math.random() * 100 < df * 1.5, cut = 1 - df / 100;   // 옷이 두꺼우면 덜 다치고, 할퀴는 건 아예 옷에서 멈추기도 한다
  S.hp = Math.max(0, S.hp - (blk ? 2 : (bite ? 10 : 5) * cut) * (has('frail') ? 1.3 : 1) * ((zkOf(z) || {}).dmg || 1)); if (!blk) S.inf = Math.min(100, S.inf + (bite ? 8 : 2) * cut); hitT = 0.35; toast(blk ? '옷에 긁혔다. 살은 안 닿았다.' : bite ? '물렸다.' : '할퀴였다.', 1200); sfx(bite ? 'bite' : 'claw'); sfx('hurt');
  if (busy > 0 && busyKey) cancelBusy(true);
  if (phoneOpen()) togglePhone();                        // 폰이나 상태 창을 보다가 맞으면 창부터 내린다
  if (statOpen()) toggleStat();
}
const marks = [], bangs = [], bars = [], shots = [], qmarks = [];
function drawCombat() {                                 // 노린 대상 고리, 체력 막대, 덮치기 직전 느낌표, 떠오르는 숫자, 날아가는 것
  const now = performance.now(), top = 1.95 * HK * Z; u.textAlign = 'center'; u.textBaseline = 'middle';
  if (aim && started && !sheetOpen) { const z = aim.z; u.strokeStyle = 'rgba(210,85,58,.95)'; u.lineWidth = 2; u.beginPath(); u.ellipse(SX(z.x, z.y), SY(z.x, z.y), Z * 0.52, Z * 0.26, 0, 0, 7); u.stroke(); }
  for (const b of bars) { const x = Math.round(SX(b[0], b[1])), y = Math.round(SY(b[0], b[1]) - top - 4); u.fillStyle = 'rgba(24,28,34,.85)'; u.fillRect(x - 18, y - 3, 36, 7); u.fillStyle = '#d2553a'; u.fillRect(x - 17, y - 2, Math.round(34 * clamp(b[2], 0, 1)), 5); } bars.length = 0;
  u.font = '900 16px Pretendard, sans-serif';
  for (const b of bangs) { const x = SX(b[0], b[1]), y = SY(b[0], b[1]) - top - 18; u.fillStyle = '#b5482f'; u.beginPath(); u.arc(x, y, 11, 0, 7); u.fill(); u.fillStyle = '#fff'; u.fillText('!', x, y + 1); } bangs.length = 0;
  for (const b of qmarks) { const x = SX(b[0], b[1]), y = SY(b[0], b[1]) - top - 20; u.fillStyle = '#e0b93c'; u.beginPath(); u.arc(x, y, 11, 0, 7); u.fill(); u.strokeStyle = '#22262b'; u.lineWidth = 1.5; u.stroke(); u.fillStyle = '#22262b'; u.fillText(b[2], x, y + 1); } qmarks.length = 0;
  u.font = '800 15px Pretendard, sans-serif';
  for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i], k = (now - m.t0) / 750; if (k >= 1) { marks.splice(i, 1); continue; } const x = SX(m.x, m.y), y = SY(m.x, m.y) - top - 20 - k * 26; u.globalAlpha = 1 - k * k; u.lineWidth = 3; u.strokeStyle = 'rgba(24,28,34,.85)'; u.strokeText(m.txt, x, y); u.fillStyle = m.col || '#ffd9a8'; u.fillText(m.txt, x, y); } u.globalAlpha = 1;
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i], k = (now - s.t0) / 120; if (k >= 1) { shots.splice(i, 1); continue; } const h = 1.25 * HK * Z, x0 = SX(s.x0, s.y0), y0 = SY(s.x0, s.y0) - h, x1 = SX(s.x1, s.y1), y1 = SY(s.x1, s.y1) - h, a = Math.max(0, k - 0.4); u.strokeStyle = 'rgba(255,255,255,.95)'; u.lineWidth = 2.5; u.beginPath(); u.moveTo(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a); u.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); u.stroke(); }
}
/* 오래 걸리는 일: 움직이거나 버튼을 다시 누르면 멈추고, 한 만큼은 남는다 */
let busyKey = '', busyLab = '', dragT = 0, stepN = 0; const PROG = {};
function startBusy(sec, fn, key, lab) { busy = Math.max(0.4, sec - (PROG[key] || 0)); busyMax = sec; busyKey = key; busyLab = lab; dragT = 0; busyFn = () => { delete PROG[key]; fn(); }; }
function cancelBusy(quiet) { if (!(busy > 0) || !busyKey) return; PROG[busyKey] = busyMax - busy; busy = 0; busyFn = null; busyKey = ''; sfx('put'); if (!quiet) toast('하던 걸 멈췄다. 다시 하면 이어서 한다.', 1800); }
function zfin(z) {
  const inW = S.scene === 'world'; if (z.hp <= 0) sfx('kill');
  if (z.hp <= 0 && inW && z.zs && ZSTORY[z.zs]) { const D = ZSTORY[z.zs]; wz.splice(wz.indexOf(z), 1); S.fl['zk_' + z.zs] = 1; if (!S.wd) S.wd = []; S.wd.push({ x: z.x, y: z.y, L: D.drop.slice(), d: 2, n: z.who, seen: 1 }); logAdd(D.log); toast(z.who + '. 뭔가 떨어뜨렸다.', 2600); save(); return; }
  if (z.hp <= 0 && inW) { wz.splice(wz.indexOf(z), 1); if (Math.random() < 0.4 && invWeight() + 0.05 <= carry()) { S.inv.push('sample'); toast('검체를 챙겼다.', 1400); } if (!S.fl.kill) { S.fl.kill = 1; logAdd('감염자를 처음 쓰러뜨렸다.'); } save(); return; }
  if (z.hp <= 0) {
    zoms.splice(zoms.indexOf(z), 1); const R = Math.random, L = []; if (R() < 0.55) L.push('sample'); for (const it of ['mask', 'lighter', 'coins', 'cigar']) if (R() < 0.22) L.push(it);
    if (z.who === '경찰관') { L.length = 0; L.push('armkey', 'baton', 'sample'); logAdd('지구대에서 경찰관을 쓰러뜨렸다. 허리에 열쇠가 달려 있다.'); }
    else if (z.who === '역무원') { L.length = 0; L.push('stationcard', 'sample'); logAdd('대합실에서 역무원을 쓰러뜨렸다. 출입증이 목에 걸려 있다.'); }
    else if (z.zs && ZSTORY[z.zs]) { const D = ZSTORY[z.zs]; L.length = 0; L.push(...D.drop); S.fl['zk_' + z.zs] = 1; logAdd(D.log); toast(z.who + '. 뭔가 떨어뜨렸다.', 2600); }
    else if (z.who) { L.length = 0; L.push('n:doyun', 'sample', 'sample', 'idcard'); S.fl.doyun = 1; logAdd('5층 연구소에서 선호를 찾았다. 선호도 감염돼 있었다.'); toast('선호다. 선호도 감염됐다.', 3200); }
    else if (!S.fl.kill) { S.fl.kill = 1; logAdd('감염자를 처음 쓰러뜨렸다.'); }
    addDrop(z.x, z.y, z.who || '쓰러진 감염자', L, true); save();
  }
}
function die(why) {
  if (fading) return; if (RIDE) { const v = RIDE; RIDE = null; S.ride = null; RS = 0; vsave(v); rideHud(); } closeSheet(); if (phoneOpen()) togglePhone(); if (statOpen()) toggleStat(); if (hold) placeHold(true); busy = 0; busyFn = null; busyKey = ''; sfx('die'); const bag = S.inv.filter(v => v !== 'phone');
  if (S.scene === 'world' && bag.length) { if (!S.wd) S.wd = []; S.wd.push({ x: pl.x, y: pl.y, L: bag }); }
  if (S.scene === 'in') { addDrop(pl.x, pl.y, '떨어진 가방', bag); if (why === 'turn') zoms.push({ x: pl.x, y: pl.y, hp: 100, st: 'idle', dir: pl.dir, step: 0, stun: 3, cd: 0, mem: 0, wt: 3, bt: 0, ht: 0, ex: 1 }); }
  S.deaths++; logAdd(S.ch.name + '(' + MAJORS[S.ch.mj] + ')은 ' + (S.scene === 'world' ? '길' : fname(S.floor)) + '에서 ' + (why === 'turn' ? '열이 올라서 감염됐다.' : '쓰러졌다.') + ' 다른 학생으로 이어서 한다.');
  fade(why === 'turn' ? '열이 계속 올라서 정신을 잃었다.' : '쓰러져서 일어나지 못했다.', () => {
    S.scene = 'in'; S.inv = ['phone', 'mask']; S.hp = 100; S.inf = 0; S.infHold = 0; S.hunger = 60; S.thirst = 60; S.fatigue = 80; passTime(120);
    S.floor = 9; buildFloor(); initZoms(); pl.x = camX = IN.home.x; pl.y = camY = IN.home.y; for (const z of zoms) { z.st = 'idle'; z.mem = 0; }
    S.eq = null; S.eqOff = 0; S.eqM = 0; S.du = {}; S.wear = {}; S.wearOff = {}; S.wearM = 0; S.bagM = 0; S.bagOff = 0; bagSet(null, true); started = false; openCreator(true);                 // 다음 학생도 이름과 특성을 직접 정한다
  });
}
let wasSafe = false;
function zomTick(dt) {
  if (atkCd > 0) atkCd -= dt; if (hitT > 0) hitT -= dt;
  if (karaT > 0) { const b = Math.floor(karaT / 1.5); karaT -= dt; if (Math.floor(karaT / 1.5) !== b) noise(karaP[0], karaP[1], 22, true); }   // 노래방 반주: 층 전체를 끌어모으는 미끼
  for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > 0.7) fx.splice(i, 1); }
  flowT -= dt; if (flowT <= 0 || !flow) { flowT = 0.3; flow = bfs(Math.floor(pl.x), Math.floor(pl.y), 1); }
  const w = IN.w, mask = S.inv.indexOf('mask') >= 0, SF = IN.safe, psafe = !!(SF && SF[Math.floor(pl.x) + Math.floor(pl.y) * w]);
  if (psafe !== wasSafe) { wasSafe = psafe; if (psafe) toast('안전지대다. 감염자는 이 선 안으로 못 들어온다.', 2600); }
  if (has('rhin')) { sneezeT -= dt; if (sneezeT <= 0) { sneezeT = 50 + Math.random() * 90; noise(pl.x, pl.y, 4.5, true); toast('재채기가 터졌다.', 1400); } }
  for (const z of zoms) {
    if (z.at > 0) z.at -= dt; if (z.hb > 0) z.hb -= dt;
    if (z.stun > 0) { z.stun -= dt; z.wu = 0; continue; } if (z.cd > 0) z.cd -= dt;
    const d = Math.hypot(z.x - pl.x, z.y - pl.y), see = !psafe && d < 10 * SEEK * (performance.now() < scentEnd ? 0.12 : 1) && losT(z.x, z.y, pl.x, pl.y);
    if (psafe) { z.wu = 0; if (z.st === 'chase') { z.st = 'idle'; z.mem = 0; z.wt = 0.5 + Math.random(); } }   // 안전지대에 들어가면 쫓던 것도 놓친다
    if (z.wu > 0) { z.wu -= dt; if (z.wu <= 0) zHit(z, d); continue; }
    if (z.st === 'chase' && d < 13) { z.gt = (z.gt || 1 + Math.random() * 3) - dt; if (z.gt <= 0) { z.gt = 3 + Math.random() * 5; sfx('groan', clamp(1.3 - d / 11, 0.15, 1)); } }
    if (see) { if (z.st !== 'chase') zScream(z); z.st = 'chase'; z.mem = 6; if (d < 1.8) S.inf = Math.min(100, S.inf + (mask ? 0.25 : 1.2) * dt); }   // 가까이서 기침을 맞으면 감염도가 오른다
    else if (z.st === 'chase') { z.mem -= dt; if (z.mem <= 0) z.st = 'idle'; }
    let F = null, sp = 0;
    if (z.st === 'chase') { F = flow; sp = 2.5 * zsp(z); }
    else if (z.st === 'inv') { if (!zf.has(z)) zf.set(z, bfs(z.tx, z.ty, 1)); F = zf.get(z); sp = 1.5; }
    else { z.wt -= dt; if (z.wt <= 0) { z.wt = 3 + Math.random() * 5; z.tx = Math.floor(z.x) + ((Math.random() * 5) | 0) - 2; z.ty = Math.floor(z.y) + ((Math.random() * 5) | 0) - 2; if (!solidIn(z.tx, z.ty) && IN.room[z.ty * w + z.tx] !== 'home' && !(SF && SF[z.ty * w + z.tx])) { z.st = 'inv'; zf.delete(z); z.slow = 1; } } continue; }
    const cx = Math.floor(z.x), cy = Math.floor(z.y), here = F[cx + cy * w];
    if (z.st === 'chase' && d < 0.8) {                    // 붙었다: 할퀴거나 문다
      if (z.cd <= 0) zWind(z);
      continue;
    }
    if (here < 0) {                                       // 길이 없다: 닫힌 문 너머. 그 자리에서 두드린다
      if (z.st === 'chase') { z.bt -= dt; if (z.bt <= 0) { z.bt = 1.4; fx.push({ x: z.x, y: z.y, r: 1.6, t: 0, a: 0.6 }); } } else z.st = 'idle';
      continue;
    }
    if (here === 0) { if (z.st === 'inv') { z.st = 'idle'; z.slow = 0; z.wt = 2 + Math.random() * 3; continue; } }
    let bx2 = cx, by2 = cy, bd = here;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = F[cx + ax + (cy + ay) * w]; if (v >= 0 && v < bd) { bd = v; bx2 = cx + ax; by2 = cy + ay; } }
    let gx = bx2 + 0.5, gy = by2 + 0.5; if (here === 0 && z.st === 'chase') { gx = pl.x; gy = pl.y; }
    let dx = gx - z.x, dy = gy - z.y; const l = Math.hypot(dx, dy); if (l < 0.02) continue; dx /= l; dy /= l;
    const v = (z.slow ? 0.7 : sp) * dt, zx = z.x + dx * Math.min(v, l), zy = z.y + dy * Math.min(v, l); if (SF && SF[Math.floor(zx) + Math.floor(zy) * w]) { z.st = 'idle'; z.wt = 1; continue; } z.x = zx; z.y = zy; z.step += v / 1.6 * Math.PI * 2;
    z.dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
    if (!see && d < (has('band') ? 14 : 9)) { z.ht -= dt; if (z.ht <= 0) { z.ht = 0.9; fx.push({ x: z.x, y: z.y, r: 0.7, t: 0, a: 0.35 }); } }   // 보이지 않아도 발소리는 들린다
  }
  for (let i = 0; i < zoms.length; i++) for (let j = i + 1; j < zoms.length; j++) { const a = zoms[i], b = zoms[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 0.5 && l > 0.01) { const p = (0.5 - l) / 2; const qx = Math.floor(b.x + dx / l * p), qy = Math.floor(b.y + dy / l * p); if (!solidIn(qx, qy) && !(IN.safe && IN.safe[qx + qy * IN.w])) { b.x += dx / l * p; b.y += dy / l * p; } } }
}
function drawZomsAt(d) {
  if (hold) { const f = frontTile(); hold.x = f[0]; hold.y = f[1]; if (f[0] + f[1] === d) { g.globalAlpha = 0.8; drawFur(hold); g.globalAlpha = 1; } }
  for (const z of zoms) if (Math.floor(z.x) + Math.floor(z.y) === d && stOf(Math.floor(z.x), Math.floor(z.y)) === 2) drawZom(z);
}
function drawZom(z) {
  g.fillStyle = 'rgba(20,26,34,.3)'; g.beginPath(); g.ellipse(SX(z.x, z.y), SY(z.x, z.y), Z * 0.42, Z * 0.21, 0, 0, 7); g.fill();
  zBlit(z); if (z.wu > 0) bangs.push([z.x, z.y]); if (z.hb > 0 && z.hp > 0) bars.push([z.x, z.y, z.hp / (z.mh || 100)]);
}
let tags = [];
function drawFx() {
  for (const [t, x, y, tc] of tags) { const nx = SX(x, y), ny = SY(x, y) - 1.92 * HK * Z; u.font = '700 11px Pretendard, sans-serif'; u.textAlign = 'center'; const tw = u.measureText(t).width + 10; u.fillStyle = tc || 'rgba(181,72,47,.85)'; u.fillRect(nx - tw / 2, ny - 13, tw, 16); u.fillStyle = '#fff'; u.fillText(t, nx, ny - 1); } tags.length = 0;                                     // 이름표, 소리 고리, 맞았을 때의 붉은 테두리
  if (S.ch.name) { const nx = SX(pl.x, pl.y) - (PLO.live ? FX : 0), ny = SY(pl.x, pl.y) - 1.92 * HK * Z - (PLO.live ? FY : 0); u.font = '700 11px Pretendard, sans-serif'; u.textAlign = 'center'; const tw = u.measureText(S.ch.name).width + 10; u.fillStyle = 'rgba(244,241,234,.9)'; u.fillRect(nx - tw / 2, ny - 13, tw, 15); u.fillStyle = '#22262b'; u.fillRect(nx - tw / 2, ny + 2, tw, 1); u.fillText(S.ch.name, nx, ny - 1); }
  for (const f of fx) { const k = f.t / 0.7, r = f.r * (0.25 + 0.75 * k) * Z * 1.414; u.strokeStyle = 'rgba(244,241,234,' + (f.a * (1 - k)).toFixed(3) + ')'; u.lineWidth = 2; u.beginPath(); u.ellipse(SX(f.x, f.y), SY(f.x, f.y), r, r / 2, 0, 0, 7); u.stroke(); }
  if (hitT > 0) { const a = hitT / 0.35 * 0.5; const gr = u.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); gr.addColorStop(0, 'rgba(181,72,47,0)'); gr.addColorStop(1, 'rgba(181,72,47,' + a.toFixed(3) + ')'); u.fillStyle = gr; u.fillRect(-4, -4, W + 8, H + 8); }
  drawCombat();
}

/* ---------- 캐릭터 만들기 ----------
   닉네임과 옷은 고르고, 특성은 뽑는다. 장점 둘에 단점 하나, 서로 어긋나는 조합은 나오지 않는다. 다시 뽑기는 세 번. */
const HAIRS = ['짧은 머리', '긴 머리', '묶은 머리', '모자'], HCOL = ['#1d1b1c', '#4a3526', '#b89a62'];
const JCOL = ['#27406a', '#6a2734', '#2f5a43', '#26282d', '#7d8288', '#b58a2c'], PCOL = ['#2b2f3a', '#3d5578', '#b5a98a', '#6b6f76'];
const MAJORS = ['기계공학', '전자공학', '컴퓨터공학', '디자인'];
const TRAITS = {   // [이름, 설명, 묶음(같은 묶음끼리는 함께 나오지 않는다), 장점인가]
  cvs: ['편의점 알바', '먹을 것에서 얻는 포만감이 20% 많다', 'food', 1], rider: ['배달 알바', '달려도 덜 지친다', 'run', 1], solo: ['자취 3년 차', '갈증이 천천히 온다', 'water', 1],
  gym: ['헬스', '가방에 5kg을 더 든다', 'carry', 1], hike: ['산악부', '짐이 무거워도 덜 느려진다', 'carry', 1], band: ['밴드부', '보이지 않는 발소리를 더 멀리서 듣는다', 'ear', 1],
  dawn: ['새벽형', '피로가 천천히 쌓인다', 'sleep', 1], aid: ['응급처치 동아리', '체력이 두 배로 빨리 돌아온다', 'hp', 1], track: ['육상부', '더 빨리 달린다', 'run', 1],
  soft: ['조용한 발', '걸을 때 소리가 작다', 'step', 1], quick: ['빠른 손', '뒤지는 시간이 절반이다', 'search', 1], brawl: ['싸워 본 적 있음', '밀치면 더 오래 비틀거리고, 무기가 더 아프다', 'fight', 1],
  lost: ['길치', '지도에 내 위치가 표시되지 않는다', 'map', 0], smoke: ['골초', '달리면 훨씬 빨리 지친다', 'run', 0], coward: ['겁쟁이', '감염자가 가까우면 뒤지는 데 두 배 걸린다', 'search', 0],
  rhin: ['비염', '가끔 재채기가 터진다. 소리가 난다', 'ear', 0], glutton: ['대식가', '배가 빨리 고프다', 'food', 0], dry: ['물 먹는 하마', '목이 빨리 마르다', 'water', 0],
  weak: ['저질 체력', '가방에 3kg을 덜 든다', 'carry', 0], sleepy: ['잠꾸러기', '피로가 빨리 쌓인다', 'sleep', 0], loud: ['쿵쿵 걷는 편', '걸을 때 소리가 크다', 'step', 0], frail: ['약골', '맞으면 더 크게 다친다', 'hp', 0],
};
function rollTraits() {
  const pos = Object.keys(TRAITS).filter(k => TRAITS[k][3]), neg = Object.keys(TRAITS).filter(k => !TRAITS[k][3]), rnd = A => A[(Math.random() * A.length) | 0];
  const a = rnd(pos), b = rnd(pos.filter(k => TRAITS[k][2] !== TRAITS[a][2])), n = rnd(neg.filter(k => TRAITS[k][2] !== TRAITS[a][2] && TRAITS[k][2] !== TRAITS[b][2]));
  return [a, b, n];
}
function applyLook() { const c = S.ch, W0 = S.wear || {}, wc = k => (W0[k] ? WEARS[W0[k]][3] : null), tp = wc('top'), bt = wc('bot'), sh = wc('shoe'), hd = wc('head'), jk = tp ? tp[0] : JCOL[c.jk]; C.jacket = hex(jk); C.rib = hex(shade(jk, 0.8)); C.sleeve = hex(tp ? tp[1] : '#e6decd'); C.hood = hex(tp ? shade(tp[0], 0.85) : '#8d9299'); C.pants = hex(bt ? bt[0] : PCOL[c.pt]); C.shoe = hex(sh ? sh[0] : '#ebe8e1'); C.cap = hd ? hex(hd[0]) : null; C.hair = hex(HCOL[c.hc]); HAIR = c.hair; PACK = (S.bag && PACKV[S.bag]) || [0.075, 0.2]; sprReset(); }
let ccT = 0, ccF = 0;
function ccDraw() {                                     // 미리보기: 걸으면서 천천히 돈다
  const cv2 = $('ccv'), s = renderChar(11, ((ccF >> 4) % 8) * Math.PI / 4, (ccF % 8) / 8 * Math.PI * 2, 1); ccF++;
  cv2.width = 24; cv2.height = 40; const x = cv2.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s.c, 12 - s.ox, 31 - s.oy);
}
function ccFill() {
  const c = S.ch, mk = (id, n, cur, paint, set) => { const el = $(id); el.textContent = ''; for (let i = 0; i < n; i++) { const b = document.createElement('button'); b.type = 'button'; paint(b, i); if (i === cur) b.className = 'on'; b.addEventListener('click', () => { set(i); applyLook(); ccFill(); }); el.appendChild(b); } };
  mk('o-hair', HAIRS.length, c.hair, (b, i) => b.textContent = HAIRS[i], i => c.hair = i);
  mk('o-hc', HCOL.length, c.hc, (b, i) => { b.style.background = HCOL[i]; b.setAttribute('aria-label', '머리색 ' + (i + 1)); }, i => c.hc = i);
  mk('o-jk', JCOL.length, c.jk, (b, i) => { b.style.background = JCOL[i]; b.setAttribute('aria-label', '과잠 색 ' + (i + 1)); }, i => c.jk = i);
  mk('o-pt', PCOL.length, c.pt, (b, i) => { b.style.background = PCOL[i]; b.setAttribute('aria-label', '바지 색 ' + (i + 1)); }, i => c.pt = i);
  mk('o-nm', PPL.length, c.pi, (b, i) => b.textContent = PPL[i][0], i => { const q = PPL[i]; c.pi = i; c.name = q[0]; c.hair = q[1]; c.hc = q[2]; c.jk = q[3]; c.pt = q[4]; $('nick').value = q[0]; });
  const ul = $('traits'); ul.textContent = ''; for (const k of c.tr) { const t = TRAITS[k], li = document.createElement('li'), m = document.createElement('i'), b = document.createElement('b'), s = document.createElement('span'); if (!t[3]) li.className = 'neg'; m.textContent = t[3] ? '+' : '−'; b.textContent = t[0]; s.textContent = t[1]; li.append(m, b, s); ul.appendChild(li); }
  $('reroll').textContent = c.rr > 0 ? '다시 뽑기 · ' + c.rr + '번 남음' : '다시 뽑기 끝'; $('reroll').disabled = c.rr <= 0;
  $('ccname').textContent = $('nick').value.trim() || PPL[c.pi || 0][0]; $('ccmajor').textContent = MAJORS[c.mj] + ' · 3학년';
}
let ccMode = 'new';
function openCreator(re) {                             // re: 쓰러진 뒤 다음 학생. 이름은 이어받고 나머지는 다시 정한다
  const r = n => (Math.random() * n) | 0, nm = re ? S.ch.name : ''; ccMode = re ? 're' : 'new';
  { const pi = re && S.ch.pi != null ? S.ch.pi : 0, q = PPL[pi]; S.ch = { name: re ? nm || q[0] : q[0], pi, hair: q[1], hc: q[2], jk: q[3], pt: q[4], mj: 3, tr: rollTraits(), rr: 3 }; }
  applyLook(); $('nick').value = S.ch.name; $('cc').querySelector('h2').textContent = re ? '다시 시작하기' : '누구로 할까'; $('ccgo').textContent = re ? '이 학생으로 이어서 하기' : '이 학생으로 시작';
  $('start').style.display = 'none'; $('cc').style.display = 'block'; ccFill(); clearInterval(ccT); ccT = setInterval(ccDraw, 110); ccDraw();
}
$('nick').addEventListener('input', () => { $('ccname').textContent = $('nick').value.trim() || '학생'; });
/* ---------- 게임 안 자판 ----------
   폰 자판은 웹에서 돌릴 수 없어서, 가로 화면에 맞는 자판을 직접 그린다. 두벌식 한글 조합까지 여기서 한다. */
const TOUCH = window.matchMedia('(pointer:coarse)').matches || /[?&](rot|kb)=1/.test(location.search);
const H_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', H_JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const H_JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const H_VV = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const H_CC = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
function hangul(toks) {                              // 누른 낱자 순서 → 글자
  let out = '', c = '', v = '', j = '', j2 = '';       // 초성, 중성, 종성(겹받침이면 j 뒤에 j2)
  const flush = () => {
    if (c && v) out += String.fromCharCode(0xAC00 + (H_CHO.indexOf(c) * 21 + H_JUNG.indexOf(v)) * 28 + H_JONG.indexOf(j2 ? H_CC[j + j2] : j));
    else out += c + v;
    c = v = j = j2 = '';
  };
  for (const t of toks) {
    if (H_JUNG.indexOf(t) >= 0) {                    // 모음
      if (c && v && j) { const mv = j2 || j; if (j2) j2 = ''; else j = ''; flush(); c = mv; v = t; }
      else if (v && !j && H_VV[v + t]) v = H_VV[v + t];
      else if (c && !v) v = t;
      else { flush(); v = t; }
    } else if (H_CHO.indexOf(t) >= 0) {              // 자음
      if (c && v && !j && H_JONG.indexOf(t) > 0) j = t;
      else if (c && v && j && !j2 && H_CC[j + t]) j2 = t;
      else { flush(); c = t; }
    } else { flush(); out += t; }
  }
  flush(); return out;
}
const KB = { toks: [], mode: 'ko', sh: false, el: null, max: 8, done: null };
const KB_L = {
  ko: ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'], koS: ['ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'],
  en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], enS: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  num: ['1234567890', '-_.,!?~^*', '@#&+=/:'],
};
function kbDraw() {
  const el = KB.el, L = KB_L[KB.mode + (KB.sh && KB.mode !== 'num' ? 'S' : '')] || KB_L[KB.mode];
  const key = (ch, cls, lab) => '<button type="button" class="k ' + (cls || '') + '" data-k="' + ch + '">' + (lab || ch) + '</button>';
  const row = s => [...s].map(ch => key(ch)).join('');
  el.querySelector('.keys').innerHTML =
    '<div class="r">' + row(L[0]) + '</div>' +
    '<div class="r"><i class="sp"></i>' + row(L[1]) + '<i class="sp"></i></div>' +
    '<div class="r">' + key('SH', 'fn w15 sh' + (KB.sh ? ' on' : ''), KB.mode === 'num' ? '' : '⇧') + row(L[2]) + key('BS', 'fn w15', '⌫') + '</div>' +
    '<div class="r">' + key('LANG', 'fn w15', KB.mode === 'ko' ? 'ABC' : '한글') + key('NUM', 'fn w15', KB.mode === 'num' ? 'ABC' : '123') + key(' ', 'w5', '띄어쓰기') + key('OK', 'fn w2 ok', '확인') + '</div>';
  kbShow();
}
function kbShow() {
  const s = hangul(KB.toks), v = $('kbv');
  v.className = s ? '' : 'empty'; v.innerHTML = '<span></span><b></b>'; v.firstChild.textContent = s || '8자까지';
  $('kbn').textContent = [...s].length + ' / ' + KB.max;
}
function kbPress(k) {
  if (k === 'OK') return kbClose();
  if (k === 'BS') KB.toks.pop();
  else if (k === 'SH') { if (KB.mode !== 'num') { KB.sh = !KB.sh; return kbDraw(); } return; }
  else if (k === 'LANG') { KB.mode = KB.mode === 'ko' ? 'en' : 'ko'; KB.sh = false; return kbDraw(); }
  else if (k === 'NUM') { KB.mode = KB.mode === 'num' ? 'en' : 'num'; KB.sh = false; return kbDraw(); }
  else {
    if (k === ' ' && !KB.toks.length) return;
    KB.toks.push(k); if ([...hangul(KB.toks)].length > KB.max) KB.toks.pop();
    if (KB.sh) { KB.sh = false; return kbDraw(); }
  }
  kbShow();
}
function kbOpen(val, done) {
  if (!KB.el) {
    const el = KB.el = document.createElement('div'); el.id = 'kb';
    el.innerHTML = '<div class="top"><div class="lab"><span>닉네임</span><i id="kbn"></i></div><div id="kbv"></div></div><div class="keys"></div>';
    $('cc').appendChild(el);
    let rep = 0; const stop = () => { clearTimeout(rep); clearInterval(rep); rep = 0; el.querySelectorAll('.dn').forEach(b => b.classList.remove('dn')); };
    el.addEventListener('pointerdown', e => {
      const b = e.target.closest ? e.target.closest('.k') : null; e.preventDefault(); if (!b) return;
      stop(); const k = b.dataset.k;
      if (k === 'OK') { b.classList.add('dn'); return; }          // 확인은 손을 뗄 때 닫는다. 누르자마자 닫으면 뒤에 있는 시작 버튼까지 눌린다
      kbPress(k);
      const nb = el.querySelector('.k[data-k="' + (k === '"' ? '\\"' : k) + '"]'); if (nb) nb.classList.add('dn');
      if (k === 'BS') rep = setTimeout(() => { rep = setInterval(() => kbPress('BS'), 90); }, 420);   // 지우기는 누르고 있으면 계속 지운다
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, stop);
    el.addEventListener('click', e => { const b = e.target.closest ? e.target.closest('.k') : null; e.preventDefault(); e.stopPropagation(); if (b && b.dataset.k === 'OK') kbClose(); });
  }
  KB.toks = [...(val || '')]; KB.mode = 'ko'; KB.sh = false; KB.done = done; KB.el.classList.add('on'); kbDraw();
}
function kbClose() { if (!KB.el || !KB.el.classList.contains('on')) return; KB.el.classList.remove('on'); const s = hangul(KB.toks).trim(); if (KB.done) KB.done(s); }
if (TOUCH) { $('nick').readOnly = true; $('nick').setAttribute('inputmode', 'none'); }
$('nick').addEventListener('click', () => { if (TOUCH) { $('nick').blur(); kbOpen($('nick').value, s => { $('nick').value = s; $('ccname').textContent = s || '학생'; }); } });
$('nick').addEventListener('blur', () => setTimeout(unscroll, 100));
$('reroll').addEventListener('click', () => { if (S.ch.rr > 0) { S.ch.rr--; S.ch.tr = rollTraits(); ccFill(); } });
$('ccgo').addEventListener('click', () => {
  S.ch.name = $('nick').value.trim() || PPL[S.ch.pi || 0][0]; S.ch.mj = 3; clearInterval(ccT); $('cc').style.display = 'none';
  if (ccMode === 're') { S.ch.rr = 0; started = true; toast(S.ch.name + '. 9층에서 다시 시작한다. 가방은 쓰러진 자리에 남아 있다.', 5200); save(); return; }
  newGame();
});

/* ---------- 점검용 자동 플레이 ----------
   주소에 play=1을 붙였을 때만 돈다. 스틱 값과 버튼을 실제 입력과 같은 경로로 넣어 912호에서 현관 밖까지 걸어 본다. */
async function runBot3() {                              // 건물 점검: 종류별로 실제로 들어가서 방·가구·계단·출구를 확인하고, 쏘는 무기와 무기고를 써 본다
  const log = [], sleep = ms => new Promise(r => setTimeout(r, ms)), ok = (n, c) => { log.push((c ? 'OK ' : 'FAIL ') + n); document.title = log.join(' | '); return c; };
  async function waitFor(pred, sec) { for (let k = 0; k < sec * 20; k++) { if (pred()) return true; await sleep(50); } return false; }
  async function press(pred) { for (let k = 0; k < 40; k++) { if (target && pred(target) && !busy && !fading) { act(); return true; } await sleep(50); } return false; }
  async function walk(tx, ty, tout) {
    pl.run = true;
    for (let k = 0; k < (tout || 30) * 33; k++) {
      if (fading || busy) { jx = jy = 0; await sleep(60); continue; }
      if (Math.hypot(pl.x - tx, pl.y - ty) < 0.22) break;
      const Fd = bfs(Math.floor(tx), Math.floor(ty)), cx = Math.floor(pl.x), cy = Math.floor(pl.y), here = Fd[cx + cy * IN.w]; let gx = tx, gy = ty;
      if (here < 0) { jx = jy = 0; return false; }
      if (here > 0) { let bd = here; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = Fd[cx + ax + (cy + ay) * IN.w]; if (v >= 0 && v < bd) { bd = v; gx = cx + ax + 0.5; gy = cy + ay + 0.5; } } }
      const wx = gx - pl.x, wy = gy - pl.y; jx = wx - wy; jy = (wx + wy) / 2; const m = Math.hypot(jx, jy) || 1; jx /= m; jy /= m; await sleep(30);
    }
    jx = jy = 0; await sleep(80); return Math.hypot(pl.x - tx, pl.y - ty) < 0.7;
  }
  async function goUse(pred) {
    const o = IN.list.find(pred); if (!o) return false; const open = (x, y) => IN.t[y * IN.w + x] === 1 && !IN.o[y * IN.w + x];
    for (const [ax, ay, d] of [[0, 1, 6], [1, 0, 4], [-1, 0, 0], [0, -1, 2]]) { if (!open(o.x + ax, o.y + ay)) continue; if (!(await walk(o.x + ax + 0.5 - ax * 0.15, o.y + ay + 0.5 - ay * 0.15, 40))) continue; pl.dir = d; await sleep(80); if (await press(t => t.o === o)) return true; }
    return false;
  }
  const takeAll = async () => { await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(60); if ($('reader').style.display !== 'none') $('rdx').click(); $('sheetx').click(); await sleep(100); };
  const stats = () => { const Fd = bfs(Math.floor(pl.x), Math.floor(pl.y)), C = IN.list.filter(o => o.cont || o.act); let un = 0; for (const o of C) { if (o.room === 'armory') continue; let r = false; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Fd[o.x + ax + (o.y + ay) * IN.w] >= 0) r = true; if (!r) { un++; UN[o.room + ':' + o.k + '@' + ((o.x - 1) % 5) + ',' + (o.y < 7 ? o.y - 1 : 14 - o.y) + (o.y < 7 ? 'N' : 'S')] = 1; } } return '방 ' + IN.doors.length + ' 가구 ' + IN.list.length + ' 열 것 ' + C.length + ' 못 닿는 것 ' + un + ' 감염자 ' + zoms.length + '|' + un; };
  async function enterB(b) {
    const P = b.p; for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length, mx = (P[i] + P[j]) / 2, my = (P[i + 1] + P[j + 1]) / 2, ex = P[j] - P[i], ey = P[j + 1] - P[i + 1], l = Math.hypot(ex, ey) || 1;
      for (const sg of [1, -1]) { const x = mx - ey / l * 1.3 * sg, y = my + ex / l * 1.3 * sg; if (insideBuilding(x, y) || blocked(x, y)) continue; pl.x = camX = x; pl.y = camY = y; wz.length = 0; await sleep(120); if (target && target.enter && target.enter.f === 'b' + b.i) { const lab = target.label; act(); await waitFor(() => S.scene === 'in' && !fading, 5); zoms.length = 0; await sleep(120); return lab; } } }
    return null;
  }
  const leave = async () => { const r = await goUse(o => o.k === 'exit'); await waitFor(() => S.scene === 'world' && !fading, 5); wz.length = 0; return r && S.scene === 'world'; };
  let vt = 0; window.requestAnimationFrame = f => setTimeout(() => f(vt += 16.7), 16); frame(vt += 16.7);
  setInterval(() => { S.hunger = S.thirst = S.fatigue = 100; S.inf = 0; if (S.hp > 0) S.hp = 100; }, 500);
  S.fl.act1 = 1; S.scene = 'world'; findSpawn(); const hx = pl.x, hy = pl.y; S.wx = hx; S.wy = hy; await sleep(300);
  const pickB = (f, skip) => { let best = null, bd = 1e9; for (const b of M.blds) { if (b === TIP || !f(b) || (skip && skip.has(b))) continue; const d = Math.hypot(b.cx - hx, b.cy - hy); if (d < bd) { bd = d; best = b; } } return best; };
  let comm = null; const UN = {}; window.UN = UN;
  { const cb = pickB(b => b.closed), P = cb ? cb.p : []; let seen = false; for (let i = 0; i < P.length && !seen; i += 2) { const j = (i + 2) % P.length, mx = (P[i] + P[j]) / 2, my = (P[i + 1] + P[j + 1]) / 2, ex = P[j] - P[i], ey = P[j + 1] - P[i + 1], l = Math.hypot(ex, ey) || 1; for (const sg of [1, -1]) { const x = mx - ey / l * 1.3 * sg, y = my + ex / l * 1.3 * sg; if (insideBuilding(x, y) || blocked(x, y)) continue; pl.x = camX = x; pl.y = camY = y; wz.length = 0; await sleep(120); if (target && target.locked) { act(); await sleep(100); seen = S.scene === 'world'; break; } } } ok('닫힌 상가: 잠김 표시가 뜨고 못 들어간다 (닫힌 상가 ' + M.blds.filter(b => b.closed).length + '채, 열린 건물 ' + M.blds.filter(b => !b.closed).length + '채)', seen); if (cb && seen) { S.inv.push('crowbar'); await sleep(150); const lab = target && target.label; act(); await waitFor(() => !cb.closed, 16); await sleep(300); const opened = !cb.closed; wz.length = 0; let st = ''; if (opened && target && target.enter) { act(); await waitFor(() => S.scene === 'in' && !fading, 5); zoms.length = 0; await sleep(120); st = stats(); const c0 = IN.list.find(o => o.cont && !o.fix); st = '첫 가구 물건 ' + (c0 ? lootOf(c0).length : 0) + '개, 방: ' + IN.doors.map(d => d.n).join(',') + ' ' + st; await leave(); } ok('빠루로 셔터 따고 들어가기 [' + lab + '] ' + st.split('|')[0], opened && !!st && +st.split('|')[1] === 0); S.inv = S.inv.filter(v => v !== 'crowbar'); } }
  for (const [nm, f] of [['빌라', b => b.k === 'villa'], ['상가', b => b.k === 'comm' && b.l > 1 && !b.closed], ['아파트', b => b.k === 'apt'], ['공장', b => b.k === 'ind'], ['창고', b => b.k === 'shed'], ['학교', b => b.k === 'school'], ['대학 건물', b => b.k === 'univ'], ['교회', b => b.k === 'church'], ['업종 찍힌 건물', b => b.shops && b.k !== 'comm'], ['경찰 건물', b => b.m === 'police'], ['호텔', b => b.k2 === 'hotel'], ['소방서', b => b.k2 === 'fire'], ['영화관 건물', b => b.shops && b.shops.some(s => s.s === 'cinema')], ['다이소 건물', b => b.shops && b.shops.some(s => s.s === 'daiso')], ['가게 많은 건물', b => b.real && b.shops.length >= 4], ['패스트푸드 건물', b => b.shops && b.shops.some(s => s.s === 'ffood')], ['정비소 건물', b => b.shops && b.shops.some(s => s.s === 'garage')]]) {
    let b = pickB(f); if (!b) { ok(nm + ' 없음', true); continue; }
    let lab = await enterB(b); const tried = new Set([b]); let bb = b; for (let k = 0; k < 4 && !lab; k++) { bb = pickB(f, tried); if (!bb) break; tried.add(bb); lab = await enterB(bb); } if (!lab) { ok(nm + ' 들어가기 [' + bname(b) + '] ' + tried.size + '곳 시도', false); S.scene = 'world'; continue; } if (bb !== b) { ok(nm + ': 가장 가까운 ' + bname(b) + '에서는 들어가기 버튼이 안 떠서 다음 건물로', true); b = bb; }
    if (nm === '상가') comm = b; const s1 = stats(), where = $('where').firstElementChild.textContent; let up = 'x', s2 = '';
    if (blv(b) > 1) { const g1 = await goUse(o => o.k === 'stairs' && o.dir === 1); await waitFor(() => S.floor === 'b' + b.i + '_2' && !fading, 5); zoms.length = 0; await sleep(100); up = g1 && S.floor === 'b' + b.i + '_2' ? 'o' : 'FAIL'; s2 = ' / 2층 ' + stats().split('|')[0]; const noExit = !IN.list.some(o => o.k === 'exit'); if (!noExit) up = 'FAIL(2층에 현관)'; await goUse(o => o.k === 'stairs' && o.dir === -1); await waitFor(() => S.floor === 'b' + b.i && !fading, 5); zoms.length = 0; await sleep(100); if (S.floor !== 'b' + b.i) up = 'FAIL(내려오기)'; }
    const names = IN.doors.map(d => d.n).concat(IN.labels.filter(l => !l.id).map(l => l.n)).slice(0, 6).join(','), out1 = await leave();
    ok(nm + ' [' + where + ', ' + blv(b) + '층, ' + Math.round(b.area) + '㎡] ' + s1.split('|')[0] + s2 + ' 계단 ' + up + ' 방: ' + names, +s1.split('|')[1] === 0 && up.indexOf('FAIL') < 0 && out1);
  }
  ok('못 닿은 것: ' + (Object.keys(UN).join(' ') || '없음'), true);
  if (comm) {
    await enterB(comm); await walk(6.5, 7.5, 20); S.inv.push('slingshot'); for (let i = 0; i < 6; i++) S.inv.push('marble');
    const mk = d => { const z = { x: pl.x + d, y: 7.5, hp: 100, st: 'idle', dir: 4, step: 0, stun: 9, cd: 0, mem: 0, wt: 9, bt: 9, ht: 9 }; zoms.push(z); return z; };
    S.eq = 'slingshot'; let z = mk(6); await sleep(300); const t1 = aim && aim.rw, l1 = aim && aim.label; let shots = 0; for (let k = 0; k < 12 && zoms.indexOf(z) >= 0 && S.inv.indexOf('marble') >= 0; k++) { z.stun = 9; if (aim && aim.rw) { atkPress(); shots++; } await sleep(1000); }
    ok('새총 [' + l1 + '] ' + shots + '발, 남은 구슬 ' + S.inv.filter(v => v === 'marble').length + ', 감염자 체력 ' + (zoms.indexOf(z) >= 0 ? Math.round(z.hp) : '쓰러짐'), t1 === 'slingshot' && shots > 0 && S.inv.filter(v => v === 'marble').length === 6 - shots && (zoms.indexOf(z) < 0 || z.hp < 100));
    zoms.length = 0; S.inv.push('pistol'); for (let i = 0; i < 6; i++) S.inv.push('ammo38'); S.eq = 'pistol'; z = mk(3); await sleep(300); const t2 = aim && aim.rw, l2 = aim && aim.label; for (let k = 0; k < 4 && zoms.indexOf(z) >= 0; k++) { z.stun = 9; if (aim && aim.rw) atkPress(); await sleep(1000); }
    ok('권총 [' + l2 + '] 남은 탄 ' + S.inv.filter(v => v === 'ammo38').length, t2 === 'pistol' && zoms.indexOf(z) < 0 && S.inv.filter(v => v === 'ammo38').length < 6);
    zoms.length = 0; S.inv.push('baseball'); S.inv = S.inv.filter(v => v !== 'pistol' && v !== 'slingshot'); S.eq = 'baseball'; z = mk(5); await sleep(300); const l3 = aim && aim.label; if (aim && aim.rw) atkPress(); await sleep(400);
    ok('야구공 [' + l3 + '] 던진 뒤 가방에 ' + S.inv.filter(v => v === 'baseball').length + '개, 바닥에 ' + IN.drops.length + '개', /던지기/.test(l3 || '') && S.inv.indexOf('baseball') < 0); zoms.length = 0; await leave();
  }
  const pb = pickB(b => b.m === 'police'); S.scene = 'world'; await enterB(pb); S.zf[S.floor] = null; initZoms(); await sleep(150);
  S.inv = S.inv.filter(v => v !== 'pistol' && v !== 'ammo38'); const cop = zoms.find(q => q.who === '경찰관'); for (const q of zoms.slice()) if (q !== cop) zoms.splice(zoms.indexOf(q), 1);
  const ad = IN.doors.find(d => d.key === 'armkey'); ok('지구대(' + bname(pb) + '): 경찰관 ' + !!cop + ', 무기고 문 ' + (ad ? ad.st : '없음'), !!cop && !!ad && ad.st === 'locked');
  if (cop && ad) { await walk(cop.x - 1, cop.y, 40); cop.stun = 9; cop.hp = 5; for (let k = 0; k < 30 && zoms.indexOf(cop) >= 0; k++) { atkCd = 0; if (aim && aim.z) atkPress(); await sleep(120); } const dd = IN.drops[IN.drops.length - 1]; if (dd) await walk(dd.x + 0.5, dd.y + 0.5, 20); await press(t => t.o && t.o.k === 'drop'); await takeAll();
    ok('경찰관에게서 무기고 열쇠', S.inv.indexOf('armkey') >= 0);
    await walk(ad.x + 0.5, ad.y < 7 ? 7.4 : 8.6, 40); pl.dir = ad.y < 7 ? 6 : 2; await sleep(80); await press(t => t.door === ad); await sleep(150); ok('무기고 문 열기', ad.st === 'open');
    await goUse(o => o.fix === 'gun'); await takeAll(); ok('무기고에서 권총과 탄 ' + S.inv.filter(v => v === 'ammo38').length + '발', S.inv.indexOf('pistol') >= 0 && S.inv.filter(v => v === 'ammo38').length === 12); }
  ok('끝', true);
}
async function runBot2(calm) {                          // 2막 점검: 실제 조작 함수와 버튼으로 정왕역 열차 출발까지
  const log = [], sleep = ms => new Promise(r => setTimeout(r, ms)), ok = (n, c) => { log.push((c ? 'OK ' : 'FAIL ') + n); document.title = log.join(' | '); return c; };
  const clear = () => { if (calm) { zoms.length = 0; wz.length = 0; } };
  async function waitFor(pred, sec) { for (let k = 0; k < sec * 20; k++) { if (pred()) return true; await sleep(50); } return false; }
  async function press(pred) { for (let k = 0; k < 40; k++) { if (target && pred(target) && !busy && !fading) { act(); return true; } await sleep(50); } return false; }
  async function walk(tx, ty, tout) {
    pl.run = true;
    for (let k = 0; k < (tout || 30) * 33; k++) {
      if (fading || busy) { jx = jy = 0; await sleep(60); continue; }
      if (Math.hypot(pl.x - tx, pl.y - ty) < 0.22) break;
      const Fd = bfs(Math.floor(tx), Math.floor(ty)), cx = Math.floor(pl.x), cy = Math.floor(pl.y), here = Fd[cx + cy * IN.w]; let gx = tx, gy = ty;
      if (here < 0) { jx = jy = 0; return false; }
      if (here > 0) { let bd = here; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = Fd[cx + ax + (cy + ay) * IN.w]; if (v >= 0 && v < bd) { bd = v; gx = cx + ax + 0.5; gy = cy + ay + 0.5; } } }
      const wx = gx - pl.x, wy = gy - pl.y; jx = wx - wy; jy = (wx + wy) / 2; const m = Math.hypot(jx, jy) || 1; jx /= m; jy /= m; await sleep(30);
    }
    jx = jy = 0; await sleep(80); return Math.hypot(pl.x - tx, pl.y - ty) < 0.7;
  }
  async function goUse(pred, name) {                    // 조건에 맞는 가구 옆 빈칸으로 걸어가 바라보고 누른다
    const o = IN.list.find(pred); if (!o) return ok(name + ' (가구 없음)', false);
    const open = (x, y) => IN.t[y * IN.w + x] === 1 && !IN.o[y * IN.w + x]; let done = false;
    for (const [ax, ay, d] of [[0, 1, 6], [1, 0, 4], [-1, 0, 0], [0, -1, 2]]) { if (!open(o.x + ax, o.y + ay)) continue; if (!(await walk(o.x + ax + 0.5 - ax * 0.15, o.y + ay + 0.5 - ay * 0.15, 40))) continue; pl.dir = d; await sleep(80); done = await press(t => t.o === o); if (done) break; }
    return done;
  }
  const takeAll = async () => { await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(60); if ($('reader').style.display !== 'none') $('rdx').click(); $('sheetx').click(); await sleep(100); };
  const goPlace = async f => { const p = PLACES.find(q => q.f === f); if (S.scene !== 'world') return false; pl.x = camX = p.x + 1.5; pl.y = camY = p.y + 1.5; if (insideBuilding(pl.x, pl.y)) { pl.x = camX = p.x; pl.y = camY = p.y; } await sleep(250); const b = !!(target && target.enter === p); if (b) act(); await waitFor(() => S.scene === 'in' && S.floor === f && !fading, 5); clear(); await sleep(150); return b && S.floor === f; };
  const leave = async () => { const r = await goUse(o => o.k === 'exit', '나가기'); await waitFor(() => S.scene === 'world' && !fading, 5); clear(); return r && S.scene === 'world'; };
  let vt = 0; window.requestAnimationFrame = f => setTimeout(() => f(vt += 16.7), 16); frame(vt += 16.7);
  let keep = true; setInterval(() => { if (keep) { S.hunger = S.thirst = S.fatigue = 100; S.inf = 0; if (S.hp > 0) S.hp = 100; } }, 500);   // 기능 점검이라 배고픔으로 쓰러지지 않게 둔다
  S.fl.act1 = 1; S.scene = 'world'; findSpawn(); S.wx = pl.x; S.wy = pl.y; camX = pl.x; camY = pl.y; await sleep(300);
  ok('장소 ' + PLACES.map(p => p.n + Math.round(Math.hypot(p.x - pl.x, p.y - pl.y)) + 'm').join(' '), PLACES.length === 5 && PLACES.every(p => !insideBuilding(p.x, p.y)));
  ok('목표: 역으로', /정왕역까지/.test(goalText()));
  const x0 = pl.x, y0 = pl.y; jx = 0; jy = -1; pl.run = true; await sleep(2500); jx = jy = 0; ok('바깥 걷기 ' + Math.hypot(pl.x - x0, pl.y - y0).toFixed(1) + 'm', Math.hypot(pl.x - x0, pl.y - y0) > 4);
  for (let i = 0; i < 60; i++) worldTick(1.2); S.hp = 100; ok('바깥 감염자 ' + wz.length + '명', wz.length >= 3);
  if (wz.length) { const z = wz[0]; z.x = pl.x + 1; z.y = pl.y; await sleep(200); const tz = !!(aim && aim.z); const n0 = wz.length; if (tz) { aim.z.hp = 5; atkCd = 0; atkPress(); } await sleep(200); ok('바깥에서 감염자 쓰러뜨리기(버튼 ' + tz + ')', wz.length === n0 - 1); }
  if (wz.length) { const z = wz[0], h0 = S.hp; z.x = pl.x + 0.5; z.y = pl.y; z.stun = 0; z.cd = 0; keep = false; await sleep(900); ok('바깥에서 맞기 hp' + Math.round(h0) + '→' + Math.round(S.hp), S.hp < h0); S.hp = 100; keep = true; }
  clear(); wz.length = 0;
  ok('주유소 들어가기', await goPlace('gs')); ok('주유소 진입 문구/이름: ' + $('where').firstElementChild.textContent, /주유소$/.test($('where').firstElementChild.textContent));
  const gu = await goUse(o => o.fix === 'jerry', '말통 보관함'); const so1 = await waitFor(() => sheetOpen, 2); const jo = IN.list.find(o => o.fix === 'jerry'); const dbg = ' gu' + gu + ' sheet' + so1 + ' pl' + pl.x.toFixed(1) + ',' + pl.y.toFixed(1) + ' o' + (jo ? jo.x + ',' + jo.y + ' cont' + jo.cont : 'none') + ' tgt' + (target ? target.label : '-') + ' w' + invWeight().toFixed(1) + '/' + carry() + ' loot' + (jo ? lootOf(jo).join('+') : ''); await takeAll(); ok('경유 말통 챙기기' + dbg, S.inv.indexOf('diesel') >= 0);
  ok('주유소 나가기', await leave());
  ok('정왕역 들어가기', await goPlace('st1')); ok('목표: 출입증', /역무원/.test(goalText()));
  if (calm) { buildFloor(); S.zf.st1 = null; initZoms(); for (const z of zoms.slice()) if (!z.who) zoms.splice(zoms.indexOf(z), 1); }
  const so = IN.doors.find(d => d.key === 'stationcard'); ok('역무실 문 잠김', !!so && so.st === 'locked');
  const sm = zoms.find(z => z.who === '역무원'); ok('역무원이 대합실에 있다', !!sm);
  if (sm) { await walk(sm.x - 1, sm.y, 40); sm.stun = 9; sm.hp = 5; await sleep(150); for (let k = 0; k < 30 && zoms.indexOf(sm) >= 0; k++) { atkCd = 0; if (aim && aim.z) atkPress(); await sleep(120); } await sleep(200); const dd = IN.drops[IN.drops.length - 1]; if (dd) await walk(dd.x + 0.5, dd.y + 0.5, 20); await press(t => t.o && t.o.k === 'drop'); await takeAll(); }
  clear();
  ok('역무원 출입증 [alive' + (zoms.indexOf(sm) >= 0) + ' pl' + pl.x.toFixed(1) + ',' + pl.y.toFixed(1) + ' sm' + (sm ? sm.x.toFixed(1) + ',' + sm.y.toFixed(1) + ' hp' + sm.hp : '') + ' drops' + IN.drops.length + ' tgt' + (target ? target.label : '-') + ']', S.inv.indexOf('stationcard') >= 0);
  if (so) { await walk(so.x + 0.5, 7.4, 40); pl.dir = 6; await sleep(80); await press(t => t.door === so); await sleep(150); ok('출입증으로 역무실 문', so.st === 'open'); }
  await goUse(o => o.fix === 'trainkey', '열쇠함'); await takeAll(); ok('기관사 열쇠', S.inv.indexOf('trainkey') >= 0);
  const md = IN.doors.find(d => /기계실/.test(d.n)); if (md && md.st !== 'open') { await walk(md.x + 0.5, 7.4, 40); pl.dir = 6; await sleep(80); await press(t => t.door === md); await sleep(150); }
  ok('목표: 발전기', /발전기/.test(goalText()));
  await goUse(o => o.k2 === 'gen', '발전기'); await sleep(200); ok('발전기에 경유', S.fl.power === 1 && S.inv.indexOf('diesel') < 0);
  await goUse(o => o.k === 'stairs' && o.dir === 1, '계단'); await waitFor(() => S.floor === 'st2' && !fading, 5); clear(); ok('승강장으로', S.floor === 'st2');
  await goUse(o => o.k2 === 'train', '열차'); await sleep(300); ok('선로 안 치우면 출발 못 함', !S.fl.act2);
  await goUse(o => o.k2 === 'track', '손수레'); await waitFor(() => S.fl.track === 1, 12); ok('선로 치우기', S.fl.track === 1);
  ok('목표: 출발', goalText() === '열차를 출발시킨다');
  await goUse(o => o.k2 === 'train', '열차'); await sleep(300); const warned = !S.fl.left; await press(t => t.o && t.o.k2 === 'train'); await sleep(300); const cardOn = $('intro').style.display; for (let k = 0; k < 8 && $('intro').style.display !== 'none'; k++) { $('intro').click(); await sleep(80); }
  ok('열차 출발, 2막 끝(끝 화면 ' + cardOn + ')', warned && S.fl.left === 1 && !S.fl.act2 && started && $('intro').style.display === 'none');
  await goUse(o => o.k === 'stairs' && o.dir === -1, '계단'); await waitFor(() => S.floor === 'st1' && !fading, 5); clear(); ok('대합실로 내려와 계단 앞 도착 ' + pl.x.toFixed(1) + ',' + pl.y.toFixed(1), S.floor === 'st1' && pl.y < 6);
  ok('역에서 나가기', await leave());
  keep = false; const inv0 = S.inv.filter(v => v !== 'phone').length; S.hp = 0; S.scene = 'world'; await waitFor(() => S.deaths === 1 && !fading, 6); await sleep(300); if ($('cc').style.display === 'block') $('ccgo').click(); await sleep(200);
  ok('길에서 쓰러지면 가방이 길에 남는다(' + inv0 + '개)', (S.wd || []).filter(q => !q.d).length === 1 && S.wd.filter(q => !q.d)[0].L.length === inv0 && S.floor === 9 && S.scene === 'in');
  S.floor = 1; buildFloor(); initZoms(); clear(); pl.x = camX = 17.5; pl.y = camY = 11.5; await sleep(200); await goUse(o => o.k === 'exit', '현관'); await waitFor(() => S.scene === 'world' && !fading, 5); ok('새 학생은 열쇠 없이도 현관으로 나간다 [pl' + pl.x.toFixed(1) + ',' + pl.y.toFixed(1) + ' f' + S.floor + ' ex' + IN.list.filter(o => o.k === 'exit').map(o => o.x + ',' + o.y).join(';') + ' tgt' + (target ? target.label : '-') + ' sheet' + sheetOpen + ' map' + mapOpen + ' fading' + fading + ' st' + started + ' cc' + $('cc').style.display + ' busy' + busy + ' hold' + !!hold + ' sc' + S.scene + ']', S.scene === 'world');
  clear(); const b = S.wd.filter(q => !q.d)[0]; pl.x = camX = b.x + 0.8; pl.y = camY = b.y; await sleep(250); const tb = !!(target && target.wd); if (tb) act(); await sleep(150); ok('떨어진 가방 줍기(버튼 ' + tb + ')', S.inv.indexOf('trainkey') >= 0);
  ok('끝', true);
}
async function runBot(calm) {
  const log = [], sleep = ms => new Promise(r => setTimeout(r, ms)), ok = (n, c) => { log.push((c ? 'OK ' : 'FAIL ') + n); document.title = log.join(' | '); return c; };
  const clear = () => { if (calm) zoms.length = 0; };
  async function walk(tx, ty, tout) {
    pl.run = true;
    for (let k = 0; k < (tout || 30) * 33; k++) {
      if (fading || busy) { jx = jy = 0; await sleep(60); continue; }
      if (Math.hypot(pl.x - tx, pl.y - ty) < 0.22) break;
      const Fd = bfs(Math.floor(tx), Math.floor(ty)), cx = Math.floor(pl.x), cy = Math.floor(pl.y), here = Fd[cx + cy * IN.w]; let gx = tx, gy = ty;
      if (here < 0) { jx = jy = 0; return false; }
      if (here > 0) { let bd = here; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = Fd[cx + ax + (cy + ay) * IN.w]; if (v >= 0 && v < bd) { bd = v; gx = cx + ax + 0.5; gy = cy + ay + 0.5; } } }
      const wx = gx - pl.x, wy = gy - pl.y; jx = wx - wy; jy = (wx + wy) / 2; const m = Math.hypot(jx, jy) || 1; jx /= m; jy /= m;
      if (!calm && aim && aim.z) { jx = jy = 0; atkPress(); }                                 // 감염자가 붙으면 멈춰서 싸운다
      await sleep(30);
    }
    jx = jy = 0; await sleep(80); return Math.hypot(pl.x - tx, pl.y - ty) < 0.7;
  }
  async function press(pred) { for (let k = 0; k < 40; k++) { if (target && pred(target) && !busy && !fading) { act(); return true; } await sleep(50); } return false; }
  async function waitFor(pred, sec) { for (let k = 0; k < sec * 20; k++) { if (pred()) return true; await sleep(50); } return false; }
  const row = (id, txt) => [...$(id).querySelectorAll('.row')].find(b => b.textContent.indexOf(txt) >= 0);
  async function down(exp) { await walk(16.5, 2.4); const p = await press(t => t.o && t.o.dir === -1); await waitFor(() => S.floor === exp && !fading, 4); clear(); return ok('계단 ' + (exp + 1) + '→' + exp + '층', p && S.floor === exp); }
  let vt = 0; window.requestAnimationFrame = f => setTimeout(() => f(vt += 16.7), 16); frame(vt += 16.7);   // 화면 없는 점검 환경에서도 게임 루프가 돌게 한다
  await sleep(400); clear();
  ok('912호에서 시작', IN.room[Math.floor(pl.y) * IN.w + Math.floor(pl.x)] === 'home');
  await walk(10.5, 13.2); pl.dir = 2; await sleep(60); await press(t => t.o && /냉장고/.test(t.label)); await waitFor(() => sheetOpen, 2); ok('냉장고 열기 [' + (target ? target.label : 'none') + ' @' + pl.x.toFixed(1) + ',' + pl.y.toFixed(1) + ' vis' + (vis ? vis[14 * IN.w + 10] : 'null') + ']', sheetOpen && sheetObj && /냉장고/.test(sheetObj.label));
  $('takeall').click(); ok('전부 담기', S.inv.indexOf('water5') >= 0); $('sheetx').click(); await sleep(100);
  $('bag').click(); await sleep(100); const th0 = S.thirst, r1 = row('ilist', '생수 500ml'); if (r1) r1.click(); await sleep(50); const lab = $('useb').textContent; $('useb').click(); await sleep(50);
  ok('가방에서 물 마시기(' + lab + ')', S.thirst > th0 && S.inv.indexOf('pet') >= 0); $('sheetx').click(); await sleep(100);
  S.fatigue = 50; await walk(7.3, 12.5); await press(t => t.o && /침대/.test(t.label)); await waitFor(() => sheetOpen, 2); const sb = $('sleepb').style.display; $('sleepb').click(); await waitFor(() => S.fatigue === 100 && !fading, 4); ok('침대에서 자기(버튼 ' + sb + ')', S.fatigue > 95 && !sheetOpen);
  await walk(8.5, 10.5); pl.dir = 0; await sleep(80); const mvOn = $('mvb').style.display, sh = target && target.o; $('mvb').click(); await sleep(60); const held = hold === sh && !!sh; await walk(7.5, 11.5); pl.dir = 0; await sleep(60); await press(t => t.place); await sleep(60); buildFloor(); initZoms(); clear();
  ok('신발장 옮기기(버튼 ' + mvOn + ', 듦 ' + held + ')', held && !hold && !!S.mv['f9:9,10'] && IN.o[11 * IN.w + 8] && IN.o[11 * IN.w + 8].k === 'shoe' && !IN.o[10 * IN.w + 9]);
  await walk(8.5, 13.3); await press(t => t.o && /책상/.test(t.label)); await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(50); const rd = $('reader').style.display; $('rdx').click(); $('sheetx').click(); await sleep(80); ok('책상에서 포스트잇 줍고 읽기(' + rd + ')', !!S.notes.post && S.log.length > 0);
  $('phb').click(); await sleep(50); openApp('log'); const pc = $('phl').children.length; openApp('notes'); await sleep(30); const nc = $('phl').children.length; togglePhone(); ok('폰 열기: 일지 ' + pc + '줄, 기록 ' + nc + '개', pc > 0 && nc === 1 && $('phone').style.display === 'none');
  await walk(7.5, 10.2); await press(t => t.door); await sleep(100); ok('912호 문 열기', IN.dmap[9 * IN.w + 7].st === 'open');
  await down(8); await down(7);
  await walk(16.5, 2.4); await press(t => t.o && t.o.dir === -1); await sleep(200); const wasBusy = busy > 0; await waitFor(() => S.fl.bar, 8); ok('7층 계단 가구 치우기(진행 ' + wasBusy + ')', !!S.fl.bar && S.floor === 7);
  await down(6);
  await walk(2.5, 8.5); await press(t => t.door); await sleep(100); await walk(4.5, 13.45); await press(t => t.o && t.o.v === 'kara'); await sleep(100); ok('6층 노래방 기계 켜기', karaT > 0);
  await walk(22.5, 7.2); await press(t => t.door); await sleep(100); await walk(28.4, 2.5); await press(t => t.o && /골프백/.test(t.label)); await waitFor(() => sheetOpen, 2); ok('골프백 거치대 뒤지기', sheetOpen); $('takeall').click(); $('sheetx').click(); await sleep(100);
  await down(5);
  ok('5층 목표 문구', goalText() === '불 켜진 연구소에서 선호를 찾는다');
  S.zf[5].push({ x: 22.5, y: 3.5, hp: 170, who: '선호', st: 'idle', dir: 0, step: 0, stun: 99, cd: 0, mem: 0, wt: 9, bt: 0, ht: 0 }); S.inv.push('golfclub');
  await walk(22.5, 7.2); await press(t => t.door); await sleep(100); ok('루멘바이오 문 열기(' + IN.dmap[6 * IN.w + 22].n + ')', IN.dmap[6 * IN.w + 22].st === 'open');
  await walk(22.5, 4.9); for (let k = 0; k < 40 && zoms.length; k++) { atkCd = 0; if (aim && aim.z) atkPress(); await sleep(60); } ok('선호 쓰러뜨리기 [eq' + S.eq + ' off' + S.eqOff + ' z' + zoms.length + ' hp' + (zoms[0] && zoms[0].hp) + ' d' + (zoms[0] && Math.hypot(zoms[0].x - pl.x, zoms[0].y - pl.y).toFixed(1)) + ' aim' + !!aim + ' inv' + S.inv.filter(v => WEAP[v]).join('+') + ']', !!S.fl.doyun && zoms.length === 0);
  await sleep(200); const bd = IN.drops[IN.drops.length - 1]; if (bd) await walk(bd.x + 0.5, bd.y + 1.4); await press(t => t.o && t.o.cont === 'drop'); await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(50); $('rdx').click(); $('sheetx').click(); await sleep(80); ok('선호의 휴대폰', !!S.notes.doyun);
  await walk(21.9, 2.2); await press(t => t.o && /연구원 책상/.test(t.label)); await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(50); $('rdx').click(); $('sheetx').click(); await sleep(80);
  if (!S.notes.lab) { await walk(21.3, 2.3); pl.dir = 6; await sleep(60); await press(t => t.o && /연구원 책상/.test(t.label) && t.o.x === 21); await waitFor(() => sheetOpen, 2); $('takeall').click(); await sleep(50); $('rdx').click(); $('sheetx').click(); await sleep(80); }
  ok('실험 노트(치료제 제작법)', !!S.notes.lab);
  await down(4); await down(3); await down(2); await down(1);
  await walk(17.5, 13.2); await press(t => t.o && t.o.k === 'exit'); await sleep(300); ok('열쇠 없이 현관: 막힘', S.scene === 'in' && !S.fl.act1 && !fading);
  await walk(2.5, 8.5); await press(t => t.door); await sleep(100); ok('사감실 문 열기', IN.dmap[9 * IN.w + 2].st === 'open');
  await walk(3.9, 13.5); await press(t => t.o && /열쇠/.test(t.label)); await waitFor(() => sheetOpen, 2); $('takeall').click(); ok('열쇠 보관함에서 마스터키', S.inv.indexOf('masterkey') >= 0); $('sheetx').click(); await sleep(100);
  await walk(27.5, 8.5); const bk = IN.dmap[9 * IN.w + 27]; const was = bk.st; await press(t => t.door === bk); await sleep(100); ok('잠긴 은행 문을 마스터키로(' + was + ')', bk.st === 'open');
  ok('목표 문구', goalText() === '로비 현관 셔터를 열고 나간다');
  await walk(16.5, 2.4); await press(t => t.o && t.o.dir === -1); await waitFor(() => S.floor === 0 && !fading, 4); clear(); ok('마스터키로 지하 내려가기', S.floor === 0); await walk(17.5, 2.3); await press(t => t.o && t.o.dir === 1); await waitFor(() => S.floor === 1 && !fading, 4); clear(); ok('지하에서 1층으로', S.floor === 1);
  await walk(17.5, 13.2); await press(t => t.o && t.o.k === 'exit'); await waitFor(() => S.scene === 'world' && !fading, 5); const endOn = $('intro').style.display; for (let k = 0; k < 8 && $('intro').style.display !== 'none'; k++) { $('intro').click(); await sleep(60); } ok('현관으로 나가기, 1막 끝(끝 화면 ' + endOn + ')', S.scene === 'world' && !!S.fl.act1 && started && $('intro').style.display === 'none');
  await sleep(300); const canEnter = !!(target && target.enter); if (canEnter) { act(); await waitFor(() => S.scene === 'in' && !fading, 5); } ok('밖에서 다시 들어가기(버튼 ' + canEnter + ')', S.scene === 'in' && S.floor === 1);
  showSms(EVENTS[0].sms); await sleep(50); $('smsm').click(); ok('재난문자 무음', S.mute === true && $('sms').style.display === 'none');
  S.hp = 0; await waitFor(() => S.deaths === 1 && !fading, 6); await sleep(300); const ccUp = $('cc').style.display === 'block'; if (ccUp) $('ccgo').click(); await sleep(200); ok('쓰러진 뒤 다음 학생 정하는 화면', ccUp && started); ok('죽고 다른 학생으로 [d' + S.deaths + ' f' + S.floor + ' inv' + S.inv.join('+') + ' drops' + S.drops.map(d => d.f).join(',') + ' hp' + S.hp + ' sc' + S.scene + ']', S.deaths === 1 && S.floor === 9 && S.inv.length === 2 && S.drops.some(d => d.f === 1) && S.hp === 100);
  ok('끝 ' + Math.floor(gameMin / 60) + ':' + String(Math.floor(gameMin % 60)).padStart(2, '0') + ' ' + gameDay + '일', true);
}

/* ---------- 도입부 ---------- */
let CARDS = null;
const END2 = [
  ['발전기 소리가 역 안에 크게 울린다.', '승강장 끝에서 감염자들이 몰려온다.'],
  ['문이 닫히고 열차가 출발했다.', '속도는 느리지만 걷는 것보다는 빠르다.'],
  ['다음 역은 신길온천이다.', '사당에서 2호선으로 갈아타면 신림까지 간다.'],
  ['2막 끝.', '이 열차는 정왕역으로 돌아오지 않는다.'],
];
function endExtra() {                                   // 도운 사람들은 같이 탄다
  const q = S.q || {}, L = [];
  if (q.teacher === 2) L.push('어린이집 아이들은 맨 앞 칸에서 창밖을 보고 있다.');
  if (q.seoyeon === 2) L.push('서연은 자리에 앉아서 졸고 있다.');
  if (S.fl.told18) L.push('출발하기 직전에 18층에 있던 사람들이 뛰어와서 문을 다시 열어 줬다.');
  if (!L.length) L.push('객차에는 우리 말고 아무도 없다.');
  L.art = 'car'; L.arg = { teacher: q.teacher === 2, seoyeon: q.seoyeon === 2, park: !!S.fl.told18 };
  return [L];
}
const END1 = [
  ['셔터 올라가는 소리가 컸다.', '로비 쪽에서 감염자들이 이쪽으로 온다.'],
  ['밖에는 돌아다니는 사람이 없다.', '배달 오토바이 한 대가 시동이 걸린 채 넘어져 있다.'],
  ['4층 화이트보드에 정왕역 얘기가 적혀 있었다.', '정왕역에 열차가 한 대 서 있다.', '그 열차를 움직이면 서울까지 갈 수 있다.'],
  ['정왕역까지는 걸어서 20분쯤 걸린다.', '1막 끝.'],
];
const SART = ['tower', 'tv', 'ward', 'chat', 'room', 'bunk', 'door'], E1ART = ['shutter', 'street', 'board', 'sign'], E2ART = ['gen', 'train', 'line', 'rail'];
const STORY = [
  ['2021년 3월 2일 화요일이다.', '개강 첫날이다.'],
  ['코로나 변이 뉴스는 며칠 전부터 나왔다.', '다들 크게 신경 쓰지 않았다.'],
  ['어젯밤부터 뉴스 내용이 바뀌었다.', '이번 변이에 걸리면 고열이 나고, 열이 내린 뒤에는 옆 사람을 문다고 했다.'],
  ['오전 수업은 전부 휴강됐다.', '단톡방은 다들 좋아하다가 10분쯤 지나서 아무도 말을 안 했다.', '생활관 안내 방송은 한 번 나오고 더 안 나왔다.'],
  ['우리 방은 TIP 생활관 912호다.', '문을 잠그고 먹을 걸 세어 봤다.', '물 네 병, 컵라면 여섯 개, 즉석밥 세 개가 있다.'],
  ['같은 방 선호는 5층 연구소에서 알바를 한다.', '별명은 유사뿐이다. 지금은 휴학 중이다.', '어젯밤에 연구소에 내려갔는데 아직 안 올라왔고, 카톡도 안 읽는다.'],
  ['이걸로는 며칠 못 버틴다.', '선호도 찾을 겸 내려가 보기로 했다.'],
];
let storyI = 0;
function showStory() {
  const A = CARDS || STORY, el = $('intro'), tx = $('introt'); el.style.display = 'flex'; tx.textContent = '';
  A[storyI].forEach((l, k) => { const p = document.createElement('p'); p.textContent = l; p.style.animationDelay = (0.25 + k * 0.9) + 's'; tx.appendChild(p); });
  const art = A[storyI].art || (A === STORY ? SART[storyI] : A === END1 ? E1ART[storyI] : ''), cv2 = $('introa'); cv2.style.display = art ? 'block' : 'none'; if (art) { scene(cv2, art, A[storyI].arg); cv2.style.animation = 'none'; void cv2.offsetWidth; cv2.style.animation = ''; }
  const dots = $('introc'); dots.textContent = ''; for (let i = 0; i < A.length; i++) { const d = document.createElement('i'); if (i === storyI) d.className = 'on'; else if (i < storyI) d.className = 'was'; dots.appendChild(d); }
}
function nextStory() {
  const A = CARDS || STORY; storyI++; if (storyI < A.length) return showStory();
  $('intro').style.display = 'none'; started = true;
  if (CARDS && CARDS.e2) { CARDS = null; S.fl.act2 = 0; toast('신림 편이 아직 없어서 출발 직전으로 돌려놨다. 신림 편이 생기면 여기서 정왕동은 끝이다.', 6500); }
  else if (CARDS) { CARDS = null; toast('폰의 지도 앱을 열면 정왕역과 들를 만한 곳이 보인다. 밖에도 감염자가 있다.', 5200); }
  else { logAdd('개강 첫날인데 휴강됐다. 912호 문을 잠갔다.'); toast('가방을 열어 가진 것을 확인하고, 방 안을 뒤져 보자. 목표는 화면 위에 있다.', 3600); }
  save();
}
$('intro').addEventListener('click', e => { if (e.target.id === 'skip') { storyI = (CARDS || STORY).length; } nextStory(); });
function newGame() {
  S.lv = 39; S.lt = null; S.chg = { flash: 100, elight: 100 }; lastPh = null; S.dev = []; S.cnd = []; S.genF = 0; S.ul = {}; S.pins = [];
  S.seed = (Math.random() * 1e9) | 0; S.scene = 'in'; S.eq = null; S.eqOff = 0; S.eqM = 0; S.du = {}; S.wear = {}; S.wearOff = {}; S.wearM = 0; S.bag = null; S.bagM = 0; S.bagOff = 0; PACK = [0.075, 0.2]; S.rdS = 0; S.rdN = 0; S.q = {}; S.met = {}; S.inv = ['phone', 'idcard', 'cardkey', 'mask']; S.conts = {}; S.doors = {}; S.wx = S.wy = 0; S.hunger = 80; S.thirst = 75; S.fatigue = 90; S.hp = 100; S.inf = 0; S.infHold = 0; S.zf = {}; S.floor = 9; S.fl = {}; S.ev = {}; S.mute = false; S.mv = {}; hold = null; S.notes = {}; S.log = []; S.seenF = { 9: 1 }; S.drops = []; S.deaths = 0; S.veh = {}; S.keys = {}; S.ride = null; S.wd = []; vehReset();
  gameMin = 520; gameDay = 0; applyLook(); buildFloor(); initZoms(); pl.x = camX = IN.home.x; pl.y = camY = IN.home.y; pl.dir = 1;
  $('start').style.display = 'none'; storyI = 0; showStory();
}
function resume(d) {
  Object.assign(S, d); if (!S.ch.tr.length) S.ch.tr = rollTraits(); applyLook(); vehReset(); gameMin = S.min; gameDay = S.day;
  if ((S.lv || 0) < 39) {   // 0.39에서 안 구조가 바뀐 건물: 예전 저장의 감염자 자리를 버리고, 떨어뜨린 것과 놓아둔 기기는 들어서는 자리로 옮긴다
    const chg = F => { if (!isB(F)) return 0; const b = bOf(F), L = blay(b); return L.ci !== 1 || L.east || L.single || L.half || L.atrium || martOf(b, bFl(F)); };
    for (const F in S.zf) if (chg(F)) delete S.zf[F];
    for (const id in S.conts) { const m = /^f(b\d+(?:_\d+)?):/.exec(id); if (m && chg(m[1])) delete S.conts[id]; }
    for (const A of [S.drops || [], S.dev || []]) for (const o of A) if (o.f && chg(o.f)) { viaStairs = bFl(o.f) > 1 ? 1 : 0; const a = arrive(o.f); viaStairs = 0; o.x = Math.floor(a[0]); o.y = Math.floor(a[1]) + 1; }
    S.lv = 39;
  }
  buildFloor(); initZoms(); pl.x = camX = S.x; pl.y = camY = S.y;
  if (S.scene === 'in' && solidIn(Math.floor(pl.x), Math.floor(pl.y))) { { viaStairs = isB(S.floor) && bFl(S.floor) > 1 ? 1 : 0; const a = arrive(S.floor); viaStairs = 0; pl.x = camX = a[0]; pl.y = camY = a[1]; } }
  $('start').style.display = 'none'; started = true;
}

/* ---------- 루프 ---------- */
let last = 0, saveT = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; bgmTick(dt);
  if (started && !mapOpen && !talkOpen()) {
   if (!sheetOpen) {
    let ix = jx, iy = jy;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iy -= 1; if (keys.KeyS || keys.ArrowDown) iy += 1;
    const m = Math.hypot(ix, iy); if (busy > 0 && busyKey && m > 0.6) cancelBusy(); pl.moving = m > 0.15 && !busy; if (pl.at > 0) pl.at -= dt;
    if (RIDE && !(busy > 0)) driveTick(ix, iy, m, dt);
    else if (busy > 0) { busy -= dt; if (busyKey) { dragT -= dt; if (dragT <= 0) { dragT = 0.7; sfx('drag'); } } if (busy <= 0) { busy = 0; busyKey = ''; const f = busyFn; busyFn = null; if (f) f(); } }
    else if (pl.moving) {
      const sprint = pl.run || keys.ShiftLeft, load = invWeight() / carry(), slow = (load > 0.8 ? Math.max(0.3, 1 - (load - 0.8) * (has('hike') ? 0.8 : 1.6)) : 1) * (S.hunger < 15 || S.thirst < 15 ? 0.8 : 1) * (S.fatigue < 15 ? 0.75 : 1);   // 짐이 한도의 80%를 넘으면 느려진다
      const k = Math.min(1, m), sp = (hold ? 3.8 * (HEAVY[hold.k] ? 0.32 : 0.5) : sprint && runOk() ? (has('track') ? 7.7 : 7) * (wearing('sneakers') ? 1.06 : 1) : 3.8) * k * slow, nx = ix / m, ny = iy / m;
      /* 화면 방향을 격자 방향으로: 화면 오른쪽 = (+x,-y), 화면 아래 = (+x,+y) */
      let wx = nx * 0.5 + ny, wy = -nx * 0.5 + ny; const wl = Math.hypot(wx, wy); wx /= wl; wy /= wl;
      const bx = pl.x, by = pl.y;
      if (S.scene === 'in') moveIn(wx * sp * dt, wy * sp * dt); else movePlayer(wx * sp * dt, wy * sp * dt);
      pl.step += Math.hypot(pl.x - bx, pl.y - by) / (sprint ? 3.3 : 2.3) * Math.PI * 2;
      if (!(pl.at > 0)) pl.dir = dir8(wx, wy);
      { const sn = Math.floor(pl.step / Math.PI); if (sn !== stepN) { stepN = sn; sfx('step', hold ? 1.5 : sprint && runOk() ? 1.5 : has('soft') || wearing('slippers') ? 0.6 : 1); } }
      { stepT -= dt; if (stepT <= 0) { stepT = 0.4; const sprinting = sprint && runOk(); const cr = bagOf() === 'carrier'; noise(pl.x, pl.y, hold ? 5 : sprinting ? 7 : cr ? 5 : 2.2 * (has('soft') ? 0.6 : 1) * (wearing('slippers') ? 0.6 : 1) * (has('loud') ? 1.5 : 1), !!hold || sprinting || cr); } }   // 캐리어는 바퀴 소리가 난다
    }
   } else { pl.moving = false; $('act').className = 'rb off'; $('actl').style.display = 'none'; }
    hud(dt); if (!fading) { if (S.scene === 'in') zomTick(dt); else worldTick(dt); }     // 가방을 여는 동안에도 시간은 흐른다
    if (!sheetOpen) findTarget();
    saveT += dt; if (saveT > 8) { saveT = 0; save(); }
  }
  draw(t); requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && started) save(); });

const hot = window.claude && window.claude.hot;
function boot(saved) {
  loadMap().then(() => {
    for (const k of Object.keys(WALLS).concat(['ubrick', 'ugym', 'uadm', 'utip', 'umod'])) pats[k] = mkPat(k); for (const k of ['ugl', 'ulouv', 'ctile', 'plain', 'cw0', 'cw1', 'cw2', 'cw3']) pats[k] = mkPat(k); paver = mkPaver();
    grain = mkGrain();
    TIP = M.blds.find(b => b.n === 'TIP 생활관') || null; setupBlds(); styleReal(); markClosed(); setupPlaces();
    findSpawn(); S.wx = pl.x; S.wy = pl.y;
    const q = new URLSearchParams(location.search);
    if (q.get('zi')) { zi = +q.get('zi'); Z = zoomTo = ZS[zi] / D; }
    if (q.get('flat')) flat = true;
    camX = pl.x; camY = pl.y;
    buildMapImage();
    $('credit').textContent = $('credit2').textContent = M.credit;
    const sv = load() || (saved && saved.seed ? saved : null), go = $('go');
    go.disabled = false; go.textContent = sv ? '이어하기' : '새 게임';
    go.addEventListener('click', () => sv ? resume(sv) : openCreator());
    if (sv) { $('go2').style.display = 'block'; $('go2').addEventListener('click', openCreator); }
    if (q.get('shot')) {                               // 화면 점검용
      S.seed = 12345; S.inv = ['phone', 'idcard', 'cardkey', 'mask']; buildFloor(); initZoms(); S.scene = q.get('scene') || 'world'; window.addEventListener('error', e => { document.title = 'ERR ' + e.message + ' @' + e.lineno; }); $('start').style.display = 'none'; started = true;
      if (S.scene === 'in') { pl.x = IN.home.x; pl.y = IN.home.y; }
      if (q.get('x')) { pl.x = +q.get('x'); pl.y = +q.get('y'); }
      if (q.get('a1')) { S.fl.act1 = 1; if (PLACES[+q.get('a1')]) { pl.x = camX = PLACES[+q.get('a1')].x + 3; pl.y = camY = PLACES[+q.get('a1')].y + 3; } for (let i = 0; i < 200; i++) worldTick(1.2); S.hp = 100; S.inf = 0; for (const z of wz.slice(0, 3)) { z.x = pl.x + 6 + Math.random() * 6; z.y = pl.y - 4 + Math.random() * 8; } }
      if (q.get('dir')) { pl.dir = +q.get('dir'); pl.moving = !!q.get('mv'); pl.step = 1.2; }
      if (q.get('door')) for (const d of IN.doors) d.st = 'open';
      camX = pl.x; camY = pl.y;
      if (q.get('cc')) { started = false; openCreator(); $('nick').value = '찬우'; S.ch.hair = 3; S.ch.jk = 2; applyLook(); ccFill(); for (let i = 0; i < 20; i++) ccDraw(); }
      S.ch.name = S.ch.name || '학생'; if (!S.ch.tr.length) S.ch.tr = ['gym', 'soft', 'rhin'];
      if (q.get('bk')) { const kk = q.get('bk'), sk = +q.get('skip') || 0, A = M.blds.filter(b => b !== TIP && (kk === 'shop' ? b.shops && b.shops.some(s => s.s === q.get('s')) : b.k === kk)).sort((a, b) => Math.hypot(a.cx - pl.x, a.cy - pl.y) - Math.hypot(b.cx - pl.x, b.cy - pl.y)); if (A[sk]) { S.floor = 'b' + A[sk].i + (q.get('lv') ? '_' + q.get('lv') : ''); buildFloor(); initZoms(); if (q.get('calm')) zoms.length = 0; pl.x = camX = +q.get('x') || 6; pl.y = camY = +q.get('y') || 7.5; S.scene = 'in'; } }
      if (q.get('fl')) { S.floor = isNaN(+q.get('fl')) ? q.get('fl') : +q.get('fl'); buildFloor(); initZoms(); pl.x = +q.get('x') || 17.5; pl.y = +q.get('y') || 7.5; camX = pl.x; camY = pl.y; for (const d of IN.doors) if (q.get('door')) d.st = 'open'; }
      if (q.get('sms')) showSms(EVENTS[0].sms);
      if (q.get('play') === '3') runBot3(); else if (q.get('play') === '2') runBot2(q.get('calm')); else if (q.get('play')) runBot(q.get('calm'));
      if (q.get('ph')) { S.log.push([0, 520, '개강 첫날인데 휴강됐다. 912호 문을 잠갔다.'], [0, 545, '기록을 주웠다: 선호의 포스트잇'], [0, 610, FLAVOR[8]], [0, 640, FLAVOR[7]]); S.notes.post = 1; S.notes.ra = 1; if (q.get('ph') === '2') readNote('lab'); else togglePhone(); }
      if (q.get('zom')) { zoms.length = 0; zoms.push({ x: pl.x + 2.5, y: pl.y, hp: 100 }, { x: pl.x - 3, y: pl.y, hp: 100 }); initZoms(); zoms[0].dir = 4; zoms[1].dir = 7; if (q.get('zom') === '2') { for (const z of zoms) z.stun = 99; } S.inf = 23; S.hp = 52; }
      if (q.get('sim')) {                                // 규칙 점검: 붙어서 맞기, 밀치기, 무기로 쓰러뜨리기, 뒤지기, 치료제
        const log = []; S.inv.push('pan', 'sanitizer', 'sample', 'sample', 'sample', 'sample'); S.inf = 0; S.hp = 100;
        for (let i = 0; i < 120; i++) zomTick(0.05); log.push('hp' + S.hp + ' inf' + S.inf.toFixed(1) + ' st' + zoms.map(z => z.st).join(','));
        let n = 0; while (zoms.length && n++ < 200) { atkCd = 0; const z = zoms[0]; if (Math.hypot(z.x - pl.x, z.y - pl.y) < 1.9) attack(z); zomTick(0.05); }
        log.push('left' + zoms.length + ' drops' + S.drops.length + ' loot' + S.drops.map(d => S.conts[d.id].join('+')).join('/'));
        S.inv.push('sample'); useItem('sample'); log.push('cure' + (S.inv.indexOf('cure') >= 0)); useItem('cure'); log.push('inf' + S.inf);
        S.inf = 100; needs(1); log.push('deaths' + S.deaths + ' zoms' + zoms.length + ' json' + JSON.stringify(S).length);
        document.title = log.join(' | ');
      }
      if (q.get('st')) { S.hunger = 30; S.thirst = 10; S.fatigue = 60; S.inv.push('water5', 'rice', 'kimbap', 'cancoffee'); }
      if (q.get('bag')) { openSheet(null); select(q.get('bag')); }
      if (q.get('open')) { computeVis(); findTarget(); if (target && target.o) openSheet(target.o); }
      if (q.get('intro')) { started = false; storyI = +q.get('intro') - 1; showStory(); }
      if (q.get('map')) toggleMap();
    }
    if (hot && hot.snapshot) hot.snapshot(() => { save(); return S; });
    requestAnimationFrame(frame);
  }).catch(err => { $('go').textContent = '지도를 불러오지 못했습니다'; console.error(err); });
}
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
if (/[?&]dbg=1/.test(location.search)) window.__ev = s => eval(s);          // 점검용: 주소에 dbg=1을 붙였을 때만
window.__g = { pl, M, movePlayer, sheet: zb => { useSprites(zb); return SET; } };
})();
