// TWS 일본 팬 패널 — 단계 이동(홈 → 1 사람 → 2 대화 → 3 정리, 설문은 1 사람 → 2 설문 → 3 결과)과 홈·사람 화면.
// 대화·정리는 talk.js, 설문은 survey.js, 자료 카드는 cards.js 에 있다. 화면 문구와 빠른 조건은 preset.js, 화면 기준은 DESIGN.md.
// 데이터(pool.json)와 저장된 기록은 모두 남이 쓴 값으로 취급한다: 화면에는 textContent 로만 넣는다.
"use strict";

const L = window.LABELS;
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("ko-KR");
/** 바뀐 때만 적는다. 같은 글을 다시 적으면 화면 낭독기가 되풀이해 읽는다. */
const setText = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
/** 저장된 시각(세계 표준시)을 이 PC의 시간 "2026-12-22 08:31" 로 적는다. */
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
const btn = (text, onclick, cls, attrs) => h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), text, onclick, ...attrs });

/** 화면 아래에 잠깐 뜨는 한마디 */
let toastTimer;
function toast(text) {
  ([...document.querySelectorAll("dialog[open], .side:popover-open")].pop() || document.body).append($("toast")); // 창이 열려 있으면 그 안에 띄워야 가려지지 않는다
  $("toast").textContent = text;
  $("toast").hidden = !text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 6000);
}

const LEVELS = ["very low", "low", "average", "high", "very high"];
const TIERS = ["학생", "중소", "중견", "대기업", "공무원", "기타(농림어업 등)"];
const BANDS = ["18-19", "20-24", "25-29", "30-35"];
const bandName = (v) => v.replace("-", "~") + "세";
const METROS = ["수도권", "간사이", "나고야·후쿠오카", "지방"];
const FRUGAL = { all: "상관없음", only: "돈에 신중한 사람만", exclude: "돈에 신중한 사람 빼기" };
// K-POP 묶음은 팬이 아니라 취미로 K-POP을 적은 사람이라, 화면에는 그렇게 적는다(데이터 값 "A_K-POP" 은 그대로).
const segName = (s) => (s === "A_K-POP" ? "K-POP 취미(댄스·감상)" : s.replace(/^[A-Z]_/, ""));

/** 이름은 한글 독음(추정)이 먼저, 원문 표기는 작게. */
const nameOf = (p) => (p && (p.yomi || p.name)) || "참가자";
const nameNodes = (p) => [h("span", { class: "nm", text: nameOf(p) }), p.yomi && h("span", { class: "kj", lang: "ja", text: p.name })];
/** 가상 얼굴 사진의 주소. 같은 사람은 늘 같은 얼굴이다. */
const faceOf = (p) => { const [key, n] = PRESET.faces[p.sex][p.age < 25 ? 0 : 1]; return `face/${key}${hash(p.uuid) % n}.webp`; };
const face = (p, size = "") => h("img", { class: ("face " + size).trim(), src: faceOf(p), alt: "", loading: "lazy", onerror: (e) => e.target.remove() });
const regionKo = (p) => L.REGION[p.region] || p.region;
const personLine = (p) => `${p.age}세 ${L.SEX[p.sex]} · ${regionKo(p)}`;
/** 즐기는 방식과 말하는 성향을 한 줄로 */
function traitLine(p) {
  const ways = Object.entries(PRESET.wayWords).filter(([f]) => p.flags.includes(f)).map(([, w]) => w);
  const talk = LEVELS.indexOf(p.e) - 2;
  return [ways.length ? ways.join("·") : segName(p.seg), talk > 0 ? "말이 많은 편" : talk < 0 ? "말수가 적은 편" : "", p.frugal ? "돈에 신중" : ""].filter(Boolean).join(" · ");
}

// '조건 더 보기' 창의 항목. key 는 조건(state)과 사람 레코드에서 같은 이름을 쓴다.
// mode: 없음 = 고른 값 중 하나와 같으면 통과 / "all" = 고른 것 전부 보유 / "any" = 하나라도 보유. quick: 첫 화면의 알약으로만 고른다.
const FIELDS = [
  { quick: true, key: "sex", label: "성별", ko: L.SEX },
  { quick: true, key: "band", label: "나이", ko: bandName },
  { quick: true, key: "metro", label: "지역" },
  { quick: true, key: "ways", src: "flags", mode: "any", label: "즐기는 방식", ko: PRESET.wayWords },
  { group: "대상", open: true, type: "core" },
  { group: "대상", type: "age" },
  { group: "덕질", key: "seg", label: "덕질 묶음", ko: segName, sortByName: true,
    note: "'K-POP 취미'는 취미에 K-POP을 적은 사람이에요(댄스 연습·감상·가라오케). 굿즈나 최애 활동을 적은 사람은 없어요. 팬 활동을 하는 사람은 '아이돌 덕질'에 있고, 어떤 아이돌인지는 원본에 적혀 있지 않아요." },
  { group: "덕질", key: "flags", label: "반드시 언급한 것", hint: "고른 것 전부 해당", ko: L.FLAG, mode: "all", options: Object.keys(L.FLAG) },
  { group: "사는 곳", key: "region", label: "도도부현", ko: L.REGION },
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
  { group: "뽑기 번호", type: "seed" },
];
const LISTS = FIELDS.filter((f) => f.key);
const label = (f, v) => (typeof f.ko === "function" ? f.ko(v) : (f.ko && f.ko[v]) || v);

const DEFAULT = {
  ...Object.fromEntries(LISTS.map((f) => [f.key, []])),
  core: true, age: [18, 35], frugal: "all", size: 6, seed: 1,
};
let state = structuredClone(DEFAULT);
let pool = [], byId = new Map(), matched = [], drawn = [];
let bigDraw = false;       // 지금 뽑힌 사람들이 설문용(수십~수백 명)인가
let db, groups = [], groupsLoaded = false, saving = false; // db: undefined = 연결 중, null = 이 화면에서는 저장할 수 없음
let downloads = null;      // 파일 내려받기 (claude.ai 안에서만 켜진다)
let sample;                // Claude 부르기. undefined = 연결 중, null = 이 화면에서는 못 씀
let translating = null, trNote = { uuid: null, text: "" }, showTr = true; // 번역이 있는 사람: true = 번역을 원문 자리에 보여 준다
const translations = new Map(); // uuid → { fandom, hobbies, persona, finance } 한국어 번역

