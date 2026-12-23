// ── 설문의 1 사람: 응원봉 객석 ──────────────────────────────────────────────────
// 자리 하나가 한 사람이다. 객석은 나이대로 구역을 나누고, 이름(즐기는 방식·나이·지역·성별)을 누르면 그 사람들의 응원봉만 켜진다.
// 켜 보는 것(hall.lit)과 뽑는 조건(app.js 의 state)은 따로다. 켜 본 것이 조건과 다르면 화면 아래 줄에서 알리고, 버튼을 눌러야 조건이 된다.
"use strict";

const hall = { lit: null, state: null, applied: "", shown: "", people: "", seats: [], cuts: [], C: [0, 0], R: [0, 0], S: 20, W: 0, H: 0, raf: 0, glow: null };
/** 객석에서 누르는 이름들. 순서는 무대에 적는 순서다. */
const hallKeys = () => ({ ways: Object.keys(PRESET.wayWords), band: BANDS, sex: Object.keys(L.SEX), metro: METROS });
const hallField = (key) => FIELDS.find((f) => f.key === key);
/** 조건에서 객석이 다루는 것만, 늘 같은 순서로 */
const quickOf = (s) => Object.fromEntries(Object.entries(hallKeys()).map(([k, all]) => [k, all.filter((v) => s[k].includes(v))]));
/** "공연 또는 굿즈 + 여성". 아무것도 고르지 않았으면 빈 글 */
const quickWords = (s) => Object.entries(quickOf(s)).filter(([, sel]) => sel.length).map(([k, sel]) => sel.map((v) => label(hallField(k), v)).join(" 또는 ")).join(" + ");

function buildHall() {
  const light = (key) => hallKeys()[key].map((v) => h("button", { type: "button", class: "light", "data-key": key, "data-value": v,
    onclick: () => { hall.lit[key] = hall.lit[key].includes(v) ? hall.lit[key].filter((x) => x !== v) : [...hall.lit[key], v]; renderHall(); } },
    h("span", { text: label(hallField(key), v) }), h("b"), h("span", { class: "sr-only" })));
  const wing = (key) => h("fieldset", { class: "lights " + key }, h("legend", { text: hallField(key).label }), light(key));
  $("hall-ages").replaceChildren(...light("band"));
  $("hall-left").replaceChildren(wing("ways"));
  $("hall-right").replaceChildren(wing("metro"), wing("sex"));
  $("hall-apply").addEventListener("click", () => {
    Object.assign(state, structuredClone(hall.lit));
    update();
    ($("pp-mix").querySelector('.light[aria-pressed="true"]') || $("hall-left").querySelector(".light")).focus({ preventScroll: true }); // 누르던 버튼은 사라진다
  });
  const glow = hall.glow = h("canvas", { width: 96, height: 96 }), g = glow.getContext("2d"), r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [at, c] of [[0, "rgba(232,220,255,.95)"], [0.2, "rgba(200,177,246,.62)"], [0.5, "rgba(160,127,236,.2)"], [1, "rgba(160,127,236,0)"]]) r.addColorStop(at, c); // 라벤더(primary)에서 보라(chart)로 번지는 불빛
  g.fillStyle = r;
  g.fillRect(0, 0, 96, 96);
  new ResizeObserver(() => { const w = $("hall-in").clientWidth; if (w && w !== hall.W && hall.lit) renderHall(); }).observe($("hall-in"));
}

