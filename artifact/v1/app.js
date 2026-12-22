// TWS 일본 팬 패널 — 패널 꾸리기: 컨트롤패널로 좁히기 → 번호로 뽑기 → 그룹 저장. 여기서 Claude 호출은 번역 버튼뿐이다.
// 1:1 인터뷰와 FGD 는 talk.js 에 있다.
// 데이터(pool.json)와 저장된 그룹은 모두 남이 쓴 값으로 취급한다: 화면에는 textContent 로만 넣는다.
"use strict";

const L = window.LABELS;
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("ko-KR");
/** 저장된 시각(세계 표준시)을 이 PC 의 시간 "2026-12-22 08:31" 로 적는다. */
const stamp = (iso) => { const d = new Date(iso); if (!iso || isNaN(d)) return ""; return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", " "); };

/** DOM 조각을 만든다. 문자열 자식은 항상 텍스트로 들어간다. */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

const LEVELS = ["very low", "low", "average", "high", "very high"];
const TIERS = ["학생", "중소", "중견", "대기업", "공무원", "기타(농림어업 등)"];
const BANDS = ["18-19", "20-24", "25-29", "30-35"];
const METROS = ["수도권", "간사이", "나고야·후쿠오카", "지방"];
const FRUGAL = { all: "상관없음", only: "지출 보수형만", exclude: "지출 보수형 제외" };
// K-POP 묶음은 팬이 아니라 취미로 K-POP 을 적은 사람이라, 화면에는 그렇게 적는다(데이터 값 "A_K-POP" 은 그대로).
const segName = (s) => (s === "A_K-POP" ? "K-POP 취미(댄스·감상)" : s.replace(/^[A-Z]_/, ""));
/** 이름 + 그 아래 한글 독음(추정). 목록·카드·말풍선에서 같이 쓴다. */
const nameNodes = (p, cls) => [h("span", { class: cls, lang: "ja", text: p.name }), p.yomi && h("span", { class: "yomi", text: p.yomi })];

// 컨트롤패널 정의. key 는 조건(state)과 사람 레코드에서 같은 이름을 쓴다.
// mode: 없음 = 고른 값 중 하나와 같으면 통과 / "all" = 고른 것 전부 보유 / "any" = 하나라도 보유
const FIELDS = [
  { group: "기본", open: true, key: "sex", label: "성별", ko: L.SEX },
  { group: "기본", type: "age" },
  { group: "덕질", open: true, key: "seg", label: "덕질 묶음", ko: segName, sortByName: true,
    note: "'K-POP 취미'는 취미에 K-POP을 적은 사람입니다(댄스 연습·감상·가라오케). 굿즈나 최애 활동을 적은 사람은 없습니다. 팬 활동을 하는 사람은 '아이돌 덕질'에 있고, 어떤 아이돌인지는 원본에 적혀 있지 않습니다." },
  { group: "덕질", key: "flags", label: "반드시 언급한 것", hint: "고른 것 전부 해당", ko: L.FLAG, mode: "all", options: Object.keys(L.FLAG),
    note: "즐기는 방식으로도 좁힐 수 있습니다: 가서 봄 / 영상·방송으로 봄 / SNS / 굿즈 / 댄스 / 가라오케. 콘셉트 반응을 볼 때는 방식이 다른 사람을 섞어야 반응이 갈립니다." },
  { group: "지역", key: "metro", label: "권역", options: METROS },
  { group: "지역", key: "region", label: "도도부현", ko: L.REGION },
  { group: "생활", key: "tier", label: "직업 규모", options: TIERS },
  { group: "생활", key: "industry", label: "업종", ko: L.INDUSTRY },
  { group: "생활", key: "marital", label: "결혼 여부", ko: L.MARITAL },
  { group: "생활", key: "edu", label: "학력", ko: L.EDU },
  { group: "돈·가치관", type: "frugal" },
  { group: "돈·가치관", key: "aspects", label: "가치관·생활 태그", hint: "하나라도 해당", ko: L.ASPECT, mode: "any" },
  ...["e", "a", "o", "c", "n"].map((k) => ({
    group: "성격", key: k, options: LEVELS, ko: L.LEVEL,
    label: L.BIG5[{ e: "extraversion", a: "agreeableness", o: "openness", c: "conscientiousness", n: "neuroticism" }[k]],
  })),
];
const LISTS = FIELDS.filter((f) => f.key);
const label = (f, v) => (typeof f.ko === "function" ? f.ko(v) : (f.ko && f.ko[v]) || v);

const DEFAULT = {
  ...Object.fromEntries(LISTS.map((f) => [f.key, []])),
  age: [18, 35], frugal: "all", size: 6, seed: 1,
};
let state = structuredClone(DEFAULT);
let pool = [], matched = [], drawn = [];
let db = null, groups = [], groupsLoaded = false, saving = false;
let downloads = null; // 파일 내려받기 (claude.ai 안에서만 켜진다)
let sample = null, translating = null, trNote = { uuid: null, text: "" }, view = "panel";
let showTr = true; // 번역이 있는 사람: true = 번역을 원문 자리에 보여 준다, false = 원문
const translations = new Map(); // uuid → { fandom, hobbies, persona, finance } 한국어 번역

// ── 좁히기 ──────────────────────────────────────────────────────────────────
function matches(p, s) {
  if (p.age < s.age[0] || p.age > s.age[1]) return false;
  if (s.frugal === "only" && !p.frugal) return false;
  if (s.frugal === "exclude" && p.frugal) return false;
  for (const f of LISTS) {
    const sel = s[f.key];
    if (!sel.length) continue;
    const v = p[f.key];
    if (f.mode === "all") { if (!sel.every((x) => v.includes(x))) return false; }
    else if (f.mode === "any") { if (!sel.some((x) => v.includes(x))) return false; }
    else if (!sel.includes(v)) return false;
  }
  return true;
}

/** 문자열 → 53비트 해시 (cyrb53). 뽑기 순서를 번호에 묶어 재현하기 위한 것이다. */
function hash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

function draw(people, size, seed) {
  return people.map((p) => [hash(p.uuid + ":" + seed), p]).sort((a, b) => a[0] - b[0]).slice(0, size).map((x) => x[1]);
}

/** 조건을 사람이 읽는 말로 */
function describe(s) {
  const parts = [];
  for (const f of LISTS) {
    const sel = s[f.key] || [];
    if (!sel.length) continue;
    const names = sel.map((v) => label(f, v));
    parts.push((f.group === "성격" ? f.label.split(" ")[0] + " " : "") + (names.length > 3 ? `${names.slice(0, 3).join("·")} 외 ${names.length - 3}` : names.join("·")));
  }
  if (s.age[0] !== 18 || s.age[1] !== 35) parts.push(`${s.age[0]}~${s.age[1]}세`);
  if (s.frugal !== "all") parts.push(FRUGAL[s.frugal]);
  return parts;
}

// ── 컨트롤패널 그리기 (처음 한 번) ─────────────────────────────────────────────
function countValues(f) {
  const counts = new Map();
  for (const p of pool) for (const v of [].concat(p[f.key])) counts.set(v, (counts.get(v) || 0) + 1);
  return counts;
}

function buildControls() {
  const root = $("controls");
  const bodies = new Map();
  for (const f of FIELDS) {
    if (!bodies.has(f.group)) {
      const body = h("div", { class: "group-body" });
      root.append(h("details", { class: "group", open: !!f.open, "data-group": f.group },
        h("summary", {}, f.group, h("span", { class: "badge", hidden: true })), body));
      bodies.set(f.group, body);
    }
    bodies.get(f.group).append(buildField(f));
  }
}

function buildField(f) {
  if (f.type === "age") {
    return h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "나이" }),
      h("div", { class: "range" },
        h("input", { type: "number", id: "age-lo", min: 18, max: 35, step: 1, inputmode: "numeric", "aria-label": "최소 나이" }), "~",
        h("input", { type: "number", id: "age-hi", min: 18, max: 35, step: 1, inputmode: "numeric", "aria-label": "최대 나이" }), "세"));
  }
  if (f.type === "frugal") {
    return h("fieldset", { class: "ctl" },
      h("legend", {}, "지출 성향", h("span", { class: "hint", text: "절약·저축 언급 또는 절약·가성비 태그" })),
      h("div", { class: "opts" }, Object.entries(FRUGAL).map(([v, text]) =>
        h("label", { class: "opt" }, h("input", { type: "radio", name: "frugal", id: "frugal-" + v, value: v }), h("span", { class: "t", text })))));
  }
  const counts = countValues(f);
  let options = f.options || [...counts.keys()].sort((a, b) => (f.sortByName ? a.localeCompare(b) : counts.get(b) - counts.get(a) || a.localeCompare(b)));
  const long = options.length > 8;
  const list = h("div", { class: "opts" + (long ? " list" : "") }, options.map((v, i) =>
    h("label", { class: "opt", "data-text": (label(f, v) + " " + v).toLowerCase() },
      h("input", { type: "checkbox", id: `c-${f.key}-${i}`, "data-key": f.key, value: v }),
      h("span", { class: "t" }, h("span", { text: label(f, v) }), h("span", { class: "c", text: fmt(counts.get(v) || 0) })))));
  const search = long && options.length > 14 && h("input", {
    type: "search", id: "q-" + f.key, placeholder: `${options.length}개 중 검색`, "aria-label": f.label + " 검색",
    oninput: (e) => { const q = e.target.value.trim().toLowerCase(); for (const o of list.children) o.hidden = !!q && !o.dataset.text.includes(q); },
  });
  return h("fieldset", { class: "ctl" }, h("legend", {}, f.label, f.hint && h("span", { class: "hint", text: f.hint })), search, list, f.note && h("p", { class: "hint", text: f.note }));
}

