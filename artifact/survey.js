// 설문: 같은 질문을 여러 명(20~300명)에게 묻는다. 홈 → 1 사람 → 2 설문(질문 정하기) → 3 결과(답을 받으며 바로 센다).
// 참가자에게는 보기를 보여 주지 않고 말로 답하게 한다. 보기는 먼저 받은 답을 듣고 따로 부른 Claude 가 짓고, 말을 보기로 나누는 일도 따로 부른 Claude 가 답만 보고 한다.
// 참가자가 보기를 본 적이 없으므로, 보기는 언제 고쳐도 다시 묻지 않고 나누기만 다시 하면 된다.
// 화면을 연 사람의 Claude 로 돌아간다. 버튼 한 번에 세 명씩 차례로 묻고, 제한에 걸리면 멈춘다. 스스로 다시 부르지 않는다.
// app.js 의 flow·pool·byId·sample·db·h·$·btn·toast 와 talk.js·cards.js 의 부품을 그대로 쓴다.
"use strict";

const SV = { size: 200, sizes: [20, 50, 100, 200, 300], counts: [3, 5, 7, 10], questions: 10, options: 8, cards: 3, first: 20, part: 15, batch: 40, hear: 400, read: 50000 }; // first: 먼저 묻는 사람 수(이 사람들의 답으로 보기를 짓는다), part: 문서 하나에 담는 사람 수(문서 상한 256KB. 이미 저장한 설문이 있으므로 바꾸지 않는다), batch: 한 번에 나눌 답의 수, hear: 보기를 지을 때 한 번에 읽는 답의 수, read: 요약할 때 읽는 답의 글자 수(한 번에 보낼 수 있는 글이 256KB 라, 질문과 자료를 꽉 채워도 넘지 않는 만큼)
const sv = { near: [], far: [], held: new Set(), note: "", from: null, paint: [], live: null, lost: null, drawn: "" }; // near: 이 브라우저에 저장한 설문, far: 저장소의 설문, held: 저장하는 중이거나 저장하지 못해 화면이 들고 있는 설문, from: 이번에 묻기 시작한 때, paint: 답이 올 때마다 다시 칠할 곳, live: 지금 받고 있는 요약, lost: 요약을 받지 못한 설문과 까닭 [설문, 까닭], drawn: 마지막으로 그린 요약 칸

// 추천 설문을 만들 때, 답을 듣고 보기를 지을 때, 답을 보기로 나눌 때의 지침(한국어). 첫 줄은 머리말, "- " 줄은 항목. '지침 보기' 창이 이 글을 그대로 보여 준다. 답의 모양(…_FORMAT)은 부를 때 뒤에 붙인다.
const DRAFT_PROMPT = `일본의 아이돌·K-POP 팬(18~35세)에게 할 설문의 질문을 한국어로 만들어 주세요. 응답자는 질문만 읽고 말로 답합니다. 답을 나눠 셀 보기는 답을 들은 뒤에 따로 만드니 적지 않습니다.
- 질문 하나에는 한 가지만 묻습니다. 질문만 읽어도 말로 답할 수 있게 해요체로 짧게 쓰고, "다음 중", "고르세요" 같은 말을 쓰지 않습니다.
- 조사 목적이나 바라는 결론이 드러나지 않게 씁니다. 칭찬하거나 깎아내리는 말, 답을 한쪽으로 이끄는 말을 넣지 않습니다.
- 넓은 질문에서 좁은 질문으로 갑니다. 앞 질문이 뒤 질문의 답을 미리 알려 주지 않게 합니다.
- 좋은 점만 묻지 않습니다. 마음에 드는지, 전과 다르게 느끼는지 알고 싶으면 그것을 바로 묻고, 아니라고도 편하게 답할 수 있게 씁니다.
- 몇 명이 사거나 갈지 재는 질문, 그룹을 아는지 묻는 질문은 만들지 않습니다.`;
const DRAFT_FORMAT = `질문만 담은 JSON 배열 하나만 답합니다. 예: ["질문", "질문"]`;
const OPTION_PROMPT = `아래는 설문 질문과, 사람들이 보기를 보지 않고 말로 한 답입니다. 이 답을 나눠 셀 보기를 질문마다 한국어로 지어 주세요. 뒤이어 더 많은 사람이 답하고, 그 답도 이 보기로 나눕니다.
- 보기는 답에 실제로 나온 생각을 묶어 3~7개로 짓습니다. 답의 중심이 되는 말로 나누고, 응답자가 쓴 말에 가깝게 짧게 씁니다.
- 한 사람만 말했어도 뜻이 뚜렷이 다르면 따로 둡니다. "다른 장면"처럼 남은 것을 뭉뚱그린 보기는 만들지 않습니다.
- 대부분이 한 보기에 몰릴 만큼 넓은 보기는 답 속의 차이를 찾아 나눕니다.
- 다 지은 뒤 받은 답을 하나씩 넣어 봅니다. 같은 답이 두 보기 가운데 어디로 갈지 망설여지면 둘을 하나로 합치거나 이름을 고칩니다.
- 한쪽 말만 모으지 않습니다. 크게 반기는 답, 시큰둥한 답, 맞지 않는다는 답이 들어갈 자리를 둡니다. 아직 나오지 않았어도 나올 만하면 하나 둡니다.
- "기타"와 "모르겠다"는 따로 세므로 넣지 않습니다.
- 한 사람의 답이 여러 보기에 해당할 수 있는 질문인지, 하나에만 해당하는 질문인지 표시합니다. 정도나 태도를 나눈 보기는 하나에만 해당합니다.
- 묶을 수 없을 만큼 답이 제각각인 질문은 보기를 비워 둡니다.`;
const OPTION_FORMAT = `질문 번호를 붙인 JSON 배열 하나만 답합니다. 예: [{"q":1,"options":["보기","보기","보기"],"multi":true}] (multi: 여러 보기에 해당할 수 있으면 true)`;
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
const DIGEST_PROMPT = `아래는 가상의 일본 아이돌·K-POP 팬들에게 한 설문의 결과입니다. 사람들은 보기를 보지 않고 말로 답했고, 그 말을 나중에 보기로 나눠 셌습니다. 바쁜 기획자가 1분 안에 읽을 수 있게 한국어로 요약해 주세요.
- 순서: 1) 한 줄 요약  2) 눈에 띄는 반응  3) 걸리는 점  4) 갈린 곳  5) 다음에 더 물어볼 것
- 항목마다 "1) 소제목"을 한 줄에 쓰고, 그 아래 줄부터 해요체로 내용을 씁니다. 1)은 한 문장, 나머지는 짧은 문장 두세 개입니다. 한 문장에 숫자를 두 개 넘게 넣지 않습니다. 질문을 차례로 되풀이하지 않고, 여러 질문의 답을 이어 읽었을 때 보이는 것을 씁니다.
- 사람 수는 결과에 적힌 숫자만 그대로 씁니다. 더하거나 빼서 새 숫자를 만들지 않고, 비율이나 "대부분의 팬" 같은 말로 바꾸지 않습니다. 두세 명 차이는 어느 쪽이 많다고 쓰지 않습니다.
- 실제 팬도 그렇다고 넓혀 말하지 않고, 이 응답자들이 그렇게 답했다고 씁니다. 구매나 흥행을 예측하지 않고, 기획을 어떻게 바꾸라고 권하지 않습니다.
- 싫다, 와닿지 않는다, 관심 없다는 말은 어느 질문에서 나왔든 3)에 씁니다. 한 사람만 말했어도 가장 날카로운 말을 하나 넣습니다. 걸린다는 답이 없으면 없다고 씁니다.
- 2)와 3)에는 답을 하나씩 인용합니다. 인용은 답에 적힌 한국어 문장에서 그대로 따오고, 따옴표 안의 말을 바꾸거나 이어 붙이지 않습니다. '~라면' 같은 조건이 붙은 말은 조건까지 함께 적습니다.
- 여러 사람이 같은 장면을 같은 까닭으로 말했으면 그렇다고 알리고, 5)에서 다른 자료나 질문으로 다시 확인할 것으로 둡니다.
- 5)에는 바로 물을 수 있는 질문을 두 개까지 씁니다. 바라는 답이 드러나지 않게 씁니다.
- 마크다운 기호 없이 번호와 줄바꿈만 씁니다. 줄 앞에 '-'나 '·' 같은 기호도 붙이지 않습니다.`;

