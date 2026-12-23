---
version: alpha
name: TWS 일본 팬 패널
description: 비개발자 기획자가 일본 팬(가상 패널)과 1:1·좌담회로 이야기하거나 여러 명(20~300명)에게 설문하는 단계형 화면. 검은 바탕, 라벤더 한 색, 한 화면에 할 일 하나.
colors:
  primary: "#c8b1f6"
  on-primary: "#14101f"
  primary-soft: "#272136"
  background: "#050506"
  surface: "#151517"
  surface-raised: "#1e1e22"
  line: "#2b2b31"
  key: "#2a2a31"
  key-on: "#43366a"
  edge: "#666672"
  ink: "#f3f3f6"
  muted: "#a3a3ad"
  chart: "#a07fec"
  caution: "#f6d873"
  caution-soft: "#2f2913"
  done: "#7fe0a6"
typography:
  display:
    fontFamily: Pretendard Variable
    fontSize: 44px
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: -0.03em
  headline:
    fontFamily: Pretendard Variable
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.025em
  title:
    fontFamily: Pretendard Variable
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.02em
  body:
    fontFamily: Pretendard Variable
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: -0.01em
  label:
    fontFamily: Pretendard Variable
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: -0.005em
  caption:
    fontFamily: Pretendard Variable
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0em
rounded:
  sm: 8px
  md: 12px
  lg: 20px
  full: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
motion:
  state:
    duration: 175ms
    timingFunction: cubic-bezier(0.24, 1, 0.4, 1)
  enter:
    duration: 310ms
    timingFunction: cubic-bezier(0.24, 1, 0.4, 1)
components:
  app-bar:
    backgroundColor: "{colors.background}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    height: 64px
    padding: 16px
  step-current:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: 8px
  step-done:
    backgroundColor: "{colors.background}"
    textColor: "{colors.done}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: 8px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    height: 48px
    padding: 24px
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 44px
    padding: 16px
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 44px
    padding: 16px
  chip-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 44px
    padding: 16px
  person-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: 16px
  person-row-meta:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  bubble-me:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 16px
  bubble-them:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 16px
  composer:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 8px
  tool-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: 16px
  tool-panel-picked:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: 8px
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    width: 560px
    padding: 24px
  notice-caution:
    backgroundColor: "{colors.caution-soft}"
    textColor: "{colors.caution}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: 16px
  hall-stage:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
  hall-key:
    backgroundColor: "{colors.key}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 60px
    padding: 12px
  hall-key-edge:
    backgroundColor: "{colors.edge}"
    height: 1px
  hall-key-on:
    backgroundColor: "{colors.key-on}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 60px
    padding: 12px
  chart-bar:
    backgroundColor: "{colors.chart}"
    rounded: "{rounded.sm}"
    height: 12px
  divider:
    backgroundColor: "{colors.line}"
    height: 1px
---

# TWS 일본 팬 패널

이 문서는 화면의 기준이다. 화면을 고치기 전에 읽고, 색·글자·간격 값은 `artifact/style.css` 의 `:root` 와 같게 유지한다.
형식은 Google Stitch 의 DESIGN.md 규격을 따르고, 배치 원칙은 Meta Astryx 의 문서에서 가져왔다(부품은 쓰지 않는다. 이 화면은 순수 HTML/CSS/JS 다).

## Overview

일본 팬과 마주 앉은 조용한 방이다. 도구가 아니라 **대화가 주인공**이고, 나머지는 필요할 때만 나온다.

쓰는 사람은 일본어를 읽지 못하는 한국의 홍보 담당자다. 조사 용어를 모르고, 설명서를 읽지 않고, 눌러 보면서 익힌다. 그래서 화면은 세 단계로 나뉘고, 단계마다 가운데에 할 일 하나가 있다.

홈 → 1 사람(누구와) → 2 대화(무엇을 묻고 무엇을 들었나) → 3 정리
홈 → 1 사람(누구에게) → 2 설문(무엇을) → 3 결과(몇 명이 어떤 말을 했나)

