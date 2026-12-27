import { DEFAULT_FAVORITE_IDS } from '../data/patterns';
import {
  getAllR80ConnectorMatchWords,
  pickR80ConnectorHints,
} from '../data/r80Connectors';
import type {
  AiImportResult,
  AiTargetApp,
  AppSettings,
  BackupPayload,
  CharCountState,
  PreviewAudience,
  PreviewCard,
  R80Log,
  R80Pattern,
  ReframeType,
} from '../types';

const STORAGE_KEYS = {
  LOGS: 'r80_voice_habit_logs_v2',
  CUSTOM_PATTERNS: 'r80_voice_habit_custom_patterns_v2',
  CUSTOM_PREVIEW_CARDS: 'r80_voice_habit_custom_preview_cards_v1',
  RECENT_PREVIEWS: 'r80_voice_habit_recent_previews_v1',
  PREVIEW_AUDIENCE: 'r80_voice_habit_preview_audience_v1',
  FAVORITES: 'r80_voice_habit_favorites_v2',
  RECENT_PATTERNS: 'r80_voice_habit_recent_patterns_v1',
  SETTINGS: 'r80_voice_habit_settings_v1',
} as const;

// GitHub Pages 等の静的ホスティングビルド時は初期状態で AI 判定を OFF にする
const IS_STATIC_HOSTING = import.meta.env?.VITE_STATIC_HOSTING === 'true';

