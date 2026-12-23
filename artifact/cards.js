// 자료 카드(대화 중에 참가자에게 보여 줄 글과 이미지)와 사람별로 TWS를 아는 정도.
// app.js 의 db·h·$·openSheet 를 쓴다. 카드와 아는 정도는 저장소(cards, aware)에 둔다.
// 아는 정도의 내용은 카드가 정한다: 카드마다 "어느 정도부터 이미 아는 내용인지"를 적어 두면, 그 이상인 사람은 대화 전부터 그 카드를 안다.
"use strict";

const AWARE = ["전혀 모름", "이름만 들어 봄", "노래 한두 곡 앎", "가볍게 챙겨 봄", "열성 팬"];
const JA_AWARE = ["", "名前を聞いたことがある程度", "曲を1〜2曲知っている程度", "ゆるく追っている程度（熱心なファンではない）", "いちばん応援しているグループで、新しい曲や動画は欠かさず追っている"];
const IMG_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

let cards = [], cardsLoaded = false, assets = null, imgLimits; // imgLimits: 이 화면에서 Claude 에게 사진을 보낼 수 있는 한도. undefined = 아직 모름, null = 보낼 수 없음
const aware = new Map();      // uuid → 1~4 (없으면 0 = 전혀 모름)
const awareSaving = new Map(); // 저장하는 중이거나 저장하지 못한 값. 여러 명을 한 번에 바꿀 때 중간 상태의 목록이 와도 되돌아가지 않게 한다
const blobs = new Map();      // 이미지 id → Promise<Blob>
const edit = { id: null, image: null, file: null, preview: "", busy: false, armed: null, base: { title: "", body: "", known: "0" } }; // 지금 고치는 카드. file: 아직 올리지 않은 새 이미지

const levelOf = (p) => (awareSaving.has(p.uuid) ? awareSaving.get(p.uuid) : aware.get(p.uuid) || 0);
/** 이 사람이 대화 전부터 아는 카드 */
const knownCards = (p, level = levelOf(p)) => cards.filter((c) => c.known >= 1 && c.known <= level);
/** 사진은 글과 함께 참가자에게 보낸다. 보내지 못한 대화에서는 그렇게 적어 둔다 (sample: 2026-12-23 전에 쓰던, 보내지 않던 예시 그림) */
const unsent = (image) => !!(image && (image.unsent || image.sample));
const lostImages = new Set(); // 불러오지 못한 사진의 id
const canSend = (image) => !!(image && imgLimits && !unsent(image) && !lostImages.has(image.id));
/** 다음 답에 함께 보낼 사진의 id. 상한을 넘으면 최근 것만 */
const sendable = (turns) => [...new Set(turns.filter((t) => t.kind === "card" && canSend(t.card.image)).map((t) => t.card.image.id).reverse())].slice(0, imgLimits ? imgLimits.maxCount : 0).reverse();
const seenText = (image) => (unsent(image) ? "참가자는 글만 봤어요. 사진은 전달되지 않았어요." : image.partly ? "참가자가 사진과 글을 함께 봤어요. 다만 뒤의 답 일부는 글만 보고 했어요." : "참가자가 사진과 글을 함께 봤어요.");
/** 사진이 실제로 갔는지 대화에 남긴다. sent: 이번 답에 함께 간 사진. 처음부터 못 갔으면 unsent(이 대화에서는 계속 글만), 앞의 답에는 갔는데 이번에 빠졌으면 partly */
function noteSeen(turns, sent) {
  turns.forEach(({ kind, card }, i) => {
    const image = kind === "card" && card.image;
    if (!image || unsent(image) || sent.includes(image.id)) return;
    image[turns.slice(i).some((t) => t.kind === "say") ? "partly" : "unsent"] = true;
    for (const el of document.querySelectorAll("#tk-log [data-seen]")) if (el.dataset.seen === card.id) el.textContent = seenText(image);
  });
}
/** 앞에서 보여 준 사진 가운데 다음 답에는 함께 가지 못할 장수. cardId: 다음 질문에 붙인 자료 */
function leftOut(cardId) {
  const c = cards.find((x) => x.id === cardId), go = sendable([...(flow.session ? flow.session.turns : []), ...(c ? [{ kind: "card", card: c }] : [])]);
  return imgLimits === undefined ? 0 : shownCards().filter((x) => x.image && !unsent(x.image) && !go.includes(x.image.id)).length;
}
const askLimits = () => sample.limits().then((l) => (l && l.images) || null, () => null).then((v) => { if (imgLimits === undefined) imgLimits = v; });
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
  if (flow.step === "talk") renderComposer();
}

