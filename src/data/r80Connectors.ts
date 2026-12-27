/**
 * R80（2文・80字以内・2文目の先頭に接続詞）本番プロンプト用の短い接続詞・接続語ライブラリ。
 * 80字の枠（目安1文40字前後）を圧迫しないよう、原則2〜6文字の語に厳選しています。
 * 長めの切り口表現は R80_ANGLE_HINTS に分離し、全200グループは docs/r80-connectors-200.md に保存しています。
 */
export const R80_CATEGORY_CONNECTORS: Record<string, readonly string[]> = {
  基本: [
    'なぜなら',
    'つまり',
    'たとえば',
    'さらに',
    '要するに',
    '具体的には',
    'とくに',
    '一言で言えば',
    'ちなみに',
    'あらためて',
    'しかも',
    '加えて',
    '同じように',
    'よく見ると',
    '意外にも',
    '突き詰めると',
    '分解すると',
    '整理すると',
    '細かく見ると',
    '引きで見ると',
  ],
  実践: [
    'だから',
    'そこで',
    'そのため',
    'だからこそ',
    'まずは',
    'そのためには',
    'そうすれば',
    '続けるコツは',
    '手始めに',
    'とりあえず',
    '優先したいのは',
    '実験するなら',
  ],
  更新: [
    'しかし',
    'ところが',
    '一方',
    '一方で',
    '言い換えれば',
    'いまでは',
    '逆に言えば',
    '裏を返せば',
    '前と違うのは',
    '見方を変えれば',
    'とはいえ',
    'かえって',
    '対照的に',
    'それとは別に',
    '発想を変えれば',
    '以前と違って',
    '昨日と比べれば',
    '別の尺度なら',
    '本当の問題は',
    '副作用として',
    '逆に作用して',
    '決定的な差は',
    '視座を上げると',
    '状況が変われば',
  ],
  疑問: [
    'なぜなら',
    'もし',
    '仮に',
    'ただ',
    'そもそも',
    'だとすれば',
    'はたして',
    '背景には',
    'きっかけは',
    '確かめたいのは',
    '予想としては',
    '引っかかるのは',
    '重く感じたのは',
    '盲点だったのは',
    '抜けていたのは',
    '聞いてみたいのは',
    '確認したいのは',
    '宿題として',
    '迷うのは',
    '揺れているのは',
    '判断材料として',
  ],
  意見: [
    'なぜなら',
    'しかし',
    '実際に',
    'しかも',
    'たしかに',
    'それでも',
    'むしろ',
    '正直に言うと',
    'もちろん',
    '逆の立場なら',
    '本音を言えば',
    '助かったのは',
    'よかった点は',
    '腑に落ちたのは',
    '冷静に見ると',
    '外から見れば',
    '柔らかく言えば',
  ],
  省エネ: [
    'なぜなら',
    'つまり',
    'だから',
    'ただ',
    '少なくとも',
    '今日はまず',
    '焦らずに',
    'よくやった点は',
    '割り切るなら',
    '急がなくても',
    '立て直すなら',
    '休むとしたら',
    '力みすぎず',
    '淡々と',
    '今日は十分に',
    '認めていいのは',
    '一晩置くと',
  ],
};

/**
 * 7文字以上の「切り口ヒント（思考の方向付けフレーズ）」。
 * 接続詞チップには出さず、80字の余白を保ったまま発想の参照やセルフチェック照合に活かします。
 */
