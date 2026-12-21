"""브라우저 화면 1단계: 컨트롤패널로 사람 좁히기 → N명 뽑기 → 그룹 저장. (LLM 호출 없음, 비용 0)
실행: uv run streamlit run app.py
"""
from functools import partial

import pandas as pd
import streamlit as st

import core

# ── 일본어 값 → 화면용 한국어 표기 (데이터 자체는 바꾸지 않는다) ─────────────────────────
SEX = {"女": "여성", "男": "남성"}
MARITAL = {"未婚": "미혼", "既婚": "기혼", "既婚 (子供あり)": "기혼(자녀 있음)", "未婚 (子供あり)": "미혼(자녀 있음)",
           "離別": "이혼", "離別 (子供あり)": "이혼(자녀 있음)", "死別": "사별", "死別 (子供あり)": "사별(자녀 있음)"}
EDU = {"中学卒": "중졸", "高校卒": "고졸", "高専卒": "고등전문학교졸", "短大卒": "전문대졸",
       "大学卒 文系": "대졸(문과)", "大学卒 理系": "대졸(이과)", "大学 文系": "대학 재학(문과)", "大学 理系": "대학 재학(이과)",
       "大学院卒 文系": "대학원졸(문과)", "大学院卒 理系": "대학원졸(이과)", "大学院 文系": "대학원 재학(문과)",
       "大学院 理系": "대학원 재학(이과)"}
LEVEL = {"very low": "매우 낮음", "low": "낮음", "average": "보통", "high": "높음", "very high": "매우 높음"}
BIG5 = {"extraversion": "외향성 (말 많음 ↔ 조용함)", "agreeableness": "친화성 (맞춰 줌 ↔ 자기 주장)",
        "openness": "개방성 (새것 선호 ↔ 익숙한 것)", "conscientiousness": "성실성 (계획적 ↔ 즉흥적)",
        "neuroticism": "예민함 (불안·기복 ↔ 안정)"}
FLAG = {"f_kpop": "K-POP 직접 언급", "f_kculture": "한국·한류 언급", "f_idol": "아이돌·악수회·팬미팅",
        "f_oshi": "최애(推し) 활동", "f_goods": "굿즈", "f_live": "라이브·콘서트·페스", "f_dance": "댄스",
        "f_anime_game": "애니·게임·성우"}
REGION = {
    "北海道": "홋카이도", "青森県": "아오모리", "岩手県": "이와테", "宮城県": "미야기", "秋田県": "아키타", "山形県": "야마가타",
    "福島県": "후쿠시마", "茨城県": "이바라키", "栃木県": "도치기", "群馬県": "군마", "埼玉県": "사이타마", "千葉県": "지바",
    "東京都": "도쿄", "神奈川県": "가나가와", "新潟県": "니가타", "富山県": "도야마", "石川県": "이시카와", "福井県": "후쿠이",
    "山梨県": "야마나시", "長野県": "나가노", "岐阜県": "기후", "静岡県": "시즈오카", "愛知県": "아이치", "三重県": "미에",
    "滋賀県": "시가", "京都府": "교토", "大阪府": "오사카", "兵庫県": "효고", "奈良県": "나라", "和歌山県": "와카야마",
    "鳥取県": "돗토리", "島根県": "시마네", "岡山県": "오카야마", "広島県": "히로시마", "山口県": "야마구치", "徳島県": "도쿠시마",
    "香川県": "가가와", "愛媛県": "에히메", "高知県": "고치", "福岡県": "후쿠오카", "佐賀県": "사가", "長崎県": "나가사키",
    "熊本県": "구마모토", "大分県": "오이타", "宮崎県": "미야자키", "鹿児島県": "가고시마", "沖縄県": "오키나와"}
