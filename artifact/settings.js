// ── 지침 보기: 지금 Claude 에게 전달되는 지침을 읽기 쉽게 보여 준다 (보기 전용) ──────────────
// 지침의 원본은 talk.js 의 GUIDE·IV_SUMMARY·FG_SUMMARY, survey.js 의 DRAFT_PROMPT·OPTION_PROMPT·SORT_PROMPT·DIGEST_PROMPT, app.js 의 TR_PROMPT 다. 여기에는 글을 따로 적어 두지 않는다.
// 단, 아래 FLOW(무엇이 넘어가나)는 talk.js·survey.js 의 호출 조립을 사람 말로 풀어 쓴 것이라, 조립을 바꾸면 같이 고친다.
const FLOW = [
  ["1:1의 답", "참가자 공통 지침, 그 사람 본인에 대한 글, 보여 준 자료(글과 사진), 지금까지의 대화, 이미 쓰인 말머리·말끝"],
  ["좌담회 첫 반응", "참가자 공통 지침(이름과 자료 항목은 뺌), 그 사람 본인에 대한 글, 주제. 다른 사람의 의견을 보기 전에 1~3문장으로 적고, 다른 참가자에게 전달되지 않습니다."],
  ["좌담회의 답", "참가자 공통 지침, 좌담회 추가 지침, 주제, 참가자 전원의 이름, 그 사람 본인에 대한 글, 본인의 첫 반응, 모두가 들은 기록(보여 준 자료의 글과 사진 포함), 이미 쓰인 말머리·말끝. 다른 참가자에 대해서는 이름만 넣고 나이·취미 같은 정보와 첫 반응은 넣지 않으며, 기록에서 본인의 말은 'あなた'로 표시합니다."],
  ["사회자의 질문", "사회자 지침, 주제, 참가자 이름, 모두가 들은 기록(자료는 글만), 이번에 맡은 일 하나(다음 질문 또는 파고들기). 참가자의 정보와 첫 반응은 넣지 않습니다."],
  ["설문의 답", "참가자 공통 지침, 설문 추가 지침, 그 사람 본인에 대한 글(아는 정도는 설문에서 정한 값), 먼저 보여 줄 자료(글과 사진), 질문 전부, 화면이 무작위로 뽑은 0~99의 번호 하나. 보기와 설문의 주제, 다른 사람의 답은 넣지 않습니다."],
  ["설문 보기 만들기", "답을 듣고 보기를 짓는 지침, 모두가 본 자료의 글, 질문, 먼저 받은 여러 사람의 한국어 답. 누구의 답인지와 설문의 주제는 넣지 않습니다."],
  ["설문 답 나누기", "답을 보기로 나누는 지침, 모두가 본 자료의 글, 질문과 보기, 여러 사람의 한국어 답. 누구의 답인지와 그 사람의 정보는 넣지 않습니다. 답한 Claude와 따로 부릅니다."],
  ["설문 요약", "요약 지침, 주제, 응답자 수, 모두가 본 자료의 글, 질문과 보기마다의 사람 수, 그렇게 나눈 한국어 답(답이 많으면 보기마다 고르게 일부). 누구의 답인지는 넣지 않습니다."],
  ["설문 질문 추천", "질문 추천 지침, 주제, 질문 수, 아는 정도, 먼저 보여 줄 자료의 글과 사진, 이미 써 둔 질문."],
  ["대화 정리", "정리 지침, 그 대화의 기록(좌담회는 주제와 첫 반응, 1:1은 응답자의 이름·나이·지역·즐기는 방식 포함). 화면에 보이는 한국어 그대로 넘기므로 인용이 화면의 말과 같습니다."],
  ["한국어로 옮기기", "한국어가 빠진 채 온 답 하나와, 자연스러운 해요체로 옮겨 달라는 말만 넘어갑니다."],
];
const ABOUT_ME = "본인에 대한 글은 이름·나이·사는 곳·일·성격·가치관을 짧게 적고, 이어서 덕질과 취미, 사람됨, 돈 순서로 적습니다. 성격에는 외향성에 맞춘 답의 길이(낮으면 1~2문장, 아주 높으면 3~5문장)도 함께 적습니다. 아는 정도가 카드에 정한 수준 이상이면 그 카드의 글이 '전부터 아는 것'으로 함께 들어갑니다. 열성 팬에게는 '열성 팬 추가 지침'도 함께 들어갑니다. 얼굴 사진은 화면에만 쓰고 보내지 않습니다. 부를 때마다 기억이 없으므로 이 내용을 매번 전부 다시 보냅니다.";