/** 조건(state) → 컨트롤 표시. 초기화·불러오기·새 버전 반영 때 쓴다. */
function syncControls() {
  for (const el of document.querySelectorAll("#controls input[data-key]")) el.checked = state[el.dataset.key].includes(el.value);
  $("age-lo").value = state.age[0];
  $("age-hi").value = state.age[1];
  $("frugal-" + state.frugal).checked = true;
  $("size").value = state.size;
  $("seed").value = state.seed;
}

const clamp = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback);

function readControl(el) {
  if (el.dataset.key) {
    const sel = state[el.dataset.key];
    if (el.checked) sel.push(el.value); else sel.splice(sel.indexOf(el.value), 1);
  } else if (el.id === "age-lo" || el.id === "age-hi") {
    const lo = clamp($("age-lo").valueAsNumber, 18, 35, 18), hi = clamp($("age-hi").valueAsNumber, 18, 35, 35);
    state.age = [Math.min(lo, hi), Math.max(lo, hi)];
  } else if (el.name === "frugal") state.frugal = el.value;
  else if (el.id === "size") state.size = clamp(el.valueAsNumber, 1, 50, DEFAULT.size);
  else if (el.id === "seed") state.seed = clamp(el.valueAsNumber, 1, 9999, DEFAULT.seed);
  else return;
  syncControls();
  update();
}