export const AI_TARGET_OPTIONS: ReadonlyArray<{
  key: AiTargetApp;
  label: string;
  url: string | null;
}> = [
  { key: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app' },
  { key: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { key: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { key: 'none', label: '表示しない', url: null },
];

export const DEFAULT_SETTINGS: AppSettings = {
  aiDecisionEnabled: !IS_STATIC_HOSTING,
  largeText: false,
  textScale: 'normal',
  simpleMode: false,
  aiTargetApp: 'gemini',
};

export function normalizeTag(raw: string): string {
  const cleaned = raw.trim().replace(/^#+/, '').replace(/\s+/g, '');
  if (!cleaned) return '';
  return `#${cleaned}`;
}

export function countR80Chars(text: string): number {
  return text.replace(/\r?\n/g, '').length;
}

export function stripPreviewConnectors(text: string): string {
  return String(text || '').replace(/（[^）]+）/g, '');
}

export function isPreviewLog(log: R80Log): boolean {
  if (typeof log.isPreview === 'boolean') {
    return log.isPreview;
  }
  return Boolean(
    log.category.startsWith('予習') || log.tags.includes('#予習'),
  );
}

export function getCharCountEvaluation(count: number): {
  state: CharCountState;
  message: string;
  progressPercent: number;
} {
  const progressPercent = Math.min(100, Math.round((count / 80) * 100));
  if (count === 0) {
    return {
      state: 'empty',
      message: '80字以内の2文が基本（音声では70〜90字目安）',
      progressPercent: 0,
    };
  }
  if (count < 70) {
    return {
      state: 'short',
      message: `あと${70 - count}字ほど足すと目安（70〜90字）に届きます`,
      progressPercent,
    };
  }
  if (count <= 90) {
    return {
      state: 'optimal',
      message:
        count <= 80
          ? 'ちょうど良いR80の長さです（80字以内）'
          : '音声入力の良い長さです（目標80字前後）',
      progressPercent,
    };
  }
  return {
    state: 'over',
    message: `あと${count - 80}字ほど絞ると80字以内に収まります`,
    progressPercent: 100,
  };
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function calculateStreak(logs: R80Log[]): number {
  if (logs.length === 0) return 0;

  const uniqueDates = new Set(logs.map((log) => log.dateKey));
  const now = new Date();
  const todayKey = formatDateKey(now);

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!uniqueDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDates.has(formatDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDates.has(formatDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function buildAiPrompt(rawText: string, allPatterns: R80Pattern[]): string {
  const patternList = allPatterns
    .map((p) => `${p.id}. ${p.category} / ${p.title}：${p.guide}`)
    .join('\n');
  const connectorHints = pickR80ConnectorHints(8).join('、');

  return `あなたはR80（2文・80字以内の構造化メモ）の編集者です。
以下の【音声入力】を読み、次のいずれかを行ってください。

1. 【既存の型】に当てはまるものがあれば1つ選ぶ（isNew: false）。
2. しっくりこない場合は、新しい型を1つ作成する（isNew: true）。

【R80の基本ルール（必須）】
- r80 は必ず「80字以内の2文構成」（句点「。」が2つ、目安は1文40字前後）にすること。
- 2文目の先頭には必ず文脈に合った接続詞・接続語を入れること。
- 今回の接続詞ヒント（文脈に合うものがあれば活用、他も可）: ${connectorHints}

出力は必ず以下のJSON形式だけにしてください（前後の説明文は不要です）。
{
  "isNew": false,
  "category": "カテゴリ名",
  "title": "短い題名",
  "guide": "〇〇だ。なぜなら、〜からだ。（2文の穴埋め形式）",
  "r80": "80字以内の2文構成（2文目の先頭に接続詞を入れた自然なR80）"
}

【音声入力】
${rawText}

【既存の型】
${patternList}`;
}

export function parseAiImportJson(input: string): AiImportResult {
  const firstBrace = input.indexOf('{');
  const lastBrace = input.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('JSONオブジェクト（{ ... }）が見つかりませんでした。');
  }

  const jsonString = input.slice(firstBrace, lastBrace + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('JSONの構文を解析できませんでした。貼り付け内容を確認してください。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSONオブジェクトの形式が正しくありません。');
  }

  const obj = parsed as Record<string, unknown>;
  const category = typeof obj.category === 'string' ? obj.category.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const r80 = typeof obj.r80 === 'string' ? obj.r80.trim() : '';
  const guide = typeof obj.guide === 'string' ? obj.guide.trim() : '';
  const isNew = Boolean(obj.isNew);

  if (!category || !title || !r80) {
    throw new Error('必須キー（category, title, r80）が不足しています。');
  }

  return {
    isNew,
    category,
    title,
    guide: guide || `${title}は〇〇だ。なぜなら、〜からだ。`,
    r80,
  };
}

export function buildExternalPreviewPrompt(): string {
  return [
    'あなたはR80（80字前後の構造化メモ）の予習カード作成アシスタントです。',
    '以下の条件を満たす予習カードを1件生成し、JSON形式のみで出力してください。',
    '',
    '【条件】',
    '- 文頭（書き出し）には（）付きのつなぎ言葉を絶対に置かないこと。つなぎ言葉は文と文の境目だけに配置すること。',
    '- 曜日や順番による固定ローテーションは禁止し、ランダムに思考の切り口（lens）とつなぎ言葉（connectors）を1組選ぶ。',
    '- 失敗・迷い・疲労などのマイナス要素は否定で終えず、discovery（気づき・確認）／growth（伸びしろ・予防）／care（いたわり・調整）のいずれかへ現実的にリフレーミングする。',
    '- r80WithConnectors は 70〜90字、括弧付きつなぎ言葉を除いた本文（r80）は 60〜85字 に収める。',
    '- connectorNotes に、選んだつなぎ言葉の使い分けメモを2点簡潔に記載する。',
    '',
    '【出力JSON形式（Section 4.4 準拠）】',
    '{',
    '  "isNew": false,',
    '  "category": "予習・行動",',
    '  "title": "事実と理由と次の一手",',
    '  "guide": "【事実】。（なぜなら）【理由】からだ。（だから）【次の一手】。",',
    '  "r80": "60〜85字の本文（（）なし）",',
    '  "preview": {',
    '    "lens": "事実 → 理由 → 次の一手",',
    '    "reframing": "discovery",',
    '    "scene": "日常・学習",',
    '    "connectors": ["（なぜなら）", "（だから）"],',
    '    "r80WithConnectors": "70〜90字のつなぎ言葉付き本文",',
    '    "lengthPlain": 65,',
    '    "lengthWithConnectors": 76,',
    '    "connectorNotes": [',
    '      "理由をつなぐ：（なぜなら）（文末は「〜からだ」とセットにすると整います）",',
    '      "行動へつなぐ：理由を受けて自然に決めたことなら（だから）、対策や工夫を打つなら（そこで）がしっくりきます。"',
    '    ]',
    '  }',
    '}',
  ].join('\n');
}

export function buildPreviewCardJsonPayload(card: PreviewCard): Record<string, unknown> {
  const r80Plain = stripPreviewConnectors(card.r80WithConnectors);
  return {
    isNew: false,
    category: card.category,
    title: card.title,
    guide: card.guide,
    r80: r80Plain,
    preview: {
      lens: card.lens,
      reframing: card.reframing,
      scene: card.scene,
      connectors: card.connectors,
      r80WithConnectors: card.r80WithConnectors,
      lengthPlain: countR80Chars(r80Plain),
      lengthWithConnectors: countR80Chars(card.r80WithConnectors),
      connectorNotes: card.connectorNotes,
    },
  };
}

function normalizeReframeType(raw: unknown): ReframeType {
  if (raw === 'discovery' || raw === 'growth' || raw === 'care') return raw;
  return 'discovery';
}

export interface PreviewCardImportResult {
  card: PreviewCard;
  lenWith: number;
  lenPlain: number;
  warnings: string[];
  duplicateCard: PreviewCard | null;
}

function normalizeCompareText(value: string): string {
  return value.replace(/\s+/g, '').trim();
}

export function parsePreviewCardImportJson(
  input: string,
  existingCards: PreviewCard[] = [],
): PreviewCardImportResult {
  const cleaned = input
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('JSONオブジェクト（{ ... }）が見つかりませんでした。');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  } catch {
    throw new Error('JSONの構文を解析できませんでした。貼り付け内容を確認してください。');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSONオブジェクトの形式が正しくありません。');
  }

  const obj = parsed as Record<string, unknown>;
  const pv =
    obj.preview && typeof obj.preview === 'object'
      ? (obj.preview as Record<string, unknown>)
      : obj;

  const rawCategory =
    typeof obj.category === 'string' && obj.category.trim()
      ? obj.category.trim()
      : '予習・カスタム';
  const category = rawCategory.startsWith('予習') ? rawCategory : `予習・${rawCategory}`;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const lens =
    (typeof pv.lens === 'string' && pv.lens.trim()) ||
    (typeof pv.lensTitle === 'string' && pv.lensTitle.trim()) ||
    title;
  const scene =
    typeof pv.scene === 'string' && pv.scene.trim() ? pv.scene.trim() : '日常・練習';
  const reframing = normalizeReframeType(pv.reframing ?? pv.reframeType);
  const r80WithConnectors =
    (typeof pv.r80WithConnectors === 'string' && pv.r80WithConnectors.trim()) ||
    (typeof obj.r80 === 'string' && obj.r80.trim()) ||
    '';
  const guide =
    (typeof obj.guide === 'string' && obj.guide.trim()) ||
    (lens ? `【${lens}】の流れで80字前後にまとめる。` : '');

  if (!title || !r80WithConnectors) {
    throw new Error('必須項目（title / r80WithConnectors または r80）が不足しています。');
  }

  // 文頭括弧ルール検証（先頭から括弧付きつなぎ言葉で始めない）
  if (/^[（(][^）)]+[）)]/.test(r80WithConnectors)) {
    throw new Error(
      '文頭に括弧つきのつなぎ言葉が入っています。文頭の「（…）」を外してから取り込んでください。',
    );
  }

  const lenWith = countR80Chars(r80WithConnectors);
  const plainText = stripPreviewConnectors(r80WithConnectors);
  const lenPlain = countR80Chars(plainText);

  const warnings: string[] = [];
  if (lenWith < 70 || lenWith > 90) {
    warnings.push(`つなぎ言葉付きの文字数が ${lenWith}字 です（適正目安：70〜90字）。`);
  }
  if (lenPlain < 60 || lenPlain > 85) {
    warnings.push(`本文のみの文字数が ${lenPlain}字 です（目安：60〜85字）。`);
  }

  // 既存カードとの重複チェック（タイトル＋本文、またはカテゴリ＋タイトルの一致）
  const normCat = normalizeCompareText(category);
  const normTitle = normalizeCompareText(title);
  const normBody = normalizeCompareText(r80WithConnectors);
  const duplicateCard =
    existingCards.find((c) => {
      const sameTitleAndBody =
        normalizeCompareText(c.title) === normTitle &&
        normalizeCompareText(c.r80WithConnectors) === normBody;
      const sameCatAndTitle =
        normalizeCompareText(c.category) === normCat &&
        normalizeCompareText(c.title) === normTitle;
      return sameTitleAndBody || sameCatAndTitle;
    }) ?? null;

  const extractedConnectors = Array.from(
    new Set(r80WithConnectors.match(/（[^）]+）/g) ?? []),
  );
  const connectors =
    Array.isArray(pv.connectors) && pv.connectors.length > 0
      ? pv.connectors.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : extractedConnectors;

  const connectorNotes =
    Array.isArray(pv.connectorNotes) && pv.connectorNotes.length > 0
      ? pv.connectorNotes
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim())
      : connectors.length > 0
        ? [`使ったつなぎ言葉：${connectors.join(' / ')} の前後で流れを切り替えます。`]
        : ['文と文の境目に理由や行動のつなぎ言葉を入れると80字で締まります。'];

  const card: PreviewCard = {
    key: `custom_preview_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category,
    title,
    lens: lens || title,
    scene,
    reframing,
    guide,
    connectors,
    r80WithConnectors,
    connectorNotes,
    isCustom: true,
  };

  return {
    card,
    lenWith,
    lenPlain,
    warnings,
    duplicateCard,
  };
}

export function buildMarkdownExport(logs: R80Log[]): string {
  const grouped = new Map<string, R80Log[]>();
  for (const log of logs) {
    const existing = grouped.get(log.dateKey) ?? [];
    existing.push(log);
    grouped.set(log.dateKey, existing);
  }

  const sortedDates = Array.from(grouped.keys()).sort((a, b) => b.localeCompare(a));
  const sections: string[] = [];

  for (const dateKey of sortedDates) {
    const dayLogs = grouped.get(dateKey) ?? [];
    const lines = [`## ${dateKey}（${dayLogs.length}件）`];
    for (const log of dayLogs) {
      const tags = log.tags.join(' ');
      const body = log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
      const charLen = countR80Chars(body);
      lines.push(`- ${log.time} ${tags}（${charLen}字）`);
      lines.push(`  - ${body.replace(/\r?\n/g, ' ')}`);
      if (log.isOrganized && log.r80Text && log.rawText && log.rawText !== log.r80Text) {
        lines.push(`  - 原文: ${log.rawText.replace(/\r?\n/g, ' ')}`);
      }
    }
    sections.push(lines.join('\n'));
  }

  return sections.join('\n\n');
}

export function loadStoredLogs(): R80Log[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as R80Log[];
  } catch {
    return [];
  }
}

export function saveStoredLogs(logs: R80Log[]): void {
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
}

export function loadStoredCustomPatterns(): R80Pattern[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_PATTERNS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as R80Pattern[];
  } catch {
    return [];
  }
}

export function saveStoredCustomPatterns(patterns: R80Pattern[]): void {
  localStorage.setItem(STORAGE_KEYS.CUSTOM_PATTERNS, JSON.stringify(patterns));
}

export function loadStoredCustomPreviewCards(): PreviewCard[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_PREVIEW_CARDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c): c is PreviewCard =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as PreviewCard).key === 'string' &&
          typeof (c as PreviewCard).title === 'string' &&
          typeof (c as PreviewCard).r80WithConnectors === 'string',
      )
      .map((c) => ({ ...c, isCustom: true }));
  } catch {
    return [];
  }
}