/** 한 사람의 아는 정도를 고르는 칸 (사람 자세히 창) */
function awareField(p) {
  const select = h("select", { "aria-label": `${PRESET.subject}를 아는 정도`, onchange: (e) => { setAware([p], +e.target.value); refreshSheet(); $("sheet-body").querySelector("select").focus(); } }, AWARE.map((name, i) => h("option", { value: String(i), text: name })));
  select.value = String(levelOf(p));
  const known = knownCards(p);
  return h("div", {}, select, known.length > 0 && h("p", { class: "caption", text: `이미 아는 자료: ${known.map((c) => c.title).join(", ")}` }));
}

// ── 카드 고르기 · 미리 보기 ───────────────────────────────────────────────────────
const thumb = (c) => (c.image ? h("img", { class: "thumb", src: imgSrc(c.image), alt: "", loading: "lazy" }) : h("span", { class: "thumb" }));
/** 자료의 사진과 출처. 자료를 크게 보여 주는 곳(미리 보기, 대화)에서 같이 쓴다. */
const cardPhoto = (c) => c.image && h("figure", { class: "photo" }, h("img", { src: imgSrc(c.image), alt: `자료 사진: ${c.title}` }), c.image.from && h("figcaption", { class: "caption", text: `사진: ${c.image.from}` }));
function pickCard(done) {
  const shown = new Set(shownCards().map((c) => c.id));
  openSheet("어떤 자료를 보여 줄까요?", () => [
    h("ul", { class: "rows" }, cards.map((c) => h("li", {}, h("button", { type: "button", class: "row", disabled: shown.has(c.id), onclick: () => { $("sheet").close(); done(c); } },
      thumb(c), h("span", { class: "row-text" }, h("span", { class: "nm", text: String(c.title) }), h("span", { class: "row-meta", text: shown.has(c.id) ? "이 대화에서 이미 보여 줬어요" : String(c.body).replace(/\s+/g, " ").slice(0, 60) + "…" })))))),
    h("div", {}, btn("새 카드 쓰기", () => { $("sheet").close(); openCards(); openCard(null); }))]);
}
function previewCard(c) {
  const now = cards.find((x) => x.id === c.id); // 고칠 때는 지금 카드를 연다: 예전 내용을 열어 저장하면 그사이 고친 글이 사라진다
  openSheet(String(c.title), () => [cardPhoto(c), h("p", { style: "white-space:pre-wrap", text: String(c.body) }),
    now && h("div", {}, btn("이 카드 고치기", () => { $("sheet").close(); openCards(); openCard(cards.find((x) => x.id === c.id) || now); }))]);
}

// ── 카드 쓰기 ────────────────────────────────────────────────────────────────
function openCards() {
  renderCards();
  if (!$("cards").open) $("cards").showModal();
}
function cardNote(text) { $("cd-note").textContent = text; }

function renderCards() {
  $("cd-list").replaceChildren(...(cards.length ? cards.map((c) => h("li", {},
    h("button", { type: "button", class: "row", "aria-current": c.id === edit.id ? "true" : null, onclick: () => openCard(c) }, thumb(c), h("span", { class: "row-text" },
      h("span", { class: "nm", text: String(c.title || "(제목 없음)") }), h("span", { class: "row-meta", text: [c.image ? "" : "사진 없음", c.known ? `'${AWARE[c.known]}'부터 이미 앎` : "보여 줘야 앎"].filter(Boolean).join(" · ") })))))
    : [h("li", { class: "caption", text: db ? "아직 카드가 없어요. 첫 카드를 써 보세요." : "저장소에 연결되지 않아 카드를 저장할 수 없어요." })]));
  $("cd-heading").textContent = edit.id ? "카드 고치기" : "새 카드";
  $("cd-delete").hidden = !edit.id;
  $("cd-save").disabled = $("cd-delete").disabled = $("cd-new").disabled = edit.busy || !db;
  $("cd-file").hidden = !assets;
  const shown = edit.file ? edit.preview : edit.image ? imgSrc(edit.image) : "";
  $("cd-preview").replaceChildren(...(shown ? [h("img", { src: shown, alt: "카드 이미지 미리보기" })] : []));
  $("cd-noimg").hidden = !shown;
  $("cd-imgnote").textContent = !assets ? "이 화면에서는 이미지를 올릴 수 없어요. 편집할 수 있는 사람만 올릴 수 있어요."
    : imgLimits === null ? "JPG·PNG·WebP·GIF. 지금은 참가자에게 글만 전달되고, 이미지는 기록에만 남아요." : "JPG·PNG·WebP·GIF. 참가자가 이 사진을 실제로 보고 답해요.";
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
  if ($("cd-delete").calm) $("cd-delete").calm(); // 앞 카드에서 한 번 누른 것이 이 카드를 지우지 않게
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
