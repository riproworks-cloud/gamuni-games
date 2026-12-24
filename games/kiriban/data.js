// Words and tables of `kiriban`. No logic here.
// Jobs: t = damage type ('p' physical, 'm' magic); hp/atk/def/spd are multipliers, crit is a chance.
// skill: m = power, n = hits, burn/poison = stacks, heal/shield = share of max HP, self = HP cost, stun = lost turns.
// quirk: a passive learned at job level 5, then stronger every 5 levels (v per rank).
export const JOBS = {
  ken: { name: '見習い剣士', t: 'p', hp: 1.05, atk: 1.05, def: 1.05, spd: 1, crit: .06, look: { hair: '#8a5a34', cloth: '#4d86e8', hat: '', arm: 'sword' },
    skill: { name: '力いっぱい斬り', m: 2.7, note: '大きな一撃' }, quirk: { k: 'crit', v: .05, name: '会心', note: '会心の確率' } },
  hi: { name: '火の玉使い', t: 'm', hp: .88, atk: 1.2, def: .85, spd: 1, crit: .05, look: { hair: '#d8b04a', cloth: '#e0563f', hat: 'cone', arm: 'staff' },
    skill: { name: '大きめの火の玉', m: 2.3, burn: 4, note: '魔法。やけどを残す' }, quirk: { k: 'burn', v: .12, name: '追い火', note: '攻撃でやけどを付ける確率' } },
  nusu: { name: '早足の盗み屋', t: 'p', hp: .92, atk: .92, def: .9, spd: 1.3, crit: .12, look: { hair: '#3a3350', cloth: '#58b86a', hat: 'band', arm: 'knife' },
    skill: { name: '五回つつく', m: .58, n: 5, note: '5回攻撃。1回ごとに会心が出る' }, quirk: { k: 'twice', v: .06, name: '二度つき', note: '続けてもう1回攻撃する確率' } },
  kishi: { name: '石頭の騎士', t: 'p', hp: 1.2, atk: .9, def: 1.35, spd: .88, crit: .04, look: { hair: '#777f96', cloth: '#9aa6bf', hat: 'helm', arm: 'shield' },
    skill: { name: '盾でなぐる', m: 1.9, shield: .22, note: '攻撃して盾を張る' }, quirk: { k: 'tough', v: .05, name: '石頭', note: '受けるダメージを減らす' } },
  sou: { name: '旅の僧', t: 'm', hp: 1.08, atk: .95, def: 1, spd: .98, crit: .04, look: { hair: '#e8c8a0', cloth: '#e8a23c', hat: 'bald', arm: 'staff' },
    skill: { name: '深呼吸', m: 1.3, heal: .28, note: '魔法。HPも回復' }, quirk: { k: 'regen', v: .007, name: '息つぎ', note: '自分の番ごとに回復する最大HPの割合' } },
  kyo: { name: '寝不足の狂戦士', t: 'p', hp: 1.05, atk: 1.32, def: .78, spd: 1.05, crit: .1, need: { ken: 8, nusu: 5 }, look: { hair: '#c8433a', cloth: '#6b3a3a', hat: 'wild', arm: 'axe' },
    skill: { name: '寝起きの一撃', m: 3.9, self: .08, note: '特大の一撃。自分も少し傷つく' }, quirk: { k: 'rage', v: .08, name: '寝不足', note: 'HPが半分以下のときの攻撃' } },
  maken: { name: '欲ばり魔法剣士', t: 'x', hp: 1, atk: 1.12, def: .98, spd: 1.03, crit: .07, need: { ken: 8, hi: 8 }, look: { hair: '#e8e4f4', cloth: '#7a5be0', hat: 'band', arm: 'sword' },
    skill: { name: '燃える剣', m: 2.6, burn: 3, note: '物理と魔法の、効く方で攻撃' }, quirk: { k: 'pierce', v: .06, name: '欲ばり', note: '相手の守りを無視する割合' } },
  yaku: { name: '味見する薬師', t: 'm', hp: 1.02, atk: .98, def: .95, spd: 1.08, crit: .05, need: { hi: 5, sou: 8 }, look: { hair: '#5a9a6a', cloth: '#a04fc0', hat: 'hood', arm: 'flask' },
    skill: { name: '濃いめの毒', m: 1, poison: 13, note: '毒をたっぷり入れる' }, quirk: { k: 'poison', v: .14, name: '試供品', note: '攻撃で毒を付ける確率' } },
  baku: { name: '強気のばくち打ち', t: 'p', hp: 1, atk: 1.05, def: .92, spd: 1.08, crit: .16, need: { nusu: 8, sou: 5 }, look: { hair: '#1e1a2c', cloth: '#d84f8a', hat: 'top', arm: 'dice' },
    skill: { name: '全部のせ', m: 0, dice: 1, note: 'サイコロの目しだい。6なら大当たり' }, quirk: { k: 'greed', v: .1, name: '強欲', note: 'もらえるお金と、物を拾う確率' } },
  kan: { name: '管理人', t: 'x', hp: 1.12, atk: 1.12, def: 1.12, spd: 1.08, crit: .08, need: { kishi: 12, kyo: 8, maken: 8, yaku: 8, baku: 8 }, look: { hair: '#56506e', cloth: '#22b894', hat: 'cap', arm: 'key' },
    skill: { name: 'アクセス禁止', m: 2, stun: 2, note: '相手の番を2回飛ばす' }, quirk: { k: 'gauge', v: .07, name: '権限', note: '奥義ゲージのたまり方' } },
};

