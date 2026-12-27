/**
 * R80（2文・80字以内・2文目の先頭に接続詞）本番プロンプト用の接続詞・接続語ライブラリ。
 * 全量を一度にAIへ渡すと偏りや迷いが出やすいため、6カテゴリごとに代表例を整理し、
 * 毎回バランスよくランダムに数語をヒントとして渡します。
 */
export const R80_CATEGORY_CONNECTORS: Record<string, readonly string[]> = {
  基本: [
    'なぜなら',
    'つまり',
    'たとえば',
    'さらに',
    '要するに',
    '具体的には',
    'とくになぜなら',
    '一言で言えば',
    'ちなみに',
    'あらためて',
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
    '気をつけたいのは',
  ],
  更新: [
    'しかし',
    'ところが',
    '一方',
    '言い換えれば',
    'いまでは',
    '逆に言えば',
    '裏を返せば',
    '前と違うのは',
    '見方を変えれば',
    'とはいえ',
  ],
  疑問: [
    'なぜなら',
    'もし',
    '仮に',
    'ただ',
    'そもそも',
    'だとすれば',
    'はたして',
    '本当に知りたいのは',
    'まだ見えないのは',
    '背景には',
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
    '納得できた理由は',
    '誰かに伝えるなら',
  ],
  省エネ: [
    'なぜなら',
    'つまり',
    'だから',
    'ただ',
    '少なくとも',
    'ひとまず今日は',
    '無理なくやるなら',
    '今日はまず',
    '焦らずに',
    'よくやった点は',
  ],
};

export const R80_CORE_CONNECTORS = [
  'なぜなら',
  'しかし',
  'だから',
  'つまり',
  'たとえば',
  'そこで',
  '一方',
  'さらに',
] as const;

/**
 * 6カテゴリから偏りなく1〜2語ずつピックアップし、AIプロンプト用の接続詞ヒント配列を返します。
 */
export function pickR80ConnectorHints(maxCount = 8): string[] {
  const categories = Object.keys(R80_CATEGORY_CONNECTORS);
  const picked: string[] = [];
  const used = new Set<string>();

  for (const cat of categories) {
    const pool = R80_CATEGORY_CONNECTORS[cat];
    if (!pool || pool.length === 0) continue;
    const candidate = pool[Math.floor(Math.random() * pool.length)];
    // 念のためクリーンな1語だけ採用
    const word = candidate === 'とくになぜなら' ? 'とくに' : candidate;
    if (!used.has(word)) {
      used.add(word);
      picked.push(word);
    }
    if (picked.length >= maxCount) break;
  }

  for (const fallback of R80_CORE_CONNECTORS) {
    if (picked.length >= maxCount) break;
    if (!used.has(fallback)) {
      used.add(fallback);
      picked.push(fallback);
    }
  }

  return picked;
}