// ── 단계 이동 ────────────────────────────────────────────────────────────────
const STEPS = { talk: [["people", "사람"], ["talk", "대화"], ["wrap", "정리"]], survey: [["people", "사람"], ["survey", "설문"], ["result", "결과"]] };
const steps = () => STEPS[flow.mode === "survey" ? "survey" : "talk"];
const blankFlow = (mode) => ({ mode, step: "home", far: 0, pick: null, off: [], set: PRESET.sets[0].id, drafts: {}, topic: "", questions: [], ai: true, session: null, qi: null, attach: null, edit: null, sv: null, scroll: {} }); // sv: 설문(survey.js), qi: 입력칸에 넣은 준비한 질문, attach: 다음 질문에 붙인 자료, edit: 펼쳐서 고치는 좌담회·설문 질문
let flow = blankFlow(null);
const stepNo = (s) => steps().findIndex(([k]) => k === s);

function go(step) {
  flow.scroll[flow.step] = window.scrollY;
  if (!talk.ctl) { talk.note = ""; $("wr-note").textContent = ""; }
  flow.step = step;
  flow.far = Math.max(flow.far, stepNo(step));
  $("toast").hidden = true;
  for (const el of document.querySelectorAll("main > .view")) el.hidden = el.id !== "view-" + step;
  if (step === "people") fitPeople();
  renderSteps();
  render();
  const y = flow.scroll[step];
  window.scrollTo(0, y != null ? y : step === "talk" && flow.session ? document.documentElement.scrollHeight : 0);
  const title = [...$("view-" + step).querySelectorAll("h1")].find((el) => el.getClientRects().length);
  if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}
/** 설문은 수십~수백 명, 대화는 몇 명이다. 다른 쪽을 하다 왔으면 인원을 맞추고, 쓰던 설문으로 왔으면 그 사람들을 다시 놓는다. */
function fitPeople() {
  const survey = flow.mode === "survey", mine = survey && !flow.sv.started && flow.sv.people;
  if (mine && mine.length && mine.join() !== drawn.map((p) => p.uuid).join()) { state = { ...structuredClone(DEFAULT), size: mine.length, seed: state.seed }; update(mine); } // 다른 곳에서 켠 조건은 이 사람들과 상관없다
  else if (survey !== bigDraw || (!survey && state.size > 8 && !(flow.mode === "fgd" && state.list))) { state.size = survey ? SV.size : DEFAULT.size; update(); }
  bigDraw = survey;
}
const RENDER = { home: () => renderHome(), people: () => renderPeople(), talk: () => renderTalk(), wrap: () => renderWrap(), survey: () => renderSurvey(), result: () => renderResult() };
const render = () => RENDER[flow.step]();
/** 저장소나 연결 상태가 바뀌었을 때. 답을 받는 중이거나 글을 쓰는 중인 자리는 건드리지 않는다. */
function refresh() {
  if (!pool.length || talk.ctl) return;
  flow.step === "talk" ? renderComposer() : flow.step === "result" ? paintResult() : render(); // 대화 기록까지 다시 그리면 펼쳐 둔 것이 접히고 읽던 자리를 잃는다
  refreshSheet();
}

function renderSteps() {
  const at = stepNo(flow.step);
  $("steps").replaceChildren(...(at < 0 ? [] : [
    h("button", { type: "button", class: "step home", text: "홈", onclick: () => go("home") }),
    at > 0 && h("button", { type: "button", class: "step back", text: "이전 단계", onclick: () => go(steps()[at - 1][0]) }),
    ...steps().map(([k, name], i) => h("button", { type: "button", class: "step" + (i < at ? " done" : ""), disabled: i > flow.far && i !== at, "aria-current": i === at ? "step" : null, onclick: () => i !== at && go(k) },
      h("span", { class: "of", text: `${i + 1}/${steps().length} ` }), h("span", { class: "no", text: i < at ? "✓ " : `${i + 1} ` }), name))].filter(Boolean)));
}

/** 새로 시작: 홈의 큰 버튼 셋 */
function begin(mode, pick) {
  if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
  leaveSession();
  flow = blankFlow(mode);
  loadSet(flow.set);
  $("tk-input").value = "";
  if (pick) { flow.pick = pick.uuid; return openTalk(); }
  if (mode === "survey") { flow.sv = blankSurvey(); hall.state = null; } // 앞 설문에서 켜 보기만 한 이름은 남기지 않는다
  go("people");
}

// ── 옆 창 ────────────────────────────────────────────────────────────────────
let sheetFn = null;
/** 내용은 만드는 함수로 받는다: 번역처럼 나중에 바뀌는 것이 있으면 같은 함수로 다시 그린다. */
function openSheet(title, make) {
  sheetFn = make;
  $("sheet-title").replaceChildren(...[].concat(title));
  $("sheet-body").replaceChildren(...make().filter(Boolean));
  if (!$("sheet").open) $("sheet").showModal();
  $("sheet-body").scrollTop = 0;
}
function refreshSheet() {
  if ($("sheet").open && sheetFn) { const y = $("sheet-body").scrollTop; $("sheet-body").replaceChildren(...sheetFn().filter(Boolean)); $("sheet-body").scrollTop = y; }
}

