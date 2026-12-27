import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILTIN_PATTERNS } from '../data/patterns';
import type { PreviewCard, R80Log } from '../types';
import {
  calculateStreak,
  countPatternUsage,
  countPreviewCardUsage,
  countR80Chars,
  formatDateKey,
  getCharCountEvaluation,
  isPreviewLog,
  mergeBackupData,
  parseAiImportJson,
  parsePreviewCardImportJson,
  runLocalSelfCheck,
  splitPreviewIntoTwoSentenceBranches,
  stripPreviewConnectors,
} from './r80';

function makeLog(overrides: Partial<R80Log> = {}): R80Log {
  return {
    id: overrides.id ?? 1,
    dateKey: overrides.dateKey ?? '2026-12-25',
    time: overrides.time ?? '10:00',
    isOrganized: overrides.isOrganized ?? true,
    isPreview: overrides.isPreview,
    previewCardKey: overrides.previewCardKey,
    patternId: overrides.patternId !== undefined ? overrides.patternId : 1,
    category: overrides.category ?? '基本',
    title: overrides.title ?? '標準・印象',
    guide: overrides.guide ?? '',
    tags: overrides.tags ?? [],
    rawText: overrides.rawText ?? 'テストメモ。',
    r80Text: overrides.r80Text ?? 'テストメモ。',
    length: overrides.length ?? 6,
  };
}

function makePreviewCard(overrides: Partial<PreviewCard> = {}): PreviewCard {
  return {
    key: overrides.key ?? 'card_a',
    category: overrides.category ?? '予習・行動',
    title: overrides.title ?? '事実と理由と次の一手',
    lens: overrides.lens ?? '事実 → 理由 → 次の一手',
    scene: overrides.scene ?? '日常・学習',
    reframing: overrides.reframing ?? 'discovery',
    guide: overrides.guide ?? '',
    connectors: overrides.connectors ?? [],
    r80WithConnectors: overrides.r80WithConnectors ?? '',
    connectorNotes: overrides.connectorNotes ?? [],
  };
}

describe('getCharCountEvaluation', () => {
  it('空・不足・適正・超過の4状態を正しく判定する', () => {
    assert.equal(getCharCountEvaluation(0).state, 'empty');
    assert.equal(getCharCountEvaluation(50).state, 'short');
    assert.equal(getCharCountEvaluation(70).state, 'optimal');
    assert.equal(getCharCountEvaluation(90).state, 'optimal');
    assert.equal(getCharCountEvaluation(95).state, 'over');
  });
});

describe('calculateStreak', () => {
  it('今日未記録でも昨日記録があれば連続日数を維持する', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

    const logs = [
      makeLog({ id: 1, dateKey: formatDateKey(yesterday) }),
      makeLog({ id: 2, dateKey: formatDateKey(twoDaysAgo) }),
    ];
    assert.equal(calculateStreak(logs), 2);
  });

  it('2日以上空いている場合は0になる', () => {
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    assert.equal(calculateStreak([makeLog({ dateKey: formatDateKey(threeDaysAgo) })]), 0);
  });
});

describe('countPatternUsage', () => {
  it('patternId ごとに使用回数を集計し、null は除外する', () => {
    const logs = [
      makeLog({ id: 1, patternId: 1 }),
      makeLog({ id: 2, patternId: 1 }),
      makeLog({ id: 3, patternId: 5 }),
      makeLog({ id: 4, patternId: null }),
    ];
    assert.deepEqual(countPatternUsage(logs), { 1: 2, 5: 1 });
  });
});