// ── 결과 그리기 ────────────────────────────────────────────────────────────
const CHARTS = [
  { key: "seg", title: "덕질 묶음", ko: segName },
  { key: "sex", title: "성별", ko: (v) => L.SEX[v] },
  { key: "band", title: "나이대", order: BANDS, ko: (v) => v + "세" },
  { key: "metro", title: "지역", order: METROS },
  { key: "tier", title: "직업 규모", order: TIERS },
];

function renderDist() {
  $("dist").replaceChildren(...CHARTS.map((c) => {
    const order = c.order || [...new Set(pool.map((p) => p[c.key]))].sort();
    const counts = new Map(order.map((v) => [v, 0]));
    for (const p of matched) counts.set(p[c.key], counts.get(p[c.key]) + 1);
    const max = Math.max(1, ...counts.values());
    return h("div", { class: "chart" }, h("h3", { text: c.title }),
      h("dl", { class: "bars" }, order.flatMap((v) => {
        const n = counts.get(v), name = c.ko ? c.ko(v) : v;
        const share = matched.length ? Math.round((n / matched.length) * 100) : 0;
        const bar = h("div", { class: "bar" });
        bar.style.width = (n / max) * 100 + "%";
        return [
          h("dt", { class: n ? null : "zero", text: name }),
          h("dd", { class: "track", title: `${name}: ${fmt(n)}명 (${share}%)` }, bar),
          h("dd", { class: "val" + (n ? "" : " zero"), text: fmt(n) }),
        ];
      })));
  }));
}

/** 직업을 한국어로: 업종 · (규모) · 경영 (현재 퇴사 상태) */
function jobKo(p, withTier) {
  const parts = [L.INDUSTRY[p.industry] || p.industry];
  if (withTier && ["중소", "중견", "대기업"].includes(p.tier)) parts.push(p.tier);
  if (p.exec) parts.push("경영");
  return parts.join(" · ") + (p.left_job ? " (현재 퇴사 상태)" : "");
}
const regionText = (p) => `${L.REGION[p.region] || p.region} · ${p.metro}`;
const rosterRow = (p, i) => ({
  "좌석": String(i + 1).padStart(2, "0"), "이름": p.name, "이름(한글 독음)": p.yomi || "", "성별": L.SEX[p.sex], "나이": String(p.age), "지역": regionText(p),
  "직업": jobKo(p), "규모": p.tier, "덕질 묶음": segName(p.seg), "지출": p.frugal ? "보수형" : "", "외향성": L.LEVEL[p.e],
  "가치관 태그": p.aspects.map((a) => L.ASPECT[a] || a).join(", "), "취미(원문)": p.hobbies, "한 줄 소개(원문)": p.persona,
});

