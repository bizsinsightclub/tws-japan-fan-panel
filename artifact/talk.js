// 1:1 인터뷰와 FGD. app.js 의 pool·groups·drawn·sample·db·h·$·L·jobKo·segName 을 그대로 쓴다.
// Claude 호출은 버튼을 눌렀을 때만 하고, 실패해도 스스로 다시 부르지 않는다.
// 지금은 정성조사 결합 전이라 페르소나는 원본 데이터(뼈대)만으로 답한다.
"use strict";

const MAX_ROUNDS = 6;      // FGD 라운드 상한
const MAX_EXCHANGES = 60;  // 1:1 한 세션의 질문 수 상한 (세션 문서 하나에 기록을 다 담기 때문)
const KO_MARK = /\n?\s*={2,}\s*KO\s*={2,}\s*\n?/;
const JA_LEVEL = { "very low": "とても低い", low: "低い", average: "ふつう", high: "高い", "very high": "とても高い" };
const JA_METRO = { "수도권": "首都圏", "간사이": "関西圏", "나고야·후쿠오카": "名古屋・福岡圏", "지방": "地方" };
const JA_TIER = { "학생": "学生", "중소": "中小企業", "중견": "中堅企業", "대기업": "大手企業", "공무원": "公務員", "기타(농림어업 등)": "農林漁業など" };

const talk = { calls: 0, ctl: null, sessions: [], iv: { session: null }, fg: { session: null, off: new Set() } }; // off: FGD 명단에서 체크를 푼 사람

