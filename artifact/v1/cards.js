// 자극물 카드(인터뷰·FGD 중에 참가자에게 보여 줄 자료)와 사람별 인지 단계.
// app.js 의 db·h·$ 와 talk.js 의 refreshTalk 를 쓴다. 카드와 인지 단계는 저장소(cards, aware)에 둔다.
// 인지 단계의 내용은 카드가 정한다: 카드마다 "몇 단계부터 이미 아는 내용인지"를 적어 두면, 그 단계 이상인 사람은 대화 전부터 그 카드를 안다.
"use strict";

const AWARE = ["모름", "이름만 들어봄", "노래 한두 곡 앎", "가볍게 챙겨 봄"];
const JA_AWARE = ["", "名前を聞いたことがある程度", "曲を1〜2曲知っている程度", "ゆるく追っている程度（熱心なファンではない）"];
const IMG_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

let cards = [], assets = null, imgLimits = null; // imgLimits: 이 화면에서 Claude 에게 이미지를 보낼 수 있을 때만 값이 있다
const aware = new Map();  // uuid → 1~3 (없으면 0 = 모름)
const blobs = new Map();  // 이미지 id → Promise<Blob>
const edit = { id: null, image: null, file: null, preview: "", busy: false, armed: null, base: { title: "", body: "", known: "0" } }; // 지금 고치는 카드. file: 아직 올리지 않은 새 이미지

const levelOf = (p) => aware.get(p.uuid) || 0;
/** 이 사람이 대화 전부터 아는 카드 */
const knownCards = (p) => cards.filter((c) => c.known >= 1 && c.known <= levelOf(p));
const imgSrc = (image) => "/_blob/" + encodeURIComponent(image.id);

function cardBlob(image) {
  if (!blobs.has(image.id)) {
    blobs.set(image.id, fetch(imgSrc(image)).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .catch((e) => { blobs.delete(image.id); throw e; }));
  }
  return blobs.get(image.id);
}

// ── 인지 단계 ────────────────────────────────────────────────────────────────
function setAware(p, level) {
  level ? aware.set(p.uuid, level) : aware.delete(p.uuid);
  if (db) db.doc("aware/" + p.uuid).set({ level, updated: new Date().toISOString() }).catch(() => {});
  renderPersona();
  refreshTalk();
}

/** 인지 단계를 고르는 칸. 페르소나 카드와 1:1 화면에서 같이 쓴다. */
function awareField(p) {
  const select = h("select", { "aria-label": "인지 단계", disabled: !db, onchange: (e) => setAware(p, +e.target.value) },
    AWARE.map((name, i) => h("option", { value: String(i), text: `${i} · ${name}` })));
  select.value = String(levelOf(p));
  const known = knownCards(p);
  return h("span", { class: "aware" }, select, h("span", { class: "hint", text: !db ? "저장소에 연결되지 않아 바꿀 수 없습니다."
    : known.length ? `대화 전부터 아는 카드 ${known.length}장: ${known.map((c) => c.title).join(", ")}`
      : levelOf(p) ? "이 단계에서 이미 아는 카드가 아직 없습니다. '자극물 카드' 탭에서 카드에 단계를 정해 주세요." : "아무것도 모르는 상태에서 시작합니다." }));
}

// ── 카드 작성 ────────────────────────────────────────────────────────────────
function cardNote(text) { $("cd-note").textContent = text; }