// ── 설문 하나 ─────────────────────────────────────────────────────────────────
// 모양: { id, topic, level, cardIds:[자료 id], cards:[그때 보여 준 자료], questions:[{text, options, multi, mine, made, at, words}], people:[uuid], answers:{uuid:[{ja, ko, pick, of}]}, calls, started, created, digest?:{text, of, at, part} }
// failed: 답을 받지 못한 사람(다음에 물을 때 맨 뒤로 미룬다). trouble: 마지막으로 보기로 나누지 못한 까닭(고칠 때 저장소에서 읽는다). pick: 보기 번호(1부터)의 배열. [] = 보기에 없는 답, 없음 = 아직 나누지 않음. mine: 사람이 쓰거나 고친 질문(추천을 다시 받아도 남긴다)
// made: 답을 듣고 지은 보기, at: 보기를 정한 때, of: 그 답을 나눌 때의 at(다르면 옛 보기로 나눈 것이라 나누지 않은 답으로 친다), words: 답이 제각각이라 보기를 짓지 못한 질문, digest.of: 요약할 때의 상태(digestKey. 다르면 답이나 보기가 바뀌기 전의 요약이다), digest.at: 요약한 때, digest.part: 답이 많아 일부만 읽은 요약
const blankSurvey = (was) => ({ id: crypto.randomUUID(), topic: "", level: 0, cardIds: [], cards: [], questions: [], people: [], answers: {}, calls: 0, started: false, ...structuredClone(was || {}) });
const svTitle = (s) => String(s.topic || (s.questions[0] || {}).text || "설문");
const closedQs = (s) => s.questions.flatMap((q, i) => (q.options.length ? [i] : []));
const askable = (s) => s.people.filter((u) => byId.has(u) && !s.answers[u]);
const answeredBy = (s) => s.people.filter((u) => s.answers[u]);
const bareQs = (s) => s.questions.flatMap((q, i) => (q.options.length || q.words ? [] : [i])); // 답을 듣고 보기를 지을 질문
const picked = (s, u, i) => { const a = s.answers[u][i]; return a.pick && (a.of || 0) === (s.questions[i].at || 0) ? a.pick : null; };
const undone = (s, u) => closedQs(s).filter((i) => !picked(s, u, i));
const unsorted = (s) => answeredBy(s).filter((u) => undone(s, u).length);
/** 나눌 답을 한 번에 보낼 묶음으로: [[사람, [질문 번호]]] 의 배열 */
function sortGroups(s, skip) {
  const out = [];
  let size = Infinity;
  for (const u of answeredBy(s)) {
    const qs = skip && skip.has(u) ? [] : undone(s, u);
    if (!qs.length) continue;
    if (size + qs.length > SV.batch) { out.push([]); size = 0; }
    out.at(-1).push([u, qs]);
    size += qs.length;
  }
  return out;
}
/** n 명에게 더 물을 때 부르는 횟수: 한 사람에 한 번, 보기를 짓는 한 번, 답을 나누는 몇 번, 마지막 사람까지 물으면 요약 한 번 */
function svCalls(s, n) {
  const bare = bareQs(s).length, done = answeredBy(s), all = closedQs(s).length + bare;
  if (!n && !bare) return sortGroups(s).length;
  const sort = n * all + done.reduce((sum, u) => sum + bare + undone(s, u).length, 0);
  return n + (bare && n + done.length ? 1 : 0) + (n && n >= askable(s).length ? 1 : 0) + (all ? Math.ceil(sort / (Math.floor(SV.batch / all) * all)) : 0);
}
const svTurns = (s) => [...s.cards.map((card) => ({ kind: "card", card })), ...(answeredBy(s).length ? [{ kind: "say" }] : [])]; // 자료를 보내는 부품(material·noteSeen)이 대화 기록의 모양을 받는다
const plainSurvey = ({ job, ...data }) => ({ ...structuredClone(data), unsaved: !!job && !!(job.saving || job.dirty.size || job.missed.size) }); // 새 버전으로 다시 열릴 때 넘기는 모양
const svStatus = (s) => { const n = s.answers ? answeredBy(s).length : s.done || 0; return `${s.people.length}명 중 ${n}명 답함 · 질문 ${s.questions.length}개`; };

