import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PreviewCard, R80Log } from '../types';
import {
  calculateStreak,
  countPatternUsage,
  countPreviewCardUsage,
  formatDateKey,
  getCharCountEvaluation,
  runLocalSelfCheck,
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
  it('適正文字数・根拠語・文末記号ありのメモで3/3合格になる', () => {
    const text =
      '朝の10分で音読したことで英語の表現がすっと口から出るようになった。なぜなら寝起きは雑念が少なく集中しやすいからだ。明日もコーヒーをいれる前に同じ練習を続ける。';
    const result = runLocalSelfCheck(text);
    assert.equal(result.passedCount, 3);
    assert.ok(result.items.every((item) => item.passed));
  });

  it('短い・根拠語なし・句点なしのメモを正しく指摘する', () => {
    const result = runLocalSelfCheck('今日はたのしかった');
    assert.equal(result.passedCount, 0);
    assert.ok(result.items.every((item) => !item.passed));
  });
});