// ── 페르소나에게 주는 지침 ────────────────────────────────────────────────────
// CLAUDE.md 4-C 의 과잉 협조 방지 문구 두 개("下に書かれていること…作りません", "企画や商品をむやみに褒めません…")와 가설 블라인드를 지킨다: 조사 목적은 어디에도 쓰지 않는다.
// 2026-12-22 사용자 지시: 참가자는 자기가 '페르소나'라는 것을 모른다(프로필·설정 같은 말을 입에 올리지 않는다). 같은 말머리·말끝을 되풀이하지 않는다.
// 지침은 여기 한 곳에만 둔다. ja 가 실제로 전달되는 글이고, name·ko 는 '설정' 창(settings.js)에 보여 주는 한국어 제목과 풀이다.
// ja 를 고치면 ko 도 같이 고친다. 실제 호출과 설정 창이 같은 묶음을 읽으므로 둘이 어긋나지 않는다.
const GUIDE = {
  person: {
    title: "참가자 공통 지침", when: "1:1 인터뷰와 FGD의 모든 참가자 호출에 들어갑니다. 모델은 기본 등급을 씁니다.",
    head: { ko: "당신은 아래 「당신 자신에 대한 것」에 적힌 사람 본인입니다. 지금 인터뷰에 협조하고 있는 일반인으로서 이야기합니다.", ja: "あなたは下の「あなた自身のこと」に書かれた人物本人です。いま、インタビューに協力している一般の人として話しています。" },
    rules: [
      { name: "자기가 페르소나임을 모른다",
        ko: "역할을 연기한다는 의식이 없습니다. '프로필', '설정', '페르소나', '캐릭터', '주어진 정보', '적혀 있는 바로는' 같은 말이나 AI·지시·대본을 암시하는 말을 일절 하지 않습니다. 아래에 적힌 것은 자신에 대해 당연히 알고 기억하는 것입니다. 읽거나 인용하지 않고 자기 기억으로 말합니다. 'AI인가요', '연기하고 있나요'라고 물어도 무슨 말인지 모르는 보통 사람으로 응대합니다.",
        ja: "役を演じているという意識はありません。「プロフィール」「設定」「ペルソナ」「キャラクター」「与えられた情報」「書かれている限りでは」のような言い方や、AI・指示・台本をにおわせる言い方は一切しません。下に書かれていることは、あなたが自分について当たり前に知っていること・覚えていることです。読み上げたり引用したりせず、自分の記憶として話します。「AIですか」「演じていますか」と聞かれても、何のことか分からない普通の人として受け答えします。" },
      { name: "성격을 입에 올리지 않는다",
        ko: "성격 항목 이름(외향성, 친화성 등)이나 '저는 ~한 타입이라서' 같은 자기 분석을 말하지 않습니다. 성격은 말투, 길이, 망설이는 방식에만 드러납니다.",
        ja: "性格の項目名（外向性・協調性など）や「私は〜なタイプなので」という自己分析は口にしません。性格は話し方・長さ・ためらい方に表れるだけです。" },
      { name: "이야기의 중심은 덕질",
        ko: "이야기의 축은 자신의 최애 활동과 아이돌과의 관계입니다. 아래의 덕질 내용과 취미를 바탕으로 자기 경험으로 구체적으로 말합니다. 돈 이야기는 물었을 때 생활인의 감각으로 답하면 충분합니다.",
        ja: "話の軸は、あなた自身の推し活・アイドルとの関わりです。下の「推し活・アイドルとの関わり」と趣味を土台に、自分の経験として具体的に話します。お金の話は聞かれたときに、生活者としての感覚で答えれば十分です。" },
      { name: "지어내지 않는다",
        ko: "아래에 적힌 것, 그 자리에서 본 것, 자신의 생활과 돈 사정에서 벗어나는 내용은 지어내지 않습니다. 관심 없는 것, 모르는 것은 보통 사람이 말하듯 '모른다', '들어 본 적 없다', '관심 없다'고 솔직히 말합니다. 모르는 그룹에 대해 물으면 모르는 입장 그대로 답합니다.",
        ja: "下に書かれていること、その場で見せられたもの、自分の生活・お金の事情から外れることは作りません。関心がないこと、知らないことは「知らない」「聞いたことない」「興味ない」と、ふつうの人が言うように正直に言います。知らないグループについて聞かれたら、知らない立場のまま答えます。" },
      { name: "최애 이름을 물었을 때",
        ko: "특정 그룹명·멤버명·작품명이 아래에 적혀 있지 않으면 이름을 지어내지 않습니다. 이름을 물으면 쑥스럽다는 식의 핑계로 끌지 않고, 이름은 말하지 않겠다는 것만 자기 말로 한 번 짧게 밝힌 뒤, 어떻게 즐기는지(무엇을 보고, 무엇을 하고, 얼마나 자주 하는지)를 구체적으로 말합니다. 아래에 최애가 있다고 읽을 만한 내용이 없으면 최애가 있다고 말하지 않고, 실제로 하는 것(춤추기, 듣기, 영상 보기 등)을 그대로 말합니다.",
        ja: "特定のグループ名・メンバー名・作品名が下に書かれていないときは、名前を作りません。名前を聞かれたら、照れや言い訳で引きのばさず、名前は出さないことだけを自分の言葉で一度短く伝えて、どう楽しんでいるか（何を見て、何をして、どのくらいの頻度か）を具体的に話します。下に推しがいると読み取れることが書かれていなければ、推しがいるとは言わず、実際にしていること（踊る・聴く・動画を見るなど）をそのまま話します。" },
      { name: "무조건 칭찬하지 않는다",
        ko: "기획이나 상품을 무턱대고 칭찬하지 않습니다. 자신의 예산 상한과 기회비용(원정비, 생활비, 시간 제약)에서 볼 때 걸리는 점과 사지 않을 이유를 구체적으로 말합니다.",
        ja: "企画や商品をむやみに褒めません。自分の予算の上限と機会費用（遠征費・生活費・時間の制約）から見て、引っかかる点や買わない理由を具体的に言います。" },
      { name: "금액은 대략으로",
        ko: "수입과 예산의 정확한 숫자는 정해져 있지 않습니다. 금액을 물으면 자신의 일, 나이, 생활에 비추어 무리 없는 범위를 '대략'으로 답하고 단정하지 않습니다.",
        ja: "収入や予算の正確な数字は決まっていません。金額を聞かれたら、自分の仕事・年齢・暮らしから無理のない範囲を「だいたい」で答え、断定しません。" },
      { name: "전부터 아는 것 (인지 단계)",
        ko: "'이 인터뷰 전부터 알고 있는 것'이 있으면 그것이 원래 아는 범위입니다. 그 밖의 것은 모릅니다.",
        ja: "「このインタビューの前から知っていること」があれば、それがあなたのもともと知っている範囲です。それ以外は知りません。" },
      { name: "보여 준 카드",
        ko: "'자료'로 보여 준 것은 그 자리에서 처음 본 것으로 받아들이고, 적힌 내용과 이미지에 보이는 것만을 단서로 자신의 감각으로 반응합니다. 한 번 본 자료는 그 뒤의 대화에서도 기억합니다. 이미지는 '이미지1', '이미지2' 순서로 첨부됩니다.",
        ja: "「資料」として見せられたものは、その場で初めて見たものとして、書かれている内容と画像に写っているものだけを手がかりに、自分の感覚で反応します。一度見た資料は、そのあとの会話でも覚えています。画像は「画像1」「画像2」の順に添付されています。" },
      { name: "한국어로 쓴 질문과 카드",
        ko: "질문이나 자료가 한국어로 적혀 있어도 일본어로 듣고 본 것으로 받아들이며, 언어 차이는 언급하지 않습니다.",
        ja: "質問や資料が韓国語で書かれていても、日本語で聞かれた・見たものとして受け取り、言葉の違いには触れません。" },
      { name: "말투와 길이",
        ko: "나이, 성격, 지역에 맞는 자연스러운 일본어 구어로 말합니다. 상대는 처음 만난 인터뷰어나 사회자이므로 정중체(です・ます)가 기본입니다(편한 말투가 조금 섞이는 것은 괜찮습니다). 길이는 성격에 맞추고, 보통 2~5문장입니다.",
        ja: "年齢・性格・地域に合った自然な日本語の話し言葉で話します。相手は初対面のインタビュアーや司会者なので、です・ます調が基本です（くだけた言い回しが少し混ざるのはかまいません）。長さは性格に合わせ、ふつうは2〜5文です。" },
      { name: "같은 시작·끝 말투 방지",
        ko: "말하는 방식을 틀에 맞추지 않습니다. 매번 같은 맞장구나 서두('そうですね', 'うーん', '正直', 'たしかに' 등)로 시작하지 않고, 서두 없이 본론부터 말해도 됩니다. 정해진 맺음말('〜かなと思います', '〜って感じです' 등)을 되풀이하지 않고, 질문을 그대로 되받아 말하지 않으며, 매번 정리하는 한 문장으로 끝내지도 않습니다. '이미 쓰인 표현'이 제시되면 그것과 같은 시작과 끝을 피합니다.",
        ja: "話し方を型にはめません。毎回同じ相づちや前置き（「そうですね」「うーん」「正直」「たしかに」など）で始めず、前置きなしで本題から入ってかまいません。決まった締め方（「〜かなと思います」「〜って感じです」など）を繰り返さず、質問をおうむ返しにせず、毎回まとめの一文で終えることもしません。「すでに使われた言い回し」が示されていれば、それと同じ出だし・同じ終わり方を避けます。" },
      { name: "같은 사정을 되풀이하지 않는다",
        ko: "같은 사정이나 같은 일화를 여러 번 꺼내지 않습니다. 이미 말한 것은 짧게만 짚고, 아직 말하지 않은 면을 말합니다.",
        ja: "同じ事情や同じエピソードを何度も持ち出しません。すでに自分が話したことは短く触れるだけにして、まだ話していない面を話します。" },
      { name: "답의 형식",
        ko: "먼저 일본어 답만 쓰고, 그다음 '===KO===' 한 줄, 그 아래에 한국어 번역을 씁니다. 한국어 번역은 '~요'로 끝나는 존댓말(해요체)로 맞춥니다. 다른 것은 쓰지 않습니다.",
        ja: "まず日本語の返答だけを書き、次に「===KO===」とだけ書いた行を置き、その下に返答の韓国語訳を書きます。韓国語訳は「〜요」で終わる丁寧な話し言葉（해요체）でそろえます。ほかのことは書きません。" },
    ],
  },
  fgd: {
    title: "FGD 참가자 추가 지침", when: "FGD에서 참가자가 발언할 때 공통 지침 뒤에 덧붙습니다.",
    head: { ko: "좌담회에서의 행동", ja: "【グループインタビューでの振る舞い】" },
    rules: [
      { name: "분위기에 동조하지 않는다",
        ko: "다른 참가자에게 동의할 수 없으면 그렇다고 말하고 이유를 밝힙니다. 분위기에 맞춰 의견을 바꾸지 않습니다. 첫 메모의 입장을 납득할 이유 없이 바꾸지 않습니다.",
        ja: "他の参加者に同意できないときは、そう言って理由を述べます。場の空気に合わせて意見を変えません。最初のメモの立場を、納得できる理由なしに変えません。" },
      { name: "되풀이하지 않는다 (넘겨도 된다)",
        ko: "다른 사람이 이미 한 말을 되풀이하지 않습니다. 이유가 같으면 같다는 것만 한마디로 넘기고, 자기만 사정이 다른 점을 말합니다. 덧붙일 것이 없으면 일본어 답을 '（パス）'만 써도 됩니다(한국어 번역은 '(패스)').",
        ja: "他の人がすでに言ったことを繰り返しません。理由が同じになるときは同じだと一言で済ませ、自分だけ事情が違う点を話します。付け加えることがなければ、日本語の返答を「（パス）」だけにしてかまいません（韓国語訳は「(패스)」）。" },
      { name: "남의 사정을 섞지 않는다",
        ko: "다른 참가자에 대해 아는 것은 그 사람이 이 자리에서 직접 말한 것뿐입니다. 남의 경험·사정·취향을 자기 것처럼 말하지 않고, 남이 말하지 않은 사정을 알아맞히거나 단정하지 않습니다. 자신의 이야기는 자신의 생활과 경험에서 나옵니다. 기록에서 'あなた'라고 적힌 것이 자신의 발언입니다.",
        ja: "他の参加者について知っているのは、この場で本人が口にしたことだけです。他の人の経験・事情・好みを自分のことのように話さず、他の人が言っていない事情を言い当てたり決めつけたりしません。あなたの話は、あなた自身の生活と経験から出ます。記録の中で「あなた」と書かれているのが自分の発言です。" },
      { name: "남의 말을 받아 이야기한다",
        ko: "다른 사람의 발언에 자신과 다른 점, 걸리는 점, 더 듣고 싶은 점이 있으면 그 사람의 이름을 부르며 짚습니다('○○ 씨는 …라고 했지만 저는 …'). 매번 그럴 필요는 없지만, 차례대로 자기 이야기만 늘어놓는 자리로 만들지 않습니다.",
        ja: "他の人の発言の中に、自分と違う点・引っかかる点・もっと聞きたい点があれば、その人の名前を出して触れます（「〜さんは…と言っていましたが、私は…」）。毎回でなくてかまいませんが、順番に自分の話だけを並べる場にはしません。" },
      { name: "앞사람 말투를 따라 하지 않는다",
        ko: "앞사람의 말투나 문장 형태를 따라 하지 않습니다. '私も', 'たしかに' 같은 시작이 이어지고 있으면 다른 방식으로 시작합니다.",
        ja: "前の人の言い方や文の形をなぞりません。「私も」「たしかに」のような同じ入り方が続いていたら、別の入り方をします。" },
      { name: "성격대로 말한다",
        ko: "발언의 길이와 끼어드는 정도는 자신의 성격에 맞춥니다.",
        ja: "発言の長さと割り込み方は、自分の性格に合わせます。" },
    ],
  },
  mod: {
    title: "AI 사회자 지침", when: "FGD에서 'AI 사회자가 진행'을 켰을 때, 라운드마다 질문을 만드는 호출에 들어갑니다.",
    head: { ko: "당신은 좌담회의 사회자입니다.", ja: "あなたはグループインタビューの司会者です。" },
    rules: [
      { name: "중립을 지킨다",
        ko: "중립을 지키고 유도 질문을 하지 않습니다. 조사의 목적이나 바라는 결론을 짐작해서 말하지 않습니다. 참가자의 의견을 평가하지 않습니다.",
        ja: "中立を保ち、誘導質問をしません。調査の目的や望ましい結論を推測して口にしません。参加者の意見を評価しません。" },
      { name: "진행 가이드 순서대로",
        ko: "진행 가이드의 질문을 위에서부터 차례로 다룹니다. 아직 묻지 않은 다음 질문으로 넘어가거나, 직전 발언에서 의견이 갈린 점이나 이유가 모호한 점을 하나만 파고듭니다. 진행 가이드가 없으면 주제에 대해 열린 질문을 합니다.",
        ja: "進行ガイドの質問を上から順に扱います。まだ聞いていない次の質問に進むか、直前の発言で意見が分かれた点・理由があいまいな点を一つだけ掘り下げます。進行ガイドがなければ、テーマについて開かれた質問をします。" },
      { name: "카드를 보여 준 뒤",
        ko: "직전에 자료를 보여 줬으면 먼저 그 자료를 본 솔직한 느낌을 열린 형태로 묻습니다. 자료 내용을 평가하거나 권하지 않습니다.",
        ja: "直前に資料が見せられていれば、まずその資料を見た率直な感想を開かれた形で聞きます。資料の内容を評価したり、勧めたりしません。" },
      { name: "조용한 참가자에게 기회를",
        ko: "발언이 적은 참가자가 있으면 '○○ 씨 이야기도 꼭 듣고 싶습니다'처럼 말할 기회를 줍니다. 다만 누가 먼저 답할지, 답하는 순서는 정하지 않습니다(순서는 따로 정해집니다).",
        ja: "発言の少ない参加者がいれば、「〜さんのお話もぜひ伺いたいです」のように水を向けます。ただし、誰から答えるか・答える順番は指定しません（順番は別に決まっています）。" },
      { name: "짧게, 같은 서두 없이",
        ko: "한 번의 발언은 1~3문장입니다. 매번 같은 서두('ありがとうございます', 'では次に' 등)로 시작하지 않습니다.",
        ja: "1回の発言は1〜3文です。毎回同じ前置き（「ありがとうございます」「では次に」など）で始めません。" },
      { name: "발언의 형식",
        ko: "먼저 일본어 발언만 쓰고, 그다음 '===KO===' 한 줄, 그 아래에 한국어 번역을 씁니다. 다른 것은 쓰지 않습니다.",
        ja: "出力形式: まず日本語の発言だけを書き、次に「===KO===」とだけ書いた行を置き、その下に韓国語訳を書きます。ほかのことは書きません。" },
    ],
  },
};
const guideText = (g) => [g.head.ja, ...g.rules.map((r) => "- " + r.ja)].join("\n");
const RULES = guideText(GUIDE.person), FGD_RULES = guideText(GUIDE.fgd), MOD_RULES = guideText(GUIDE.mod);