// ── 저장 ─────────────────────────────────────────────────────────────────────
// 저장소에 쓸 수 있는 사람은 surveys/<id> 와 surveys/<id>/parts/<번호>(15명씩)에, 링크로 연 사람은 저장소에 쓸 수 없으므로 자기 브라우저(IndexedDB)에 둔다.
// ponytail: 두 창에서 동시에 이어 가도 답은 합쳐져 남지만, 보기와 부른 횟수는 나중에 쓴 쪽이 남는다(다른 창의 것이 새로우면 그것부터 불러온다). 여럿이 함께 돌리게 되면 문서의 acquire 로 한 창만 받게 한다.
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
const svDoc = ({ id, topic, level, cardIds, cards, questions, people, calls, created, updated, trouble = null, digest = null }, done) => structuredClone({ id, topic, level, cardIds, cards, questions, people, calls, created, updated, trouble, digest, done, started: true });

const partOf = (s, u) => Math.floor(s.people.indexOf(u) / SV.part);
/** 저장하는 일의 상태(문서에는 넣지 않는다). dirty: 써야 할 묶음, missed: 쓰지 못한 묶음, kept: 묶음마다 저장된 사람 수, born: 저장소에 목록 문서가 있다 */
function jobOf(s) {
  if (!s.job) { s.job = { dirty: new Set(), missed: new Set(), kept: {}, saving: null }; for (const u of answeredBy(s)) s.job.kept[partOf(s, u)] = (s.job.kept[partOf(s, u)] || 0) + 1; }
  return s.job;
}
async function putSurvey(s, k) {
  if (gone.has(s.id)) return void jobOf(s).missed.add(k); // 지우다 실패하면 다시 쓴다
  const main = k === "main", far = sv.far.find((d) => d.id === s.id) || {}, job = jobOf(s), part = main ? null : s.people.filter((u) => s.answers[u] && partOf(s, u) === k);
  const data = main ? svDoc(s, Math.max(Object.values(job.kept).reduce((a, b) => a + b, 0), far.done || 0)) : { answers: structuredClone(Object.fromEntries(part.map((u) => [u, s.answers[u]]))) };
  if (main && !s.local) { // 다른 창에서 나중에 한 요약과 고친 보기를 지우지 않는다
    if (digestAt(far) > digestAt(data)) data.digest = far.digest;
    data.questions = data.questions.map((q, i) => { const f = (far.questions || [])[i]; return f && (f.at || 0) > (q.at || 0) ? f : q; });
  }
  if (db && !s.local) {
    const ref = db.doc("surveys/" + s.id + (main ? "" : "/parts/" + k));
    try {
      if (main && job.born) try { await ref.update(data); } catch (e) { // 다른 창에서 지운 설문이다. 목록에 빈 설문만 남지 않게 답까지 모두 다시 쓴다
        if (!e || e.code !== "invalid_argument") throw e;
        Object.assign(job, { born: false, kept: {} });
        for (const x of [...answeredBy(s).map((u) => partOf(s, u)), "main"]) job.dirty.add(x);
      }
      else if (main) { await ref.set(data); job.born = true; }
      else try { await ref.update(data); } catch (e) { if (!e || e.code !== "invalid_argument") throw e; await ref.set(data); } // 합쳐 쓴다(다른 창이 더 받은 답을 지우지 않게). 아직 없는 묶음이면 새로 쓴다
      if (!main) job.kept[k] = part.length;
    }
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
    else if (db && !s.local && !gone.has(s.id)) job.again = setTimeout(keepSurvey, 10000, s);
    s !== flow.sv && flow.step === "home" ? renderHome() : paintResult();
  })();
}

/** 설문을 지운다. 목록에 보이는 문서를 먼저 지운다: 답부터 지우다 막히면 답을 잃은 설문이 목록에 남는다. */
async function eraseSurvey(doc) {
  const mine = [...new Set([flow.sv, ...sv.held])].filter((s) => s && s.id === doc.id && s.job);
  for (const s of mine) await s.job.saving; // 쓰고 있던 것이 지운 뒤에 도착하면 되살아난다
  if (doc.local) {
    await shelf("main", "readwrite", (o) => o.delete(doc.id));
    await shelf("parts", "readwrite", (o) => o.delete(IDBKeyRange.bound(doc.id + "/", doc.id + "/~"))).catch(() => {});
  } else if (db) {
    const parts = (await db.collection(`surveys/${doc.id}/parts`).get()).docs;
    await db.doc("surveys/" + doc.id).delete();
    for (const d of parts) await db.doc(`surveys/${doc.id}/parts/${d.id}`).delete().catch(() => {}); // ponytail: 여기서 막히면 보이지 않는 답 묶음이 저장소에 남는다. 쌓이면 주인 없는 묶음을 한꺼번에 지운다
  }
  for (const s of mine) { clearTimeout(s.job.again); sv.held.delete(s); }
  for (const k of ["near", "far"]) sv[k] = sv[k].filter((d) => d.id !== doc.id);
}
function watchSurveys() {
  db.collection("surveys").orderBy("updated", "desc").limit(20).onSnapshot((snap) => {
    sv.far = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const s = flow.sv, far = s && !s.local && sv.far.find((d) => d.id === s.id);
    if (far) jobOf(s).born = true;
    if (far && digestAt(far) > digestAt(s) && !newerOf(s)) s.digest = far.digest; // 다른 창에서 한 요약
    flow.step === "home" ? renderHome() : paintResult();
  }, () => {});
}
const loadShelf = () => shelf("main", "readonly", (o) => o.getAll()).then((list) => { sv.near = list.map((d) => ({ ...d, local: true })); if (flow.step === "home") renderHome(); }, () => {});
const digestAt = (s) => (s.digest || {}).at || 0;
/** 다른 창에서 더 물었거나 보기를 고쳐, 저장소의 것이 이 화면보다 새로운 설문 */
const newerOf = (s) => !s.local && sv.far.find((d) => d.id === s.id && ((d.done || 0) > answeredBy(s).length || (d.questions || []).some((q, i) => (q.at || 0) > ((s.questions[i] || {}).at || 0))));
const nowFor = (q) => Math.max(Date.now(), (q.at || 0) + 1); // 시계가 빠른 다른 컴퓨터에서 고친 뒤에도 나중 것이 이긴다
/** 홈에 보일 설문. 같은 설문이 두 곳에 있으면 나중에 저장한 것 */
function surveyList() {
  const seen = new Set(), cur = flow.sv && flow.sv.started && (talk.ctl || !newerOf(flow.sv)) ? [flow.sv] : [];
  return [...cur, ...sv.held, ...[...sv.near, ...sv.far].sort((a, b) => String(b.updated).localeCompare(String(a.updated)))].filter((d) => !gone.has(d.id) && !seen.has(d.id) && seen.add(d.id));
}

