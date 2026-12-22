"""Nemotron 100만 명 중 18~35세 '아이돌·K-POP·최애 활동(推し活)' 언급자만 뽑아 data/pool/ 에 저장한다 (LLM 호출 없음).
실행: uv run --with duckdb python scripts/00_extract_fan_pool.py
"""
import sys
import duckdb

sys.stdout.reconfigure(encoding="utf-8")
SRC = "nemotron-personas-finance-dataset-ja_jp_v1.0.0/ja_JP.parquet"
OUT = "data/pool/fan_pool_18_35"

c = duckdb.connect()
# 덕질 근거는 '취미'·'취미 목록'·'가치관 태그(推し活)'·'예술 취향 서술'에서만 찾는다.
# 다른 서술문까지 뒤지면 "〜を推し、"(밀다·권하다) 같은 동사나 "即興ゲーム"가 덕질로 잘못 잡힌다 (2026-12-21 수정).
OSHI = "推し(活|アイドル|メン|グッズ|キャラ|ライブ|曲|事|ごと|の|が|を|に|は|と)"
# '라이브'는 공연에 가는 것만 센다. 방송·영상 시청, 본인의 라이브 방송·라이브 페인팅, 만담 라이브, 푸드 페스는 뺀다 (2026-12-22 수정:
# K-POP 묶음의 라이브 언급 20명이 실제로는 스트리밍·만담이었다). DuckDB 정규식은 앞뒤 조건을 못 써서 먼저 지우고 찾는다.
NOT_LIVE = ("ドライブ|ライブラリ|オンラインライブ|(お笑い|漫才|コメディ|落語)の?ライブ|"
            "インスタライブ|ライブ(配信|映像|動画|ストリーミング|視聴|放送|中継|カメラ|コマース|ペイン|パフォーマンス|ビジュアル|感)|カフェス|(フード|アート|グルメ|ビール)フェス")
# '라이브 감상(鑑賞·観賞)'은 현장인지 화면인지 알 수 없다. 영상·방송 시청도 적은 사람이 이 말만 적었으면 화면으로 본 것으로 친다
# (2026-12-22 수정: 실제 대화에서 '공연에 감' 표시가 붙은 사람이 "공연장에 간 적이 없다"고 답했다).
LIVE_WATCH = "ライブ(の)?(鑑賞|観賞)"
FAN = "(アイドル|推し|ファン|K[-‐‑‒–—―－]?POP)"  # 영상·SNS 가 덕질 이야기인지 보려고 가까이에 이 말이 있는지 확인한다
c.sql(f"""
create table pool as
with base as (
  select *,
    hobbies_and_interests || ' ' || hobbies_and_interests_list as _h,
    hobbies_and_interests || ' ' || hobbies_and_interests_list || ' ' || arts_persona as _e
  from '{SRC}' where age between 18 and 35
), flagged as (
  select *,
    contains(_e, 'K-POP')                                          as f_kpop,
    regexp_matches(_e, '韓国|韓流')                                  as f_kculture,
    regexp_matches(_e, 'アイドル|握手会|ファンミ|チェキ|ペンライト')     as f_idol,
    (regexp_matches(_e, '{OSHI}') or contains(aspects, '推し活'))    as f_oshi,
    regexp_matches(_h, 'アニメ|声優|漫画|マンガ|ゲーム|VTuber')        as f_anime_game,
    regexp_matches(_e, 'グッズ|ぬい')                                 as f_goods,
    regexp_matches(regexp_replace(_e, '{NOT_LIVE}', '', 'g'), 'ライブ|コンサート|フェス') as f_live,
    regexp_matches(regexp_replace(_e, '{NOT_LIVE}|{LIVE_WATCH}', '', 'g'), 'ライブ|コンサート|フェス') as _live_sure,
    regexp_matches(_e, 'ライブ(配信|映像|動画|ストリーミング|視聴|ビューイング)|オンラインライブ|{FAN}[^。]{{0,14}}(動画|映像|配信|MV)') as f_video,
    regexp_matches(_e, '{FAN}[^。]{{0,14}}SNS|SNS[^。]{{0,14}}{FAN}')   as f_sns,
    regexp_matches(_h, 'カラオケ')                                     as f_sing,
    contains(_h, 'ダンス')                                           as f_dance
  from base
)
select * exclude (_h, _e, _live_sure) replace (f_live and (_live_sure or not f_video) as f_live),
  case when f_kpop then 'A_K-POP'
       when f_idol then 'B_아이돌 덕질'
       else 'C_그 밖의 최애 활동' end as fan_segment,
  case when age < 20 then '18-19' when age < 25 then '20-24' when age < 30 then '25-29' else '30-35' end as age_band,
  case when region in ('東京都','神奈川県','埼玉県','千葉県') then '수도권'
       when region in ('大阪府','京都府','兵庫県','奈良県') then '간사이'
       when region in ('愛知県','福岡県') then '나고야·후쿠오카' else '지방' end as metro,
  case when occupation = '学生' then '학생' when occupation like '%公務員%' then '공무원'
       when occupation like '%大手%' then '대기업' when occupation like '%中堅%' then '중견'
       when occupation like '%中小%' then '중소' else '기타(농림어업 등)' end as job_tier,
  regexp_matches(finance_persona, '節約|倹約|堅実|貯金|貯蓄') as f_saver,
  -- 서술문 속 나이대가 실제 나이와 다른 레코드 (모순 검수용)
  regexp_matches(persona, '[4-9]0代') or (age < 30 and contains(persona, '30代')) as f_age_mismatch
from flagged
where f_kpop or f_idol or f_oshi   -- 한국어 학습·한국 요리만 언급한 사람은 덕질 풀에 넣지 않는다
""")

c.sql(f"copy pool to '{OUT}.parquet' (format parquet)")
# 엑셀에서 열어볼 수 있는 가벼운 목록 (긴 서술문 제외)
c.sql(f"""copy (select uuid, fan_segment, sex, age, age_band, region, metro, marital_status, education_level,
  occupation, job_tier, f_kpop, f_kculture, f_idol, f_oshi, f_anime_game, f_goods, f_live, f_video, f_sns, f_sing, f_dance, f_saver,
  f_age_mismatch, aspects, hobbies_and_interests, persona from pool order by fan_segment, sex, age)
  to '{OUT}_list.csv' (header, delimiter ',')""")

# 엑셀이 한글·일본어를 깨뜨리지 않도록 BOM 을 붙인다
with open(f"{OUT}_list.csv", "rb") as f:
    body = f.read()
with open(f"{OUT}_list.csv", "wb") as f:
    f.write(b"\xef\xbb\xbf" + body)

n = c.sql("select count(*) from pool").fetchall()[0][0]
assert 2000 < n < 10000, f"풀 크기가 예상 범위를 벗어남: {n}"
assert c.sql("select count(*) from pool where age < 18 or age > 35").fetchall()[0][0] == 0
print("총", n, "명")
for title, q in {
    "세그먼트 × 성별": "select fan_segment, sex, count(*) from pool group by all order by all",
    "여성: 세그먼트 × 나이대": "select fan_segment, age_band, count(*) from pool where sex='女' group by all order by all",
    "지역": "select metro, count(*) from pool group by all order by 2 desc",
    "직업 규모": "select job_tier, count(*) from pool group by all order by 2 desc",
    "절약형 / 나이 모순": "select count(*) filter (where f_saver), count(*) filter (where f_age_mismatch) from pool",
}.items():
    print(f"\n[{title}]")
    for r in c.sql(q).fetchall():
        print("  ", *r)
