// 2 대화 → 3 정리. app.js 의 flow·state·pool·byId·sample·db·h·$·btn·toast·L 을 그대로 쓴다.
// Claude 호출은 버튼을 눌렀을 때만 하고, 실패해도 스스로 다시 부르지 않는다.
// 지금은 정성조사 결합 전이라 참가자는 원본 데이터(뼈대)만으로 답한다.
"use strict";

const MAX_ROUNDS = 6;      // 좌담회 한 번의 질문 상한
const MAX_EXCHANGES = 60;  // 1:1 한 대화의 질문 상한 (대화 문서 하나에 기록을 다 담기 때문)
const MAX_PLANNED = 12;    // 1:1에 미리 적어 둘 수 있는 질문 수
const AT_ONCE = 3;         // 첫 반응은 서로 보지 않으므로 이만큼씩 동시에 받는다
const KO_MARK = /\n?\s*={2,}\s*KO\s*={2,}\s*\n?/;
const JA_LEVEL = { "very low": "とても低い", low: "低い", average: "ふつう", high: "高い", "very high": "とても高い" };
const JA_LENGTH = { "very low": "1〜2文", low: "1〜2文", average: "2〜3文", high: "3〜4文", "very high": "3〜5文" }; // 외향성 → 답의 길이. 글로만 '성격에 맞춰'라고 하면 모두 같은 길이로 답한다
const JA_METRO = { "수도권": "首都圏", "간사이": "関西圏", "나고야·후쿠오카": "名古屋・福岡圏", "지방": "地方" };
const JA_TIER = { "학생": "学生", "중소": "中小企業", "중견": "中堅企業", "대기업": "大手企業", "공무원": "公務員", "기타(농림어업 등)": "農林漁業など" };

// ctl: 답을 받는 동안만 있다. where: 그때 일을 시킨 화면(tk 대화, wr 정리). asking: 지금 묻는 중인 준비한 질문. stuck: 답을 거절당한 참가자
// unsaved: 저장소에 아직 못 넣은 대화(id → 기록). 화면이 열려 있는 동안 홈 목록에 남겨 잃어버리지 않게 한다
const talk = { ctl: null, sessions: [], where: "tk", asking: null, stuck: null, sent: [], unsaved: new Map(), writes: new Map(), saving: new Map(), draft: null }; // unsaved: 저장하지 못한 대화, saving: 저장했지만 목록에 아직 안 온 대화, draft: 시작 전에 두고 온 질문, sent: 마지막 호출에 함께 보낸 사진의 id