// ── 홈 ───────────────────────────────────────────────────────────────────────
function renderHome() {
  const list = pastList();
  const drafts = [flow.mode && !flow.session && !(flow.sv && flow.sv.started) && flow.far >= 1 && [flow, () => go(steps()[1][0]), () => { flow = blankFlow(null); }], talk.draft && [talk.draft.flow, openDraft, () => { talk.draft = null; }]].filter((d) => d && seatsOf(d[0]).length); // 시작하지 않고 홈에 온 질문, 그 전에 두고 온 질문
  $("resume").hidden = !list.length && !drafts.length;
  $("resume-list").replaceChildren(...drafts.map(([f, open, drop]) => h("li", {}, h("button", { type: "button", class: "row", onclick: open },
    h("span", { class: "row-text" }, h("span", { class: "nm", text: "쓰던 질문으로 돌아가기" }), h("span", { class: "row-meta", text: `${f.mode === "survey" ? `설문 ${seatsOf(f).length}명` : f.mode === "fgd" ? `좌담회 ${seatsOf(f).length}명` : `${nameOf(seatsOf(f)[0])} 님과 1:1`} · 아직 시작 전` })), h("span", { class: "go", "aria-hidden": "true", text: "→" })), deleteButton(() => afterErase(drop), "쓰던 질문"))), ...list.slice(0, 5).map(pastRow));
  $("resume-all").hidden = list.length <= 5;
  $("resume-all").textContent = `지난 기록 ${list.length}개 모두 보기`;
}
/** 지난 대화와 설문을 새것부터 */
const pastList = () => [...sessionList(), ...surveyList()].sort((a, b) => String(b.updated || b.created).localeCompare(String(a.updated || a.created)));
function pastRow(doc) {
  const li = doc.started ? surveyRow(doc) : sessionRow(doc);
  li.append(deleteButton(() => erasePast(doc), [...li.querySelectorAll(".nm, .row-meta")].map((x) => x.textContent).join(", ")));
  return li;
}
/** 지난 대화나 설문을 저장소에서 지운다. 줄은 바로 없애고, 막히면 되돌린다. 지금 열려 있던 것이면 화면에서도 놓는다. */
async function erasePast(doc) {
  const isOpen = () => [flow.session, flow.sv].some((s) => s && s.id === doc.id);
  if (db === undefined && !doc.local) throw { say: "저장소에 연결하는 중이에요. 잠시 뒤 다시 눌러 주세요." };
  if (isOpen() && talk.ctl) throw { say: "답을 받는 중이에요. 멈춘 뒤에 지워 주세요." };
  afterErase(() => gone.add(doc.id));
  try { await (doc.started ? eraseSurvey(doc) : eraseSession(doc)); } catch (e) {
    gone.delete(doc.id);
    saveHeld(); // 지우는 동안 쓰지 못한 답
    if (flow.step === "home") afterErase();
    throw e;
  }
  if (isOpen()) { flow = blankFlow(null); $("tk-input").value = ""; } // 지우는 사이에 다른 것을 시작했으면 그대로 둔다
}
/** 줄을 없애고 다시 그린 뒤, 초점을 그 자리에 온 줄로 옮긴다(누르던 버튼은 사라진다). */
function afterErase(drop = () => {}) {
  const li = document.activeElement.closest(".rows > li"), at = li ? [...li.parentNode.children].indexOf(li) : 0;
  drop();
  renderHome();
  refreshSheet();
  const open = $("sheet").open, rows = (open ? $("sheet-body") : $("resume-list")).querySelectorAll(".row");
  (rows[Math.min(at, rows.length - 1)] || (open ? $("sheet").querySelector("[data-close]") : $("go-one"))).focus();
}
function sessionRow(doc) {
  const last = (doc.turns || []).filter((t) => t.kind === "say").pop();
  return h("li", {}, h("button", { type: "button", class: "row", onclick: () => { $("sheet").close(); openSession(doc); } },
    h("span", { class: "row-text" }, h("span", { class: "nm", text: sessionTitle(doc) }),
      h("span", { class: "row-meta", text: `${sessionStatus(doc)} · ${stamp(doc.updated || doc.created)}` }),
      last && h("span", { class: "row-meta", text: `“${String(last.ko || last.ja).slice(0, 44)}${String(last.ko || last.ja).length > 44 ? "…" : ""}”` })),
    h("span", { class: "go", "aria-hidden": "true", text: "→" })));
}

