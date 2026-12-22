// 사용법 안내: 설명할 곳만 밝게 남기고 나머지를 어둡게 한 뒤, 그 옆에 무슨 기능인지·어떻게 쓰는지를 띄운다.
// Claude 를 부르지 않는다. app.js 의 h·$·view·showView, talk.js 의 talk·sources·newInterview 를 그대로 쓴다.
"use strict";

const TOUR_TABS = { panel: "패널 꾸리기", persona: "페르소나", cards: "자극물 카드", interview: "1:1 인터뷰", fgd: "FGD" };

// sel: 밝게 남길 곳(여러 개면 한데 묶는다). what: 무슨 기능인지. how: 쓰는 순서. note: 알아 둘 점. room: 대화 화면이 열려 있어야 보이는 곳.
const TOUR_STEPS = [
  { view: "panel", sel: ".tabs", title: "전체 순서: 탭 다섯 개",
    what: "왼쪽 탭부터 차례로 쓰면 조사 한 번이 끝납니다.",
    how: ["패널 꾸리기: 조건으로 사람을 좁히고, 뽑아서, 그룹으로 저장합니다.", "페르소나: 뽑힌 사람을 한 명씩 살펴봅니다.", "자극물 카드: 대화 중에 보여 줄 자료를 준비합니다.", "1:1 인터뷰: 한 사람과 깊게 이야기합니다.", "FGD: 4~8명이 함께 이야기하는 좌담회입니다."],
    note: "이 안내는 ← → 키로 넘기고 Esc 로 닫습니다. 안내 창 위쪽의 탭 이름을 누르면 그 탭 설명으로 건너뜁니다." },
  { view: "panel", sel: "#view-panel .panel", title: "컨트롤패널: 조건으로 좁히기",
    what: "팬 풀(18~35세 중 아이돌·K-POP·최애 활동을 언급한 사람)에서 어떤 사람을 볼지 정하는 곳입니다.",
    how: ["묶음 제목(기본, 덕질, 지역, 생활, 돈·가치관, 성격)을 눌러 펼칩니다.", "원하는 값을 누르면 바로 적용됩니다. 한 항목에서 여러 개를 고르면 그중 하나에 해당하는 사람이 남습니다.", "묶음 제목 옆 숫자는 그 묶음에서 고른 조건의 수입니다.", "'조건 초기화'를 누르면 조건이 모두 풀립니다(인원과 뽑기 번호는 그대로)."],
    note: "비워 둔 항목은 전체로 봅니다. '반드시 언급한 것'만은 반대로, 고른 것을 전부 언급한 사람만 남깁니다. 값 옆의 숫자는 전체 풀 기준이라, 다른 조건을 걸어도 바뀌지 않습니다." },
  { view: "panel", sel: "#summary", title: "조건에 맞는 사람 수",
    what: "지금 조건에 맞는 사람이 몇 명인지 보여 줍니다. 조건을 바꿀 때마다 바로 바뀝니다.",
    how: ["큰 숫자가 너무 작으면 조건을 하나씩 풀어 보세요.", "'그중 지출 보수형'은 돈을 아끼는 성향인 사람의 수입니다. 좌담회에서 반대 의견을 내 줄 사람이 있는지 볼 때 씁니다.", "아래 줄에는 지금 걸려 있는 조건이 적힙니다."],
    note: "여기까지는 Claude 를 부르지 않습니다. 조건을 몇 번 바꿔도 사용량이 들지 않습니다." },
  { view: "panel", sel: "#dist-wrap", title: "분포",
    what: "조건에 맞는 사람들이 어떻게 나뉘어 있는지 막대로 보여 줍니다.",
    how: ["한쪽으로 몰려 있는지 봅니다(예: 특정 나이대, 특정 지역).", "몰린 쪽만 뽑히는 것이 싫으면 조건을 나눠 그룹을 따로 만드세요."],
    note: "이 풀은 20대가 대부분입니다. 18~19세와 30대는 수가 적습니다." },
  { view: "panel", sel: "#draw .draw-controls, #draw-note", title: "뽑기: 인원과 뽑기 번호",
    what: "조건에 맞는 사람 중에서 실제로 앉힐 사람을 정합니다.",
    how: ["인원을 적습니다. 1:1 은 1명, FGD 는 4~8명입니다.", "뽑기 번호를 바꾸면 다른 사람이 뽑힙니다. '다른 사람으로 다시 뽑기'는 번호를 하나 올립니다.", "같은 조건과 같은 번호는 언제나 같은 사람을 뽑습니다. 번호를 적어 두면 같은 명단을 다시 만들 수 있습니다."],
    note: "4명 이상인데 지출 보수형이 한 명도 없으면 경고가 뜹니다. 칭찬만 나오는 좌담회를 피하려는 장치입니다." },
  { view: "panel", sel: "#draw .table-wrap", title: "명단",
    what: "뽑힌 사람의 목록입니다.",
    how: ["이름을 누르면 그 사람의 페르소나 탭으로 갑니다.", "'외향성' 열로 말이 많은 사람과 조용한 사람이 섞였는지 봅니다.", "'지출' 열에 '보수형'이 붙은 사람이 지출 보수형입니다."] },
  { view: "panel", sel: "#groups", title: "그룹 저장",
    what: "지금 명단과 조건에 이름을 붙여 저장합니다. 저장한 그룹은 페르소나, 1:1 인터뷰, FGD 탭의 '명단'에서 고릅니다.",
    how: ["그룹 이름을 적고 '이 그룹 저장'을 누릅니다.", "아래 목록에서 '불러오기'를 누르면 그때의 조건과 명단이 돌아옵니다.", "비교하고 싶으면 조건이 다른 그룹을 여러 개 저장해 두세요."],
    note: "저장하지 않아도 '지금 뽑힌 명단'으로 다음 탭을 바로 쓸 수 있습니다. 다만 조건이나 번호를 바꾸면 그 명단은 바뀝니다." },

  { view: "persona", sel: "#view-persona .panel", title: "누구를 볼지 고르기",
    what: "명단을 고르고, 그 안에서 한 사람을 누릅니다.",
    how: ["'명단'에서 지금 뽑힌 명단이나 저장한 그룹을 고릅니다.", "이름을 누르면 오른쪽에 그 사람의 정보가 뜹니다."] },
  { view: "persona", sel: "#detail .detail-head", title: "이름과 버튼",
    what: "한 사람의 기본 정보와 바로 쓸 버튼입니다.",
    how: ["'원문을 한국어로 번역'을 누르면 아래 일본어 서술이 한국어로 바뀝니다(Claude 호출 1건). 그 뒤로는 같은 자리의 '원문 보기'·'번역 보기' 버튼으로 오갑니다.", "'이 사람과 1:1 인터뷰'를 누르면 인터뷰 탭이 이 사람으로 열립니다."],
    note: "이름 아래 한글 독음은 AI 가 붙인 추정입니다. 실제 읽는 법과 다를 수 있습니다." },
  { view: "persona", sel: "#detail dl", title: "프로필",
    what: "원본 데이터에 적힌 내용 그대로입니다. 대화에서 이 사람이 답하는 바탕입니다.",
    how: ["'덕질'과 '덕질 관련 서술'을 먼저 읽으세요. 이 사람이 무엇을 어떻게 좋아하는지가 답의 중심입니다.", "'가치관·생활' 태그와 취미로 생활 조건을 봅니다.", "'돈에 대한 서술'은 참고만 하세요. 회사 예산 이야기가 섞여 있을 수 있습니다."],
    note: "TWS 같은 특정 그룹에 대한 태도는 원본에 없습니다. 지금은 자극물 카드와 인지 단계로만 줍니다." },
  { view: "persona", sel: "#detail .aware", title: "인지 단계",
    what: "이 사람이 대화 전에 그 그룹을 얼마나 아는지 정합니다. 0 모름, 1 이름만 들어봄, 2 노래 한두 곡 앎, 3 가볍게 챙겨 봄.",
    how: ["칸에서 단계를 고르면 바로 저장됩니다.", "옆 글에 '대화 전부터 아는 카드'가 나옵니다. 카드마다 '몇 단계부터 이미 아는지'가 정해져 있고, 그 단계 이상인 사람은 그 카드 내용을 처음부터 압니다."],
    note: "기본은 0(모름)입니다. 이때는 대화 중에 보여 준 카드만 압니다." },
  { view: "persona", sel: "#detail .radar-wrap", title: "성격과 진행 요령",
    what: "성격 다섯 항목을 오각형으로 그린 것입니다. 바깥쪽일수록 높습니다.",
    how: ["오각형이 어느 쪽으로 치우쳤는지 봅니다.", "옆(화면이 좁으면 아래)의 진행 요령은 그 수준에 맞춘 일반적인 면접 요령입니다. 질문 순서와 말투를 정할 때 참고하세요."],
    note: "FGD 에서는 외향성이 높은 사람이 길게, 낮은 사람이 짧게 말합니다." },

  { view: "cards", sel: "#view-cards .panel", title: "카드 목록",
    what: "자극물 카드는 인터뷰와 FGD 중에 참가자에게 보여 주는 자료입니다. 그룹 소개, 멤버, 노래, 공연 가격 같은 것을 한 장에 한 가지씩 담습니다.",
    how: ["목록에서 카드를 누르면 오른쪽에서 고칠 수 있습니다.", "'새 카드'를 누르면 빈 카드가 열립니다.", "조사로 만들어 둔 TWS 기본 카드 12장이 들어 있습니다. 그대로 써도 되고 고쳐도 됩니다."] },
  { view: "cards", sel: 'label[for="cd-title"], label[for="cd-body"]', title: "제목과 내용",
    what: "참가자가 읽게 될 글입니다.",
    how: ["제목은 목록에서 고를 때 보이는 이름입니다.", "내용에는 사실만 적습니다. '화제의', '인기 있는' 같은 평가하는 말이 들어가면 반응이 그쪽으로 끌려갑니다.", "한국어로 써도 됩니다. 참가자는 일본어 자료를 본 것으로 받아들입니다.", "영상과 노래는 보거나 들을 수 없습니다. 장면과 가사를 글로 풀어 적으세요."] },
  { view: "cards", sel: ".card-form div.field", title: "이미지 (선택)",
    what: "카드에 이미지를 한 장 붙일 수 있습니다. 앨범 재킷, 단체 사진, 굿즈, 포스터 같은 것입니다.",
    how: ["파일을 고르면 미리 보기가 뜹니다.", "'이미지 빼기'로 뗄 수 있습니다.", "아래의 '저장'을 눌러야 올라갑니다."],
    note: "카드를 보여 주면 이미지도 글과 함께 참가자에게 전달됩니다. Word 문서에도 같이 들어갑니다." },
  { view: "cards", sel: 'label[for="cd-known"], label[for="cd-known"] + .hint', title: "이 내용을 이미 아는 사람",
    what: "이 카드 내용을 대화 전부터 아는 사람의 범위를 정합니다.",
    how: ["'아무도 모름'이면 대화 중에 보여 줬을 때만 압니다.", "단계를 정하면 인지 단계가 그 이상인 사람은 처음부터 이 내용을 아는 상태로 답합니다.", "예: 'TWS 한 줄 소개'는 1단계부터, '멤버 6명'은 3단계부터."] },
  { view: "cards", sel: ".card-form .composer-actions, #cd-note", title: "저장과 삭제",
    what: "카드를 저장합니다. Claude 를 부르지 않습니다.",
    how: ["'저장'을 누르면 목록에 나타나고, 1:1 과 FGD 의 '보여 줄 카드' 칸에서 고를 수 있습니다.", "'삭제'는 저장된 카드를 열었을 때만 보입니다."],
    note: "이미 보여 준 카드는 그 대화 기록에 내용째로 남습니다. 나중에 카드를 고치거나 지워도 그때 보여 준 내용은 그대로입니다." },

  { view: "interview", sel: "#view-interview .panel", title: "인터뷰할 사람 고르기",
    what: "한 사람을 골라 대화를 엽니다.",
    how: ["'명단'을 고르고 이름을 누르면 새 인터뷰가 열립니다.", "'이전 인터뷰'에서 예전 대화를 눌러 이어서 할 수 있습니다."],
    note: "이름을 누를 때마다 새 인터뷰가 시작됩니다(같은 사람도 마찬가지). 앞 대화는 '이전 인터뷰'에 남지만, 새 인터뷰의 참가자는 앞에서 한 이야기를 기억하지 못합니다." },
  { view: "interview", room: true, sel: "#iv-head, #iv-aware", title: "지금 이야기하는 사람",
    what: "누구와 이야기하는지, 그 사람의 인지 단계가 몇인지 보여 줍니다.",
    how: ["이름, 나이, 지역, 직업, 덕질 묶음을 확인합니다.", "인지 단계를 여기서도 바꿀 수 있습니다. 첫 질문을 보내기 전에 정해 두세요."] },
  { view: "interview", room: true, sel: "#view-interview .room > .check, #iv-log", title: "대화 기록",
    what: "주고받은 말이 위에서 아래로 쌓입니다. 발언이 올 때마다 저장됩니다.",
    how: ["답은 일본어로 오고 바로 아래에 한국어 번역이 붙습니다.", "'한국어 번역 보기'를 끄면 일본어만 봅니다.", "보여 준 카드도 기록에 함께 남습니다."],
    note: "중간에 끊겨도 '이전 인터뷰'에서 다시 열어 이어갈 수 있습니다." },
  { view: "interview", room: true, sel: "#view-interview .card-pick", title: "카드 보여 주기",
    what: "대화 중간 어느 때든 카드를 참가자 앞에 꺼내 놓습니다. Claude 를 부르지 않습니다.",
    how: ["먼저 카드 없이 몇 가지를 묻습니다.", "칸에서 카드를 고르고 '카드 보여 주기'를 누릅니다.", "이어서 질문을 보내면 그 카드를 본 상태로 답합니다. 이미 보여 준 카드는 '이미 보여 줌'으로 표시되고 다시 고를 수 없습니다."],
    note: "보여 준 카드는 되돌릴 수 없고, 그 대화가 끝날 때까지 기억합니다." },
  { view: "interview", room: true, sel: "#iv-input, #iv-send", title: "질문 보내기",
    what: "질문 한 번이 Claude 호출 1건입니다.",
    how: ["한국어로 질문해도 됩니다. Ctrl+Enter 로도 보냅니다.", "'마지막으로 그랬던 때가 언제인가요'처럼 구체적인 경험을 물어보세요.", "사용량 제한에 걸리면 잠시 뒤에 직접 다시 누릅니다. 자동으로 다시 보내지 않습니다."],
    note: "조사 목적이나 기대하는 답을 질문에 쓰지 마세요(예: '구매를 늘리려고 하는데'). 답이 그쪽으로 끌려갑니다." },
  { view: "interview", room: true, sel: "#iv-insight, #iv-docx", title: "인사이트 정리와 Word 문서",
    what: "대화를 마무리할 때 씁니다.",
    how: ["'인사이트 정리'를 누르면 지금까지의 대화를 한국어로 정리합니다(호출 1건).", "'Word 문서로 내려받기'로 .docx 를 받습니다. 순서는 유의 사항, 프로필, 인사이트, 대화 기록입니다."],
    note: "인사이트는 정리를 누른 적이 있을 때만 문서에 들어갑니다." },

  { view: "fgd", sel: 'label[for="fg-source"], #fg-members', title: "참가자 명단",
    what: "좌담회에 앉을 4~8명을 정합니다.",
    how: ["'패널 꾸리기'에서 뽑아 저장한 그룹을 고릅니다.", "아래에 이름이 체크된 채로 나옵니다. 좌담회에서 뺄 사람은 체크를 풉니다(4~8명이 남아야 시작됩니다)."],
    note: "말이 많은 사람과 조용한 사람, 지출 보수형이 섞여 있어야 의견이 갈립니다. 참가자별 인지 단계는 '페르소나' 탭에서 정합니다." },
  { view: "fgd", sel: 'label[for="fg-topic"], label[for="fg-guide"], #view-fgd .panel > .check, #view-fgd .panel > .check + .hint', title: "주제와 진행 가이드",
    what: "무슨 이야기를 어떤 순서로 물을지 적습니다.",
    how: ["주제는 한 줄로 적습니다(예: 좋아하는 그룹의 팬미팅).", "진행 가이드에는 질문을 한 줄에 하나씩 적습니다. AI 사회자가 위에서부터 차례로 묻습니다.", "'AI 사회자가 진행'을 끄면 라운드마다 내가 직접 질문을 씁니다."],
    note: "주제와 질문에 조사 목적이나 기대하는 결론을 쓰지 마세요. 참가자가 그쪽으로 끌려갑니다." },
  { view: "fgd", sel: "#fg-start, #fg-start-note", title: "FGD 시작: 첫 반응 메모",
    what: "시작하면 토론 전에 참가자마다 다른 사람 의견을 보지 않고 첫 반응을 적습니다. 남의 말에 휩쓸려 입장을 바꾸는 것을 막는 장치입니다.",
    how: ["버튼에 적힌 호출 수(참가자 수만큼)를 확인하고 누릅니다.", "누르면 바로 오른쪽에 좌담회 화면이 열리고, 첫 반응 메모가 한 명씩 쌓입니다."] },
  { view: "fgd", room: true, sel: "#fg-head", title: "좌담회 상태",
    what: "주제, 지금 라운드, 진행 방식, 이번에 쓴 Claude 호출 수, 참가자와 각자의 인지 단계를 보여 줍니다.",
    how: ["라운드는 6번까지입니다.", "참가자 이름 옆의 '인지 0~3'을 확인합니다."] },
  { view: "fgd", room: true, sel: "#view-fgd .card-pick", title: "카드 보여 주기",
    what: "라운드와 라운드 사이에 카드를 올립니다. 다음 라운드에서 전원이 그 카드를 보고 말합니다.",
    how: ["처음 한두 라운드는 카드 없이 진행해 평소 생각을 듣습니다.", "카드를 고르고 '카드 보여 주기'를 누른 뒤 다음 라운드를 진행합니다.", "AI 사회자가 켜져 있으면 카드를 본 첫인상부터 묻습니다."],
    note: "카드는 전원에게 보입니다. 일부에게만 보여 줄 수는 없습니다. 본 쪽과 안 본 쪽을 비교하려면 FGD 를 두 번 따로 여세요." },
  { view: "fgd", room: true, sel: "#fg-input, #fg-next", title: "라운드 진행",
    what: "한 라운드는 사회자 질문 하나와 참가자 전원의 발언입니다. 참가자 한 명이 호출 1건입니다.",
    how: ["'라운드 N 진행'을 누릅니다. 버튼에 이번 라운드의 호출 수가 적혀 있습니다.", "직접 묻고 싶은 것이 있으면 칸에 쓰고 누릅니다(사회자 호출 1건이 줄어듭니다). 비워 두면 AI 사회자가 진행 가이드대로 묻습니다.", "진행 중에 '멈추기'로 세울 수 있고, 같은 버튼으로 남은 사람부터 이어갑니다."],
    note: "발언 순서는 라운드마다 섞입니다. 할 말이 없는 참가자는 짧게 넘기기도 합니다." },
  { view: "fgd", room: true, sel: "#fg-summary, #fg-docx", title: "인사이트 정리와 Word 문서",
    what: "좌담회를 마무리할 때 씁니다.",
    how: ["'인사이트 정리'는 쟁점별 찬반, 가장 날카로운 반발 논리, 의견이 갈린 지점, 1:1 로 더 물어볼 만한 참가자를 한국어로 정리합니다(호출 1건).", "'Word 문서로 내려받기'로 프로필, 인사이트, 대화 기록, 보여 준 카드(이미지 포함)가 들어간 문서를 받습니다."],
    note: "왼쪽 '이전 FGD'에서 예전 좌담회를 다시 열 수 있습니다." },
  { view: "fgd", sel: "#settings-open", title: "설정: 지금 쓰는 지침 보기",
    what: "페르소나와 AI 사회자에게 실제로 전달되는 지침을 읽기 쉽게 풀어 보여 줍니다. 보기만 할 수 있습니다.",
    how: ["'설정'을 누르면 창이 열립니다. '같은 시작·끝 말투 방지'처럼 항목마다 이름이 붙어 있습니다.", "'실제로 전달되는 일본어로 보기'를 누르면 한국어 풀이 대신 전달되는 원문을 봅니다.", "대화가 열려 있으면 다음 답에 넘어갈 '이미 쓰인 말머리·말끝' 목록도 여기서 확인합니다."],
    note: "답이 기대와 다르면 여기서 어떤 지침이 들어갔는지 먼저 확인하고, 고칠 내용을 알려 주세요." },
  { view: "fgd", sel: "#tour-open", title: "여기까지입니다",
    what: "이 안내는 '사용법 안내' 버튼으로 언제든 다시 볼 수 있습니다.",
    how: ["처음이라면 이렇게 해 보세요. 패널 꾸리기에서 6명을 뽑아 저장합니다.", "페르소나에서 한 명씩 확인합니다.", "FGD 를 두 라운드 진행한 뒤 'TWS 한 줄 소개' 카드를 보여 주고 한 라운드 더 진행합니다."],
    note: "이 도구는 반발 논리, 거슬리는 지점, 말투를 살피는 용도입니다. '구매율 몇 %' 같은 수치의 근거로 쓰지 않습니다." },
];