export const R80_ANGLE_HINTS: Record<string, readonly string[]> = {
  基本: [
    '結局のところ',
    '正確に言うなら',
    '短くまとめると',
    '核心だけ残せば',
    '根拠になっているのは',
    '事実だけ見ると',
    '結論から言うと',
    '名前をつけるなら',
  ],
  実践: [
    '気をつけたいのは',
    '定着させるには',
    '失敗を防ぐには',
    '今すぐできるのは',
    '逆にやめたいのは',
    '仕組みに任せるなら',
    '環境を変えるなら',
    '先に済ませたいのは',
    '順番を変えると',
    '次もうまくやるには',
    'まずは1分だけ',
    '小さく始めるなら',
    'テンプレ化するなら',
    'ルーティンにすれば',
    'きっかけとして',
    '明日の自分が助かるよう',
  ],
  更新: [
    '問題というより',
    'ズレが生まれたのは',
    '噛み合っていないのは',
    '小さな変化として',
    'アップデートするなら',
  ],
  疑問: [
    '本当に知りたいのは',
    'まだ見えないのは',
    '別の問いを立てるなら',
    '本当にそうかと言えば',
    '見落としがちなのは',
    'そうなると今度は',
    '次の振り返りでは',
  ],
  意見: [
    '納得できた理由は',
    '誰かに伝えるなら',
    '受け手からすれば',
    '初心者から見れば',
    '大事にしたい軸は',
    '判断基準としては',
    'モヤっとしたのは',
    '相手が知りたいのは',
    '共有する価値があるのは',
    '長い目で見れば',
    '自分で持ちたいのは',
  ],
  省エネ: [
    'ひとまず今日は',
    '無理なくやるなら',
    'もっとラクにするなら',
    '手を抜くとしたら',
    '気楽に考えるなら',
    '疲れているときは',
    '手放してもいいのは',
    '区切りをつけるなら',
    '比べなくていいのは',
    'ほっとしたのは',
    'ひとまずこれで',
  ],
};

/**
 * 短い接続詞ライブラリに含まれる全ユニーク語を返します。
 */
export function getAllR80Connectors(): string[] {
  return Array.from(new Set(Object.values(R80_CATEGORY_CONNECTORS).flat()));
}

/**
 * 切り口ヒントを含む全接続語（オフライン簡易チェックの照合用）を返します。
 */
export function getAllR80ConnectorMatchWords(): string[] {
  return Array.from(
    new Set([
      ...Object.values(R80_CATEGORY_CONNECTORS).flat(),
      ...Object.values(R80_ANGLE_HINTS).flat(),
    ]),
  );
}

/**
 * 6カテゴリから偏りなくピックアップし、AIプロンプト用の接続詞ヒント配列を返します。
 */
export function pickR80ConnectorHints(maxCount = 8): string[] {
  const categories = Object.keys(R80_CATEGORY_CONNECTORS);
  const picked: string[] = [];
  const used = new Set<string>();

  for (const cat of categories) {
    const pool = R80_CATEGORY_CONNECTORS[cat];
    if (!pool || pool.length === 0) continue;
    const word = pool[Math.floor(Math.random() * pool.length)];
    if (!used.has(word)) {
      used.add(word);
      picked.push(word);
    }
    if (picked.length >= maxCount) break;
  }

  // maxCount に満たない分を全カテゴリからランダム補充（重複なし）
  const allWords = getAllR80Connectors();
  let guard = 0;
  while (picked.length < maxCount && guard < 40) {
    guard += 1;
    const word = allWords[Math.floor(Math.random() * allWords.length)];
    if (!used.has(word)) {
      used.add(word);
      picked.push(word);
    }
  }

  return picked;
}

export type LogicDirection =
  | 'reason'
  | 'contrast'
  | 'conclusion'
  | 'summary'
  | 'example'
  | 'addition'
  | 'condition'
  | 'action'
  | 'reflection';

export interface ConnectorChipItem {
  word: string;
  direction: LogicDirection;
  shortLabel: string;
  description: string;
}

const DIRECTION_META: Record<
  LogicDirection,
  { shortLabel: string; description: string }
> = {
  reason: { shortLabel: '理由', description: '1文目の「なぜ？」に答える' },
  contrast: { shortLabel: '逆接', description: '視点の切り替え・ギャップを示す' },
  conclusion: { shortLabel: '結論', description: '主張や次の一手へ導く' },
  summary: { shortLabel: '要約', description: '本質をひとことで言い換える' },
  example: { shortLabel: '具体', description: '抽象的な話を現実の例へ落とす' },
  addition: { shortLabel: '追加', description: 'もう一段深い気づきを足す' },
  condition: { shortLabel: '仮定', description: '「もし〜なら」と条件を広げる' },
  action: { shortLabel: '行動', description: 'すぐ動く小さな工夫へつなぐ' },
  reflection: { shortLabel: '内省', description: '気持ちや手応えを穏やかに整える' },
};