function renderRoster() {
  const body = $("roster").tBodies[0];
  if (!drawn.length) {
    body.replaceChildren(h("tr", {}, h("td", { class: "empty", colspan: 10, text: "조건에 맞는 사람이 없습니다. 왼쪽 조건을 줄여 보세요." })));
    return;
  }
  body.replaceChildren(...drawn.map((p, i) => {
    const r = rosterRow(p, i);
    return h("tr", { onclick: () => openPersona(p) },
      h("td", { class: "seat", text: r["좌석"] }),
      h("td", {}, h("button", { type: "button", class: "who", "aria-label": `${p.name} ${p.yomi || ""} 페르소나 보기` }, nameNodes(p))),
      h("td", { text: r["성별"] }), h("td", { class: "num", text: r["나이"] }), h("td", { text: r["지역"] }),
      h("td", { title: p.job, text: r["직업"] }), h("td", { text: p.tier }), h("td", { text: r["덕질 묶음"] }),
      h("td", {}, p.frugal && h("span", { class: "pill on", text: "보수형" })), h("td", { text: r["외향성"] }));
  }));
}

// ── 페르소나 탭: 한 사람의 정보만 따로 본다 ──────────────────────────────────────
let personId = null;

/** 명단에서 사람을 누르면 페르소나 탭으로 넘어간다 */
function openPersona(p) {
  personId = p.uuid;
  $("pv-source").value = "now";
  showView("persona");
}

function renderPersona() {
  const src = fillSources($("pv-source"));
  const p = src.people.find((x) => x.uuid === personId) || src.people[0];
  personId = p ? p.uuid : null;
  $("pv-people").replaceChildren(...(src.people.length ? src.people.map((x) =>
    h("button", { type: "button", class: "pick" + (x === p ? " on" : ""), onclick: () => { personId = x.uuid; renderPersona(); } },
      nameNodes(x, "pick-name"), h("span", { class: "hint", text: personLine(x) })))
    : [h("p", { class: "hint", text: "명단이 비어 있습니다. '패널 꾸리기'에서 사람을 뽑거나 그룹을 저장하세요." })]));
  $("pv-empty").hidden = !!p;
  renderDetail(p);
}

const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) k === "text" ? (el.textContent = v) : el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