export function saveStoredCustomPreviewCards(cards: PreviewCard[]): void {
  localStorage.setItem(STORAGE_KEYS.CUSTOM_PREVIEW_CARDS, JSON.stringify(cards));
}

export function loadStoredRecentPreviewKeys(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT_PREVIEWS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((k): k is string => typeof k === 'string').slice(-3);
  } catch {
    return [];
  }
}

export function saveStoredRecentPreviewKeys(keys: string[]): void {
  localStorage.setItem(STORAGE_KEYS.RECENT_PREVIEWS, JSON.stringify(keys.slice(-3)));
}

export function loadStoredFavorites(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    if (!raw) return [...DEFAULT_FAVORITE_IDS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_FAVORITE_IDS];
    return Array.from(
      new Set(parsed.filter((id): id is number => typeof id === 'number')),
    );
  } catch {
    return [...DEFAULT_FAVORITE_IDS];
  }
}

export function saveStoredFavorites(favorites: number[]): void {
  localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favorites));
}

export function loadStoredRecentPatternIds(initialLogs: R80Log[]): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT_PATTERNS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = Array.from(
          new Set(parsed.filter((id): id is number => typeof id === 'number')),
        ).slice(0, 5);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch {
    // Fallback to deriving from existing logs + defaults
  }

  const seeded: number[] = [];
  for (const log of initialLogs) {
    if (typeof log.patternId === 'number' && !seeded.includes(log.patternId)) {
      seeded.push(log.patternId);
      if (seeded.length >= 5) break;
    }
  }
  for (const defaultId of DEFAULT_FAVORITE_IDS) {
    if (seeded.length >= 5) break;
    if (!seeded.includes(defaultId)) {
      seeded.push(defaultId);
    }
  }
  return seeded.slice(0, 5);
}