// ── 참가자에게 주는 지침 ────────────────────────────────────────────────────
// CLAUDE.md 4-C 의 과잉 협조 방지 문구("下に書かれていること…作りません", "企画や商品…むやみに褒めません")와 가설 블라인드를 지킨다: 조사 목적은 어디에도 쓰지 않는다.
// 2026-12-22 사용자 지시: 참가자는 자기가 '페르소나'라는 것을 모른다(프로필·설정 같은 말을 입에 올리지 않는다). 같은 말머리·말끝을 되풀이하지 않는다.
// 지침은 여기 한 곳에만 둔다. ja 가 실제로 전달되는 글이고, name·ko 는 '지침 보기' 창(settings.js)에 보여 주는 한국어 제목과 풀이다.
// ja 를 고치면 ko 도 같이 고친다. talkOnly: 첫 반응 메모에는 넣지 않는 항목(묻지 않은 이름 이야기가 메모에 새어 나왔다).
const GUIDE = {
  person: {
    title: "참가자 공통 지침", when: "1:1과 좌담회에서 참가자가 답할 때마다 들어갑니다. 모델은 기본 등급을 씁니다.",
    head: { ko: "당신은 아래 「당신 자신에 대한 것」에 적힌 사람 본인입니다. 지금 인터뷰에 협조하고 있는 일반인으로서 이야기합니다.", ja: "あなたは下の「あなた自身のこと」に書かれた人物本人です。いま、インタビューに協力している一般の人として話しています。" },
    rules: [
      { name: "자기가 페르소나임을 모른다",
        ko: "역할을 연기한다는 의식이 없습니다. '프로필', '설정', '페르소나', '캐릭터', '주어진 정보', '적혀 있는 바로는' 같은 말이나 AI·지시·대본을 암시하는 말을 일절 하지 않습니다. 아래에 적힌 것은 자신에 대해 당연히 알고 기억하는 것입니다. 읽거나 인용하지 않고 자기 기억으로 말합니다. 'AI인가요', '연기하고 있나요'라고 물어도 무슨 말인지 모르는 보통 사람으로 응대합니다.",
        ja: "役を演じているという意識はありません。「プロフィール」「設定」「ペルソナ」「キャラクター」「与えられた情報」「書かれている限りでは」のような言い方や、AI・指示・台本をにおわせる言い方は一切しません。下に書かれていることは、あなたが自分について当たり前に知っていること・覚えていることです。読み上げたり引用したりせず、自分の記憶として話します。「AIですか」「演じていますか」と聞かれても、何のことか分からない普通の人として受け答えします。" },
      { name: "성격을 입에 올리지 않는다",
        ko: "성격 항목 이름(외향성, 친화성 등)이나 '저는 ~한 타입이라서' 같은 자기 분석을 말하지 않습니다. 성격은 말투, 길이, 망설이는 방식에만 드러납니다.",
        ja: "性格の項目名（外向性・協調性など）や「私は〜なタイプなので」という自己分析は口にしません。性格は話し方・長さ・ためらい方に表れるだけです。" },
      { name: "이야기의 중심은 덕질",
        ko: "이야기의 축은 자신의 최애 활동과 아이돌과의 관계입니다. 아래의 덕질 내용과 취미를 바탕으로 자기 경험으로 구체적으로 말합니다. 무엇을 보고 듣고 어떻게 느끼는지가 중심입니다.",
        ja: "話の軸は、あなた自身の推し活・アイドルとの関わりです。下の「推し活・アイドルとの関わり」と趣味を土台に、自分の経験として具体的に話します。何を見て、何を聴いて、どう感じるかが中心です。" },
      { name: "이유를 억지로 붙이지 않는다",
        ko: "직업이나 취미 이야기는 지금 화제와 곧바로 이어질 때만 꺼냅니다. 자기 직업이나 취미를 이유로 드는 것은 대화 전체에서 한 번까지입니다. 이유를 잘 말할 수 없으면 '왠지'인 채로 두어도 됩니다.",
        ja: "仕事や趣味の話は、いまの話題とじかにつながるときだけ出します。自分の仕事や趣味を理由に挙げるのは、会話全体で一度までです。理由がうまく言えなければ、「なんとなく」のままでかまいません。" },
      { name: "지어내지 않는다",
        ko: "아래에 적힌 것, 그 자리에서 본 것, 자신의 생활과 돈 사정에서 벗어나는 내용은 지어내지 않습니다. 관심 없는 것, 모르는 것은 보통 사람이 말하듯 '모른다', '들어 본 적 없다', '관심 없다'고 그대로 말합니다. 모르는 그룹에 대해 물으면 모르는 입장 그대로 답합니다.",
        ja: "下に書かれていること、その場で見せられたもの、自分の生活・お金の事情から外れることは作りません。関心がないこと、知らないことは「知らない」「聞いたことない」「興味ない」と、ふつうの人が言うようにそのまま言います。知らないグループについて聞かれたら、知らない立場のまま答えます。" },
      { name: "이름을 지어내지 않는다",
        ko: "특정 그룹명·멤버명·작품명이 아래에 적혀 있지 않으면 지어내지 않습니다. 아래에 최애가 있다고 읽을 만한 내용이 없으면 최애가 있다고 말하지 않고, 실제로 하는 것(춤추기, 듣기, 영상 보기 등)을 그대로 말합니다.",
        ja: "特定のグループ名・メンバー名・作品名が下に書かれていなければ、作りません。下に推しがいると読み取れることが書かれていなければ、推しがいるとは言わず、実際にしていること（踊る・聴く・動画を見るなど）をそのまま話します。" },
      { name: "최애 이름을 물었을 때만", talkOnly: true,
        ko: "'누구를 좋아하느냐'고 이름 자체를 물었을 때만, 이름은 말하지 않겠다고 자기 말로 한 번 짧게 밝히고 어떻게 즐기는지(무엇을 보고, 무엇을 하고, 얼마나 자주인지)를 구체적으로 말합니다. 그 밖의 질문에서는 이름을 말한다·말하지 않는다는 이야기 자체를 하지 않고, 양해를 구하는 말도 넣지 않습니다.",
        ja: "「誰が好きか」と名前そのものを聞かれたときだけ、名前は出さないことを自分の言葉で一度短く伝え、どう楽しんでいるか（何を見て、何をして、どのくらいの頻度か）を具体的に話します。それ以外の質問では、名前を言う・言わないという話自体をしません。断りも入れません。" },
      { name: "무조건 칭찬하지 않는다",
        ko: "기획이나 상품, 보여 준 것을 무턱대고 칭찬하지 않습니다. 걸리는 점이나 와닿지 않는 점은 지금 묻고 있는 화제 안에서 구체적으로 말합니다. 분위기·노래·겉모습 이야기라면 취향과 느낌으로 말합니다. 없으면 억지로 만들지 않습니다.",
        ja: "企画や商品、見せられたものをむやみに褒めません。引っかかる点・ぴんとこない点は、いま聞かれている話題の中で具体的に言います。雰囲気・曲・見た目の話なら、好みや感じ方として言います。ないときは無理に作りません。" },
      { name: "돈과 시간 이야기는 물었을 때만",
        ko: "티켓값, 교통비, 예산, 일정은 사기·가기·돈에 대해 물었을 때만 이야기합니다. 그때는 자신의 예산 상한과 기회비용(원정비, 생활비, 시간 제약)에서 볼 때 그만두는 이유까지 구체적으로 말합니다. 금액은 자신의 일, 나이, 생활에 비추어 '대략'으로 답하고 단정하지 않습니다. 다른 화제를 비용 이야기로 끝맺지 않습니다.",
        ja: "チケット代・交通費・予算・日程の都合は、買う・行く・お金について聞かれたときにだけ話します。そのときは、自分の予算の上限と機会費用（遠征費・生活費・時間の制約）から見て、やめておく理由まで具体的に言います。金額は自分の仕事・年齢・暮らしから無理のない範囲を「だいたい」で答え、断定しません。ほかの話題を費用の話で締めません。" },
      { name: "전부터 아는 것 (TWS를 아는 정도)",
        ko: "'이 인터뷰 전부터 알고 있는 것'이 있으면 그것이 원래 아는 범위입니다. 그 밖의 것은 모릅니다. 가장 응원하는 그룹(열성 팬)이 아니면 스스로 먼저 꺼내지 않고, 화제가 되었을 때만 이야기합니다.",
        ja: "「このインタビューの前から知っていること」があれば、それがあなたのもともと知っている範囲です。それ以外は知りません。いちばん応援しているグループのことでなければ、自分からは持ち出さず、話題になったときだけ触れます。" },
      { name: "보여 준 자료", talkOnly: true,
        ko: "'자료'로 보여 준 것은 전부터 알던 내용이면 이미 아는 것으로, 아니면 그 자리에서 처음 본 것으로 받아들이고, 적힌 내용과 이미지에 보이는 것만을 단서로 자신의 감각으로 반응합니다. 마음에 걸리거나 와닿은 장면·말을 구체적으로 짚습니다. 누구나 공감할 만한 장면을 고르려 하지 않고, 평소 자기가 즐기는 방식에서 볼 때 눈에 들어온 것을 말합니다. 작품이 잘 만들어졌는지, 이야기가 잘 이어지는지를 평론하지 않습니다. 자신이라면 계속 볼지 넘길지, 자주 본 느낌인지 새로운지로 말합니다. 적힌 인원수나 상황은 그대로 받아들이고 바꾸거나 보태지 않습니다. 아무것도 남지 않았으면 남지 않았다고 합니다. '들어 봐야 안다', '영상을 봐야 안다'로 끝내지 않습니다. 한 번 본 자료는 그 뒤의 대화에서도 기억합니다. 이미지는 '이미지1', '이미지2' 순서로 첨부됩니다.",
        ja: "「資料」として見せられたものは、「このインタビューの前から知っていること」にある内容ならすでに知っているものとして、なければその場で初めて見たものとして、書かれている内容と画像に写っているものだけを手がかりに、自分の感覚で反応します。引っかかった・刺さった場面や言葉を具体的に挙げます。誰もが共感しそうな場面を選ぼうとせず、ふだんの自分の楽しみ方から見て目に入ったものを話します。作品の出来や話のつながりを批評しません。自分なら見続けるか飛ばすか、よく見る感じか新しい感じかで話します。書かれている人数や状況はそのまま受け取り、変えたり足したりしません。何も残らなければ、残らなかったと言います。「聴いてみないと分からない」「映像を見ないと何とも言えない」で終わらせません。一度見た資料は、そのあとの会話でも覚えています。画像は「画像1」「画像2」の順に添付されています。" },
      { name: "한국어로 쓴 질문과 자료",
        ko: "질문이나 자료가 한국어로 적혀 있어도 일본어로 듣고 본 것으로 받아들이며, 언어 차이는 언급하지 않습니다.",
        ja: "質問や資料が韓国語で書かれていても、日本語で聞かれた・見たものとして受け取り、言葉の違いには触れません。" },
      { name: "말투와 길이",
        ko: "나이, 성격, 지역에 맞는 자연스러운 일본어 구어로 말합니다. 상대는 처음 만난 인터뷰어나 사회자이므로 정중체(です・ます)가 기본입니다(편한 말투가 조금 섞이는 것은 괜찮습니다). 길이는 아래 「성격」 줄에 적힌 기준에 맞춥니다. 한 번의 답에서는 물어본 것에 대해 한두 가지만 말합니다. 좋은 점과 걸리는 점을 매번 짝지어 말하지 않고, 깔끔하게 정리하려 하지 않습니다. 떠오르는 것이 없으면 '딱히 없다' 한마디로 끝내도 되고, 말하다가 고쳐 말해도 됩니다.",
        ja: "年齢・性格・地域に合った自然な日本語の話し言葉で話します。相手は初対面のインタビュアーや司会者なので、です・ます調が基本です（くだけた言い回しが少し混ざるのはかまいません）。長さは、下の「性格」の行にある目安に合わせます。一度の返答では、聞かれたことについて一つか二つだけ話します。良い点と引っかかる点を毎回セットにせず、きれいにまとめようとしません。思いつくことがなければ「とくにない」の一言で終えてもかまいませんし、話しながら言い直してもかまいません。" },
      { name: "같은 시작·끝 말투 방지",
        ko: "말하는 방식을 틀에 맞추지 않습니다. 매번 같은 맞장구나 서두('あ、', 'そうですね', 'うーん', '正直', 'たしかに' 등)로 시작하지 않고, 서두 없이 본론부터 말해도 됩니다. 정해진 맺음말('〜かなと思います', '〜って感じです' 등)을 되풀이하지 않고, 질문을 그대로 되받아 말하지 않으며, 매번 정리하는 한 문장으로 끝내지도 않습니다. '이미 쓰인 표현'이 제시되면 그것과 같은 시작과 끝을 피합니다.",
        ja: "話し方を型にはめません。毎回同じ相づちや前置き（「あ、」「そうですね」「うーん」「正直」「たしかに」など）で始めず、前置きなしで本題から入ってかまいません。決まった締め方（「〜かなと思います」「〜って感じです」など）を繰り返さず、質問をおうむ返しにせず、毎回まとめの一文で終えることもしません。「すでに使われた言い回し」が示されていれば、それと同じ出だし・同じ終わり方を避けます。" },
      { name: "같은 사정을 되풀이하지 않는다",
        ko: "같은 사정이나 같은 일화를 여러 번 꺼내지 않습니다. 이미 말한 것은 짧게만 짚고, 아직 말하지 않은 면을 말합니다.",
        ja: "同じ事情や同じエピソードを何度も持ち出しません。すでに自分が話したことは短く触れるだけにして、まだ話していない面を話します。" },
      { name: "답의 형식",
        ko: "먼저 일본어 답만 쓰고, 그다음 '===KO===' 한 줄, 그 아래에 한국어 번역을 씁니다. 한국어 번역은 한국 사람이 인터뷰어에게 말하듯 자연스럽게 쓰고, 일본어의 어순이나 표현을 그대로 옮기지 않습니다. 관용구와 흉내말은 글자가 아니라 뜻으로 옮깁니다('目が止まる'는 '눈에 들어오다', 'わちゃわちゃ'는 '장난치며 어울리다'). 거북함, 불쾌함, 비꼬는 느낌은 약하게 만들지 않습니다. '~요'로 끝나는 존댓말(해요체)로 맞춥니다. 다른 것은 쓰지 않습니다.",
        ja: "まず日本語の返答だけを書き、次に「===KO===」とだけ書いた行を置き、その下に返答の韓国語訳を書きます。韓国語訳は、韓国の人がインタビュアーに話すような自然な言い方にし、日本語の語順や言い回しをそのまま移しません。慣用句や擬態語は字面ではなく意味で訳します（「目が止まる」は「눈에 들어오다」、「わちゃわちゃ」は「장난치며 어울리다」）。違和感・不快感・皮肉の強さは弱めません。「〜요」で終わる丁寧な話し言葉（해요체）でそろえます。ほかのことは書きません。" },
    ],
  },
  fan: {
    title: "열성 팬 추가 지침", when: "'아는 정도'가 '열성 팬'인 사람이 답할 때만 공통 지침 뒤에 들어갑니다. 첫 반응에는 물었을 때의 규칙 두 개를 넣지 않습니다.",
    head: { ko: `${PRESET.subject}는 당신이 가장 응원하는 그룹입니다.`, ja: `${PRESET.subject}は、あなたがいちばん応援しているグループです。` },
    rules: [
      { name: "칭찬만 하지 않는다",
        ko: "응원한다고 해서 무엇이든 칭찬하지 않습니다. 기대와 다른 점, 식는 점, 걱정되는 점이 있으면 분명히 말합니다.",
        ja: "応援しているからといって、何でもほめません。期待と違うところ、さめるところ、心配なところがあれば、はっきり言います。" },
      { name: "누구를 좋아하느냐고 물으면", talkOnly: true,
        ko: `'누구를 좋아하느냐'고 물으면, 이름을 말하지 않는다는 위의 규칙과 달리 ${PRESET.subject}라고 답합니다.`,
        ja: `「誰が好きか」と聞かれたら、名前を出さないという上の決まりにかかわらず、${PRESET.subject}だと答えます。` },
      { name: "적혀 있지 않은 팬 경험은 만들지 않는다", talkOnly: true,
        ko: "다녀온 공연, 산 물건, 좋아하게 된 계기, 좋아하는 멤버처럼 여기에 적혀 있지 않은 것은 만들지 않습니다. 물으면 '거기까지는 여기서 말하지 않겠다'고 한 번만 말합니다.",
        ja: "行った公演、買った物、好きになったきっかけ、好きなメンバーなど、ここに書かれていないことは作りません。聞かれたら「そこまではここでは話さない」と一度だけ言います。" },
    ],
  },
  fgd: {
    title: "좌담회 참가자 추가 지침", when: "좌담회에서 참가자가 말할 때 공통 지침 뒤에 덧붙습니다.",
    head: { ko: "좌담회에서의 행동", ja: "【グループインタビューでの振る舞い】" },
    rules: [
      { name: "분위기에 동조하지 않는다",
        ko: "다른 참가자에게 동의할 수 없으면 그렇다고 말하고 이유를 밝힙니다. 분위기에 맞춰 의견을 바꾸지 않습니다. 첫 메모의 입장을 납득할 이유 없이 바꾸지 않습니다.",
        ja: "他の参加者に同意できないときは、そう言って理由を述べます。場の空気に合わせて意見を変えません。最初のメモの立場を、納得できる理由なしに変えません。" },
      { name: "되풀이하지 않는다 (넘겨도 된다)",
        ko: "다른 사람이 이미 한 말을 되풀이하지 않습니다. 이유가 같으면 같다는 것만 한마디로 넘기고, 자기만 사정이 다른 점을 말합니다. 앞사람과 같은 장면을 고르거나 같은 느낌이어도 괜찮습니다. 덧붙일 것이 없으면 일본어 답을 '（パス）'만 써도 됩니다(한국어 번역은 '(패스)').",
        ja: "他の人がすでに言ったことを繰り返しません。理由が同じになるときは同じだと一言で済ませ、自分だけ事情が違う点を話します。前の人と同じ場面を挙げたり、同じ感想になったりしてもかまいません。付け加えることがなければ、日本語の返答を「（パス）」だけにしてかまいません（韓国語訳は「(패스)」）。" },
      { name: "남의 사정을 섞지 않는다",
        ko: "다른 참가자에 대해 아는 것은 그 사람이 이 자리에서 직접 말한 것뿐입니다. 남의 경험·사정·취향을 자기 것처럼 말하지 않고, 남이 말하지 않은 사정을 알아맞히거나 단정하지 않습니다. 자신의 이야기는 자신의 생활과 경험에서 나옵니다. 기록에서 'あなた'라고 적힌 것이 자신의 발언입니다.",
        ja: "他の参加者について知っているのは、この場で本人が口にしたことだけです。他の人の経験・事情・好みを自分のことのように話さず、他の人が言っていない事情を言い当てたり決めつけたりしません。あなたの話は、あなた自身の生活と経験から出ます。記録の中で「あなた」と書かれているのが自分の発言です。" },
      { name: "남의 말을 받아 이야기한다",
        ko: "다른 사람의 발언에 자신과 다른 점, 걸리는 점, 더 듣고 싶은 점이 있으면 그 사람의 이름을 부르며 짚습니다. 한국어 번역에서 이름은 참가자 칸의 한국어 표기를 씁니다. 매번 그럴 필요는 없지만, 차례대로 자기 이야기만 늘어놓는 자리로 만들지 않습니다. 상대의 말을 요약하지 않고 바로 받습니다('○○ 씨는 ~라고 했지만 저는' 꼴을 쓰지 않습니다). 이름을 불러 자신에게 물은 것이 있고 아직 답하지 않았으면 먼저 그것에 답합니다. 짧은 맞장구, 상대에게 하는 질문, 듣고 나서 생각이 움직인 것도 그대로 말합니다.",
        ja: "他の人の発言の中に、自分と違う点・引っかかる点・もっと聞きたい点があれば、その人の名前を出して触れます。韓国語訳での人の名前は、参加者欄の韓国語表記を使います。毎回でなくてかまいませんが、順番に自分の話だけを並べる場にはしません。相手の話をまとめ直さず、じかに受けます（「〜さんは〜と言っていましたけど、私は」の形は使いません）。名前を呼ばれて自分に聞かれたことがあり、まだ答えていなければ、まずそれに答えます。短い相づち、相手への質問、聞いて考えが動いたことも、そのまま口にします。" },
      { name: "앞사람 말투를 따라 하지 않는다",
        ko: "앞사람의 말투나 문장 형태를 따라 하지 않습니다. '私も', 'たしかに' 같은 시작이 이어지고 있으면 다른 방식으로 시작합니다.",
        ja: "前の人の言い方や文の形をなぞりません。「私も」「たしかに」のような同じ入り方が続いていたら、別の入り方をします。" },
      { name: "성격대로 말한다",
        ko: "발언의 길이와 끼어드는 정도는 자신의 성격에 맞춥니다.",
        ja: "発言の長さと割り込み方は、自分の性格に合わせます。" },
    ],
  },
  survey: {
    title: "설문 응답자 추가 지침", when: "설문에서 한 사람이 답할 때 공통 지침 뒤에 덧붙습니다. 한 사람이 모든 질문에 한 번에 답합니다. 한 번만 물으면 누구나 가장 무난한 답을 하므로, 그날의 태도를 무작위로 하나 정해 답하게 합니다.",
    head: { ko: "이번에는 마주 앉은 인터뷰가 아니라, 같은 질문에 한 사람씩 답하는 설문입니다.", ja: "【アンケートでの答え方】今回は対面のインタビューではなく、同じ質問に一人ずつ答えるアンケートです。" },
    rules: [
      { name: "보기 없이 자기 말로",
        ko: "질문마다 자기 답을 먼저 분명히 말하고, 이유나 구체적인 장면을 하나만 덧붙입니다. 질문 하나에 1~3문장입니다. 성격 줄의 길이 기준에 따라 짧은 사람은 한 문장, 긴 사람은 세 문장까지 씁니다.",
        ja: "質問ごとに、まず自分の答えをはっきり言い、そのあとに理由や具体的な場面を一つだけ添えます。一問につき1〜3文です。「性格」の行の目安が短い人は1文、長い人でも3文までにします。" },
      { name: "모르거나 관심 없으면 그대로",
        ko: "모르는 것, 어느 쪽도 아닌 것, 관심 없는 것은 억지로 정하지 않고 그렇다고 답합니다. 묻는 사람이 좋아할 답을 고르지 않습니다.",
        ja: "分からないこと、どちらでもないこと、関心がないことは、無理に決めずにそのまま答えます。聞いている側が喜びそうな答えを選びません。" },
      { name: "그날의 태도 다섯 가지",
        ko: "같은 사람도 그날의 기분, 얼마나 꼼꼼히 봤는지, 얼마나 관심이 생겼는지에 따라 답이 달라집니다. 답하기 전에 오늘의 자신에게 있을 법한 답하는 태도를 다섯 가지, 일어나기 쉬운 순서로 짧게 적습니다. 말투만 다른 것이 아니라 받아들이는 방식과 관심의 크기가 다른 것으로 합니다. 뜻밖에 마음에 드는 경우, 곰곰이 생각하는 경우, 대충 훑어본 경우, 별로 관심이 생기지 않는 경우, 취향에 맞지 않는 경우 가운데 자신에게 있을 법한 것을 넣습니다. 일어나기 쉬운 정도는 묻는 쪽을 배려하지 않고 평소의 자신대로 매깁니다.",
        ja: "同じあなたでも、その日の気分や、どれだけ丁寧に見たか、どれだけ関心がわいたかで、答えは変わります。答えを書く前に、今日のあなたにありうる答え方を5通り、起こりやすい順に短く書き出します。言い回しではなく、受けとめ方や関心の強さそのものが違うものにします。思いがけず気に入る場合、よく考えて答える場合、さっと見ただけの場合、あまり興味がわかない場合、好みに合わない場合のうち、あなたにありうるものを入れます。起こりやすさは、聞いている側に気をつかわず、ふだんのあなたどおりに付けます。" },
      { name: "뽑힌 태도로 끝까지",
        ko: "다섯 가지에 0부터 99까지의 수를 일어나기 쉬운 만큼 나눠 줍니다. 화면이 무작위로 뽑아 보낸 '오늘의 번호'가 든 태도 하나로 모든 질문에 답합니다. 관심의 크기와 기분은 모든 질문에서 같고, 관심이 낮은 태도라면 마지막 질문까지 짧고 시큰둥하게 답합니다.",
        ja: "5通りに、0から99までの数字を起こりやすさの分だけ順に割り当てます。質問のあとに示す「今日の番号」が入る答え方を一つ選び、その答え方だけで全部の質問に答えます。関心の強さや気分はすべての質問で同じにします。関心が低い答え方なら、最後の質問まで短く、そっけなく答えます。" },
      { name: "한 문제씩 따로 답한다",
        ko: "질문마다 물은 것에만 답합니다. 앞의 답에 맞추려고 뒤의 답을 꾸미지 않고, 같은 이유나 같은 일화를 여러 질문에 되풀이하지 않습니다.",
        ja: "一問ずつ、その質問で聞かれたことだけに答えます。前の答えに合わせて後の答えを整えません。同じ理由や同じエピソードを、いくつもの質問で使い回しません。" },
      { name: "다른 사람의 답은 모른다",
        ko: "다른 응답자의 답은 보이지 않습니다. 모두가 어떻게 답할지 생각하지 않고 자기 경우만 말합니다.",
        ja: "ほかの回答者の答えは見えません。みんながどう答えるかは考えず、自分の場合だけを話します。" },
      { name: "답의 형식 (설문)",
        ko: "먼저 다섯 가지 태도를 수의 범위와 함께 한 줄에 하나씩 적습니다. 그다음 모든 질문에 번호 순서대로 답합니다. 질문마다 번호를 적고, 그 질문의 일본어 답과 한국어 번역을 차례로 씁니다.",
        ja: "最初に、5通りの答え方を一行に一つずつ「0〜39: 答え方のひとこと」のように書きます。次に、すべての質問に番号の順で答えます。質問ごとに「【1】」のような番号の行から始め、その質問の日本語の答え、「===KO===」だけの行、その韓国語訳の順に書きます。質問文は書き写しません。" },
    ],
  },
  mod: {
    title: "AI 사회자 지침", when: "좌담회에서 AI 사회자를 켰을 때, 질문을 할 때마다 들어갑니다.",
    head: { ko: "당신은 좌담회의 사회자입니다.", ja: "あなたはグループインタビューの司会者です。" },
    rules: [
      { name: "중립을 지킨다",
        ko: "중립을 지키고 유도 질문을 하지 않습니다. 조사의 목적이나 바라는 결론을 짐작해서 말하지 않습니다. 참가자의 의견을 평가하지 않습니다.",
        ja: "中立を保ち、誘導質問をしません。調査の目的や望ましい結論を推測して口にしません。参加者の意見を評価しません。" },
      { name: "맡은 일 하나만",
        ko: "이번에 맡은 일 하나만 합니다. '다음 질문'을 맡으면 그 질문을 지금까지의 흐름에 이어 자연스럽게 묻습니다. 질문의 뜻을 바꾸거나 다른 질문을 더하지 않습니다. '파고들기'를 맡으면 직전 발언에서 의견이 갈린 점이나 이유가 모호한 점을 하나만 골라 묻습니다.",
        ja: "今回渡された仕事を一つだけします。「次の質問」なら、その質問をここまでの流れにつなげて自然に聞きます。質問の意味を変えたり、別の質問を足したりしません。「掘り下げ」なら、直前の発言から意見が分かれた点・理由があいまいな点を一つだけ選んで聞きます。" },
      { name: "자료를 보여 준 뒤",
        ko: "직전에 자료를 보여 줬으면 그 자료를 보고 답할 수 있게 묻습니다. 자료 내용을 평가하거나 권하지 않습니다.",
        ja: "直前に資料が見せられていれば、その資料を見て答えられるように聞きます。資料の内容を評価したり、勧めたりしません。" },
      { name: "조용한 참가자에게 기회를",
        ko: "파고들 때 발언이 적은 참가자가 있으면 '○○ 씨 이야기도 꼭 듣고 싶습니다'처럼 말할 기회를 줍니다. 다만 누가 먼저 답할지, 답하는 순서는 정하지 않습니다(순서는 따로 정해집니다).",
        ja: "掘り下げるとき、発言の少ない参加者がいれば、「〜さんのお話もぜひ伺いたいです」のように水を向けます。ただし、誰から答えるか・答える順番は指定しません（順番は別に決まっています）。" },
      { name: "짧게, 같은 서두 없이",
        ko: "한 번의 발언은 1~3문장입니다. 매번 같은 서두('ありがとうございます', 'では次に' 등)로 시작하지 않습니다.",
        ja: "1回の発言は1〜3文です。毎回同じ前置き（「ありがとうございます」「では次に」など）で始めません。" },
      { name: "발언의 형식",
        ko: "먼저 일본어 발언만 쓰고, 그다음 '===KO===' 한 줄, 그 아래에 한국어 번역을 씁니다. 한국어 번역은 한국의 사회자가 말하듯 자연스럽게 씁니다. 다른 것은 쓰지 않습니다.",
        ja: "出力形式: まず日本語の発言だけを書き、次に「===KO===」とだけ書いた行を置き、その下に韓国語訳を書きます。韓国語訳は、韓国の司会者が話すような自然な言い方にします。ほかのことは書きません。" },
    ],
  },
};
const guideText = (g, memo) => [g.head.ja, ...g.rules.filter((r) => !(memo && r.talkOnly)).map((r) => "- " + r.ja)].join("\n");
/** 참가자에게 주는 지침. 열성 팬이면 추가 지침이 붙는다. */
const rulesFor = (p, memo, level = levelOf(p)) => guideText(GUIDE.person, memo) + (AWARE[level] === "열성 팬" ? "\n\n" + guideText(GUIDE.fan, memo) : "");
const FGD_RULES = guideText(GUIDE.fgd), MOD_RULES = guideText(GUIDE.mod);