const tour = { on: false, i: 0, saved: null, demo: {}, hole: null, pop: null };

/** 밝게 남길 곳: 화면에 실제로 보이는 것만. */
const tourTargets = (st) => [...document.querySelectorAll(st.sel)].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });

/** 밝은 칸과 안내 창의 자리를 잡는다. 스크롤·창 크기가 바뀔 때마다 다시 부른다. */
function placeTour() {
  if (!tour.on) return;
  const { hole, pop } = tour, vw = window.innerWidth, vh = window.innerHeight, edge = 8, gap = 14;
  const rects = tourTargets(TOUR_STEPS[tour.i]).map((el) => el.getBoundingClientRect());
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  const clamp = (v, max) => Math.max(edge, Math.min(v, max - edge));
  if (!rects.length) { // 보여 줄 곳이 지금 화면에 없으면 전체를 어둡게 하고 가운데에 띄운다
    Object.assign(hole.style, { left: vw / 2 + "px", top: vh / 2 + "px", width: "0px", height: "0px" });
    hole.classList.add("none");
    Object.assign(pop.style, { left: clamp((vw - pw) / 2, vw - pw) + "px", top: clamp((vh - ph) / 2, vh - ph) + "px" });
    return;
  }
  hole.classList.remove("none");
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
  tour.i = Math.max(0, Math.min(i, TOUR_STEPS.length - 1));
  const st = TOUR_STEPS[tour.i], last = tour.i === TOUR_STEPS.length - 1;
  if (view !== st.view) showView(st.view);
  const btn = (text, cls, onclick, disabled) => h("button", { type: "button", class: "btn small" + (cls ? " " + cls : ""), text, onclick, disabled });
  const next = btn(last ? "마치기" : "다음", "primary", () => (last ? endTour() : goTour(tour.i + 1)));
  tour.pop.replaceChildren(...[
    h("div", { class: "tour-top" },
      h("div", { class: "tour-tabs" }, Object.entries(TOUR_TABS).map(([v, name]) => h("button", { type: "button", class: "tour-tab", "aria-current": v === st.view ? "step" : null, text: name,
        onclick: () => goTour(TOUR_STEPS.findIndex((s) => s.view === v)) }))),
      h("button", { type: "button", class: "tour-x", "aria-label": "안내 닫기", text: "×", onclick: endTour })),
    h("p", { class: "tour-count", text: `${TOUR_TABS[st.view]} · ${tour.i + 1} / ${TOUR_STEPS.length}` }),
    h("h3", { id: "tour-title", text: st.title }),
    h("p", { class: "tour-what", text: st.what }),
    h("p", { class: "tour-label", text: "이렇게 씁니다" }),
    h("ol", {}, st.how.map((t) => h("li", { text: t }))),
    st.note && h("p", { class: "tour-note", text: st.note }),
    st.room && tour.demo[st.view] && h("p", { class: "tour-note", text: "지금 보이는 대화 화면은 안내용 예시입니다. 저장되지 않고, 안내를 닫으면 사라집니다." }),
    h("div", { class: "tour-nav" }, btn("이전", "", () => goTour(tour.i - 1), tour.i === 0), next)].filter(Boolean));
  // 옆에 안내 창을 둘 자리가 있으면 가운데로, 없으면 맨 위로 올려 그 아래에 안내 창이 들어갈 자리를 만든다.
  const els = tourTargets(st);
  if (els.length) {
    const rs = els.map((el) => el.getBoundingClientRect()), pw = tour.pop.offsetWidth;
    const side = Math.max(...rs.map((r) => r.right)) + 20 + pw <= window.innerWidth - 8 || Math.min(...rs.map((r) => r.left)) - 20 - pw >= 8;
    const tall = Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top)) > window.innerHeight * 0.7;
    els[0].scrollIntoView({ block: side && !tall ? "center" : "start", inline: "nearest" });
    if (!side) window.scrollBy(0, -16);
  }
  placeTour();
  next.focus({ preventScroll: true });
}