설문은 여러 명(20~300명)에게 같은 것을 묻는 일이라 대화 화면을 쓰지 않는다. 단계 수와 위 줄, 아래 주 버튼의 자리는 똑같다.

질문을 정하는 화면을 따로 두지 않는다. 2026-12-22 에 있던 `질문` 단계는 똑같이 생긴 입력칸 다섯 개가 늘어서 "여기서 뭘 해야 할지 안 보인다"는 말을 들었다. 지금은 대화 화면을 열면 첫 질문이 적힌 입력칸 하나가 가운데에 있고, 자료와 질문은 양옆의 도구로 놓인다.

처음 연 사람이 설명 없이 첫 질문까지 가면 성공이다.

## Colors

- **라벤더(primary):** 지금 누를 것과 이미 고른 것. 장식으로 쓰지 않는다. 한 화면에서 라벤더로 채운 큰 버튼은 하나다.
- **옅은 라벤더(primary-soft):** 내가 한 말, 지금 있는 단계.
- **노랑(caution):** 결과가 한쪽으로 쏠릴 수 있다는 주의. 다른 뜻으로 쓰지 않는다. 객석에서는 뽑힌 사람의 2% 이하인 단추의 사람 수에 쓴다(조건으로 걸러서 없는 것은 빼고).
- **민트(done):** 끝난 단계와 이미 물은 질문의 체크 표시.
- **보라(chart):** 막대와 오각형, 답을 받는 진행 막대. 설문에서 "보기에 없는 답"의 막대는 회색(muted)이다. 누를 수 있는 것과 헷갈리지 않게 primary 보다 짙다.
- **응원봉 불빛:** 켜진 응원봉은 ink 심지에 primary 에서 chart 로 번지는 빛, 꺼진 자리는 옅은 muted 점이다. 번지는 빛은 객석과 켠 조명 버튼의 작은 불에만 쓴다.
- **조명 버튼(key · key-on · edge):** 객석 옆의 단추에만 쓴다. 판(surface) 위에서 단추로 보이도록 바탕을 한 단계 더 밝히고, 테두리는 판과 3:1 이상 차이 나는 edge 로 두른다. 켜면 바탕이 key-on, 테두리가 primary 가 된다.
- 글자색은 본문(ink)과 보조(muted) 두 가지뿐이다. 더 흐린 글자를 만들지 않는다.
- 어두운 화면 한 가지로만 쓴다. 밝은 테마는 없다.

## Typography

서체는 Pretendard, 일본어는 Pretendard JP 다. 크기는 다섯 단계뿐이다. 예외는 하나, 응원봉 객석의 무대에 적는 사람 수(display 44px, 객석이 작으면 headline)다. 다른 곳에 display 를 쓰지 않는다.

- **headline:** 화면의 질문 한 줄("어떤 팬과 이야기할까요?"). 화면마다 하나.
- **title:** 창 제목, 정리 결과의 소제목.
- **body:** 대화와 이름. 읽는 글은 모두 이 크기다.
- **label:** 버튼, 고르는 것, 사람의 한 줄 정보.
- **caption:** 시각, 횟수 같은 곁가지. 이보다 작은 글자는 없다.

중요도는 크기가 아니라 굵기와 두 글자색으로 나눈다. 13px 과 일본어는 자간을 조이지 않는다. 한국어는 낱말 단위로 줄을 바꾼다.

## Layout

내용보다 틀을 먼저 정한다. 옆 칸은 대화 화면(자료·질문)과 설문 결과(요약)에만 두고, 그 자리에서 바로 쓰는 것만 넣는다. 이동 메뉴·조건·설정을 옆 칸에 넣지 않는다.

