// 설문: 같은 질문을 수백 명에게 묻는다. 홈 → 1 사람 → 2 설문(질문 정하기) → 3 결과(답을 받으며 바로 센다).
// 참가자에게는 보기를 보여 주지 않고 말로 답하게 한다. 그 말을 보기로 나누는 일은 따로 부른 Claude 가 답만 보고 한다.
// 화면을 연 사람의 Claude 로 돌아간다. 버튼 한 번에 세 명씩 차례로 묻고, 제한에 걸리면 멈춘다. 스스로 다시 부르지 않는다.
// app.js 의 flow·pool·byId·sample·db·h·$·btn·toast 와 talk.js·cards.js 의 부품을 그대로 쓴다.
"use strict";

const SV = { size: 200, sizes: [20, 50, 100, 200, 300], counts: [3, 5, 7, 10], questions: 10, options: 8, cards: 3, trial: 5, part: 15, batch: 40 }; // part: 문서 하나에 담는 사람 수(문서 상한 256KB. 이미 저장한 설문이 있으므로 바꾸지 않는다), batch: 한 번에 나눌 답의 수
const sv = { near: [], far: [], held: new Set(), note: "", from: null, paint: [] }; // near: 이 브라우저에 저장한 설문, far: 저장소의 설문, held: 저장하는 중이거나 저장하지 못해 화면이 들고 있는 설문, from: 이번에 묻기 시작한 때, paint: 답이 올 때마다 다시 칠할 곳

// 추천 설문을 만들 때와 답을 보기로 나눌 때의 지침(한국어). 첫 줄은 머리말, "- " 줄은 항목. '지침 보기' 창이 이 글을 그대로 보여 준다. 답의 모양(…_FORMAT)은 부를 때 뒤에 붙인다.
const DRAFT_PROMPT = `일본의 아이돌·K-POP 팬(18~35세)에게 할 설문의 질문을 한국어로 만들어 주세요. 응답자는 질문만 읽고 말로 답하며 보기는 보지 못합니다. 보기는 나중에 그 말을 나누어 셀 때만 씁니다.
- 질문 하나에는 한 가지만 묻습니다. 질문만 읽어도 말로 답할 수 있게 해요체로 짧게 쓰고, "다음 중", "고르세요" 같은 말을 쓰지 않습니다.
- 조사 목적이나 바라는 결론이 드러나지 않게 씁니다. 칭찬하거나 깎아내리는 말, 답을 한쪽으로 이끄는 말을 넣지 않습니다.
- 넓은 질문에서 좁은 질문으로 갑니다. 앞 질문이 뒤 질문의 답을 미리 알려 주지 않게 합니다.
- 보기는 3~6개이고 서로 겹치지 않습니다. 좋다는 쪽과 그렇지 않은 쪽을 고르게 두고, 관심이 없다는 답이 들어갈 자리도 만듭니다. "기타"와 "모르겠다"는 따로 세므로 넣지 않습니다.
- 보기는 그 질문에 사람들이 실제로 할 말로 짓습니다. 느낌을 물었으면 느낌으로, 장면을 물었으면 장면으로 나눕니다. 자료를 처음 본 사람이 가장 먼저 할 법한 말이 보기에 빠지지 않게 합니다. 마음에 드는지로 나누고 싶으면 질문에서 그것을 묻습니다.
- 한 사람의 답이 여러 보기에 해당할 수 있는 질문인지, 하나에만 해당하는 질문인지 표시합니다. 보기로 나눌 수 없는 질문은 보기를 비워 둡니다.
- 몇 명이 사거나 갈지 재는 질문, 그룹을 아는지 묻는 질문은 만들지 않습니다.`;
const DRAFT_FORMAT = `JSON 배열 하나만 답합니다. 예: [{"text":"질문","options":["보기","보기","보기"],"multi":false}] (multi: 여러 보기에 해당할 수 있으면 true)`;
const SORT_PROMPT = `아래는 설문 질문과, 사람들이 보기를 보지 않고 말로 한 답입니다. 답마다 어느 보기에 해당하는지 고르세요.
- 답에 적힌 말만 보고 고릅니다. 말하지 않은 것을 짐작하지 않고, 답한 사람이 어떤 사람일지 생각하지 않습니다.
- 응답자가 본 자료가 있으면, 답에 나온 장면이나 말이 무엇을 가리키는지 알아볼 때만 씁니다. 자료에 있는 내용을 답에 보태지 않습니다.
- 하나만 고르는 질문은 답의 중심이 되는 말에 가장 가까운 보기 하나를 고릅니다. 여러 개 고를 수 있는 질문은 답에서 분명히 말한 것을 모두 고릅니다.
- 정도를 나눈 보기는 말의 세기를 그대로 봅니다. 조건이 붙거나 망설이는 답을 강한 쪽으로 올리지 않습니다.
- 맞는 보기가 없거나 어느 쪽인지 말하지 않은 답은 0 하나만 적습니다. 억지로 넣지 않습니다.
- 한 보기에 몰려도 괜찮습니다. 보기마다 고르게 나누려 하지 않습니다.`;
const SORT_FORMAT = `설명 없이 답의 번호와 보기 번호만 한 줄에 하나씩, 모든 답에 대해 적습니다. 예:
1-1: 2
1-2: 1, 3
2-1: 0`;

// ── 설문 하나 ─────────────────────────────────────────────────────────────────
// 모양: { id, topic, level, cardIds:[자료 id], cards:[그때 보여 준 자료], questions:[{text, options, multi, mine}], people:[uuid], answers:{uuid:[{ja, ko, pick}]}, calls, started, created }
// failed: 답을 받지 못한 사람(다음에 물을 때 맨 뒤로 미룬다). trouble: 마지막으로 보기로 나누지 못한 까닭(고칠 때 저장소에서 읽는다). pick: 보기 번호(1부터)의 배열. [] = 보기에 없는 답, 없음 = 아직 나누지 않음. mine: 사람이 쓰거나 고친 질문(추천을 다시 받아도 남긴다)
const blankSurvey = (was) => ({ id: crypto.randomUUID(), topic: "", level: 0, cardIds: [], cards: [], questions: [], people: [], answers: {}, calls: 0, started: false, ...structuredClone(was || {}) });
const svTitle = (s) => String(s.topic || (s.questions[0] || {}).text || "설문");
const closedQs = (s) => s.questions.flatMap((q, i) => (q.options.length ? [i] : []));
const askable = (s) => s.people.filter((u) => byId.has(u) && !s.answers[u]);
const answeredBy = (s) => s.people.filter((u) => s.answers[u]);
const unsorted = (s) => answeredBy(s).filter((u) => closedQs(s).some((i) => !s.answers[u][i].pick));
const perSort = (s) => Math.max(1, Math.floor(SV.batch / Math.max(1, closedQs(s).length))); // 한 번에 나눌 사람 수
/** n 명에게 더 물을 때 부르는 횟수: 한 사람에 한 번, 그리고 답을 나누는 몇 번 */
const svCalls = (s, n) => n + (closedQs(s).length ? Math.ceil((n + unsorted(s).length) / perSort(s)) : 0);
const svTurns = (s) => [...s.cards.map((card) => ({ kind: "card", card })), ...(answeredBy(s).length ? [{ kind: "say" }] : [])]; // 자료를 보내는 부품(material·noteSeen)이 대화 기록의 모양을 받는다
const plainSurvey = ({ job, ...data }) => ({ ...structuredClone(data), unsaved: !!job && !!(job.saving || job.dirty.size || job.missed.size) }); // 새 버전으로 다시 열릴 때 넘기는 모양
const svStatus = (s) => { const n = s.answers ? answeredBy(s).length : s.done || 0; return `${s.people.length}명 중 ${n}명 답함 · 질문 ${s.questions.length}개`; };