function startTour() {
  if (tour.on) return;
  if (talk.ctl) { // 답을 받는 중에는 화면을 바꾸지 않는다
    $("tour-open").textContent = "답을 다 받은 뒤에 눌러 주세요";
    setTimeout(() => { $("tour-open").textContent = "사용법 안내"; }, 2500);
    return;
  }
  tour.saved = { view, iv: talk.iv.session, fg: talk.fg.session };
  // 1:1 과 FGD 의 대화 화면은 대화가 열려 있어야 보인다. 열린 것이 없으면 안내 동안만 빈 예시를 띄운다(저장하지 않는다).
  const people = (sources().find((s) => s.people.length) || { people: [] }).people;
  tour.demo = { interview: !talk.iv.session && !!people.length, fgd: !talk.fg.session && !!people.length };
  if (tour.demo.interview) talk.iv.session = newInterview(people[0]);
  if (tour.demo.fgd) talk.fg.session = { mode: "fgd", title: "안내용 예시", topic: "(안내용 예시) 좋아하는 그룹의 팬미팅", guide: "", aiMod: true,
    created: new Date().toISOString(), people: people.slice(0, 8).map((p) => p.uuid), round: 0, turns: [] };
  tour.hole = h("div", { class: "tour-hole" });
  tour.pop = h("div", { class: "tour-pop", role: "dialog", "aria-modal": "true", "aria-labelledby": "tour-title" });
  for (const el of document.querySelectorAll("body > claude-header, body > .shell")) el.inert = true; // 안내 중에는 아래 화면을 누를 수 없다
  document.body.append(tour.hole, tour.pop);
  document.body.classList.add("touring");
  tour.on = true;
  goTour(0);
}

function endTour() {
  if (!tour.on) return;
  tour.on = false;
  tour.hole.remove();
  tour.pop.remove();
  document.body.classList.remove("touring");
  for (const el of document.querySelectorAll("body > claude-header, body > .shell")) el.inert = false;
  if (tour.demo.interview) talk.iv.session = tour.saved.iv;
  if (tour.demo.fgd) talk.fg.session = tour.saved.fg;
  showView(tour.saved.view);
  $("tour-open").focus();
}

$("tour-open").addEventListener("click", startTour);
document.addEventListener("keydown", (e) => {
  if (!tour.on) return;
  if (e.key === "Escape") endTour();
  else if (e.key === "ArrowRight") goTour(tour.i + 1);
  else if (e.key === "ArrowLeft") goTour(tour.i - 1);
});
window.addEventListener("resize", placeTour);
new ResizeObserver(placeTour).observe(document.body); // 자료가 늦게 와서 화면이 밀릴 때
document.addEventListener("scroll", placeTour, true); // 왼쪽 카드 안쪽 스크롤도 잡는다
