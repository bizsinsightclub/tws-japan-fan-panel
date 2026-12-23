// ── 이 화면 사용법: 지금 화면에서 볼 곳 3~4곳만 밝히고 그 옆에 설명을 띄운다 ──────────────────
// 화면의 버튼·칸을 바꾸면 여기의 설명도 같이 고친다. 화면에 없는 곳은 건너뛴다.
const TOUR = {
  home: [
    ["#go-one", "한 사람과 이야기하기", "팬 한 명을 골라 묻고 답을 들어요. 이유를 깊게 듣고 싶을 때 좋아요."],
    ["#go-group", "좌담회 열기", "4~8명이 서로의 말을 들으며 이야기해요. 의견이 어디서 갈리는지 보고 싶을 때 좋아요."],
    ["#go-survey", "설문하기", "같은 질문을 여러 명(20~300명)에게 물어요. 어떤 반응이 많은지, 그렇게 말한 이유가 무엇인지 볼 때 좋아요."],
    ["#resume", "이어서 하기", "지난 대화와 설문이 남아 있어요. 누르면 멈춘 곳부터 이어지고, 필요 없는 것은 '삭제'를 두 번 눌러 지워요."],
    ["#menu-open", "도움말", "화면마다 쓰는 법을 여기서 볼 수 있어요. 자료 카드를 쓰거나, 참가자에게 주는 지침도 볼 수 있어요."],
  ],
  people: [
    ["#quick", "어떤 팬인지 고르기", "누를 때마다 아래 사람들이 바로 바뀌어요. 즐기는 방식은 고른 것 중 하나라도 하면 나와요."],
    ["#roster", "사람들", "1:1은 이야기할 사람을 누르면 다음으로 가요. 좌담회는 뺄 사람의 체크를 꺼요. '자세히'에서 취미와 성격을 볼 수 있어요."],
    ["#hall-in", "응원봉 객석", "응원봉 하나가 한 사람이고, 왼쪽부터 나이 순서로 앉아 있어요. 가운데 숫자는 지금 켜진 사람 수예요."],
    ["#hall-keys", "사람 고르는 단추", "단추를 누르면 그 사람들만 켜지고, 같은 묶음에서 여럿을 누르면 하나라도 맞는 사람이 켜져요. 그런 사람에게만 물으려면 아래에 나오는 버튼으로 다시 뽑아요."],
    ["#more-open", "조건 더 보기", "직업, 가치관, 성격으로도 좁힐 수 있어요. 지금 명단을 이름 붙여 저장하는 곳도 여기예요."],
    ["#pp-next", "계속", "사람이 정해지면 물어볼 것을 정하는 화면으로 가요."],
  ],
  survey: [
    ["#sv-topic", "주제", "주제를 적거나 아래 예시를 누르면 거기에 맞는 질문을 추천받을 수 있어요. 참가자에게는 보이지 않아요."],
    ["#sv-draft", "추천 설문 만들기", "주제와 질문 수에 맞춰 질문을 만들어 줘요. 직접 쓰거나 고친 질문은 다시 추천받아도 그대로 남아요."],
    ["#sv-list", "질문", "누르면 고칠 수 있어요. 참가자는 말로 답하고, 답을 나눠 셀 보기는 먼저 받은 답을 듣고 만들어요."],
    ["#sv-bar", "묻기", "먼저 스무 명에게 물어 그 답으로 보기를 만들어요. 결과를 확인한 뒤 나머지 사람에게 이어서 물어요."],
  ],
  result: [
    ["#rs-digest", "한눈에 보기", "설문이 끝나면 결과를 짧게 요약해 줘요. 보기를 고친 뒤에는 버튼을 눌러 다시 요약할 수 있어요."],
    ["#rs-list > :first-child", "질문별 결과", "말로 받은 답을 보기로 나눠 센 거예요. 보기를 누르면 그렇게 나눈 답을 읽을 수 있고, '보기 고치기'로 바꾸면 다시 묻지 않고 답만 다시 나눠요."],
    ["#rs-stop", "멈추기", "언제든 멈출 수 있어요. 받은 답은 남고, 나중에 남은 사람에게만 이어서 물어요."],
    ["#rs-main", "이어서 하기", "남은 사람이 있으면 이어서 묻고, 다 물었으면 결과를 문서로 받아요."],
    ["#rs-copy", "표로 복사하기", "모든 답을 한 줄에 한 사람씩 복사해요. 엑셀에 붙여 넣으면 돼요."],
  ],
  start: [
    ["#tk-composer", "첫 질문", "질문이 미리 적혀 있어요. 그대로 묻거나 고쳐서 물으면 대화가 시작돼요. 버튼에는 Claude를 몇 번 부르는지 적혀 있어요."],
    ["#tk-cards", "보여 줄 자료", "카드를 누르면 질문과 함께 나가요. 참가자는 사진과 글을 보고 답해요. 한 번 더 누르면 빠져요."],
    ["#tk-side", "물어볼 질문", "묶음을 고르면 질문이 채워져요. 1:1은 누르면 입력칸에 들어가고, 좌담회는 그 자리에서 고치고 순서를 바꿔요."],
    ["#tk-context", "쌓인 맥락", "대화 전부터 얼마나 아는 사람인지 여기서 정해요. 참가자가 무엇을 보고 들었는지도 여기에 쌓여요."],
    ["#tk-tools", "자료와 질문", "보여 줄 자료와 물어볼 질문은 이 버튼으로 열어요. TWS를 아는 정도도 '물어볼 질문' 안에 있어요."],
  ],
  talk: [
    ["#tk-log > .msg.them:last-child", "대화", "한국어로 보여요. '일본어 원문'을 누르면 그 자리에서 원래 말로 바뀌고, 밑줄 친 이름을 누르면 어떤 사람인지 볼 수 있어요."],
    ["#tk-composer", "이어서 묻기", "위의 버튼은 이어서 물을 말이에요. 언제든 직접 적어도 돼요."],
    ["#tk-context", "쌓인 맥락", "이 사람이 본 자료와 나눈 질문이 쌓여요. '자세히 보기'에서 비우고 새로 시작할 수 있어요."],
    ["#tk-wrap", "마치고 정리하기", "요점을 정리하고 Word 문서로 받는 곳으로 가요. 돌아와서 더 물어도 돼요."],
  ],
  wrap: [
    ["#wr-main", "정리와 문서", "한 번 누르면 요점이 정리되고, 그다음에는 Word로 받을 수 있어요."],
    ["#wr-back", "대화로 돌아가기", "더 묻고 와서 다시 정리해도 돼요."],
    ["#wr-more", "1:1로 더 듣기", "더 들어 보고 싶은 사람을 누르면 그 사람과 1:1을 준비해요."],
  ],
};
const tour = { on: false, i: 0, steps: [] };
const seen = (el) => el && el.getClientRects().length > 0;
const tourTargets = () => [document.querySelector(tour.steps[tour.i][0])].filter(seen);