export function saveStoredRecentPatternIds(patternIds: number[]): void {
  localStorage.setItem(
    STORAGE_KEYS.RECENT_PATTERNS,
    JSON.stringify(patternIds.slice(0, 5)),
  );
}

export function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const largeText =
      typeof parsed.largeText === 'boolean'
        ? parsed.largeText
        : DEFAULT_SETTINGS.largeText;
    const textScale =
      parsed.textScale === 'normal' ||
      parsed.textScale === 'large' ||
      parsed.textScale === 'xlarge' ||
      parsed.textScale === 'xxlarge'
        ? parsed.textScale
        : largeText
          ? 'large'
          : 'normal';
    const aiTargetApp: AiTargetApp =
      parsed.aiTargetApp === 'gemini' ||
      parsed.aiTargetApp === 'chatgpt' ||
      parsed.aiTargetApp === 'claude' ||
      parsed.aiTargetApp === 'none'
        ? parsed.aiTargetApp
        : 'gemini';
    return {
      aiDecisionEnabled:
        typeof parsed.aiDecisionEnabled === 'boolean'
          ? parsed.aiDecisionEnabled
          : DEFAULT_SETTINGS.aiDecisionEnabled,
      largeText: textScale !== 'normal',
      textScale,
      simpleMode:
        typeof parsed.simpleMode === 'boolean'
          ? parsed.simpleMode
          : DEFAULT_SETTINGS.simpleMode,
      aiTargetApp,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveStoredSettings(settings: AppSettings): void {
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

export function getPreviewCardAudience(
  card: PreviewCard,
): Exclude<PreviewAudience, 'all'> {
  if (card.audience === 'kids' || card.audience === 'general' || card.audience === 'senior') {
    return card.audience;
  }
  if (
    card.key.startsWith('kids_') ||
    card.scene.startsWith('子ども') ||
    card.scene.startsWith('こども')
  ) {
    return 'kids';
  }
  if (card.key.startsWith('senior_') || card.scene.startsWith('くらし・')) {
    return 'senior';
  }
  return 'general';
}

export function loadStoredPreviewAudience(): PreviewAudience {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PREVIEW_AUDIENCE);
    if (raw === 'all' || raw === 'kids' || raw === 'general' || raw === 'senior') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'all';
}

export function saveStoredPreviewAudience(audience: PreviewAudience): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PREVIEW_AUDIENCE, audience);
  } catch {
    // ignore storage errors
  }
}