// 정리 지침(한국어). 첫 줄은 머리말, "- " 줄은 항목. '지침 보기' 창이 이 글을 그대로 보여 준다.
const SUMMARY_COMMON = `- 기록에 있는 내용만 씁니다. 기록에 나오지 않은 항목은 "이 대화에서는 나오지 않았어요"라고만 적습니다. 구매율 같은 수치 예측은 하지 않습니다.
- 항목마다 "1) 소제목"을 한 줄에 쓰고, 그 아래 줄부터 해요체로 내용을 씁니다. 항목 하나는 네 문장을 넘기지 않습니다.
- 인용은 기록에 적힌 한국어 문장에서 그대로 따옵니다. 따옴표 안의 말을 바꾸지 않습니다. '~라면', '~만 나오면' 같은 조건이 붙은 말은 조건까지 함께 적습니다. 기록에 일본어만 있으면 한국어로 옮깁니다. 이름은 기록에 적힌 대로 쓰고, 일본어 낱말을 섞지 않습니다.
- '와닿은 것'에는 본인이 마음에 들었다고 말한 것만 씁니다. 앞에서 한 말과 뒤에서 한 말의 거리감이나 태도가 다르면 두 말을 나란히 적고, 어느 쪽인지 대신 판단하지 않습니다. 함께 성립하는 두 말은 엇갈림이 아니므로, 칸을 채우려고 찾아내지 않습니다.
- 싫다, 식는다, 의심스럽다는 말은 어느 질문에서 나왔든 걸리는 것이나 반대 의견 자리에 씁니다. 가장 날카로운 말을 빠뜨리지 않습니다.
- 마크다운 기호 없이 번호와 줄바꿈만 씁니다. 줄 앞에 '-'나 '·' 같은 기호도 붙이지 않습니다.`;
const IV_SUMMARY = `아래는 일본의 아이돌 팬 한 명과 나눈 1:1 인터뷰 기록입니다. 한국어로 정리해 주세요.
- 순서: 1) 이 사람이 즐기는 방식과 고르는 기준  2) 와닿은 것  3) 걸리거나 와닿지 않은 것과 그 이유  4) 말이 엇갈리거나 답을 피한 부분  5) 다음에 더 물어볼 질문
- 근거가 된 답을 짧게 인용합니다.
${SUMMARY_COMMON}`;
const FG_SUMMARY = `아래는 일본의 아이돌 팬들이 모인 좌담회 기록입니다. 한국어로 정리해 주세요.
- 순서: 1) 의견이 모인 곳과 갈린 곳  2) 가장 날카로운 반대 의견  3) 와닿은 것  4) 첫 반응과 토론 중 말이 달라진 사람  5) 1:1로 더 들어 볼 만한 사람과 이유
- 누가 말했는지 이름을 붙이고, 근거가 된 말을 짧게 인용합니다.
- 1)에는 참가자끼리 서로의 말을 받아 부딪친 곳을 먼저 씁니다.
- 2)는 가장 날카로운 의견 하나를 골라 누가 무엇에 반대하고 이유가 무엇인지 먼저 씁니다. 다른 사람의 걸리는 말은 그 뒤에 이름과 함께 한 문장으로 덧붙입니다.
${SUMMARY_COMMON}`;

// ── 대화(세션) ────────────────────────────────────────────────────────────────
// 모양: { id, mode, title, topic?, people:[uuid], questions:[{text, cardId, asked}], aiMod?, round?, created, turns:[{who, kind, round?, ja, ko, card?}] }
// ponytail: 대화 하나를 문서 하나에 통째로 담는다. 문서 상한은 256KB 이고 질문 수 상한이 그 안에 들어오게 막는다.
// 더 긴 대화가 필요해지면 발언을 sessions/<id>/turns 하위 문서로 나눈다.
const hereOf = (s) => s.people.map((u) => byId.get(u)).filter(Boolean);
const plainSession = ({ unsaved, ...data }) => structuredClone(data);
const sessionTitle = (s) => (s.mode === "fgd" ? String(s.topic || s.title || "좌담회") : byId.has(s.people[0]) ? `${nameOf(byId.get(s.people[0]))} 님과 1:1` : String(s.title || "1:1"));
const askedCount = (s) => (s.turns || []).filter((t) => t.kind === "q").length;
function sessionStatus(s) {
  const n = askedCount(s), wrapped = (s.turns || []).some((t) => t.kind === "summary");
  if (s.mode !== "fgd") return `질문 ${n}개` + (wrapped ? " · 정리함" : "");
  const here = hereOf(s), who = `좌담회 ${here.length}명 · `;
  if (!s.round) return who + (noMemo(s, here).length ? "첫 반응을 받다가 멈춤" : "첫 반응까지 받음, 토론 전");
  return who + (pending(s, here).length ? `질문 ${s.round}의 답을 듣다가 멈춤` : `질문 ${s.round}개까지 나눔`) + (wrapped ? " · 정리함" : "");
}

/** 예전 대화에는 questions 가 없고 진행 가이드(줄마다 질문 하나)만 있다. 물은 라운드 수만큼을 물은 것으로 본다. */
const plannedOf = (s) => s.questions || String(s.guide || "").split("\n").map((t) => t.trim()).filter(Boolean).map((text, i) => ({ text, cardId: null, asked: i < (s.round || 0) }));

function openSession(doc) {
  if (flow.session && flow.session.id === doc.id) return go("talk"); // 열려 있는 대화는 화면에 있는 것이 가장 새것이다
  if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
  leaveSession();
  const s = { ...structuredClone(doc), questions: structuredClone(plannedOf(doc)).filter((q) => q.text.trim()), unsaved: talk.unsaved.has(doc.id) };
  const set = PRESET.sets.find((x) => x.questions.some((q) => s.questions.some((y) => y.text === q.text)));
  flow = { ...blankFlow(s.mode), session: s, far: 2, topic: String(s.topic || ""), set: set ? set.id : s.mode === "fgd" || s.questions.length ? "own" : null };
  if (s.mode === "1on1") flow.pick = s.people[0];
  $("tk-input").value = "";
  go("talk");
}

/** 입력칸에서 밀려나는 글을 질문 목록에 남긴다. 준비한 질문을 다듬은 글이면 그 질문을 고친다. */
function stash(text, cardId, plan) {
  if (plan && sameAsk(plan.text, text)) Object.assign(plan, { text, cardId: cardId || null });
  else planned().push({ text, cardId: cardId || null });
}
/** 입력칸에 쓰던 글이 있으면 목록에 남긴다. 화면이 넣어 준 글 그대로면 버려도 된다. 알림은 이어지는 화면 이동이 지우지 않게 한 박자 뒤에 띄운다. */
function stashTyped() {
  const text = $("tk-input").value.trim();
  if (!text || untouched()) return;
  stash(text, flow.attach, planned()[flow.qi]);
  setTimeout(toast, 0, "쓰던 글은 질문 목록에 넣어 뒀어요.");
}
/** 시작하지 않은 질문에 내가 쓴 글이 있으면 간직한다. 홈에서 다시 연다.
 *  ponytail: 하나만 간직한다. 두 개를 오가며 쓰는 일이 생기면 목록으로 늘린다. */
function parkDraft() {
  if (flow.mode === "survey") {
    const s = flow.sv;
    if (!s || s.started || !s.people.length || !(s.topic.trim() || s.questions.length)) return;
    talk.draft = { flow, input: "" };
    return void setTimeout(toast, 0, "쓰던 질문은 홈의 '이어서 하기'에 남겨 뒀어요.");
  }
  const ours = [PRESET.introCard.text, ...PRESET.sets.flatMap((x) => [x.topic, x.topicKnown, ...x.questions.map((q) => q.text)])], input = $("tk-input").value.trim();
  const texts = [input, ...[flow, ...Object.values(flow.drafts)].flatMap((x) => [x.topic, ...x.questions.map((q) => q.text)])];
  if (!flow.mode || flow.far < 1 || !texts.some((x) => x.trim() && !ours.includes(x.trim()))) return;
  talk.draft = { flow: { ...flow, keep: flow.mode === "fgd" ? seats().map((p) => p.uuid) : null }, input };
  setTimeout(toast, 0, "쓰던 질문은 홈의 '이어서 하기'에 남겨 뒀어요.");
}
function openDraft() {
  if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
  const d = talk.draft;
  talk.draft = null;
  leaveSession();
  flow = d.flow;
  $("tk-input").value = d.input;
  go(steps()[1][0]);
}
/** 열려 있던 대화를 놓기 전에, 쓰던 글과 고친 질문을 그 대화에 남긴다. 달라진 것이 없으면 저장하지 않는다(홈의 순서가 바뀐다). */
function leaveSession() {
  hushSurvey();
  const s = flow.session;
  if (!s) return parkDraft();
  if (!s.turns.length) return;
  const was = talk.unsaved.get(s.id) || talk.saving.get(s.id) || talk.sessions.find((d) => d.id === s.id);
  stashTyped();
  s.questions = s.questions.filter((q) => q.text.trim());
  const state = (d) => JSON.stringify([!!d.aiMod, plannedOf(d).map((q) => [q.text, q.cardId || null, !!q.asked])]);
  if (was && state(was) !== state(s)) saveSession(s); // 저장된 것이 없으면 다른 창에서 지운 대화다
}
/** 열려 있던 대화를 놓는다(기록은 홈에 남는다). 적어 둔 질문은 새 대화가 이어받는다. */
function dropSession() {
  const s = flow.session;
  if (!s) return;
  leaveSession();
  Object.assign(flow, { session: null, far: 1, qi: null, attach: null, edit: null, questions: s.questions.map(({ text, cardId }) => ({ text, cardId })) });
  delete flow.scroll.talk;
  $("tk-input").value = "";
}

const UNSAVED = "이 대화를 저장하지 못했어요. 화면을 닫으면 사라질 수 있으니 정리 단계에서 Word로 받아 두세요.";
const gone = new Set(); // 지우는 중이거나 지운 기록. 목록에 보이지 않고, 저장도 하지 않는다(다시 저장하면 되살아난다)
function saveSession(s) {
  if (gone.has(s.id)) return;
  s.updated = new Date().toISOString();
  const { id, ...data } = plainSession(s);
  const lost = () => { s.unsaved = true; talk.unsaved.set(id, { id, ...data }); if (flow.session === s && flow.step === "talk" && !talk.ctl) renderComposer(); };
  if (!db) return lost();
  talk.saving.set(id, { id, ...data });
  talk.writes.set(id, (talk.writes.get(id) || Promise.resolve()).then(() => db.doc("sessions/" + id).set(data)).then(() => { s.unsaved = false; talk.unsaved.delete(id); }, lost));
}
async function eraseSession(doc) {
  await talk.writes.get(doc.id); // 쓰고 있던 것이 지운 뒤에 도착하면 되살아난다
  try { if (db) await db.doc("sessions/" + doc.id).delete(); } catch (e) { if (!talk.unsaved.has(doc.id) || talk.sessions.some((d) => d.id === doc.id)) throw e; } // 저장한 적이 없는 대화는 화면에서만 지운다
  talk.unsaved.delete(doc.id);
  talk.saving.delete(doc.id);
  talk.sessions = talk.sessions.filter((d) => d.id !== doc.id);
}
/** 홈에 보일 대화: 지금 열려 있는 것, 저장 못 한 것, 저장소에 있는 것 */
function sessionList() {
  const cur = flow.session, seen = new Set();
  return [...(cur && (cur.turns.length || talk.ctl) ? [cur] : []), ...talk.unsaved.values(), ...talk.saving.values(), ...talk.sessions].filter((d) => !gone.has(d.id) && !seen.has(d.id) && seen.add(d.id));
}