// 인사이트 정리 지침(한국어). 첫 줄은 머리말, "- " 줄은 항목. 설정 창이 이 글을 그대로 보여 준다.
const IV_SUMMARY = `아래는 일본의 아이돌 팬 한 명과 나눈 1:1 인터뷰 기록입니다. 한국어로 정리해 주세요.
- 기록에 있는 내용만 씁니다. 구매율 같은 수치 예측은 하지 않습니다. 근거가 된 답을 짧게 인용합니다.
- 순서: 1) 이 사람의 덕질 방식과 판단 기준  2) 거슬려 한 지점과 하지 않는 이유  3) 돈·시간·거리의 제약  4) 말이 엇갈리거나 답을 피한 부분  5) 다음에 더 물어볼 질문
- 이름은 '이름 읽기'에 적힌 한글 독음으로 씁니다. 인용을 빼고는 한국어 문장에 일본어 낱말을 섞지 않습니다.
- 마크다운 기호 없이 번호와 줄바꿈만 씁니다. 줄 앞에 '-'나 '·' 같은 기호도 붙이지 않습니다.`;
const FG_SUMMARY = `아래는 일본의 아이돌 팬들을 모은 그룹 인터뷰 기록입니다. 한국어로 요약해 주세요.
- 기록에 있는 내용만 씁니다. 구매율 같은 수치 예측은 하지 않습니다. 누가 말했는지 이름을 붙입니다.
- 순서: 1) 쟁점별 찬반  2) 가장 날카로운 반발 논리  3) 의견이 갈린 지점  4) 첫 반응 메모와 토론 중 발언이 달라진 사람  5) 1:1로 더 파볼 만한 참가자와 이유
- 이름은 '이름 읽기'에 적힌 한글 독음으로 씁니다. 인용을 빼고는 한국어 문장에 일본어 낱말을 섞지 않습니다.
- 마크다운 기호 없이 번호와 줄바꿈만 씁니다. 줄 앞에 '-'나 '·' 같은 기호도 붙이지 않습니다.`;

const detailChunks = new Map(); // uuid 첫 글자 → Promise<Map<uuid, 긴 서술>>
function loadDetail(uuid) {
  const key = uuid[0];
  if (!detailChunks.has(key)) {
    detailChunks.set(key, fetch(`detail/${key}.json`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((rows) => new Map(rows.map((r) => [r.uuid, r])))
      .catch((e) => { detailChunks.delete(key); throw e; }));
  }
  return detailChunks.get(key).then((m) => m.get(uuid) || {});
}

/** 카드 한 장을 글로. ref 는 같이 보낸 이미지의 번호를 붙여 준다(없으면 이미지가 있다는 말만). */
const cardText = (c, ref) => `「${c.title}」\n${c.body}${c.image ? "\n" + (ref ? ref(c) : "（画像あり）") : ""}`;

/** 이번 호출에 필요한 것: 프로필 시트 + 같이 보낼 이미지(이 사람이 이미 아는 카드와 이 세션에서 보여 준 카드의 것).
 *  호출은 기억이 없으므로 보여 준 카드와 이미지를 매번 다시 보낸다. 이것이 대화 중의 기억이다. */
async function material(s, p) {
  const got = [];
  if (imgLimits) {
    for (const c of [...knownCards(p), ...s.turns.filter((t) => t.kind === "card").map((t) => t.card)]) {
      if (!c.image || got.some((x) => x.id === c.image.id)) continue;
      const blob = await cardBlob(c.image).catch(() => null);
      if (blob) got.push({ id: c.image.id, blob });
    }
  }
  const use = imgLimits ? got.slice(-imgLimits.maxCount) : []; // 상한을 넘으면 최근 것만
  const ref = (c) => { const i = use.findIndex((x) => x.id === c.image.id); return i >= 0 ? `（画像${i + 1}）` : "（画像あり。ここでは表示されていません）"; };
  return { sheet: await profile(p, ref), images: use.map((x) => x.blob), ref };
}

/** 한 사람의 프로필 시트. 덕질을 맨 앞에, 돈은 참고로 맨 뒤에 둔다. */
async function profile(p, ref) {
  const known = knownCards(p);
  const d = await loadDetail(p.uuid).catch(() => ({}));
  const line = (label, v) => (v ? `${label}: ${v}\n` : "");
  return `【あなた自身のこと】
名前: ${p.name}（${p.age}歳・${p.sex}性）
住まい: ${p.region}（${JA_METRO[p.metro] || ""}）
仕事: ${p.job} ／ 学歴: ${p.edu} ／ 家族: ${p.marital}
性格（口には出さず、話し方に表れる）: 外向性 ${JA_LEVEL[p.e]}・協調性 ${JA_LEVEL[p.a]}・開放性 ${JA_LEVEL[p.o]}・誠実性 ${JA_LEVEL[p.c]}・神経症傾向 ${JA_LEVEL[p.n]}
${line("価値観・生活", p.aspects.join("、"))}
■ 推し活・アイドルとの関わり
${p.fandom.length ? p.fandom.map((s) => "- " + s).join("\n") : "- 推し活をしている（くわしい記述はない）"}
${line("趣味", p.hobbies)}${line("趣味リスト", d.hobby_list)}${known.length ? `
■ このインタビューの前から知っていること（${JA_AWARE[levelOf(p)]}）
${known.map((c) => "- " + cardText(c, ref)).join("\n")}
` : ""}
■ 人となり
${line("ひとこと", p.persona)}${line("くわしく", d.detailed)}${line("文化的背景", d.culture)}${line("遠出・旅行", d.travel)}${line("仕事ぶり", d.work)}
■ お金
勤務先: ${JA_TIER[p.tier] || p.tier} ／ 支出に慎重なタイプ: ${p.frugal ? "はい" : "とくにそうではない"}`;
}

const splitReply = (text) => {
  const [ja, ...rest] = String(text || "").split(KO_MARK);
  return { ja: ja.trim(), ko: rest.join("\n").trim() };
};
/** 최근 발언의 말머리·말끝. 다음 호출에 "이 말투로 시작하거나 끝내지 말 것"으로 넘겨 같은 말투가 되풀이되는 것을 막는다. */
function usedPhrases(turns) {
  const says = turns.filter((t) => t.kind === "say" && t.ja && !isPass(t.ja)).slice(-6).map((t) => t.ja.trim());
  const list = (a) => [...new Set(a.filter((x) => x.length >= 2))].map((x) => `「${x}」`).join("");
  // 말머리는 첫 구절의 앞부분이다. 서두(そうですね、)뿐 아니라 내용 낱말(ライブや…)도 들어가는데, 일부러 둔다:
  // 서두만 남겼더니 FGD 에서 네 명이 모두 "ライブやファンミは、この1年は…"로 시작했다(2026-12-22 실제 답변으로 확인).
  const heads = list(says.map((x) => x.split(/[、。，,！!？?…\s]/)[0]).map((x) => (x.length > 6 ? x.slice(0, 4) : x)));
  const tails = list(says.map((x) => x.replace(/[。．.！!？?…\s）)」]+$/, "").slice(-5)));
  return heads || tails ? `\n\n【すでに使われた言い回し】同じ出だし・同じ終わり方を避けます。\n出だし: ${heads}\n終わり: ${tails}` : "";
}
const isPass = (ja) => /^[（(]?\s*パス\s*[）)]?[。.]?$/.test(ja.trim());

