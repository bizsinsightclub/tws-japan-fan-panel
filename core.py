"""화면 없이도 도는 로직: 풀 불러오기 → 조건으로 좁히기 → N명 뽑기 → 그룹 저장.
LLM 호출 없음(비용 0). 자체 점검: uv run python core.py
"""
import datetime
import json
import re
import sys
from pathlib import Path

import duckdb

ROOT = Path(__file__).parent
POOL = ROOT / "data/pool/fan_pool_18_35.parquet"
GROUPS = ROOT / "data/panel/groups"

BIG5 = ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]
FLAGS = ["f_kpop", "f_kculture", "f_idol", "f_oshi", "f_anime_game", "f_goods", "f_live", "f_video", "f_sns", "f_sing", "f_dance"]
# 여러 값을 고르는 조건 (고른 값 중 하나에 해당하면 통과)
IN_COLS = ["sex", "metro", "region", "marital_status", "education_level", "job_tier", "industry",
           "fan_segment"] + [f"{t}_label" for t in BIG5]
# '지출 보수형' 판정에 쓰는 가치관 태그 (f_saver 와 합쳐서 f_frugal)
FRUGAL_TAGS = ["節約意識が高い", "もったいない精神", "堅実な金銭感覚", "コスパ意識", "ブランドより実利",
               "効率やコストパフォーマンスを重視した消費志向", "コスパ・タイパを重視した合理的な価値観"]
SHOW = """uuid, last_name || ' ' || first_name as name, sex, age, region, metro, marital_status,
  education_level, occupation, job_tier, fan_segment, f_frugal, extraversion_label, aspect_list,
  hobbies_and_interests, persona, detailed_persona, finance_persona"""


def connect():
    """풀(2,993명)을 메모리에 올리고 화면용 파생 컬럼을 붙인다."""
    c = duckdb.connect()
    labels = ", ".join(f"json_extract_string({t}, '$.label') as {t}_label" for t in BIG5)
    c.execute(f"""
        create table pool as
        with t as (
          select *, {labels},
            regexp_extract(occupation, '^[^ ]+') as industry,
            regexp_extract_all(aspects, '''([^'']+)''', 1) as aspect_list
          from '{POOL.as_posix()}')
        select *, (f_saver or list_has_any(aspect_list, ?)) as f_frugal from t""", [FRUGAL_TAGS])
    return c


def where(f):
    """조건 dict → (SQL where 절, 파라미터). 값은 전부 ? 로 넘기고 컬럼명은 화이트리스트만 쓴다."""
    conds, params = ["true"], []
    for col in IN_COLS:
        if f.get(col):
            conds.append(f"{col} in ({','.join('?' * len(f[col]))})")
            params += list(f[col])
    lo, hi = f.get("age", [18, 35])
    conds.append("age between ? and ?")
    params += [lo, hi]
    for flag in f.get("flags", []):
        if flag not in FLAGS:
            raise ValueError(f"알 수 없는 덕질 표시: {flag}")
        conds.append(flag)
    if f.get("aspects_any"):
        conds.append("list_has_any(aspect_list, ?)")
        params.append(list(f["aspects_any"]))
    if f.get("frugal") == "only":
        conds.append("f_frugal")
    elif f.get("frugal") == "exclude":
        conds.append("not f_frugal")
    if f.get("exclude_age_mismatch", True):
        conds.append("not f_age_mismatch")
    return " and ".join(conds), params


def count(c, f):
    w, p = where(f)
    return c.execute(f"select count(*) from pool where {w}", p).fetchall()[0][0]


def dist(c, f, col):
    """조건에 맞는 사람들의 col 값별 인원수 [(값, 인원)]"""
    assert col in IN_COLS + ["age_band"], col
    w, p = where(f)
    return c.execute(f"select {col}, count(*) n from pool where {w} group by 1 order by 1", p).fetchall()


def options(c, col):
    """필터 선택지: 풀 전체에서 인원 많은 순"""
    assert col in IN_COLS, col
    return [r[0] for r in c.execute(f"select {col} from pool group by 1 order by count(*) desc, 1").fetchall()]