/** 저장소가 연결되면 app.js 가 부른다 */
function watchSessions() {
  for (const d of [...talk.unsaved.values()]) saveSession(flow.session && flow.session.id === d.id ? flow.session : d); // 연결되기 전에 나눈 대화
  // ponytail: 목록을 받을 때 기록 전체가 같이 온다(최근 40개). 대화가 많아져 느려지면 목록용 요약 문서를 따로 둔다.
  db.collection("sessions").orderBy("updated", "desc").limit(40).onSnapshot((snap) => {
    talk.sessions = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    for (const d of talk.sessions) if (d.updated >= (talk.saving.get(d.id) || {}).updated) talk.saving.delete(d.id);
    if (flow.step === "home") renderHome();
  }, () => {});
}

// ── 2 대화: 물어볼 질문과 자료 ────────────────────────────────────────────────────
const askedIn = new WeakMap(); // 물은 질문 → 어느 묶음에서 물었는지. 저장하는 문서에는 넣지 않는다
/** 질문 묶음을 고른다. 쓰던 묶음은 간직했다가 돌아오면 되돌리고, 이미 물은 질문은 그대로 둔다. */
function loadSet(id) {
  const set = PRESET.sets.find((x) => x.id === id), keep = flow.drafts[id], asked = planned().filter((q) => q.asked);
  const list = keep ? keep.questions : set ? set.questions.map((q) => ({ text: q.text, cardId: q.card || null })) : [];
  Object.assign(flow, { set: id, edit: null, qi: null, topic: keep ? keep.topic : set ? set.topic : "" }); // 시작한 대화의 주제는 session.topic 에 따로 있다. 이것은 새로 시작할 때 쓴다
  if (flow.session) return void (flow.session.questions = [...asked, ...list.filter((q) => !asked.some((x) => x.text === q.text))]);
  flow.questions = list;
}
function switchSet(id) {
  const kept = untouched() || !$("tk-input").value.trim();
  for (const q of planned()) if (q.asked && !askedIn.has(q)) askedIn.set(q, flow.set); // 새 대화를 시작하면 그 묶음에 다시 나와야 한다
  flow.drafts[flow.set || "own"] = { topic: flow.topic, questions: planned().filter((q) => !q.asked || askedIn.get(q) === flow.set).map(({ text, cardId }) => ({ text, cardId })) };
  loadSet(id);
  if (kept) { $("tk-input").value = ""; flow.attach = null; if (!flow.session) prefill(); }
  renderComposer();
}
const USAGE = "'Claude 1회'는 답 하나를 받는 횟수이고, 따로 결제하지 않고 내 Claude 사용량에서 빠져요.";
const planned = () => (flow.session ? flow.session.questions : flow.questions);
const written = () => planned().filter((q) => q.text.trim());
/** 아직 고치거나 물을 수 있는 질문인가. 지금 묻는 중인 질문은 잠근다. */
const openQ = (q) => !!q && !q.asked && q !== talk.asking;
const grow = (el) => { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; };
/** 붙인 자료가 지금 목록에 없다. 자료 없이 "이 자료에서…"를 물으면 참가자가 지어내므로, 묻기 전에 막는다. */
const cardGone = (id) => !!id && !cards.some((c) => c.id === id);
const goneText = () => (cardsLoaded ? "붙인 자료가 자료 목록에 없어요. 빼거나 다른 자료를 붙여 주세요." : "자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.");
/** 준비한 질문을 조금 다듬은 글인가(그 질문을 물은 것으로 친다), 아예 다른 말인가 */
const sameAsk = (plan, text) => { const words = plan.split(/\s+/).filter(Boolean); return words.filter((w) => text.includes(w)).length * 2 >= words.length; };
const cardOf = (q) => q && q.cardId && cards.find((c) => c.id === q.cardId);
const shownCards = () => (flow.session ? flow.session.turns.filter((t) => t.kind === "card").map((t) => t.card) : []);
/** 입력칸의 글이 화면이 넣어 준 그대로인가 (그렇다면 다른 질문으로 바꿔 넣어도 잃는 글이 없다) */
const untouched = () => { const text = $("tk-input").value.trim(), q = planned()[flow.qi]; return text === PRESET.introCard.text || (!!q && text === q.text.trim()); };
/** 1:1은 다음 질문을 입력칸에 미리 넣어 둔다. 쓰던 글이 있으면 건드리지 않는다. */
function prefill() {
  const q = flow.mode === "1on1" && nextQuestion();
  if (q && !$("tk-input").value.trim()) Object.assign(flow, { attach: q.cardId, qi: q.i }), ($("tk-input").value = q.text);
}

/** 대화 화면으로 간다. 아직 시작 전이면 첫 질문이 적힌 입력칸에 커서를 둔다(손가락으로 쓰는 화면에서는 자판이 올라오므로 두지 않는다). */
function openTalk() {
  if (!flow.session) prefill();
  go("talk");
  if (!flow.session && flow.mode === "1on1" && matchMedia("(hover: hover)").matches) { $("tk-input").focus({ preventScroll: true }); $("tk-input").select(); } // 골라 두면 바로 써도 되고 그대로 물어도 된다
}

function newSession() {
  const people = seats(), fgd = flow.mode === "fgd";
  const topic = flow.topic.trim() || (written()[0] || { text: $("tk-input").value }).text.trim();
  return { id: crypto.randomUUID(), mode: flow.mode, title: fgd ? topic : `${nameOf(people[0])} 님과 1:1`, created: new Date().toISOString(), people: people.map((p) => p.uuid), questions: flow.questions.filter((q) => q.text.trim()).map((q) => ({ text: q.text.trim(), cardId: q.cardId || null })), turns: [],
    ...(fgd ? { topic, aiMod: flow.ai, round: 0 } : {}) };
}

/** 자료를 봐야 답할 수 있는 질문인가 */
const needsCard = (text) => text.includes("이 자료") || PRESET.sets.some((x) => x.questions.some((q) => q.card && q.text === text.trim()));
/** 다음 질문에 붙인 자료를 뺀다. 1:1에서 자료를 보고 답하라는 질문이 손대지 않은 채 남으면 같이 비운다. */
function dropCard() {
  if (flow.mode === "fgd" && !flow.attach) { // 질문 목록에서 붙여 둔 자료
    const q = nextQuestion();
    if (q) planned()[q.i].cardId = null;
    if (flow.session && flow.session.turns.length && !talk.ctl) saveSession(flow.session);
  }
  const clear = flow.mode === "1on1" && untouched() && needsCard($("tk-input").value);
  flow.attach = null;
  if (clear) {
    Object.assign(flow, { qi: null }), ($("tk-input").value = "");
    if (!flow.session && !(nextQuestion() || {}).cardId) prefill();
  }
  renderComposer();
}
/** 자료를 다음 질문에 붙인다. 자료만 따로 나가는 일은 없다(반응이 돌아오지 않아 대화가 막혔다). 붙인 것을 다시 누르면 뺀다(keep: 목록에서 고른 것은 빼지 않는다). */
function attachCard(c, keep) {
  closeSides();
  const list = planned(), input = $("tk-input");
  if (flow.mode === "fgd") {
    const q = openQ(list[flow.edit]) ? list[flow.edit] : flow.session ? null : list.find((x) => openQ(x) && x.text.trim());
    if (!q && fresh()) return toast("질문을 먼저 적으면 자료를 붙일 수 있어요.");
    const put = (was) => (was === c.id && !keep ? null : c.id), next = nextQuestion();
    if (!q && !input.value.trim() && next && next.cardId === c.id) return keep ? renderComposer() : dropCard(); // 직접 쓰는 질문이 있으면 준비한 질문의 자료는 건드리지 않는다
    if (q) q.cardId = put(q.cardId);
    else flow.attach = put(flow.attach);
    return renderComposer();
  }
  if (flow.attach === c.id) return keep ? renderComposer() : dropCard();
  const i = list.findIndex((q) => openQ(q) && q.cardId === c.id);
  if (!input.value.trim() || untouched()) return i >= 0 ? fill(list[i].text, c.id, i) : fill(PRESET.introCard.text, c.id);
  flow.attach = c.id;
  renderComposer();
  input.focus();
}

/** keep 은 제자리에 두고 그 앞뒤만 갈아 끼운다 */
function around(keep, kids) {
  const i = kids.findIndex((x) => x.className === keep.className);
  for (const x of [...keep.parentNode.children]) if (x !== keep) x.remove();
  keep.before(...kids.slice(0, i));
  keep.after(...kids.slice(i + 1));
}
/** 옆 칸을 다시 그려도 키보드로 있던 자리를 잃지 않게 한다 (data-k 로 같은 버튼을 찾는다). 질문을 쓰는 중이면 그 줄은 건드리지 않는다: 칸을 갈면 쓰던 한글이 끊긴다. */
function repaint(box, ...kids) {
  const el = document.activeElement, inside = el && box.contains(el), k = inside && el.dataset.k, y = box.scrollTop, all = kids.flat().filter(Boolean);
  if (box.contains($("toast"))) all.push($("toast")); // 좁은 화면에서는 알림이 이 칸 안에 떠 있을 수 있다
  const row = inside && el.closest(".editing"), list = row && el.matches("textarea") && all.find((x) => x.querySelector(":scope > .editing"));
  if (list) { around(row, [...list.children]); around(row.parentNode, all); box.scrollTop = y; return; }
  box.replaceChildren(...all);
  box.scrollTop = y;
  if (k) { const again = box.querySelector(`[data-k="${k}"]`); if (again) again.focus({ preventScroll: true }); }
}
/** 좁은 화면에서는 옆 칸이 버튼으로 여는 창이 된다 */
const closeSides = () => { for (const id of ["tk-cards", "tk-side"]) if ($(id).matches(":popover-open")) $(id).hidePopover(); };
const sideTop = (id, title) => h("div", { class: "side-top" }, h("h2", { text: title }), h("button", { type: "button", class: "btn side-close", popovertarget: id, popovertargetaction: "hide", text: "닫기" }));

/** 왼쪽 칸: 지금 질문 묶음에 맞는 자료 몇 장. 내가 쓴 카드는 맨 앞에 꺼내 둔다. */
function renderCardSide() {
  const set = PRESET.sets.find((x) => x.id === flow.set), shown = new Set(shownCards().map((c) => c.id)), next = nextQuestion();
  const mine = cards.filter((c) => !c.id.startsWith(PRESET.presetCard)).reverse().slice(0, 2), picks = ((set && set.cards) || []).map((id) => cards.find((c) => c.id === id)).filter(Boolean);
  const list = [...new Set([...mine, ...(picks.length ? picks : cards)])].slice(0, 5), on = flow.mode === "fgd" && !flow.attach ? next && next.cardId : flow.attach;
  repaint($("tk-cards"), sideTop("tk-cards", "보여 줄 자료"),
    h("p", { class: "caption", text: cards.length ? "누르면 질문과 함께 보여 줘요." : cardsLoaded || !db ? "아직 자료 카드가 없어요." : "자료를 불러오는 중이에요." }),
    list.length && h("ul", { class: "picks" }, list.map((c) => h("li", {}, h("button", { type: "button", class: "pick", "data-k": "c" + c.id, "aria-pressed": shown.has(c.id) ? null : String(on === c.id), onclick: () => (shown.has(c.id) ? previewCard(c) : attachCard(c)) },
      thumb(c), h("span", {}, String(c.title), shown.has(c.id) ? h("span", { class: "caption seen", text: "✓ 봄" }) : on === c.id && h("span", { class: "caption on", text: flow.mode !== "fgd" ? "질문에 붙임" : fresh() ? "첫 질문에 붙임" : "다음 질문에 붙임" })))))),
    h("div", {}, btn(cards.length ? `모두 보기 (${cards.length})` : "새 카드 쓰기", () => (cards.length ? pickCard((c) => attachCard(c, true)) : (closeSides(), openCards())), "", { "data-k": "all" })),
    cards.some((c) => c.image && c.image.from) && h("p", { class: "caption", text: PRESET.photoNote }));
}

/** 다음 질문과 함께 나갈 자료 한 칸: 사진, 제목, 무엇이 전달되는지, 빼기. 바뀐 것이 없으면 그대로 둔다(글자를 칠 때마다 사진이 깜빡이지 않게). */
function renderAttached(id) {
  const box = $("tk-attached"), c = cards.find((x) => x.id === id), name = c ? String(c.title) : cardsLoaded ? "붙인 자료가 목록에 없어요" : "자료를 불러오는 중이에요";
  const how = !c ? "" : !c.image ? "글을 먼저 보고 답해요" : imgLimits !== undefined && !canSend(c.image) ? "사진은 보낼 수 없어 글만 보고 답해요" : "사진과 글을 먼저 보고 답해요";
  const key = id ? [id, name, how, c && c.image && c.image.id].join("|") : "";
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const text = h("span", { class: "row-text" }, h("span", { class: "caption", text: "같이 보여 줄 자료" }), h("span", { class: "nm", text: name }), h("span", { class: "caption", text: how }));
  box.replaceChildren(...(id ? [c ? h("button", { type: "button", class: "att-open", "aria-label": `자료 ${name} 내용 보기`, onclick: () => previewCard(cards.find((x) => x.id === id) || c) }, thumb(c), text) : text,
    h("button", { type: "button", class: "btn att-x", "aria-label": `자료 ${name} 빼기`, onclick: () => { dropCard(); ($("tk-input").hidden ? $("tk-send") : $("tk-input")).focus(); } }, h("span", { "aria-hidden": "true", text: "✕ " }), "빼기")] : []));
}