// ── 좁히기 ──────────────────────────────────────────────────────────────────
const isCore = (p) => PRESET.coreFlags.some((f) => p.flags.includes(f));
function matches(p, s) {
  if (s.core && !isCore(p)) return false;
  if (p.age < s.age[0] || p.age > s.age[1]) return false;
  if (s.frugal === "only" && !p.frugal) return false;
  if (s.frugal === "exclude" && p.frugal) return false;
  for (const f of LISTS) {
    const sel = s[f.key];
    if (!sel.length) continue;
    const v = p[f.src || f.key];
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
  const order = people.map((p) => [hash(p.uuid + ":" + seed), p]).sort((a, b) => a[0] - b[0]);
  if (size > 8) return order.slice(0, size).map(([, p]) => p); // 설문은 순서 그대로 뽑는다. 얼굴로 가르면 얼굴 장수가 많은 나이대가 더 뽑힌다
  const seen = new Set(), first = [], rest = []; // 얼굴이 겹치는 사람은 뒤로 미룬다
  for (const [, p] of order) (seen.has(faceOf(p)) ? rest : (seen.add(faceOf(p)), first)).push(p);
  return [...first, ...rest].slice(0, size);
}

/** 조건을 사람이 읽는 말로. extra: 첫 화면의 알약에 보이지 않는 것만 */
function describe(s, extra) {
  const parts = [];
  if (!s.core && !extra) parts.push("그 밖의 최애 활동 포함");
  for (const f of LISTS) {
    const sel = s[f.key] || [];
    if (!sel.length || (extra && f.quick)) continue;
    const names = sel.map((v) => label(f, v));
    parts.push((f.group === "성격" ? f.label.split(" ")[0] + " " : "") + (names.length > 3 ? `${names.slice(0, 3).join("·")} 외 ${names.length - 3}` : names.join("·")));
  }
  if (s.age[0] !== 18 || s.age[1] !== 35) parts.push(`${s.age[0]}~${s.age[1]}세`);
  if (s.frugal !== "all") parts.push(FRUGAL[s.frugal]);
  return parts;
}

// ── 1 사람: 알약과 명단 ────────────────────────────────────────────────────────
function buildQuick() {
  $("quick").replaceChildren(...PRESET.quick.map((q) => h("fieldset", { class: "quick-row" }, h("legend", { text: q.label }),
    h("div", { class: "chips" }, q.chips.map(([text, values]) => h("button", { type: "button", class: "chip", text, "data-key": q.key, "data-values": values.join("|"),
      onclick: () => {
        const on = values.every((v) => state[q.key].includes(v));
        state[q.key] = on ? state[q.key].filter((v) => !values.includes(v)) : [...new Set([...state[q.key], ...values])];
        update();
      } }))))));
}

/** 지금 자리에 앉는 사람들. 대화가 이미 열려 있으면 그 대화의 사람들, keep 은 같은 사람들과 새로 시작할 때. */
const seatsOf = (f) => (f.session ? hereOf(f.session) : f.mode === "survey" ? (f.sv ? hereOf(f.sv) : []) : f.mode === "1on1" ? [byId.get(f.pick)].filter(Boolean) : f.keep ? f.keep.map((u) => byId.get(u)).filter(Boolean) : drawn.filter((p) => !f.off.includes(p.uuid)));
const seats = () => seatsOf(flow);

/** list: 불러온 명단의 사람들. 뽑는 방법이 바뀌어도 저장한 사람 그대로 나오고, 조건을 바꾸면 새로 뽑는다. */
function update(list) {
  matched = pool.filter((p) => matches(p, state));
  state.list = list && list.length && list.every((u) => byId.has(u)) ? list : null;
  drawn = state.list ? list.map((u) => byId.get(u)) : draw(matched, state.size, state.seed);
  flow.off = flow.off.filter((u) => drawn.some((p) => p.uuid === u));
  syncControls();
  if (flow.step === "people") renderPeople();
}

function renderPeople() {
  const fgd = flow.mode === "fgd", survey = flow.mode === "survey", s = survey ? flow.sv : flow.session;
  $("pp-title").textContent = survey ? "어떤 팬들에게 물어볼까요?" : "어떤 팬과 이야기할까요?";
  for (const c of $("quick").querySelectorAll(".chip")) c.setAttribute("aria-pressed", String(c.dataset.values.split("|").every((v) => state[c.dataset.key].includes(v))));
  const here = drawn.filter((p) => !flow.off.includes(p.uuid));
  $("pp-count").textContent = survey && state.list ? `골라 둔 ${drawn.length}명이에요.` : !matched.length ? "조건에 맞는 사람이 없어요." : fgd || survey ? `${survey && quickWords(state) ? quickWords(state) + " " : ""}${fmt(matched.length)}명 중 ${drawn.length}명을 뽑았어요.` : `${fmt(matched.length)}명 중 ${drawn.length}명이에요. 이야기할 사람을 누르세요.`;
  $("pp-size-wrap").hidden = !fgd && !survey;
  $("pp-size").replaceChildren(...[...new Set([...(survey ? SV.sizes : [4, 5, 6, 7, 8]), state.size])].sort((a, b) => a - b).map((n) => h("option", { value: String(n), text: `${n}명` })));
  $("pp-size").value = String(state.size);
  $("reroll").hidden = !matched.length;

  const open = $("pp-open"), talking = s && (survey ? s.started : s.turns.length);
  open.hidden = !talking;
  if (talking && survey) open.replaceChildren(h("span", { text: `'${svTitle(s)}' 설문은 그대로 남아 있어요. 여기서 사람을 고르면 같은 질문으로 새 설문을 만들어요.` }), btn("결과로 돌아가기", () => go("result")));
  else if (talking) open.replaceChildren(h("span", { text: `'${sessionTitle(s)}' 대화는 그대로 남아 있어요. 여기서 사람을 고르면 새 대화가 시작돼요.` }), btn("대화로 돌아가기", () => go("talk")));

  const extra = describe(state, true), note = $("pp-note"), noFrugal = fgd && here.length >= 4 && !here.some((p) => p.frugal);
  const few = fgd && matched.length < 4;
  const clear = () => { state = { ...structuredClone(DEFAULT), size: state.size, seed: state.seed }; update(); };
  const notes = !matched.length || few ? [h("span", { text: matched.length ? `조건에 맞는 사람이 ${matched.length}명뿐이에요. 좌담회는 4명부터 할 수 있어요.` : "조건을 줄이면 사람이 나와요." }), btn("조건 모두 지우기", clear)]
    : noFrugal ? [h("span", { text: "돈에 신중한 사람이 한 명도 없어요. 모두 쉽게 지갑을 여는 자리가 되면 반대 의견이 덜 나올 수 있어요." }), matched.some((p) => p.frugal) && btn("섞어서 다시 뽑기", mixIn)]
      : extra.length ? [h("span", { text: `더 건 조건: ${extra.join(", ")}` }), btn("이 조건 지우기", () => { const q = Object.fromEntries(FIELDS.filter((f) => f.quick).map((f) => [f.key, state[f.key]])); hall.state = state = { ...structuredClone(DEFAULT), size: state.size, seed: state.seed, ...q }; update(); })] : [];
  note.hidden = !notes.length;
  note.classList.toggle("plain", !noFrugal || few);
  note.replaceChildren(...notes.filter(Boolean));

  $("quick").hidden = survey; // 설문은 객석의 이름을 눌러 고른다(hall.js)
  if (survey !== ($("pp-title").parentNode === $("pp-line"))) survey ? $("pp-line").prepend($("pp-title")) : $("quick").before($("pp-title")); // 설문은 제목과 인원을 한 줄에 두어 낮은 창에서도 객석이 다 보이게
  $("pp-mix").hidden = !survey;
  $("pp-all").hidden = $("hall-apply").hidden = true; // 설문이면 renderHall 이 보인다
  $("roster").hidden = survey;
  if (survey) {
    $("pp-bar").hidden = false;
    renderHall(); // 아래 줄의 글과 버튼까지 적는다
    $("pp-next").disabled = !drawn.length;
    return;
  }
  $("roster").replaceChildren(...drawn.map((p) => {
    const off = flow.off.includes(p.uuid);
    const text = h("span", { class: "row-text" }, h("span", {}, nameNodes(p)), h("span", { class: "row-meta", text: personLine(p) }), h("span", { class: "row-meta", text: traitLine(p) }));
    return h("li", {}, fgd
      ? h("label", { class: "row" + (off ? " off" : "") }, h("input", { type: "checkbox", id: "seat-" + p.uuid, checked: !off, onchange: () => { flow.off = off ? flow.off.filter((u) => u !== p.uuid) : [...flow.off, p.uuid]; renderPeople(); $("seat-" + p.uuid).focus(); } }), face(p), text)
      : h("button", { type: "button", class: "row", onclick: () => choose(p) }, face(p), text, h("span", { class: "go", "aria-hidden": "true", text: "→" })),
      btn("자세히", () => openPerson(p), "", { "aria-label": `${nameOf(p)} 자세히 보기` }));
  }));

  $("pp-bar").hidden = !fgd;
  const ok = here.length >= 4 && here.length <= 8;
  setText("pp-foot", ok ? "빼고 싶은 사람은 체크를 끄세요." : `좌담회는 4~8명으로 해요. 지금은 ${here.length}명이에요.`);
  $("pp-next").textContent = `이 ${here.length}명으로 계속`;
  $("pp-next").disabled = !ok;
}

/** 설문에 뽑힌 사람들. 한 사람의 정보는 분포와 한 화면에 섞지 않는다. */
function openDrawn() {
  openSheet(`뽑힌 ${drawn.length}명`, () => [h("ul", { class: "rows" }, drawn.map((p) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => openPerson(p, openDrawn) },
    face(p), h("span", { class: "row-text" }, h("span", {}, nameNodes(p)), h("span", { class: "row-meta", text: personLine(p) }), h("span", { class: "row-meta", text: traitLine(p) })), h("span", { class: "go", "aria-hidden": "true", text: "→" })))))]);
}