- 글과 입력은 640px, 목록과 고르기는 960px, 채팅은 720px 을 넘지 않는다.
- 대화 화면은 왼쪽 자료(240px) · 가운데 채팅 · 오른쪽 질문(304px)이다. 양옆 칸은 스크롤해도 제자리에 있고, 칸이 길면 칸 안에서만 스크롤한다.
- 설문의 사람 단계는 한 판이다. 너비 960px 이상이면 왼쪽에 보는 객석, 오른쪽에 누르는 단추(420px)를 둔다. 그보다 좁으면 단추가 객석 아래로 내려온다. 고르는 곳을 판 밖에 따로 두지 않는다. 너비 900px 이상에서는 제목과 인원을 한 줄에 둔다. 창이 낮으면 단추 16개가 한눈에 들어오도록 줄인다: 높이 820px 이하에서는 단추를 52px 로 낮추고 묶음 사이를 16px 로, 730px 이하(노트북의 보통 창)에서는 묶음 이름을 단추 왼쪽에 둔다. 높이 380px 이하(크게 확대한 화면)에서는 이 화면의 아래 줄을 붙여 두지 않는다.
- 설문 정하기는 640px 한 줄이고 옆 칸이 없다. 설문 결과는 왼쪽 결과(640px) · 오른쪽 요약(376px)이다. 요약은 스크롤해도 제자리에 있고, 길면 칸 안에서만 스크롤한다.
- 왼쪽 칸은 자료 다섯 장까지. 나머지는 "모두 보기"에 둔다.
- 오른쪽 칸 맨 아래 "쌓인 맥락"은 질문이 길어도 늘 보인다.
- 간격은 4px 의 배수다. 붙어 있는 것 8, 한 묶음 안 16, 묶음 사이 32.
- 주 버튼은 언제나 화면 아래 같은 자리에 붙어 있다. 스크롤해야 보이는 주 버튼은 없다(예외는 둘: 설문의 추천 버튼, 까닭은 아래 Components 에 있다. 그리고 창 높이가 380px 이하인 설문의 사람 단계).

| 화면 폭 | 대화 화면 | 설문 결과 | 단계 표시 |
|---|---|---|---|
| 1100px 이상 | 자료 · 채팅 · 질문 세 칸 | 결과 · 요약 두 칸 | 세 단계 이름을 모두 보인다 |
| 700~1099px | 채팅만. 자료와 질문은 입력칸 위의 버튼으로 연다 | 요약이 결과 위에 온다. 요약할 것이 없으면 감춘다 | 세 단계 이름을 모두 보인다 |
| 700px 미만 | 위와 같고, 옆 창은 화면 전체를 덮는다. 추천 질문은 한 줄로 밀어 본다 | 위와 같다 | "2/3 대화" |

400px 폭에서 가로 스크롤이 생기지 않는다. 높이가 너비를 따르는 그림(응원봉 객석)이 있는 화면은 스크롤 막대가 놓일 자리를 늘 비워 둔다(`scrollbar-gutter: stable`). 그러지 않으면 막대가 생겼다 없어졌다 하며 끝없이 다시 그려진다.

## Elevation & Depth

그림자를 쓰지 않는다. 깊이는 면의 밝기 세 단계로만 나타낸다: 바탕(background) → 놓인 것(surface) → 만질 수 있는 것(surface-raised). 예외는 객석 옆의 조명 버튼 하나다: 번지지 않는 4px 두께로 도톰해 보이게 하고, 누르면 3px 내려간다.

옆 창과 대화상자가 열리면 뒤를 어둡게 덮는다. 창 위에 또 창을 띄우지 않는다.

## Shapes

- 누르는 것은 알약 모양(full, 객석 옆의 조명 버튼만 12px), 말풍선과 큰 선택 칸은 20px(lg), 입력칸과 알림은 12px(md), 작은 막대는 8px(sm).
- 사람, 질문, 지난 대화는 카드가 아니라 **줄**이다. 줄 사이는 1px 구분선으로 나눈다.
- 카드 안에 카드를 넣지 않는다.

## Motion & Micro-interaction

- 고르고 켜고 끄는 변화는 175ms, 옆 창이 들어오는 움직임은 310ms. 예외는 응원봉 객석 하나다: 왼쪽부터 1초 안에 켜지고, 잠깐 흔든 뒤 3초 안에 멈춘다. 사람이나 켠 단추가 바뀔 때만 움직이고, 저절로 되풀이하지 않는다.
- 답이 써지는 동안 글자가 그대로 늘어난다. 따로 도는 표시를 두지 않고 "생각하는 중"이라고 적는다.
- `prefers-reduced-motion` 이면 움직임을 모두 끈다.