let showJa = false;
/** "머리말\n- 항목\n- 항목" 꼴의 지침 글을 머리말과 항목 목록으로 나눈다. 기호는 화면에 내보내지 않는다. */
const promptParts = (text) => {
  const lines = text.trim().split("\n").filter(Boolean);
  return { head: lines[0], items: lines.slice(1).map((l) => l.replace(/^- /, "")) };
};
const setSection = (title, when, ...kids) => h("section", { class: "set-sec" }, h("h3", { text: title }), when && h("p", { class: "caption", text: when }), ...kids);

function renderSettings() {
  const lang = showJa ? "ja" : "ko";
  const guide = (g) => setSection(g.title, g.when, h("p", { lang, text: g.head[lang] }), h("ol", { class: "set-rules" }, g.rules.map((r) => h("li", null, h("b", { text: r.name }), h("span", { lang, text: r[lang] })))));
  const plain = (title, when, text) => { const p = promptParts(text); return setSection(title, when, h("p", { text: p.head }), h("ol", { class: "set-rules" }, p.items.map((x) => h("li", null, h("span", { text: x }))))); };
  const m = flow.session && usedPhrases(flow.session.turns).match(/出だし: (.*)\n終わり: (.*)/); // 지금 열린 대화에서 다음 호출에 실제로 넘어갈 목록
  $("set-body").replaceChildren(
    setSection("부를 때마다 무엇이 넘어가나", ABOUT_ME, h("dl", { class: "set-flow" }, FLOW.flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]))),
    guide(GUIDE.person), guide(GUIDE.fan),
    setSection("이미 쓰인 말머리·말끝 (저절로 붙는 목록)", "지침만으로는 같은 말투가 되풀이되기 쉬워, 최근 발언 6개에서 실제로 쓰인 말머리와 말끝을 뽑아 '이것으로 시작하거나 끝내지 말 것'으로 덧붙입니다. 첫 반응에는 붙이지 않습니다.",
      m ? h("p", { lang: "ja", text: `말머리 ${m[1] || "없음"} / 말끝 ${m[2] || "없음"}` }) : h("p", { text: "열려 있는 대화에 아직 발언이 없어 지금 넘어갈 목록은 없어요." })),
    guide(GUIDE.fgd), guide(GUIDE.mod), guide(GUIDE.survey),
    plain("1:1 정리 지침", "'대화 정리하기'를 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", IV_SUMMARY),
    plain("좌담회 정리 지침", "좌담회에서 '대화 정리하기'를 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", FG_SUMMARY),
    plain("설문 질문 추천 지침", "설문에서 '추천 설문 만들기'를 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", DRAFT_PROMPT),
    plain("설문 보기 만들기 지침", "먼저 물은 사람들의 답이 모였을 때와 '답을 듣고 다시 만들기'를 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", OPTION_PROMPT),
    plain("설문 답 나누기 지침", "설문의 답이 모일 때마다 전달됩니다. 참가자에게는 보기를 보여 주지 않고, 말로 한 답만 보고 따로 나눕니다. 원래 한국어로 적혀 있습니다.", SORT_PROMPT),
    plain("설문 요약 지침", "설문이 끝났을 때와 '요약하기'를 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", DIGEST_PROMPT),
    plain("원문 번역 지침", "사람 자세히 창에서 '한국어로'를 눌렀을 때 전달됩니다. 번역만 Sonnet 급 모델을 지정해 씁니다.", TR_PROMPT));
  $("set-lang").textContent = showJa ? "한국어 풀이로 보기" : "실제 일본어로 보기";
}

$("settings-open").addEventListener("click", () => { showJa = false; renderSettings(); $("settings").showModal(); $("set-body").scrollTop = 0; });
$("set-lang").addEventListener("click", () => { showJa = !showJa; renderSettings(); });