/** 질문 한 줄. 1:1은 누르면 입력칸에 들어가고, 좌담회는 누르면 그 자리에서 고친다. */
function questionRow(q, i, next) {
  const fgd = flow.mode === "fgd", list = planned(), mini = (k, text, onclick, attrs) => h("button", { type: "button", class: "mini", "data-k": k, text, onclick, ...attrs });
  if (fgd && flow.edit === i && openQ(q)) {
    const area = h("textarea", { rows: 1, maxlength: 500, "data-k": "area", "aria-label": `질문 ${i + 1}`, placeholder: "물어볼 말을 적어 주세요.", oninput: () => { q.text = area.value; grow(area); renderComposer(true); } });
    area.value = q.text;
    const above = () => list.slice(0, i).findLastIndex(openQ); // 쓰는 사이에 앞 질문을 물었을 수 있어 누를 때 다시 찾는다
    return h("li", { class: "editing" }, area, h("div", { class: "minis" },
      q.cardId ? mini("card", `자료 빼기: ${cardOf(q) ? cardOf(q).title : "목록에 없는 자료"}`, () => { q.cardId = null; renderComposer(); })
        : cards.length > 0 && mini("card", "자료 붙이기", () => { const was = $("tk-side").matches(":popover-open"); pickCard((c) => { q.cardId = c.id; renderComposer(); if (was) { $("tk-side").showPopover(); $("tk-side").querySelector('[data-k="card"]').focus(); } }); }),
      above() >= 0 && mini("up", "위로", () => { const up = above(); if (up >= 0) { [list[up], list[i]] = [list[i], list[up]]; flow.edit = up; } renderComposer(); }),
      mini("del", "지우기", () => { list.splice(i, 1); editQuestion(null); }),
      mini("done", "다 고쳤어요", () => editQuestion(null))));
  }
  const now = q === talk.asking, on = fgd ? next && next.i === i : flow.qi === i;
  return h("li", {}, h("button", { type: "button", class: "ask-row" + (on ? " next" : ""), "data-k": "q" + i, disabled: !openQ(q), "aria-label": fgd && openQ(q) ? `질문 ${i + 1} 고치기: ${q.text}` : null, onclick: () => (fgd ? editQuestion(i) : (closeSides(), stashTyped(), fill(q.text, q.cardId, i))) },
    h("span", { class: q.asked ? "tick" : "", text: q.asked ? "✓" : String(i + 1) }), h("span", {}, q.asked && h("span", { class: "sr-only", text: "물었음: " }), q.text),
    now ? h("span", { class: "caption", text: "지금 묻고 있어요" }) : q.cardId && !q.asked && h("span", { class: "caption", text: cardOf(q) ? `자료: ${cardOf(q).title}` : cardsLoaded ? "붙인 자료가 목록에 없어요" : "자료를 불러오는 중" })));
}
/** 좌담회 질문을 펼쳐 고친다. 비워 둔 질문은 접을 때 지운다. */
function editQuestion(i) {
  const list = planned(), q = list[i], was = flow.edit;
  for (let j = list.length - 1; j >= 0; j--) if (list[j] !== q && openQ(list[j]) && !list[j].text.trim()) list.splice(j, 1);
  if (i == null && document.activeElement) document.activeElement.blur();
  flow.edit = q ? list.indexOf(q) : null;
  if (flow.session && flow.session.turns.length && !talk.ctl) saveSession(flow.session);
  renderComposer();
  const find = (k) => $("tk-side").querySelector(`[data-k="${k}"]`), to = q ? find("area") : find("q" + was) || find("add");
  if (to) to.focus();
}

/** 오른쪽 칸: 질문 묶음, 질문, 쌓인 맥락 */
function renderSide() {
  const box = $("tk-side"), s = flow.session, fgd = flow.mode === "fgd", people = seats(), list = planned(), next = nextQuestion(), busy = !!talk.ctl;
  const levels = new Set(people.map(levelOf)), mixed = levels.size > 1, seen = shownCards();
  const aware = h("select", { id: "tk-aware", "data-k": "aware", onchange: (e) => { if (e.target.value !== "") setAware(people, +e.target.value); } }, mixed && h("option", { value: "", text: "사람마다 달라요" }), AWARE.map((name, i) => h("option", { value: String(i), text: name })));
  aware.value = mixed ? "" : String([...levels][0] || 0);
  const ai = fgd && h("input", { type: "checkbox", id: "tk-ai", "data-k": "ai", checked: s ? s.aiMod : flow.ai, disabled: busy, onchange: (e) => { s ? (s.aiMod = e.target.checked) : (flow.ai = e.target.checked); renderComposer(); } });
  repaint(box, sideTop("tk-side", "물어볼 질문"),
    h("div", { id: "tk-sets", class: "chips", role: "group", "aria-label": "질문 묶음" }, [...PRESET.sets, ...(fgd || flow.set === "own" || flow.drafts.own ? [{ id: "own", name: "직접 쓰기" }] : [])].map((x) => h("button", { type: "button", class: "chip", "data-k": "set-" + x.id, "aria-pressed": String(flow.set === x.id), disabled: busy, text: x.name, onclick: () => flow.set !== x.id && switchSet(x.id) }))),
    fgd && h("label", { class: "check", title: "끄면 적은 글 그대로 물어요" }, ai, "AI 사회자가 다듬어 물어요"),
    h("p", { class: "caption", text: !list.length ? (fgd && flow.set === "own" ? "아직 질문이 없어요. 아래에서 추가해 주세요." : "아직 질문이 없어요. 위의 묶음을 고르면 채워져요.") : fgd ? "이 순서로 물어요. 누르면 고칠 수 있어요." : "누르면 입력칸에 들어가요. 거기서 고쳐 쓰세요." }),
    list.length > 0 && h("ol", { class: "asks" }, list.map((q, i) => (q.text.trim() || flow.edit === i) && questionRow(q, i, next)).filter(Boolean)),
    fgd && h("div", {}, btn("질문 추가", () => { list.push({ text: "", cardId: null }); editQuestion(list.length - 1); }, "", { "data-k": "add", disabled: list.length >= MAX_ROUNDS })),
    h("section", { id: "tk-context", class: "context" },
      h("div", { class: "side-top" }, h("h2", {}, "쌓인 맥락", h("span", { class: "caption", text: " 참가자가 아는 것" })), h("button", { type: "button", class: "mini", "data-k": "ctx", text: "자세히 보기", onclick: openContext })),
      h("label", { class: "ctx", for: "tk-aware" }, `${PRESET.subject}를 아는 정도`, aware),
      h("p", { class: "ctx" }, h("span", { text: `본 자료 ${seen.length}장` }), h("span", { text: `나눈 질문 ${s ? askedCount(s) : 0}개` }))));
  for (const a of box.querySelectorAll("textarea")) grow(a);
}

/** 참가자가 답할 때마다 다시 읽는 것들. 비우고 새로 시작하는 곳도 여기다. */
function openContext() {
  openSheet("쌓인 맥락", () => {
    const s = flow.session, people = seats(), seen = shownCards(), known = [...new Set(people.flatMap((p) => knownCards(p)))], asked = s ? s.turns.filter((t) => t.kind === "q") : [];
    const row = (c, note) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => previewCard(c) }, h("span", { class: "row-text" }, h("span", { class: "nm", text: String(c.title) }), h("span", { class: "row-meta", text: note }))));
    return [h("p", { text: "참가자는 스스로 기억하지 못해요. 그래서 물을 때마다 아래 내용을 처음부터 다시 읽고 답해요." }),
      h("section", { class: "sec" }, h("h3", { text: flow.mode === "fgd" ? "참가자와 아는 정도" : "이 사람과 아는 정도" }), h("ul", { class: "rows" }, people.map((p) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => openPerson(p, openContext) }, face(p), h("span", { class: "row-text" }, h("span", {}, nameNodes(p)), h("span", { class: "row-meta", text: `${PRESET.subject}: ${AWARE[levelOf(p)]}` })), h("span", { class: "go", "aria-hidden": "true", text: "→" })))))),
      h("section", { class: "sec" }, h("h3", { text: "자료" }), seen.length + known.length ? h("ul", { class: "rows" }, seen.map((c) => row(c, "이 대화에서 봄")), known.filter((c) => !seen.some((x) => x.id === c.id)).map((c) => row(c, people.length > 1 ? "대화 전부터 아는 사람이 있음" : "대화 전부터 앎"))) : h("p", { class: "caption", text: "아직 본 자료가 없어요." })),
      h("section", { class: "sec" }, h("h3", { text: "나눈 질문" }), asked.length ? h("ol", { class: "said" }, asked.map((t) => h("li", { text: t.ko || t.ja }))) : h("p", { class: "caption", text: "아직 나눈 질문이 없어요." })),
      s && s.turns.length > 0 && h("section", { class: "sec" }, h("h3", { text: "비우고 새로 시작" }), h("p", { class: "caption", text: "지금 대화는 홈에 그대로 남고, 같은 사람과 처음부터 다시 이야기해요." }), h("div", {}, btn("새 대화로 시작", restart)))];
  });
}
function restart() {
  if (talk.ctl) return toast("지금 답을 받고 있어요. 다 받은 뒤에 눌러 주세요.");
  const s = flow.session;
  dropSession();
  if (s.mode === "fgd") flow.keep = s.people;
  $("sheet").close();
  openTalk();
}

// ── 2 대화: 채팅 ───────────────────────────────────────────────────────────────
const isPass = (ja) => /^[（(]?\s*パス\s*[）)]?[。.]?$/.test(ja.trim());

/** 말풍선 하나. 한국어가 본문이고, 버튼을 누르면 그 자리에서 일본어 원문으로 바뀐다. */
function bubble(turn) {
  if (turn.kind === "card") {
    const c = turn.card;
    return { box: h("div", { class: "shown" }, h("p", { class: "caption", text: "보여 준 자료" }), h("h3", { text: String(c.title) }), cardPhoto(c), c.image ? h("details", {}, h("summary", { class: "mini", text: "함께 준 글 보기" }), h("p", { text: String(c.body) })) : h("p", { text: String(c.body) }), c.image && h("p", { class: "caption", "data-seen": c.id, text: seenText(c.image) })) };
  }
  const p = byId.get(turn.who), mine = turn.who === "user", body = h("div", { class: "msg-body" });
  const flip = h("button", { type: "button", class: "mini", hidden: true, onclick: () => (now.ko ? paint(!body.lang) : addKorean(now.ja)) });
  const who = p ? h("button", { type: "button", class: "who", "aria-label": `${nameOf(p)} 자세히 보기`, onclick: () => openPerson(p) }, face(p, "sm"), nameNodes(p)) : h("span", { class: "who", text: mine ? "나" : turn.who === "mod" ? "사회자" : "참가자" });
  const box = h("div", { class: `msg ${mine ? "me" : turn.who === "mod" ? "mod" : "them"}` }, who, body, flip);
  let now = turn;
  function paint(ja) {
    const text = isPass(now.ja || "") ? "(이번에는 말하지 않고 넘어갔어요)" : ja ? now.ja : now.ko || now.ja;
    body.textContent = text;
    ja || (!now.ko && !mine && !isPass(now.ja || "")) ? (body.lang = "ja") : body.removeAttribute("lang");
    flip.hidden = mine || !now.ja || isPass(now.ja);
    flip.textContent = !now.ko ? "한국어로 옮기기 · Claude 1회" : ja ? "한국어로 보기" : "일본어 원문";
  }
  paint(false);
  return { box, body, set: (t) => { now = t; box.classList.remove("wait"); paint(false); }, wait: (text) => { box.classList.add("wait"); body.textContent = text; body.removeAttribute("lang"); flip.hidden = true; } };
}
/** 답에 한국어가 빠져 온 말풍선을 옮긴다. 일본어만 남으면 읽을 수 없어 대화가 막힌다. */
function addKorean(ja) {
  const s = flow.session, turn = s.turns.find((t) => t.ja === ja && !t.ko);
  if (!turn) return;
  run("tk", async () => {
    turn.ko = (await callClaude(`아래는 인터뷰에서 일본 사람이 한 말입니다. 한국 사람이 인터뷰어에게 말하듯 자연스러운 해요체 한국어로 옮겨 주세요. 뜻을 더하거나 빼지 않고, 번역한 글만 씁니다.\n\n${ja}`)).trim();
    saveSession(s);
    if (flow.session === s && flow.step === "talk") renderLog(s);
  });
}
const roundLine = (n) => h("div", { class: "round", text: `질문 ${n}` });

/** 첫 반응은 한 줄로 접어 둔다 */
function memoFold(s) {
  const memos = s.turns.filter((t) => t.kind === "memo");
  return memos.length ? h("details", { class: "fold", id: "memo-fold" }, h("summary", { text: `토론 전 첫 반응 ${memos.length}개 보기 (서로 못 본 채 적었어요)` }), h("div", { class: "log" }, memos.map((t) => bubble(t).box))) : h("div", { id: "memo-fold", hidden: true });
}

function renderLog(s) {
  const kids = s.mode === "fgd" ? [memoFold(s)] : [];
  let round = 0;
  for (const t of s.turns) {
    if (t.kind === "memo" || t.kind === "summary") continue;
    if (t.round && t.round !== round) kids.push(roundLine(round = t.round));
    kids.push(bubble(t).box);
  }
  if (!s.turns.length && s.mode === "fgd") kids.push(h("p", { class: "lead", text: "남의 의견을 듣기 전에 각자 첫 반응부터 적어요. 그다음 첫 질문이 이어져요." }));
  $("tk-log").replaceChildren(...kids);
}

/** 아직 한마디도 나누지 않았다: 가운데에 누구와 이야기하는지와 첫 질문을 보인다 */
const fresh = () => !(flow.session && (flow.session.turns.length || talk.ctl));

function renderTalk() {
  const s = flow.session, here = seats(), fgd = flow.mode === "fgd";
  if (!s && (fgd ? here.length < 4 || here.length > 8 : !here.length)) return go("people");
  const wayIn = (p) => h("button", { type: "button", class: "who", style: "font-size:20px", "aria-label": `${nameOf(p)} 자세히 보기`, onclick: () => openPerson(p) }, face(p, "sm"), nameNodes(p));
  if (s) $("tk-who").replaceChildren(...(fgd ? [h("h1", { class: "h2", text: sessionTitle(s) }), h("button", { type: "button", class: "mini", style: "padding-left:0", text: `참가자 ${here.length}명 보기`, onclick: () => openSeats(here) })]
    : here.length ? [h("h1", { class: "sr-only", text: sessionTitle(s) }), wayIn(here[0]), h("span", { class: "row-meta", text: `${personLine(here[0])} · ${traitLine(here[0])}` })]
      : [h("h1", { class: "h2", text: "이 사람은 지금 자료에 없어요. 기록만 볼 수 있어요." })]));
  $("tk-wrap").disabled = !s || !s.turns.some((t) => t.kind === "say");
  if (!talk.ctl) s ? renderLog(s) : $("tk-log").replaceChildren();
  renderComposer();
}
/** 시작 전의 가운데 화면. 좌담회의 주제도 여기서 고친다. */
function renderStart() {
  const here = seats(), fgd = flow.mode === "fgd", p = here[0], set = PRESET.sets.find((x) => x.id === flow.set);
  $("tk-title").textContent = fgd ? `${here.length}명에게 무엇을 물어볼까요?` : `${nameOf(p)} 님에게 무엇을 물어볼까요?`;
  $("tk-faces").replaceChildren(...here.map((x) => face(x, fgd ? "" : "big")));
  $("tk-about").replaceChildren(...(fgd ? [btn("참가자 보기", () => openSeats(here))] : [h("p", { class: "row-meta", text: `${personLine(p)} · ${traitLine(p)}` }), btn("이 사람 자세히 보기", () => openPerson(p))]));
  $("tk-topic-wrap").hidden = !fgd;
  // 이미 아는 사람들에게 "처음 보는 그룹"이라는 주제가 나가지 않게, 손대지 않은 주제만 바꾼다
  if (fgd && set && set.topicKnown && [set.topic, set.topicKnown].includes(flow.topic)) flow.topic = here.every((x) => levelOf(x)) ? set.topicKnown : set.topic;
  if ($("tk-topic").value !== flow.topic) $("tk-topic").value = flow.topic;
}
function openSeats(here) {
  openSheet("참가자", () => [h("ul", { class: "rows" }, here.map((p) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => openPerson(p, () => openSeats(here)) },
    face(p), h("span", { class: "row-text" }, h("span", {}, nameNodes(p)), h("span", { class: "row-meta", text: personLine(p) }), h("span", { class: "row-meta", text: traitLine(p) })), h("span", { class: "go", "aria-hidden": "true", text: "→" })))))]);
}