/** 돈에 신중한 사람이 한 명 이상 들어올 때까지 번호를 넘긴다 */
function mixIn() {
  for (let i = 0; i < 500; i++) {
    state.seed = state.seed >= 9999 ? 1 : state.seed + 1;
    if (draw(matched, state.size, state.seed).some((p) => p.frugal)) break;
  }
  update();
}

/** 1:1에서 사람을 골랐다. 같은 사람과의 대화가 열려 있으면 이어 간다. */
function choose(p) {
  if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
  if (!(flow.session && flow.session.people[0] === p.uuid)) dropSession();
  flow.pick = p.uuid;
  $("sheet").close();
  openTalk();
}

// ── 조건 더 보기 ───────────────────────────────────────────────────────────────
function countValues(f) {
  const counts = new Map();
  for (const p of pool) for (const v of [].concat(p[f.key])) counts.set(v, (counts.get(v) || 0) + 1);
  return counts;
}

function buildControls() {
  const bodies = new Map();
  for (const f of FIELDS) {
    if (f.quick) continue;
    if (!bodies.has(f.group)) {
      const body = h("div", { class: "group-body" });
      $("controls").append(h("details", { class: "group", open: !!f.open, "data-group": f.group }, h("summary", {}, f.group, h("span", { class: "badge", hidden: true })), body));
      bodies.set(f.group, body);
    }
    bodies.get(f.group).append(buildField(f));
  }
}

function buildField(f) {
  const num = (id, min, max, name) => h("input", { type: "number", id, min, max, step: 1, inputmode: "numeric", "aria-label": name });
  if (f.type === "core") return h("label", { class: "check" }, h("input", { type: "checkbox", id: "core" }), `${PRESET.coreLabel} (${fmt(pool.filter(isCore).length)}명)`);
  if (f.type === "age") return h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "나이를 정확히" }), h("div", { class: "range" }, num("age-lo", 18, 35, "최소 나이"), "~", num("age-hi", 18, 35, "최대 나이"), "세"));
  if (f.type === "seed") return h("div", { class: "ctl" }, h("p", { class: "caption", text: "같은 조건과 번호면 언제나 같은 사람이 나와요." }), h("div", { class: "range" }, num("seed", 1, 9999, "뽑기 번호")));
  if (f.type === "frugal") {
    return h("fieldset", { class: "ctl" }, h("legend", {}, "지출 성향", h("span", { class: "caption", text: "절약·저축을 언급한 사람을 '돈에 신중'으로 봐요" })),
      h("div", { class: "opts" }, Object.entries(FRUGAL).map(([v, text]) => h("label", { class: "opt" }, h("input", { type: "radio", name: "frugal", id: "frugal-" + v, value: v }), h("span", { class: "t", text })))));
  }
  const counts = countValues(f);
  const options = f.options || [...counts.keys()].sort((a, b) => (f.sortByName ? a.localeCompare(b) : counts.get(b) - counts.get(a) || a.localeCompare(b)));
  const list = h("div", { class: "opts" + (options.length > 14 ? " list" : "") }, options.map((v, i) =>
    h("label", { class: "opt", "data-text": (label(f, v) + " " + v).toLowerCase() },
      h("input", { type: "checkbox", id: `c-${f.key}-${i}`, "data-key": f.key, value: v }),
      h("span", { class: "t" }, h("span", { text: label(f, v) }), h("span", { class: "c", text: fmt(counts.get(v) || 0) })))));
  const search = options.length > 14 && h("input", {
    type: "search", id: "q-" + f.key, placeholder: `${options.length}개 중 찾기`, "aria-label": f.label + " 찾기",
    oninput: (e) => { const q = e.target.value.trim().toLowerCase(); for (const o of list.children) o.hidden = !!q && !o.dataset.text.includes(q); },
  });
  return h("fieldset", { class: "ctl" }, h("legend", {}, f.label, f.hint && h("span", { class: "caption", text: f.hint })), search, list, f.note && h("p", { class: "caption", text: f.note }));
}

/** 조건(state) → 창의 표시 */
function syncControls() {
  for (const el of $("controls").querySelectorAll("input[data-key]")) el.checked = state[el.dataset.key].includes(el.value);
  $("core").checked = state.core;
  $("age-lo").value = state.age[0];
  $("age-hi").value = state.age[1];
  $("frugal-" + state.frugal).checked = true;
  $("seed").value = state.seed;
  for (const d of $("controls").querySelectorAll("details")) {
    const n = FIELDS.filter((f) => f.group === d.dataset.group).reduce((sum, f) => sum + (f.key ? state[f.key].length
      : f.type === "age" ? +(state.age[0] !== 18 || state.age[1] !== 35) : f.type === "frugal" ? +(state.frugal !== "all") : f.type === "core" ? +!state.core : 0), 0);
    const badge = d.querySelector(".badge");
    badge.hidden = !n;
    badge.textContent = n;
  }
  $("more-done").textContent = matched.length ? `${fmt(matched.length)}명 보기` : "맞는 사람이 없어요. 닫기";
  renderDist();
}

const clamp = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback);