/** 성격 5항목 오각형 차트. 원본에는 5단계 수준만 있으므로 1~5칸으로 그린다. */
function radar(p) {
  const axes = [["외향성", p.e], ["친화성", p.a], ["개방성", p.o], ["성실성", p.c], ["예민함", p.n]];
  const R = 70, cx = 150, cy = 112;
  const pt = (i, r) => { const t = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
  const poly = (radius) => axes.map((_, i) => pt(i, radius(i)).map((n) => n.toFixed(1)).join(",")).join(" ");
  const val = axes.map(([, v]) => LEVELS.indexOf(v) + 1);
  return svg("svg", { viewBox: "0 0 300 222", class: "radar", role: "img", "aria-label": "성격: " + axes.map(([k, v]) => `${k} ${L.LEVEL[v]}`).join(", ") },
    ...[1, 2, 3, 4, 5].map((n) => svg("polygon", { points: poly(() => (R * n) / 5), class: "radar-grid" })),
    ...axes.map((_, i) => svg("line", { x1: cx, y1: cy, x2: pt(i, R)[0], y2: pt(i, R)[1], class: "radar-grid" })),
    svg("polygon", { points: poly((i) => (R * val[i]) / 5), class: "radar-area" }),
    ...axes.flatMap(([k, v], i) => {
      const [x, y] = pt(i, (R * val[i]) / 5), [lx, ly] = pt(i, R + 14);
      const anchor = Math.abs(lx - cx) < 1 ? "middle" : lx > cx ? "start" : "end";
      return [svg("circle", { cx: x, cy: y, r: 4, class: "radar-dot" }),
        svg("circle", { cx: x, cy: y, r: 12, class: "radar-hit" }, svg("title", { text: `${k}: ${L.LEVEL[v]} (${val[i]}/5)` })),
        svg("text", { x: lx, y: i === 0 ? ly - 12 : ly + 2, "text-anchor": anchor, class: "radar-label" },
          svg("tspan", { text: k }), svg("tspan", { x: lx, dy: "1.25em", class: "radar-val", text: L.LEVEL[v] }))];
    }));
}

/** 성격 수준별 1:1 진행 요령. [낮을 때, 높을 때]. 원본 데이터의 서술이 아니라 면접 진행의 일반 요령이다. */
const TIPS = {
  e: ["외향성", "답이 짧습니다. 예·아니오로 끝나는 질문을 피하고 '마지막으로 라이브에 간 날을 처음부터 말해 달라'처럼 장면을 물으세요. 한 번에 하나만 묻고, 짧은 답을 동의로 읽지 않습니다.",
    "말이 많고 이야기가 넓게 퍼집니다. 긴 답에서 하나를 집어 '그중 그건 언제, 얼마였나요'처럼 좁혀 물으세요. 분위기로 한 말과 실제로 한 행동을 나눠서 확인합니다."],
  a: ["친화성", "비판을 돌려 말하지 않습니다. 반발 논리를 얻기 좋은 상대이니 설득하거나 해명하지 말고 '왜 그런지', '어떻게 바뀌면 달라지는지'를 이어서 물으세요.",
    "상대에 맞춰 좋게 말하는 편입니다. '어떠세요' 대신 '아쉬운 점을 하나 꼽는다면', '친구가 산다고 하면 말릴 이유는'처럼 반대 의견을 말할 자리를 만들어 주세요."],
  o: ["개방성", "익숙한 것을 고르고 가정 질문에는 답이 막힙니다. '만약' 대신 지금 하는 덕질과 비교해 묻고('지금 사는 굿즈와 비교하면'), 콘셉트는 실물 예시로 보여 주세요.",
    "새로운 것과 가정 질문에 잘 반응합니다. 낯선 기획안을 던져도 되지만, 흥미를 보이는 것과 실제로 돈·시간을 쓰는 것은 따로 물으세요."],
  c: ["성실성", "즉흥적으로 움직입니다. 계획이나 예산을 묻기보다 최근에 충동적으로 산 것·간 곳과 그 계기를 물으세요. 숫자는 대략으로만 받아들입니다.",
    "계획하고 따져 보는 편입니다. 예산·일정·우선순위를 숫자로 물어도 답이 나옵니다. 사기 전에 무엇을 비교하고 확인하는지 순서대로 물으세요."],
  n: ["예민함", "웬만한 일에 동요하지 않아 불만을 '괜찮다'로 넘깁니다. '불편했던 점' 대신 '귀찮아서 그만둔 일', '어느새 안 하게 된 것'처럼 행동으로 물으세요.",
    "걱정을 크게 느낍니다. 티켓 낙첨, 돈을 쓰고 후회한 일, 주변 시선 같은 걱정거리를 물으면 망설이는 이유가 구체적으로 나옵니다. 몰아붙이는 질문은 피하세요."],
};
/** 보통이 아닌 항목만, 많이 치우친 것부터. */
function interviewTips(p) {
  return Object.entries(TIPS).map(([k, [name, low, high]]) => ({ name, level: p[k], d: LEVELS.indexOf(p[k]) - 2, low, high }))
    .filter((t) => t.d).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
    .map((t) => h("li", {}, h("span", { class: "tip-k", text: `${t.name} ${L.LEVEL[t.level]}` }), h("span", { text: t.d < 0 ? t.low : t.high })));
}

function renderDetail(p) {
  if (!p) return $("detail").replaceChildren();
  const tr = translations.get(p.uuid), ko = !!tr && showTr;
  const mode = ko ? "(번역)" : "(원문)";
  const tips = interviewTips(p);
  const original = (key) => (ko && tr[key] ? h("span", { text: tr[key] }) : h("span", { lang: "ja", text: p[key] }));
  $("detail").replaceChildren(
    h("div", { class: "detail-head" },
      h("span", { class: "name-block" }, nameNodes(p, "detail-name")),
      h("span", { class: "detail-meta", text: [L.SEX[p.sex], p.age + "세", regionText(p), L.MARITAL[p.marital] || p.marital, L.EDU[p.edu] || p.edu].join(" · ") }),
      tr ? h("button", { type: "button", class: "btn small", id: "translate", "aria-pressed": String(ko), onclick: () => { showTr = !showTr; renderPersona(); },
        text: ko ? "원문 보기" : "번역 보기" })
        : sample && h("button", { type: "button", class: "btn small", id: "translate", disabled: !!translating, onclick: () => translate(p),
          text: translating === p.uuid ? "번역하는 중…" : "원문을 한국어로 번역" }),
      h("button", { type: "button", class: "btn small", text: "이 사람과 1:1 인터뷰", onclick: () => { showView("interview"); openInterview(newInterview(p)); } }),
      h("span", { class: "hint", role: "status", text: trNote.uuid === p.uuid ? trNote.text : "" })),
    h("div", { class: "persona-top" },
      h("dl", {},
        h("dt", { text: "직업" }), h("dd", { title: p.job, text: jobKo(p, true) }),
        h("dt", { text: "덕질" }), h("dd", { class: "tags" }, h("span", { class: "pill", text: segName(p.seg) }), p.flags.map((f) => h("span", { class: "pill", text: L.FLAG[f] }))),
        h("dt", { text: "인지 단계" }), h("dd", {}, awareField(p)),
        h("dt", { text: "가치관·생활" }), h("dd", { class: "tags" }, p.frugal && h("span", { class: "pill on", text: "지출 보수형" }),
          p.aspects.length ? p.aspects.map((a) => h("span", { class: "pill", text: L.ASPECT[a] || a })) : "태그 없음"),
      h("dt", { text: "덕질 관련 서술 " + mode }), h("dd", {}, !p.fandom.length
        ? h("span", { class: "hint", text: "가치관 태그에 '최애 활동'만 있고, 서술문에는 구체적인 내용이 없습니다." })
        : ko && tr.fandom ? h("span", { text: tr.fandom }) : h("ul", { class: "fandom", lang: "ja" }, p.fandom.map((s) => h("li", { text: s })))),
      h("dt", { text: "취미 " + mode }), h("dd", {}, original("hobbies")),
      h("dt", { text: "한 줄 소개 " + mode }), h("dd", {}, original("persona")),
      h("dt", { text: "돈에 대한 서술 " + mode }), h("dd", {}, original("finance"), h("div", { class: "hint", text: "회사 예산 이야기가 섞여 있을 수 있습니다." }))),
      h("aside", { class: "radar-wrap" },
        h("figure", {}, h("figcaption", { text: "성격" }), radar(p)),
        h("div", { class: "tips" },
          h("h3", {}, "1:1 인터뷰 진행 요령 ", h("span", { class: "hint", text: "성격 수준에 따른 일반 요령" })),
          h("ul", {}, tips.length ? tips : h("li", {}, h("span", { text: "두드러진 항목이 없습니다. 가벼운 덕질 이야기 → 구체적인 경험 → 거슬리는 점 순서로 진행하세요." })))))));
}

function renderBadges() {
  for (const d of document.querySelectorAll("details.group")) {
    const fields = FIELDS.filter((f) => f.group === d.dataset.group);
    const n = fields.reduce((sum, f) => sum + (f.key ? state[f.key].length
      : f.type === "age" ? +(state.age[0] !== 18 || state.age[1] !== 35)
      : +(state.frugal !== "all")), 0);
    const badge = d.querySelector(".badge");
    badge.hidden = !n;
    badge.textContent = n;
  }
}

function update() {
  matched = pool.filter((p) => matches(p, state));
  drawn = draw(matched, state.size, state.seed);

  $("n-match").textContent = fmt(matched.length);
  $("n-women").textContent = fmt(matched.filter((p) => p.sex === "女").length);
  $("n-frugal").textContent = fmt(matched.filter((p) => p.frugal).length);
  const parts = describe(state);
  $("active").replaceChildren(...(parts.length ? ["조건: ", ...parts.flatMap((t, i) => [i ? " / " : "", h("b", { text: t })])] : ["조건 없음 (전체)"]));
  renderBadges();
  renderDist();
  renderRoster();
  renderPersona();

  const frugal = drawn.filter((p) => p.frugal).length;
  const note = $("draw-note");
  const short = drawn.length < state.size ? `조건에 맞는 사람이 ${drawn.length}명뿐이라 ${drawn.length}명만 뽑았습니다. ` : "";
  note.classList.toggle("warn", drawn.length >= 4 && frugal === 0);
  note.textContent = drawn.length >= 4 && frugal === 0
    ? short + "이 그룹에는 지출 보수형이 한 명도 없습니다. 모두가 쉽게 지갑을 여는 그룹이 되어 반발 의견이 나오지 않을 수 있습니다. 뽑기 번호를 바꾸거나 조건을 넓혀 최소 1명(6명 이상이면 15~20%)을 넣는 것을 권장합니다."
    : short + (drawn.length ? `지출 보수형 ${frugal}명 / ${drawn.length}명` : "");
  renderSaveState();
}

// ── 원문 번역 (Claude 호출: 버튼을 눌렀을 때만, 화면을 연 사람의 사용량으로) ─────────────
const TR_KEYS = ["fandom", "hobbies", "persona", "finance"];
const trSource = (p, k) => (k === "fandom" ? p.fandom.join(" ") : p[k]);
const TR_PROMPT = `아래 JSON 의 일본어 글을 자연스러운 한국어로 번역해 주세요.
- 뜻을 더하거나 빼지 않습니다. 사람 이름은 원문 표기(한자·가나) 그대로 둡니다.
- 받은 것과 같은 키를 가진 JSON 객체 하나만 답합니다. 다른 말은 쓰지 않습니다.

`;

async function translate(p) {
  if (!sample || translating) return;
  translating = p.uuid;
  trNote = { uuid: p.uuid, text: "" };
  renderPersona();
  try {
    const keys = TR_KEYS.filter((k) => trSource(p, k));
    const out = await sample.json(TR_PROMPT + JSON.stringify(Object.fromEntries(keys.map((k) => [k, trSource(p, k)]))),
      { model: "claude-sonnet-5-5", modelTier: "default", effort: "low" });
    if (!out || !keys.every((k) => typeof out[k] === "string" && out[k].trim())) throw { code: "invalid_json" };
    translations.set(p.uuid, Object.fromEntries(keys.map((k) => [k, out[k]])));
    showTr = true;
  } catch (e) {
    const code = e && e.code;
    if (["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"].includes(code)) {
      sample = null;
      trNote.text = "이 화면에서는 번역을 쓸 수 없습니다.";
    } else if (code === "rate_limited") trNote.text = "Claude 사용량 제한에 걸렸습니다. 잠시 뒤 다시 눌러 주세요.";
    else if (code === "session_expired") trNote.text = "로그인이 만료됐습니다. 다시 로그인한 뒤 눌러 주세요.";
    else if (code !== "cancelled") trNote.text = "번역하지 못했습니다. 다시 눌러 주세요.";
  }
  translating = null;
  renderPersona();
}

// ── 그룹 저장 (아티팩트 저장소) ─────────────────────────────────────────────
function renderSaveState(message) {
  $("save").disabled = !db || saving || !drawn.length;
  if (message != null) $("save-note").textContent = message;
}

function renderGroups() {
  $("group-list").replaceChildren(...groups.map((g) => {
    const del = h("button", { type: "button", class: "btn small", text: "삭제" });
    del.addEventListener("click", async () => {
      if (del.dataset.armed) {
        del.disabled = true;
        try { await db.doc("groups/" + g.id).delete(); renderSaveState(`'${g.name}' 그룹을 삭제했습니다.`); }
        catch (e) { del.disabled = false; renderSaveState("삭제하지 못했습니다. 잠시 뒤 다시 눌러 주세요."); }
      } else {
        del.dataset.armed = "1";
        del.textContent = "정말 삭제";
        setTimeout(() => { delete del.dataset.armed; del.textContent = "삭제"; }, 4000);
      }
    });
    const members = Array.isArray(g.members) ? g.members : [];
    const conds = g.filter ? describe({ ...DEFAULT, ...g.filter }) : [];
    return h("li", { class: "group-item" },
      h("div", { class: "group-name", text: String(g.name || "(이름 없음)") }),
      h("div", { class: "group-actions" }, h("button", { type: "button", class: "btn small", text: "불러오기", onclick: () => loadGroup(g) }), del),
      h("div", { class: "group-meta", text: `${members.length}명 · ${stamp(g.created)} · 뽑기 번호 ${g.seed} · ${conds.length ? conds.join(" / ") : "조건 없음"}` }),
      h("div", { class: "group-meta", lang: "ja", text: members.map((m) => `${m.name}(${m.age})`).join("、") }));
  }));
}

function loadGroup(g) {
  const { noMismatch, ...filter } = g.filter || {}; // 예전 버전이 저장한 '품질' 조건은 버린다
  state = { ...structuredClone(DEFAULT), ...structuredClone(filter), seed: g.seed || 1, size: (g.uuids || []).length || DEFAULT.size };
  syncControls();
  update();
  const same = drawn.length === (g.uuids || []).length && drawn.every((p, i) => p.uuid === g.uuids[i]);
  renderSaveState(same ? `'${g.name}' 그룹의 조건과 명단을 불러왔습니다.` : `'${g.name}' 그룹의 조건을 불러왔지만, 풀이 바뀌어 명단이 저장 당시와 다릅니다.`);
  $("draw").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function saveGroup() {
  const name = $("group-name").value.trim();
  if (!name) return renderSaveState("그룹 이름을 입력해 주세요.");
  if (!groupsLoaded) return renderSaveState("저장된 그룹 목록을 아직 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
  if (groups.some((g) => g.name === name)) return renderSaveState(`'${name}' 이름의 그룹이 이미 있습니다. 다른 이름을 써 주세요.`);
  const { size, seed, pick, ...filter } = state;
  saving = true;
  renderSaveState("저장하는 중입니다.");
  try {
    await db.collection("groups").add({
      name, created: new Date().toISOString(), pool: "fan_pool_18_35", filter: structuredClone(filter), seed,
      uuids: drawn.map((p) => p.uuid),
      members: drawn.map((p) => ({ uuid: p.uuid, name: p.name, sex: p.sex, age: p.age, region: p.region, job: p.job, seg: p.seg, frugal: p.frugal })),
    });
    $("group-name").value = "";
    saving = false;
    renderSaveState(`'${name}' 그룹을 저장했습니다 (${drawn.length}명). 이제 '페르소나' 탭에서 한 명씩 살펴보거나, '1:1 인터뷰'·'FGD' 탭의 명단에서 이 그룹을 골라 시작하세요.`);
  } catch (e) {
    saving = false;
    renderSaveState(e && e.code === "invalid_argument" ? "이 화면에서는 저장 권한이 없습니다." : "저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
  }
}

async function connectDb() {
  const store = await window.claude?.use?.("db"); // 새 버전과 기록이 섞이지 않게 v1_ 묶음만 쓴다
  db = store ? { collection: (name) => store.collection("v1_" + name), doc: (path) => store.doc("v1_" + path) } : null;
  if (!db) return renderSaveState("이 화면에서는 저장 기능을 쓸 수 없습니다. claude.ai에 로그인한 상태로 열어 주세요.");
  renderSaveState("저장된 그룹을 불러오는 중입니다.");
  const timer = setTimeout(() => { if (!groupsLoaded) renderSaveState("저장된 그룹을 아직 불러오지 못했습니다. 연결되면 자동으로 표시됩니다."); }, 10000);
  db.collection("groups").orderBy("created", "desc").onSnapshot((snap) => {
    groups = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    if (!snap.metadata.fromCache) {
      clearTimeout(timer);
      if (!groupsLoaded) renderSaveState(groups.length ? `저장된 그룹 ${groups.length}개` : "아직 저장된 그룹이 없습니다.");
      groupsLoaded = true;
    }
    renderGroups();
    renderPersona();
    refreshTalk();
  }, () => { clearTimeout(timer); db = null; renderSaveState("저장소 연결이 끊겼습니다. 화면을 다시 열어 주세요."); });
}

// ── 탭: 패널 꾸리기 / 1:1 인터뷰 / FGD ─────────────────────────────────────────
const VIEWS = ["panel", "persona", "cards", "interview", "fgd"];
function showView(v) {
  view = VIEWS.includes(v) ? v : "panel";
  for (const name of VIEWS) {
    $("view-" + name).hidden = name !== view;
    $("tab-" + name).setAttribute("aria-selected", String(name === view));
  }
  if (view === "persona") renderPersona();
  if (view === "cards") renderCards();
  refreshTalk();
}

// ── 시작 ────────────────────────────────────────────────────────────────────
async function start(saved) {
  if (saved && !saved.v1) saved = null; // 새 버전의 화면 상태는 받지 않는다
  if (saved && saved.state) { const { noMismatch, ...s } = saved.state; state = { ...structuredClone(DEFAULT), ...s }; }
  try {
    const res = await fetch("pool.json");
    if (!res.ok) throw new Error(res.status);
    pool = await res.json();
  } catch (e) {
    $("loading").textContent = "팬 풀 데이터를 불러오지 못했습니다. 화면을 새로 고쳐 주세요.";
    return;
  }
  $("n-total").textContent = fmt(pool.length);
  buildControls();
  syncControls();
  if (saved && saved.groupName) $("group-name").value = saved.groupName;
  for (const id of ["summary", "dist-wrap", "draw", "groups"]) $(id).hidden = false;
  $("loading").hidden = true;
  update();

  $("controls").addEventListener("change", (e) => readControl(e.target));
  for (const id of ["size", "seed"]) $(id).addEventListener("change", (e) => readControl(e.target));
  $("reroll").addEventListener("click", () => { state.seed = state.seed >= 9999 ? 1 : state.seed + 1; syncControls(); update(); });
  $("reset").addEventListener("click", () => {
    state = { ...structuredClone(DEFAULT), size: state.size, seed: state.seed };
    for (const q of document.querySelectorAll('#controls input[type="search"]')) { q.value = ""; q.dispatchEvent(new Event("input")); }
    syncControls();
    update();
  });
  $("save").addEventListener("click", saveGroup);
  addEventListener("claude:export", (e) => e.detail.setRows("#roster", drawn.map(rosterRow)));
  for (const name of VIEWS) $("tab-" + name).addEventListener("click", () => showView(name));
  $("pv-source").addEventListener("change", () => { personId = null; renderPersona(); });
  startTalk();
  startCards();
  if (saved && saved.card) { // 쓰던 카드를 되돌린다 (새 버전이 올라와 화면이 다시 열렸을 때)
    Object.assign(edit, { id: saved.card.id || null, image: saved.card.image || null });
    $("cd-title").value = saved.card.title || ""; $("cd-body").value = saved.card.body || ""; $("cd-known").value = String(saved.card.known || 0);
  }
  showView(saved && saved.view);
  window.claude?.hot?.snapshot?.(() => ({ v1: true, state, groupName: $("group-name").value, view,
    card: { id: edit.id, image: edit.image, title: $("cd-title").value, body: $("cd-body").value, known: +$("cd-known").value } }));
  connectDb().then(() => { if (db) { watchSessions(); watchCards(); } });
  window.claude?.use?.("downloads").then((d) => { downloads = d || null; refreshTalk(); });
  window.claude?.use?.("sample").then((fn) => {
    sample = fn || null;
    renderPersona();
    refreshTalk();
    if (sample) sample.limits().then((l) => { imgLimits = (l && l.images) || null; renderCards(); }, () => {});
  });
}

if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data ?? {});