/** 밝은 칸과 안내 창의 자리를 잡는다. 스크롤·창 크기가 바뀔 때마다 다시 부른다. */
function placeTour() {
  if (!tour.on) return;
  const { hole, pop } = tour, vw = window.innerWidth, vh = window.innerHeight, edge = 8, gap = 14;
  const rects = tourTargets().map((el) => el.getBoundingClientRect());
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  const clamp = (v, max) => Math.max(edge, Math.min(v, max - edge));
  if (!rects.length) { // 보여 줄 곳이 지금 화면에 없으면 전체를 어둡게 하고 가운데에 띄운다
    Object.assign(hole.style, { left: vw / 2 + "px", top: vh / 2 + "px", width: "0px", height: "0px" });
    Object.assign(pop.style, { left: clamp((vw - pw) / 2, vw - pw) + "px", top: clamp((vh - ph) / 2, vh - ph) + "px" });
    return;
  }
  const x0 = Math.max(Math.min(...rects.map((r) => r.left)) - 6, 4), y0 = Math.max(Math.min(...rects.map((r) => r.top)) - 6, 4);
  const x1 = Math.min(Math.max(...rects.map((r) => r.right)) + 6, vw - 4), y1 = Math.min(Math.max(...rects.map((r) => r.bottom)) + 6, vh - 4);
  Object.assign(hole.style, { left: x0 + "px", top: y0 + "px", width: Math.max(x1 - x0, 0) + "px", height: Math.max(y1 - y0, 0) + "px" });
  // 옆(오른쪽 → 왼쪽) → 아래 → 위 순서로 자리가 나는 곳에 둔다. 어디에도 안 들어가면 화면 오른쪽 아래에 겹쳐 둔다.
  let left, top;
  if (x1 + gap + pw <= vw - edge) { left = x1 + gap; top = clamp(y0, vh - ph); }
  else if (x0 - gap - pw >= edge) { left = x0 - gap - pw; top = clamp(y0, vh - ph); }
  else if (y1 + gap + ph <= vh - edge) { left = clamp(x0, vw - pw); top = y1 + gap; }
  else if (y0 - gap - ph >= edge) { left = clamp(x0, vw - pw); top = y0 - gap - ph; }
  else { left = vw - pw - edge; top = vh - ph - edge; }
  Object.assign(pop.style, { left: Math.max(left, edge) + "px", top: Math.max(top, edge) + "px" });
}