function readControl(el) {
  if (el.dataset.key) {
    const sel = state[el.dataset.key];
    if (el.checked) sel.push(el.value); else sel.splice(sel.indexOf(el.value), 1);
    if (el.dataset.key === "seg" && el.checked && el.value.startsWith("C_")) state.core = false; // 이 묶음은 기본 대상 밖에 있다
  } else if (el.id === "core") state.core = el.checked;
  else if (el.id === "age-lo" || el.id === "age-hi") {
    const lo = clamp($("age-lo").valueAsNumber, 18, 35, 18), hi = clamp($("age-hi").valueAsNumber, 18, 35, 35);
    state.age = [Math.min(lo, hi), Math.max(lo, hi)];
  } else if (el.name === "frugal") state.frugal = el.value;
  else if (el.id === "seed") state.seed = clamp(el.valueAsNumber, 1, 9999, DEFAULT.seed);
  else return;
  update();
}

const CHARTS = [
  { key: "seg", title: "덕질 묶음", ko: segName },
  { key: "sex", title: "성별", ko: (v) => L.SEX[v] },
  { key: "band", title: "나이대", order: BANDS, ko: bandName },
  { key: "metro", title: "지역", order: METROS },
  { key: "tier", title: "직업 규모", order: TIERS },
];
// 설문에 답할 사람들의 구성(Word 문서의 표). 즐기는 방식은 한 사람이 여러 개일 수 있다
const SURVEY_CHARTS = [...CHARTS.slice(1, 4), { key: "flags", title: "즐기는 방식 (겹칠 수 있음)", order: Object.keys(PRESET.wayWords), ko: (v) => PRESET.wayWords[v] }];
const renderDist = () => $("dist").replaceChildren(...distOf(matched, CHARTS));
/** 항목의 값마다 몇 명인지 */
function countBy(people, c) {
  const counts = new Map((c.order || [...new Set(pool.map((p) => p[c.key]))].sort()).map((v) => [v, 0]));
  for (const p of people) for (const v of [].concat(p[c.key])) if (counts.has(v)) counts.set(v, counts.get(v) + 1);
  return counts;
}
function distOf(people, charts) {
  return charts.map((c) => {
    const counts = countBy(people, c), max = Math.max(1, ...counts.values());
    return h("div", { class: "chart" }, h("h3", { text: c.title }), h("dl", { class: "bars" }, [...counts.keys()].flatMap((v) => {
      const n = counts.get(v), name = c.ko ? c.ko(v) : v, bar = h("div", { class: "bar-fill" });
      bar.style.width = (n / max) * 100 + "%";
      return [h("dt", { class: n ? null : "zero", text: name }), h("dd", { title: `${name}: ${fmt(n)}명 (${people.length ? Math.round((n / people.length) * 100) : 0}%)` }, n ? bar : null), h("dd", { class: "val" + (n ? "" : " zero"), text: fmt(n) })];
    })));
  });
}

/** 직업을 한국어로: 업종 · (규모) · 경영 (현재 퇴사 상태) */
function jobKo(p, withTier) {
  const parts = [L.INDUSTRY[p.industry] || p.industry];
  if (withTier && ["중소", "중견", "대기업"].includes(p.tier)) parts.push(p.tier);
  if (p.exec) parts.push("경영");
  return parts.join(" · ") + (p.left_job ? " (현재 퇴사 상태)" : "");
}
const regionText = (p) => `${regionKo(p)} · ${p.metro}`;
const rosterRow = (p, i) => ({
  "좌석": String(i + 1).padStart(2, "0"), "이름": p.name, "이름(한글 독음)": p.yomi || "", "성별": L.SEX[p.sex], "나이": String(p.age), "지역": regionText(p),
  "직업": jobKo(p), "규모": p.tier, "덕질 묶음": segName(p.seg), "지출": p.frugal ? "신중" : "", "외향성": L.LEVEL[p.e],
  "가치관 태그": p.aspects.map((a) => L.ASPECT[a] || a).join(", "), "취미(원문)": p.hobbies, "한 줄 소개(원문)": p.persona,
});

// ── 사람 자세히 (옆 창) ─────────────────────────────────────────────────────────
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
    .map((t) => h("li", {}, h("b", { text: `${t.name} ${L.LEVEL[t.level]}` }), h("span", { text: t.d < 0 ? t.low : t.high })));
}

/** 어느 화면에서든 이름을 누르면 열린다. back: 목록에서 들어왔을 때 돌아갈 곳 */
function openPerson(p, back) {
  openSheet(nameNodes(p), () => {
    const tr = translations.get(p.uuid), ko = !!tr && showTr, tips = interviewTips(p);
    const own = (key, text) => (ko && tr[key] ? h("p", { text: tr[key] }) : h("p", { lang: "ja", text }));
    const fact = (k, ...v) => [h("dt", { text: k }), h("dd", {}, ...v)];
    const picking = flow.step === "people" && flow.mode === "1on1";
    return [
      back && btn("앞으로 돌아가기", back, "", { style: "align-self:flex-start" }),
      h("section", { class: "sec" },
        h("div", { class: "face-line" }, face(p, "big"), h("p", { class: "caption", text: "AI가 만든 가상 얼굴이에요. 실제 사람이 아니에요." })),
        h("div", { class: "pills" }, p.flags.map((f) => h("span", { class: "pill", text: L.FLAG[f] })), p.frugal && h("span", { class: "pill care", text: "돈에 신중" })),
        h("div", { class: "actions" }, picking && btn("이 사람과 이야기하기", () => choose(p), "primary"),
          tr ? btn(ko ? "일본어 원문 보기" : "한국어 번역 보기", () => { showTr = !showTr; refreshSheet(); })
            : sample && btn(translating === p.uuid ? "번역하는 중…" : "아래 글을 한국어로 · Claude 1회", () => translate(p), picking ? "" : "primary", { disabled: !!translating })),
        trNote.uuid === p.uuid && trNote.text && h("p", { class: "caption", role: "status", text: trNote.text }),
        h("h3", { text: "덕질" }),
        p.fandom.length ? own("fandom", p.fandom.join("\n")) : h("p", { class: "caption", text: "가치관 태그에 '최애 활동'만 있고, 글에는 구체적인 내용이 없어요." }),
        ...(hobbyRest(p) ? [h("h3", { text: "그 밖의 취미" }), own("hobbies", hobbyRest(p))] : [])),
      h("section", { class: "sec" }, h("h3", { text: "생활" }), own("persona", p.persona),
        h("dl", { class: "facts" }, fact("나이·지역", `${personLine(p)} (${p.metro})`), fact("직업", jobKo(p, true)), fact("가족·학력", `${L.MARITAL[p.marital] || p.marital} · ${L.EDU[p.edu] || p.edu}`),
          fact("가치관", p.aspects.length ? p.aspects.map((a) => L.ASPECT[a] || a).join(", ") : "태그 없음"), flow.mode !== "survey" && fact(`${PRESET.subject}를 아는 정도`, awareField(p)))), // 설문은 아는 정도를 모두에게 같게 준다
      h("section", { class: "sec" }, h("h3", { text: "성격" }), radar(p), h("h3", { text: "이렇게 물으면 좋아요" }),
        h("ul", { class: "tips" }, tips.length ? tips : h("li", {}, h("span", { text: "두드러진 항목이 없어요. 가벼운 덕질 이야기에서 구체적인 경험, 아쉬운 점 순서로 물어보세요." })))),
      h("details", { class: "group" }, h("summary", { text: "돈에 대한 글" }), h("div", { class: "group-body" }, own("finance", p.finance), h("p", { class: "caption", text: "회사 예산 이야기가 섞여 있을 수 있어요." }))),
    ];
  });
}