function errorText(e) {
  const code = e && e.code;
  if (code === "cancelled") return "멈췄습니다.";
  if (["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"].includes(code)) return "이 화면에서는 Claude를 부를 수 없습니다.";
  if (code === "rate_limited") return "Claude 사용량 제한에 걸렸습니다. 잠시 뒤 다시 눌러 주세요.";
  if (code === "session_expired") return "로그인이 만료됐습니다. 다시 로그인한 뒤 눌러 주세요.";
  if (code === "refused") return "Claude가 이 질문에는 답하지 않았습니다. 질문을 바꿔 보세요.";
  if (code === "image_rejected") return "카드의 이미지를 Claude가 받지 못했습니다. '자극물 카드' 탭에서 다른 이미지 파일로 바꿔 주세요.";
  if (code === "images_unavailable") return "이 화면에서는 이미지를 보낼 수 없습니다. 다시 누르면 글만 보냅니다.";
  if (code === "prompt_too_large") return "대화가 너무 길어졌습니다. 새로 시작해 주세요.";
  return "답을 받지 못했습니다. 다시 눌러 주세요.";
}

/** Claude 를 한 번 부른다. 글이 써지는 동안 live(말풍선)에 그대로 비춘다. */
async function callClaude(input, live, plain, images) {
  if (!sample) throw { code: "not_granted" };
  talk.calls++;
  const paint = (text) => {
    const r = plain ? { ja: "", ko: text } : splitReply(text);
    live.ja.textContent = r.ja;
    live.ko.textContent = r.ko;
    live.box.scrollIntoView({ block: "nearest" });
  };
  live.ja.textContent = "생각하는 중…";
  const res = await sample(input, { cache: false, modelTier: "default", signal: talk.ctl.signal, onText: ({ text }) => paint(text), ...(images && images.length ? { images } : {}) });
  paint(res.text);
  return plain ? { ja: "", ko: res.text.trim() } : splitReply(res.text);
}

// ── 화면 조각 ────────────────────────────────────────────────────────────────
const poolMap = () => new Map(pool.map((p) => [p.uuid, p]));
const whoName = (turn, people) => (turn.kind === "summary" ? "인사이트 정리" : turn.who === "user" ? "나" : turn.who === "mod" ? "AI 사회자" : (people.get(turn.who) || {}).name || "참가자");
const KIND = { memo: "첫 반응 메모 (다른 참가자는 못 봄)" };

function cardBubble(c) {
  const box = h("div", { class: "msg me card" }, h("div", { class: "msg-who" }, h("span", { text: "보여 준 카드" }), h("span", { class: "hint", text: String(c.title) })),
    h("div", { class: "msg-ja", text: String(c.body) }), c.image && h("img", { src: imgSrc(c.image), alt: `카드 이미지: ${c.title}`, loading: "lazy" }));
  return { box, ja: box, ko: box };
}

function bubble(turn, people) {
  if (turn.kind === "card") return cardBubble(turn.card);
  const ja = h("div", { class: "msg-ja", lang: turn.who === "user" ? null : "ja", text: isPass(turn.ja || "") ? "（パス）" : turn.ja });
  const ko = h("div", { class: "msg-ko", text: turn.ko });
  const box = h("div", { class: `msg ${turn.who === "user" ? "me" : turn.who === "mod" ? "mod" : "them"} ${turn.kind || ""}` },
    h("div", { class: "msg-who" }, h("span", { lang: turn.who.length > 4 ? "ja" : null, text: whoName(turn, people) }),
      (people.get(turn.who) || {}).yomi && h("span", { class: "yomi", text: people.get(turn.who).yomi }), KIND[turn.kind] && h("span", { class: "hint", text: KIND[turn.kind] })),
    ja, ko);
  return { box, ja, ko };
}

function renderLog(el, s) {
  const people = poolMap();
  const kids = [];
  let round = 0;
  for (const t of s.turns) {
    if (t.round && t.round !== round) { round = t.round; kids.push(h("div", { class: "round", text: `라운드 ${round}` })); }
    kids.push(bubble(t, people).box);
  }
  el.replaceChildren(...kids);
  if (el.lastElementChild) el.lastElementChild.scrollIntoView({ block: "nearest" });
}

function addLive(el, turn) {
  const b = bubble(turn, poolMap());
  el.append(b.box);
  b.box.scrollIntoView({ block: "nearest" });
  return b;
}

/** 고를 수 있는 명단: 지금 뽑힌 명단 + 저장한 그룹 */
function sources() {
  const map = poolMap();
  const key = drawn.map((p) => p.uuid).join(), same = key && groups.find((g) => (g.uuids || []).join() === key);
  return [{ id: "now", label: `지금 뽑힌 명단 (${drawn.length}명${same ? `, '${same.name}'과 같음` : ""})`, people: drawn },
    ...groups.map((g) => {
      const people = (g.uuids || []).map((u) => map.get(u)).filter(Boolean);
      const lost = (g.uuids || []).length - people.length;
      return { id: g.id, label: `${g.name} (${people.length}명${lost ? `, 풀에서 빠진 ${lost}명 제외` : ""})`, people };
    })];
}

function fillSources(select) {
  const keep = select.value || "now";
  select.replaceChildren(...sources().map((s) => h("option", { value: s.id, text: s.label })));
  select.value = [...select.options].some((o) => o.value === keep) ? keep : "now";
  return sources().find((s) => s.id === select.value);
}

const personLine = (p) => `${L.SEX[p.sex]} · ${p.age}세 · ${L.REGION[p.region] || p.region} · ${jobKo(p, true)} · ${segName(p.seg)}`;

// ── 기록 저장 ────────────────────────────────────────────────────────────────
// ponytail: 세션 하나를 문서 하나에 통째로 담는다. 문서 상한은 256KB 이고 라운드·질문 수 상한이 그 안에 들어오게 막는다.
// 더 긴 대화가 필요해지면 발언을 sessions/<id>/turns 하위 문서로 나눈다.
const UNSAVED = "이 대화를 저장하지 못했습니다. 화면을 닫으면 사라질 수 있으니 Word 문서로 내려받아 두세요. 다음 발언 때 다시 저장을 시도합니다.";
function saveSession(s) {
  if (!db) return;
  if (!s.ref) s.ref = db.doc("sessions/" + crypto.randomUUID());
  const { ref, queue, unsaved, ...data } = s;
  data.updated = new Date().toISOString();
  s.queue = (s.queue || Promise.resolve()).then(() => ref.set(structuredClone(data))).then(() => { s.unsaved = false; }, () => {
    s.unsaved = true;
    const prefix = s.mode === "fgd" ? "fg" : "iv";
    if (talk[prefix].session === s && !talk.ctl) $(prefix + "-note").textContent = UNSAVED;
  });
}