const WORD_DIRECTION_MAP: Record<string, LogicDirection> = {
  // 理由
  なぜなら: 'reason',
  というのも: 'reason',
  なぜならば: 'reason',
  根拠になっているのは: 'reason',
  背景には: 'reason',
  きっかけは: 'reason',
  納得できた理由は: 'reason',
  引っかかるのは: 'reason',
  重く感じたのは: 'reason',
  // 逆接・対比
  しかし: 'contrast',
  ところが: 'contrast',
  ただ: 'contrast',
  一方: 'contrast',
  一方で: 'contrast',
  それでも: 'contrast',
  たしかに: 'contrast',
  もちろん: 'contrast',
  とはいえ: 'contrast',
  逆に言えば: 'contrast',
  裏を返せば: 'contrast',
  対照的に: 'contrast',
  それとは別に: 'contrast',
  かえって: 'contrast',
  逆に作用して: 'contrast',
  ただし: 'contrast',
  副作用として: 'contrast',
  噛み合っていないのは: 'contrast',
  決定的な差は: 'contrast',
  ズレが生まれたのは: 'contrast',
  以前と違って: 'contrast',
  昨日と比べれば: 'contrast',
  別の尺度なら: 'contrast',
  逆の立場なら: 'contrast',
  受け手からすれば: 'contrast',
  初心者から見れば: 'contrast',
  // 結論
  だから: 'conclusion',
  そこで: 'conclusion',
  そのため: 'conclusion',
  だからこそ: 'conclusion',
  したがって: 'conclusion',
  結局: 'conclusion',
  結局のところ: 'conclusion',
  そうすれば: 'conclusion',
  結論から言うと: 'conclusion',
  // 要約
  つまり: 'summary',
  要するに: 'summary',
  言い換えれば: 'summary',
  一言で言えば: 'summary',
  突き詰めると: 'summary',
  核心だけ残せば: 'summary',
  短くまとめると: 'summary',
  名前をつけるなら: 'summary',
  問題というより: 'summary',
  本当の問題は: 'summary',
  // 具体
  たとえば: 'example',
  具体的には: 'example',
  実際に: 'example',
  細かく見ると: 'example',
  引きで見ると: 'example',
  分解すると: 'example',
  整理すると: 'example',
  正確に言うなら: 'example',
  事実だけ見ると: 'example',
  // 追加
  さらに: 'addition',
  しかも: 'addition',
  加えて: 'addition',
  とくに: 'addition',
  同じように: 'addition',
  ちなみに: 'addition',
  よく見ると: 'addition',
  意外にも: 'addition',
  そうなると今度は: 'addition',
  小さな変化として: 'addition',
  共有する価値があるのは: 'addition',
  長い目で見れば: 'addition',
  // 仮定・問い
  もし: 'condition',
  仮に: 'condition',
  そもそも: 'condition',
  だとすれば: 'condition',
  はたして: 'condition',
  本当にそうかと言えば: 'condition',
  本当に知りたいのは: 'condition',
  まだ見えないのは: 'condition',
  別の問いを立てるなら: 'condition',
  確かめたいのは: 'condition',
  予想としては: 'condition',
  見落としがちなのは: 'condition',
  盲点だったのは: 'condition',
  抜けていたのは: 'condition',
  聞いてみたいのは: 'condition',
  確認したいのは: 'condition',
  宿題として: 'condition',
  判断材料として: 'condition',
  状況が変われば: 'condition',
  // 行動
  まずは: 'action',
  そのためには: 'action',
  続けるコツは: 'action',
  手始めに: 'action',
  気をつけたいのは: 'action',
  定着させるには: 'action',
  失敗を防ぐには: 'action',
  今すぐできるのは: 'action',
  とりあえず: 'action',
  優先したいのは: 'action',
  逆にやめたいのは: 'action',
  仕組みに任せるなら: 'action',
  環境を変えるなら: 'action',
  実験するなら: 'action',
  先に済ませたいのは: 'action',
  順番を変えると: 'action',
  次もうまくやるには: 'action',
  まずは1分だけ: 'action',
  小さく始めるなら: 'action',
  テンプレ化するなら: 'action',
  ルーティンにすれば: 'action',
  きっかけとして: 'action',
  明日の自分が助かるよう: 'action',
  アップデートするなら: 'action',
  次の振り返りでは: 'action',
  誰かに伝えるなら: 'action',
  柔らかく言えば: 'action',
  相手が知りたいのは: 'action',
  // 内省
  あらためて: 'reflection',
  いまでは: 'reflection',
  前と違うのは: 'reflection',
  見方を変えれば: 'reflection',
  発想を変えれば: 'reflection',
  視座を上げると: 'reflection',
  正直に言うと: 'reflection',
  本音を言えば: 'reflection',
  助かったのは: 'reflection',
  よかった点は: 'reflection',
  腑に落ちたのは: 'reflection',
  モヤっとしたのは: 'reflection',
  冷静に見ると: 'reflection',
  外から見れば: 'reflection',
  大事にしたい軸は: 'reflection',
  判断基準としては: 'reflection',
  自分で持ちたいのは: 'reflection',
  迷うのは: 'reflection',
  揺れているのは: 'reflection',
  少なくとも: 'reflection',
  ひとまず今日は: 'reflection',
  無理なくやるなら: 'reflection',
  今日はまず: 'reflection',
  焦らずに: 'reflection',
  よくやった点は: 'reflection',
  もっとラクにするなら: 'reflection',
  手を抜くとしたら: 'reflection',
  気楽に考えるなら: 'reflection',
  疲れているときは: 'reflection',
  割り切るなら: 'reflection',
  手放してもいいのは: 'reflection',
  区切りをつけるなら: 'reflection',
  急がなくても: 'reflection',
  比べなくていいのは: 'reflection',
  立て直すなら: 'reflection',
  休むとしたら: 'reflection',
  力みすぎず: 'reflection',
  淡々と: 'reflection',
  今日は十分に: 'reflection',
  認めていいのは: 'reflection',
  ほっとしたのは: 'reflection',
  一晩置くと: 'reflection',
  ひとまずこれで: 'reflection',
  むしろ: 'contrast',
};