// ── 원문 번역 (버튼을 눌렀을 때만, 화면을 연 사람의 사용량으로) ─────────────────────────
const TR_KEYS = ["fandom", "hobbies", "persona", "finance"];
/** 덕질 문장은 취미 글에서 뽑은 것이 많다. 같은 문장이 두 번 보이지 않게 취미에서는 뺀다. */
const hobbyRest = (p) => p.fandom.reduce((t, s) => t.replace(s, ""), p.hobbies || "").trim();
const trSource = (p, k) => (k === "fandom" ? p.fandom.join(" ") : k === "hobbies" ? hobbyRest(p) : p[k]);
const TR_PROMPT = `아래 JSON 의 일본어 글을 자연스러운 한국어로 번역해 주세요.
- 뜻을 더하거나 빼지 않습니다. 사람 이름은 원문 표기(한자·가나) 그대로 둡니다.
- 받은 것과 같은 키를 가진 JSON 객체 하나만 답합니다. 다른 말은 쓰지 않습니다.

`;
async function translate(p) {
  if (!sample || translating) return;
  translating = p.uuid;
  trNote = { uuid: p.uuid, text: "" };
  refreshSheet();
  try {
    const keys = TR_KEYS.filter((k) => trSource(p, k));
    const out = await sample.json(TR_PROMPT + JSON.stringify(Object.fromEntries(keys.map((k) => [k, trSource(p, k)]))), { model: "claude-sonnet-5-5", modelTier: "default", effort: "low" });
    if (!out || !keys.every((k) => typeof out[k] === "string" && out[k].trim())) throw { code: "invalid_json" };
    translations.set(p.uuid, Object.fromEntries(keys.map((k) => [k, out[k]])));
    showTr = true;
    if (db) db.doc("tr/" + p.uuid).set(translations.get(p.uuid)).catch(() => {}); // 저장에 실패해도 이 화면에서는 보인다
  } catch (e) { trNote.text = errorText(e); }
  translating = null;
  refreshSheet();
}

// ── 명단 저장 ─────────────────────────────────────────────────────────────────
function renderSaveState(message) {
  $("save").disabled = !db || saving;
  if (message != null) $("save-note").textContent = message;
}

/** 한 번 더 눌러야 지운다. name: 목록에서 무엇을 지우는 버튼인지 화면 낭독기가 읽을 이름 */
function deleteButton(act, name) {
  const say = (text) => { del.textContent = text; if (name) del.setAttribute("aria-label", `${name} ${text}`); };
  const del = btn("삭제", async () => {
    if (del.dataset.armed) {
      del.disabled = true;
      try { await act(); } catch (e) { del.disabled = false; toast((e && e.say) || (e && e.code === "invalid_argument" ? "지울 수 없어요. 이 화면을 만든 사람과 편집할 수 있는 사람만 지울 수 있어요." : "삭제하지 못했어요. 잠시 뒤 다시 눌러 주세요.")); }
      return;
    }
    del.dataset.armed = "1";
    say("정말 삭제");
    setTimeout(del.calm, 4000);
  });
  del.calm = () => { delete del.dataset.armed; say("삭제"); };
  if (name) { del.classList.add("quiet"); say("삭제"); }
  return del;
}

function renderGroups() {
  $("group-list").replaceChildren(...groups.map((g) => {
    const members = Array.isArray(g.members) ? g.members : [], conds = g.filter ? describe({ ...DEFAULT, core: false, ...g.filter }) : [];
    return h("li", {}, h("button", { type: "button", class: "row", onclick: () => loadGroup(g) }, h("span", { class: "row-text" }, h("span", { class: "nm", text: String(g.name || "(이름 없음)") }),
      h("span", { class: "row-meta", text: [`${members.length}명`, ...conds, stamp(g.created)].join(" · ") }))), deleteButton(() => db.doc("groups/" + g.id).delete()));
  }));
}

function loadGroup(g) {
  const { noMismatch, ...filter } = g.filter || {}; // 예전 버전이 저장한 '품질' 조건은 버린다
  // 예전 명단은 기본 대상 조건이 없던 때 뽑은 것이라 core 를 끈다
  state = { ...structuredClone(DEFAULT), core: false, ...structuredClone(filter), seed: g.seed || 1, size: (g.uuids || []).length || DEFAULT.size };
  flow.off = [];
  update(g.uuids);
  const same = drawn.length === (g.uuids || []).length && drawn.every((p, i) => p.uuid === g.uuids[i]);
  $("more").close();
  toast(same ? `'${g.name}' 명단을 불러왔어요.` : `'${g.name}'의 조건을 불러왔어요. 자료가 바뀌어 사람은 저장할 때와 달라요.`);
}