ASPECT = {
    "推し活": "덕질(推し活)", "節約意識が高い": "절약 의식 높음", "もったいない精神": "아까워하는 정신", "堅実な金銭感覚": "견실한 금전 감각",
    "コスパ意識": "가성비 의식", "ブランドより実利": "브랜드보다 실리", "効率やコストパフォーマンスを重視した消費志向": "효율·가성비 중시 소비",
    "コスパ・タイパを重視した合理的な価値観": "가성비·시성비 중시", "お金は自分のために使う": "돈은 나를 위해 쓴다",
    "ブランドや見栄よりも自己投資": "허세보다 자기 투자", "サブスク消費": "구독 소비", "体験型消費": "체험형 소비",
    "親との同居": "부모와 동거", "親や子への仕送り": "가족에게 송금", "共働き": "맞벌이", "親の介護": "부모 간병",
    "親戚づきあい": "친척 교류", "地元志向": "지역(고향) 지향", "地方移住": "지방 이주", "地域への帰属意識": "지역 소속감",
    "地域アイデンティティ": "지역 정체성", "地域の伝統行事": "지역 전통 행사", "祭り・コミュニティ活動": "축제·커뮤니티 활동",
    "食文化の地域差": "지역별 식문화", "方言や言葉遣いの違い": "사투리·말투 차이", "受験重視": "입시 중시",
    "資格取得志向": "자격증 지향", "塾・習い事文化": "학원·과외 문화", "学歴への関心が高い": "학력 관심 높음",
    "親の教育熱心さ": "부모의 교육열", "努力や忍耐が美徳": "노력·인내가 미덕", "道徳観を大事にする": "도덕관 중시", "真面目": "성실·진지함",
    "世代間ギャップ": "세대 차이", "終身雇用": "종신고용", "年功序列": "연공서열", "上司・先輩への敬意": "상사·선배 존중",
    "建前と本音を使い分ける": "겉말과 속마음 구분", "直接的な表現を避ける": "직설 표현 회피", "空気を読む": "눈치를 봄",
    "謙虚な振る舞い": "겸손한 태도", "礼儀やマナーを重んじて周囲へ配慮する": "예의·매너 중시", "サービス精神": "서비스 정신",
    "おもてなし文化": "환대 문화", "文化、伝統を大切にする": "문화·전통 중시", "デジタルネイティブでSNSが生活の中心": "SNS가 생활의 중심",
    "デジタルツールを駆使し自己表現や他者とのつながりを大切にする": "디지털로 자기표현·연결", "承認欲求が比較的強い": "인정 욕구 강함",
    "多様性と他者への配慮が当たり前の価値観": "다양성·배려가 당연", "多様性や自分らしさを大切にする": "다양성·나다움 중시",
    "ジェンダー観や社会的マイノリティへの配慮": "젠더·소수자 배려", "生活の満足度や精神的な豊かさを求める傾向": "삶의 만족·정신적 풍요 추구",
    "ワークライフバランス志向が強い": "워라밸 지향", "趣味やプライベートの充実を重視": "취미·사생활 중시", "合理性・効率重視": "합리·효율 중시",
    "フラットな関係を重視": "수평적 관계 중시", "社会課題にも主体的に関わる": "사회 문제에 주체적 참여", "社会問題や将来への意識が高い": "사회·미래 의식 높음",
    "安定と挑戦のはざまで揺れる世代": "안정과 도전 사이", "自分の価値観を重視": "자기 가치관 중시", "情報収集力が高い": "정보 수집력 높음",
    "転職・副業・起業など柔軟な働き方やキャリア選択を志向": "이직·부업·창업 지향", "仕事も家庭も両立を迫られる世代": "일·가정 양립 부담"}
FRUGAL = {"all": "상관없음", "only": "지출 보수형만", "exclude": "지출 보수형 제외"}
COL = {"fan_segment": "덕질 묶음", "sex": "성별", "age_band": "나이대", "metro": "지역", "job_tier": "직업 규모"}


pick = partial(st.multiselect, placeholder="전체")


def ko(table):
    return lambda v: table.get(v, v)


@st.cache_resource
def db():
    return core.connect()


@st.cache_data
def choices(col):
    return core.options(db().cursor(), col)