// ── 저장 ─────────────────────────────────────────────────────────────────────
// 저장소에 쓸 수 있는 사람은 surveys/<id> 와 surveys/<id>/parts/<번호>(15명씩)에, 링크로 연 사람은 저장소에 쓸 수 없으므로 자기 브라우저(IndexedDB)에 둔다.
// ponytail: 같은 설문을 두 창에서 동시에 이어 가면 나중에 쓴 쪽이 남는다(다른 창이 더 받아 둔 것이 보이면 그것부터 불러온다). 여럿이 함께 돌리게 되면 문서의 acquire 로 한 창만 받게 한다.
const shelf = (store, mode, act) => new Promise((ok, no) => {
  const open = indexedDB.open("panel-survey", 1);
  open.onupgradeneeded = () => { open.result.createObjectStore("main"); open.result.createObjectStore("parts"); };
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const box = open.result, tx = box.transaction(store, mode), req = act(tx.objectStore(store));
    tx.oncomplete = () => { box.close(); ok(req.result); };
    tx.onerror = tx.onabort = () => { box.close(); no(tx.error); };
  };
});
const svDoc = ({ id, topic, level, cardIds, cards, questions, people, calls, created, updated, trouble = null }, done) => structuredClone({ id, topic, level, cardIds, cards, questions, people, calls, created, updated, trouble, done, started: true });

const partOf = (s, u) => Math.floor(s.people.indexOf(u) / SV.part);
/** 저장하는 일의 상태(문서에는 넣지 않는다). dirty: 써야 할 묶음, missed: 쓰지 못한 묶음, kept: 묶음마다 저장된 사람 수 */
function jobOf(s) {
  if (!s.job) { s.job = { dirty: new Set(), missed: new Set(), kept: {}, saving: null }; for (const u of answeredBy(s)) s.job.kept[partOf(s, u)] = (s.job.kept[partOf(s, u)] || 0) + 1; }
  return s.job;
}
async function putSurvey(s, k) {
  const main = k === "main", job = jobOf(s), part = main ? null : s.people.filter((u) => s.answers[u] && partOf(s, u) === k);
  const data = main ? svDoc(s, Object.values(job.kept).reduce((a, b) => a + b, 0)) : { answers: structuredClone(Object.fromEntries(part.map((u) => [u, s.answers[u]]))) };
  if (db && !s.local) {
    try { await db.doc("surveys/" + s.id + (main ? "" : "/parts/" + k)).set(data); if (!main) job.kept[k] = part.length; }
    catch (e) { NO_STORE.includes(e && e.code) ? ownCopy(s) : job.missed.add(k); } // 잠깐 막힌 것은 다음에 저장할 때 함께 다시 쓴다
    return;
  }
  if (db === undefined && !s.local) return void job.missed.add(k); // 저장소에 연결하는 중이다. 연결되면 saveHeld 가 다시 쓴다
  s.local = true;
  try {
    await shelf(main ? "main" : "parts", "readwrite", (o) => o.put(data, main ? s.id : s.id + "/" + k));
    if (main) sv.near = [{ ...data, local: true }, ...sv.near.filter((d) => d.id !== s.id)]; else job.kept[k] = part.length;
  } catch (e) { job.missed.add(k); }
}
const NO_STORE = ["invalid_argument", "quota_exceeded", "revoked", "not_granted", "capability_disabled", "capability_removed"]; // 기다려도 풀리지 않는 것
/** 저장소에 쓸 수 없는 사람이다. 저장소의 설문은 그대로 두고, 그때까지의 답과 함께 자기 브라우저의 새 설문으로 이어 간다. */
function ownCopy(s) {
  Object.assign(s, { id: crypto.randomUUID(), local: true });
  jobOf(s).kept = {};
  for (const k of [...answeredBy(s).map((u) => partOf(s, u)), "main"]) s.job.dirty.add(k);
}
/** 저장소가 연결되었을 때: 그 전에 받은 답과, 받는 도중에 새 버전으로 다시 열린 설문을 저장한다. 다 저장한 설문은 건드리지 않는다(다른 창에서 더 받은 답을 덮어쓴다). */
function saveHeld() {
  for (const s of new Set([flow.sv, ...sv.held])) {
    if (!s || !s.started) continue;
    if (s.unsaved) { jobOf(s).kept = {}; s.job.dirty.add("main"); }
    if (s.unsaved || sv.held.has(s)) keepSurvey(s, s.unsaved ? answeredBy(s) : []);
    delete s.unsaved;
  }
}
/** 답이 하나 올 때마다 그 사람이 든 묶음만 저장한다. 한 번에 하나씩 쓰고, 쓰는 사이에 온 답은 모아서 다음에 쓴다. */
function keepSurvey(s, people = []) {
  const job = jobOf(s);
  s.updated = new Date().toISOString();
  for (const k of [...people.map((u) => partOf(s, u)), ...job.missed]) job.dirty.add(k);
  job.missed.clear();
  if (people.length !== 1 || answeredBy(s).length % 10 === 0) job.dirty.add("main"); // 홈 목록에 보일 문서는 열 명마다
  sv.held.add(s);
  job.saving ||= (async () => {
    while (job.dirty.size) { const k = [...job.dirty].find((x) => x !== "main") ?? "main"; job.dirty.delete(k); await putSurvey(s, k); } // 답을 먼저, 목록에 보일 문서를 나중에
    job.saving = null;
    clearTimeout(job.again);
    if (!job.missed.size) sv.held.delete(s);
    else if (db && !s.local) job.again = setTimeout(keepSurvey, 10000, s);
    s !== flow.sv && flow.step === "home" ? renderHome() : paintResult();
  })();
}