async function openSurvey(doc) {
  if (flow.sv && flow.sv.id === doc.id && (talk.ctl || !newerOf(flow.sv))) return go("result");
  if (talk.ctl) return toast(BUSY);
  const was = flow, step = flow.step, open = (s) => { leaveSession(); flow = { ...blankFlow("survey"), far: 2, sv: s }; go("result"); };
  if (sv.held.has(doc)) return open(doc);
  let parts = null;
  try { parts = doc.local ? await shelf("parts", "readonly", (o) => o.getAll(IDBKeyRange.bound(doc.id + "/", doc.id + "/~"))) : (await db.collection(`surveys/${doc.id}/parts`).get()).docs.map((d) => d.data()); } catch (e) {}
  const answers = Object.assign({}, ...structuredClone(parts || []).map((x) => x.answers));
  if (talk.ctl || flow !== was || flow.step !== step || gone.has(doc.id)) return; // 읽는 사이에 다른 것을 시작했거나 지웠다
  if (!parts || Object.keys(answers).length < (doc.done || 0)) return toast("답을 다 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요."); // 덜 받은 채로 이어 가면 저장된 답을 덮어쓴다
  const s = { ...blankSurvey(doc), answers };
  jobOf(s).born = !doc.local;
  open(s);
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
  flow.sv = blankSurvey({ topic: s.topic, level: s.level, cardIds: s.cardIds, people: people || s.people, questions: s.questions.map(({ made, at, words, ...q }) => ({ ...q, options: made && !people ? [] : q.options, made: !!made && !!people, mine: true })) }); // 사람만 바꾸면 견줄 수 있게 보기도 그대로 쓴다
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
    !s.started && (!some || bareQs(s).length > 0) && h("p", { class: "caption", text: some ? "보기는 먼저 받은 답을 듣고 만들어요. 직접 정하려면 질문을 눌러 적어 주세요." : "추천받은 질문도 하나씩 고칠 수 있어요." }),
    some && h("ol", { class: "asks" }, s.questions.map((q, i) => svRow(s, q, i))),
    !s.started && s.questions.length < SV.questions && h("div", {}, btn(some ? "질문 추가" : "질문 직접 쓰기", () => { s.questions.push({ text: "", options: [], multi: false, mine: true }); svEdit(s.questions.length - 1); }, "", { "data-k": "add" })));
  for (const a of $("sv-list").querySelectorAll("textarea")) grow(a);
  paintAsk();
  $("sv-all").hidden = n <= SV.first;
  $("sv-go").disabled = $("sv-all").disabled = busy;
}
/** 묻기 버튼의 횟수와 그 옆의 알림. 보기를 적는 동안에도 횟수가 바뀐다. */
function paintAsk() {
  const s = flow.sv, n = s.people.length;
  $("sv-go").textContent = `${n > SV.first ? "먼저 " : ""}${Math.min(n, SV.first)}명에게 묻기 · Claude 약 ${svCalls(s, Math.min(n, SV.first))}회`;
  $("sv-all").textContent = `${n}명 모두에게 · Claude 약 ${fmt(svCalls(s, n))}회`;
  $("sv-note").textContent = sv.note || (n > SV.first ? "나머지는 결과를 보고 이어서 물어요." : "");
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
      h("span", { text: String(i + 1) }), h("span", { text: q.text || "(비어 있는 질문)" }), q.options.length > 0 && h("span", { class: "caption", text: `${q.multi ? "여러 개에 해당할 수 있음" : "하나에 해당"}: ${q.options.join(" / ")}` })));
  }
  const area = (k, value, name, hint, oninput) => { const a = h("textarea", { rows: 1, maxlength: 1000, "data-k": k, "aria-label": `질문 ${i + 1}: ${name}`, placeholder: hint, oninput: () => { oninput(a.value); q.mine = true; sv.note = ""; paintAsk(); grow(a); } }); a.value = value; return a; };
  const move = (by) => { const at = list.indexOf(q), to = at + by; [list[to], list[at]] = [list[at], list[to]]; flow.edit = to; renderSurvey(); }; // 고치는 사이에 추천이 도착하면 순서가 바뀌므로 누를 때 찾는다
  return h("li", { class: "editing" }, area("area", q.text, "물어볼 말", "물어볼 말을 적어 주세요.", (v) => { q.text = v; }),
    h("p", { class: "caption", text: `보기 (한 줄에 하나, ${SV.options}개까지, 참가자에게는 보이지 않아요)` }),
    area("opts", q.options.join("\n"), "보기", "비워 두면 답을 듣고 만들어요.", (v) => { q.options = cleanOptions(v.split("\n")); q.made = false; }),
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
    const list = (Array.isArray(out) ? out : (out && out.questions) || []).map((q) => String((typeof q === "string" ? q : q && q.text) || "").trim()).filter(Boolean)
      .map((text) => ({ text: text.slice(0, 1000), options: [], multi: false, mine: false })).slice(0, n);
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
  const { text, truncated } = await sample(`${rulesFor(p, false, s.level)}\n\n${guideText(GUIDE.survey)}\n\n${sheet}\n\n【アンケート】\n${s.cards.length ? `はじめに、次の資料を見せられました。\n${s.cards.map((c) => cardText(c, ref)).join("\n\n")}\n\n` : ""}${s.questions.map((q, i) => `【${i + 1}】${q.text}`).join("\n")}\n\n全${s.questions.length}問に、上の形式で答えてください。\n今日の番号: ${Math.floor(Math.random() * 100)}`, // 어떤 태도로 답할지는 모델이 아니라 이 번호가 정한다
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
const oneLine = (t) => String(t).replace(/\s+/g, " "), saidText = (s, u, i) => oneLine(s.answers[u][i].ko || s.answers[u][i].ja);
const seenCards = (s) => (s.cards.length ? `\n\n[응답자가 본 자료]\n${s.cards.map((c) => cardText(c)).join("\n\n")}` : "");
/** 답을 듣고 보기를 짓는다. 답의 글과 모두가 본 자료의 글만 넘긴다. → [[질문 번호, 보기들, 여러 개인지]]. 대답에 빠진 질문은 뺀다. */
async function hearOptions(s, qs, signal) {
  const all = answeredBy(s), missed = (u, i) => { const p = picked(s, u, i); return !!p && !p.length; };
  const list = (i) => [...all.filter((u) => missed(u, i)), ...all.filter((u) => !missed(u, i))].slice(0, Math.floor(SV.hear / qs.length)); // 지금 보기에 없던 답부터 읽는다
  s.calls++;
  const out = await sample.json(`${OPTION_PROMPT}\n\n${OPTION_FORMAT}${seenCards(s)}\n\n${qs.map((i) => `[질문 ${i + 1}] ${oneLine(s.questions[i].text)}\n${list(i).map((u) => "- " + saidText(s, u, i)).join("\n")}`).join("\n\n")}`, { cache: false, modelTier: "default", signal });
  const rows = (Array.isArray(out) ? out : [out]).filter((r) => r && Array.isArray(r.options)), got = qs.flatMap((i, n) => { const r = rows.find((x) => +x.q === i + 1) || (rows.length === qs.length && !rows.some((x) => x.q) && rows[n]); return r ? [[i, cleanOptions(r.options), r.multi !== false]] : []; });
  if (!got.length) throw { code: "invalid_json" };
  return got;
}
/** 답을 보기로 나눈다. 답의 글과 모두가 본 자료의 글만 넘기고, 누구의 답인지는 넘기지 않는다. */
async function sortSome(s, group, signal) {
  const qs = [...new Set(group.flatMap(([, list]) => list))].sort((a, b) => a - b);
  s.calls++;
  const { text, truncated } = await sample(`${SORT_PROMPT}\n\n${SORT_FORMAT}${seenCards(s)}\n\n[질문과 보기]\n${qs.map((i) => { const q = s.questions[i]; return `${i + 1}. ${oneLine(q.text)} (${q.multi ? "여러 개 고를 수 있음" : "하나만"})\n${q.options.map((o, k) => `   ${k + 1}) ${o}`).join("\n")}`; }).join("\n")}\n\n[답] 번호는 "사람-질문"입니다.\n${group.flatMap(([u, list], n) => list.map((i) => `${n + 1}-${i + 1}: ${saidText(s, u, i)}`)).join("\n")}`, { cache: false, modelTier: "default", signal });
  const picks = readPicks(text);
  if (truncated) picks.delete([...picks.keys()].at(-1)); // 끊긴 마지막 줄은 덜 적힌 것일 수 있다
  let read = 0;
  group.forEach(([u, list], n) => list.forEach((i) => {
    const pick = picks.get(`${n + 1}-${i + 1}`), q = s.questions[i];
    if (!pick) return;
    read++;
    const ok = [...new Set(pick)].filter((k) => k >= 1 && k <= q.options.length);
    Object.assign(s.answers[u][i], { pick: q.multi ? ok : ok.slice(0, 1), of: q.at || 0 });
  }));
  if (!read) throw { code: "unreadable", text };
}

/** 버튼 한 번에 limit 명까지. 세 명씩 동시에 묻고, 답이 모이면 보기를 짓고, 그때그때 보기로 나눈다. */
/** 요약에 넘길 글: 질문마다 보기와 사람 수, 그렇게 나눈 답. 답이 너무 많으면 보기마다 한 사람씩 돌아가며 담아, 적게 나온 답도 빠지지 않게 한다. */
function digestInput(s) {
  const rows = s.questions.flatMap((q, i) => { const t = tally(s, i); return q.options.length ? [...q.options.map((o, k) => [i, o, t.by[k]]), [i, "보기에 없는 답", t.none]] : [[i, "보기로 나누지 않은 답", answeredBy(s)]]; });
  const said = rows.map(() => []), most = Math.max(...rows.map((r) => r[2].length));
  let room = SV.read, part = false;
  for (let k = 0; k < most; k++) rows.forEach(([i, , who], r) => { if (!who[k]) return; const t = saidText(s, who[k], i); if ((room -= t.length) > 0) said[r].push(t); else part = true; });
  return { part, input: `${DIGEST_PROMPT}\n\n[주제] ${oneLine(s.topic) || "(없음)"}\n[응답자] ${answeredBy(s).length}명${part ? "\n[알림] 답이 많아 보기마다 일부만 실었습니다. 사람 수는 모두 센 것입니다. 실리지 않은 답이 있으므로, 그런 답이 없다거나 한 사람뿐이라고 쓰지 않습니다." : ""}${seenCards(s)}\n\n${s.questions.map((q, i) => `[질문 ${i + 1}] ${oneLine(q.text)}${q.options.length ? (q.multi ? " (한 사람이 여러 보기에 들어갈 수 있음)" : " (한 사람에 하나)") : ""}\n${rows.flatMap((r, n) => (r[0] === i ? [`${r[1]}: ${r[2].length}명`, ...said[n].map((t) => "- " + t)] : [])).join("\n")}`).join("\n\n")}` };
}
const canDigest = (s) => answeredBy(s).length > 0 && !unsorted(s).length && !bareQs(s).length;
const digestKey = (s) => JSON.stringify([answeredBy(s).length, unsorted(s).length, s.questions.map((q) => q.at || 0)]);
async function digestSurvey(s, signal) {
  const { input, part } = digestInput(s), of = digestKey(s);
  s.calls++;
  sv.live = "";
  paintResult();
  try {
    const { text, truncated } = await sample(input, { cache: false, modelTier: "default", signal, onText: (e) => { sv.live = e.text; if (flow.sv === s) paintDigest(); } });
    if (truncated || !String(text || "").trim()) throw { code: "invalid_json" };
    s.digest = { text: text.trim().replace(/\\(?=["'])/g, ""), of, at: Math.max(Date.now(), digestAt(s) + 1), part }; // 시계가 빠른 다른 컴퓨터의 옛 요약에 지지 않게
  } catch (e) { // 답은 다 받았으므로 까닭은 요약 칸에 적는다
    if (!signal.aborted) sv.lost = [s, e && e.reason === "usage_limit" ? "Claude 사용량이 다시 찬 뒤에 눌러 주세요." : e && e.code === "prompt_too_large" ? "답과 자료가 너무 길어요." : e && SV_STOP.includes(e.code) ? errorText(e) : "다시 눌러 주세요."];
  }
  sv.live = null;
}

/** limit: 이번에 물을 사람 수, hear: 보기가 없는 질문의 보기를 지을지, sum: 다 묻지 않았어도 요약할지 */
async function runSurvey(limit = Infinity, hear = true, sum = false) {
  const s = flow.sv;
  if (talk.ctl) return toast(BUSY);
  if (!s.started) {
    sv.note = svProblem(s);
    if (sv.note) return renderSurvey();
  }
  if (s.started && newerOf(s)) { await openSurvey(newerOf(s)); return flow.sv !== s ? toast("다른 창에서 바뀐 것이 있어 그것을 불러왔어요. 이어서 하려면 한 번 더 눌러 주세요.") : undefined; }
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
  const late = new Set(s.failed), todo = askable(s).sort((a, b) => late.has(a) - late.has(b)).slice(0, limit), tried = new Set();
  sv.from = { at: Date.now(), n: answeredBy(s).length, all: todo.length };
  sv.lost = null;
  go("result");
  let stop = null, heard = hear ? 0 : 2; // heard: 0 보기를 짓기 전, 1 짓는 중, 2 지었거나 짓지 못함
  const miss = { ask: 0, sort: 0 };
  const attempt = async (job, u) => {
    const kind = u ? "ask" : "sort";
    try { await job(); miss[kind] = 0; } catch (e) {
      const code = signal.aborted ? "cancelled" : (e && e.code) || "upstream_error";
      if (code === "images_unavailable") imgLimits = null;
      if (code === "image_rejected") lostImages.add(talk.sent.at(-1));
      if (SV_STOP.includes(code)) return void (stop ||= { code, reason: e && e.reason }, paintResult());
      if (u) s.failed = [...new Set([...(s.failed || []), u])];
      if (++miss[kind] >= 3) stop ||= { code: "missed", asked: !!u };
    }
    paintResult();
  };
  const shut = () => (stop && stop.code !== "missed") || miss.sort >= 3; // 답을 못 받는 사람이 잇달아도, 이미 받은 답은 나눈다
  const noting = async (job) => { try { await job(); } catch (e) { if (!signal.aborted) s.trouble = { at: new Date().toISOString(), code: String((e && e.code) || e), message: String((e && e.message) || "").slice(0, 300), text: String((e && e.text) || "").slice(0, 300) }; throw e; } };
  const hearDue = async (least) => {
    const qs = bareQs(s);
    if (heard || shut() || !qs.length || answeredBy(s).length < least) return;
    heard = 1;
    await attempt(() => noting(async () => {
      for (const [i, options, multi] of await hearOptions(s, qs, signal)) Object.assign(s.questions[i], options.length > 1 ? { options, multi, made: true, at: nowFor(s.questions[i]) } : { words: true });
      keepSurvey(s);
      if (flow.step === "result") renderResult();
    }));
    heard = 2;
  };
  const sortDue = async (last) => {
    if (shut() || (heard < 2 && bareQs(s).length)) return false;
    const groups = sortGroups(s, tried);
    if (groups.length < (last ? 1 : 2)) return false; // 묻는 동안에는 한 묶음이 다 찼을 때만
    groups[0].forEach(([u]) => tried.add(u)); // 못 나눈 답을 이번에 다시 부르지 않는다
    await attempt(() => noting(async () => { await sortSome(s, groups[0], signal); keepSurvey(s, groups[0].map(([u]) => u)); }));
    return true;
  };
  const crew = (work) => Promise.all(Array.from({ length: AT_ONCE }, work));
  await crew(async () => { while (todo.length && !stop) { const u = todo.shift(); await attempt(async () => { await askOne(s, u, signal); keepSurvey(s, [u]); }, u); await hearDue(SV.first); await sortDue(); } });
  await hearDue(stop && askable(s).some((u) => !(s.failed || []).includes(u)) ? SV.first : 1); // 막혀서 멈췄고 물을 사람이 남았으면, 몇 명의 답만으로 짓지 않는다
  await crew(async () => { while (await sortDue(true)); });
  if (!unsorted(s).length && !bareQs(s).length) delete s.trouble;
  const all = sv.from.all && askable(s).every((u) => (s.failed || []).includes(u)) && (s.digest || {}).of !== digestKey(s); // 끝내 답하지 않는 사람은 기다리지 않는다
  if ((!stop || stop.asked) && (sum || all) && canDigest(s)) { // 마지막 사람까지 물었으면 이어서 요약한다
    await digestSurvey(s, signal);
    if (signal.aborted) stop = { code: "cancelled" };
  }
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
  for (const u of answeredBy(s)) { const pick = picked(s, u, i); if (!pick) wait.push(u); else if (!pick.length) none.push(u); else for (const k of pick) by[k - 1].push(u); }
  return { by, none, wait };
}

function renderResult() {
  const s = flow.sv;
  if (!s || !s.started) return go(s && s.people.length ? "survey" : "people");
  sv.paint = [];
  $("rs-title").textContent = svTitle(s);
  $("rs-list").replaceChildren(...s.questions.map((q, i) => {
    const head = h("h2", { text: `${i + 1}. ${q.text}` }), edit = h("button", { type: "button", class: "mini", text: q.options.length ? "보기 고치기" : "보기 쓰기", "aria-label": `질문 ${i + 1} ${q.options.length ? "보기 고치기" : "보기 쓰기"}`, onclick: () => editOptions(i) });
    sv.paint.push(() => { edit.hidden = !!talk.ctl || !answeredBy(s).length; });
    if (!q.options.length) {
      const some = h("div", { class: "said-some" }), all = btn("", () => openAnswers(q.text, i, answeredBy(s)));
      sv.paint.push(() => { const list = answeredBy(s); some.replaceChildren(...list.slice(0, 3).map((u) => h("p", { text: `“${s.answers[u][i].ko || s.answers[u][i].ja}”` }))); all.textContent = `답 ${list.length}개 모두 보기`; all.hidden = !list.length; });
      return h("section", { class: "result" }, head, some, h("div", { class: "res-foot" }, h("p", { class: "caption", text: q.words ? "답이 제각각이라 보기로 묶지 않았어요." : "답이 모이면 듣고 보기를 만들어요." }), edit), h("div", {}, all));
    }
    const row = (name, pick, cls) => {
      const fill = h("span", { class: "bar-fill" }), val = h("span", { class: "val" }), el = h("button", { type: "button", class: "res" + (cls || ""), onclick: () => openAnswers(name, i, pick()) }, h("span", { class: "t", text: name }), h("span", { class: "track" }, fill), val);
      sv.paint.push(() => { const n = pick().length, all = answeredBy(s).length, wait = tally(s, i).wait.length; fill.style.width = (all ? (n / all) * 100 : 0) + "%"; val.textContent = all && wait === all && !n ? "–" : `${n}명`; el.disabled = !n; }); // 아직 하나도 나누지 않았으면 0명이라고 적지 않는다
      return h("li", {}, el);
    };
    const wait = row("아직 나누지 않은 답", () => tally(s, i).wait, " none");
    sv.paint.push(() => { wait.hidden = !!talk.ctl || !tally(s, i).wait.length; }); // 받는 동안에는 줄이 들락거려 자리가 밀리지 않게 감춘다
    return h("section", { class: "result" }, head, h("ul", { class: "res-list" }, wait, q.options.map((o, k) => row(o, () => tally(s, i).by[k])), row("보기에 없는 답", () => tally(s, i).none, " none")), h("div", { class: "res-foot" }, q.multi && h("p", { class: "caption", text: "한 사람이 여러 보기에 들어갈 수 있어요." }), edit));
  }));
  paintResult();
}
const freshDigest = (s) => !!s.digest && s.digest.of === digestKey(s);
/** 결과 옆의 '한눈에 보기'. 설문이 끝나면 저절로 채워지고, 그 전이나 보기를 고친 뒤에는 버튼으로 다시 받는다. */
function paintDigest() {
  const s = flow.sv, busy = !!talk.ctl, live = sv.live !== null, can = !busy && canDigest(s), d = s.digest, text = live ? sv.live : d && d.text;
  const lost = !live && sv.lost && sv.lost[0] === s && `요약을 받지 못했어요. ${sv.lost[1]}`, old = !live && d && !freshDigest(s) && "답이나 보기가 바뀌기 전의 요약이에요.";
  const note = live ? "" : [old, lost].filter(Boolean).join(" ") || (d ? `${d.part ? "답이 많아 보기마다 고르게 일부만 읽었어요. " : ""}Claude가 쓴 요약이라, 중요한 내용은 ${closedQs(s).length ? "보기를 눌러 " : ""}원래 답을 확인해 주세요.` : "");
  const hint = live ? "답을 읽고 있어요…" : can ? "결과를 읽고 짧게 요약해 드려요." : "설문이 끝나면 여기에 결과를 요약해 드려요.", go = can ? `${d ? "다시 " : askable(s).length ? "지금까지의 답 " : ""}요약하기 · Claude 1회` : "";
  const drawn = JSON.stringify([text, note, hint, go]);
  if (sv.drawn === drawn) return; // 답이 올 때마다 다시 그리면 끌어 고른 글이 풀리고, 화면 낭독기가 같은 말을 되풀이한다
  sv.drawn = drawn;
  $("rs-digest").classList.toggle("idle", !text && !live && !can);
  $("dg-out").replaceChildren(...(text ? summaryNodes(text, "h3") : [h("p", { class: "caption", text: hint })]));
  $("dg-note").textContent = note;
  $("dg-go").hidden = !go;
  $("dg-go").textContent = go;
}
/** 답이 올 때마다: 막대와 숫자, 진행, 버튼만 바꾼다. 읽던 자리와 누르던 버튼은 그대로 있다. */
function paintResult() {
  const s = flow.sv;
  if (flow.step !== "result" || !s || !s.started) return;
  for (const f of sv.paint) f();
  paintDigest();
  const n = answeredBy(s).length, rest = askable(s).length, left = unsorted(s).length, busy = !!talk.ctl && talk.where === "rs", main = $("rs-main"), second = $("rs-second"), word = downloads && n > 0;
  const got = sv.from ? n - sv.from.n : 0, min = got >= 3 ? Math.ceil(((sv.from.all - got) * (Date.now() - sv.from.at)) / got / 60000) : 0;
  $("rs-meta").textContent = `가상의 팬 ${s.people.length}명 중 ${n}명이 답했어요(실제 팬의 비율이 아니에요).`;
  Object.assign($("rs-bar"), { max: s.people.length, value: n });
  $("rs-stop").hidden = !busy;
  const set = (el, text, act) => { el.hidden = busy || !text; if (text) el.textContent = text; el.onclick = act; };
  const bare = n > 0 && bareQs(s).length > 0, more = (bareQs(s).length || !n) && n < SV.first ? Math.min(rest, SV.first - n) : rest; // 아무도 답하지 않았거나 보기를 짓기 전이면 먼저 물을 사람부터 채운다
  const ask = [more < rest ? `먼저 ${n + more}명까지 ${n ? "이어서 " : ""}묻기 · Claude 약 ${svCalls(s, more)}회` : `남은 ${rest}명에게 이어서 묻기 · Claude 약 ${fmt(svCalls(s, rest))}회`, () => runSurvey(more)];
  const sort = [bare ? `받은 답으로 보기 만들기 · Claude 약 ${svCalls(s, 0)}회` : `답 ${left}개를 보기로 나누기 · Claude ${svCalls(s, 0)}회`, () => runSurvey(0)], doc = ["Word로 받기", exportSurvey];
  const first = bare ? !rest || n >= SV.first : left && (left === n || !rest); // 하나도 나누지 못했으면 더 묻기 전에 나누기부터
  const todo = [first && sort, rest && ask, !first && bare && sort, word && doc].filter(Boolean);
  set(main, ...(todo[0] || ["표로 복사하기", copySurvey]));
  set(second, ...(todo[1] || [""]));
  const lost = jobOf(s).missed.size > 0;
  $("rs-copy").hidden = busy || !n || main.onclick === copySurvey || (!second.hidden && !lost); // 아래 줄의 버튼은 둘까지만. 저장하지 못했으면 복사할 수 있어야 한다
  $("rs-note").setAttribute("aria-live", busy ? "off" : "polite"); // 답이 올 때마다 읽어 주지 않게
  $("rs-note").textContent = busy ? `${lost ? "답을 저장하지 못하고 있어요. " : ""}Claude ${fmt(s.calls)}회${min ? ` · ${min}분쯤 남음` : ""} · 화면을 닫으면 멈춰요`
    : [sv.note || (newerOf(s) ? "다른 창에서 바뀐 것이 있어요. 홈에서 다시 열면 보여요." : bare && n >= SV.first ? "아직 보기를 만들지 못했어요." : left > 0 ? `${left}명의 답을 아직 보기로 나누지 못했어요.` : rest > 0 && s.questions.some((q) => q.at) && "보기에 고칠 것이 있으면 고친 뒤 이어서 물어보세요."), lost ? "답을 저장하지 못했어요. 화면을 닫기 전에 표로 복사해 두세요." : s.local && "이 브라우저에만 저장돼 있어요."].filter(Boolean).join(" ") || (s.digest ? (matchMedia("(max-width: 1099px)").matches ? "결과 요약은 맨 위에 있어요." : "") : closedQs(s).length ? "보기를 누르면 그렇게 나눈 답을 볼 수 있어요." : "");
}

/** 보기 고치기. 참가자는 보기를 본 적이 없으므로 다시 묻지 않고, 그 질문의 답만 새 보기로 다시 나눈다. */
function editOptions(i) {
  const s = flow.sv, q = s.questions[i], n = answeredBy(s).length, HEAR = "답을 듣고 다시 만들기 · Claude 1회";
  let heard = q.made ? q.options.join("\n") : null; // 답을 듣고 지은 그대로인 글
  const area = h("textarea", { rows: 6, maxlength: 1000, "aria-label": "보기", oninput: () => { note.textContent = ""; grow(area); } }), many = h("input", { type: "checkbox", checked: q.options.length ? q.multi : true }), note = h("p", { class: "caption", role: "status" });
  area.value = q.options.join("\n");
  const hear = btn(HEAR, async () => {
    if (talk.ctl) return talk.where === "opt" ? talk.ctl.abort() : toast(BUSY);
    if (!sample) return void (note.textContent = sample === undefined ? "Claude에 연결하는 중이에요. 잠시 뒤 다시 눌러 주세요." : errorText({ code: "not_granted" }));
    const ctl = talk.ctl = new AbortController();
    talk.where = "opt";
    hear.textContent = "답을 읽고 있어요. 멈추기";
    note.textContent = "";
    done.disabled = area.readOnly = true;
    $("sheet").addEventListener("close", () => ctl.abort(), { once: true });
    try {
      const [[, options, multi]] = await hearOptions(s, [i], ctl.signal);
      if (options.length < 2) throw { code: "invalid_json" };
      area.value = options.join("\n");
      many.checked = multi;
      heard = area.value;
      grow(area);
      note.textContent = "새로 만들었어요. 고칠 것이 있으면 고친 뒤 나눠 주세요.";
    } catch (e) { note.textContent = ctl.signal.aborted ? "" : e && e.code === "invalid_json" ? "보기를 받지 못했어요. 다시 눌러 주세요." : errorText(e); }
    talk.ctl = null;
    hear.textContent = HEAR;
    done.disabled = area.readOnly = false;
    if (flow.step === "result") paintResult();
  });
  const calls = sortGroups({ ...s, questions: s.questions.map((x, k) => (k === i ? { ...x, options: ["", ""], at: -1 } : x)) }).length;
  const done = btn(`이 보기로 다시 나누기 · Claude ${calls}회`, async () => {
    const options = cleanOptions(area.value.split("\n"));
    if (options.length < 2) { note.textContent = "보기를 두 개 이상 적어 주세요."; return area.focus(); }
    $("sheet").close();
    if (newerOf(s)) { await openSurvey(newerOf(s)); return flow.sv !== s ? toast("다른 창에서 바뀐 것이 있어 그것을 불러왔어요. 보기를 다시 고쳐 주세요.") : undefined; }
    Object.assign(q, { options, multi: many.checked, made: options.join("\n") === heard, at: nowFor(q) });
    delete q.words;
    keepSurvey(s);
    runSurvey(0, false);
  }, "primary");
  openSheet("보기 고치기", () => [h("p", { text: q.text }), h("div", { class: "field" }, h("span", { class: "caption", text: `한 줄에 하나씩 ${SV.options}개까지 적어요. 다시 묻지 않고 받은 답 ${n}개만 새 보기로 나눠요.` }), area),
    h("label", { class: "check" }, many, "답 하나가 여러 보기에 해당할 수 있어요"), h("div", { class: "opt-acts" }, hear, done), note]);
  grow(area);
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
const pickText = (s, u, i) => { const pick = picked(s, u, i); return !pick ? "(아직 나누지 않음)" : pick.map((k) => s.questions[i].options[k - 1]).join(" / ") || "보기에 없는 답"; };
/** 한 줄에 한 사람인 표. 엑셀에 붙여 넣으면 칸이 나뉜다. 링크로 연 사람은 파일을 받을 수 없어 이것으로 가져간다. */
function surveyTable(s) {
  const cell = (v) => { const t = String(v == null ? "" : v).replace(/\s+/g, " ").trim(); return /^[=+\-@]/.test(t) ? "'" + t : t; }; // 엑셀이 식으로 읽지 않게
  const rows = answeredBy(s).map((u) => { const p = byId.get(u); return [...(p ? [nameOf(p), p.name, L.SEX[p.sex], p.age, regionKo(p), wayLine(p)] : ["", "", "", "", "", ""]), ...s.questions.flatMap((q, i) => { const a = s.answers[u][i]; return [...(q.options.length ? [pickText(s, u, i)] : []), a.ko, a.ja]; })]; });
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
    { s: "Note", text: `가상의 팬에게 물은 설문입니다. 응답자는 보기를 보지 않고 말로 답했고, 그 말을 다른 Claude가 보기로 나누었습니다.${s.questions.some((q) => q.at) ? " 보기는 받은 답을 듣고 정했습니다." : ""} 사람 수는 가상의 응답자를 센 것이며 실제 팬의 비율이 아닙니다. 구매율 같은 수치의 근거로 쓰지 않습니다.` },
    { s: "H1", text: "누구에게 물었나" }, { table: [...SURVEY_CHARTS.map((c) => [c.title, mix(c)]), [`${PRESET.subject}를 아는 정도`, [{ text: AWARE[s.level] }]]] },
    ...(s.digest ? [{ s: "H1", text: "한눈에 보기" }, ...summaryLines(s.digest.text).map((l) => ({ keep: l.head, runs: [{ text: l.text, b: l.head }] })), { s: "Meta", text: `Claude가 답을 읽고 쓴 요약입니다.${!freshDigest(s) ? " 답이나 보기가 바뀌기 전에 쓴 것입니다." : ""}${s.digest.part ? " 답이 많아 보기마다 고르게 일부만 읽었습니다." : ""}` }] : []),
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
  $("sv-go").addEventListener("click", () => runSurvey(SV.first));
  $("sv-all").addEventListener("click", () => runSurvey());
  $("rs-stop").addEventListener("click", () => talk.ctl && talk.ctl.abort());
  $("rs-copy").addEventListener("click", copySurvey);
  $("dg-go").addEventListener("click", () => runSurvey(0, false, true));
  loadShelf();
}