export function createBackupPayload(
  favorites: number[],
  customPatterns: R80Pattern[],
  logs: R80Log[],
  customPreviewCards: PreviewCard[] = [],
): BackupPayload {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    favorites,
    customPatterns,
    customPreviewCards,
    logs,
  };
}

export function validateBackupPayload(data: unknown): {
  exportedAt: string | null;
  favorites: number[];
  customPatterns: R80Pattern[];
  customPreviewCards: PreviewCard[];
  logs: R80Log[];
} {
  if (!data || typeof data !== 'object') {
    throw new Error('バックアップJSONの形式が正しくありません。');
  }

  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.logs)) {
    throw new Error('記録データ（logs）が見つかりませんでした。');
  }

  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
      ? obj.exportedAt.trim()
      : null;

  const favorites = Array.isArray(obj.favorites)
    ? Array.from(
        new Set(obj.favorites.filter((id): id is number => typeof id === 'number')),
      )
    : [...DEFAULT_FAVORITE_IDS];

  // Support both `customPatterns` and `patterns` keys from v1/v2 specs
  const rawPatterns = Array.isArray(obj.customPatterns)
    ? obj.customPatterns
    : Array.isArray(obj.patterns)
      ? obj.patterns.filter(
          (p): p is R80Pattern =>
            Boolean(p) && typeof p === 'object' && Boolean((p as R80Pattern).isCustom),
        )
      : [];

  const customPatterns: R80Pattern[] = rawPatterns
    .filter(
      (p): p is R80Pattern =>
        Boolean(p) &&
        typeof p === 'object' &&
        typeof (p as R80Pattern).id === 'number' &&
        typeof (p as R80Pattern).category === 'string' &&
        typeof (p as R80Pattern).title === 'string',
    )
    .map((p) => ({
      id: p.id,
      category: p.category,
      title: p.title,
      guide: typeof p.guide === 'string' ? p.guide : '',
      isCustom: true,
    }));

  const customPreviewCards: PreviewCard[] = Array.isArray(obj.customPreviewCards)
    ? obj.customPreviewCards
        .filter(
          (c): c is PreviewCard =>
            Boolean(c) &&
            typeof c === 'object' &&
            typeof (c as PreviewCard).key === 'string' &&
            typeof (c as PreviewCard).title === 'string' &&
            typeof (c as PreviewCard).r80WithConnectors === 'string',
        )
        .map((c) => ({
          key: c.key,
          category: typeof c.category === 'string' ? c.category : '予習・カスタム',
          title: c.title,
          lens: typeof c.lens === 'string' ? c.lens : c.title,
          scene: typeof c.scene === 'string' ? c.scene : '日常・練習',
          reframing: normalizeReframeType(c.reframing),
          guide: typeof c.guide === 'string' ? c.guide : '',
          connectors: Array.isArray(c.connectors)
            ? c.connectors.filter((x): x is string => typeof x === 'string')
            : [],
          r80WithConnectors: c.r80WithConnectors,
          connectorNotes: Array.isArray(c.connectorNotes)
            ? c.connectorNotes.filter((x): x is string => typeof x === 'string')
            : [],
          isCustom: true,
        }))
    : [];

  const logs: R80Log[] = obj.logs
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && typeof (item as Record<string, unknown>).rawText === 'string',
    )
    .map((item, idx) => {
      const rawText = String(item.rawText);
      const r80Text = typeof item.r80Text === 'string' ? item.r80Text : '';
      const isOrganized = Boolean(item.isOrganized);
      const category =
        typeof item.category === 'string' && item.category
          ? item.category
          : isOrganized
            ? 'その他'
            : '未整理';
      const title =
        typeof item.title === 'string' && item.title
          ? item.title
          : isOrganized
            ? '整理済み'
            : 'フリー入力';
      const tags = Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string')
        : isOrganized
          ? [`#${category}`, `#${title}`]
          : ['#未整理'];
      const isPreview =
        typeof item.isPreview === 'boolean'
          ? item.isPreview
          : Boolean(category.startsWith('予習') || tags.includes('#予習'));

      return {
        id:
          typeof item.id === 'number'
            ? item.id
            : Number(item.id) || Date.now() + idx,
        dateKey:
          typeof item.dateKey === 'string' && item.dateKey
            ? item.dateKey
            : formatDateKey(new Date()),
        time: typeof item.time === 'string' && item.time ? item.time : '00:00',
        isOrganized,
        isPreview,
        ...(typeof item.previewCardKey === 'string' && item.previewCardKey
          ? { previewCardKey: item.previewCardKey }
          : {}),
        ...(typeof item.editedAt === 'string' && item.editedAt
          ? { editedAt: item.editedAt }
          : {}),
        patternId: typeof item.patternId === 'number' ? item.patternId : null,
        category,
        title,
        guide: typeof item.guide === 'string' ? item.guide : '',
        tags,
        rawText,
        r80Text,
        length:
          typeof item.length === 'number'
            ? item.length
            : countR80Chars(r80Text || rawText),
        decision: item.decision as R80Log['decision'],
      };
    });

  return { exportedAt, favorites, customPatterns, customPreviewCards, logs };
}