function renderHall() {
  const applied = JSON.stringify(quickOf(state));
  if (hall.state !== state || hall.applied !== applied) { hall.lit = quickOf(state); hall.state = state; hall.applied = applied; } // 다른 곳에서 조건을 바꾸거나 지웠으면 객석도 따라간다
  const { lit } = hall, words = quickWords(lit), on = drawn.filter(isLit);
  let few = false;
  for (const [key, all] of Object.entries(hallKeys())) {
    const counts = countBy(drawn, { key: hallField(key).src || key, order: all });
    for (const el of $("pp-mix").querySelectorAll(`.light[data-key="${key}"]`)) {
      const v = el.dataset.value, n = counts.get(v), rare = drawn.length && !state[key].length && n <= drawn.length * 0.02; // 조건으로 거른 것이 아닌데 거의 없는 사람들
      few = few || rare;
      el.setAttribute("aria-pressed", String(lit[key].includes(v)));
      el.classList.toggle("few", !!rare);
      el.children[1].textContent = n + "명";
      el.children[2].textContent = rare ? ", 거의 없음" : "";
    }
  }
  setText("hall-n", on.length + "명");
  setText("hall-who", $("hall-who").title = words || "뽑힌 사람 모두");

  const n = drawn.length, pending = JSON.stringify(quickOf(lit)) !== applied, left = pending ? pool.filter((p) => matches(p, { ...state, ...lit })).length : 0;
  setText("hall-note", !n ? "" : "이름을 누르면 그 사람들의 응원봉이 켜져요." + (few ? " 노란색은 지금 뽑힌 사람 중에 거의 없는 쪽이에요." : ""));
  // 아래 줄: 켜 보기만 하고 넘어가면 조건이 빠진 채로 묻게 되므로, 아직 조건이 아니라고 적고 두 버튼의 뜻을 나눈다
  setText("pp-foot", !pending ? "" : !left ? "이런 사람은 한 명도 없어요. 누른 이름을 하나 꺼 보세요."
    : words ? `${n ? `${n}명 중 ${on.length}명이 켜졌어요. ` : ""}이런 사람은 모두 ${fmt(left)}명 있어요.` : n ? `지금은 '${quickWords(state)}' 조건으로 뽑은 사람들이에요.` : "");
  $("hall-apply").hidden = !left;
  $("hall-apply").textContent = `${words ? "이런 사람만" : "이 조건 풀고"} ${Math.min(state.size, left)}명 뽑기`;
  $("pp-all").hidden = !n || !!left;
  $("pp-next").textContent = pending && n ? `지금 ${n}명 그대로 계속` : `이 ${n}명으로 계속`;

  const people = drawn.map((p) => p.uuid).join(), w = $("hall-in").clientWidth, shown = people + JSON.stringify(quickOf(lit));
  if (!w) return; // 아직 화면에 없다. 보일 때 다시 그린다
  const moved = w !== hall.W;
  if (moved || people !== hall.people) placeSeats(w);
  if (shown !== hall.shown) lightUp();
  else if (moved) { cancelAnimationFrame(hall.raf); for (const s of hall.seats) s.v = +isLit(s.p); paintHall(0); } // 켜지는 도중에 너비가 바뀌어도 반쯤 꺼진 채로 남지 않게
  hall.people = people;
  hall.shown = shown;
}
const isLit = (p) => matches(p, { ...DEFAULT, core: false, ...hall.lit });

/** 자리와 나이 이름표를 놓는다. 넓으면 이름들이 객석의 양옆 빈 곳에, 좁으면 객석 아래에 온다. 새로 놓은 자리는 모두 꺼져 있다. */
function placeSeats(W) {
  const wide = W >= 800, small = W < 560, N = drawn.length, half = Math.PI;
  const out = Math.min(280, W / 2 - (wide ? 160 : small ? 22 : 100)), inn = out * 0.44, H = Math.round(Math.max(out + (small ? 74 : 76), wide ? 352 : 0)), C = [W / 2, H - 14];
  const cv = $("hall-cv"), dpr = Math.min(2, devicePixelRatio || 1);
  $("hall-in").classList.toggle("wide", wide);
  $("hall-in").classList.toggle("small", small);
  $("hall-in").style.setProperty("--h", H + "px");
  $("hall-in").style.setProperty("--stage", Math.round(2 * Math.sqrt(Math.max(0, (inn - 16) ** 2 - 2500))) + "px"); // 넓을 때 무대의 글 두 줄(높이 50)이 앞줄에 닿지 않는 너비
  cv.width = W * dpr; cv.height = H * dpr;
  cv.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);

  // 줄마다 반지름에 비례해 앉히고, 왼쪽부터 나이 순서로 채운다
  const gap = Math.sqrt((half / 2) * (out ** 2 - inn ** 2) / Math.max(1, N)), rows = Math.max(1, Math.round((out - inn) / gap)), spots = [];
  const rad = Array.from({ length: rows }, (_, i) => (rows > 1 ? inn + (out - inn) * i / (rows - 1) : (inn + out) / 2));
  let left = N, rest = rad.reduce((a, b) => a + b, 0);
  for (const r of rad) {
    const n = Math.round(left * r / rest);
    left -= n; rest -= r;
    for (let k = 0; k < n; k++) spots.push([half * (n > 1 ? k / (n - 1) : 0.5), r]);
  }
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const who = [...drawn].sort((a, b) => BANDS.indexOf(a.band) - BANDS.indexOf(b.band));
  hall.seats = who.map((p, i) => ({ p, a: spots[i][0], x: C[0] - Math.cos(spots[i][0]) * spots[i][1], y: C[1] - Math.sin(spots[i][0]) * spots[i][1], v: 0, q: (i * 0.618) % 1 }));
  Object.assign(hall, { W, H, C, R: [inn, out], S: Math.min(30, gap), cuts: [] });

  // 나이 이름표: 첫째와 넷째는 아래 구석, 가운데 둘은 객석 위. 누르는 것이라 되도록 제자리에 둔다
  const edge = (k) => (k <= 0 ? 0 : k >= N ? half : (spots[k - 1][0] + spots[k][0]) / 2), side = 0.85, at = [];
  let k = 0;
  [...$("hall-ages").children].forEach((el, i) => {
    const n = who.filter((p) => p.band === BANDS[i]).length, a0 = edge(k), a1 = edge(k += n);
    if (n && a0 > 0) hall.cuts.push(a0);
    at[i] = i === 1 ? Math.min(n ? Math.max(side, a0 + 0.1) : side, half - 1.2) : i === 2 ? Math.max(n ? Math.min(half - side, a1 - 0.1) : half - side, at[1] + 0.35) : 0;
    const [x, y] = small ? [W * (i + 0.5) / 4, 22] : i === 0 ? [C[0] - out - 56, H - 22] : i === 3 ? [C[0] + out + 56, H - 22] : [C[0] - Math.cos(at[i]) * (out + 68), C[1] - Math.sin(at[i]) * (out + 40)];
    el.style.left = x + "px";
    el.style.top = y + "px";
  });
}

