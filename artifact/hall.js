// ── 설문의 1 사람: 응원봉 객석 ──────────────────────────────────────────────────
// 자리 하나가 한 사람이고, 왼쪽부터 나이 순서로 앉는다. 옆의 단추(즐기는 방식·나이·지역·성별)를 누르면 그 사람들의 응원봉만 켜진다.
// 켜 보는 것(hall.lit)과 뽑는 조건(app.js 의 state)은 따로다. 켜 본 것이 조건과 다르면 화면 아래 줄에서 알리고, 버튼을 눌러야 조건이 된다.
"use strict";

const hall = { lit: null, state: null, applied: "", shown: "", people: "", seats: [], S: 20, W: 0, H: 0, raf: 0, glow: null };
/** 누르는 단추들. 판에 놓는 순서이자 무대에 적는 순서다. */
const hallKeys = () => ({ ways: Object.keys(PRESET.wayWords), band: BANDS, metro: METROS, sex: Object.keys(L.SEX) });
/** 이 너비부터 객석과 단추를 나란히 놓는다(style.css 의 .hall 과 같은 값) */
const hallWide = matchMedia("(min-width: 960px)");
const hallField = (key) => FIELDS.find((f) => f.key === key);
/** 조건에서 객석이 다루는 것만, 늘 같은 순서로 */
const quickOf = (s) => Object.fromEntries(Object.entries(hallKeys()).map(([k, all]) => [k, all.filter((v) => s[k].includes(v))]));
/** "공연 또는 굿즈 + 여성". 아무것도 고르지 않았으면 빈 글 */
const quickWords = (s) => Object.entries(quickOf(s)).filter(([, sel]) => sel.length).map(([k, sel]) => sel.map((v) => label(hallField(k), v)).join(" 또는 ")).join(" + ");

function buildHall() {
  const light = (key) => hallKeys()[key].map((v) => h("button", { type: "button", class: "light", "data-key": key, "data-value": v,
    onclick: () => { hall.lit[key] = hall.lit[key].includes(v) ? hall.lit[key].filter((x) => x !== v) : [...hall.lit[key], v]; renderHall(); } },
    h("span", { text: label(hallField(key), v) }), h("b"), h("span", { class: "sr-only" })));
  $("hall-keys").replaceChildren(...Object.keys(hallKeys()).map((key) => h("fieldset", { class: "lights " + key },
    h("legend", { text: hallField(key).label }), h("div", {}, light(key)))));
  $("hall-apply").addEventListener("click", () => {
    Object.assign(state, structuredClone(hall.lit));
    update();
    ($("pp-mix").querySelector('.light[aria-pressed="true"]') || $("pp-mix").querySelector(".light")).focus(); // 누르던 버튼은 사라진다
  });
  const glow = hall.glow = h("canvas", { width: 96, height: 96 }), g = glow.getContext("2d"), r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [at, c] of [[0, "rgba(232,220,255,.95)"], [0.2, "rgba(200,177,246,.62)"], [0.5, "rgba(160,127,236,.2)"], [1, "rgba(160,127,236,0)"]]) r.addColorStop(at, c); // 라벤더(primary)에서 보라(chart)로 번지는 불빛
  g.fillStyle = r;
  g.fillRect(0, 0, 96, 96);
  new ResizeObserver(() => { const w = $("hall-in").clientWidth; if (w && w !== hall.W && hall.lit) renderHall(); }).observe($("hall-in"));
  hallWide.addEventListener("change", () => { hall.W = 0; if (hall.lit && $("hall-in").clientWidth) renderHall(); }); // 너비가 우연히 같아도 돔과 반원을 바꿔 그린다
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
  setText("hall-note", !n ? "" : "단추를 누르면 그 사람들의 응원봉이 켜져요." + (few ? " 노란색은 지금 뽑힌 사람 중에 거의 없는 쪽이에요." : ""));
  // 아래 줄: 켜 보기만 하고 넘어가면 조건이 빠진 채로 묻게 되므로, 아직 조건이 아니라고 적고 두 버튼의 뜻을 나눈다
  setText("pp-foot", !pending ? "" : !left ? "이런 사람은 한 명도 없어요. 켠 단추를 하나 꺼 보세요."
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

/** 자리를 놓는다. 단추가 옆에 있으면 돔처럼 둥글게 감싸고(turn 만큼 더 돌아간다), 아래에 있으면 반원이다. 새로 놓은 자리는 모두 꺼져 있다. */
function placeSeats(W) {
  const wide = hallWide.matches, N = drawn.length, turn = wide ? 0.62 : 0, span = Math.PI + turn * 2;
  const pad = Math.max(18, 1.3 * Math.min(30, W / 2 * Math.sqrt(span * 0.4 / Math.max(1, N)))); // 봉이 클수록 불빛도 커서, 가장자리에서 잘리지 않을 만큼 띄운다
  const out = Math.min(280, W / 2 - pad), inn = out * 0.44, H = Math.round(out * (1 + Math.sin(turn)) + pad + 18), C = [W / 2, out + pad];
  const gap = Math.sqrt((span / 2) * (out ** 2 - inn ** 2) / Math.max(1, N)), S = Math.min(30, gap), cv = $("hall-cv"), dpr = Math.min(2, devicePixelRatio || 1);
  $("hall-in").classList.toggle("wide", wide);
  $("hall-in").classList.toggle("small", inn < 82);
  for (const [k, v] of [["--h", H], ["--mid", C[1]], ["--stage", inn * 1.6 - S]]) $("hall-in").style.setProperty(k, Math.round(v) + "px");
  cv.width = W * dpr; cv.height = H * dpr;
  cv.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);

  // 줄마다 반지름에 비례해 앉히고, 왼쪽부터 나이 순서로 채운다
  const rows = Math.max(1, Math.round((out - inn) / gap)), spots = [];
  const rad = Array.from({ length: rows }, (_, i) => (rows > 1 ? inn + (out - inn) * i / (rows - 1) : (inn + out) / 2));
  let left = N, rest = rad.reduce((a, b) => a + b, 0);
  for (const r of rad) {
    const n = Math.round(left * r / rest);
    left -= n; rest -= r;
    for (let k = 0; k < n; k++) spots.push([span * (n > 1 ? k / (n - 1) : 0.5) - turn, r]);
  }
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const who = [...drawn].sort((a, b) => BANDS.indexOf(a.band) - BANDS.indexOf(b.band));
  hall.seats = who.map((p, i) => ({ p, a: (spots[i][0] + turn) / span, x: C[0] - Math.cos(spots[i][0]) * spots[i][1], y: C[1] - Math.sin(spots[i][0]) * spots[i][1], v: 0, q: (i * 0.618) % 1 }));
  Object.assign(hall, { W, H, S });
}

function paintHall(sway) {
  const g = $("hall-cv").getContext("2d"), { S } = hall, css = getComputedStyle(document.documentElement), [muted, ink] = ["--muted", "--ink"].map((n) => css.getPropertyValue(n)), b = Math.max(1.8, S * 0.17), now = performance.now();
  g.clearRect(0, 0, hall.W, hall.H);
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
  const at = (t) => seats.forEach((s, i) => { s.v = from[i] + (to[i] - from[i]) * Math.min(1, Math.max(0, (t - s.a * 600 - s.q * 120) / 260)); });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { at(Infinity); return paintHall(0); }
  const step = (now) => {
    const t = now - t0;
    at(t);
    paintHall(Math.min(1, Math.max(0, 1 - (t - 1400) / 1600)));
    if (t < 3000) hall.raf = requestAnimationFrame(step);
  };
  hall.raf = requestAnimationFrame(step);
}