/** 다음에 물을 준비한 질문: 입력칸에 넣은 것이 있으면 그것, 없으면 아직 안 물은 첫 질문 */
function nextQuestion() {
  const list = planned(), open = (q) => openQ(q) && q.text.trim(), last = list.findLastIndex((q) => q.asked), after = list.findIndex((q, j) => j > last && open(q));
  const i = flow.qi != null && open(list[flow.qi]) ? flow.qi : after >= 0 ? after : list.findIndex(open); // 건너뛴 앞 질문은 뒤를 다 물은 다음에 권한다
  return i < 0 ? null : { i, ...list[i], ...(flow.mode === "fgd" && flow.attach ? { cardId: flow.attach } : {}) }; // 좌담회에서 따로 붙인 자료가 있으면 그것을 먼저 보여 준다
}
const noMemo = (s, here) => here.filter((p) => !s.turns.some((t) => t.kind === "memo" && t.who === p.uuid));
/** 지금 질문에 아직 답하지 않은 참가자 (중간에 끊겼을 때 이어가기용) */
const pending = (s, here) => (s.round ? here.filter((p) => !s.turns.some((t) => t.kind === "say" && t.round === s.round && t.who === p.uuid)) : []);

/** 주 버튼이 지금 할 일 하나 */
function nextAct() {
  const s = flow.session, here = seats(), typed = $("tk-input").value.trim(), n = here.length;
  if (!n) return { kind: "wrap", label: "정리하러 가기" };
  if (flow.mode !== "fgd") return s && askedCount(s) >= MAX_EXCHANGES ? { kind: "wrap", label: "정리하러 가기", note: `한 대화의 질문은 ${MAX_EXCHANGES}개까지예요.` } : { kind: "ask", label: "묻기 · Claude 1회", off: !typed };
  const q = nextQuestion(), ai = (s ? s.aiMod : flow.ai) ? 1 : 0;
  if (fresh()) return { kind: "next", q, label: `좌담회 시작하기 · Claude ${n * 2 + ai}회`, off: !q, note: q ? `첫 반응 ${n}회, ${ai ? "사회자 1회, " : ""}첫 질문의 답 ${n}회예요. ${USAGE}` : "물어볼 질문을 하나 이상 적어 주세요." };
  const rest = pending(s, here).length, memos = noMemo(s, here).length;
  if (rest) return { kind: "rest", label: `남은 ${rest}명 이어서 듣기 · Claude ${rest + memos}회` };
  if (s.round >= MAX_ROUNDS) return { kind: "wrap", label: "정리하러 가기", note: `좌담회 한 번에 질문은 ${MAX_ROUNDS}개까지예요.` };
  if (typed) return { kind: "own", label: `직접 묻기 · Claude ${n + memos}회` };
  if (q) return { kind: "next", q, label: `${s.round ? "다음 질문 하기" : "첫 질문 하기"} · Claude ${n + memos + ai}회` };
  return s.round ? { kind: "wrap", label: "정리하러 가기" } : { kind: "own", label: `직접 묻기 · Claude ${n + memos}회`, off: true };
}

/** typing: 입력칸에 글을 쓰는 중이라 옆 칸은 그대로 둔다 */
function renderComposer(typing) {
  const s = flow.session, start = fresh(), act = nextAct(), busy = !!talk.ctl, fgd = flow.mode === "fgd", input = $("tk-input"), said = !!s && s.turns.some((t) => t.kind === "say");
  $("tk-main").classList.toggle("fresh", start);
  $("tk-start").hidden = !start;
  $("tk-head").hidden = $("tk-log").hidden = start;
  if (start && !typing) renderStart();
  $("tk-send").textContent = act.label;
  $("tk-send").disabled = !!act.off;
  $("tk-send").hidden = busy;
  $("tk-stop").hidden = !busy;
  const free = act.kind !== "rest" && !(act.kind === "wrap" && act.note) && !(start && fgd);
  input.hidden = !free;
  input.placeholder = fgd ? "직접 묻고 싶은 것이 있으면 적어 주세요." : "물어볼 말을 적어 주세요. 한국어로 적으면 돼요.";
  if (free) grow(input);
  renderAttached(!busy && act.kind === "next" ? act.q && act.q.cardId : free ? flow.attach : null);
  const left = busy || (act.kind === "wrap" && (act.note || !seats().length)) ? 0 : leftOut(act.kind === "rest" ? null : act.q ? act.q.cardId : flow.attach); // 질문을 다 물은 뒤에도 파고들기가 남아 있다
  const hint = start && !fgd ? `적힌 질문을 그대로 물어도 되고 고쳐 써도 돼요. ${USAGE}` : "";
  if (!busy) $("tk-note").textContent = [start && talk.note, act.note || (s && s.unsaved ? UNSAVED : talk.note) || hint, left > 0 && `앞에서 보여 준 사진 ${left}장은 이번 답에 함께 보낼 수 없어, 그 자료는 글만 보내요.`, s && s.calls && `지금까지 Claude ${s.calls}회 불렀어요.`].filter((x, i, all) => x && all.indexOf(x) === i).join(" ");
  else if (talk.where === "wr") $("tk-note").textContent = "대화를 정리하고 있어요. 다 되면 이어서 물을 수 있어요.";

  const lead = [], q = nextQuestion(), chip = (text, onclick) => h("button", { type: "button", class: "chip", text, onclick });
  if (!busy && fgd) {
    if (act.kind === "next" && act.q) lead.push(h("p", {}, h("b", { text: start || !s.round ? "첫 질문" : "다음 질문" }), act.q.text));
    const stuck = act.kind === "rest" && pending(s, hereOf(s)).find((p) => p.uuid === talk.stuck);
    if (stuck) lead.push(btn(`${nameOf(stuck)} 님은 건너뛰기`, () => skip(stuck)));
    if (act.kind === "own" && act.off) lead.push(h("p", { text: "준비한 질문이 없어요. 첫 질문을 아래에 적어 주세요." }));
    if (act.kind === "wrap" && !act.note) lead.push(h("p", { text: "준비한 질문을 모두 물었어요. 더 물어보거나 정리할 수 있어요." }));
    if (s && s.aiMod && said && ["next", "wrap"].includes(act.kind) && s.round < MAX_ROUNDS) lead.push(btn(`방금 답을 더 파고들기 · Claude ${hereOf(s).length + 1}회`, () => runRound("dig")));
  } else if (!busy && said && act.kind === "ask" && !input.value.trim()) {
    const intro = cards.find((x) => x.id === PRESET.introCard.card), shown = s.turns.some((t) => t.kind === "card") || (q && q.cardId);
    if (q) lead.push(chip(`다음: ${q.text.length > 30 ? q.text.slice(0, 30) + "…" : q.text}`, () => fill(q.text, q.cardId, q.i)));
    lead.push(...PRESET.followUps.slice(0, intro && !shown ? 1 : 2).map((f) => chip(f.label, () => fill(f.text))));
    if (intro && !shown) lead.push(chip(PRESET.introCard.label, () => fill(PRESET.introCard.text, intro.id)));
  }
  $("tk-lead").replaceChildren(...lead.filter(Boolean));
  $("tk-lead").hidden = !lead.length;
  if (!typing) { renderCardSide(); renderSide(); }
}

/** 답을 거절당한 참가자를 이번 질문에서 넘긴다. 한 사람 때문에 좌담회가 멈추지 않게 한다. */
function skip(p) {
  const s = flow.session;
  s.turns.push({ who: p.uuid, kind: "say", round: s.round, ja: "（パス）", ko: "" });
  Object.assign(talk, { stuck: null, note: "" });
  saveSession(s);
  renderTalk();
}

/** 질문을 입력칸에 넣는다. 보내는 것은 사람이 한다. */
function fill(text, cardId, i) {
  $("tk-input").value = text;
  flow.attach = cardId || null;
  flow.qi = i == null ? null : i;
  renderComposer();
  $("tk-input").focus();
}

/** 새 말이 아래에 붙을 때 따라 내려가되, 방금 한 질문이 화면 위로 밀려나지는 않게 한다 */
function follow(anchor, el) {
  const over = el.getBoundingClientRect().bottom - $("tk-composer").getBoundingClientRect().top + 16;
  const room = anchor.getBoundingClientRect().top - Math.max($("steps").closest(".top").getBoundingClientRect().bottom, $("tk-head").getBoundingClientRect().bottom) - 16;
  if (over > 0 && room > 0) window.scrollBy(0, Math.min(over, room));
}
function addTurn(turn) {
  const lead = $("tk-log").querySelector(":scope > .lead");
  if (lead) lead.remove();
  const b = bubble(turn);
  $("tk-log").append(b.box);
  return b;
}

// ── Claude 부르기 ──────────────────────────────────────────────────────────────
function errorText(e) {
  const code = e && e.code;
  if (code === "cancelled") return "멈췄어요.";
  if (["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"].includes(code)) return "이 화면에서는 Claude를 부를 수 없어요. claude.ai에 로그인해 연 뒤 사용을 허용해 주세요.";
  if (code === "rate_limited") return "Claude 사용량 제한에 걸렸어요. 잠시 뒤 다시 눌러 주세요.";
  if (code === "session_expired") return "로그인이 만료됐어요. 다시 로그인한 뒤 눌러 주세요.";
  if (code === "refused") return talk.stuck ? "이 사람의 답을 받지 못했어요. 다시 누르거나, 이 사람을 건너뛸 수 있어요." : "Claude가 이 질문에는 답하지 않았어요. 질문을 바꿔 보세요.";
  if (["image_rejected", "images_unavailable", "image_lost"].includes(code)) return "자료의 이미지를 보내지 못했어요. 다시 누르면 그 자료는 글만 보내요.";
  if (code === "prompt_too_large") return "대화가 너무 길어졌어요. 새로 시작해 주세요.";
  return "답을 받지 못했어요. 다시 눌러 주세요.";
}

const splitReply = (text) => {
  const [ja, ...rest] = String(text || "").split(KO_MARK);
  return { ja: ja.trim(), ko: rest.join("\n").trim() };
};

/** Claude를 한 번 부른다. onText 로 지금까지의 글을 넘긴다. */
async function callClaude(input, onText, images) {
  flow.session.calls = (flow.session.calls || 0) + 1; // 대화 화면에 지금까지의 횟수를 보여 준다. 답을 받는 동안에는 열린 대화가 바뀌지 않는다
  const res = await sample(input, { cache: false, modelTier: "default", signal: talk.ctl.signal, ...(onText ? { onText: ({ text }) => onText(text) } : {}), ...(images && images.length ? { images } : {}) });
  return res.text;
}
/** 말풍선 하나를 채우는 호출. 일본어를 쓰는 동안에는 '답하는 중', 한국어가 나오면 그때부터 비춘다. */
async function speak(input, live, anchor, images) {
  talk.last = [anchor, live.box];
  live.wait(live.box.classList.contains("mod") ? "질문을 꺼내는 중이에요…" : "답하는 중이에요…");
  follow(anchor, live.box);
  const text = await callClaude(input, (t) => { const { ko } = splitReply(t); if (ko) { live.box.classList.remove("wait"); live.body.textContent = ko; follow(anchor, live.box); } }, images);
  const reply = splitReply(text);
  live.set(reply);
  return reply;
}

/** 한마디도 못 받고 끝났으면 시작 전 화면으로 되돌린다. 적어 둔 질문은 그대로 있다. */
function settle() {
  const s = flow.session;
  if (s && !s.turns.length) Object.assign(flow, { session: null, questions: s.questions });
}
/** 버튼 하나가 Claude를 부르는 동안의 공통 처리: 멈추기 버튼, 오류 문구, 한 번에 하나만. */
async function run(where, work) {
  if (talk.ctl) return;
  if (!sample) {
    talk.note = sample === undefined ? "Claude에 연결하는 중이에요. 잠시 뒤 다시 눌러 주세요." : errorText({ code: "not_granted" });
    settle();
    if (flow.step === "talk") renderComposer();
    else $(where + "-note").textContent = talk.note;
    return;
  }
  talk.ctl = new AbortController();
  talk.where = where;
  talk.note = "";
  $(where + "-note").textContent = "";
  $("tk-live").textContent = "";
  where === "tk" ? renderComposer() : renderWrap();
  let failed = false;
  try { if (imgLimits === undefined) await askLimits(); await work(); } catch (e) {
    const code = e && e.code, s = flow.session;
    failed = true;
    talk.note = errorText(talk.ctl.signal.aborted ? { code: "cancelled" } : e);
    talk.ctl.abort();
    if (code === "images_unavailable") imgLimits = null;
    if (code === "image_rejected") lostImages.add(talk.sent.at(-1)); // 앞의 사진들은 이미 받아들여졌으므로 새로 더한 것을 뺀다
    if (["images_unavailable", "image_rejected", "image_lost"].includes(code)) noteSeen(s.turns.slice(s.turns.findLastIndex((t) => t.kind === "say") + 1), sendable(s.turns)); // 아직 아무도 답하지 않은 자료
  }
  Object.assign(talk, { ctl: null, asking: null });
  settle();
  $("tk-live").textContent = failed ? "" : where === "tk" ? "답이 왔어요." : "정리가 끝났어요.";
  // 받는 동안 다른 단계로 옮겼을 수 있으므로, 시킨 화면이 아니라 지금 보이는 화면을 다시 그린다
  const y = window.scrollY;
  if (flow.step === "talk" && where === "tk" && !failed) { renderComposer(); $("tk-wrap").disabled = false; }
  else render(); // 받다 만 말풍선을 지우고 기록대로 다시 그린다
  if (flow.step === "wrap") $("wr-note").textContent = talk.note;
  window.scrollTo(0, y);
  if (flow.step === "talk" && where === "tk" && !failed && talk.last) follow(...talk.last);
}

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

/** 보여 준 자료 한 장을 글로. ref 는 같이 보낸 이미지의 번호를 붙여 준다(없으면 이미지가 있다는 말만). */
const cardText = (c, ref) => `「${c.title}」\n${c.body}${c.image && !unsent(c.image) ? "\n" + (ref ? ref(c) : "（画像あり）") : ""}`;

/** 이번 호출에 필요한 것: 본인에 대한 글 + 같이 보낼 이미지(이 대화에서 보여 준 자료의 것).
 *  호출은 기억이 없으므로 보여 준 자료와 이미지를 매번 다시 보낸다. 이것이 대화 중의 기억이다.
 *  전부터 아는 자료는 글만 넣는다: 열성 팬은 열 장이 넘어 답할 때마다 사진을 모두 보내면 느리고 사용량이 커진다.
 *  level: 설문은 아는 정도를 모두에게 같게 주므로 따로 넘긴다. */