function renderCards() {
  $("cd-list").replaceChildren(...(cards.length ? cards.map((c) => h("li", {},
    h("button", { type: "button", class: "pick" + (c.id === edit.id ? " on" : ""), onclick: () => openCard(c) },
      h("span", { class: "pick-name", text: String(c.title || "(제목 없음)") }),
      h("span", { class: "hint", text: [c.image ? "이미지 있음" : "", c.known ? `${c.known}단계부터 이미 앎` : "보여 줘야 앎"].filter(Boolean).join(" · ") }))))
    : [h("li", { class: "hint", text: db ? "아직 카드가 없습니다. 오른쪽에서 첫 카드를 써 보세요." : "저장소에 연결되지 않아 카드를 저장할 수 없습니다." })]));
  $("cd-heading").textContent = edit.id ? "카드 고치기" : "새 카드";
  $("cd-delete").hidden = !edit.id;
  $("cd-save").disabled = $("cd-delete").disabled = edit.busy || !db;
  $("cd-file").hidden = !assets;
  const shown = edit.file ? edit.preview : edit.image ? imgSrc(edit.image) : "";
  $("cd-preview").replaceChildren(...(shown ? [h("img", { src: shown, alt: "카드 이미지 미리보기" })] : []));
  $("cd-noimg").hidden = !shown;
  $("cd-imgnote").textContent = !assets ? "이 화면에서는 이미지를 올릴 수 없습니다(편집 권한이 있는 사람만 올릴 수 있습니다)."
    : imgLimits ? "JPG·PNG·WebP·GIF. 참가자는 이 이미지를 실제로 봅니다." : "JPG·PNG·WebP·GIF. 지금 화면에서는 참가자에게 이미지를 보낼 수 없어 글만 전달되고, 이미지는 기록에만 남습니다.";
}

/** 저장하지 않은 글이나 새 이미지가 있는가 (base: 카드를 열었을 때·저장했을 때의 값) */
const cardDirty = () => !!edit.file || $("cd-title").value !== edit.base.title || $("cd-body").value !== edit.base.body || $("cd-known").value !== edit.base.known;
const cardBase = () => { edit.base = { title: $("cd-title").value, body: $("cd-body").value, known: $("cd-known").value }; };

/** force: 방금 지운 뒤처럼 물어볼 것이 없을 때 */
function openCard(c, force) {
  const to = c ? c.id : "new";
  if (!force && cardDirty() && edit.armed !== to) { // 쓰던 글이 있으면 한 번 더 눌러야 버린다
    edit.armed = to;
    return cardNote("저장하지 않은 내용이 있습니다. 버리고 넘어가려면 한 번 더 누르세요.");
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
  if (!title || !body) return cardNote("제목과 내용을 모두 써 주세요.");
  edit.busy = true;
  cardNote("저장하는 중입니다.");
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
    cardBase();
    cardNote("저장했습니다.");
  } catch (e) {
    cardNote(e && e.code === "unsupported_type" ? String(e.message) : "저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
  }
  edit.busy = false;
  renderCards();
}

function deleteCard(e) {
  const del = e.currentTarget;
  if (!edit.id || edit.busy) return;
  if (!del.dataset.armed) { // 한 번 더 눌러야 지운다
    del.dataset.armed = "1";
    del.textContent = "정말 삭제";
    setTimeout(() => { delete del.dataset.armed; del.textContent = "삭제"; }, 4000);
    return;
  }
  delete del.dataset.armed;
  del.textContent = "삭제";
  // 이미지 파일은 지우지 않는다: 이미 보여 준 인터뷰 기록이 그 이미지를 가리킨다.
  db.doc("cards/" + edit.id).delete().then(() => { openCard(null, true); cardNote("삭제했습니다."); }, () => cardNote("삭제하지 못했습니다. 잠시 뒤 다시 눌러 주세요."));
}

function startCards() {
  $("cd-known").replaceChildren(h("option", { value: "0", text: "아무도 모름 (보여 줘야 앎)" }),
    ...[1, 2, 3].map((i) => h("option", { value: String(i), text: `인지 ${i}단계(${AWARE[i]})부터 이미 앎` })));
  $("cd-new").addEventListener("click", () => openCard(null));
  $("cd-save").addEventListener("click", saveCard);
  $("cd-delete").addEventListener("click", deleteCard);
  $("cd-noimg").addEventListener("click", () => { Object.assign(edit, { image: null, file: null }); $("cd-file").value = ""; renderCards(); });
  $("cd-file").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (f && !IMG_TYPES.includes(f.type)) { e.target.value = ""; return cardNote("JPG·PNG·WebP·GIF 이미지만 넣을 수 있습니다."); }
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
    renderCards();
    renderPersona();
    refreshTalk();
  }, () => {});
  db.collection("aware").onSnapshot((snap) => {
    aware.clear();
    for (const d of snap.docs) if (d.data().level >= 1) aware.set(d.id, Math.min(3, d.data().level));
    renderPersona();
    refreshTalk();
  }, () => {});
}