const CATEGORY_DEFAULT_DIRECTION: Record<string, LogicDirection> = {
  基本: 'summary',
  実践: 'action',
  更新: 'contrast',
  疑問: 'condition',
  意見: 'reason',
  省エネ: 'reflection',
};

export function getConnectorChipMeta(
  word: string,
  fallbackCategory?: string,
): ConnectorChipItem {
  const direction =
    WORD_DIRECTION_MAP[word] ??
    (fallbackCategory ? CATEGORY_DEFAULT_DIRECTION[fallbackCategory] : undefined) ??
    'conclusion';
  const meta = DIRECTION_META[direction];
  return {
    word,
    direction,
    shortLabel: meta.shortLabel,
    description: meta.description,
  };
}

/**
 * 指定カテゴリ（未指定時は全カテゴリ）から、論理の向きが偏りにくいように3つの接続詞チップを返します。
 */
export function pickDirectionalConnectorChips(
  category?: string | null,
  count = 3,
  excludeWords: string[] = [],
): ConnectorChipItem[] {
  const sourcePool =
    category && R80_CATEGORY_CONNECTORS[category]
      ? R80_CATEGORY_CONNECTORS[category]
      : Object.values(R80_CATEGORY_CONNECTORS).flat();

  const excludeSet = new Set(excludeWords);
  const candidates = sourcePool.filter((w) => !excludeSet.has(w));
  const pool = candidates.length >= count ? candidates : [...sourcePool];

  const picked: ConnectorChipItem[] = [];
  const usedWords = new Set<string>();
  const usedDirections = new Set<LogicDirection>();

  // まず論理の向きが被らないように選出
  for (let i = 0; i < 40 && picked.length < count; i += 1) {
    const word = pool[Math.floor(Math.random() * pool.length)];
    if (usedWords.has(word)) continue;
    const item = getConnectorChipMeta(word, category ?? undefined);
    if (usedDirections.has(item.direction)) continue;
    usedWords.add(word);
    usedDirections.add(item.direction);
    picked.push(item);
  }

  // 足りなければ向き重複を許して補充
  for (let i = 0; i < 30 && picked.length < count; i += 1) {
    const word = pool[Math.floor(Math.random() * pool.length)];
    if (usedWords.has(word)) continue;
    usedWords.add(word);
    picked.push(getConnectorChipMeta(word, category ?? undefined));
  }

  return picked;
}