@st.cache_data
def aspect_choices():
    return dict(core.aspect_options(db().cursor()))


def table(people):
    """뽑힌 사람 목록 → 화면용 표"""
    return pd.DataFrame([{
        "이름": p["name"], "성별": SEX[p["sex"]], "나이": p["age"],
        "지역": f'{REGION.get(p["region"], p["region"])} ({p["metro"]})',
        "직업": p["occupation"], "직업 규모": p["job_tier"], "덕질 묶음": p["fan_segment"],
        "지출 보수형": "●" if p["f_frugal"] else "", "외향성": LEVEL[p["extraversion_label"]],
        "가치관 태그": ", ".join(ASPECT.get(a, a) for a in p["aspect_list"]),
    } for p in people])


st.set_page_config(page_title="TWS 일본 팬 패널", layout="wide")
c = db().cursor()

# ── 왼쪽: 컨트롤패널 ────────────────────────────────────────────────────────────
with st.sidebar:
    st.header("컨트롤패널")
    st.caption("비워 둔 항목은 '전체'로 봅니다.")
    st.button("조건 초기화", on_click=st.session_state.clear)
    f = {}
    with st.expander("기본", expanded=True):
        f["sex"] = pick("성별", choices("sex"), format_func=ko(SEX), key="sex")
        f["age"] = list(st.slider("나이", 18, 35, (18, 35), key="age"))
    with st.expander("덕질", expanded=True):
        f["fan_segment"] = pick("덕질 묶음", sorted(choices("fan_segment")), key="fan_segment")
        f["flags"] = pick("반드시 언급한 것 (고른 것 전부 해당)", list(FLAG), format_func=ko(FLAG), key="flags")
    with st.expander("지역"):
        f["metro"] = pick("권역", choices("metro"), key="metro",
                                    help="수도권=도쿄·가나가와·사이타마·지바 / 간사이=오사카·교토·효고·나라")
        f["region"] = pick("도도부현", choices("region"), format_func=ko(REGION), key="region")
    with st.expander("생활"):
        f["job_tier"] = pick("직업 규모", choices("job_tier"), key="job_tier")
        f["industry"] = pick("업종 (일본어 원문)", choices("industry"), key="industry")
        f["marital_status"] = pick("결혼 여부", choices("marital_status"), format_func=ko(MARITAL), key="marital_status")
        f["education_level"] = pick("학력", choices("education_level"), format_func=ko(EDU), key="education_level")
    with st.expander("돈·가치관"):
        f["frugal"] = st.radio("지출 성향", list(FRUGAL), format_func=ko(FRUGAL), key="frugal",
                               help="지출 보수형 = 재무 서술에 절약·저축 언급이 있거나, 절약·가성비 계열 가치관 태그가 있는 사람")
        counts = aspect_choices()
        f["aspects_any"] = pick("가치관·생활 태그 (고른 것 중 하나라도 해당)", list(counts), key="aspects_any",
                                          format_func=lambda a: f"{ASPECT.get(a, a)} ({counts[a]}명)")
    with st.expander("성격"):
        for trait, label in BIG5.items():
            f[f"{trait}_label"] = pick(label, list(LEVEL), format_func=ko(LEVEL), key=f"{trait}_label")
    with st.expander("품질"):
        f["exclude_age_mismatch"] = st.checkbox("서술문 속 나이가 실제와 다른 사람 제외", True, key="exclude_age_mismatch")
    f = {k: v for k, v in f.items() if v not in ([], "all")}

# ── 오른쪽: 결과 ────────────────────────────────────────────────────────────────
st.title("① 사람 좁히기")
st.caption("18~35세 덕질·K-POP 언급자 풀에서 조건으로 좁힙니다. 이 화면은 AI를 부르지 않아 비용이 들지 않습니다.")