function goTour(i) {
  tour.i = Math.max(0, Math.min(i, tour.steps.length - 1));
  const [, title, text] = tour.steps[tour.i], last = tour.i === tour.steps.length - 1;
  const next = btn(last ? "마치기" : "다음 설명", () => (last ? endTour() : goTour(tour.i + 1)), "primary");
  tour.pop.replaceChildren(h("p", { class: "caption", text: `${tour.i + 1} / ${tour.steps.length}` }), h("h2", { id: "tour-title", text: title }), h("p", { text }),
    h("div", { class: "tour-nav" }, tour.i ? btn("앞 설명", () => goTour(tour.i - 1)) : btn("닫기", endTour), next));
  const el = tourTargets()[0], r = el.getBoundingClientRect();
  if (r.top < 80 || r.bottom > innerHeight - 8) el.scrollIntoView({ block: r.height > innerHeight * 0.6 ? "start" : "center" });
  placeTour();
  next.focus({ preventScroll: true });
}

function startTour() {
  tour.steps = TOUR[flow.step === "talk" && fresh() ? "start" : flow.step].filter(([sel]) => seen(document.querySelector(sel)));
  if (tour.on || !tour.steps.length) return;
  tour.hole = h("div", { class: "tour-hole" });
  tour.pop = h("div", { class: "tour-pop", role: "dialog", "aria-modal": "true", "aria-labelledby": "tour-title" });
  for (const el of document.querySelectorAll("body > .top, body > main")) el.inert = true; // 안내 중에는 아래 화면을 누를 수 없다
  document.body.append(tour.hole, tour.pop);
  tour.on = true;
  goTour(0);
}

function endTour() {
  if (!tour.on) return;
  tour.on = false;
  tour.hole.remove();
  tour.pop.remove();
  for (const el of document.querySelectorAll("body > .top, body > main")) el.inert = false;
  $("menu-open").focus();
}

$("tour-open").addEventListener("click", startTour);
document.addEventListener("keydown", (e) => {
  if (!tour.on) return;
  if (e.key === "Escape") endTour();
  else if (e.key === "ArrowRight") goTour(tour.i + 1);
  else if (e.key === "ArrowLeft") goTour(tour.i - 1);
});
window.addEventListener("resize", placeTour);
document.addEventListener("scroll", placeTour, true);
