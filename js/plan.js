// 照護計畫內容（對應 Django 版的 seed.py）
// 純前端版沒有後台，計畫內容寫在這個檔案；要改任務或衛教內容就改這裡。
window.PLANS = {
  ACNE01: {
    code: 'ACNE01',
    name: '青春痘照護計畫 A',
    description: '為期四週的青春痘日常照護追蹤計畫',
    doctorName: '王醫師',
    tasks: [
      { id: 't1', name: '溫和洗臉', description: '每天用溫和洗面乳洗臉兩次' },
      { id: 't2', name: '依醫囑塗藥', description: '按照醫師指示塗抹藥膏' },
      { id: 't3', name: '今天沒有擠痘', description: '忍住不擠痘痘' },
    ],
    trackItems: [
      { id: 'i1', name: '睡眠時數', type: 'text', placeholder: '例如：7' },
      { id: 'i2', name: '壓力程度', type: 'text', placeholder: '例如：低 / 中 / 高' },
      { id: 'i3', name: '有使用保養品', type: 'check' },
      { id: 'i4', name: '飲食紀錄', type: 'text', placeholder: '例如：早餐吐司、午餐便當' },
    ],
    contents: [
      {
        id: 'c1',
        topic: '清潔',
        title: '正確的洗臉方式',
        body: '每天用溫和的洗面乳洗臉兩次，早晚各一次。\n不要過度清潔，以免刺激皮膚分泌更多油脂。\n使用溫水，避免過熱或過冷的水。',
        source: '衛福部屏東醫院《青春痘》衛教單 NO.181',
        questions: [
          {
            id: 'q1',
            prompt: '每天建議洗臉幾次？',
            options: { A: '1 次', B: '2 次', C: '越多越好' },
            answer: 'B',
            explanation: '每天洗臉兩次即可，過度清潔反而刺激皮膚。',
          },
        ],
      },
      {
        id: 'c2',
        topic: '清潔',
        title: '洗臉的常見錯誤',
        body: '用力搓揉臉部會傷害皮膚屏障。\n不建議使用含顆粒的磨砂洗面乳。\n洗完臉後輕輕拍乾，不要用毛巾用力擦。',
        source: "Boston Children's Hospital: Acne #161001 (2022)",
        questions: [
          {
            id: 'q2',
            prompt: '洗完臉後應該怎麼做？',
            options: { A: '用毛巾用力擦乾', B: '自然風乾', C: '輕輕拍乾' },
            answer: 'C',
            explanation: '輕輕拍乾可以避免過度摩擦刺激皮膚。',
          },
        ],
      },
      {
        id: 'c3',
        topic: '用藥',
        title: '外用藥膏的正確使用',
        body: '塗藥前先洗淨雙手和臉部。\n取適量藥膏，薄薄塗在患部。\n依照醫師指示的頻率使用，不要自行增減。',
        source: '臺大醫院健康電子報第200期',
        questions: [
          {
            id: 'q3',
            prompt: '使用外用藥膏時，應該塗多厚？',
            options: { A: '越厚越有效', B: '薄薄一層即可', C: '看心情決定' },
            answer: 'B',
            explanation: '薄薄一層即可，塗太厚不會更有效，反而可能刺激皮膚。',
          },
        ],
      },
      {
        id: 'c4',
        topic: '生活習慣',
        title: '睡眠與壓力對痤瘡的影響',
        body: '睡眠不足會增加皮脂分泌。\n壓力會透過荷爾蒙影響皮膚狀況。\n建議每天睡滿 7-8 小時，適度運動紓壓。',
        source: '衛福部屏東醫院《青春痘》衛教單 NO.181',
        questions: [
          {
            id: 'q4',
            prompt: '睡眠不足會造成什麼影響？',
            options: { A: '皮膚變乾', B: '增加皮脂分泌', C: '沒有影響' },
            answer: 'B',
            explanation: '睡眠不足會讓身體分泌更多壓力荷爾蒙，進而增加皮脂分泌。',
          },
        ],
      },
    ],
  },
};

// 醫師展示帳號（與 Django 版 seed 相同：王醫師 / doctor123）。
// 只存密碼的 SHA-256 雜湊，但驗證仍在瀏覽器裡進行，
// 純前端無法真正保密，僅供課堂展示，不可用於真實病人資料。
window.DOCTORS = [
  {
    username: '王醫師',
    displayName: '王醫師',
    passwordSha256: 'f348d5628621f3d8f59c8cabda0f8eb0aa7e0514a90be7571020b1336f26c113',
    plans: ['ACNE01'],
  },
];

window.PHOTO_AREAS = {
  forehead: '額頭',
  left_cheek: '左臉頰',
  right_cheek: '右臉頰',
  nose: '鼻子',
  chin: '下巴',
  other: '其他',
};