## Voice & Content Strategy

- 해요체로 짧게. 한 화면의 안내문은 두 문장을 넘지 않는다.
- 버튼은 누르면 일어나는 일을 동사로 적는다. "확인", "다음" 만 적은 버튼은 없다.
- 조사 용어를 쉬운 말로 바꾼다.

| 쓰지 않는 말 | 쓰는 말 |
|---|---|
| FGD | 좌담회 |
| 페르소나 | 이 사람, 참가자 |
| 자극물 카드 | 자료 카드 |
| 인지 단계 | TWS 를 아는 정도 |
| 호출 6건 | Claude 6회 |
| 라운드 2 | 질문 2 |
| 분류 | 답을 보기로 나누기 |
| 구매율 40% | 40명 (비율로 적지 않는다) |

- Claude 를 부르는 버튼에는 횟수를 함께 적는다("좌담회 시작하기 · Claude 13회"). 부르지 않는 버튼에는 적지 않는다.
- 막혔을 때는 무엇이 문제인지와 지금 할 수 있는 일을 한 문장에 적는다.
- 대화는 한국어로 크게 보이고, 일본어 원문은 말풍선의 버튼으로 그 자리에서 바꿔 본다. 이름은 한글 독음이 먼저, 한자는 작게.

## Components

- **단계 표시:** 위 줄 가운데. 맨 앞에 "홈"을 글자로 적는다(제목이 홈으로 가는 버튼인 줄 몰라 세 명이 모두 짐작으로 눌렀다). 끝난 단계는 민트 체크와 함께 누를 수 있고, 아직 못 간 단계는 눌리지 않는다. 앞으로 가는 것은 화면 아래 주 버튼으로만 한다.
- **사람 줄:** 얼굴 사진(둥글게 48px, 대화의 이름 옆 32px, 사람 창 96px. AI가 만든 가상 얼굴이라 옆에 이름이 있을 때는 대체 글을 비운다) → 이름(독음) → 나이·성별·지역 → 즐기는 방식. 이름을 누르면 옆 창에서 자세히 본다. 줄 하나의 정보는 세 덩이를 넘지 않는다.
- **고르는 알약:** 여러 개를 켤 수 있는 것과 하나만 고르는 것을 섞어 놓지 않는다. 높이 44px.
- **말풍선:** 내 말은 오른쪽 옅은 라벤더, 상대 말은 왼쪽 회색, 사회자 말은 테두리만 있는 왼쪽 칸. 보여 준 자료 카드는 가운데 넓게: 사진을 크게 보이고, 글은 "함께 준 글 보기"로 접고, 맨 아래에 참가자가 사진까지 봤는지 글만 봤는지를 적는다.
- **시작 전 대화 화면:** 가운데에 얼굴, "○○ 님에게 무엇을 물어볼까요?", 첫 질문이 적힌 입력칸, "묻기" 버튼이 한 덩어리로 있다. 첫 답이 오면 입력칸은 아래로 내려가고 그 자리에 대화가 쌓인다. 좌담회는 입력칸 대신 주제와 "좌담회 시작하기"가 있다.
- **입력칸:** 화면에 하나. 보내기는 하나. 답을 받는 동안에는 보내기 자리가 "멈추기"로 바뀐다. 쓰던 글은 묶음이나 자료를 바꿔도 지우지 않고, 다른 질문에 자리를 내주면 질문 목록에 남긴다.
- **붙인 자료:** 입력칸 안 맨 위의 한 칸. 사진(80×56), "같이 보여 줄 자료", 제목, 무엇을 보고 답하는지(사진과 글 / 글만) 한 줄, 오른쪽 끝에 "✕ 빼기" 버튼(높이 44px). 1:1 과 좌담회가 같은 모양이다. 글 한 줄과 작은 글자 버튼으로 두었을 때는 붙었는지, 어떻게 빼는지 알아보기 어려웠다.
- **왼쪽 칸(보여 줄 자료):** 사진(80×56)과 제목. 누르면 질문에 붙고 한 번 더 누르면 빠진다. 붙은 것은 옅은 라벤더로 칠하고, 보여 준 것은 민트로 "✓ 봄"이라고 적는다. 자료만 따로 보내는 버튼은 없다.
- **오른쪽 칸(물어볼 질문):** 묶음을 고르는 알약, 질문 줄, 쌓인 맥락. 1:1은 질문을 누르면 입력칸에 들어가고, 좌담회는 그 자리에서 펼쳐져 고치고 순서를 바꾼다. 한 번에 하나만 펼친다.
- **다음 한 걸음:** 답 아래에 이어서 물을 말을 최대 세 개 보인다. 누르면 입력칸에 들어가고, 보내는 것은 사람이 한다.
- **홈의 큰 선택 칸:** 셋(1:1, 좌담회, 설문). 그림과 이름, 한 줄 설명. 넓으면 나란히, 좁으면 아래로 놓인다.
- **지난 기록 줄(이어서 하기):** 제목, 어디까지 했는지, 마지막 말. 줄을 누르면 이어지고 오른쪽 끝의 "삭제"(테두리 없는 글자 버튼, 높이 44px)를 누르면 "정말 삭제"로 바뀌며 한 번 더 눌러야 지워진다. 홈에는 다섯 줄까지만 보이고 나머지는 "지난 기록 N개 모두 보기" 창에 둔다. 쓰던 질문도 같은 줄이고 같은 방법으로 지운다.
- **응원봉 객석(설문의 사람 단계):** 응원봉 하나가 한 사람이고, 왼쪽부터 나이 순서로 앉는다. 막대는 쓰지 않는다(모든 막대가 비슷해 보이고, 정작 중요한 "30~35세 0명"이 가장 흐렸다).
  - 고르는 것은 모두 **조명 버튼**이다: 이름, 그 아래 몇 명인지, 오른쪽 위에 작은 불. 네 조건(즐기는 방식·나이·지역·성별)이 같은 모양, 같은 간격(12px, 묶음 사이 24px)으로 한 판에 줄을 맞춘다. 켠 단추는 이름을 ink 로 두고 사람 수만 primary 로 적는다. 마우스를 올린 테두리는 muted 다(primary 테두리는 켜졌다는 뜻이다). 나이만 객석 구역에 붙이고 나머지를 양옆에 흩었을 때는 "랜덤한 위치", "클릭 가능한 콘텐츠라는 느낌이 없다"는 지적을 받았다. 그림에 맞춰 이름표를 흩어 놓지 않는다.
  - 누르면 그 사람들의 봉만 켜지고 무대에 몇 명인지 적힌다. 같은 항목 안에서는 하나라도, 항목끼리는 모두 맞는 사람이다. 아무것도 누르지 않으면 모두 켜져 있다.
  - 켜 보는 것만으로는 사람이 바뀌지 않는다. 켠 것이 지금 조건과 다르면 화면 아래 줄이 바뀐다: "200명 중 79명이 켜졌어요. 이런 사람은 모두 992명 있어요." · "이런 사람만 200명 뽑기"(보조) · "지금 200명 그대로 계속"(주). 켜져 있던 사람은 그대로 남고 나머지 자리만 새로 채워진다. 다 끄면 보조 버튼이 "이 조건 풀고 200명 뽑기"가 된다. 보조 버튼을 판 안에 두었을 때는 노트북 높이에서 가려져, 켜 보기만 하고 "계속"을 눌러 조건이 말없이 빠졌다.
  - 맞는 사람이 0명이어도 객석과 켠 단추는 그대로 보인다. 무엇을 꺼야 하는지 알 수 있어야 한다.
  - 이 화면에서는 위의 고르는 알약을 두지 않는다. 같은 이름이 두 곳에 있으면 무엇을 눌러야 하는지 헷갈린다.
  - 참가자의 이름은 "뽑힌 사람 보기" 창에 둔다.
