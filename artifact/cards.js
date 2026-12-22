// 자료 카드(대화 중에 참가자에게 보여 줄 글과 이미지)와 사람별로 TWS를 아는 정도.
// app.js 의 db·h·$·openSheet 를 쓴다. 카드와 아는 정도는 저장소(cards, aware)에 둔다.
// 아는 정도의 내용은 카드가 정한다: 카드마다 "어느 정도부터 이미 아는 내용인지"를 적어 두면, 그 이상인 사람은 대화 전부터 그 카드를 안다.
"use strict";

const AWARE = ["전혀 모름", "이름만 들어 봄", "노래 한두 곡 앎", "가볍게 챙겨 봄", "열성 팬"];
const JA_AWARE = ["", "名前を聞いたことがある程度", "曲を1〜2曲知っている程度", "ゆるく追っている程度（熱心なファンではない）", "いちばん応援しているグループで、新しい曲や動画は欠かさず追っている"];
const IMG_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

let cards = [], cardsLoaded = false, assets = null, imgLimits = null; // imgLimits: 이 화면에서 Claude 에게 이미지를 보낼 수 있을 때만 값이 있다
const aware = new Map();      // uuid → 1~4 (없으면 0 = 전혀 모름)
const awareSaving = new Map(); // 저장하는 중이거나 저장하지 못한 값. 여러 명을 한 번에 바꿀 때 중간 상태의 목록이 와도 되돌아가지 않게 한다
const blobs = new Map();      // 이미지 id → Promise<Blob>
const edit = { id: null, image: null, file: null, preview: "", busy: false, armed: null, base: { title: "", body: "", known: "0" } }; // 지금 고치는 카드. file: 아직 올리지 않은 새 이미지

const levelOf = (p) => (awareSaving.has(p.uuid) ? awareSaving.get(p.uuid) : aware.get(p.uuid) || 0);
/** 이 사람이 대화 전부터 아는 카드 */
const knownCards = (p, level = levelOf(p)) => cards.filter((c) => c.known >= 1 && c.known <= level);
/** 예시 그림(sample)은 화면과 문서에만 보이고 참가자에게는 보내지 않는다: 그림체에 대한 반응이 섞이지 않게 */
const SAMPLE_NOTE = "예시 그림은 화면에만 보여요. 참가자에게는 글만 전달돼요.";
const imgSrc = (image) => "/_blob/" + encodeURIComponent(image.id);

function cardBlob(image) {
  if (!blobs.has(image.id)) {
    blobs.set(image.id, fetch(imgSrc(image)).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .catch((e) => { blobs.delete(image.id); throw e; }));
  }
  return blobs.get(image.id);
}

// ── 아는 정도 ─────────────────────────────────────────────────────────────────
function setAware(people, level) {
  for (const p of people) {
    const put = () => (level ? aware.set(p.uuid, level) : aware.delete(p.uuid));
    put();
    if (!db) continue;
    awareSaving.set(p.uuid, level);
    const done = () => { if (awareSaving.get(p.uuid) === level) { awareSaving.delete(p.uuid); put(); } }; // 저장하는 사이에 온 옛 목록이 값을 되돌려 놨을 수 있다
    db.doc("aware/" + p.uuid).set({ level, updated: new Date().toISOString() }).then(done, () => { toast("아는 정도를 저장하지 못했어요. 이 화면을 닫을 때까지만 유지돼요."); });
  }
  if (flow.step === "ask") paintAsk();
}

/** 한 사람의 아는 정도를 고르는 칸 (사람 자세히 창) */
function awareField(p) {
  const select = h("select", { "aria-label": `${PRESET.subject}를 아는 정도`, onchange: (e) => { setAware([p], +e.target.value); refreshSheet(); $("sheet-body").querySelector("select").focus(); } }, AWARE.map((name, i) => h("option", { value: String(i), text: name })));
  select.value = String(levelOf(p));
  const known = knownCards(p);
  return h("div", {}, select, known.length > 0 && h("p", { class: "caption", text: `이미 아는 자료: ${known.map((c) => c.title).join(", ")}` }));
}

