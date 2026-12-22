"""팬 풀(Parquet) → 아티팩트 페이지가 읽는 파일. LLM 호출 없음.
  artifact/pool.json        한 줄에 한 명, 좁히기·명단 화면용 (덕질 근거 문장 포함)
  artifact/detail/<0-f>.json  대화(1:1·FGD)에서 페르소나에게 줄 긴 서술. uuid 첫 글자로 16개로 나눠 필요한 것만 읽는다.
실행: uv run python scripts/01_export_pool_json.py
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import core  # noqa: E402  (풀 불러오기와 파생 컬럼을 그대로 재사용)

sys.stdout.reconfigure(encoding="utf-8")
OUT = core.ROOT / "artifact"
EXPECTED = 2982  # 풀 2,993명 - 서술문 속 나이가 실제와 다른 11명

# 덕질 근거로 보여 줄 문장: 취미·예술 취향 서술에서 이 말이 들어간 문장만 고른다
# 원본 서술문은 "K‑POP"처럼 다른 하이픈(U+2011 등)을 쓰기도 한다. 일반 하이픈만 찾으면 K-POP 묶음 12명의 근거 문장이 비어 버린다(2026-12-22 수정).
FANDOM = re.compile(r"K[-‐‑‒–—―－]?POP|韓流|アイドル|握手会|ファンミ|チェキ|ペンライト|ファンクラブ|遠征|グッズ|コンサート|"
                    r"推し(活|アイドル|メン|グッズ|キャラ|ライブ|曲|事|ごと|の|が|を|に|は|と)|(?<!ド)ライブ(?!ラリ)")


def fandom_sentences(*texts):
    out = []
    for text in texts:
        for s in re.split(r"(?<=。)", text or ""):
            s = s.strip()
            if s and FANDOM.search(s) and s not in out:
                out.append(s)
    return out


def dump(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n",
                    encoding="utf-8")


c = core.connect()
flags = ", ".join(f"case when {f} then '{f}' end" for f in core.FLAGS)
cur = c.execute(f"""
  select uuid, last_name || ' ' || first_name as name, last_name, first_name, sex, age, age_band as band, region, metro,
    marital_status as marital, education_level as edu, occupation as job, industry, job_tier as tier,
    fan_segment as seg, list_filter([{flags}], lambda x: x is not null) as flags,
    f_frugal as frugal, contains(occupation, ' 経営') as exec, contains(occupation, '現在は離職') as left_job,
    openness_label as o, conscientiousness_label as c, extraversion_label as e,
    agreeableness_label as a, neuroticism_label as n,
    aspect_list as aspects, hobbies_and_interests as hobbies, persona, finance_persona as finance,
    arts_persona as arts, detailed_persona as detailed, travel_persona as travel,
    cultural_background as culture, professional_persona as work, hobbies_and_interests_list as hobby_list
  from pool where not f_age_mismatch order by uuid  -- 서술문 속 나이가 실제와 다른 11명은 화면에 올리지 않는다""")
cols = [d[0] for d in cur.description]
rows = [dict(zip(cols, r)) for r in cur.fetchall()]
assert len(rows) == EXPECTED and len({r["uuid"] for r in rows}) == EXPECTED, len(rows)

# 이름의 한글 독음(추정): 원본에 읽는 법이 없어 Haiku 로 한 번 만들어 둔 표를 붙인다. 표에 없는 이름이 생기면 표부터 채운다.
YOMI = json.loads((core.ROOT / "data" / "ref" / "name_ko.json").read_text(encoding="utf-8"))
LONG = ["arts", "detailed", "travel", "culture", "work", "hobby_list"]
light, chunks = [], {}
for r in rows:
    r["fandom"] = fandom_sentences(r["hobbies"], r["arts"])
    if not r["fandom"]:  # 서술문에는 없고 취미 목록에만 있는 사람(예: "K-POPカラオケ")은 그 항목을 근거로 보여 준다
        r["fandom"] = [x for x in (i.strip(" []'\"") for i in (r["hobby_list"] or "").split(",")) if FANDOM.search(x)]
    r["yomi"] = YOMI["last"][r.pop("last_name")] + " " + YOMI["first"][r.pop("first_name")]
    chunks.setdefault(r["uuid"][0], []).append({"uuid": r["uuid"], **{k: r[k] for k in LONG}})
    light.append({k: v for k, v in r.items() if k not in LONG})

dump(OUT / "pool.json", light)
for key, part in chunks.items():
    dump(OUT / "detail" / f"{key}.json", part)

assert len(json.loads((OUT / "pool.json").read_text(encoding="utf-8"))) == EXPECTED
assert sum(len(json.loads(p.read_text(encoding="utf-8"))) for p in (OUT / "detail").glob("*.json")) == EXPECTED
none = sum(not r["fandom"] for r in light)
# 근거 문장이 없는 사람에게는 화면과 지침이 "최애 활동 태그만 있다"고 적으므로, 그 말이 사실인지 확인한다
assert all("推し活" in r["aspects"] for r in light if not r["fandom"])
print(f"pool.json: {len(light):,}명, {(OUT / 'pool.json').stat().st_size / 1e6:.1f} MB")
print(f"detail/: {len(chunks)}개 파일, 합계 {sum(p.stat().st_size for p in (OUT / 'detail').glob('*.json')) / 1e6:.1f} MB")
print(f"덕질 근거 문장이 없는 사람(가치관 태그에만 推し活): {none}명")
