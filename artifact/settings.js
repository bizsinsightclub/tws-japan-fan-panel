// ── 설정: 지금 Claude 에게 전달되는 지침을 읽기 쉽게 보여 준다 (보기 전용) ──────────────
// 지침의 원본은 talk.js 의 GUIDE·IV_SUMMARY·FG_SUMMARY 와 app.js 의 TR_PROMPT 다. 여기에는 글을 따로 적어 두지 않는다.
// 단, 아래 FLOW(호출마다 무엇이 넘어가나)는 talk.js 의 호출 조립을 사람 말로 풀어 쓴 것이라, 조립을 바꾸면 같이 고친다.
const FLOW = [
  ["1:1 인터뷰의 답", "참가자 공통 지침, 그 사람 본인에 대한 것, 보여 준 카드, 지금까지의 대화, 이미 쓰인 말머리·말끝"],
  ["FGD 첫 반응 메모", "참가자 공통 지침, 그 사람 본인에 대한 것, 주제. 다른 사람의 의견을 보기 전에 2~4문장으로 적습니다. 주제 문장을 그대로 받아 시작하지 말라고 덧붙입니다. 이 메모는 다른 참가자에게 전달되지 않습니다."],
  ["FGD 참가자 발언", "참가자 공통 지침, FGD 추가 지침, 그 사람 본인에 대한 것, 본인의 첫 반응 메모, 모두가 들은 발언 기록(보여 준 카드 포함), 이미 쓰인 말머리·말끝. 다른 참가자의 프로필과 메모는 넣지 않고, 기록에서 본인 발언은 'あなた'로 표시합니다."],
  ["AI 사회자의 질문", "사회자 지침, 주제, 진행 가이드, 참가자 이름, 발언 기록. 참가자의 프로필과 메모는 넣지 않습니다."],
  ["인사이트 정리", "정리 지침, 이름 읽기(한글 독음), 그 대화의 기록(FGD 는 첫 반응 메모 포함)"],
];
const ABOUT_ME = "본인에 대한 것은 덕질 근거, 취미, 생활(나이·지역·직업), 성격, 돈 순서로 적혀 갑니다. 인지 단계가 카드의 '이미 아는 단계' 이상이면 그 카드가 '전부터 아는 것'으로 함께 들어갑니다. 호출은 매번 기억 없이 따로 실행되므로 이 내용을 호출마다 전부 다시 보냅니다.";

let showJa = false;
/** "머리말\n- 항목\n- 항목" 꼴의 지침 글을 머리말과 항목 목록으로 나눈다. 기호는 화면에 내보내지 않는다. */
const promptParts = (text) => {
  const lines = text.trim().split("\n").filter(Boolean);
  return { head: lines[0], items: lines.slice(1).map((l) => l.replace(/^- /, "")) };
};
const setSection = (title, when, ...kids) => h("section", { class: "set-sec" }, h("h3", { text: title }), when && h("p", { class: "hint", text: when }), ...kids);

function renderSettings() {
  const lang = showJa ? "ja" : "ko";
  const guide = (g) => setSection(g.title, g.when,
    h("p", { class: "set-head", lang, text: g.head[lang] }),
    h("ol", { class: "set-rules" }, g.rules.map((r) => h("li", null, h("strong", { text: r.name }), h("span", { lang, text: r[lang] })))));
  const plain = (title, when, text) => {
    const p = promptParts(text);
    return setSection(title, when, h("p", { class: "set-head", text: p.head }), h("ol", { class: "set-rules" }, p.items.map((x) => h("li", null, h("span", { text: x })))));
  };
  // 지금 열린 대화에서 다음 호출에 실제로 넘어갈 금지 목록
  const live = [["1:1 인터뷰", talk.iv.session], ["FGD", talk.fg.session]].map(([name, s]) => {
    const m = s && usedPhrases(s.turns).match(/出だし: (.*)\n終わり: (.*)/);
    return m && h("li", null, h("strong", { text: `지금 열린 ${name}` }), h("span", { lang: "ja", text: `말머리 ${m[1] || "없음"} / 말끝 ${m[2] || "없음"}` }));
  }).filter(Boolean);

  $("set-body").replaceChildren(
    setSection("호출마다 무엇이 넘어가나", ABOUT_ME, h("dl", { class: "set-flow" }, FLOW.flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]))),
    guide(GUIDE.person),
    setSection("이미 쓰인 말머리·말끝 (자동으로 덧붙는 목록)",
      "지침만으로는 같은 말투가 되풀이되기 쉬워, 최근 발언 6개에서 실제로 쓰인 말머리(첫 구절의 앞부분)와 말끝(마지막 5자)을 뽑아 '이것으로 시작하거나 끝내지 말 것'으로 덧붙입니다. 첫 반응 메모에는 붙이지 않습니다.",
      live.length ? h("ol", { class: "set-rules" }, live) : h("p", { class: "set-head", text: "열려 있는 대화에 아직 발언이 없어 지금 넘어갈 목록은 없습니다." })),
    guide(GUIDE.fgd),
    guide(GUIDE.mod),
    plain("1:1 인사이트 정리 지침", "'인사이트 정리 (호출 1건)'을 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", IV_SUMMARY),
    plain("FGD 인사이트 정리 지침", "FGD 의 '인사이트 정리 (호출 1건)'을 눌렀을 때 전달됩니다. 원래 한국어로 적혀 있습니다.", FG_SUMMARY),
    plain("원문 번역 지침", "페르소나 탭의 '한국어로 번역'을 눌렀을 때 전달됩니다. 번역만 Sonnet 급 모델을 지정해 씁니다.", TR_PROMPT),
  );
  $("set-lang").textContent = showJa ? "한국어 풀이로 보기" : "실제로 전달되는 일본어로 보기";
}

$("settings-open").addEventListener("click", () => { showJa = false; renderSettings(); $("settings").showModal(); $("set-body").scrollTop = 0; });
$("set-lang").addEventListener("click", () => { showJa = !showJa; renderSettings(); });
$("set-close").addEventListener("click", () => $("settings").close());
$("settings").addEventListener("click", (e) => { if (e.target === $("settings")) $("settings").close(); }); // 창 바깥(어두운 곳)을 누르면 닫힌다