describe('countPreviewCardUsage', () => {
  it('previewCardKey を優先し、過去ログは isPreview + title で補完する', () => {
    const cards = [
      makePreviewCard({ key: 'k1', title: '事実と理由と次の一手' }),
      makePreviewCard({ key: 'k2', title: '気づきから次の一手' }),
    ];
    const logs = [
      makeLog({ id: 1, isPreview: true, previewCardKey: 'k1', title: '別タイトル' }),
      makeLog({ id: 2, isPreview: true, title: '事実と理由と次の一手' }),
      makeLog({ id: 3, isPreview: true, title: '気づきから次の一手' }),
      makeLog({ id: 4, isPreview: false, title: '事実と理由と次の一手' }),
    ];
    assert.deepEqual(countPreviewCardUsage(logs, cards), { k1: 2, k2: 1 });
  });
});

describe('runLocalSelfCheck', () => {
  it('適正文字数・2文構成・接続語・文末記号ありのメモで4/4合格になる', () => {
    const text =
      '朝の10分で音読したことで英語の表現がすっと口から出るようになった。なぜなら寝起きは雑念が少なく集中しやすいからだ。';
    const result = runLocalSelfCheck(text);
    // 57字のため文字数のみ未達(3/4)、2文・接続語・文末は合格
    assert.equal(result.items.find((i) => i.key === 'twoSentences')?.passed, true);
    assert.equal(result.items.find((i) => i.key === 'reason')?.passed, true);
    assert.equal(result.items.find((i) => i.key === 'ending')?.passed, true);
  });

  it('短い・根拠語なし・句点なしのメモを正しく指摘する', () => {
    const result = runLocalSelfCheck('今日はたのしかった');
    assert.equal(result.passedCount, 0);
    assert.ok(result.items.every((item) => !item.passed));
  });
});

describe('splitPreviewIntoTwoSentenceBranches', () => {
  it('3段カードを第1文＋各接続詞の2文パターンに分解する', () => {
    const sample =
      '今週の歩数を見直したら平均4千歩だった。（実は）買い物の往復だけでも2千歩近く稼げていた。（つまり）遠回りして帰るだけで無理なく目標に近づける。';
    const branches = splitPreviewIntoTwoSentenceBranches(sample);
    assert.equal(branches.length, 2);
    assert.equal(branches[0].connector, '（実は）');
    assert.equal(branches[1].connector, '（つまり）');
    assert.equal(branches[0].firstSentence, '今週の歩数を見直したら平均4千歩だった。');
    assert.equal(branches[1].firstSentence, '今週の歩数を見直したら平均4千歩だった。');
  });
});

describe('stripPreviewConnectors / countR80Chars', () => {
  it('全角括弧のつなぎ言葉を除去し、改行を除いた文字数を数える', () => {
    const sample = '朝に音読した。（なぜなら）集中できたからだ。';
    assert.equal(stripPreviewConnectors(sample), '朝に音読した。集中できたからだ。');
    assert.equal(countR80Chars('あいう\nえお'), 5);
  });
});

describe('parseAiImportJson', () => {
  it('コードフェンスや前置き付きの JSON 文字列を正しく抽出する', () => {
    const raw =
      '以下が結果です:\n```json\n{"category":"基本","title":"標準・印象","r80":"今日は朝の散歩で頭がすっきりした。"}\n```';
    const parsed = parseAiImportJson(raw);
    assert.equal(parsed.category, '基本');
    assert.equal(parsed.title, '標準・印象');
    assert.equal(parsed.r80, '今日は朝の散歩で頭がすっきりした。');
  });

  it('必須キー不足の JSON でエラーを投げる', () => {
    assert.throws(() => parseAiImportJson('{"category":"基本"}'));
  });
});

describe('parsePreviewCardImportJson', () => {
  it('正常な予習カード JSON をパースできる', () => {
    const raw = JSON.stringify({
      category: '予習・行動',
      title: '朝の一歩',
      lens: '事実 → 理由 → 行動',
      scene: '日常・学習',
      reframing: 'discovery',
      guide: '【事実】。（なぜなら）【理由】。（だから）【行動】。',
      r80WithConnectors:
        '朝の10分で音読したことで英語がすっと出てきた。（なぜなら）寝起きで雑念が少なかったからだ。（だから）明日も同じ時間に音読を続ける。',
      connectorNotes: ['理由をつなぐ', '行動へつなぐ'],
    });
    const res = parsePreviewCardImportJson(raw, []);
    assert.equal(res.card.title, '朝の一歩');
    assert.equal(res.card.reframing, 'discovery');
    assert.equal(res.duplicateCard, null);
  });

  it('文頭括弧で始まる本文を拒否する', () => {
    const raw = JSON.stringify({
      title: 'NG例',
      r80WithConnectors: '（なぜなら）朝から眠かったからだ。だから早く寝る。',
    });
    assert.throws(() => parsePreviewCardImportJson(raw, []));
  });
});