export function mergeBackupData(
  current: {
    logs: R80Log[];
    customPatterns: R80Pattern[];
    customPreviewCards?: PreviewCard[];
    favorites: number[];
  },
  incoming: {
    logs: R80Log[];
    customPatterns: R80Pattern[];
    customPreviewCards?: PreviewCard[];
    favorites: number[];
  },
): {
  logs: R80Log[];
  customPatterns: R80Pattern[];
  customPreviewCards: PreviewCard[];
  favorites: number[];
  addedLogsCount: number;
  addedPatternsCount: number;
  addedPreviewCardsCount: number;
} {
  // 1. Merge custom patterns deduplicating by category + title and avoiding ID collisions
  const mergedCustomPatterns = [...current.customPatterns];
  const existingKeys = new Set(
    current.customPatterns.map((p) => `${p.category}\0${p.title}`),
  );
  let nextPatternId = Math.max(
    60,
    ...current.customPatterns.map((p) => p.id),
  );
  const incomingPatternIdRemap = new Map<number, number>();
  let addedPatternsCount = 0;

  for (const p of incoming.customPatterns) {
    const key = `${p.category}\0${p.title}`;
    const existing = mergedCustomPatterns.find(
      (ep) => `${ep.category}\0${ep.title}` === key,
    );
    if (existing) {
      incomingPatternIdRemap.set(p.id, existing.id);
      continue;
    }
    nextPatternId += 1;
    const assignedId = nextPatternId;
    incomingPatternIdRemap.set(p.id, assignedId);
    mergedCustomPatterns.push({
      ...p,
      id: assignedId,
      isCustom: true,
    });
    existingKeys.add(key);
    addedPatternsCount += 1;
  }

  // 2. Merge logs deduplicating by id and sorting newest first
  const existingLogIds = new Set(current.logs.map((l) => l.id));
  const addedLogs: R80Log[] = [];
  for (const log of incoming.logs) {
    if (existingLogIds.has(log.id)) continue;
    const remappedPatternId =
      log.patternId !== null && incomingPatternIdRemap.has(log.patternId)
        ? incomingPatternIdRemap.get(log.patternId)!
        : log.patternId;
    addedLogs.push({
      ...log,
      patternId: remappedPatternId,
    });
    existingLogIds.add(log.id);
  }

  const mergedLogs = [...current.logs, ...addedLogs].sort((a, b) => {
    const dateCmp = b.dateKey.localeCompare(a.dateKey);
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = b.time.localeCompare(a.time);
    if (timeCmp !== 0) return timeCmp;
    return b.id - a.id;
  });

  // 3. Preserve existing favorites and append new incoming favorites (no upper limit)
  const mergedFavorites = [...current.favorites];
  for (const favId of incoming.favorites) {
    const remapped = incomingPatternIdRemap.get(favId) ?? favId;
    if (!mergedFavorites.includes(remapped)) {
      mergedFavorites.push(remapped);
    }
  }

  // 4. Merge custom preview cards deduplicating by key or title+r80WithConnectors
  const mergedCustomPreviewCards = [...(current.customPreviewCards ?? [])];
  const existingPreviewSig = new Set(
    mergedCustomPreviewCards.map((c) => `${c.title}\0${c.r80WithConnectors}`),
  );
  const existingPreviewKeys = new Set(mergedCustomPreviewCards.map((c) => c.key));
  let addedPreviewCardsCount = 0;
  for (const card of incoming.customPreviewCards ?? []) {
    const sig = `${card.title}\0${card.r80WithConnectors}`;
    if (existingPreviewKeys.has(card.key) || existingPreviewSig.has(sig)) continue;
    mergedCustomPreviewCards.push({ ...card, isCustom: true });
    existingPreviewKeys.add(card.key);
    existingPreviewSig.add(sig);
    addedPreviewCardsCount += 1;
  }

  return {
    logs: mergedLogs,
    customPatterns: mergedCustomPatterns,
    customPreviewCards: mergedCustomPreviewCards,
    favorites: mergedFavorites,
    addedLogsCount: addedLogs.length,
    addedPatternsCount,
    addedPreviewCardsCount,
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 記録ログから型（patternId）ごとの使用回数を集計します。
 */
export function countPatternUsage(logs: R80Log[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const log of logs) {
    if (typeof log.patternId === 'number') {
      counts[log.patternId] = (counts[log.patternId] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * 記録ログから予習カード（key）ごとの使用回数を集計します。
 * 新規ログは `previewCardKey` で直接照合し、過去ログは `isPreview` + `title` で補完照合します。
 */
export function countPreviewCardUsage(
  logs: R80Log[],
  cards: PreviewCard[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  const validKeys = new Set(cards.map((c) => c.key));
  const titleToKey = new Map<string, string>();
  for (const card of cards) {
    if (!titleToKey.has(card.title)) {
      titleToKey.set(card.title, card.key);
    }
  }

  for (const log of logs) {
    if (log.previewCardKey && validKeys.has(log.previewCardKey)) {
      counts[log.previewCardKey] = (counts[log.previewCardKey] ?? 0) + 1;
      continue;
    }
    if (isPreviewLog(log)) {
      const matchedKey = titleToKey.get(log.title);
      if (matchedKey) {
        counts[matchedKey] = (counts[matchedKey] ?? 0) + 1;
      }
    }
  }
  return counts;
}

export interface TwoSentenceBranch {
  connector: string;
  firstSentence: string;
  secondSentence: string;
  fullText: string;
  plainLength: number;
}

/**
 * 予習カードの「第1文。（接続詞①）第2文。（接続詞②）第3文。」を、
 * R80本来の「第1文 ＋ 接続詞でつなぐ第2文」の分岐パターン配列へ分解します。
 */
export function splitPreviewIntoTwoSentenceBranches(
  r80WithConnectors: string,
): TwoSentenceBranch[] {
  const parts = String(r80WithConnectors || '').split(/(（[^）]+）)/g);
  const firstSentence = (parts[0] ?? '').trim();
  if (!firstSentence) return [];

  const branches: TwoSentenceBranch[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const connector = (parts[i] ?? '').trim();
    const rest = (parts[i + 1] ?? '').trim();
    if (!connector || !rest) continue;
    const secondSentence = `${connector}${rest}`;
    const fullText = `${firstSentence}${secondSentence}`;
    const plainLength = countR80Chars(stripPreviewConnectors(fullText));
    branches.push({
      connector,
      firstSentence,
      secondSentence,
      fullText,
      plainLength,
    });
  }
  return branches;
}

export interface LocalSelfCheckItem {
  key: 'length' | 'twoSentences' | 'reason' | 'ending';
  label: string;
  passed: boolean;
  detail: string;
}

export interface LocalSelfCheckResult {
  charCount: number;
  items: LocalSelfCheckItem[];
  passedCount: number;
}

const EXTRA_REASON_CONNECTORS = [
  '理由は',
  'ので',
  'というのも',
  'なぜかと',
  'おかげで',
  'せいで',
] as const;

const R80_CONNECTOR_MATCH_LIST = Array.from(
  new Set([...getAllR80ConnectorMatchWords(), ...EXTRA_REASON_CONNECTORS]),
).sort((a, b) => b.length - a.length);

function findR80ConnectorInText(text: string): string | null {
  for (const word of R80_CONNECTOR_MATCH_LIST) {
    if (text.includes(word)) {
      return word;
    }
  }
  return null;
}

const SENTENCE_ENDING_REGEX = /[。！？!?]\s*$/;

/**
 * 外部通信なしで R80 の基本構造を確認する端末内セルフチェック。
 * AI 採点の代替ではなく、オフライン時の軽量な振り返り補助として利用します。
 */
export function runLocalSelfCheck(text: string): LocalSelfCheckResult {
  const trimmed = text.trim();
  const charCount = countR80Chars(trimmed);

  const lengthPassed = charCount >= 70 && charCount <= 90;
  const lengthDetail =
    charCount === 0
      ? 'メモを入力してください（基本は80字以内・1文40字前後）'
      : charCount < 70
        ? `${charCount}字（あと${70 - charCount}字ほど足すと目安に届きます）`
        : charCount <= 90
          ? charCount <= 80
            ? `${charCount}字（80字以内のちょうど良い長さです）`
            : `${charCount}字（音声入力の目安70〜90字内。AIで80字以内にも整えられます）`
          : `${charCount}字（あと${charCount - 80}字ほど絞ると80字以内に収まります）`;

  const sentenceEndMatches = trimmed.match(/[。！？!?]/g) ?? [];
  const twoSentencesPassed = sentenceEndMatches.length === 2;
  const twoSentencesDetail =
    sentenceEndMatches.length === 2
      ? '2文構成（R80の基本形）になっています'
      : sentenceEndMatches.length === 0
        ? '句点「。」がまだありません（2文でまとめるとR80らしくなります）'
        : `文の区切りが${sentenceEndMatches.length}つです（2文に絞るとR80の基本形になります）`;

  const matchedConnector = findR80ConnectorInText(trimmed);
  const reasonPassed = Boolean(matchedConnector);
  const reasonDetail = matchedConnector
    ? `「${matchedConnector}」などの接続語が入っています`
    : '「なぜなら」「しかし」「だから」などの接続語が見当たりません';

  const endingPassed = trimmed.length > 0 && SENTENCE_ENDING_REGEX.test(trimmed);
  const endingDetail = endingPassed
    ? '文末が句点・記号でまとまっています'
    : '文末を「。」などで閉じると読み返しやすくなります';

  const items: LocalSelfCheckItem[] = [
    { key: 'length', label: '文字数の目安（基本80字以内／音声70〜90字）', passed: lengthPassed, detail: lengthDetail },
    { key: 'twoSentences', label: '2文構成（R80の基本）', passed: twoSentencesPassed, detail: twoSentencesDetail },
    { key: 'reason', label: '接続語・論理の向き', passed: reasonPassed, detail: reasonDetail },
    { key: 'ending', label: '文末のまとまり', passed: endingPassed, detail: endingDetail },
  ];

  return {
    charCount,
    items,
    passedCount: items.filter((item) => item.passed).length,
  };
}