def aspect_options(c):
    return c.execute("select a, count(*) n from (select unnest(aspect_list) a from pool) group by 1 order by n desc").fetchall()


def _rows(cur):
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def draw(c, f, n, seed=1):
    """조건에 맞는 사람 중 n명을 무작위로 뽑는다. 같은 조건·시드면 항상 같은 사람이 나온다."""
    w, p = where(f)
    return _rows(c.execute(
        f"select {SHOW} from pool where {w} order by md5(uuid || cast(? as varchar)) limit ?", p + [seed, n]))


def members(c, uuids):
    return _rows(c.execute(f"select {SHOW} from pool where uuid in (select unnest(?)) order by name", [list(uuids)]))


def save_group(name, f, seed, people):
    """뽑힌 그룹을 data/panel/groups/<이름>.json 으로 저장. 같은 이름이 있으면 덮어쓰지 않는다."""
    safe = re.sub(r'[\\/:*?"<>|\s]+', "_", name).strip("_.")
    if not safe:
        raise ValueError("그룹 이름을 입력해 주세요.")
    if not people:
        raise ValueError("뽑힌 사람이 없습니다.")
    GROUPS.mkdir(parents=True, exist_ok=True)
    path = GROUPS / f"{safe}.json"
    if path.exists():
        raise FileExistsError(f"'{safe}' 이름의 그룹이 이미 있습니다. 다른 이름을 써 주세요.")
    data = {
        "name": safe,
        "created": datetime.datetime.now().isoformat(timespec="seconds"),
        "pool": POOL.name,
        "filter": f,
        "seed": seed,
        "n": len(people),
        "uuids": [p["uuid"] for p in people],
        "members": [{k: p[k] for k in ("uuid", "name", "sex", "age", "region", "occupation", "fan_segment", "f_frugal")}
                    for p in people],
    }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def list_groups():
    if not GROUPS.exists():
        return []
    groups = [json.loads(p.read_text(encoding="utf-8")) for p in GROUPS.glob("*.json")]
    return sorted(groups, key=lambda g: g["created"], reverse=True)


if __name__ == "__main__":
    # 자체 점검: 이 중 하나라도 깨지면 좁히기 로직이 틀린 것이다.
    import tempfile

    sys.stdout.reconfigure(encoding="utf-8")
    c = connect()
    assert count(c, {"exclude_age_mismatch": False}) == 2993
    assert count(c, {}) == 2993 - 11  # 나이 모순 11명 기본 제외
    women = {"sex": ["女"], "exclude_age_mismatch": False}
    assert count(c, women) == 1523
    assert sum(n for _, n in dist(c, women, "fan_segment")) == 1523
    f = {"sex": ["女"], "age": [20, 24], "metro": ["수도권"], "flags": ["f_kpop"]}
    got = draw(c, f, 5, seed=7)
    assert got == draw(c, f, 5, seed=7), "같은 시드인데 결과가 다름"
    assert len(got) == min(5, count(c, f))
    assert all(p["sex"] == "女" and 20 <= p["age"] <= 24 and p["metro"] == "수도권" for p in got)
    assert count(c, {"frugal": "only"}) + count(c, {"frugal": "exclude"}) == count(c, {})
    assert count(c, {"aspects_any": ["親との同居"]}) > 0
    try:
        where({"flags": ["age; drop table pool"]})
        raise AssertionError("화이트리스트 밖 컬럼이 통과함")
    except ValueError:
        pass
    with tempfile.TemporaryDirectory() as d:
        GROUPS = Path(d)
        path = save_group("점검 그룹/1", f, 7, got)
        assert list_groups()[0]["uuids"] == [p["uuid"] for p in got]
        assert [p["uuid"] for p in members(c, list_groups()[0]["uuids"])] == sorted(
            [p["uuid"] for p in got], key=lambda u: next(p["name"] for p in got if p["uuid"] == u))
        try:
            save_group("점검 그룹/1", f, 7, got)
            raise AssertionError("같은 이름 덮어쓰기가 막히지 않음")
        except FileExistsError:
            pass
    print("자체 점검 통과 — 예:", [(p["name"], p["age"], p["region"]) for p in got])