function watchSurveys() {
  db.collection("surveys").orderBy("updated", "desc").limit(20).onSnapshot((snap) => { sv.far = snap.docs.map((d) => ({ ...d.data(), id: d.id })); if (flow.step === "home") renderHome(); }, () => {});
}
const loadShelf = () => shelf("main", "readonly", (o) => o.getAll()).then((list) => { sv.near = list.map((d) => ({ ...d, local: true })); if (flow.step === "home") renderHome(); }, () => {});
/** 다른 창에서 이어 물어, 저장소에 이 화면보다 답이 더 많은 설문 */
const newerOf = (s) => !s.local && sv.far.find((d) => d.id === s.id && (d.done || 0) > answeredBy(s).length);
/** 홈에 보일 설문. 같은 설문이 두 곳에 있으면 나중에 저장한 것 */
function surveyList() {
  const seen = new Set(), cur = flow.sv && flow.sv.started && (talk.ctl || !newerOf(flow.sv)) ? [flow.sv] : [];
  return [...cur, ...sv.held, ...[...sv.near, ...sv.far].sort((a, b) => String(b.updated).localeCompare(String(a.updated)))].filter((d) => !seen.has(d.id) && seen.add(d.id));
}

async function openSurvey(doc) {
  if (flow.sv && flow.sv.id === doc.id && (talk.ctl || !newerOf(flow.sv))) return go("result");
  if (talk.ctl) return toast(BUSY);
  const was = flow, step = flow.step, open = (s) => { leaveSession(); flow = { ...blankFlow("survey"), far: 2, sv: s }; go("result"); };
  if (sv.held.has(doc)) return open(doc);
  let parts = null;
  try { parts = doc.local ? await shelf("parts", "readonly", (o) => o.getAll(IDBKeyRange.bound(doc.id + "/", doc.id + "/~"))) : (await db.collection(`surveys/${doc.id}/parts`).get()).docs.map((d) => d.data()); } catch (e) {}
  const answers = Object.assign({}, ...structuredClone(parts || []).map((x) => x.answers));
  if (talk.ctl || flow !== was || flow.step !== step) return; // 읽는 사이에 다른 것을 시작했다
  if (!parts || Object.keys(answers).length < (doc.done || 0)) return toast("답을 다 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요."); // 덜 받은 채로 이어 가면 저장된 답을 덮어쓴다
  open({ ...blankSurvey(doc), answers });
}
function surveyRow(doc) {
  return h("li", {}, h("button", { type: "button", class: "row", onclick: () => { $("sheet").close(); openSurvey(doc); } },
    h("span", { class: "row-text" }, h("span", { class: "nm", text: `설문: ${svTitle(doc)}` }), h("span", { class: "row-meta", text: `${svStatus(doc)} · ${stamp(doc.updated || doc.created)}${doc.job && doc.job.missed.size ? " · 저장하지 못함" : doc.local ? " · 이 브라우저에만 있음" : ""}` })),
    h("span", { class: "go", "aria-hidden": "true", text: "→" })));
}
/** 1 사람에서 넘어올 때. 이미 답을 받은 설문이면 새 사람들에게 물을 새 설문을 만든다. */
function seatSurvey(people) {
  if (flow.sv.started) forkSurvey(people); else flow.sv.people = people;
  hushSurvey();
  go("survey");
}
/** 앞 설문의 알림이 다른 설문에 남지 않게 */
const hushSurvey = () => { sv.note = $("sv-draft-note").textContent = ""; };
/** 답을 받기 시작한 설문은 고치지 않는다. 같은 내용으로 새 설문을 만든다. */
function forkSurvey(people) {
  const s = flow.sv;
  flow.sv = blankSurvey({ topic: s.topic, level: s.level, cardIds: s.cardIds, people: people || s.people, questions: s.questions.map((q) => ({ ...q, mine: true })) });
  Object.assign(flow, { far: 1, edit: null });
  hushSurvey();
}

// ── 2 설문: 질문 정하기 ──────────────────────────────────────────────────────────
const BUSY = "지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.";
const cleanOptions = (list) => [...new Set(list.map((t) => String(t).trim()).filter(Boolean))].slice(0, SV.options);

/** 이대로 물을 수 없는 까닭. 물을 수 있으면 빈 글 */
function svProblem(s) {
  const list = s.questions.filter((q) => q.text.trim());
  if (!list.length) return "질문을 하나 이상 적어 주세요.";
  if (list.some((q) => q.options.length === 1)) return "보기가 하나뿐인 질문이 있어요. 두 개 이상 적거나 비워 주세요.";
  if (s.cardIds.some(cardGone)) return goneText();
  if (!s.cardIds.length && list.some((q) => q.text.includes("이 자료"))) return "'이 자료'를 보고 답하는 질문인데 보여 줄 자료가 없어요. 자료를 고르거나 질문을 고쳐 주세요.";
  return "";
}

