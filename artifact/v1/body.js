// 구버전(v1)의 화면 뼈대. 2026-12-22 까지 쓰던 index.html 을 그대로 옮긴 것이다. index.html 이 주소 끝의 #v1 을 보고 부른다.
// 구버전은 보기용으로 얼려 둔다: 새 기능을 넣지 않는다. 기록은 저장소의 v1_ 묶음에 따로 남긴다.
document.title = "TWS 일본 팬 패널 v1 (구버전)";
{ // 디자인 파일이 오기 전의 꾸밈 없는 화면이 잠깐 보이지 않게, 다 온 뒤에 드러낸다 (가리는 것은 index.html)
  const css = document.querySelector('link[href="style.css"]');
  css.onload = css.onerror = () => { document.body.style.visibility = ""; };
  css.href = "v1/style.css";
}
document.body.innerHTML = `
<claude-header class="top">
  <div class="brand">
    <span class="brand-name">TWS 일본 팬 패널 v1</span>
  </div>
  <nav class="tabs" role="tablist" aria-label="단계">
    <button type="button" role="tab" id="tab-panel" aria-selected="true" aria-controls="view-panel">패널 꾸리기</button>
    <button type="button" role="tab" id="tab-persona" aria-selected="false" aria-controls="view-persona">페르소나</button>
    <button type="button" role="tab" id="tab-cards" aria-selected="false" aria-controls="view-cards">자극물 카드</button>
    <button type="button" role="tab" id="tab-interview" aria-selected="false" aria-controls="view-interview">1:1 인터뷰</button>
    <button type="button" role="tab" id="tab-fgd" aria-selected="false" aria-controls="view-fgd">FGD</button>
  </nav>
  <div class="top-tools">
    <a class="btn small" href="https://claude.ai/artifact/S7VZRfhtzBMiPFbAqypB9i">새 버전(v2) 열기</a>
    <button type="button" id="settings-open" class="btn small">설정</button>
    <button type="button" id="tour-open" class="btn small">사용법 안내</button>
  </div>
</claude-header>

<div class="shell" id="view-panel" role="tabpanel" aria-labelledby="tab-panel">
  <aside class="panel" aria-label="컨트롤패널">
    <div class="panel-head">
      <h2>컨트롤패널</h2>
      <button type="button" id="reset" class="btn ghost">조건 초기화</button>
    </div>
    <p class="hint">비워 둔 항목은 전체로 봅니다. 값 옆의 숫자는 다른 조건과 상관없이 전체 풀에서 그 값에 해당하는 사람 수입니다.</p>
    <div id="controls"></div>
  </aside>

  <main>
    <p id="loading" class="notice" role="status">팬 풀을 불러오는 중입니다.</p>

    <section id="summary" class="summary" hidden>
      <div class="count">
        <div class="count-num"><span id="n-match">0</span><span class="unit">명</span></div>
        <div class="count-of">조건에 맞는 사람 · 전체 <span id="n-total">0</span>명 중</div>
      </div>
      <dl class="substats">
        <div><dt>그중 여성</dt><dd id="n-women">0</dd></div>
        <div><dt>그중 지출 보수형</dt><dd id="n-frugal">0</dd></div>
      </dl>
      <p id="active" class="active"></p>
    </section>

    <section id="dist-wrap" hidden>
      <h2 class="sr-only">조건에 맞는 사람의 분포</h2>
      <div id="dist" class="dist"></div>
    </section>

    <section id="draw" class="block" hidden>
      <div class="block-head">
        <h2>뽑기</h2>
        <p class="hint">1:1은 1명, FGD는 4~8명. 같은 조건과 같은 번호는 항상 같은 사람을 뽑습니다. 이름을 누르면 그 사람의 페르소나를 봅니다.</p>
      </div>
      <div class="draw-controls">
        <label class="field" for="size">인원
          <input type="number" id="size" min="1" max="50" step="1" inputmode="numeric">
        </label>
        <label class="field" for="seed">뽑기 번호
          <input type="number" id="seed" min="1" max="9999" step="1" inputmode="numeric">
        </label>
        <button type="button" id="reroll" class="btn">다른 사람으로 다시 뽑기</button>
      </div>
      <p id="draw-note" class="note" role="status"></p>
      <div class="table-wrap">
        <table id="roster">
          <thead><tr>
            <th scope="col">좌석</th><th scope="col">이름</th><th scope="col">성별</th><th scope="col" class="num">나이</th>
            <th scope="col">지역</th><th scope="col">직업</th><th scope="col">규모</th><th scope="col">덕질 묶음</th>
            <th scope="col">지출</th><th scope="col">외향성</th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>

    <section id="groups" class="block" hidden>
      <div class="block-head">
        <h2>그룹 저장</h2>
        <p class="hint">지금 뽑힌 명단과 조건을 이름을 붙여 저장합니다.</p>
      </div>
      <div class="draw-controls">
        <label class="field grow" for="group-name">그룹 이름
          <input type="text" id="group-name" maxlength="60" placeholder="예: 수도권 20대 여성 K-POP 6명" autocomplete="off">
        </label>
        <button type="button" id="save" class="btn primary" disabled>이 그룹 저장</button>
      </div>
      <p id="save-note" class="note" role="status">저장소에 연결하는 중입니다.</p>
      <ul id="group-list" class="group-list"></ul>
    </section>

    <p class="foot">좁히기와 뽑기는 AI를 부르지 않습니다. 번역·1:1·FGD만 Claude를 부르며, 화면을 연 사람의 Claude 사용량을 씁니다. 명단의 일본어는 원본 데이터 그대로입니다.</p>
  </main>
</div>

<div class="shell" id="view-persona" role="tabpanel" aria-labelledby="tab-persona" hidden>
  <aside class="panel" aria-label="사람 고르기">
    <div class="panel-head"><h2>누구를 볼까요</h2></div>
    <label class="field" for="pv-source">명단
      <select id="pv-source"></select>
    </label>
    <div id="pv-people" class="picks"></div>
  </aside>
  <main>
    <p id="pv-empty" class="notice">볼 사람이 없습니다. '패널 꾸리기'에서 사람을 뽑거나 그룹을 저장하세요.</p>
    <article id="detail" class="detail" aria-live="polite"></article>
    <p class="foot">원본 데이터에 적힌 내용 그대로입니다. 성격은 원본의 5단계 수준(매우 낮음~매우 높음)을 오각형으로 그린 것이고, 진행 요령만 그 수준에 맞춰 붙인 일반적인 면접 요령입니다. 특정 그룹에 대한 태도와 덕질 예산은 정성조사 자료를 결합한 뒤에 붙습니다.</p>
  </main>
</div>

<div class="shell" id="view-cards" role="tabpanel" aria-labelledby="tab-cards" hidden>
  <aside class="panel" aria-label="카드 목록">
    <div class="panel-head"><h2>자극물 카드</h2><button type="button" id="cd-new" class="btn ghost">새 카드</button></div>
    <p class="hint">인터뷰·FGD 중에 참가자에게 보여 줄 자료입니다. 한 장에 한 가지만 담으세요.</p>
    <ul id="cd-list" class="picks"></ul>
  </aside>
  <main>
    <section class="detail card-form">
      <h2 id="cd-heading">새 카드</h2>
      <label class="field" for="cd-title">제목
        <input type="text" id="cd-title" maxlength="80" autocomplete="off" placeholder="예: 그룹 한 줄 소개">
      </label>
      <label class="field" for="cd-body">내용
        <textarea id="cd-body" rows="8" maxlength="2000" placeholder="참가자가 읽게 될 글입니다."></textarea>
      </label>
      <p class="hint">한국어로 써도 됩니다(참가자는 일본어로 본 것으로 받아들입니다). '화제의', '완성도 높은' 같은 평가하는 말 없이 사실만 적으면 반응이 덜 끌려갑니다. 영상과 노래는 볼 수도 들을 수도 없으니 장면과 가사를 글로 풀어 적어 주세요.</p>
      <div class="field">
        <label for="cd-file">이미지 (선택)</label>
        <input type="file" id="cd-file" accept="image/jpeg,image/png,image/webp,image/gif">
        <div id="cd-preview" class="card-preview"></div>
        <button type="button" id="cd-noimg" class="btn small" hidden>이미지 빼기</button>
        <span id="cd-imgnote" class="hint"></span>
      </div>
      <label class="field" for="cd-known">이 내용을 이미 아는 사람
        <select id="cd-known"></select>
      </label>
      <p class="hint">'아무도 모름'이면 대화 중에 보여 줬을 때만 압니다. 단계를 정하면 인지 단계가 그 이상인 사람은 대화 전부터 이 내용을 아는 상태로 답합니다.</p>
      <div class="composer-actions">
        <button type="button" id="cd-save" class="btn primary">저장</button>
        <button type="button" id="cd-delete" class="btn" hidden>삭제</button>
      </div>
      <p id="cd-note" class="note" role="status"></p>
    </section>
    <p class="foot">카드는 AI를 부르지 않고 저장됩니다. 보여 준 카드는 그 인터뷰·FGD 기록에 그대로 남고, 그 뒤의 모든 질문에 다시 실려 가므로 참가자는 대화가 끝날 때까지 기억합니다. 카드를 지워도 이미 보여 준 기록은 남습니다.</p>
  </main>
</div>

<div class="shell" id="view-interview" role="tabpanel" aria-labelledby="tab-interview" hidden>
  <aside class="panel" aria-label="인터뷰 대상">
    <div class="panel-head"><h2>누구와 이야기할까요</h2></div>
    <label class="field" for="iv-source">명단
      <select id="iv-source"></select>
    </label>
    <div id="iv-people" class="picks"></div>
    <h3 class="side-h">이전 인터뷰</h3>
    <ul id="iv-sessions" class="picks"></ul>
  </aside>
  <main>
    <p id="iv-empty" class="notice">왼쪽에서 인터뷰할 사람을 고르세요.</p>
    <section id="iv-room" class="room" hidden>
      <div id="iv-head" class="detail-head"></div>
      <div id="iv-aware" class="aware-row"></div>
      <label class="check"><input type="checkbox" id="iv-ko" checked> 한국어 번역 보기</label>
      <div id="iv-log" class="log"></div>
      <div class="composer">
        <div class="card-pick">
          <label class="sr-only" for="iv-card">보여 줄 카드</label>
          <select id="iv-card"></select>
          <button type="button" id="iv-show" class="btn">카드 보여 주기 (호출 없음)</button>
        </div>
        <label class="sr-only" for="iv-input">질문</label>
        <textarea id="iv-input" rows="3" placeholder="한국어로 질문해도 됩니다. Ctrl+Enter 로 보냅니다."></textarea>
        <div class="composer-actions">
          <button type="button" id="iv-send" class="btn primary">질문 보내기 (호출 1건)</button>
          <button type="button" id="iv-insight" class="btn">인사이트 정리 (호출 1건)</button>
          <button type="button" id="iv-docx" class="btn" hidden>Word 문서로 내려받기</button>
          <button type="button" id="iv-stop" class="btn" hidden>멈추기</button>
        </div>
      </div>
      <p id="iv-note" class="note" role="status"></p>
    </section>
    <p class="foot">이 사람은 원본 데이터에 적힌 덕질·취미·생활만으로 답합니다. 원본에 그룹 이름이 없어서, 누구를 좋아하는지 물으면 이름은 밝히지 않고 즐기는 방식을 답합니다. 특정 그룹(TWS 등)에 대한 태도와 덕질 예산은 아직 없으며, 정성조사 자료를 결합하면 붙습니다. 반응은 반발 논리와 말투를 살피는 용도이고 구매율 같은 수치의 근거가 아닙니다.</p>
  </main>
</div>

<div class="shell" id="view-fgd" role="tabpanel" aria-labelledby="tab-fgd" hidden>
  <aside class="panel" aria-label="FGD 준비">
    <div class="panel-head"><h2>FGD 준비</h2></div>
    <p id="fg-form-note" class="hint" hidden>아래는 새 FGD를 위한 설정입니다. 고쳐도 지금 열린 좌담회의 참가자와 주제는 바뀌지 않습니다.</p>
    <label class="field" for="fg-source">참가자 명단 (4~8명)
      <select id="fg-source"></select>
    </label>
    <div id="fg-members" class="fg-pick"></div>
    <p class="hint">좌담회에서 뺄 사람은 체크를 푸세요.</p>
    <label class="field" for="fg-topic">주제
      <input type="text" id="fg-topic" maxlength="200" placeholder="예: 좋아하는 그룹의 팬미팅" autocomplete="off">
    </label>
    <label class="field" for="fg-guide">진행 가이드 (질문을 한 줄에 하나씩)
      <textarea id="fg-guide" rows="6" maxlength="3000" placeholder="예: 최근 1년 사이에 다녀온 공연이나 팬미팅이 있나요&#10;비워 두면 AI 사회자가 주제에 대해 열린 질문을 합니다."></textarea>
    </label>
    <label class="check"><input type="checkbox" id="fg-ai" checked> AI 사회자가 진행 (끄면 내가 직접 질문)</label>
    <p class="hint">주제와 질문에 조사 목적이나 기대하는 결론은 쓰지 마세요. 참가자가 그쪽으로 끌려갑니다.</p>
    <button type="button" id="fg-start" class="btn primary">FGD 시작</button>
    <p id="fg-start-note" class="note" role="status"></p>
    <h3 class="side-h">이전 FGD</h3>
    <ul id="fg-sessions" class="picks"></ul>
  </aside>
  <main>
    <p id="fg-empty" class="notice">왼쪽에서 명단과 주제를 정하고 시작하세요. 시작하면 참가자마다 다른 사람 의견을 보지 않은 첫 반응 메모부터 받습니다.</p>
    <section id="fg-room" class="room" hidden>
      <div id="fg-head" class="detail-head"></div>
      <label class="check"><input type="checkbox" id="fg-ko" checked> 한국어 번역 보기</label>
      <div id="fg-log" class="log"></div>
      <div class="composer">
        <div class="card-pick">
          <label class="sr-only" for="fg-card">보여 줄 카드</label>
          <select id="fg-card"></select>
          <button type="button" id="fg-show" class="btn">카드 보여 주기 (호출 없음)</button>
        </div>
        <label class="sr-only" for="fg-input">이번 라운드 질문</label>
        <textarea id="fg-input" rows="2"></textarea>
        <div class="composer-actions">
          <button type="button" id="fg-next" class="btn primary">다음 라운드</button>
          <button type="button" id="fg-summary" class="btn">인사이트 정리 (호출 1건)</button>
          <button type="button" id="fg-docx" class="btn" hidden>Word 문서로 내려받기</button>
          <button type="button" id="fg-stop" class="btn" hidden>멈추기</button>
        </div>
      </div>
      <p id="fg-note" class="note" role="status"></p>
    </section>
    <p class="foot">참가자 한 명이 한 번의 호출입니다. 참가자는 원본 데이터에 적힌 덕질·취미·생활만으로 답하며, 특정 그룹에 대한 태도는 정성조사 자료를 결합한 뒤에 붙습니다. 반응은 반발 논리와 말투를 살피는 용도이고 구매율 같은 수치의 근거가 아닙니다.</p>
  </main>
</div>

<dialog id="settings" aria-labelledby="set-title">
  <div class="set-top">
    <div>
      <h2 id="set-title">설정 · 지금 쓰는 지침</h2>
      <p class="hint">페르소나와 AI 사회자에게 실제로 전달되는 지침입니다. 여기서는 보기만 할 수 있습니다.</p>
    </div>
    <button type="button" id="set-lang" class="btn small"></button>
    <button type="button" id="set-close" class="btn small">닫기</button>
  </div>
  <div id="set-body"></div>
</dialog>
`;
