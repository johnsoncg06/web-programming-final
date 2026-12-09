// 資料儲存：文字紀錄放 localStorage，照片放 IndexedDB。
// 所有資料只存在這支手機／這個瀏覽器裡，不會上傳到任何伺服器。
(function () {
  'use strict';

  const STATE_KEY = 'acnetracker:v1';
  const DB_NAME = 'acnetracker';
  const STORE = 'photos';
  const PATIENTS = 'patients';   // 醫師端匯入的病人備份
  const DOCTOR_KEY = 'acnetracker:doctor-session';
  const MAX_SIDE = 2048;       // 照片最長邊，夠回診對比又不會太佔空間
  const JPEG_QUALITY = 0.95;

  // ---------- 日期工具 ----------
  function toISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function today() { return toISO(new Date()); }
  function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    return toISO(new Date(y, m - 1, d + n));
  }
  function daysBetween(a, b) {
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  // ---------- 文字資料（localStorage） ----------
  function emptyState() {
    return { profile: null, checkins: {}, tracks: {}, quiz: [] };
  }
  function load() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? Object.assign(emptyState(), JSON.parse(raw)) : emptyState();
    } catch (e) {
      return emptyState();
    }
  }
  function save(state) {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }

  // ---------- 照片（IndexedDB） ----------
  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 2);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) {
            d.createObjectStore(STORE, { keyPath: 'id' }).createIndex('date', 'date');
          }
          if (!d.objectStoreNames.contains(PATIENTS)) {
            d.createObjectStore(PATIENTS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }
  function tx(mode, fn, storeName) {
    const name = storeName || STORE;
    return db().then((d) => new Promise((resolve, reject) => {
      const t = d.transaction(name, mode);
      const store = t.objectStore(name);
      const result = fn(store);
      t.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
      t.onerror = () => reject(t.error);
    }));
  }
  function allPhotos() {
    return tx('readonly', (s) => s.getAll()).then((list) =>
      list.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)));
  }
  function addPhoto(photo) { return tx('readwrite', (s) => { s.put(photo); }); }
  function deletePhoto(id) { return tx('readwrite', (s) => { s.delete(id); }); }
  function clearPhotos() { return tx('readwrite', (s) => { s.clear(); }); }

  // 讀檔 → 依拍攝方向轉正 → 畫到 canvas → 重新輸出 JPEG。
  // canvas 只帶像素，EXIF（含 GPS、拍攝時間、機型）全部不會留下。
  async function processImage(file) {
    let source;
    try {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('無法讀取這張照片'));
        img.src = URL.createObjectURL(file);
      });
    }
    const w = source.width;
    const h = source.height;
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    if (source.close) source.close();
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('照片轉檔失敗'))),
        'image/jpeg', JPEG_QUALITY);
    });
  }

  // ---------- 備份 / 還原 ----------
  function blobToDataURL(blob) {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(blob);
    });
  }
  async function exportAll() {
    const photos = await allPhotos();
    const out = [];
    for (const p of photos) {
      out.push({ id: p.id, date: p.date, area: p.area, note: p.note,
        createdAt: p.createdAt, image: await blobToDataURL(p.blob) });
    }
    return { app: 'acnetracker', version: 1, exportedAt: new Date().toISOString(),
      state: load(), photos: out };
  }
  async function importAll(data) {
    if (!data || data.app !== 'acnetracker' || !data.state) {
      throw new Error('這不是痤瘡追蹤手帳的備份檔');
    }
    save(Object.assign(emptyState(), data.state));
    await clearPhotos();
    for (const p of data.photos || []) {
      const blob = await (await fetch(p.image)).blob();
      await addPhoto({ id: p.id, date: p.date, area: p.area, note: p.note || '',
        createdAt: p.createdAt, blob });
    }
  }

  async function clearAll() {
    localStorage.removeItem(STATE_KEY);
    await clearPhotos();
  }

  // ---------- 示範資料（展示用，對應 seed.py 的 14 天假資料） ----------
  function makeDemoState(plan, nickname) {
    const state = emptyState();
    const end = today();
    const start = addDays(end, -13);
    state.profile = { code: plan.code, nickname: nickname || '示範病人', joinedAt: start };
    const sleep = ['6', '6.5', '7', '7.5', '8'];
    const stress = ['低', '中', '高'];
    const food = ['早餐吐司、午餐便當', '有喝含糖飲料', '多吃蔬菜', '宵夜炸雞'];
    for (let i = 0; i < 13; i++) {           // 今天留白，現場示範打卡
      const d = addDays(start, i);
      state.checkins[d] = {};
      plan.tasks.forEach((t) => { state.checkins[d][t.id] = Math.random() < 0.8; });
      state.tracks[d] = {
        i1: sleep[i % sleep.length],
        i2: stress[i % stress.length],
        i4: food[i % food.length],
      };
      if (i % 2 === 0) state.tracks[d].i3 = '是';
    }
    // 示範的 Teach-back 作答（有對有錯）
    state.quiz = [
      { qid: 'q1', selected: 'B', correct: true, at: start + 'T12:00:00Z' },
      { qid: 'q2', selected: 'A', correct: false, at: start + 'T12:01:00Z' },
      { qid: 'q3', selected: 'B', correct: true, at: addDays(start, 3) + 'T12:00:00Z' },
    ];
    return state;
  }
  function loadDemo(plan) {
    const state = makeDemoState(plan);
    state.quiz = [];
    save(state);
  }

  // 產生一張示範用的「照片」（純色漸層 + 文字，不是真人臉部）
  function demoPhotoBlob(label, hue) {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 800;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 600, 800);
    grad.addColorStop(0, `hsl(${hue},45%,82%)`);
    grad.addColorStop(1, `hsl(${hue},40%,62%)`);
    g.fillStyle = grad; g.fillRect(0, 0, 600, 800);
    g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center';
    g.fillText('示範照片', 300, 380); g.font = '32px sans-serif'; g.fillText(label, 300, 440);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  }

  // ---------- 醫師端 ----------
  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function doctorLogin(username, password) {
    const doc = (window.DOCTORS || []).find((d) => d.username === username.trim());
    if (!doc) return null;
    if ((await sha256(password)) !== doc.passwordSha256) return null;
    const session = { username: doc.username, displayName: doc.displayName, plans: doc.plans };
    sessionStorage.setItem(DOCTOR_KEY, JSON.stringify(session));
    return session;
  }
  function doctorSession() {
    try { return JSON.parse(sessionStorage.getItem(DOCTOR_KEY)); } catch (e) { return null; }
  }
  function doctorLogout() { sessionStorage.removeItem(DOCTOR_KEY); }

  function newId() {
    return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
  }
  function allPatients() {
    return tx('readonly', (s) => s.getAll(), PATIENTS).then((list) =>
      list.sort((a, b) => b.importedAt.localeCompare(a.importedAt)));
  }
  function getPatient(id) { return tx('readonly', (s) => s.get(id), PATIENTS); }
  function putPatient(p) { return tx('readwrite', (s) => { s.put(p); }, PATIENTS); }
  function deletePatient(id) { return tx('readwrite', (s) => { s.delete(id); }, PATIENTS); }

  // 病人在「設定」匯出的備份檔 → 醫師端的一位病人
  async function importPatient(data) {
    if (!data || data.app !== 'acnetracker' || !data.state || !data.state.profile) {
      throw new Error('這不是病人匯出的備份檔');
    }
    const photos = [];
    for (const p of data.photos || []) {
      photos.push({ id: p.id, date: p.date, area: p.area, note: p.note || '',
        createdAt: p.createdAt, blob: await (await fetch(p.image)).blob() });
    }
    const patient = {
      id: newId(),
      nickname: data.state.profile.nickname,
      code: data.state.profile.code,
      exportedAt: data.exportedAt || '',
      importedAt: new Date().toISOString(),
      state: data.state,
      photos,
    };
    await putPatient(patient);
    return patient;
  }
  async function addDemoPatient(plan) {
    const state = makeDemoState(plan, '示範病人（小明）');
    const start = state.profile.joinedAt;
    const photos = [];
    const shots = [[start, 'forehead', 10], [start, 'chin', 20], [addDays(start, 12), 'forehead', 120], [addDays(start, 12), 'chin', 140]];
    for (const [date, area, hue] of shots) {
      photos.push({ id: newId(), date, area, note: '', createdAt: date + 'T08:00:00Z',
        blob: await demoPhotoBlob(`${date} · ${window.PHOTO_AREAS[area]}`, hue) });
    }
    const patient = { id: newId(), nickname: state.profile.nickname, code: plan.code,
      exportedAt: new Date().toISOString(), importedAt: new Date().toISOString(), state, photos };
    await putPatient(patient);
    return patient;
  }

  window.Store = {
    today, addDays, daysBetween, load, save,
    allPhotos, addPhoto, deletePhoto, processImage,
    exportAll, importAll, clearAll, loadDemo,
    doctorLogin, doctorSession, doctorLogout,
    allPatients, getPatient, deletePatient, importPatient, addDemoPatient,
  };
})();