function renderSurvey() {
  const s = flow.sv;
  if (!s || !s.people.length) return go("people");
  const n = s.people.length, some = s.questions.length > 0, busy = !!talk.ctl, drafting = busy && talk.where === "sv";
  $("sv-title").textContent = s.started ? "이 설문에서 물은 것이에요" : "무엇을 물어볼까요?";
  $("sv-lock").hidden = !s.started;
  if (s.started) $("sv-lock").replaceChildren(h("span", { text: "답을 받기 시작해서 고칠 수 없어요. 고치려면 같은 질문으로 새 설문을 만드세요." }), btn("고쳐서 새 설문 만들기", () => { if (talk.ctl) return toast(BUSY); forkSurvey(); go("survey"); }));
  $("sv-setup").hidden = $("sv-bar").hidden = s.started;
  $("sv-bar").hidden ||= !some;
  if ($("sv-topic").value !== s.topic) $("sv-topic").value = s.topic;
  $("sv-topics").replaceChildren(...PRESET.sets.map((x) => h("button", { type: "button", class: "chip", text: x.name, onclick: () => pickTopic(x) })));
  $("sv-level").value = String(s.level);
  repaint($("sv-cards"), s.cardIds.map((id) => svCardRow(s, id)), s.cardIds.length < SV.cards && h("div", {}, btn(s.cardIds.length ? "자료 더 고르기" : "자료 고르기", () => pickCard((c) => { if (!s.cardIds.includes(c.id)) s.cardIds.push(c.id); s.auto = false; sv.note = ""; renderSurvey(); }), "", { "data-k": "pick" })));
  const draft = $("sv-draft");
  draft.textContent = drafting ? "질문을 만들고 있어요. 멈추기" : `${some ? "다시 추천받기" : "추천 설문 만들기"} · Claude 1회`;
  draft.classList.toggle("primary", !some && !drafting);
  repaint($("sv-list"), h("h2", { text: some ? `질문 ${s.questions.length}개` : "직접 써도 돼요" }),
    s.started && h("p", { class: "caption", text: [`${n}명`, s.cards.length && `먼저 보여 준 자료: ${s.cards.map((c) => c.title).join(", ")}`, `${PRESET.subject}를 아는 정도: ${AWARE[s.level]}`].filter(Boolean).join(" · ") }),
    some ? h("ol", { class: "asks" }, s.questions.map((q, i) => svRow(s, q, i))) : h("p", { class: "caption", text: "추천받은 질문도 하나씩 고칠 수 있어요." }),
    !s.started && s.questions.length < SV.questions && h("div", {}, btn(some ? "질문 추가" : "질문 직접 쓰기", () => { s.questions.push({ text: "", options: [], multi: false, mine: true }); svEdit(s.questions.length - 1); }, "", { "data-k": "add" })));
  for (const a of $("sv-list").querySelectorAll("textarea")) grow(a);
  paintAsk();
  $("sv-try").hidden = n <= SV.trial;
  $("sv-go").disabled = $("sv-try").disabled = busy;
}
/** 묻기 버튼의 횟수와 그 옆의 알림. 보기를 적는 동안에도 횟수가 바뀐다. */
function paintAsk() {
  const s = flow.sv, n = s.people.length;
  $("sv-go").textContent = `${n}명에게 묻기 · Claude 약 ${fmt(svCalls(s, n))}회`;
  $("sv-try").textContent = `먼저 ${SV.trial}명만 · Claude 약 ${svCalls(s, SV.trial)}회`;
  $("sv-note").textContent = sv.note || (n >= 100 ? "수십 분 걸릴 수 있으니 먼저 몇 명만 물어 보세요." : "");
}
/** 고른 자료 한 줄: 사진, 제목, 빼기 */
function svCardRow(s, id) {
  const c = cards.find((x) => x.id === id), name = c ? String(c.title) : cardsLoaded ? "목록에 없는 자료" : "자료를 불러오는 중";
  const how = !c ? "" : c.image && imgLimits !== undefined && !canSend(c.image) ? "사진은 보낼 수 없어 글만 보고 답해요" : c.image ? "사진과 글을 먼저 보고 답해요" : "글을 먼저 보고 답해요";
  const text = h("span", { class: "row-text" }, h("span", { class: "nm", text: name }), h("span", { class: "caption", text: how }));
  return h("div", { class: "att" }, c ? h("button", { type: "button", class: "att-open", "aria-label": `자료 ${name} 내용 보기`, onclick: () => previewCard(c) }, thumb(c), text) : text,
    h("button", { type: "button", class: "btn att-x", "aria-label": `자료 ${name} 빼기`, onclick: () => { s.cardIds = s.cardIds.filter((x) => x !== id); s.auto = false; sv.note = ""; renderSurvey(); $("sv-cards").querySelector("[data-k=pick]").focus(); } }, h("span", { "aria-hidden": "true", text: "✕ " }), "빼기"));
}
/** 주제 예시를 누르면 주제가 채워지고, 자료를 봐야 하는 주제면 그 자료도 붙는다. 내가 고른 자료는 건드리지 않는다. */
function pickTopic(set) {
  const s = flow.sv, need = set.questions.map((q) => q.card).find((id) => cards.some((c) => c.id === id));
  s.topic = need ? set.topicKnown || set.topic : set.topic;
  if (!s.cardIds.length || s.auto) Object.assign(s, { cardIds: need ? [need] : [], auto: true });
  hushSurvey();
  renderSurvey();
}

/** 질문 한 줄. 누르면 그 자리에서 펼쳐 고친다. */
function svRow(s, q, i) {
  const list = s.questions, mini = (k, text, onclick) => h("button", { type: "button", class: "mini", "data-k": k, text, onclick });
  if (flow.edit !== i || s.started) {
    return h("li", {}, h("button", { type: "button", class: "ask-row", "data-k": "q" + i, disabled: s.started, "aria-label": s.started ? null : `질문 ${i + 1} 고치기: ${q.text}`, onclick: () => svEdit(i) },
      h("span", { text: String(i + 1) }), h("span", { text: q.text || "(비어 있는 질문)" }), h("span", { class: "caption", text: q.options.length ? `${q.multi ? "여러 개에 해당할 수 있음" : "하나에 해당"}: ${q.options.join(" / ")}` : "보기 없이 말로만 받아요" })));
  }
  const area = (k, value, name, hint, oninput) => { const a = h("textarea", { rows: 1, maxlength: 1000, "data-k": k, "aria-label": `질문 ${i + 1}: ${name}`, placeholder: hint, oninput: () => { oninput(a.value); q.mine = true; sv.note = ""; paintAsk(); grow(a); } }); a.value = value; return a; };
  const move = (by) => { const at = list.indexOf(q), to = at + by; [list[to], list[at]] = [list[at], list[to]]; flow.edit = to; renderSurvey(); }; // 고치는 사이에 추천이 도착하면 순서가 바뀌므로 누를 때 찾는다
  return h("li", { class: "editing" }, area("area", q.text, "물어볼 말", "물어볼 말을 적어 주세요.", (v) => { q.text = v; }),
    h("p", { class: "caption", text: `보기 (한 줄에 하나, ${SV.options}개까지, 참가자에게는 보이지 않아요)` }),
    area("opts", q.options.join("\n"), "보기", "비워 두면 말로 한 답만 모아요.", (v) => { q.options = cleanOptions(v.split("\n")); }),
    h("label", { class: "check" }, h("input", { type: "checkbox", "data-k": "multi", checked: q.multi, onchange: (e) => { q.multi = e.target.checked; q.mine = true; } }), "답 하나가 여러 보기에 해당할 수 있어요"),
    h("div", { class: "minis" }, i > 0 && mini("up", "위로", () => move(-1)), i < list.length - 1 && mini("down", "아래로", () => move(1)), mini("del", "지우기", () => { list.splice(list.indexOf(q), 1); svEdit(null); }), mini("done", "다 고쳤어요", () => svEdit(null))));
}
/** 질문을 펼친다. 비워 둔 질문은 접을 때 지운다. */
function svEdit(i) {
  const list = flow.sv.questions, q = list[i], was = flow.edit;
  for (let j = list.length - 1; j >= 0; j--) if (list[j] !== q && !list[j].text.trim()) list.splice(j, 1);
  if (document.activeElement) document.activeElement.blur();
  flow.edit = q ? list.indexOf(q) : null;
  renderSurvey();
  const find = (k) => $("sv-list").querySelector(`[data-k="${k}"]`), to = q ? find("area") : find("q" + was) || find("add");
  if (!to) return;
  to.focus();
  if (q) to.closest("li").scrollIntoView({ block: "center" }); // 보기 칸이 아래 버튼 줄에 가리지 않게
}