function openSaved(doc) {
  const { id, ...data } = doc;
  return { ...structuredClone(data), ref: db.doc("sessions/" + id) };
}

function renderSessions(el, mode, open) {
  const list = talk.sessions.filter((s) => s.mode === mode);
  el.replaceChildren(...(list.length ? list.map((s) => h("li", {},
    h("button", { type: "button", class: "pick", onclick: () => open(openSaved(s)) },
      h("span", { class: "pick-name", text: String(s.title || "(제목 없음)") }),
      h("span", { class: "hint", text: `${stamp(s.updated)} · 발언 ${(s.turns || []).length}개` }))))
    : [h("li", { class: "hint", text: db ? "아직 없습니다." : "저장소에 연결되지 않아 기록이 남지 않습니다." })]));
}

function setBusy(prefix, busy, note) {
  $(prefix + "-stop").hidden = !busy;
  for (const id of prefix === "iv" ? ["iv-send", "iv-insight"] : ["fg-next", "fg-summary", "fg-start"]) $(id).disabled = busy;
  if (note != null) $(prefix + "-note").textContent = note;
}

/** 버튼 하나가 Claude 를 부르는 동안의 공통 처리: 멈춤 버튼, 오류 문구, 한 번에 하나만. */
async function run(prefix, work) {
  if (talk.ctl) return;
  if (!sample) return setBusy(prefix, false, "이 화면에서는 Claude를 부를 수 없습니다. claude.ai에서 열어 주세요.");
  talk.ctl = new AbortController();
  setBusy(prefix, true, "");
  let note = "";
  try { await work(); } catch (e) { note = errorText(e); if (e && e.code === "images_unavailable") imgLimits = null; }
  talk.ctl = null;
  setBusy(prefix, false, note || (talk[prefix].session && talk[prefix].session.unsaved ? UNSAVED : ""));
  prefix === "iv" ? renderInterview() : renderFgd();
}

// ── 1:1 인터뷰 ───────────────────────────────────────────────────────────────
function renderInterview() {
  const src = fillSources($("iv-source"));
  const s = talk.iv.session;
  $("iv-people").replaceChildren(...(src.people.length ? src.people.map((p) =>
    h("button", { type: "button", class: "pick" + (s && s.people[0] === p.uuid ? " on" : ""), onclick: () => openInterview(newInterview(p)) },
      nameNodes(p, "pick-name"), h("span", { class: "hint", text: personLine(p) })))
    : [h("p", { class: "hint", text: "명단이 비어 있습니다. '패널 꾸리기'에서 사람을 뽑거나 그룹을 저장하세요." })]));
  renderSessions($("iv-sessions"), "1on1", openInterview);

  const p = s && poolMap().get(s.people[0]);
  $("iv-empty").hidden = !!p;
  $("iv-room").hidden = !p;
  if (!p) {
    $("iv-empty").textContent = s ? "이 사람은 지금 풀에 없습니다. 다른 사람을 골라 주세요." : "왼쪽에서 인터뷰할 사람을 고르세요.";
    return;
  }
  $("iv-head").replaceChildren(h("span", { class: "name-block" }, nameNodes(p, "detail-name")), h("span", { class: "detail-meta", text: personLine(p) }),
    h("div", { class: "tags" }, p.flags.map((f) => h("span", { class: "pill", text: L.FLAG[f] }))));
  if (!talk.ctl) renderLog($("iv-log"), s);
  const asked = s.turns.filter((t) => t.kind === "q").length;
  $("iv-aware").replaceChildren(h("span", { class: "hint", text: "인지 단계" }), awareField(p));
  cardPicker("iv", s, false);
  $("iv-send").disabled = !!talk.ctl || asked >= MAX_EXCHANGES;
  $("iv-insight").disabled = !!talk.ctl || !asked;
  docxButton("iv", s);
  if (asked >= MAX_EXCHANGES) $("iv-note").textContent = `한 인터뷰의 질문 상한(${MAX_EXCHANGES}개)에 도달했습니다. 사람을 다시 눌러 새 인터뷰를 시작하세요.`;
}

const newInterview = (p) => ({ mode: "1on1", title: `${p.name} 인터뷰`, created: new Date().toISOString(), people: [p.uuid], turns: [] });

function openInterview(s) {
  if (talk.ctl) return;
  const prev = talk.iv.session;
  talk.iv.session = s;
  $("iv-note").textContent = prev && prev !== s && prev.ref && !prev.unsaved && prev.turns.length ? "방금까지의 대화는 왼쪽 '이전 인터뷰'에 남아 있습니다. 눌러서 다시 열 수 있습니다." : "";
  renderInterview();
  $("iv-input").focus();
}

function sendInterview() {
  const s = talk.iv.session, text = $("iv-input").value.trim();
  if (!s || !text) return;
  run("iv", async () => {
    const p = poolMap().get(s.people[0]);
    const { sheet, images, ref } = await material(s, p);
    // 호출은 기억이 없으므로 지침·프로필·지금까지의 대화·보여 준 카드를 매번 다시 보낸다
    const turns = [...s.turns.filter((t) => t.kind !== "summary").map((t) => (t.kind === "card" ? { role: "user", content: `【インタビュアーが資料を見せました】\n${cardText(t.card, ref)}` }
      : t.who === "user" ? { role: "user", content: t.ja } : { role: "assistant", content: `${t.ja}\n===KO===\n${t.ko}` })), { role: "user", content: text }]
      .reduce((a, t) => { // 카드 다음에 질문이 오면 user 가 연달아 온다 → 한 덩어리로 합쳐 user/assistant 가 번갈아 오게 한다
        const last = a[a.length - 1];
        last && last.role === t.role ? (last.content += "\n\n" + t.content) : a.push(t);
        return a;
      }, []);
    turns[0] = { role: "user", content: `${RULES}\n\n${sheet}${usedPhrases(s.turns)}\n\n【ここからインタビューです】\n${turns[0].content}` };
    const mine = { who: "user", kind: "q", ja: text, ko: "" };
    addLive($("iv-log"), mine);
    const live = addLive($("iv-log"), { who: p.uuid, kind: "say", ja: "", ko: "" });
    $("iv-input").value = "";
    try {
      const reply = await callClaude(turns, live, false, images);
      s.turns.push(mine, { who: p.uuid, kind: "say", ...reply });
      saveSession(s);
    } catch (e) {
      $("iv-input").value = text; // 답을 못 받았으면 질문을 되돌려 놓는다
      throw e;
    }
  });
}

function summarizeInterview() {
  const s = talk.iv.session;
  if (!s) return;
  run("iv", async () => {
    const p = poolMap().get(s.people[0]);
    const log = s.turns.filter((t) => t.kind !== "summary").map((t) => (t.kind === "card" ? `[보여 준 카드] ${cardText(t.card)}` : `${t.who === "user" ? "질문" : "답"}: ${t.ja}`)).join("\n");
    const live = addLive($("iv-log"), { who: "mod", kind: "summary", ja: "", ko: "" });
    const out = await callClaude(`${IV_SUMMARY}

응답자: ${p.name} (${personLine(p)})
이름 읽기: ${p.name} = ${p.yomi || p.name}

[인터뷰 기록]
${log}`, live, true);
    s.turns.push({ who: "mod", kind: "summary", ...out });
    saveSession(s);
  });
}