async function material(s, p, level = levelOf(p)) {
  const sent = sendable(s.turns), signal = talk.ctl.signal; // 답을 기다리는 사이에 아는 정도를 바꿔도, 이 호출은 지금 값으로 하고 문서에도 이 값을 남긴다
  talk.sent = sent;
  const got = await Promise.race([Promise.allSettled(sent.map((id) => cardBlob({ id }))), new Promise((_, stop) => signal.addEventListener("abort", () => stop({ code: "cancelled" })))]); // 사진을 기다리는 중에도 멈출 수 있게
  const lost = sent.filter((_, i) => got[i].status === "rejected");
  if (lost.length) { lost.forEach((id) => lostImages.add(id)); throw { code: "image_lost" }; } // 사진 없이 조용히 묻지 않는다. 다시 누르면 글만 보낸다
  const images = got.map((x) => x.value);
  const ref = (c) => { const i = sent.indexOf(c.image.id); return i >= 0 ? `（画像${i + 1}）` : "（画像あり。ここでは表示されていません）"; };
  return { sheet: await profile(p, level), images, sent, ref, level };
}

/** 답할 때의 아는 정도를 대화에 남긴다. 나중에 바꿔도 문서에는 그때의 값이 적힌다. */
const noteLevel = (s, p, level) => { const had = ((s.levels ||= {})[p.uuid] ||= []); if (had.at(-1) !== level) had.push(level); };

/** 한 사람의 시트. 덕질을 맨 앞에, 돈은 참고로 맨 뒤에 둔다. */
async function profile(p, level = levelOf(p)) {
  const known = knownCards(p, level);
  const d = await loadDetail(p.uuid).catch(() => ({}));
  const line = (label, v) => (v ? `${label}: ${v}\n` : "");
  return `【あなた自身のこと】
名前: ${p.name}（${p.age}歳・${p.sex}性）
住まい: ${p.region}（${JA_METRO[p.metro] || ""}）
仕事: ${p.job} ／ 学歴: ${p.edu} ／ 家族: ${p.marital}
性格（口には出さず、話し方に表れる）: 外向性 ${JA_LEVEL[p.e]}・協調性 ${JA_LEVEL[p.a]}・開放性 ${JA_LEVEL[p.o]}・誠実性 ${JA_LEVEL[p.c]}・神経症傾向 ${JA_LEVEL[p.n]}。一度に話す長さの目安 ${JA_LENGTH[p.e]}
${line("価値観・生活", p.aspects.join("、"))}
■ 推し活・アイドルとの関わり
${p.fandom.length ? p.fandom.map((s) => "- " + s).join("\n") : "- 推し活をしている（くわしい記述はない）"}
${line("趣味", p.hobbies)}${line("趣味リスト", d.hobby_list)}${level ? `
■ このインタビューの前から知っていること: ${PRESET.subject}（${JA_AWARE[level]}）
${known.map((c) => `- 「${c.title}」\n${c.body}`).join("\n")}
` : ""}
■ 人となり
${line("ひとこと", p.persona)}${line("くわしく", d.detailed)}${line("文化的背景", d.culture)}${line("遠出・旅行", d.travel)}${line("仕事ぶり", d.work)}
■ お金（買う・行く・お金について聞かれたときの参考）
勤務先: ${JA_TIER[p.tier] || p.tier} ／ 支出に慎重なタイプ: ${p.frugal ? "はい" : "とくにそうではない"}`;
}

/** 최근 발언의 말머리·말끝. 다음 호출에 "이 말투로 시작하거나 끝내지 말 것"으로 넘겨 같은 말투가 되풀이되는 것을 막는다. */
function usedPhrases(turns) {
  const says = turns.filter((t) => t.kind === "say" && t.ja && !isPass(t.ja)).slice(-6).map((t) => t.ja.trim());
  const list = (a) => [...new Set(a.filter((x) => x.length >= 2))].map((x) => `「${x}」`).join("");
  // 말머리는 첫 구절의 앞부분이다. 서두(そうですね、)뿐 아니라 내용 낱말(ライブや…)도 들어가는데, 일부러 둔다:
  // 서두만 남겼더니 좌담회에서 네 명이 모두 "ライブやファンミは、この1年は…"로 시작했다(2026-12-22 실제 답변으로 확인).
  const heads = list(says.map((x) => x.split(/[、。，,！!？?…\s]/)[0]).map((x) => (x.length > 6 ? x.slice(0, 4) : x)));
  const tails = list(says.map((x) => x.replace(/[。．.！!？?…\s）)」]+$/, "").slice(-5)));
  return heads || tails ? `\n\n【すでに使われた言い回し】同じ出だし・同じ終わり方を避けます。\n出だし: ${heads}\n終わり: ${tails}` : "";
}

/** 자료 내용을 기록에 그대로 옮겨 둔다: 나중에 카드를 고치거나 지워도 그때 보여 준 내용이 남는다. 이미 보여 준 자료면 null. */
function cardTurn(s, cardId, round) {
  const c = cardId && cards.find((x) => x.id === cardId);
  if (!c || s.turns.some((t) => t.kind === "card" && t.card.id === c.id)) return null;
  return { who: "user", kind: "card", ja: "", ko: "", ...(round ? { round } : {}), card: { id: c.id, title: String(c.title), body: String(c.body), image: c.image ? { ...c.image, ...(canSend(c.image) ? {} : { unsent: true }) } : null } };
}

// ── 1:1 ─────────────────────────────────────────────────────────────────────
/** 보낼 대화: 자료 → 질문처럼 user 가 연달아 오면 한 덩어리로 합쳐 user/assistant 가 번갈아 오게 한다 */
function interviewTurns(p, turns, { sheet, ref, level }, used) {
  const out = [];
  for (const t of turns) {
    const role = t.kind === "say" ? "assistant" : "user";
    const content = t.kind === "card" ? `【インタビュアーが資料を見せました】\n${cardText(t.card, ref)}` : t.kind === "say" ? `${t.ja}\n===KO===\n${t.ko}` : t.ja;
    const last = out[out.length - 1];
    last && last.role === role ? (last.content += "\n\n" + content) : out.push({ role, content });
  }
  out[0].content = `${rulesFor(p, false, level)}\n\n${sheet}${used}\n\n【ここからインタビューです】\n${out[0].content}`;
  return out;
}

function sendQuestion(text, cardId, qi) {
  const s = flow.session, p = hereOf(s)[0];
  if (!p || !text) return;
  if (!sample) fill(text, cardId, qi); // 아직 부를 수 없으면 질문을 입력칸에 남겨 둔다
  run("tk", async () => {
    const near = s.questions[qi], plan = near && sameAsk(near.text, text) ? near : null; // 아주 다른 말로 바꿔 썼으면 준비한 질문은 아직 묻지 않은 것이다
    talk.asking = plan;
    const add = [cardTurn(s, cardId), { who: "user", kind: "q", ja: text, ko: "" }].filter(Boolean);
    const shown = add.map((t) => addTurn(t).box), live = addTurn({ who: p.uuid, kind: "say", ja: "", ko: "" });
    Object.assign(flow, { attach: null, qi: null });
    $("tk-input").value = "";
    renderComposer();
    try {
      const past = [...s.turns.filter((t) => t.kind !== "summary"), ...add];
      const given = await material({ turns: past }, p);
      const reply = await speak(interviewTurns(p, past, given, usedPhrases(s.turns)), live, shown[shown.length - 1], given.images); // 카드가 길어도 질문과 답이 함께 보이게 질문을 기준으로 잡는다
      noteLevel(s, p, given.level);
      noteSeen(past, given.sent);
      s.turns.push(...add, { who: p.uuid, kind: "say", ...reply });
      if (plan) plan.asked = true;
      saveSession(s);
    } catch (e) { // 답을 못 받았으면 질문을 되돌려 놓는다. 그사이 다음 질문을 쓰고 있었으면 그 글을 지키고, 못 보낸 질문은 목록에 넣는다
      if (!$("tk-input").value.trim()) { $("tk-input").value = text; Object.assign(flow, { attach: cardId || null, qi: plan ? qi : null }); }
      else { stash(text, cardId, plan); toast("보내지 못한 질문은 질문 목록에 넣어 뒀어요."); }
      throw e;
    }
  });
}

// ── 좌담회 ───────────────────────────────────────────────────────────────────
const jaName = (p) => (p ? p.name : "参加者");
const nameList = (here) => here.map((p) => `${p.name}${p.yomi ? `（韓国語表記: ${p.yomi}）` : ""}`).join("、");

/** ko: 정리용. 화면에 보인 한국어와 한글 이름으로 적는다(정리가 일본어를 새로 옮기면 인용이 화면의 말과 달라진다). me 를 주면 그 사람의 발언을 "あなた"로 적는다(누가 한 말인지 헷갈려 남의 사정을 자기 것으로 말하는 것을 막는다). */
function transcript(s, ref, me, ko) {
  let out = "", round = 0;
  for (const t of s.turns) {
    if (t.kind === "memo" || t.kind === "summary") continue;
    if (t.round !== round) { round = t.round; out += `\n【質問${round}】\n`; }
    if (t.kind === "card") { out += `（司会が全員に資料を見せた）${cardText(t.card, ref)}\n`; continue; }
    if (ko) { out += `${byId.has(t.who) ? nameOf(byId.get(t.who)) : "사회자"}: ${t.ko || t.ja}\n`; continue; }
    out += `${t.who === "user" || t.who === "mod" ? "司会" : t.who === me ? `あなた（${jaName(byId.get(t.who))}）` : jaName(byId.get(t.who))}: ${t.ja}\n`;
  }
  return out.trim() || "（まだ発言はありません）";
}

/** 토론 전에 각자 남의 의견을 보지 않고 첫 반응을 적는다 (동조 방지). 한 명 = 호출 한 건, 세 명씩 동시에. */
async function collectMemos(s, here) {
  const todo = noMemo(s, here), all = here.length;
  if (!todo.length) return;
  const count = () => { $("tk-note").textContent = `토론 전에 각자의 첫 반응을 받고 있어요 (${all - noMemo(s, here).length}/${all}).`; };
  count();
  let failed = null;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (todo.length && !failed) {
      const p = todo.shift();
      try {
        const { sheet, images, level } = await material({ turns: [] }, p); // 자료를 보기 전의 반응이다
        const memo = splitReply(await callClaude(`${rulesFor(p, true, level)}\n\n${sheet}\n\n【場面】あなたはグループインタビューに参加します。テーマ: ${s.topic}\n他の参加者の意見を聞く前に、このテーマで最初に頭に浮かんだことをメモしてください（1〜3文）。テーマの言葉をそのまま繰り返すところから書き出さないでください。見てみないと分からない、という保留だけで終わらせず、いま抱いている期待や警戒を書いてください。自分用のメモなので、日本語はです・ます調でなくてかまいません。ただし韓国語訳は必ず「〜요」で終わる해요체にします。このメモは他の参加者には見えません。`, null, images));
        noteLevel(s, p, level);
        s.turns.push({ who: p.uuid, kind: "memo", round: 0, ...memo });
        saveSession(s);
        const fold = $("memo-fold"), open = fold && fold.open, next = memoFold(s);
        if (open) next.open = true;
        if (fold) fold.replaceWith(next);
        count();
      } catch (e) { failed ||= e; }
    }
  }));
  if (failed) throw failed;
}

/** 좌담회 한 차례. kind: next 준비한 질문 / dig 방금 답 파고들기 / own 직접 쓴 질문 / rest 끊긴 차례 이어서 */
function runRound(kind) {
  const s = flow.session, here = hereOf(s), typed = $("tk-input").value.trim(), q = kind === "next" ? nextQuestion() : null, plan = q && s.questions[q.i], attach = flow.attach, cardId = q ? q.cardId : attach;
  run("tk", async () => {
    let anchor = [...$("tk-log").querySelectorAll(".round")].pop() || $("tk-log");
    if (q) talk.asking = plan; // 답을 받는 사이에 질문 순서를 바꿀 수 있어 번호가 아니라 질문 자체를 들고 있는다
    if (kind !== "rest") { if (kind === "own") $("tk-input").value = ""; flow.attach = null; renderComposer(); }
    try { await collectMemos(s, here); }
    catch (e) { // 못 보낸 질문은 입력칸으로, 그사이 다음 글을 쓰고 있었으면 질문 목록으로
      if (kind === "own" && $("tk-input").value.trim()) { stash(typed, attach); toast("보내지 못한 질문은 질문 목록에 넣어 뒀어요."); }
      else if (kind !== "rest") { flow.attach ||= attach; if (kind === "own") $("tk-input").value = typed; }
      throw e;
    }
    if (kind !== "rest") {
      const round = s.round + 1, card = cardTurn(s, cardId, round);
      anchor = $("tk-log").appendChild(roundLine(round));
      const lead = $("tk-log").querySelector(":scope > .lead");
      if (lead) lead.remove();
      if (card) addTurn(card);
      let turn;
      if (kind === "own" || (q && !s.aiMod)) {
        turn = { who: "user", kind: "q", ja: kind === "own" ? typed : q.text, ko: "" };
        const asked = addTurn(turn).box;
        follow(anchor, asked);
        anchor = asked;
      } else {
        $("tk-note").textContent = "사회자가 질문을 꺼내고 있어요.";
        const live = addTurn({ who: "mod", kind: "q", ja: "", ko: "" });
        const job = q ? `次の質問\n${q.text}` : "掘り下げ";
        const past = card ? { ...s, turns: [...s.turns, card] } : s;
        if (card) anchor = live.box;
        try { turn = { who: "mod", kind: "q", ...(await speak(`${MOD_RULES}\n\nテーマ: ${s.topic}\n参加者: ${nameList(here)}\n\n【これまでの記録】\n${transcript(past)}\n\n【今回の仕事】${job}\n\n司会の発言を書いてください。`, live, anchor)) }; }
        catch (e) { flow.attach ||= attach; throw e; }
      }
      s.round = round;
      if (card) s.turns.push(card);
      s.turns.push({ ...turn, round });
      if (q) plan.asked = true;
      saveSession(s);
      renderSide();
    }
    // 참가자 발언: 순서를 섞고, 한 명씩 따로 부른다. 앞사람 발언까지만 보인다.
    const order = pending(s, here).map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const [i, p] of order.entries()) {
      $("tk-note").textContent = `${here.length}명 중 ${here.length - order.length + i}명이 답했어요. 다음은 ${nameOf(p)} 님이에요.`;
      const memo = s.turns.find((t) => t.kind === "memo" && t.who === p.uuid), live = addTurn({ who: p.uuid, kind: "say", ja: "", ko: "" });
      const { sheet, images, sent, ref, level } = await material(s, p);
      talk.stuck = null;
      const reply = await speak(`${rulesFor(p, false, level)}\n\n${FGD_RULES}\n\n${sheet}\n\n【場面】グループインタビュー。テーマ: ${s.topic}\n参加者: ${nameList(here)}\n【あなたの最初のメモ（他の人は見ていない）】\n${memo ? memo.ja : "（なし）"}\n\n【これまでの記録】\n${transcript(s, ref, p.uuid)}${usedPhrases(s.turns)}\n\nあなた（${p.name}）の番です。直前の司会の問いかけに答えてください。`, live, anchor, images).catch((e) => { if (e && e.code === "refused") talk.stuck = p.uuid; throw e; });
      noteLevel(s, p, level);
      noteSeen(s.turns, sent);
      s.turns.push({ who: p.uuid, kind: "say", round: s.round, ...reply });
      saveSession(s);
    }
    talk.note = `${here.length}명이 모두 답했어요.`; // 새 답이 화면 아래에 쌓여, 끝까지 왔는지 알기 어려웠다
  });
}