async function saveGroup() {
  const name = $("group-name").value.trim();
  if (!name) return renderSaveState("명단 이름을 적어 주세요.");
  if (!drawn.length) return renderSaveState("뽑힌 사람이 없어요. 조건을 줄여 주세요.");
  if (!groupsLoaded) return renderSaveState("저장된 명단을 아직 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  if (groups.some((g) => g.name === name)) return renderSaveState(`'${name}' 이름이 이미 있어요. 다른 이름을 써 주세요.`);
  const { size, seed, list, ...filter } = state;
  saving = true;
  renderSaveState("저장하는 중이에요.");
  try {
    await db.collection("groups").add({
      name, created: new Date().toISOString(), pool: PRESET.poolId, filter: structuredClone(filter), seed, uuids: drawn.map((p) => p.uuid),
      members: drawn.map((p) => ({ uuid: p.uuid, name: p.name, sex: p.sex, age: p.age, region: p.region, job: p.job, seg: p.seg, frugal: p.frugal })),
    });
    $("group-name").value = "";
    saving = false;
    renderSaveState(`'${name}' 명단을 저장했어요 (${drawn.length}명).`);
  } catch (e) {
    saving = false;
    renderSaveState(e && e.code === "invalid_argument" ? "이 화면에서는 저장할 권한이 없어요." : "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  }
}

async function connectDb() {
  db = (await window.claude?.use?.("db")) || null;
  if (!db) { cardsLoaded = true; refresh(); saveHeld(); return renderSaveState("이 화면에서는 저장할 수 없어요. claude.ai에 로그인한 상태로 열어 주세요."); }
  renderSaveState("");
  db.collection("groups").orderBy("created", "desc").onSnapshot((snap) => {
    groups = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    if (!snap.metadata.fromCache) groupsLoaded = true;
    renderGroups();
  }, () => { groupsLoaded = false; renderSaveState("저장된 명단을 불러오지 못했어요. 화면을 다시 열어 주세요."); });
  // ponytail: 번역한 사람 것을 모두 받는다(한 명에 2KB쯤). 수백 명을 넘으면 사람 창을 열 때 한 건씩 읽는다.
  db.collection("tr").onSnapshot((snap) => { for (const d of snap.docs) translations.set(d.id, d.data()); }, () => {});
  watchSessions();
  watchSurveys();
  watchCards();
  refresh();
  saveHeld();
}

// ── 시작 ────────────────────────────────────────────────────────────────────
async function start(saved) {
  if (saved && saved.v1) saved = null; // 구버전의 화면 상태는 받지 않는다
  try {
    const res = await fetch("pool.json");
    if (!res.ok) throw new Error(res.status);
    pool = await res.json();
  } catch (e) {
    $("loading").textContent = "자료를 불러오지 못했어요. 화면을 새로 고쳐 주세요.";
    return;
  }
  byId = new Map(pool.map((p) => [p.uuid, p]));
  if (saved && saved.state) state = { ...structuredClone(DEFAULT), ...saved.state };
  if (saved && saved.flow) flow = { ...blankFlow(null), ...saved.flow, step: saved.flow.step === "ask" ? "talk" : saved.flow.step || "home" }; // ask: 질문 단계가 따로 있던 때의 상태
  settle(); // 첫 답을 받는 도중에 다시 열렸으면 시작 전으로
  buildQuick();
  buildHall();
  buildControls();
  update(state.list);
  bigDraw = flow.mode === "survey";
  $("loading").hidden = true;

  $("home-link").addEventListener("click", () => go("home"));
  $("go-one").addEventListener("click", () => begin("1on1"));
  $("go-group").addEventListener("click", () => begin("fgd"));
  $("go-survey").addEventListener("click", () => begin("survey"));
  $("resume-all").addEventListener("click", () => openSheet("지난 기록", () => [pastList().length ? h("ul", { class: "rows" }, pastList().map(pastRow)) : h("p", { text: "지난 기록이 없어요." })]));
  $("pp-size").addEventListener("change", (e) => { state.size = +e.target.value; update(); });
  $("reroll").addEventListener("click", () => { state.seed = state.seed >= 9999 ? 1 : state.seed + 1; flow.off = []; update(); });
  $("pp-all").addEventListener("click", (e) => { if (e.detail < 2) openDrawn(); }); // 같은 자리의 "이런 사람만 뽑기"를 두 번 누른 것은 받지 않는다
  $("more-open").addEventListener("click", () => { syncControls(); $("more").showModal(); });
  $("controls").addEventListener("change", (e) => readControl(e.target));
  $("reset").addEventListener("click", () => {
    state = { ...structuredClone(DEFAULT), size: state.size, seed: state.seed };
    for (const q of $("controls").querySelectorAll('input[type="search"]')) { q.value = ""; q.dispatchEvent(new Event("input")); }
    update();
  });
  $("save").addEventListener("click", saveGroup);
  $("pp-next").addEventListener("click", () => {
    if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
    if (flow.mode === "survey") return seatSurvey(drawn.map((p) => p.uuid));
    dropSession();
    flow.keep = null;
    openTalk();
  });
  for (const d of document.querySelectorAll("dialog.sheet")) {
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // 창 바깥(어두운 곳)을 누르면 닫힌다
    for (const b of d.querySelectorAll("[data-close]")) b.addEventListener("click", () => d.close());
  }
  for (const b of $("menu").children) b.addEventListener("click", () => $("menu").hidePopover());
  addEventListener("claude:export", (e) => e.detail.setRows("#roster", drawn.map(rosterRow)));

  startTalk();
  startSurvey();
  startCards(saved && saved.card);
  if (saved && saved.input) $("tk-input").value = saved.input;
  if (saved && saved.draft) talk.draft = saved.draft;
  for (const x of (saved && saved.held) || []) sv.held.add(x);
  go(flow.step);
  window.claude?.hot?.snapshot?.(() => ({ state, flow: { ...flow, session: flow.session && plainSession(flow.session), sv: flow.sv && plainSurvey(flow.sv) }, input: $("tk-input").value, draft: talk.draft, held: [...sv.held].filter((x) => x !== flow.sv).map(plainSurvey), card: cardDraft() }));
  connectDb();
  window.claude?.use?.("downloads").then((d) => { downloads = d || null; refresh(); });
  const claudeFn = window.claude?.use ? window.claude.use("sample") : Promise.resolve(null);
  claudeFn.then((fn) => {
    sample = fn || null;
    refresh();
    if (sample) askLimits().then(() => { renderCards(); refresh(); });
  });
}

if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data ?? {});