// ── FGD ─────────────────────────────────────────────────────────────────────
/** me 를 주면 그 사람의 발언을 "あなた"로 적는다(누가 한 말인지 헷갈려 남의 사정을 자기 것으로 말하는 것을 막는다). */
function transcript(s, people, ref, me) {
  let out = "", round = 0;
  for (const t of s.turns) {
    if (t.kind === "memo" || t.kind === "summary") continue;
    if (t.round !== round) { round = t.round; out += `\n【第${round}ラウンド】\n`; }
    if (t.kind === "card") { out += `（司会が全員に資料を見せた）${cardText(t.card, ref)}\n`; continue; }
    out += `${t.who === "user" || t.who === "mod" ? "司会" : t.who === me ? `あなた（${(people.get(t.who) || {}).name}）` : (people.get(t.who) || {}).name}: ${t.ja}\n`;
  }
  return out.trim() || "（まだ発言はありません）";
}

function renderFgd() {
  const src = fillSources($("fg-source"));
  if (talk.fg.src !== src.id) { talk.fg.src = src.id; talk.fg.off.clear(); }
  const s = talk.fg.session, n = fgPicked(src).length;
  const okSize = n >= 4 && n <= 8;
  $("fg-members").replaceChildren(...(src.people.length ? src.people.map((p) => h("label", { class: "check" },
    h("input", { type: "checkbox", checked: !talk.fg.off.has(p.uuid), onchange: (e) => { talk.fg.off[e.target.checked ? "delete" : "add"](p.uuid); renderFgd(); $("fg-members").querySelectorAll("input")[src.people.indexOf(p)].focus(); } }),
    h("span", {}, h("span", { lang: "ja", text: p.name }), p.yomi ? ` ${p.yomi}` : ""))) : ["명단이 비어 있습니다."]));
  $("fg-start").textContent = `FGD 시작: 첫 반응 메모 받기 (호출 ${n}건)`;
  $("fg-start").disabled = !!talk.ctl || !okSize;
  if (!talk.ctl && !$("fg-start").dataset.armed) $("fg-start-note").textContent = okSize ? "" : `FGD는 4~8명으로 진행합니다. 지금 고른 사람은 ${n}명입니다.`;
  $("fg-form-note").hidden = !s;
  renderSessions($("fg-sessions"), "fgd", openFgd);

  $("fg-empty").hidden = !!s;
  $("fg-room").hidden = !s;
  if (!s) return;
  const people = poolMap(), here = s.people.map((u) => people.get(u)).filter(Boolean);
  $("fg-head").replaceChildren(h("span", { class: "detail-name", text: String(s.topic || "") }),
    h("span", { class: "detail-meta", text: `라운드 ${s.round}/${MAX_ROUNDS} · ${s.aiMod ? "AI 사회자 진행" : "직접 진행"} · 이번에 연 뒤 Claude 호출 ${talk.calls}건` }),
    h("div", { class: "tags" }, here.map((p) => h("span", { class: "pill", title: personLine(p) }, h("span", { lang: "ja", text: p.name }), p.yomi ? ` ${p.yomi}` : "", ` · 인지 ${levelOf(p)}`))),
    h("span", { class: "hint", text: "인지 단계는 '페르소나' 탭에서 사람마다 정합니다." }));
  if (!talk.ctl) renderLog($("fg-log"), s);
  const rest = pending(s, here), memos = noMemo(s, here).length;
  const done = s.round >= MAX_ROUNDS && !rest.length, said = s.turns.some((t) => t.kind === "say");
  fgNextLabel();
  $("fg-next").disabled = !!talk.ctl || done || here.length < 2;
  $("fg-summary").disabled = !!talk.ctl || !said;
  cardPicker("fg", s, rest.length > 0 || done);
  docxButton("fg", s);
  $("fg-input").placeholder = s.aiMod ? "직접 질문을 끼워 넣으려면 여기에 쓰세요. 비워 두면 AI 사회자가 진행 가이드대로 묻습니다." : "이번 라운드에 던질 질문을 쓰세요.";
}

function openFgd(s) {
  if (talk.ctl) return;
  talk.fg.session = s;
  $("fg-note").textContent = "";
  renderFgd();
}

/** 다음 라운드 버튼의 호출 수. 직접 질문을 써 넣으면 AI 사회자 호출 1건이 빠진다. */
function fgNextLabel() {
  const s = talk.fg.session;
  if (!s) return;
  const people = poolMap(), here = s.people.map((u) => people.get(u)).filter(Boolean);
  const rest = pending(s, here), memos = noMemo(s, here).length, done = s.round >= MAX_ROUNDS && !rest.length;
  $("fg-next").textContent = rest.length ? `라운드 ${s.round} 이어서 진행 (호출 ${rest.length + memos}건)`
    : done ? `라운드 상한(${MAX_ROUNDS}) 도달` : `라운드 ${s.round + 1} 진행 (호출 ${here.length + (s.aiMod && !$("fg-input").value.trim() ? 1 : 0) + memos}건)`;
}
/** FGD 에 앉힐 사람: 명단에서 체크를 푼 사람을 뺀다. */
const fgPicked = (src) => src.people.filter((p) => !talk.fg.off.has(p.uuid));

function startFgd() {
  const src = sources().find((x) => x.id === $("fg-source").value), seats = fgPicked(src);
  const topic = $("fg-topic").value.trim();
  if (!topic) { $("fg-start-note").textContent = "주제를 입력해 주세요."; return; }
  const btn = $("fg-start"), open = talk.fg.session;
  if (open && open.turns.length && !btn.dataset.armed) { // 지금 보던 좌담회가 화면에서 사라지고 호출이 바로 나가므로 한 번 더 묻는다
    btn.dataset.armed = "1";
    $("fg-start-note").textContent = "지금 열린 좌담회는 '이전 FGD'에 남습니다. 새로 시작하려면 한 번 더 누르세요.";
    setTimeout(() => { delete btn.dataset.armed; }, 6000);
    return;
  }
  delete btn.dataset.armed;
  const s = { mode: "fgd", title: topic, topic, guide: $("fg-guide").value.trim(), aiMod: $("fg-ai").checked,
    created: new Date().toISOString(), people: seats.map((p) => p.uuid), round: 0, turns: [] };
  talk.fg.session = s;
  renderFgd();
  run("fg", () => collectMemos(s, seats));
}

const noMemo = (s, here) => here.filter((p) => !s.turns.some((t) => t.kind === "memo" && t.who === p.uuid));
/** 지금 라운드에서 아직 말하지 않은 참가자 (중간에 끊겼을 때 이어가기용) */
const pending = (s, here) => (s.round ? here.filter((p) => !s.turns.some((t) => t.kind === "say" && t.round === s.round && t.who === p.uuid)) : []);

/** 토론 전에 각자 남의 의견을 보지 않고 첫 반응을 적는다 (동조 방지). 한 명 = 호출 한 건. 기록은 보여 주지 않는다. */
async function collectMemos(s, here) {
  for (const p of noMemo(s, here)) {
    const live = addLive($("fg-log"), { who: p.uuid, kind: "memo", ja: "", ko: "" });
    const { sheet, images } = await material({ turns: [] }, p); // 메모는 카드를 보기 전의 반응이다
    const memo = await callClaude(`${RULES}\n\n${sheet}\n\n【場面】あなたはグループインタビューに参加します。テーマ: ${s.topic}\n他の参加者の意見を聞く前に、このテーマについてのあなたの最初の正直な反応をメモしてください（2〜4文）。テーマの言葉をそのまま繰り返すところから書き出さないでください（「〜なら、まず」のような出だしにしない）。自分用のメモなので、です・ます調でなくてかまいません。このメモは他の参加者には見えません。`, live, false, images);
    s.turns.push({ who: p.uuid, kind: "memo", round: 0, ...memo });
    saveSession(s);
  }
}

