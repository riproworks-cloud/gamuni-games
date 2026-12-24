// Tables of the paper: letters, tools, repairs, askers. Numbers live in rules.js (T).
export const LETTERS = {
  dan: { ch: '断', name: '断', v: 4, col: 'atk', text: '断る力4' },
  ma: { ch: '間', name: '間', v: 3, col: 'def', text: '間3。このターンの押しを防ぐ' },
  shikyu: { ch: '急', name: '至急', v: 5, col: 'atk', text: '断る力5。1回目の折りで触れると2倍' },
  tsuishin: { ch: '追', name: '追伸', v: 4, col: 'atk', text: '断る力4。最後の折りで触れると2倍' },
  kentou: { ch: '検', name: '検討', v: 6, col: 'sp', text: '断る力6が、次のターンの初めに効く' },
  matakon: { ch: '今', name: 'また今度', v: 0, col: 'sp', text: '触れた相手の字は、使っても乾いたまま' },
  uragaki: { ch: '裏', name: '裏書', v: 5, col: 'atk', back: true, text: '裏にだけ書ける。断る力5。4枚以上の重なりで働く' },
  dojo: { ch: '同', name: '同上', v: 0, col: 'sp', text: '触れた相手の断る力か間を、もう1回出す', lock: 'thick' },
  shinten: { ch: '親', name: '親展', v: 12, col: 'atk', pair: true, text: '2枚1組。親展どうしが触れると、それぞれ断る力12', lock: 'pairs' },
  yohaku: { ch: '余', name: '余白', v: 0, col: 'atk', text: '表に残る白紙の数（10まで）が断る力になる', lock: 'blank' },
  daihitsu: { ch: '代', name: '代筆', v: 5, col: 'sp', text: '値5。断か間に触れると同じ字になり、2倍も受ける。ほかの字なら断る力5', lock: 'four' },
  renshu: { ch: '練', name: '練習', v: 0, col: 'sp', text: '触れた相手の値を、ずっと+1する（1字に5まで）', lock: 'noguard' },
  horyu: { ch: '保', name: '保留', v: 0, col: 'def', text: '働いたターンに余った間を、次のターンへ全部持ちこす', lock: 'spare' },
};
export const NI = { ch: '荷', name: '荷', col: 'bad', text: '触れた字は働かない。断り終えると消える' };
export const TOOLS = {
  carbon: { ch: '写', name: 'カーボン紙', text: '表に書いた字が、白紙の裏にも写る（親展をのぞく）' },
  tape: { ch: '貼', name: '両面テープ', text: '白紙と白紙が触れるたび、間1。重なりの倍率もかかる' },
  envelope: { ch: '封', name: '封筒', text: '余った間を、10まで次のターンへ持ちこす' },
  ruler: { ch: '規', name: '定規', text: '4回まで折れる。間の値はすべて-1' },
  stapler: { ch: '綴', name: 'ホチキス', text: '5枚以上重ねると、押しを3割へらす（1件に2回）', lock: 'thick' },
  tracing: { ch: '透', name: 'トレーシングペーパー', text: '白紙の裏に、表の乾いた字が透けて働く', lock: 'back' },
  dryer: { ch: '乾', name: 'ドライヤー', text: '1回目の折りで働いた字は、すぐに乾く', lock: 'first' },
  punch: { ch: '穴', name: '穴あけパンチ', text: '1マスに穴をあける。穴の所は、すぐ下の面が触れる', lock: 'boss' },
};
export const CARE = {
  hasami: { ch: '鋏', name: 'はさみ', text: '端の1列を切り落とす（3×3まで）。気力も10戻る' },
  tsugi: { ch: '継', name: '継ぎ足し', text: '端に白紙の1列を足す（5×5まで）' },
  irekae: { ch: '替', name: '入れ替え', text: '2マスを表裏ごと入れ替える。2組まで' },
  shusei: { ch: '直', name: '修正液', text: '2面まで白紙に戻し、残した字1つの値を+3する' },
};
export const PAPERS = {
  copy: { name: 'コピー用紙', text: '4×4。断が5つ、間が4つ' },
  hoso: { name: '包装紙', text: '4×4。表は断3つと間3つ。裏に、おまかせの字が3つ', lock: 'boss4' },
  hanshi: { name: '半紙', text: '5×5。断が5つ、間が3つ。白紙が広い', lock: 'boss8' },
};
export const LOCKS = {
  thick: { text: '5枚以上重ねて断る', gives: ['dojo', 'stapler'] }, pairs: { text: '1ターンに同じ字を3組触れさせる', gives: ['shinten'] },
  blank: { text: '3件目からの相手を、表の白紙を8つ残して断る', gives: ['yohaku'] }, four: { text: '1ターンに断を4つ使う', gives: ['daihitsu'] },
  noguard: { text: '2件目からの相手を、間を1回も使わずに断る', gives: ['renshu'] }, spare: { text: '間を8以上余らせる', gives: ['horyu'] },
  back: { text: '裏の字を使って断る', gives: ['tracing'] }, first: { text: '折り1回だけで断る', gives: ['dryer'] },
  boss: { text: '大物を断る', gives: ['punch'] }, boss4: { text: '朝の4件を断りきる', gives: ['hoso'] }, boss8: { text: '昼の8件を断りきる', gives: ['hanshi'] },
};
// from: first request on which the asker may come.
export const FOES = {
  chotto: { name: 'ちょっとだけ', from: 1, sit: .75, text: 'ターンが終わるたび、しつこさが{g}増える' },
  minna: { name: 'みんなやってるよ', from: 2, sit: .85, text: '字1つの断る力は{c}で頭打ち' },
  kado: { name: '角をおさえる人', from: 2, text: '指でおさえた角は、1回目の折りで動かせない' },
  ocha: { name: 'お茶をこぼす人', from: 2, text: '偶数ターンに、予告した列の表の字をぬらす' },
  nagai: { name: '長い話', from: 2, text: '3ターン目まで押さない。4ターン目に、まとめて押す' },
  tsuide: { name: 'ついでに', from: 3, text: 'ターンの終わりに、予告した白紙へ「荷」を書く' },
  mae: { name: '前にもやってくれたよね', from: 3, text: '1回目に前と同じ折り方をすると、断る力が半分' },
  narete: { name: '断られ慣れ', from: 4, text: '字1つの断る力を、毎回{r}へらす' },
  anata: { name: 'あなたにしか頼めない', from: 5, text: '前のターンにいちばん使った字は、値が半分' },
  toriaezu: { name: 'とりあえず来て', boss: 4, text: '偶数ターンは、2回までしか折れない' },
  mochikaeri: { name: '持ち帰って検討して', boss: 8, text: 'しつこさが半分になると、紙を裏返す' },
  maa: { name: 'まあ、いいか', boss: 12, text: '前のターンに使った断の数×3だけ、押しが増える' },
};
export const ASKS = {
  chotto: ['5分だけ、荷物を見ていて', 'ひと口だけ、味見して', '写真を1枚だけ撮って（200人）'], minna: ['みんなで同じ帽子をかぶろう', '全員参加の自由参加', 'みんなの分も買ってきて'],
  kado: ['この机、そっちの端を持って', '屋根の上の、あれを取って', '引っこしを手伝って。5階まで'], ocha: ['お茶でも飲みながら、保険の話を', 'こぼした所を、ふいて', '湯のみを200個、洗って'],
  nagai: ['父の武勇伝を最後まで聞いて', '旅行の写真を1,400枚見て', '夢の話を聞いて。続きもある'], tsuide: ['ついでに、これも運んで', 'ついでに、犬もお願い', 'ついでに、うちの分もやって'],
  mae: ['前みたいに、司会をやって', '前と同じ、着ぐるみの中に入って', '前の幹事、よかったよ'], narete: ['そこを何とか、のど自慢に出て', '断られてからが、相談なんだけど', 'むりは承知で、池の水を全部抜いて'],
  anata: ['あなたの声で、館内放送をして', 'きみにしか、このカニは任せられない', 'あなたの字で、表札を書いて'], toriaezu: ['とりあえず、来て。くわしい話はそれから'], mochikaeri: ['持ち帰っていいから、銅像のモデルになって'], maa: ['「まあ、いいか」と、自分に言われる'],
};