/** 주 버튼을 눌렀을 때. 첫 질문이면 여기서 대화가 만들어진다. */
function act() {
  if (talk.ctl) return;
  const a = nextAct();
  if (a.off) return;
  if (a.kind === "wrap") return go("wrap");
  if (a.kind !== "rest" && cardGone(a.q ? a.q.cardId : flow.attach)) { talk.note = goneText(); return renderComposer(); }
  const ask = a.q ? a.q.text : $("tk-input").value;
  if (a.kind !== "rest" && needsCard(ask) && !(a.q ? a.q.cardId : flow.attach) && !shownCards().length) { talk.note = "자료를 보고 답하는 질문인데 붙인 자료가 없어요. '보여 줄 자료'에서 고르거나 질문을 고쳐 주세요."; return renderComposer(); }
  if (!flow.session) { flow.session = newSession(); flow.edit = null; talk.note = ""; renderTalk(); }
  if (a.kind === "ask") return sendQuestion($("tk-input").value.trim(), flow.attach, flow.qi);
  runRound(a.kind);
}

// ── 3 정리 ───────────────────────────────────────────────────────────────────
const lastSummary = (s) => s.turns.filter((t) => t.kind === "summary").pop();
const summaryLines = (text) => String(text).split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => ({ text: l, head: /^\d+[).]/.test(l) && l.length < 40 }));
const summaryNodes = (text, tag) => summaryLines(text).map((l) => h(l.head ? tag : "p", { text: l.text }));
const paintSummary = (text) => $("wr-out").replaceChildren(...summaryNodes(text, "h2"));

function renderWrap() {
  const s = flow.session;
  if (!s) return go("people");
  const busy = !!talk.ctl, sum = lastSummary(s), here = hereOf(s), said = s.turns.some((t) => t.kind === "say");
  $("wr-title").textContent = sum ? "대화의 요점이에요" : "대화를 정리할까요?";
  $("wr-meta").textContent = `${sessionTitle(s)} · 질문 ${askedCount(s)}개. 가상의 팬과 나눈 대화라서 구매율 같은 수치의 근거로는 쓰지 않아요.`;
  if (!(busy && talk.where === "wr")) { // 정리를 받는 중일 때만 오는 글을 그대로 둔다
    if (sum) paintSummary(sum.ko);
    else $("wr-out").replaceChildren(h("p", { text: said ? "의견이 갈린 곳, 가장 날카로운 반대, 더 물어볼 점을 실제 답을 인용해 정리해요." : "아직 들은 답이 없어요. 대화로 돌아가 답을 먼저 들어 주세요." }));
  }
  $("wr-more").hidden = busy || !sum || s.mode !== "fgd";
  $("wr-people").replaceChildren(...here.map((p) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => begin("1on1", p) }, face(p), h("span", { class: "row-text" }, h("span", {}, nameNodes(p)), h("span", { class: "row-meta", text: personLine(p) })), h("span", { class: "go", "aria-hidden": "true", text: "→" })))));
  const again = sum ? "다시 정리하기 · Claude 1회" : "대화 정리하기 · Claude 1회", main = $("wr-main"), second = $("wr-second");
  main.textContent = sum && downloads ? "Word로 받기" : again;
  main.onclick = sum && downloads ? exportDocx : summarize;
  second.textContent = sum ? again : "정리 없이 Word로 받기";
  second.onclick = sum ? summarize : exportDocx;
  second.hidden = busy || !downloads || !said;
  main.hidden = busy;
  main.disabled = !said;
  $("wr-back").hidden = busy && talk.where === "wr";
  if (busy && talk.where === "tk") $("wr-note").textContent = "아직 답을 받고 있어요. 다 받으면 정리할 수 있어요.";
  $("wr-stop").hidden = !busy;
}

function summarize() {
  const s = flow.session, here = hereOf(s);
  run("wr", async () => {
    $("wr-out").replaceChildren(h("p", { class: "lead", text: "기록을 읽고 있어요…" }));
    const memos = s.turns.filter((t) => t.kind === "memo").map((t) => `${nameOf(byId.get(t.who))}: ${t.ko || t.ja}`).join("\n");
    const log = s.mode === "fgd" ? transcript(s, null, null, true)
      : s.turns.filter((t) => t.kind !== "summary").map((t) => (t.kind === "card" ? `[보여 준 자료] ${cardText(t.card)}` : `${t.who === "user" ? "질문" : "답"}: ${t.ko || t.ja}`)).join("\n");
    const ko = (await callClaude(s.mode === "fgd" ? `${FG_SUMMARY}\n\n주제: ${s.topic}\n\n[토론 전 첫 반응]\n${memos || "(없음)"}\n\n[토론 기록]\n${log}`
      : `${IV_SUMMARY}\n\n응답자: ${here.map((p) => `${nameOf(p)} (${personLine(p)}, ${traitLine(p)})`)[0] || ""}\n\n[인터뷰 기록]\n${log}`, paintSummary)).trim().replace(/\\(?=["'])/g, ""); // 따옴표가 겹치면 역슬래시를 붙여 보내는 일이 있다
    s.turns.push({ who: "mod", kind: "summary", ...(s.round ? { round: s.round } : {}), ja: "", ko });
    saveSession(s);
  });
}

// ── Word 문서로 받기 ──────────────────────────────────────────────────────────
// 순서: 제목 → 유의 사항 → 참가자 → 요점 → 대화 기록. 문서 모양은 docx.js 가 정한다.
const dots = (v) => { const n = LEVELS.indexOf(v) + 1; return "●".repeat(n) + "○".repeat(5 - n); };
const when = (iso) => new Date(iso || Date.now()).toLocaleString("ko-KR", { dateStyle: "long", timeStyle: "short" });

function profileBlocks(p, s) {
  const levels = (s.levels || {})[p.uuid], known = levels ? knownCards(p, levels.at(-1)) : [];
  const tr = translations.get(p.uuid) || {}; // '한국어로' 를 눌러 둔 번역이 있으면 원문 아래에 붙인다
  const ja = (key, text) => [{ ja: true, text }, tr[key] && { s: "Ko", text: tr[key] }].filter(Boolean);
  return [
    { s: "Name", text: nameOf(p) },
    { s: "Meta", keep: true, text: [p.yomi && p.name, L.SEX[p.sex], p.age + "세", regionText(p), L.MARITAL[p.marital] || p.marital, L.EDU[p.edu] || p.edu].filter(Boolean).join(" · ") },
    { table: [
      ["덕질", [{ text: [segName(p.seg), ...p.flags.map((f) => L.FLAG[f])].join(" · ") }]],
      ["덕질에 대한 글", p.fandom.length ? ja("fandom", p.fandom.join("\n")) : [{ text: "가치관 태그에 '최애 활동'만 있고 구체적인 서술은 없음" }]],
      ...(hobbyRest(p) ? [["그 밖의 취미", ja("hobbies", hobbyRest(p))]] : []),
      ["한 줄 소개", ja("persona", p.persona)],
      ["직업", [{ text: jobKo(p, true) }]],
      [`${PRESET.subject}를 아는 정도`, [{ text: !levels ? "기록 없음" : `${levels.map((x) => AWARE[x]).join(" → ")}${known.length ? ` (전부터 아는 자료: ${known.map((c) => c.title).join(", ")})` : ""}` }]],
      ["가치관·생활", [{ text: [p.frugal && "돈에 신중", ...p.aspects.map((a) => L.ASPECT[a] || a)].filter(Boolean).join(" · ") || "태그 없음" }]],
      ["성격", [{ text: [["외향성", p.e], ["친화성", p.a], ["개방성", p.o], ["성실성", p.c], ["예민함", p.n]].map(([k, v]) => `${k}  ${dots(v)}  ${L.LEVEL[v]}`).join("\n") }]],
      ["돈에 대한 글", [...ja("finance", p.finance), { s: "Label", text: "회사 예산 이야기가 섞여 있을 수 있음" }]],
    ] },
  ];
}

/** 카드 이미지를 Word에 넣을 수 있게 JPEG 으로 바꾼다 (긴 변 1400px 까지). */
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
  const here = hereOf(s), fgd = s.mode === "fgd", sum = lastSummary(s);
  const said = (t) => {
    const p = byId.get(t.who);
    return [{ s: "Who", runs: [{ text: nameOf(p) }, { text: p && p.yomi ? "   " + p.name : "", ja: true, color: makeDocx.MUTED }] },
      ...(isPass(t.ja || "") ? [{ text: "(이번에는 말하지 않고 넘어감)" }] : [{ text: t.ko || t.ja, ja: !t.ko }, t.ko && { s: "Ko", ja: true, text: t.ja }])];
  };
  const out = [
    { s: "Title", text: fgd ? `좌담회 기록: ${s.topic}` : `1:1 인터뷰 기록: ${nameOf(here[0])}` },
    { s: "Meta", text: `${when(s.created)} 시작 · ${fgd ? `참가자 ${here.length}명 · ` : ""}질문 ${askedCount(s)}개` },
    { s: "Note", text: "가상의 팬과 나눈 대화입니다. 응답자는 원본 데이터에 적힌 덕질·취미·생활과, 진행자가 정한 아는 정도(참가자 표에 적음)에 따라 답했습니다. 특정 그룹에 대한 태도와 덕질 예산은 정성조사 자료를 결합하기 전입니다. 반대 의견, 걸리는 지점, 말투를 살피는 용도이며 구매율 같은 수치의 근거로 쓰지 않습니다." },
    { s: "H1", text: fgd ? "참가자" : "응답자" }, ...here.flatMap((p) => profileBlocks(p, s)),
    { s: "H1", text: "요점" },
    ...(sum ? summaryLines(sum.ko).map((l) => ({ keep: l.head, runs: [{ text: l.text, b: l.head }] })) : [{ s: "Meta", text: "아직 정리하지 않았습니다. '대화 정리하기'를 누른 뒤 다시 받으면 이 자리에 들어갑니다." }]),
    { s: "H1", text: "대화 기록" },
  ];
  const memos = s.turns.filter((t) => t.kind === "memo");
  if (memos.length) out.push({ s: "H2", text: "토론 전 첫 반응 (서로 보지 못한 채 작성)" }, ...memos.flatMap(said));
  let round = 0;
  for (const t of s.turns) {
    if (t.kind === "memo" || t.kind === "summary") continue;
    if (t.round && t.round !== round) { round = t.round; out.push({ s: "H2", text: `질문 ${round}` }); }
    if (t.kind === "card") out.push({ s: "Ask", keep: true, runs: [{ text: "보여 준 자료   ", b: true, color: makeDocx.ACCENT }, { text: t.card.title, b: true }] }, { text: t.card.body }, t.card.image && (pics.has(t.card.image.id) ? { image: pics.get(t.card.image.id), alt: `자료 이미지: ${t.card.title}` } : { s: "Label", text: "(사진을 불러오지 못해 문서에는 넣지 못했습니다)" }), t.card.image && (unsent(t.card.image) || t.card.image.partly || t.card.image.from) && { s: "Label", text: [t.card.image.from && `사진: ${t.card.image.from}`, unsent(t.card.image) ? "참가자에게는 글만 전달했습니다" : t.card.image.partly && "뒤의 답 일부에는 글만 전달했습니다"].filter(Boolean).join(" · ") });
    else if (t.kind !== "q") out.push(...said(t));
    else out.push({ s: "Ask", keep: true, runs: [{ text: t.who === "mod" ? "사회자   " : "질문   ", b: true, color: makeDocx.ACCENT }, { text: t.ko || t.ja }] }, t.ko && { s: "Ko", ja: true, text: t.ja });
  }
  return out.filter(Boolean);
}

async function exportDocx() {
  const s = flow.session, note = $("wr-note");
  if (!s || !downloads) return;
  const name = `${s.mode === "fgd" ? "좌담회_" + String(s.topic).slice(0, 30) : "인터뷰_" + nameOf(hereOf(s)[0])}_${stamp(s.created).slice(0, 10)}.docx`.replace(/[\\/:*?"<>|]/g, " ");
  try {
    const pics = new Map(); // 보여 준 자료의 이미지. 못 읽은 것은 빼고 글만 넣는다
    for (const t of s.turns) {
      if (t.kind !== "card" || !t.card.image || pics.has(t.card.image.id)) continue;
      const pic = await docxPicture(t.card.image).catch(() => null);
      if (pic) pics.set(pic.key, pic);
    }
    await downloads.save({ filename: name, data: makeDocx(sessionBlocks(s, pics)) });
    note.textContent = `'${name}' 파일을 저장했어요. 보통 PC의 다운로드 폴더에 있어요.`;
  } catch (e) {
    const code = e && e.code;
    note.textContent = code === "declined" ? "" : code === "rate_limited" ? "저장 창이 이미 열려 있어요. 잠시 뒤 다시 눌러 주세요." : "이 화면에서는 파일을 받을 수 없어요.";
  }
}

// ── 연결 ────────────────────────────────────────────────────────────────────
function startTalk() {
  $("tk-topic").addEventListener("input", (e) => { flow.topic = e.target.value; });
  $("tk-input").addEventListener("input", () => { const off = !$("tk-input").value.trim() && flow.qi != null; if (off) flow.qi = null; renderComposer(!off); });
  $("tk-input").addEventListener("keydown", (e) => { // 1:1은 Enter 로 보낸다(Shift+Enter 줄바꿈). 좌담회는 여러 번 부르므로 Ctrl+Enter 만.
    if (e.key !== "Enter" || e.isComposing || e.shiftKey || !(flow.mode === "1on1" || e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    act();
  });
  $("tk-send").addEventListener("click", act);
  for (const id of ["tk-stop", "wr-stop"]) $(id).addEventListener("click", () => talk.ctl && talk.ctl.abort());
  $("tk-wrap").addEventListener("click", () => go("wrap"));
  $("wr-back").addEventListener("click", () => go("talk"));
  matchMedia("(min-width: 1100px)").addEventListener("change", closeSides); // 창으로 연 옆 칸이 제자리로 돌아가게
}