// Opponent habits. p / m: damage taken from physical / magic.
export const TRAITS = {
  kata: { name: 'かたい', note: '物理が効きにくい', p: .6, m: 1.2 },
  fuwa: { name: 'ふわふわ', note: '魔法が効きにくい', p: 1.2, m: .6 },
  haya: { name: 'せっかち', note: '動きが速く、体は弱い', spd: 1.35, hp: .85 },
  futo: { name: '長話', note: 'HPが多い', hp: 1.35 },
  doku: { name: '毒舌', note: '攻撃に毒がある' },
  okori: { name: '怒りっぽい', note: '長引くほど強くなる' },
  tame: { name: '大ぶり', note: '大技をよく使う' },
  iyashi: { name: '自分にやさしい', note: 'ときどき回復する' },
};

export const ROOMS = ['初心者の部屋', '少し慣れた人の部屋', '常連の部屋', '古参の部屋', '主の部屋', '管理人室'];

export const HANDLES = ['通りすがりの剣士', '名無しの魔女', '半角の騎士', '夜ふかし忍者', 'はじめましての勇者', '見てるだけの僧', '†漆黒の盾†', 'お昼寝将軍', '三日坊主の達人', 'ひみつの弟子', '長文の賢者', '連打の王子', '誤字の魔導士', 'テスト勉強中', '相互募集の姫', '工事中の戦士', '圏外の狩人', '寝落ち侍', '二代目名無し', '保存忘れの剣聖', '返信おそい魔王', '改行しない詩人'];
export const HELLO = ['はじめまして。倒します', '足あとから来ました', '初カキコです。よろしく', 'お手やわらかに', '3分だけいいですか', '親が来るので早めに', '前から見てました', 'ここ、空いてますか'];
export const BYE = ['今日はもう落ちます', '弟がやりました', '回線が重かっただけです', 'いまのは練習です', '充電が切れました', '用事を思い出しました', 'また来ます。明日', 'なかったことにしてください'];
export const HAHA = ['席、あたたかいですね', 'ごはんなので早く終わらせました', 'いい勝負でした（たぶん）', '記念に足あとを残します', 'お疲れさまでした', '画面、ふいた方がいいですよ'];
export const MONS = [['kinoko', '足あときのこ'], ['hako', '開かない箱'], ['obake', '昨日のおばけ'], ['tanuki', '迷子のたぬき'], ['mochi', '動くもち']];

export const RARE = [{ name: '並', c: '#c9c3dc', p: 1 }, { name: '良', c: '#8bff7a', p: 1.12 }, { name: '珍', c: '#5cc8ff', p: 1.26 }, { name: '伝', c: '#ffd84a', p: 1.45 }];
export const KIND = ['武器', '防具', 'お守り'];
export const BASES = [
  ['木の棒', '長めの剣', 'よく切れる剣', '重い本', '古い杖', '曲がった槍', '両手おの', '光る剣'],
  ['厚手のコート', '革のよろい', '鉄のよろい', 'なべのふた', '毛糸の上着', '石のよろい', '魔女のローブ', '光るよろい'],
  ['交通安全のお守り', '拾ったボタン', '銀の指輪', 'ひもの切れた鈴', '四つ葉のしおり', '黒い石', '家の鍵', '光る指輪'],
];
export const PREFIX = ['借りものの', '名前入りの', '前の人の', '洗いたての', '少しぬれた', '試作品の', '限定50個の', '説明書つきの', '返品された', '自慢の'];
export const AFFIX = {
  atk: { name: '攻', v: .06 }, hp: { name: 'HP', v: .07 }, def: { name: '守', v: .08 }, spd: { name: '速', v: .04 }, crit: { name: '会心', v: .04 },
  gauge: { name: '奥義', v: .08 }, drain: { name: '吸収', v: .02 }, gold: { name: 'お金', v: .12 }, bonus: { name: '経験', v: .08 },
};
export const RELICS = {
  atk: { name: '記念の切手', note: '攻', v: .05 }, hp: { name: '記念のまくら', note: 'HP', v: .06 }, def: { name: '記念の座ぶとん', note: '守', v: .06 },
  sk: { name: '記念のハンコ', note: '奥義の威力', v: .08 }, rest: { name: '記念の湯のみ', note: '連勝中の回復', v: .02 }, gold: { name: '記念の貯金箱', note: 'お金', v: .12 },
};