// ── 카드 고르기 · 미리 보기 ───────────────────────────────────────────────────────
function pickCard(done) {
  const s = flow.session, shown = new Set(s ? s.turns.filter((t) => t.kind === "card").map((t) => t.card.id) : []);
  openSheet("어떤 자료를 보여 줄까요?", () => [
    h("ul", { class: "rows" }, cards.map((c) => h("li", {}, h("button", { type: "button", class: "row", disabled: shown.has(c.id), onclick: () => { $("sheet").close(); done(c); } },
      h("span", { class: "row-text" }, h("span", { class: "nm", text: String(c.title) }), h("span", { class: "row-meta", text: shown.has(c.id) ? "이 대화에서 이미 보여 줬어요" : String(c.body).replace(/\s+/g, " ").slice(0, 60) + "…" })))))),
    h("div", {}, btn("새 카드 쓰기", () => { $("sheet").close(); openCards(); openCard(null); }))]);
}
function previewCard(c) {
  openSheet(String(c.title), () => [h("p", { style: "white-space:pre-wrap", text: String(c.body) }), c.image && h("div", { class: "card-preview" }, h("img", { src: imgSrc(c.image), alt: `자료 이미지: ${c.title}` }), c.image.sample && h("p", { class: "caption", text: SAMPLE_NOTE })),
    h("div", {}, btn("이 카드 고치기", () => { $("sheet").close(); openCards(); openCard(c); }))]);
}

// ── 카드 쓰기 ────────────────────────────────────────────────────────────────
function openCards() {
  renderCards();
  if (!$("cards").open) $("cards").showModal();
}
function cardNote(text) { $("cd-note").textContent = text; }

function renderCards() {
  $("cd-list").replaceChildren(...(cards.length ? cards.map((c) => h("li", {},
    h("button", { type: "button", class: "row", "aria-current": c.id === edit.id ? "true" : null, onclick: () => openCard(c) }, h("span", { class: "row-text" },
      h("span", { class: "nm", text: String(c.title || "(제목 없음)") }), h("span", { class: "row-meta", text: [c.image ? (c.image.sample ? "예시 그림" : "이미지 있음") : "", c.known ? `'${AWARE[c.known]}'부터 이미 앎` : "보여 줘야 앎"].filter(Boolean).join(" · ") })))))
    : [h("li", { class: "caption", text: db ? "아직 카드가 없어요. 첫 카드를 써 보세요." : "저장소에 연결되지 않아 카드를 저장할 수 없어요." })]));
  $("cd-heading").textContent = edit.id ? "카드 고치기" : "새 카드";
  $("cd-delete").hidden = !edit.id;
  $("cd-save").disabled = $("cd-delete").disabled = $("cd-new").disabled = edit.busy || !db;
  $("cd-file").hidden = !assets;
  const shown = edit.file ? edit.preview : edit.image ? imgSrc(edit.image) : "";
  $("cd-preview").replaceChildren(...(shown ? [h("img", { src: shown, alt: "카드 이미지 미리보기" })] : []));
  $("cd-noimg").hidden = !shown;
  $("cd-imgnote").textContent = edit.image && edit.image.sample && !edit.file ? SAMPLE_NOTE + " 공식 사진으로 바꾸면 사진도 함께 전달돼요."
    : !assets ? "이 화면에서는 이미지를 올릴 수 없어요. 편집할 수 있는 사람만 올릴 수 있어요."
    : imgLimits ? "JPG·PNG·WebP·GIF. 참가자는 이 이미지를 실제로 봐요." : "JPG·PNG·WebP·GIF. 지금은 참가자에게 글만 전달되고, 이미지는 기록에만 남아요.";
}

/** 저장하지 않은 글이나 새 이미지가 있는가 (base: 카드를 열었을 때·저장했을 때의 값) */
const cardDirty = () => !!edit.file || $("cd-title").value !== edit.base.title || $("cd-body").value !== edit.base.body || $("cd-known").value !== edit.base.known;
const cardBase = () => { edit.base = { title: $("cd-title").value, body: $("cd-body").value, known: $("cd-known").value }; };

/** force: 방금 지운 뒤처럼 물어볼 것이 없을 때 */
function openCard(c, force) {
  if (edit.busy) return; // 저장하는 중에 바꾸면 앞 카드에 새 카드의 글이 들어간다
  const to = c ? c.id : "new";
  if (!force && cardDirty() && edit.armed !== to) { // 쓰던 글이 있으면 한 번 더 눌러야 버린다
    edit.armed = to;
    return cardNote("저장하지 않은 내용이 있어요. 버리고 넘어가려면 한 번 더 누르세요.");
  }
  Object.assign(edit, { id: c ? c.id : null, image: (c && c.image) || null, file: null, armed: null });
  $("cd-title").value = c ? String(c.title || "") : "";
  $("cd-body").value = c ? String(c.body || "") : "";
  $("cd-known").value = String((c && c.known) || 0);
  $("cd-file").value = "";
  cardBase();
  cardNote("");
  renderCards();
}