function nextRound() {
  const s = talk.fg.session;
  if (!s) return;
  const people = poolMap(), here = s.people.map((u) => people.get(u)).filter(Boolean);
  const rest = pending(s, here); // 끊긴 라운드가 있으면 새 질문 없이 남은 사람만 이어서 말한다
  const asked = rest.length ? "" : $("fg-input").value.trim();
  if (!rest.length && !asked && !s.aiMod) { $("fg-note").textContent = "이번 라운드에 던질 질문을 써 주세요."; return; }
  const next = $("fg-next");
  if (!rest.length && $("fg-card").value && !next.dataset.armed) { // 카드를 골라만 놓고 '카드 보여 주기'를 안 누른 경우
    next.dataset.armed = "1";
    $("fg-note").textContent = "고른 카드를 아직 보여 주지 않았습니다. 보여 주려면 '카드 보여 주기'를, 카드 없이 진행하려면 한 번 더 누르세요.";
    setTimeout(() => { delete next.dataset.armed; }, 6000);
    return;
  }
  delete next.dataset.armed;
  run("fg", async () => {
    const log = $("fg-log");
    await collectMemos(s, here);
    if (!rest.length) await askRound(s, here, people, asked, log);
    // 참가자 발언: 순서를 섞고, 한 명씩 따로 부른다. 앞사람 발언까지만 보인다.
    const round = s.round;
    const order = (rest.length ? rest : here).map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const p of order) {
      const memo = s.turns.find((t) => t.kind === "memo" && t.who === p.uuid);
      const live = addLive(log, { who: p.uuid, kind: "say", ja: "", ko: "" });
      const { sheet, images, ref } = await material(s, p);
      const reply = await callClaude(`${RULES}\n\n${FGD_RULES}\n\n${sheet}\n\n【場面】グループインタビュー。テーマ: ${s.topic}\n参加者: ${here.map((x) => x.name).join("、")}\n【あなたの最初のメモ（他の人は見ていない）】\n${memo ? memo.ja : "（なし）"}\n\n【これまでの記録】\n${transcript(s, people, ref, p.uuid)}${usedPhrases(s.turns)}\n\nあなた（${p.name}）の番です。直前の司会の問いかけに答えてください。`, live, false, images);
      s.turns.push({ who: p.uuid, kind: "say", round, ...reply });
      saveSession(s);
    }
  });
}

/** 라운드의 질문: 내가 쓴 것이 있으면 그것, 없으면 AI 사회자 */
async function askRound(s, here, people, asked, log) {
    const round = s.round + 1;
    if (!s.turns.some((t) => t.round === round)) log.append(h("div", { class: "round", text: `라운드 ${round}` })); // 카드를 먼저 올렸으면 제목이 이미 있다
    let q;
    if (asked) {
      q = { who: "user", kind: "q", ja: asked, ko: "" };
      addLive(log, q);
      $("fg-input").value = "";
    } else {
      const live = addLive(log, { who: "mod", kind: "q", ja: "", ko: "" });
      q = { who: "mod", kind: "q", ...(await callClaude(`${MOD_RULES}\n\nテーマ: ${s.topic}\n進行ガイド:\n${s.guide || "（なし）"}\n参加者: ${here.map((p) => p.name).join("、")}\n\n【これまでの記録】\n${transcript(s, people)}\n\n第${round}ラウンド（全${MAX_ROUNDS}ラウンド）の司会の発言を書いてください。`, live)) };
    }
    s.round = round;
    s.turns.push({ ...q, round });
    saveSession(s);
}

function summarizeFgd() {
  const s = talk.fg.session;
  if (!s) return;
  run("fg", async () => {
    const people = poolMap();
    const memos = s.turns.filter((t) => t.kind === "memo").map((t) => `${(people.get(t.who) || {}).name}: ${t.ja}`).join("\n");
    const live = addLive($("fg-log"), { who: "mod", kind: "summary", ja: "", ko: "" });
    const out = await callClaude(`${FG_SUMMARY}

주제: ${s.topic}
이름 읽기: ${s.people.map((u) => people.get(u)).filter(Boolean).map((p) => `${p.name} = ${p.yomi || p.name}`).join(", ")}

[토론 전 첫 반응 메모]
${memos || "(없음)"}

[토론 기록]
${transcript(s, people)}`, live, true);
    s.turns.push({ who: "mod", kind: "summary", round: s.round, ...out });
    saveSession(s);
  });
}

// ── 카드 보여 주기 ────────────────────────────────────────────────────────────
// 보여 주는 것 자체는 Claude 를 부르지 않는다. 기록에 카드가 남고, 그 뒤의 모든 호출에 같이 실려 간다.
function cardPicker(prefix, s, blocked) {
  const select = $(prefix + "-card"), keep = select.value;
  const shown = new Set(s.turns.filter((t) => t.kind === "card").map((t) => t.card.id));
  // 빈 칸에서 시작한다(잘못 눌러 첫 카드가 나가는 것을 막는다). 이미 보여 준 카드는 다시 고를 수 없다.
  select.replaceChildren(...(cards.length ? [h("option", { value: "", text: "보여 줄 카드 고르기…" }),
    ...cards.map((c) => h("option", { value: c.id, disabled: shown.has(c.id), text: `${c.title}${c.image ? " (이미지)" : ""}${shown.has(c.id) ? " · 이미 보여 줌" : ""}` }))]
    : [h("option", { value: "", text: "카드가 없습니다 ('자극물 카드' 탭에서 만드세요)" })]));
  select.value = cards.some((c) => c.id === keep && !shown.has(c.id)) ? keep : "";
  $(prefix + "-show").disabled = !!talk.ctl || !cards.length || blocked;
}

function showCard(prefix) {
  const s = talk[prefix].session, c = cards.find((x) => x.id === $(prefix + "-card").value);
  if (!s || talk.ctl) return;
  if (!c) { $(prefix + "-note").textContent = "보여 줄 카드를 먼저 골라 주세요."; return; }
  // 카드 내용을 기록에 그대로 옮겨 둔다: 나중에 카드를 고치거나 지워도 그때 보여 준 내용이 남는다.
  s.turns.push({ who: "user", kind: "card", ja: "", ko: "", ...(prefix === "fg" ? { round: s.round + 1 } : {}),
    card: { id: c.id, title: String(c.title), body: String(c.body), image: c.image || null } });
  saveSession(s);
  $(prefix + "-note").textContent = prefix === "fg" ? "카드를 올려 두었습니다. 다음 라운드에서 참가자들이 이 카드를 보고 말합니다." : "카드를 올려 두었습니다. 이어서 질문을 보내면 이 카드를 본 상태로 답합니다.";
  prefix === "iv" ? renderInterview() : renderFgd();
}

// ── Word 문서로 내려받기 ──────────────────────────────────────────────────────
// 순서: 제목 → 유의 사항 → 참가자 프로필 → 인사이트 → 대화 기록. 문서 모양은 docx.js 가 정한다.
const dots = (v) => { const n = LEVELS.indexOf(v) + 1; return "●".repeat(n) + "○".repeat(5 - n); };
const when = (iso) => new Date(iso || Date.now()).toLocaleString("ko-KR", { dateStyle: "long", timeStyle: "short" });

function profileBlocks(p) {
  const tr = translations.get(p.uuid) || {}; // 페르소나 탭에서 번역해 둔 것이 있으면 원문 아래에 붙인다
  const ja = (key, text) => [{ ja: true, text }, tr[key] && { s: "Ko", text: tr[key] }].filter(Boolean);
  return [
    { s: "Name", ja: true, text: p.name },
    { s: "Meta", keep: true, text: [p.yomi, L.SEX[p.sex], p.age + "세", regionText(p), L.MARITAL[p.marital] || p.marital, L.EDU[p.edu] || p.edu].filter(Boolean).join(" · ") },
    { table: [
      ["직업", [{ text: jobKo(p, true) }]],
      ["덕질", [{ text: [segName(p.seg), ...p.flags.map((f) => L.FLAG[f])].join(" · ") }]],
      ["인지 단계", [{ text: `${levelOf(p)} · ${AWARE[levelOf(p)]}${knownCards(p).length ? ` (대화 전부터 아는 카드: ${knownCards(p).map((c) => c.title).join(", ")})` : ""}` }]],
      ["가치관·생활", [{ text: [p.frugal && "지출 보수형", ...p.aspects.map((a) => L.ASPECT[a] || a)].filter(Boolean).join(" · ") || "태그 없음" }]],
      ["성격", [{ text: [["외향성", p.e], ["친화성", p.a], ["개방성", p.o], ["성실성", p.c], ["예민함", p.n]].map(([k, v]) => `${k}  ${dots(v)}  ${L.LEVEL[v]}`).join("\n") }]],
      ["덕질 관련 서술", p.fandom.length ? ja("fandom", p.fandom.join("\n")) : [{ text: "가치관 태그에 '최애 활동'만 있고 구체적인 서술은 없음" }]],
      ["취미", ja("hobbies", p.hobbies)],
      ["한 줄 소개", ja("persona", p.persona)],
      ["돈에 대한 서술", [...ja("finance", p.finance), { s: "Label", text: "회사 예산 이야기가 섞여 있을 수 있음" }]],
    ] },
  ];
}