/** 주제와 개수로 질문을 추천받는다. 사람이 쓰거나 고친 질문은 남기고 나머지를 바꾼다. */
async function draftSurvey() {
  const s = flow.sv;
  if (talk.ctl) return talk.where === "sv" ? talk.ctl.abort() : toast(BUSY);
  const say = (text) => { $("sv-draft-note").textContent = text; };
  if (!s.topic.trim()) { say("주제를 먼저 적어 주세요. 아래 예시를 눌러도 돼요."); return $("sv-topic").focus(); }
  if (!sample) return say(sample === undefined ? "Claude에 연결하는 중이에요. 잠시 뒤 다시 눌러 주세요." : errorText({ code: "not_granted" }));
  const mine = s.questions.filter((q) => q.mine && q.text.trim()), n = Math.min(+$("sv-count").value, SV.questions - mine.length), shown = s.cardIds.map((id) => cards.find((c) => c.id === id)).filter(Boolean);
  if (n < 1) return say(`질문은 ${SV.questions}개까지예요. 몇 개 지운 뒤 다시 눌러 주세요.`);
  say("");
  const ctl = talk.ctl = new AbortController();
  talk.where = "sv";
  flow.edit = null;
  renderSurvey();
  try {
    if (shown.length && imgLimits === undefined) await askLimits();
    const sent = talk.sent = sendable(shown.map((card) => ({ kind: "card", card }))), images = await Promise.race([Promise.all(sent.map((id) => cardBlob({ id }))).catch(() => []), new Promise((_, no) => ctl.signal.addEventListener("abort", () => no({ code: "cancelled" })))]); // 사진을 못 읽어도 추천은 글만으로 한다. 사진을 기다리는 중에도 멈출 수 있다
    s.calls++;
    const out = await sample.json(`${DRAFT_PROMPT}\n\n${DRAFT_FORMAT}\n\n주제: ${s.topic.trim()}\n질문 수: ${n}개\n응답자가 ${PRESET.subject}를 아는 정도: ${AWARE[s.level]}\n`
      + (shown.length ? `응답자가 먼저 볼 자료(질문에서는 "이 자료"라고 부릅니다):\n${shown.map((c) => cardText(c)).join("\n\n")}` : `응답자에게 보여 주는 자료는 없습니다. "이 자료"라고 쓰지 않고, 자료가 있어야 답할 수 있는 질문은 만들지 않습니다.`)
      + (mine.length ? `\n\n이미 있는 질문(겹치지 않게 합니다):\n${mine.map((q) => q.text).join("\n")}` : ""), { cache: false, modelTier: "default", signal: ctl.signal, ...(images.length ? { images } : {}) });
    const list = (Array.isArray(out) ? out : (out && out.questions) || []).filter((q) => q && typeof q.text === "string" && q.text.trim())
      .map((q) => { const options = cleanOptions(Array.isArray(q.options) ? q.options : []); return { text: q.text.trim().slice(0, 1000), options: options.length > 1 ? options : [], multi: q.multi === true, mine: false }; }).slice(0, n);
    if (!list.length) throw { code: "invalid_json" };
    const open = s.questions[flow.edit];
    s.questions.splice(0, Infinity, ...[...s.questions.filter((q) => q.mine && (q === open || q.text.trim())), ...list].slice(0, SV.questions)); // 받는 사이에 쓴 질문도 남긴다
    flow.edit = open && s.questions.includes(open) ? s.questions.indexOf(open) : null;
  } catch (e) {
    if (e && e.code === "images_unavailable") imgLimits = null;
    if (e && e.code === "image_rejected") lostImages.add(talk.sent.at(-1));
    say(ctl.signal.aborted ? "" : e && e.code === "invalid_json" ? "질문을 받지 못했어요. 다시 눌러 주세요." : errorText(e));
  }
  talk.ctl = null;
  if (flow.step === "survey") renderSurvey(); else render();
}