- **설문 질문 줄:** 번호, 질문, 보기 한 줄. 누르면 그 자리에서 펼쳐 고친다. 한 번에 하나만 펼친다. 묻기 시작하면 잠기고, 고치려면 새 설문을 만든다.
- **설문의 주 버튼:** 질문이 없으면 "추천 설문 만들기", 하나라도 있으면 "먼저 20명에게 묻기"다. 추천 버튼만은 화면 아래가 아니라 채우는 칸 바로 밑에 둔다. 같은 자리에 두면 질문이 만들어지는 순간 묻기로 바뀌어 잘못 누른다. "200명 모두에게"는 그 옆의 보조 버튼이다.
- **결과 막대:** 보기 이름, 막대, 몇 명. 줄 전체가 버튼이고 누르면 그 답들이 옆 창에 열린다. 0명인 보기도 지우지 않는다. 퍼센트를 적지 않는다. 아직 나누지 않은 답은 맨 앞에 회색 막대로 두고, 하나도 나누지 않았으면 0명 대신 –로 적는다. 답이 오는 동안에도 자리가 바뀌지 않게 보기 순서를 그대로 둔다.
- **한눈에 보기(설문 요약):** 결과 옆의 칸 하나. 마지막 사람까지 물으면 저절로 채워지고, 그 전에는 "설문이 끝나면 여기에 결과를 요약해 드려요."를 보인다. 덜 물었거나 보기를 고친 뒤에는 "요약하기 · Claude 1회" 버튼(보조 버튼)으로 받는다. 답이나 보기가 바뀌기 전의 요약이면 그렇다고 적는다. 다시 받다가 실패해도 앞의 요약을 지우지 않는다.
- **보기 고치기:** 질문마다 막대 아래 오른쪽에 작은 버튼 하나. 옆 창에서 보기를 한 줄에 하나씩 고치고 "이 보기로 다시 나누기"를 누른다. 보기를 짓기 전에는 막대 대신 답 세 개를 보이고, 묶을 수 없는 질문은 말만 보인다.
- **받는 동안:** 진행 막대와 남은 시간, 지금까지 부른 횟수를 보이고 버튼은 "멈추기" 하나만 둔다.
- **옆 창:** 사람 자세히, 조건 더 보기, 뽑힌 사람, 설문의 답, 자료 카드, 지침 보기. 닫으면 보던 자리로 돌아온다.
- **빈 화면:** 비어 있다는 말만 하지 않고 다음에 누를 버튼을 함께 둔다.