async function saveCard() {
  const title = $("cd-title").value.trim(), body = $("cd-body").value.trim();
  if (!db || edit.busy) return;
  if (!title || !body) return cardNote("제목과 내용을 모두 적어 주세요.");
  const base = { title: $("cd-title").value, body: $("cd-body").value, known: $("cd-known").value };
  Object.assign(edit, { busy: true, armed: null });
  cardNote("저장하는 중이에요.");
  renderCards();
  try {
    let image = edit.image;
    if (edit.file) { // 새 이미지는 먼저 올리고, 카드에는 그 id 만 적는다
      const up = await assets.upload(edit.file);
      image = { id: up.id, type: up.contentType };
      blobs.set(up.id, Promise.resolve(edit.file));
    }
    const now = new Date().toISOString();
    const data = { title, body, known: +$("cd-known").value || 0, image: image || null, updated: now };
    const old = cards.find((c) => c.id === edit.id), id = edit.id || crypto.randomUUID();
    await db.doc("cards/" + id).set({ ...data, created: (old && old.created) || now });
    Object.assign(edit, { id, image, file: null });
    $("cd-file").value = "";
    edit.base = base; // 저장하는 동안 더 쓴 글은 '저장 안 됨'으로 남는다
    cardNote("저장했어요.");
  } catch (e) {
    cardNote(e && e.code === "unsupported_type" ? String(e.message) : "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  }
  edit.busy = false;
  renderCards();
}

const cardDraft = () => ({ id: edit.id, image: edit.image, title: $("cd-title").value, body: $("cd-body").value, known: +$("cd-known").value });

function startCards(saved) {
  $("cd-known").replaceChildren(h("option", { value: "0", text: "아무도 없음 (보여 줘야 앎)" }), ...AWARE.slice(1).map((name, i) => h("option", { value: String(i + 1), text: i + 2 < AWARE.length ? `'${name}' 이상인 사람` : `'${name}'만` })));
  if (saved) { // 쓰던 카드를 되돌린다 (새 버전이 올라와 화면이 다시 열렸을 때)
    Object.assign(edit, { id: saved.id || null, image: saved.image || null });
    $("cd-title").value = saved.title || ""; $("cd-body").value = saved.body || ""; $("cd-known").value = String(saved.known || 0);
  }
  $("cards-open").addEventListener("click", openCards);
  $("cd-close").addEventListener("click", () => { if (cardDirty() && edit.armed !== "close") { edit.armed = "close"; return cardNote("저장하지 않은 내용이 있어요. 닫아도 쓰던 글은 남아 있어요. 닫으려면 한 번 더 누르세요."); } edit.armed = null; $("cards").close(); });
  $("cd-new").addEventListener("click", () => openCard(null));
  $("cd-save").addEventListener("click", saveCard);
  $("cards").addEventListener("input", () => { edit.armed = null; });
  // 이미지 파일은 지우지 않는다: 이미 보여 준 대화 기록이 그 이미지를 가리킨다.
  const del = deleteButton(() => db.doc("cards/" + edit.id).delete().then(() => { openCard(null, true); cardNote("삭제했어요."); }));
  del.id = "cd-delete";
  $("cd-delete").replaceWith(del);
  $("cd-noimg").addEventListener("click", () => { Object.assign(edit, { image: null, file: null }); $("cd-file").value = ""; renderCards(); });
  $("cd-file").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (f && !IMG_TYPES.includes(f.type)) { e.target.value = ""; return cardNote("JPG·PNG·WebP·GIF 이미지만 넣을 수 있어요."); }
    if (edit.preview) URL.revokeObjectURL(edit.preview);
    Object.assign(edit, { file: f || null, preview: f ? URL.createObjectURL(f) : "" });
    cardNote("");
    renderCards();
  });
  renderCards();
  window.claude?.use?.("assets").then((a) => { assets = a || null; renderCards(); });
}

/** 저장소가 연결되면 app.js 가 부른다. */
function watchCards() {
  db.collection("cards").orderBy("created").onSnapshot((snap) => {
    cards = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    if (!snap.metadata.fromCache || cards.length) cardsLoaded = true;
    renderCards();
    refresh();
  }, () => { cardsLoaded = true; refresh(); });
  db.collection("aware").onSnapshot((snap) => {
    aware.clear();
    for (const d of snap.docs) if (d.data().level >= 1) aware.set(d.id, Math.min(AWARE.length - 1, d.data().level));
    refresh();
  }, () => {});
}
