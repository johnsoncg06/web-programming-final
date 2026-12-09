// 痤瘡追蹤手帳 — 純前端版（hash 路由的單頁應用）
(function () {
  'use strict';

  const app = document.getElementById('app');
  const S = window.Store;
  const AREAS = window.PHOTO_AREAS;

  // ---------- 小工具 ----------
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function toast(msg, isError) {
    const el = document.createElement('div');
    el.className = 'toast-msg' + (isError ? ' error' : '');
    el.textContent = msg;
    document.getElementById('toast-area').appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
  function go(hash) { location.hash = hash; }
  function plan() {
    const st = S.load();
    return st.profile ? window.PLANS[st.profile.code] : null;
  }
  // 照片 blob → 暫時網址；換頁時統一釋放
  let objectUrls = [];
  function photoURL(p) {
    const u = URL.createObjectURL(p.blob);
    objectUrls.push(u);
    return u;
  }
  function photoCard(p, extra) {
    return `
      <div class="col-6 col-md-3 mb-3">
        <img src="${photoURL(p)}" class="photo-thumb" alt="${esc(AREAS[p.area])}">
        <div class="small mt-1">${esc(p.date)} · ${esc(AREAS[p.area])}</div>
        ${p.note ? `<div class="small text-muted">${esc(p.note)}</div>` : ''}
        ${extra || ''}
      </div>`;
  }

  // ---------- 導覽列 ----------
  const NAV = [
    ['#/today', '📝', '今日'],
    ['#/learn', '📚', '衛教'],
    ['#/summary', '📊', '摘要'],
    ['#/compare', '🔍', '對比'],
    ['#/settings', '⚙️', '設定'],
  ];
  const DOCTOR_NAV = [
    ['#/doctor', '👩‍⚕️', '病人清單'],
    ['#/doctor/logout', '🚪', '登出'],
  ];
  function renderNav() {
    const raw = location.hash.replace(/^#\//, '');
    if (raw.startsWith('doctor') && S.doctorSession()) {
      const items = DOCTOR_NAV;
      document.getElementById('top-links').innerHTML = items.map(([h, , t]) =>
        `<a class="nav-link" href="${h}">${t}</a>`).join('');
      const bottom = document.getElementById('bottom-nav');
      bottom.style.display = '';
      bottom.innerHTML = items.map(([h, i, t]) =>
        `<a href="${h}" class="${h === '#/doctor' ? 'active' : ''}"><span class="icon">${i}</span>${t}</a>`).join('');
      return;
    }
    const joined = !!S.load().profile;
    const cur = '#/' + (raw.split('/')[0] || '');
    document.getElementById('top-links').innerHTML = joined
      ? NAV.map(([h, , t]) => `<a class="nav-link ${cur === h ? 'active' : ''}" href="${h}">${t}</a>`).join('')
      : '';
    const bottom = document.getElementById('bottom-nav');
    bottom.style.display = joined ? '' : 'none';
    bottom.innerHTML = NAV.map(([h, i, t]) =>
      `<a href="${h}" class="${cur === h ? 'active' : ''}"><span class="icon">${i}</span>${t}</a>`).join('');
  }

  // ---------- 加入計畫 ----------
  function viewJoin() {
    app.innerHTML = `
      <div class="row justify-content-center"><div class="col-md-6">
        <div class="card p-4">
          <h2 class="text-center mb-2">🌿 加入照護計畫</h2>
          <p class="text-center text-muted mb-4">輸入醫師提供的計畫代碼，幫自己取個暱稱就能開始。</p>
          <form id="join-form" novalidate>
            <div class="mb-3">
              <label class="form-label" for="code">計畫代碼</label>
              <input class="form-control" id="code" placeholder="請輸入醫師提供的代碼" autocomplete="off" autocapitalize="characters" required>
              <div class="form-text">展示用代碼：<a href="#" id="fill-code">ACNE01</a>（點一下自動填入）</div>
            </div>
            <div class="mb-3">
              <label class="form-label" for="nickname">暱稱</label>
              <input class="form-control" id="nickname" maxlength="50" placeholder="幫自己取個暱稱（不需要真名）" required>
            </div>
            <div class="text-danger small mb-2" id="join-error"></div>
            <button class="btn btn-brand w-100">加入計畫</button>
          </form>
          <hr>
          <button class="btn btn-outline-secondary w-100" id="demo-btn">載入 14 天示範資料</button>
          <p class="small text-muted mt-3 mb-2">🔒 所有紀錄與照片只存在這個瀏覽器裡，不會上傳到任何伺服器。</p>
          <p class="text-center mb-0"><a href="#/doctor/login">👩‍⚕️ 醫師登入</a></p>
        </div>
      </div></div>`;

    document.getElementById('join-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const code = document.getElementById('code').value.trim().toUpperCase();
      const nickname = document.getElementById('nickname').value.trim();
      const err = document.getElementById('join-error');
      if (!window.PLANS[code]) { err.textContent = '找不到這個計畫代碼，請確認後再試。'; return; }
      if (!nickname) { err.textContent = '請輸入暱稱。'; return; }
      const st = S.load();
      st.profile = { code, nickname, joinedAt: S.today() };
      S.save(st);
      toast(`歡迎加入「${window.PLANS[code].name}」！`);
      go('#/today');
    });
    document.getElementById('fill-code').addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('code').value = 'ACNE01';
      document.getElementById('nickname').focus();
    });
    document.getElementById('demo-btn').addEventListener('click', () => {
      S.loadDemo(window.PLANS.ACNE01);
      toast('已載入示範資料');
      go('#/today');
    });
  }

  // ---------- 今日頁 ----------
  async function viewToday() {
    const p = plan();
    const st = S.load();
    const d = S.today();
    const checks = st.checkins[d] || {};
    const tracks = st.tracks[d] || {};
    const photos = (await S.allPhotos()).filter((x) => x.date === d);

    app.innerHTML = `
      <h4 class="mb-1">嗨，${esc(st.profile.nickname)} 👋</h4>
      <p class="text-muted">${esc(d)} · ${esc(p.name)}</p>

      <div class="card p-3 mb-3">
        <h5>✅ 每日任務</h5>
        <p class="small text-muted mb-2">點一下就會自動儲存</p>
        ${p.tasks.map((t) => `
          <label class="task-row ${checks[t.id] ? 'done' : ''}">
            <input type="checkbox" class="form-check-input m-0 task-check" data-id="${t.id}" ${checks[t.id] ? 'checked' : ''}>
            <span><strong>${esc(t.name)}</strong><br><small class="text-muted">${esc(t.description)}</small></span>
          </label>`).join('')}
      </div>

      <div class="card p-3 mb-3">
        <h5>📒 每日紀錄</h5>
        <form id="track-form">
          ${p.trackItems.map((it) => it.type === 'check' ? `
            <div class="form-check mb-3">
              <input class="form-check-input" type="checkbox" id="${it.id}" ${tracks[it.id] === '是' ? 'checked' : ''}>
              <label class="form-check-label" for="${it.id}">${esc(it.name)}</label>
            </div>` : `
            <div class="mb-3">
              <label class="form-label" for="${it.id}">${esc(it.name)}</label>
              <input class="form-control" id="${it.id}" value="${esc(tracks[it.id] || '')}" placeholder="${esc(it.placeholder || '請填寫...')}">
            </div>`).join('')}
          <button class="btn btn-brand w-100">儲存紀錄</button>
        </form>
      </div>

      <div class="card p-3 mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h5 class="mb-0">📷 今日照片</h5>
          <a class="btn btn-sm btn-brand" href="#/photo">上傳照片</a>
        </div>
        ${photos.length ? `<div class="row">${photos.map((x) => photoCard(x)).join('')}</div>`
          : '<p class="text-muted mb-0">今天還沒有照片。</p>'}
      </div>`;

    app.querySelectorAll('.task-check').forEach((box) => {
      box.addEventListener('change', () => {
        const s = S.load();
        s.checkins[d] = s.checkins[d] || {};
        p.tasks.forEach((t) => { if (s.checkins[d][t.id] === undefined) s.checkins[d][t.id] = false; });
        s.checkins[d][box.dataset.id] = box.checked;
        S.save(s);
        box.closest('.task-row').classList.toggle('done', box.checked);
        toast('打卡已更新！');
      });
    });

    document.getElementById('track-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const s = S.load();
      const entry = {};
      p.trackItems.forEach((it) => {
        const el = document.getElementById(it.id);
        const v = it.type === 'check' ? (el.checked ? '是' : '') : el.value.trim();
        if (v) entry[it.id] = v;        // 空白 = 清除這一項
      });
      if (Object.keys(entry).length) s.tracks[d] = entry; else delete s.tracks[d];
      S.save(s);
      toast('紀錄已儲存！');
    });
  }

  // ---------- 照片上傳 ----------
  async function viewPhoto() {
    const photos = await S.allPhotos();
    app.innerHTML = `
      <h4>📷 上傳照片</h4>
      <div class="card p-3 mb-3">
        <form id="photo-form">
          <div class="mb-3">
            <label class="form-label" for="p-date">日期</label>
            <input type="date" class="form-control" id="p-date" value="${S.today()}" max="${S.today()}" required>
          </div>
          <div class="mb-3">
            <label class="form-label" for="p-area">拍攝部位</label>
            <select class="form-select" id="p-area">
              ${Object.entries(AREAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
            </select>
          </div>
          <div class="mb-3">
            <label class="form-label" for="p-file">照片</label>
            <input type="file" class="form-control" id="p-file" accept="image/*" required>
            <div class="form-text">可直接拍照或從相簿選。存檔時會自動轉正並去除 EXIF（拍攝地點、時間、機型）。</div>
          </div>
          <div class="mb-3">
            <label class="form-label" for="p-note">備註</label>
            <textarea class="form-control" id="p-note" rows="2" placeholder="備註（選填）"></textarea>
          </div>
          <button class="btn btn-brand w-100" id="p-submit">上傳</button>
        </form>
      </div>
      <h5>最近照片</h5>
      ${photos.length ? `<div class="row">${photos.slice(0, 20).map((x) =>
        photoCard(x, `<button class="btn btn-link btn-sm text-danger p-0 del-photo" data-id="${x.id}">刪除</button>`)).join('')}</div>`
        : '<p class="text-muted">還沒有照片。</p>'}`;

    document.getElementById('photo-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = document.getElementById('p-file').files[0];
      if (!file) { toast('請先選擇照片', true); return; }
      const btn = document.getElementById('p-submit');
      btn.disabled = true;
      btn.textContent = '處理中…';
      try {
        const blob = await S.processImage(file);
        await S.addPhoto({
          id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
          date: document.getElementById('p-date').value || S.today(),
          area: document.getElementById('p-area').value,
          note: document.getElementById('p-note').value.trim(),
          createdAt: new Date().toISOString(),
          blob,
        });
        toast('照片上傳成功！');
        go('#/today');
      } catch (err) {
        toast('無法處理這張照片，請換一張再試。', true);
        btn.disabled = false;
        btn.textContent = '上傳';
      }
    });

    app.querySelectorAll('.del-photo').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('確定要刪除這張照片嗎？')) return;
      await S.deletePhoto(b.dataset.id);
      toast('已刪除');
      route();
    }));
  }

  // ---------- 衛教 ----------
  function viewLearnList() {
    const p = plan();
    const topics = [...new Set(p.contents.map((c) => c.topic))];
    app.innerHTML = `
      <h4>📚 衛教學習</h4>
      <p class="text-muted">選一個想先看的主題</p>
      <div class="list-group">
        ${topics.map((t) => `
          <a class="list-group-item list-group-item-action py-3" href="#/learn/${encodeURIComponent(t)}">
            ${esc(t)} <span class="badge bg-light text-dark float-end">${p.contents.filter((c) => c.topic === t).length} 篇</span>
          </a>`).join('')}
      </div>`;
  }

  function viewLearnDetail(topic) {
    const p = plan();
    const items = p.contents.filter((c) => c.topic === topic);
    if (!items.length) { toast('找不到這個主題的內容。', true); go('#/learn'); return; }
    app.innerHTML = `
      <a href="#/learn" class="small">← 主題列表</a>
      <h4 class="mt-2">${esc(topic)}</h4>
      ${items.map((c) => `
        <div class="card p-3 mb-3">
          <h5>${esc(c.title)}</h5>
          <p class="body-text">${esc(c.body)}</p>
          <p class="source mb-2">來源：${esc(c.source)}</p>
          ${c.questions.length ? `<a class="btn btn-outline-primary btn-sm" href="#/quiz/${c.id}">✏️ 做 Teach-back 題目</a>` : ''}
        </div>`).join('')}`;
  }

  function viewQuiz(contentId) {
    const p = plan();
    const c = p.contents.find((x) => x.id === contentId);
    if (!c) { go('#/learn'); return; }
    app.innerHTML = `
      <a href="#/learn/${encodeURIComponent(c.topic)}" class="small">← 回衛教內容</a>
      <h4 class="mt-2">✏️ Teach-back — ${esc(c.title)}</h4>
      <form id="quiz-form">
        ${c.questions.map((q, i) => `
          <div class="card p-3 mb-3" data-q="${q.id}">
            <h6>${i + 1}. ${esc(q.prompt)}</h6>
            ${Object.entries(q.options).map(([k, v]) => `
              <label class="option-label"><input type="radio" name="${q.id}" value="${k}">${k}. ${esc(v)}</label>`).join('')}
            <div class="result"></div>
          </div>`).join('')}
        <button class="btn btn-brand w-100" id="quiz-submit">送出答案</button>
      </form>`;

    document.getElementById('quiz-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const answers = {};
      for (const q of c.questions) {
        const sel = app.querySelector(`input[name="${q.id}"]:checked`);
        if (!sel || !(sel.value in q.options)) {
          toast('還有題目沒作答，請全部選完再送出。', true);
          return;
        }
        answers[q.id] = sel.value;
      }
      const s = S.load();
      let correct = 0;
      c.questions.forEach((q) => {
        const ok = answers[q.id] === q.answer;
        if (ok) correct++;
        s.quiz.push({ qid: q.id, selected: answers[q.id], correct: ok, at: new Date().toISOString() });
        const box = app.querySelector(`[data-q="${q.id}"]`);
        box.classList.add(ok ? 'border-success' : 'border-danger', 'border');
        box.querySelectorAll('input').forEach((x) => { x.disabled = true; });
        box.querySelector('.result').innerHTML = `
          <p class="mb-1">${ok ? '✅ 正確！' : `❌ 正確答案是 <strong>${q.answer}</strong>`}</p>
          <p class="text-muted mb-0">💡 ${esc(q.explanation)}</p>`;
      });
      S.save(s);
      toast(`答對 ${correct} / ${c.questions.length} 題！`);
      const btn = document.getElementById('quiz-submit');
      btn.outerHTML = `<a class="btn btn-outline-secondary w-100" href="#/learn/${encodeURIComponent(c.topic)}">← 回衛教內容</a>`;
    });
  }

  // ---------- 回診摘要 ----------
  function buildSummary(st, p) {
    const d = S.today();
    const dates = Object.keys(st.checkins).sort();
    const start = dates.length && dates[0] < st.profile.joinedAt ? dates[0] : st.profile.joinedAt;
    const trackedDays = Math.max(S.daysBetween(start, d) + 1, 1);
    let done = 0;
    let checkinDays = 0;
    dates.filter((x) => x >= start && x <= d).forEach((x) => {
      const n = p.tasks.filter((t) => st.checkins[x][t.id]).length;
      done += n;
      if (n > 0) checkinDays++;
    });
    const expected = p.tasks.length * trackedDays;
    // Teach-back：每題只算最近一次作答
    const latest = {};
    st.quiz.forEach((a) => { latest[a.qid] = a.correct; });
    const totalQuiz = Object.keys(latest).length;
    const correctQuiz = Object.values(latest).filter(Boolean).length;
    return {
      start, trackedDays, done, expected, checkinDays,
      completion: expected ? Math.round((done / expected) * 100) : 0,
      totalQuiz, correctQuiz,
      quizRate: totalQuiz ? Math.round((correctQuiz / totalQuiz) * 100) : 0,
    };
  }

  async function viewSummary() {
    const p = plan();
    const st = S.load();
    const sm = buildSummary(st, p);
    const photos = await S.allPhotos();
    // 最近 14 天每天完成幾項（簡易長條）
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const x = S.addDays(S.today(), -i);
      const n = p.tasks.filter((t) => (st.checkins[x] || {})[t.id]).length;
      days.push({ x, n });
    }
    app.innerHTML = `
      <h4>📊 回診摘要</h4>
      <div class="card p-3 mb-3">
        <h5 class="mb-1">${esc(p.name)}</h5>
        <p class="text-muted small">暱稱：${esc(st.profile.nickname)} · 開始追蹤：${esc(sm.start)} · 指定醫師：${esc(p.doctorName)}</p>
        <div class="row g-2">
          <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.completion}%</div><small>任務完成率<br>（${sm.done}/${sm.expected}）</small></div></div>
          <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.checkinDays}/${sm.trackedDays}</div><small>打卡天數 / 追蹤天數</small></div></div>
          <div class="col-6 col-md-3"><div class="stat"><div class="num">${photos.length}</div><small>照片數量</small></div></div>
          <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.quizRate}%</div><small>答題正確率<br>（每題最近一次，${sm.correctQuiz}/${sm.totalQuiz}）</small></div></div>
        </div>
      </div>

      <div class="card p-3 mb-3">
        <h5>近 14 天任務完成數</h5>
        <div class="d-flex align-items-end gap-1" style="height:110px" role="img" aria-label="近 14 天每日完成任務數">
          ${days.map(({ x, n }) => `
            <div class="flex-fill text-center" title="${x}：${n}/${p.tasks.length}">
              <div style="height:${Math.max((n / p.tasks.length) * 90, 2)}px;background:${n ? 'var(--brand)' : '#ddd'};border-radius:4px 4px 0 0"></div>
              <div style="font-size:10px;color:#888">${x.slice(8)}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="card p-3 mb-3">
        <h5>📷 照片時間軸</h5>
        ${photos.length ? `<div class="row">${photos.slice(0, 12).map((x) => photoCard(x)).join('')}</div>`
          : '<p class="text-muted mb-0">還沒有照片。</p>'}
      </div>
      <p class="small text-muted">回診時可直接把這頁給醫師看，或到「設定」匯出備份檔。</p>`;
  }

  // ---------- 日期對比 ----------
  async function viewCompare(query) {
    const params = new URLSearchParams(query || '');
    const d1 = params.get('d1') || '';
    const d2 = params.get('d2') || '';
    const photos = await S.allPhotos();
    const dates = [...new Set(photos.map((x) => x.date))].sort().reverse();
    const col = (d) => {
      const list = photos.filter((x) => x.date === d);
      return `
        <div class="col-6">
          <h6 class="text-center">${esc(d)}</h6>
          ${list.length ? list.map((x) => `
            <img src="${photoURL(x)}" class="photo-thumb mb-1" alt="${esc(AREAS[x.area])}">
            <div class="small text-center mb-2">${esc(AREAS[x.area])}</div>`).join('')
            : '<p class="text-muted text-center small">這天沒有照片</p>'}
        </div>`;
    };
    app.innerHTML = `
      <h4>🔍 日期對比</h4>
      <div class="card p-3 mb-3">
        <form id="cmp-form" class="row g-2">
          <div class="col-6"><label class="form-label" for="d1">日期一</label>
            <input type="date" class="form-control" id="d1" value="${esc(d1)}" list="photo-dates" required></div>
          <div class="col-6"><label class="form-label" for="d2">日期二</label>
            <input type="date" class="form-control" id="d2" value="${esc(d2)}" list="photo-dates" required></div>
          <datalist id="photo-dates">${dates.map((x) => `<option value="${x}">`).join('')}</datalist>
          <div class="col-12"><button class="btn btn-brand w-100">對比</button></div>
        </form>
        ${dates.length ? `<p class="small text-muted mt-2 mb-0">有照片的日期：${dates.slice(0, 8).join('、')}</p>` : ''}
      </div>
      ${d1 && d2 ? `<div class="row">${col(d1)}${col(d2)}</div>` : ''}`;

    document.getElementById('cmp-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const a = document.getElementById('d1').value;
      const b = document.getElementById('d2').value;
      if (!a || !b) { toast('請選兩個日期', true); return; }
      go(`#/compare?d1=${a}&d2=${b}`);
    });
  }

  // ---------- 設定（備份 / 還原 / 清除） ----------
  function viewSettings() {
    const st = S.load();
    const p = plan();
    app.innerHTML = `
      <h4>⚙️ 設定</h4>
      <div class="card p-3 mb-3">
        <p class="mb-1">暱稱：<strong>${esc(st.profile.nickname)}</strong></p>
        <p class="mb-0">計畫：${esc(p.name)}（${esc(p.code)}）</p>
      </div>
      <div class="card p-3 mb-3">
        <h5>💾 備份與還原</h5>
        <p class="small text-muted">資料只存在這個瀏覽器。換手機、清除瀏覽器資料前，請先匯出備份檔。</p>
        <button class="btn btn-brand w-100 mb-2" id="export-btn">匯出備份檔（含照片）</button>
        <label class="btn btn-outline-secondary w-100 mb-0">
          匯入備份檔<input type="file" accept="application/json,.json" id="import-file" hidden>
        </label>
      </div>
      <div class="card p-3 mb-3">
        <h5 class="text-danger">清除資料</h5>
        <p class="small text-muted">會刪掉這個瀏覽器裡的所有紀錄與照片，無法復原。</p>
        <button class="btn btn-outline-danger w-100" id="clear-btn">清除所有資料並登出</button>
      </div>
      <p class="small text-muted">本頁為課程作品展示用，衛教內容不能取代醫師診療。</p>`;

    document.getElementById('export-btn').addEventListener('click', async () => {
      const data = await S.exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `acnetracker-backup-${S.today()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    document.getElementById('import-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (!confirm('匯入會覆蓋目前所有資料，確定嗎？')) return;
      try {
        await S.importAll(JSON.parse(await f.text()));
        toast('已匯入備份');
        go('#/today');
      } catch (err) {
        toast(err.message || '匯入失敗', true);
      }
    });
    document.getElementById('clear-btn').addEventListener('click', async () => {
      if (!confirm('確定要清除所有資料嗎？這個動作無法復原。')) return;
      await S.clearAll();
      toast('資料已清除');
      go('#/join');
    });
  }

  // ---------- 醫師端（展示版） ----------
  function viewDoctorLogin() {
    app.innerHTML = `
      <div class="row justify-content-center"><div class="col-md-6">
        <div class="card p-4">
          <h2 class="text-center mb-2">👩‍⚕️ 醫師登入</h2>
          <p class="text-center text-muted mb-4">查看病人回傳的追蹤紀錄</p>
          <form id="doc-form">
            <div class="mb-3">
              <label class="form-label" for="doc-user">帳號</label>
              <input class="form-control" id="doc-user" autocomplete="username" required>
            </div>
            <div class="mb-3">
              <label class="form-label" for="doc-pass">密碼</label>
              <input type="password" class="form-control" id="doc-pass" autocomplete="current-password" required>
            </div>
            <div class="text-danger small mb-2" id="doc-error"></div>
            <button class="btn btn-brand w-100">登入</button>
          </form>
          <div class="alert alert-warning small mt-3 mb-2">
            展示帳號：王醫師／doctor123<br>
            純前端版的登入只在瀏覽器裡檢查，僅供課堂展示，請勿放入真實病人資料。
          </div>
          <p class="text-center mb-0"><a href="#/join">← 回病人首頁</a></p>
        </div>
      </div></div>`;
    document.getElementById('doc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const session = await S.doctorLogin(
        document.getElementById('doc-user').value,
        document.getElementById('doc-pass').value);
      if (!session) {
        document.getElementById('doc-error').textContent = '帳號或密碼錯誤。';
        return;
      }
      toast(`${session.displayName}，歡迎回來！`);
      go('#/doctor');
    });
  }

  async function viewDoctorHome() {
    const doc = S.doctorSession();
    const patients = (await S.allPatients()).filter((x) => doc.plans.includes(x.code));
    app.innerHTML = `
      <h4>👩‍⚕️ ${esc(doc.displayName)}的病人</h4>
      <p class="text-muted small">病人在「設定 → 匯出備份檔」後，把檔案傳給你（LINE、Email 都可以），再從這裡匯入。</p>
      <div class="d-flex gap-2 mb-3">
        <label class="btn btn-brand flex-fill mb-0">
          匯入病人備份檔<input type="file" accept="application/json,.json" id="pt-file" hidden>
        </label>
        <button class="btn btn-outline-secondary flex-fill" id="pt-demo">加入示範病人</button>
      </div>
      ${patients.length ? patients.map((pt) => {
        const plan = window.PLANS[pt.code];
        const sm = buildSummary(pt.state, plan);
        return `
          <a class="card p-3 mb-2 text-decoration-none text-reset" href="#/doctor/patient/${pt.id}">
            <div class="d-flex justify-content-between">
              <strong>${esc(pt.nickname)}</strong>
              <span class="badge ${sm.completion >= 70 ? 'bg-success' : sm.completion >= 40 ? 'bg-warning text-dark' : 'bg-danger'}">完成率 ${sm.completion}%</span>
            </div>
            <small class="text-muted">${esc(plan.name)} · 追蹤 ${sm.trackedDays} 天 · 照片 ${pt.photos.length} 張</small>
            <small class="text-muted">資料匯出時間：${esc((pt.exportedAt || '').slice(0, 10) || '未知')}</small>
          </a>`;
      }).join('') : '<p class="text-muted">還沒有病人資料。可以先按「加入示範病人」看看效果。</p>'}`;

    document.getElementById('pt-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!doc.plans.includes(data.state && data.state.profile && data.state.profile.code)) {
          throw new Error('這位病人不在你負責的計畫裡');
        }
        const pt = await S.importPatient(data);
        toast(`已匯入「${pt.nickname}」`);
        route();
      } catch (err) {
        toast(err.message || '匯入失敗', true);
      }
    });
    document.getElementById('pt-demo').addEventListener('click', async () => {
      await S.addDemoPatient(window.PLANS[doc.plans[0]]);
      toast('已加入示範病人');
      route();
    });
  }

  async function viewDoctorPatient(id) {
    const doc = S.doctorSession();
    const pt = await S.getPatient(id);
    if (!pt || !doc.plans.includes(pt.code)) { toast('找不到這位病人', true); go('#/doctor'); return; }
    const plan = window.PLANS[pt.code];
    const st = pt.state;
    const sm = buildSummary(st, plan);
    const today = S.today();
    const dates = [];
    for (let i = 0; i < Math.min(sm.trackedDays, 30); i++) dates.push(S.addDays(today, -i));
    const latestQuiz = {};
    st.quiz.forEach((a) => { latestQuiz[a.qid] = a; });
    const allQ = plan.contents.flatMap((c) => c.questions.map((q) => ({ q, c })));

    app.innerHTML = `
      <a href="#/doctor" class="small">← 病人清單</a>
      <h4 class="mt-2">${esc(pt.nickname)}</h4>
      <p class="text-muted small">${esc(plan.name)} · 開始追蹤 ${esc(sm.start)} · 資料匯出 ${esc((pt.exportedAt || '').slice(0, 10))}</p>
      <div class="row g-2 mb-3">
        <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.completion}%</div><small>任務完成率（${sm.done}/${sm.expected}）</small></div></div>
        <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.checkinDays}/${sm.trackedDays}</div><small>打卡天數 / 追蹤天數</small></div></div>
        <div class="col-6 col-md-3"><div class="stat"><div class="num">${pt.photos.length}</div><small>照片數量</small></div></div>
        <div class="col-6 col-md-3"><div class="stat"><div class="num">${sm.quizRate}%</div><small>答題正確率（${sm.correctQuiz}/${sm.totalQuiz}）</small></div></div>
      </div>

      <div class="card p-3 mb-3">
        <h5>📅 每日紀錄（最近 ${dates.length} 天）</h5>
        <div class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead><tr><th>日期</th>${plan.tasks.map((t) => `<th>${esc(t.name)}</th>`).join('')}${plan.trackItems.map((it) => `<th>${esc(it.name)}</th>`).join('')}</tr></thead>
            <tbody>${dates.map((d) => {
              const c = st.checkins[d] || {};
              const tr = st.tracks[d] || {};
              return `<tr><td class="text-nowrap">${d.slice(5)}</td>${plan.tasks.map((t) => `<td>${c[t.id] ? '✅' : (st.checkins[d] ? '❌' : '—')}</td>`).join('')}${plan.trackItems.map((it) => `<td>${esc(tr[it.id] || '')}</td>`).join('')}</tr>`;
            }).join('')}</tbody>
          </table>
        </div>
        <p class="small text-muted mt-2 mb-0">✅ 完成　❌ 有打開但沒完成　— 當天沒有打卡</p>
      </div>

      <div class="card p-3 mb-3">
        <h5>✏️ Teach-back 理解狀況</h5>
        <ul class="list-unstyled mb-0 small">
          ${allQ.map(({ q, c }) => {
            const a = latestQuiz[q.id];
            return `<li class="mb-2">${a ? (a.correct ? '✅' : '❌') : '⬜'} <strong>${esc(c.topic)}</strong>：${esc(q.prompt)}
              ${a && !a.correct ? `<span class="text-danger">（選了 ${esc(a.selected)}，正確是 ${q.answer}）</span>` : ''}
              ${!a ? '<span class="text-muted">（還沒作答）</span>' : ''}</li>`;
          }).join('')}
        </ul>
      </div>

      <div class="card p-3 mb-3">
        <h5>📷 照片時間軸</h5>
        ${pt.photos.length ? `<div class="row">${[...pt.photos].sort((a, b) => b.date.localeCompare(a.date)).map((x) => photoCard(x)).join('')}</div>`
          : '<p class="text-muted mb-0">沒有照片。</p>'}
      </div>
      <button class="btn btn-outline-danger w-100 mb-3" id="pt-del">從這台裝置移除這位病人</button>`;

    document.getElementById('pt-del').addEventListener('click', async () => {
      if (!confirm(`確定要移除「${pt.nickname}」的資料嗎？`)) return;
      await S.deletePatient(pt.id);
      toast('已移除');
      go('#/doctor');
    });
  }

  async function routeDoctor(arg, arg2) {
    if (arg === 'logout') {
      S.doctorLogout();
      toast('已登出');
      go('#/doctor/login');
      return;
    }
    if (!S.doctorSession()) {
      if (arg !== 'login') { go('#/doctor/login'); return; }
      viewDoctorLogin();
      return;
    }
    if (arg === 'login') { go('#/doctor'); return; }
    if (arg === 'patient') { await viewDoctorPatient(arg2); return; }
    await viewDoctorHome();
  }

  // ---------- 路由 ----------
  async function route() {
    objectUrls.forEach((u) => URL.revokeObjectURL(u));
    objectUrls = [];
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathPart, query] = raw.split('?');
    const [name, arg, arg2] = pathPart.split('/');

    // 醫師端不需要先加入病人計畫
    if (name === 'doctor') {
      renderNav();
      window.scrollTo(0, 0);
      try { await routeDoctor(arg, arg2); } catch (err) {
        console.error(err);
        app.innerHTML = '<div class="alert alert-danger">頁面載入失敗，請重新整理。</div>';
      }
      renderNav();
      return;
    }
    const joined = !!S.load().profile && !!plan();

    if (!joined && name !== 'join') { go('#/join'); return; }
    if (joined && (name === 'join' || name === '')) { go('#/today'); return; }

    renderNav();
    window.scrollTo(0, 0);
    try {
      switch (name) {
        case 'join': viewJoin(); break;
        case 'today': await viewToday(); break;
        case 'photo': await viewPhoto(); break;
        case 'learn': arg ? viewLearnDetail(decodeURIComponent(arg)) : viewLearnList(); break;
        case 'quiz': viewQuiz(arg); break;
        case 'summary': await viewSummary(); break;
        case 'compare': await viewCompare(query); break;
        case 'settings': viewSettings(); break;
        default: go('#/today');
      }
    } catch (err) {
      console.error(err);
      app.innerHTML = '<div class="alert alert-danger">頁面載入失敗，請重新整理。</div>';
    }
  }

  window.addEventListener('hashchange', route);
  route();
})();