function paintHall(sway) {
  const g = $("hall-cv").getContext("2d"), { C, R, S } = hall, css = getComputedStyle(document.documentElement), [line, muted, ink] = ["--line", "--muted", "--ink"].map((n) => css.getPropertyValue(n)), b = Math.max(1.8, S * 0.17), now = performance.now();
  g.clearRect(0, 0, hall.W, hall.H);
  g.strokeStyle = line; g.lineWidth = 1;
  for (const a of hall.cuts) { g.beginPath(); for (const r of [R[0] - 6, R[1] + 10]) g.lineTo(C[0] - Math.cos(a) * r, C[1] - Math.sin(a) * r); g.stroke(); }
  g.fillStyle = muted;
  for (const s of hall.seats) { g.globalAlpha = 0.32 * (1 - s.v); g.beginPath(); g.arc(s.x, s.y, b * 0.8, 0, 7); g.fill(); }
  for (const s of hall.seats) if (s.v > 0.01) {
    const w = sway * Math.sin(now / 260 + s.q * 1.6) * 0.42, len = S * 0.62, y0 = s.y + S * 0.28, x = s.x + Math.sin(w) * len, y = y0 - Math.cos(w) * len;
    g.globalAlpha = s.v; g.strokeStyle = muted; g.lineWidth = Math.max(1, b * 0.55); g.beginPath(); g.moveTo(s.x, y0); g.lineTo(x, y); g.stroke();
    g.globalAlpha = s.v * 0.9; g.drawImage(hall.glow, x - S * 0.95, y - S * 0.95, S * 1.9, S * 1.9);
    g.globalAlpha = s.v; g.fillStyle = ink; g.beginPath(); g.arc(x, y, b, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

/** 왼쪽부터 차례로 켜지고, 잠깐 흔든 뒤 3초 안에 멈춘다. 움직임을 줄인 화면에서는 바로 바뀐다. */
function lightUp() {
  cancelAnimationFrame(hall.raf);
  const seats = hall.seats, from = seats.map((s) => s.v), to = seats.map((s) => +isLit(s.p)), t0 = performance.now();
  const at = (t) => seats.forEach((s, i) => { s.v = from[i] + (to[i] - from[i]) * Math.min(1, Math.max(0, (t - s.a / Math.PI * 600 - s.q * 120) / 260)); });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { at(Infinity); return paintHall(0); }
  const step = (now) => {
    const t = now - t0;
    at(t);
    paintHall(Math.min(1, Math.max(0, 1 - (t - 1400) / 1600)));
    if (t < 3000) hall.raf = requestAnimationFrame(step);
  };
  hall.raf = requestAnimationFrame(step);
}