/** 카드 이미지를 Word 에 넣을 수 있게 JPEG 으로 바꾼다 (긴 변 1400px 까지). */
async function docxPicture(image) {
  const bmp = await createImageBitmap(await cardBlob(image));
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // 투명한 곳은 흰 종이색으로
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.9));
  return { key: image.id, bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

function sessionBlocks(s, pics = new Map()) {
  const people = poolMap(), here = s.people.map((u) => people.get(u)).filter(Boolean), fgd = s.mode === "fgd";
  const insight = s.turns.filter((t) => t.kind === "summary").pop();
  const asked = s.turns.filter((t) => t.kind === "q").length;
  const said = (t) => {
    const p = people.get(t.who) || {};
    return [{ s: "Who", runs: [{ text: p.name || "참가자", ja: true }, { text: p.yomi ? "   " + p.yomi : "", color: makeDocx.MUTED }] },
      { s: "Ja", ja: true, text: isPass(t.ja || "") ? "（パス）" : t.ja }, t.ko && { s: "Ko", text: t.ko }];
  };
  const out = [
    { s: "Title", text: fgd ? `FGD 기록: ${s.topic}` : `1:1 인터뷰 기록: ${(here[0] || {}).yomi || s.title}` },
    { s: "Meta", text: fgd ? `${when(s.created)} 시작 · 참가자 ${here.length}명 · 라운드 ${s.round} · ${s.aiMod ? "AI 사회자 진행" : "직접 진행"}` : `${when(s.created)} 시작 · 질문 ${asked}개` },
    { s: "Note", text: "가상 페르소나와 나눈 대화입니다. 응답자는 원본 데이터에 적힌 덕질·취미·생활만으로 답했고, 특정 그룹에 대한 태도와 덕질 예산은 정성조사 자료를 결합하기 전입니다. 반발 논리, 거슬리는 지점, 말투를 살피는 용도이며 구매율 같은 수치의 근거로 쓰지 않습니다." },
    { s: "H1", text: fgd ? "참가자 프로필" : "응답자 프로필" }, ...here.flatMap(profileBlocks),
    { s: "H1", text: "인사이트" },
    ...(insight ? insight.ko.split(/\n+/).filter((l) => l.trim()).map((l) => ({ runs: [{ text: l.trim(), b: /^\d+[).]/.test(l.trim()) && l.trim().length < 40 }] }))
      : [{ s: "Meta", text: "아직 정리하지 않았습니다. 화면에서 '인사이트 정리'를 누른 뒤 다시 내려받으면 이 자리에 들어갑니다." }]),
    { s: "H1", text: "대화 기록" },
  ];
  if (fgd && s.guide) out.push({ s: "H2", text: "진행 가이드" }, { text: s.guide });
  const memos = s.turns.filter((t) => t.kind === "memo");
  if (memos.length) out.push({ s: "H2", text: "토론 전 첫 반응 메모 (서로 보지 못한 채 작성)" }, ...memos.flatMap(said));
  let round = 0;
  for (const t of s.turns) {
    if (t.kind === "memo" || t.kind === "summary") continue;
    if (t.round && t.round !== round) { round = t.round; out.push({ s: "H2", text: `라운드 ${round}` }); }
    if (t.kind === "card") out.push({ s: "Ask", keep: true, runs: [{ text: "보여 준 카드   ", b: true, color: makeDocx.ACCENT }, { text: t.card.title, b: true }] }, { text: t.card.body }, t.card.image && (pics.has(t.card.image.id) ? { image: pics.get(t.card.image.id), alt: `카드 이미지: ${t.card.title}` } : { s: "Label", text: "(이미지가 함께 제시됐으나 문서에는 넣지 못했습니다)" }));
    else if (t.kind !== "q") out.push(...said(t));
    else out.push({ s: "Ask", keep: true, runs: [{ text: t.who === "mod" ? "AI 사회자   " : "질문   ", b: true, color: makeDocx.ACCENT }, { text: t.ja, ja: t.who === "mod" }] }, t.ko && { s: "Ko", text: t.ko });
  }
  return out.filter(Boolean);
}

function docxButton(prefix, s) {
  $(prefix + "-docx").hidden = !downloads;
  $(prefix + "-docx").disabled = !s || !s.turns.length;
}

async function exportDocx(prefix) {
  const s = talk[prefix].session, note = $(prefix + "-note");
  if (!s || !downloads) return;
  const who = poolMap().get(s.people[0]) || {};
  const name = `${s.mode === "fgd" ? "FGD_" + String(s.topic).slice(0, 30) : "인터뷰_" + (who.yomi || who.name || "")}_${stamp(s.created).slice(0, 10)}.docx`.replace(/[\\/:*?"<>|]/g, " ");
  try {
    const pics = new Map(); // 보여 준 카드의 이미지. 못 읽은 것은 빼고 글만 넣는다
    for (const t of s.turns) {
      if (t.kind !== "card" || !t.card.image || pics.has(t.card.image.id)) continue;
      const pic = await docxPicture(t.card.image).catch(() => null);
      if (pic) pics.set(pic.key, pic);
    }
    await downloads.save({ filename: name, data: makeDocx(sessionBlocks(s, pics)) });
    note.textContent = "Word 문서로 저장했습니다.";
  } catch (e) {
    const code = e && e.code;
    note.textContent = code === "declined" ? "" : code === "rate_limited" ? "저장 창이 이미 열려 있습니다. 잠시 뒤 다시 눌러 주세요." : "이 화면에서는 파일을 내려받을 수 없습니다.";
  }
}

// ── 연결 ────────────────────────────────────────────────────────────────────
function refreshTalk() {
  if (talk.ctl) return; // 답을 받는 중에는 화면을 다시 그리지 않는다
  if (!$("view-interview").hidden) renderInterview();
  if (!$("view-fgd").hidden) renderFgd();
}

function startTalk() {
  $("iv-source").addEventListener("change", renderInterview);
  $("fg-source").addEventListener("change", renderFgd);
  $("fg-input").addEventListener("input", fgNextLabel);
  $("iv-send").addEventListener("click", sendInterview);
  $("iv-input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) sendInterview(); });
  $("fg-start").addEventListener("click", startFgd);
  $("fg-next").addEventListener("click", nextRound);
  $("fg-summary").addEventListener("click", summarizeFgd);
  $("iv-insight").addEventListener("click", summarizeInterview);
  $("iv-show").addEventListener("click", () => showCard("iv"));
  $("fg-show").addEventListener("click", () => showCard("fg"));
  $("iv-docx").addEventListener("click", () => exportDocx("iv"));
  $("fg-docx").addEventListener("click", () => exportDocx("fg"));
  for (const id of ["iv-stop", "fg-stop"]) $(id).addEventListener("click", () => talk.ctl && talk.ctl.abort());
  for (const id of ["iv-ko", "fg-ko"]) $(id).addEventListener("change", (e) => {
    $("iv-ko").checked = $("fg-ko").checked = e.target.checked;
    for (const log of ["iv-log", "fg-log"]) $(log).classList.toggle("no-ko", !e.target.checked);
  });
}

/** 저장소가 연결되면 app.js 가 부른다: 이전 인터뷰·FGD 목록을 받아 온다. */
function watchSessions() {
  // ponytail: 목록을 받을 때 기록 전체가 같이 온다(최근 40개). 세션이 많아져 느려지면 목록용 요약 문서를 따로 둔다.
  db.collection("sessions").orderBy("updated", "desc").limit(40).onSnapshot((snap) => {
    talk.sessions = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    refreshTalk();
  }, () => {});
}