n = core.count(c, f)
total = core.count(c, {"exclude_age_mismatch": False})
m1, m2, m3 = st.columns(3)
m1.metric(f"조건에 맞는 사람 (전체 {total:,}명 중)", f"{n:,}명")
m2.metric("그중 여성", f"{dict(core.dist(c, f, 'sex')).get('女', 0):,}명")
m3.metric("그중 지출 보수형", f"{0 if f.get('frugal') == 'exclude' else core.count(c, f | {'frugal': 'only'}):,}명")

if n == 0:
    st.warning("조건에 맞는 사람이 없습니다. 왼쪽 조건을 줄여 보세요.")
    st.stop()

for box, col in zip(st.columns(len(COL)), COL):
    rows = core.dist(c, f, col)
    names = [SEX.get(v, v) for v, _ in rows]
    box.caption(COL[col])
    box.bar_chart(pd.DataFrame({"인원": [k for _, k in rows]}, index=names), horizontal=True, height=190)

st.divider()
st.subheader("② 뽑기")
a, b = st.columns(2)
size = a.number_input("몇 명을 뽑을까요? (1:1은 1명, FGD는 4~8명)", 1, 50, 6, key="size")
seed = b.number_input("뽑기 번호 (숫자를 바꾸면 다른 사람이 뽑히고, 같은 번호는 항상 같은 사람)", 1, 9999, 1, key="seed")
people = core.draw(c, f, size, seed)  # 조건에 맞는 사람이 더 적으면 있는 만큼만 나온다
if len(people) < size:
    st.info(f"조건에 맞는 사람이 {len(people)}명뿐이라 {len(people)}명만 뽑았습니다.")
st.dataframe(table(people), hide_index=True)

frugal_n = sum(p["f_frugal"] for p in people)
if len(people) >= 4 and frugal_n == 0:
    st.warning("이 그룹에는 지출 보수형이 한 명도 없습니다. 모두가 쉽게 지갑을 여는 그룹이 되어 반발 의견이 안 나올 수 있습니다. "
               "뽑기 번호를 바꾸거나 조건을 넓혀 최소 1명(6명 이상이면 15~20%)을 넣는 것을 권장합니다.")
else:
    st.caption(f"지출 보수형 {frugal_n}명 / {len(people)}명")

who = st.selectbox("한 사람 자세히 보기", range(len(people)),
                   format_func=lambda i: f'{people[i]["name"]} ({SEX[people[i]["sex"]]}, {people[i]["age"]}세)')
p = people[who]
with st.container(border=True):
    st.markdown(f'**{p["name"]}** · {SEX[p["sex"]]} · {p["age"]}세 · {REGION.get(p["region"], p["region"])} · '
                f'{MARITAL.get(p["marital_status"], p["marital_status"])} · {EDU.get(p["education_level"], p["education_level"])} · {p["occupation"]}')
    st.markdown(f'**한 줄 소개(원문)** {p["persona"]}')
    st.markdown(f'**취미(원문)** {p["hobbies_and_interests"]}')
    st.markdown(f'**돈에 대한 서술(원문, 회사 예산 이야기가 섞여 있을 수 있음)** {p["finance_persona"]}')
    st.caption("일본어 원문 그대로입니다. TWS에 대한 태도와 덕질 예산은 정성조사 결합(페르소나 빌드) 단계에서 붙습니다.")

st.divider()
st.subheader("③ 그룹 저장")
name = st.text_input("그룹 이름 (예: 수도권_20대여성_KPOP_6명)", key="group_name")
if st.button("이 그룹 저장", type="primary"):
    try:
        path = core.save_group(name, f, seed, people)
        st.success(f"저장했습니다: {path.relative_to(core.ROOT)}")
    except (ValueError, FileExistsError) as e:
        st.error(str(e))

groups = core.list_groups()
st.subheader(f"저장된 그룹 ({len(groups)}개)")
for g in groups:
    with st.expander(f'{g["name"]} · {g["n"]}명 · {g["created"][:16].replace("T", " ")}'):
        st.dataframe(table(core.members(c, g["uuids"])), hide_index=True)
        st.caption(f'조건: {g["filter"] or "전체"} · 뽑기 번호 {g["seed"]}')