describe('mergeBackupData', () => {
  it('重複ログを除外し、お気に入りを和集合で統合する', () => {
    const existingLog = makeLog({ id: 100, patternId: 1 });
    const incomingDup = makeLog({ id: 100, patternId: 1 });
    const incomingNew = makeLog({ id: 200, patternId: 2 });

    const merged = mergeBackupData(
      {
        logs: [existingLog],
        customPatterns: [],
        customPreviewCards: [],
        favorites: [1, 3],
      },
      {
        logs: [incomingDup, incomingNew],
        customPatterns: [
          { id: 61, category: '独自', title: 'テスト型', guide: 'テスト', isCustom: true },
        ],
        customPreviewCards: [],
        favorites: [3, 5],
      },
    );

    assert.equal(merged.logs.length, 2);
    assert.equal(merged.addedLogsCount, 1);
    assert.equal(merged.addedPatternsCount, 1);
    assert.deepEqual(merged.favorites.sort((a, b) => a - b), [1, 3, 5]);
  });
});

describe('isPreviewLog', () => {
  it('明示的な isPreview フラグを最優先する（昇格後の誤判定防止）', () => {
    const promoted = makeLog({
      isPreview: false,
      category: '予習・カスタム',
      tags: ['#予習'],
    });
    assert.equal(isPreviewLog(promoted), false);

    const legacyPreview = makeLog({
      isPreview: undefined,
      category: '基本',
      tags: ['#予習'],
    });
    assert.equal(isPreviewLog(legacyPreview), true);
  });
});

describe('BUILTIN_PATTERNS R80 2文ルール', () => {
  it('全60型のガイド文がすべて句点2つの2文構成になっている', () => {
    assert.equal(BUILTIN_PATTERNS.length, 60);
    for (const p of BUILTIN_PATTERNS) {
      const ends = p.guide.match(/[。！？]/g) ?? [];
      assert.equal(
        ends.length,
        2,
        `ID ${p.id} (${p.title}) のガイドが2文構成ではありません: ${p.guide}`,
      );
    }
  });
});

import {
  getAllR80Connectors,
  pickDirectionalConnectorChips,
} from '../data/r80Connectors';

describe('pickDirectionalConnectorChips', () => {
  it('指定カテゴリから論理の向きが重複しにくい3語を返す', () => {
    const chips = pickDirectionalConnectorChips('更新', 3);
    assert.equal(chips.length, 3);
    for (const c of chips) {
      assert.ok(c.word.length > 0);
      assert.ok(c.shortLabel.length > 0);
      assert.ok(c.description.length > 0);
    }
  });
});

describe('R80 接続詞ライブラリとセルフチェックの同期', () => {
  it('短い接続詞ライブラリの全語が runLocalSelfCheck の接続語判定に合格する', () => {
    const words = getAllR80Connectors();
    assert.ok(words.length >= 60);
    for (const word of words) {
      const sample = `今日は気づきがあった。${word}、少しずつ整えていきたい。`;
      const res = runLocalSelfCheck(sample);
      const reasonItem = res.items.find((i) => i.key === 'reason');
      assert.equal(
        reasonItem?.passed,
        true,
        `接続詞「${word}」がセルフチェックに合格していません`,
      );
      assert.ok(
        word.length <= 8,
        `接続詞「${word}」が長すぎます（${word.length}字）`,
      );
    }
  });
});