## Do's and Don'ts

세어서 확인할 수 있는 규칙이다. 화면을 고칠 때마다 센다.

- 채운 라벤더 버튼은 화면마다 하나
- 처음 보이는 선택지는 화면마다 20개 이하(명단·질문·말풍선처럼 되풀이되는 줄과 거기에 딸린 버튼은 빼고 센다). 설문의 사람 단계만 21개다: 네 조건의 단추 16개에 인원·다시 뽑기·조건 더 보기·아래 버튼 둘이 더해진다
- 안내문은 화면마다 두 문장 이하(지금 몇 명인지처럼 상태를 알리는 글은 빼고 센다)
- 글자 크기는 다섯 종(객석 무대의 숫자 하나는 예외), 모서리는 네 종 (이보다 늘리지 않는다)
- 화면을 옮기는 수단은 위 줄의 단계 표시와 아래 주 버튼뿐
- 누르는 것의 높이는 44px 이상 (말풍선 안의 작은 글자 버튼은 32px 이상)

하지 않는다.

- 전체 통계와 한 사람의 정보를 한 화면에 섞지 않는다(설문 결과의 답도 옆 창에서 연다)
- 설문 결과를 비율이나 예측처럼 보이게 하지 않는다. 가상의 팬이라는 문장을 결과 화면에 늘 둔다
- 원본에 없는 정보를 화면에 만들지 않는다
- 설명이 필요한 버튼을 설명으로 메우지 않는다. 버튼을 고친다
- 넓은 화면의 빈자리를 채우려고 정보를 더하지 않는다. 내용을 가운데로 모은다