// ── 묻기 ─────────────────────────────────────────────────────────────────────
const SV_STOP = ["cancelled", "rate_limited", "session_expired", "not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "images_unavailable", "image_rejected", "image_lost", "prompt_too_large"]; // 다음 사람에게 물어도 똑같이 막히는 것. 나머지는 그 사람만 건너뛴다

async function askOne(s, u, signal) {
  const p = byId.get(u), turns = svTurns(s), { sheet, images, sent, ref } = await material({ turns }, p, s.level);
  s.calls++;
  const { text, truncated } = await sample(`${rulesFor(p, false, s.level)}\n\n${guideText(GUIDE.survey)}\n\n${sheet}\n\n【アンケート】\n${s.cards.length ? `はじめに、次の資料を見せられました。\n${s.cards.map((c) => cardText(c, ref)).join("\n\n")}\n\n` : ""}${s.questions.map((q, i) => `【${i + 1}】${q.text}`).join("\n")}\n\n全${s.questions.length}問に、上の形式で答えてください。`,
    { cache: false, modelTier: "default", signal, ...(images.length ? { images } : {}) });
  const got = truncated ? null : splitAnswers(text, s.questions.length); // 중간에 끊긴 답은 다 받은 것으로 치지 않는다
  if (!got) throw { code: "invalid_json" };
  noteSeen(svTurns(s), sent);
  s.answers[u] = got;
}
/** "【1】日本語 ===KO=== 한국어 【2】…" → [{ja, ko}]. 하나라도 빠졌으면 null */
function splitAnswers(text, n) {
  const got = [], parts = String(text || "").split(/^[ \t]*【\s*(?:質問|Q)?\s*([\d０-９]+)\s*】/m);
  for (let i = 1; i < parts.length; i += 2) {
    const k = +parts[i].normalize("NFKC") - 1, one = splitReply(parts[i + 1]);
    if (!got[k]) got[k] = one; else if (!got[k].ko) got[k].ko = one.ja; // 번역 앞에도 번호를 붙여 보내는 일이 있다
  }
  return got.length >= n && Array.from({ length: n }, (_, i) => got[i]).every((a) => a && a.ja) ? got.slice(0, n) : null;
}
/** "1-2: 1, 3" → Map{"1-2" → [1, 3]}. 앞뒤에 말을 붙이거나 JSON 으로 적거나 중간에 끊겨도 적힌 만큼 읽는다. */
const PICK = String.raw`\d+(?:번(?!째))?(?![\d가-힣]|[ \t]*-[ \t]*\d)`; // 보기 번호 하나. "3번째 장면"이나 다음 줄의 "2-1" 은 아니다
const readPicks = (text) => new Map([...String(text || "").normalize("NFKC").matchAll(new RegExp(String.raw`(\d+)\s*-\s*(\d+)["'*\x60\])]*\s*[:=]\s*["'*\x60[(\s]*(${PICK}(?:["'\s]*[,/·、]["'\s]*${PICK})*)`, "g"))].map((m) => [`${+m[1]}-${+m[2]}`, m[3].match(/\d+/g).map(Number)]));
/** 답을 보기로 나눈다. 답의 글과 모두가 본 자료의 글만 넘기고, 누구의 답인지는 넘기지 않는다. */
async function sortSome(s, group, signal) {
  const qs = closedQs(s), one = (t) => String(t).replace(/\s+/g, " ");
  s.calls++;
  const { text, truncated } = await sample(`${SORT_PROMPT}\n\n${SORT_FORMAT}${s.cards.length ? `\n\n[응답자가 본 자료]\n${s.cards.map((c) => cardText(c)).join("\n\n")}` : ""}\n\n[질문과 보기]\n${qs.map((i) => { const q = s.questions[i]; return `${i + 1}. ${one(q.text)} (${q.multi ? "여러 개 고를 수 있음" : "하나만"})\n${q.options.map((o, k) => `   ${k + 1}) ${o}`).join("\n")}`; }).join("\n")}\n\n[답] 번호는 "사람-질문"입니다.\n${group.flatMap((u, n) => qs.map((i) => `${n + 1}-${i + 1}: ${one(s.answers[u][i].ko || s.answers[u][i].ja)}`)).join("\n")}`, { cache: false, modelTier: "default", signal });
  const picks = readPicks(text);
  if (truncated) picks.delete([...picks.keys()].at(-1)); // 끊긴 마지막 줄은 덜 적힌 것일 수 있다
  let read = 0;
  group.forEach((u, n) => qs.forEach((i) => {
    const pick = picks.get(`${n + 1}-${i + 1}`), q = s.questions[i];
    if (!pick) return;
    read++;
    const ok = [...new Set(pick)].filter((k) => k >= 1 && k <= q.options.length);
    s.answers[u][i].pick = q.multi ? ok : ok.slice(0, 1);
  }));
  if (!read) throw { code: "unreadable", text };
}

/** 버튼 한 번에 limit 명까지. 세 명씩 동시에 묻고, 답이 모이면 그때그때 보기로 나눈다. */
async function runSurvey(limit = Infinity) {
  const s = flow.sv;
  if (talk.ctl) return toast(BUSY);
  if (!s.started) {
    sv.note = svProblem(s);
    if (sv.note) return renderSurvey();
  }
  if (s.started && newerOf(s)) { await openSurvey(newerOf(s)); return flow.sv !== s ? toast("다른 창에서 더 받은 답이 있어 그것을 불러왔어요. 이어서 물으려면 한 번 더 눌러 주세요.") : undefined; }
  if (!sample) { sv.note = sample === undefined ? "Claude에 연결하는 중이에요. 잠시 뒤 다시 눌러 주세요." : errorText({ code: "not_granted" }); return render(); }
  const ctl = talk.ctl = new AbortController(), signal = ctl.signal;
  talk.where = "rs";
  sv.note = "";
  if (imgLimits === undefined) await askLimits();
  if (!s.started) {
    s.questions = s.questions.filter((q) => q.text.trim());
    s.cards = s.cardIds.map((id) => cardTurn({ turns: [] }, id).card);
    Object.assign(s, { started: true, created: new Date().toISOString() });
    flow.edit = null;
    keepSurvey(s);
  }
  const late = new Set(s.failed), todo = askable(s).sort((a, b) => late.has(a) - late.has(b)).slice(0, limit), tried = new Set(), per = perSort(s);
  sv.from = { at: Date.now(), n: answeredBy(s).length, all: todo.length };
  go("result");
  let stop = null, miss = 0;
  const attempt = async (job, u) => {
    try { await job(); miss = 0; } catch (e) {
      const code = signal.aborted ? "cancelled" : (e && e.code) || "upstream_error";
      if (code === "images_unavailable") imgLimits = null;
      if (code === "image_rejected") lostImages.add(talk.sent.at(-1));
      if (SV_STOP.includes(code)) return void (stop ||= { code, reason: e && e.reason }, paintResult());
      if (u) s.failed = [...new Set([...(s.failed || []), u])];
      if (++miss >= 3) stop ||= { code: "missed", asked: !!u };
    }
    paintResult();
  };
  const sortDue = async (least) => {
    const group = unsorted(s).filter((u) => !tried.has(u)).slice(0, per);
    if ((stop && stop.code !== "missed") || group.length < least) return false; // 답을 못 받는 사람이 잇달아도, 이미 받은 답은 나눈다
    group.forEach((u) => tried.add(u)); // 못 나눈 답을 이번에 다시 부르지 않는다
    await attempt(async () => {
      try { await sortSome(s, group, signal); } catch (e) { if (!signal.aborted) s.trouble = { at: new Date().toISOString(), code: String((e && e.code) || e), message: String((e && e.message) || "").slice(0, 300), text: String((e && e.text) || "").slice(0, 300) }; throw e; }
      keepSurvey(s, group);
    });
    return true;
  };
  const crew = (work) => Promise.all(Array.from({ length: AT_ONCE }, work));
  await crew(async () => { while (todo.length && !stop) { const u = todo.shift(); await attempt(async () => { await askOne(s, u, signal); keepSurvey(s, [u]); }, u); await sortDue(per); } });
  await crew(async () => { while (await sortDue(1)); });
  if (!unsorted(s).length) delete s.trouble;
  talk.ctl = sv.from = null;
  const held = document.activeElement === $("rs-stop");
  sv.note = !stop ? "" : stop.code === "cancelled" ? "멈췄어요. 받은 답은 그대로 있어요." : stop.code === "missed" ? (!stop.asked ? "" : askable(s).every((u) => (s.failed || []).includes(u)) ? "남은 사람에게서는 답을 받지 못했어요." : "답을 세 번 잇달아 받지 못해 멈췄어요. 다시 누르면 다른 사람부터 물어요.") : stop.reason === "usage_limit" ? "Claude 사용량을 다 썼어요. 사용량이 다시 찬 뒤에 이어서 물을 수 있어요." : stop.code === "prompt_too_large" ? "질문이나 자료가 너무 길어요. 줄여서 새 설문을 만들어 주세요." : errorText(stop);
  keepSurvey(s);
  flow.step === "result" ? paintResult() : render();
  if (held) $("rs-main").focus(); // 멈추기 버튼이 사라진 자리
}

// ── 3 결과 ───────────────────────────────────────────────────────────────────
function tally(s, i) {
  const by = s.questions[i].options.map(() => []), none = [], wait = [];
  for (const u of answeredBy(s)) { const { pick } = s.answers[u][i]; if (!pick) wait.push(u); else if (!pick.length) none.push(u); else for (const k of pick) by[k - 1].push(u); }
  return { by, none, wait };
}

function renderResult() {
  const s = flow.sv;
  if (!s || !s.started) return go(s && s.people.length ? "survey" : "people");
  sv.paint = [];
  $("rs-title").textContent = svTitle(s);
  $("rs-list").replaceChildren(...s.questions.map((q, i) => {
    const head = h("h2", { text: `${i + 1}. ${q.text}` });
    if (!q.options.length) {
      const some = h("div", { class: "said-some" }), all = btn("", () => openAnswers(q.text, i, answeredBy(s)));
      sv.paint.push(() => { const list = answeredBy(s); some.replaceChildren(...list.slice(0, 3).map((u) => h("p", { text: `“${s.answers[u][i].ko || s.answers[u][i].ja}”` }))); all.textContent = `답 ${list.length}개 모두 보기`; all.hidden = !list.length; });
      return h("section", { class: "result" }, head, some, h("div", {}, all));
    }
    const row = (name, pick, cls) => {
      const fill = h("span", { class: "bar-fill" }), val = h("span", { class: "val" }), el = h("button", { type: "button", class: "res" + (cls || ""), onclick: () => openAnswers(name, i, pick()) }, h("span", { class: "t", text: name }), h("span", { class: "track" }, fill), val);
      sv.paint.push(() => { const n = pick().length, all = answeredBy(s).length, wait = tally(s, i).wait.length; fill.style.width = (all ? (n / all) * 100 : 0) + "%"; val.textContent = all && wait === all && !n ? "–" : `${n}명`; el.disabled = !n; }); // 아직 하나도 나누지 않았으면 0명이라고 적지 않는다
      return h("li", {}, el);
    };
    const wait = row("아직 나누지 않은 답", () => tally(s, i).wait, " none");
    sv.paint.push(() => { wait.hidden = !!talk.ctl || !tally(s, i).wait.length; }); // 받는 동안에는 줄이 들락거려 자리가 밀리지 않게 감춘다
    return h("section", { class: "result" }, head, h("ul", { class: "res-list" }, wait, q.options.map((o, k) => row(o, () => tally(s, i).by[k])), row("보기에 없는 답", () => tally(s, i).none, " none")), q.multi ? h("p", { class: "caption", text: "한 사람이 여러 보기에 들어갈 수 있어요." }) : null);
  }));
  paintResult();
}
/** 답이 올 때마다: 막대와 숫자, 진행, 버튼만 바꾼다. 읽던 자리와 누르던 버튼은 그대로 있다. */
function paintResult() {
  const s = flow.sv;
  if (flow.step !== "result" || !s || !s.started) return;
  for (const f of sv.paint) f();
  const n = answeredBy(s).length, rest = askable(s).length, left = unsorted(s).length, busy = !!talk.ctl && talk.where === "rs", main = $("rs-main"), second = $("rs-second"), word = downloads && n > 0;
  const got = sv.from ? n - sv.from.n : 0, min = got >= 3 ? Math.ceil(((sv.from.all - got) * (Date.now() - sv.from.at)) / got / 60000) : 0;
  $("rs-meta").textContent = `가상의 팬 ${s.people.length}명 중 ${n}명이 답했어요(실제 팬의 비율이 아니에요).`;
  Object.assign($("rs-bar"), { max: s.people.length, value: n });
  $("rs-stop").hidden = !busy;
  const set = (el, text, act) => { el.hidden = busy || !text; if (text) el.textContent = text; el.onclick = act; };
  const ask = [`남은 ${rest}명에게 이어서 묻기 · Claude 약 ${fmt(svCalls(s, rest))}회`, () => runSurvey()], sort = [`답 ${left}개를 보기로 나누기 · Claude ${svCalls(s, 0)}회`, () => runSurvey(0)], doc = ["Word로 받기", exportSurvey];
  const todo = [left && (left === n || !rest) && sort, rest && ask, word && doc].filter(Boolean); // 하나도 나누지 못했으면 더 묻기 전에 나누기부터
  set(main, ...(todo[0] || ["표로 복사하기", copySurvey]));
  set(second, ...(todo[1] || [""]));
  const lost = jobOf(s).missed.size > 0;
  $("rs-copy").hidden = busy || !n || main.onclick === copySurvey || (!second.hidden && !lost); // 아래 줄의 버튼은 둘까지만. 저장하지 못했으면 복사할 수 있어야 한다
  $("rs-note").setAttribute("aria-live", busy ? "off" : "polite"); // 답이 올 때마다 읽어 주지 않게
  $("rs-note").textContent = busy ? `${lost ? "답을 저장하지 못하고 있어요. " : ""}Claude ${fmt(s.calls)}회${min ? ` · ${min}분쯤 남음` : ""} · 화면을 닫으면 멈춰요`
    : [sv.note || (left > 0 && `${left}명의 답을 아직 보기로 나누지 못했어요.`), lost ? "답을 저장하지 못했어요. 화면을 닫기 전에 표로 복사해 두세요." : s.local && "이 브라우저에만 저장돼 있어요."].filter(Boolean).join(" ") || "보기를 누르면 그렇게 나눈 답을 볼 수 있어요.";
}

/** 한 보기로 나눈 답들. 누가 어떤 말로 답했는지 보고, 잘못 나눈 것이 없는지도 여기서 확인한다. */
function openAnswers(title, i, people) {
  const s = flow.sv, again = () => openAnswers(title, i, people);
  openSheet(title, () => [h("p", { class: "caption", text: `${s.questions[i].text} · ${people.length}명` }), h("ul", { class: "answers" }, people.map((u) => {
    const p = byId.get(u), a = s.answers[u][i], body = h("p", { text: a.ko || a.ja, lang: a.ko ? null : "ja" });
    const flip = a.ko && h("button", { type: "button", class: "mini", text: "일본어 원문", onclick: () => { const ja = body.lang !== "ja"; body.textContent = ja ? a.ja : a.ko; ja ? (body.lang = "ja") : body.removeAttribute("lang"); flip.textContent = ja ? "한국어로" : "일본어 원문"; } });
    return h("li", {}, h("div", { class: "ans-top" }, p ? h("button", { type: "button", class: "who", onclick: () => openPerson(p, again) }, nameNodes(p)) : h("span", { class: "who", text: "참가자" }), p && h("span", { class: "row-meta", text: personLine(p) }), flip || h("span", { class: "caption", text: "번역 없이 온 답" })), body);
  }))]);
}

// ── 내보내기 ──────────────────────────────────────────────────────────────────
const wayLine = (p) => Object.keys(PRESET.wayWords).filter((f) => p.flags.includes(f)).map((f) => PRESET.wayWords[f]).join("·");
const pickText = (q, a) => (!q.options.length ? "" : !a.pick ? "(아직 나누지 않음)" : a.pick.map((k) => q.options[k - 1]).join(" / ") || "보기에 없는 답");
/** 한 줄에 한 사람인 표. 엑셀에 붙여 넣으면 칸이 나뉜다. 링크로 연 사람은 파일을 받을 수 없어 이것으로 가져간다. */
function surveyTable(s) {
  const cell = (v) => { const t = String(v == null ? "" : v).replace(/\s+/g, " ").trim(); return /^[=+\-@]/.test(t) ? "'" + t : t; }; // 엑셀이 식으로 읽지 않게
  const rows = answeredBy(s).map((u) => { const p = byId.get(u); return [...(p ? [nameOf(p), p.name, L.SEX[p.sex], p.age, regionKo(p), wayLine(p)] : ["", "", "", "", "", ""]), ...s.questions.flatMap((q, i) => { const a = s.answers[u][i]; return [...(q.options.length ? [pickText(q, a)] : []), a.ko, a.ja]; })]; });
  return [["이름", "이름(원문)", "성별", "나이", "지역", "즐기는 방식", ...s.questions.flatMap((q, i) => [...(q.options.length ? [`${i + 1}. ${q.text}`] : []), `${i + 1}. ${q.options.length ? "답" : q.text}`, `${i + 1}. 일본어 원문`])], ...rows].map((r) => r.map(cell).join("\t")).join("\n");
}
async function copySurvey() {
  const text = surveyTable(flow.sv);
  try { await navigator.clipboard.writeText(text); toast("표를 복사했어요. 엑셀이나 스프레드시트에 붙여 넣으세요."); }
  catch (e) { // 복사가 막힌 브라우저에서는 글을 내어 주고 직접 복사하게 한다
    const area = h("textarea", { readonly: true, "aria-label": "결과 표", style: "height:60vh;overflow:auto" });
    area.value = text;
    openSheet("표로 복사하기", () => [h("p", { class: "caption", text: "아래 글을 모두 골라 복사한 뒤 엑셀이나 스프레드시트에 붙여 넣으세요." }), area]);
    area.select();
  }
}
function surveyBlocks(s, pics) {
  const who = answeredBy(s).map((u) => byId.get(u)).filter(Boolean), quote = (i) => (u) => { const p = byId.get(u), a = s.answers[u][i]; return { s: "Ko", text: `“${a.ko || a.ja}” ${p ? `${nameOf(p)}, ${personLine(p)}` : ""}` }; };
  const mix = (c) => { const m = countBy(who, c); return [{ text: [...m].filter(([, n]) => n).map(([v, n]) => `${c.ko ? c.ko(v) : v} ${n}명`).join(" · ") }]; };
  return [
    { s: "Title", text: `설문 결과: ${svTitle(s)}` },
    { s: "Meta", text: `${when(s.created)} 시작 · ${s.people.length}명 중 ${who.length}명 답함 · 질문 ${s.questions.length}개` },
    { s: "Note", text: "가상의 팬에게 물은 설문입니다. 응답자는 보기를 보지 않고 말로 답했고, 그 말을 다른 Claude가 보기로 나누었습니다. 사람 수는 가상의 응답자를 센 것이며 실제 팬의 비율이 아닙니다. 구매율 같은 수치의 근거로 쓰지 않습니다." },
    { s: "H1", text: "누구에게 물었나" }, { table: [...SURVEY_CHARTS.map((c) => [c.title, mix(c)]), [`${PRESET.subject}를 아는 정도`, [{ text: AWARE[s.level] }]]] },
    ...(s.cards.length ? [{ s: "H1", text: "먼저 보여 준 자료" }] : []),
    ...s.cards.flatMap((c) => [{ s: "Ask", keep: true, runs: [{ text: c.title, b: true }] }, { text: c.body }, c.image && pics.has(c.image.id) && { image: pics.get(c.image.id), alt: `자료 이미지: ${c.title}` }, c.image && { s: "Label", text: [c.image.from && `사진: ${c.image.from}`, seenText(c.image)].filter(Boolean).join(" · ") }]),
    { s: "H1", text: "질문별 결과" },
    ...s.questions.flatMap((q, i) => {
      const t = tally(s, i), cell = (list) => [{ text: `${list.length}명` }, ...list.slice(0, 3).map(quote(i))];
      return [{ s: "H2", text: `${i + 1}. ${q.text}` }, ...(q.options.length
        ? [{ table: [...q.options.map((o, k) => [o, cell(t.by[k])]), ["보기에 없는 답", cell(t.none)], ...(t.wait.length ? [["아직 나누지 않음", [{ text: `${t.wait.length}명` }]]] : [])] }, q.multi && { s: "Meta", text: "한 사람이 여러 보기에 들어갈 수 있습니다." }]
        : answeredBy(s).slice(0, 20).map(quote(i)))];
    }),
    { s: "Meta", text: "보기마다 세 사람의 말만 옮겼습니다(보기가 없는 질문은 스무 명까지). 모든 답은 화면의 '표로 복사하기'로 가져갈 수 있습니다." },
  ].filter(Boolean);
}
async function exportSurvey() {
  const s = flow.sv, pics = new Map();
  try {
    for (const c of s.cards) { const pic = c.image && (await docxPicture(c.image).catch(() => null)); if (pic) pics.set(pic.key, pic); }
    await downloads.save({ filename: `설문_${svTitle(s).slice(0, 30)}_${stamp(s.created).slice(0, 10)}.docx`.replace(/[\\/:*?"<>|]/g, " "), data: makeDocx(surveyBlocks(s, pics)) });
    toast("Word 문서를 저장했어요.");
  } catch (e) { if (!e || e.code !== "declined") toast("이 화면에서는 파일을 받을 수 없어요. '표로 복사하기'를 써 주세요."); }
}

// ── 연결 ─────────────────────────────────────────────────────────────────────
function startSurvey() {
  $("sv-level").replaceChildren(...AWARE.map((name, i) => h("option", { value: String(i), text: name })));
  $("sv-count").replaceChildren(...SV.counts.map((n) => h("option", { value: String(n), text: `${n}개` })));
  $("sv-count").value = "5";
  $("sv-topic").addEventListener("input", (e) => { flow.sv.topic = e.target.value; $("sv-draft-note").textContent = ""; });
  $("sv-level").addEventListener("change", (e) => { flow.sv.level = +e.target.value; });
  $("sv-draft").addEventListener("click", draftSurvey);
  $("sv-try").addEventListener("click", () => runSurvey(SV.trial));
  $("sv-go").addEventListener("click", () => runSurvey());
  $("rs-stop").addEventListener("click", () => talk.ctl && talk.ctl.abort());
  $("rs-copy").addEventListener("click", copySurvey);
  loadShelf();
}
