import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileJson,
  List,
  Mic,
  Plus,
  Search,
  Shuffle,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { REFRAME_LABELS } from '../data/previewCards';
import { useSpeechInput } from '../hooks/useSpeechInput';
import type { PreviewAudience, PreviewCard, ReframeType } from '../types';
import { HoverTooltip } from './HoverTooltip';
import { UsageCountBadge } from './UsageCountBadge';
import {
  buildExternalPreviewPrompt,
  buildPreviewCardJsonPayload,
  copyToClipboard,
  countR80Chars,
  getCharCountEvaluation,
  getPreviewCardAudience,
  loadStoredPreviewAudience,
  loadStoredRecentPreviewKeys,
  parsePreviewCardImportJson,
  type PreviewCardImportResult,
  saveStoredPreviewAudience,
  saveStoredRecentPreviewKeys,
  splitPreviewIntoTwoSentenceBranches,
  stripPreviewConnectors,
} from '../utils/r80';

interface PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: PreviewCard[];
  usageCounts?: Record<string, number>;
  simpleMode?: boolean;
  onAddCustomCard: (card: PreviewCard) => void;
  onDeleteCustomCard: (cardKey: string) => void;
  onSavePreviewLog: (card: PreviewCard, text: string) => void;
  onOpenPreviewHistory?: () => void;
  onShowToast: (message: string) => void;
}

const REFRAME_BUTTONS: Array<{
  key: ReframeType;
  label: string;
  simpleTooltip: string;
  standardTooltip: string;
}> = [
  {
    key: 'discovery',
    label: '気づき・確認',
    simpleTooltip: '「わかった！」「うれしかった！」',
    standardTooltip: 'discovery：気づき・発見・確認を言語化するカードを表示します',
  },
  {
    key: 'growth',
    label: '伸びしろ・予防',
    simpleTooltip: '「つぎはこう工夫しよう！」',
    standardTooltip: 'growth：改善・工夫・予防策を前向きに言語化するカードを表示します',
  },
  {
    key: 'care',
    label: 'いたわり・調整',
    simpleTooltip: '「今日はここまででOK」「無理しない」',
    standardTooltip: 'care：疲れの受け止め・ペース調整・自分をねぎらうカードを表示します',
  },
];

const REFRAME_SIMPLE_LABELS: Record<ReframeType, string> = {
  discovery: '気づき・確認',
  growth: '伸びしろ・予防',
  care: 'いたわり・調整',
};

const AUDIENCE_BUTTONS: Array<{
  key: PreviewAudience;
  label: string;
  badgeLabel: string;
  tooltip: string;
}> = [
  {
    key: 'all',
    label: 'すべて',
    badgeLabel: '',
    tooltip: 'すべてのカードを一覧表示します（ダブルクリックで全カード練習へ）',
  },
  {
    key: 'kids',
    label: 'こども・学生',
    badgeLabel: 'こども選択中',
    tooltip: '学校・勉強・友だちなどこども・学生向けのカードだけ表示します（ダブルクリックでこの一覧だけで練習へ）',
  },
  {
    key: 'general',
    label: '大人・仕事',
    badgeLabel: '大人選択中',
    tooltip: '仕事・読書・日々の工夫など大人向けのカードだけ表示します（ダブルクリックでこの一覧だけで練習へ）',
  },
  {
    key: 'senior',
    label: 'くらし・健康',
    badgeLabel: 'くらし選択中',
    tooltip: '日々のくらし・健康・家族・趣味のカードだけ表示します（ダブルクリックでこの一覧だけで練習へ）',
  },
];

function renderWithHighlightedConnectors(text: string) {
  const parts = text.split(/(（[^）]+）)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^（[^）]+）$/.test(part)) {
      const hasPrevText = parts.slice(0, idx).some((p) => p.length > 0);
      return (
        <span key={idx}>
          {hasPrevText && <br />}
          <span className="font-bold text-[#3D5A58]">{part}</span>
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderPlainWithConnectorBreaks(text: string) {
  const segments = text
    .split(/（[^）]+）/g)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return segments.map((segment, idx) => (
    <span
      key={idx}
      className={idx > 0 ? 'block pl-[4.5em]' : 'block'}
    >
      {segment}
    </span>
  ));
}

export function PreviewModal({
  isOpen,
  onClose,
  cards,
  usageCounts = {},
  simpleMode = false,
  onAddCustomCard,
  onDeleteCustomCard,
  onSavePreviewLog,
  onOpenPreviewHistory,
  onShowToast,
}: PreviewModalProps) {
  const [currentCardKey, setCurrentCardKey] = useState<string | null>(null);
  const [mode, setMode] = useState<'browse' | 'list' | 'practice'>('browse');
  const [returnMode, setReturnMode] = useState<'browse' | 'practice'>('browse');
  const [activeAudience, setActiveAudience] = useState<PreviewAudience>(() =>
    loadStoredPreviewAudience(),
  );
  const [listAudience, setListAudience] = useState<PreviewAudience>(() =>
    loadStoredPreviewAudience(),
  );
  const [showCustomOnly, setShowCustomOnly] = useState(false);
  const [listQuery, setListQuery] = useState('');
  const [listSortBy, setListSortBy] = useState<'default' | 'mostUsed' | 'leastUsed'>('default');
  const [groupByTheme, setGroupByTheme] = useState(false);
  const [practiceText, setPracticeText] = useState('');
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [importError, setImportError] = useState('');
  const [duplicateCard, setDuplicateCard] = useState<PreviewCard | null>(null);
  const [pendingImport, setPendingImport] = useState<PreviewCardImportResult | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState('');
  const [panelViewMode, setPanelViewMode] = useState<'full' | 'split2'>('full');
  const [lastSavedNotice, setLastSavedNotice] = useState<{
    title: string;
    length: number;
  } | null>(null);

  const statusTimerRef = useRef<number | null>(null);
  const practiceTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const panelsScrollRef = useRef<HTMLDivElement | null>(null);

  const activeCards = useMemo(() => {
    if (activeAudience === 'all') return cards;
    const scoped = cards.filter((c) => getPreviewCardAudience(c) === activeAudience);
    return scoped.length > 0 ? scoped : cards;
  }, [cards, activeAudience]);

  const showLocalStatus = useCallback(
    (msg: string) => {
      setLocalStatus(msg);
      onShowToast(msg);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      statusTimerRef.current = window.setTimeout(() => {
        setLocalStatus('');
      }, 3000);
    },
    [onShowToast],
  );

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const pickNextCard = useCallback(
    (preferFirstIfEmpty = false) => {
      if (activeCards.length === 0) return;
      const recent = loadStoredRecentPreviewKeys();
      let picked: PreviewCard;

      if (preferFirstIfEmpty && recent.length === 0) {
        picked = activeCards[0];
      } else {
        let candidates = activeCards.filter(
          (c) => !recent.includes(c.key) && c.key !== currentCardKey,
        );
        if (candidates.length === 0) {
          candidates = activeCards.filter((c) => c.key !== currentCardKey);
        }
        const source = candidates.length > 0 ? candidates : activeCards;
        picked = source[Math.floor(Math.random() * source.length)];
      }

      const nextRecent = [...recent.filter((k) => k !== picked.key), picked.key].slice(-3);
      saveStoredRecentPreviewKeys(nextRecent);
      setCurrentCardKey(picked.key);
      setConfirmDeleteKey(null);
      panelsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeCards, currentCardKey],
  );

  const pickCardByReframe = useCallback(
    (reframing: ReframeType) => {
      const pool = activeCards.filter((c) => c.reframing === reframing);
      if (pool.length === 0) return;
      const recent = loadStoredRecentPreviewKeys();
      let candidates = pool.filter((c) => !recent.includes(c.key) && c.key !== currentCardKey);
      if (candidates.length === 0) {
        candidates = pool.filter((c) => c.key !== currentCardKey);
      }
      const source = candidates.length > 0 ? candidates : pool;
      const picked = source[Math.floor(Math.random() * source.length)];
      const nextRecent = [...recent.filter((k) => k !== picked.key), picked.key].slice(-3);
      saveStoredRecentPreviewKeys(nextRecent);
      setCurrentCardKey(picked.key);
      setConfirmDeleteKey(null);
      panelsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      showLocalStatus(`「${REFRAME_SIMPLE_LABELS[reframing]}」のカードに切り替えました`);
    },
    [activeCards, currentCardKey, showLocalStatus],
  );

  // Pick initial card on first open if none selected (or if current card is outside active scope / deleted)
  useEffect(() => {
    if (!isOpen) return;
    const existsInScope = currentCardKey && activeCards.some((c) => c.key === currentCardKey);
    if (!existsInScope) {
      pickNextCard(true);
    }
  }, [isOpen, currentCardKey, activeCards, pickNextCard]);

  // Speech input inside Practice Mode
  const handleFinalTranscript = useCallback((transcript: string) => {
    setPracticeText((prev) => {
      const trimmedPrev = prev.trimEnd();
      if (!trimmedPrev) return transcript;
      const needsSpace = !/[。、！？!?.\s]$/.test(trimmedPrev);
      return `${trimmedPrev}${needsSpace ? ' ' : ''}${transcript}`;
    });
  }, []);

  const handleSpeechFallback = useCallback(
    (message: string) => {
      showLocalStatus(message);
      practiceTextareaRef.current?.focus();
    },
    [showLocalStatus],
  );

  const { isRecording, interimText, toggleRecording, stopRecording } = useSpeechInput({
    onFinalTranscript: handleFinalTranscript,
    onFallback: handleSpeechFallback,
  });

  // Stop recording if modal closes or returns to browse mode
  useEffect(() => {
    if (!isOpen || mode !== 'practice') {
      if (isRecording) {
        stopRecording();
      }
    }
  }, [isOpen, mode, isRecording, stopRecording]);

  const currentCard = useMemo(
    () => activeCards.find((c) => c.key === currentCardKey) ?? activeCards[0] ?? cards[0] ?? null,
    [activeCards, cards, currentCardKey],
  );

  const customCount = useMemo(
    () => cards.filter((c) => Boolean(c.isCustom)).length,
    [cards],
  );

  const audienceCounts = useMemo(() => {
    const counts: Record<PreviewAudience, number> = {
      all: cards.length,
      kids: 0,
      general: 0,
      senior: 0,
    };
    for (const c of cards) {
      counts[getPreviewCardAudience(c)] += 1;
    }
    return counts;
  }, [cards]);

  const listAudienceCards = useMemo(() => {
    if (listAudience === 'all') return cards;
    return cards.filter((c) => getPreviewCardAudience(c) === listAudience);
  }, [cards, listAudience]);

  const filteredListCards = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    const base = showCustomOnly ? cards.filter((c) => Boolean(c.isCustom)) : listAudienceCards;
    const filtered = base.filter((c) => {
      if (!q) return true;
      return (
        c.lens.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.scene.toLowerCase().includes(q) ||
        c.guide.toLowerCase().includes(q) ||
        c.r80WithConnectors.toLowerCase().includes(q)
      );
    });
    if (listSortBy === 'mostUsed') {
      return [...filtered].sort(
        (a, b) => (usageCounts[b.key] ?? 0) - (usageCounts[a.key] ?? 0),
      );
    }
    if (listSortBy === 'leastUsed') {
      return [...filtered].sort(
        (a, b) => (usageCounts[a.key] ?? 0) - (usageCounts[b.key] ?? 0),
      );
    }
    return filtered;
  }, [cards, listAudienceCards, showCustomOnly, listQuery, listSortBy, usageCounts]);

  const groupedListSections = useMemo(() => {
    const order: ReframeType[] = ['discovery', 'growth', 'care'];
    return order
      .map((theme) => ({
        theme,
        label: simpleMode ? REFRAME_SIMPLE_LABELS[theme] : REFRAME_LABELS[theme],
        cards: filteredListCards.filter((c) => c.reframing === theme),
      }))
      .filter((section) => section.cards.length > 0);
  }, [filteredListCards, simpleMode]);

  const plainText = useMemo(
    () => (currentCard ? stripPreviewConnectors(currentCard.r80WithConnectors) : ''),
    [currentCard],
  );
  const twoSentenceBranches = useMemo(
    () =>
      currentCard
        ? splitPreviewIntoTwoSentenceBranches(currentCard.r80WithConnectors)
        : [],
    [currentCard],
  );
  const lenWith = useMemo(
    () => (currentCard ? countR80Chars(currentCard.r80WithConnectors) : 0),
    [currentCard],
  );
  const lenPlain = useMemo(() => countR80Chars(plainText), [plainText]);

  const practiceCharCount = useMemo(() => countR80Chars(practiceText), [practiceText]);
  const practiceEval = useMemo(
    () => getCharCountEvaluation(practiceCharCount),
    [practiceCharCount],
  );

  if (!isOpen || !currentCard) return null;

  const isWithOk = lenWith >= 70 && lenWith <= 90;
  const isPlainOk = lenPlain >= 60 && lenPlain <= 85;
  const counterColor =
    practiceEval.state === 'optimal'
      ? '#2E7D5B'
      : practiceEval.state === 'over'
        ? '#B86B27'
        : practiceEval.state === 'short'
          ? '#3D5A58'
          : '#6B6560';

  const handleCopyPrompt = async () => {
    const ok = await copyToClipboard(buildExternalPreviewPrompt());
    showLocalStatus(
      ok
        ? '外部AI用の予習カード作成プロンプトをコピーしました'
        : 'コピーに失敗しました',
    );
  };

  const handleCopyCardJson = async () => {
    const payload = buildPreviewCardJsonPayload(currentCard);
    const ok = await copyToClipboard(JSON.stringify(payload, null, 2));
    showLocalStatus(
      ok ? '現在の予習カードJSONをコピーしました' : 'コピーに失敗しました',
    );
  };

  const commitCustomCard = (created: PreviewCard) => {
    onAddCustomCard(created);
    if (activeAudience !== 'all' && getPreviewCardAudience(created) !== activeAudience) {
      setActiveAudience('all');
      saveStoredPreviewAudience('all');
    }
    setCurrentCardKey(created.key);
    const recent = loadStoredRecentPreviewKeys();
    saveStoredRecentPreviewKeys([...recent.filter((k) => k !== created.key), created.key].slice(-3));
    setJsonInput('');
    setImportError('');
    setDuplicateCard(null);
    setPendingImport(null);
    setIsAddDrawerOpen(false);
    showLocalStatus(`新しい予習カード「${created.title}」を追加しました`);
  };

  const handleImportPreviewCard = () => {
    setImportError('');
    setDuplicateCard(null);
    setPendingImport(null);
    try {
      const result = parsePreviewCardImportJson(jsonInput, cards);
      if (result.duplicateCard) {
        setDuplicateCard(result.duplicateCard);
        return;
      }
      if (result.warnings.length > 0) {
        setPendingImport(result);
        return;
      }
      commitCustomCard(result.card);
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : '予習カードJSONの解析に失敗しました。',
      );
    }
  };

  const applyAudienceAndPractice = (audience: PreviewAudience, preferredCard?: PreviewCard) => {
    const targetPool =
      audience === 'all'
        ? cards
        : cards.filter((c) => getPreviewCardAudience(c) === audience);
    const effectivePool = targetPool.length > 0 ? targetPool : cards;

    setActiveAudience(audience);
    saveStoredPreviewAudience(audience);

    let nextCard = preferredCard;
    if (!nextCard) {
      const alreadyInPool = effectivePool.find((c) => c.key === currentCardKey);
      if (alreadyInPool) {
        nextCard = alreadyInPool;
      } else {
        const recent = loadStoredRecentPreviewKeys();
        const fresh = effectivePool.filter((c) => !recent.includes(c.key));
        const source = fresh.length > 0 ? fresh : effectivePool;
        nextCard = source[Math.floor(Math.random() * source.length)];
      }
    }

    if (nextCard) {
      const recent = loadStoredRecentPreviewKeys();
      saveStoredRecentPreviewKeys(
        [...recent.filter((k) => k !== nextCard.key), nextCard.key].slice(-3),
      );
      setCurrentCardKey(nextCard.key);
    }

    setConfirmDeleteKey(null);
    setMode(returnMode);
    panelsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

    const meta = AUDIENCE_BUTTONS.find((b) => b.key === audience);
    if (preferredCard) {
      showLocalStatus(
        audience === 'all'
          ? `予習カード「${preferredCard.title}」に切り替えました`
          : `「${meta?.label}」のカード「${preferredCard.title}」に切り替えました`,
      );
    } else if (audience === 'all') {
      showLocalStatus(`すべてのカード（全${cards.length}枚）に切り替えました`);
    } else {
      showLocalStatus(
        `「${meta?.label}」の${effectivePool.length}枚だけで練習を開始しました`,
      );
    }
  };

  const handleClearActiveAudience = () => {
    setActiveAudience('all');
    saveStoredPreviewAudience('all');
    showLocalStatus(`すべてのカード（全${cards.length}枚）に戻しました`);
  };

  const handleSelectCardFromList = (card: PreviewCard) => {
    applyAudienceAndPractice(listAudience, card);
  };

  const handleOpenCardList = (fromMode: 'browse' | 'practice') => {
    setReturnMode(fromMode);
    setListAudience(activeAudience);
    setShowCustomOnly(false);
    setListQuery('');
    setMode('list');
  };

  const handleDeleteCurrentCustom = () => {
    if (!currentCard.isCustom) return;
    const keyToDelete = currentCard.key;
    const remaining = cards.filter((c) => c.key !== keyToDelete);
    onDeleteCustomCard(keyToDelete);
    setConfirmDeleteKey(null);
    if (remaining.length > 0) {
      setCurrentCardKey(remaining[0].key);
    }
    showLocalStatus(`追加した予習カード「${currentCard.title}」を削除しました`);
  };

  const handleEnterPractice = () => {
    setMode('practice');
    setIsAddDrawerOpen(false);
    panelsScrollRef.current?.scrollTo({ top: 0 });
  };

  const handleSavePractice = () => {
    const mergedText = [practiceText.trim(), interimText.trim()].filter(Boolean).join(' ').trim();
    if (!mergedText) {
      showLocalStatus('保存する内容を入力してください');
      practiceTextareaRef.current?.focus();
      return;
    }
    if (isRecording) {
      stopRecording();
    }
    onSavePreviewLog(currentCard, mergedText);
    const savedLen = countR80Chars(mergedText);
    setPracticeText('');
    setLastSavedNotice({ title: currentCard.title, length: savedLen });
    showLocalStatus(`履歴の「予習」タブに保存しました（${savedLen}字）`);
  };

  const handleClearPractice = () => {
    if (isRecording) stopRecording();
    setPracticeText('');
    showLocalStatus('入力をクリアしました');
  };

  const handleSafeClose = () => {
    if (isRecording) stopRecording();
    onClose();
  };

  const renderThreePanels = (compact: boolean) => (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {/* Panel 1: つなぎ言葉付き */}
      <div
        className={`${
          compact ? 'p-2.5' : 'p-3'
        } rounded-xl bg-[#E3ECEB]/80 border border-[#3D5A58]/25 space-y-2`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#3D5A58]">
            つなぎ言葉付き（{currentCard.scene}）
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {twoSentenceBranches.length >= 2 && (
              <div
                className="inline-flex rounded-lg border border-[#3D5A58]/25 bg-[#FFFFFF] p-0.5"
                role="group"
                aria-label="表示切替"
              >
                <button
                  type="button"
                  aria-pressed={panelViewMode === 'full'}
                  onClick={() => setPanelViewMode('full')}
                  className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors ${
                    panelViewMode === 'full'
                      ? 'bg-[#3D5A58] text-white'
                      : 'text-[#6B6560] hover:text-[#2C2A29]'
                  }`}
                >
                  全体
                </button>
                <button
                  type="button"
                  aria-pressed={panelViewMode === 'split2'}
                  onClick={() => setPanelViewMode('split2')}
                  className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors ${
                    panelViewMode === 'split2'
                      ? 'bg-[#3D5A58] text-white'
                      : 'text-[#6B6560] hover:text-[#2C2A29]'
                  }`}
                >
                  2文に分ける
                </button>
              </div>
            )}
            <span
              className={`font-mono-num font-semibold shrink-0 ${
                isWithOk ? 'text-[#2E7D5B]' : 'text-[#B86B27]'
              }`}
            >
              {lenWith}字（70〜90字適正）
            </span>
          </div>
        </div>
        {panelViewMode === 'split2' && twoSentenceBranches.length >= 2 ? (
          <div className="space-y-2">
            {twoSentenceBranches.map((branch, idx) => (
              <div
                key={`${branch.connector}-${idx}`}
                className="p-2.5 rounded-lg bg-[#FFFFFF] border border-[#3D5A58]/20 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#3D5A58]">
                    パターン{idx + 1}：{branch.connector} でつなぐ2文
                  </span>
                  <span
                    className={`font-mono-num font-medium shrink-0 ${
                      branch.plainLength <= 80 ? 'text-[#2E7D5B]' : 'text-[#B86B27]'
                    }`}
                  >
                    本文{branch.plainLength}字
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
                  <span>{branch.firstSentence}</span>
                  <br />
                  <span className="font-bold text-[#3D5A58]">{branch.connector}</span>
                  <span>{branch.secondSentence.slice(branch.connector.length)}</span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
            {renderWithHighlightedConnectors(currentCard.r80WithConnectors)}
          </p>
        )}
      </div>

      {/* Panel 2: 本文のみ */}
      <div
        className={`${
          compact ? 'p-2.5' : 'p-3'
        } rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-1`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#6B6560]">
            本文のみ（{currentCard.scene}）
          </span>
          <span
            className={`font-mono-num font-semibold shrink-0 ${
              isPlainOk ? 'text-[#2E7D5B]' : 'text-[#B86B27]'
            }`}
          >
            {lenPlain}字（目安60〜85字）
          </span>
        </div>
        <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
          {renderPlainWithConnectorBreaks(currentCard.r80WithConnectors)}
        </p>
      </div>

      {/* Panel 3: つなぎ言葉の使い分けメモ */}
      <div
        className={`${
          compact ? 'p-2.5' : 'p-3'
        } rounded-xl bg-[#FAF8F5] border border-[#DFDAD2] space-y-1`}
      >
        <p className="text-xs font-semibold text-[#3D5A58]">
          つなぎ言葉の使い分けメモ
        </p>
        <ul className="list-disc pl-4 space-y-1 text-xs text-[#6B6560] leading-relaxed">
          {currentCard.connectorNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C2A29]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={handleSafeClose}
    >
      <div
        className="w-full sm:max-w-xl h-[92dvh] sm:h-[88dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#DFDAD2]">
          <div className="min-w-0">
            <h2
              id="preview-modal-title"
              className="text-sm sm:text-base font-bold text-[#2C2A29] truncate"
            >
              {simpleMode ? '話し方の練習カード' : '予習カード・リフレーミング支援'}
            </h2>
            <p className="font-mono-num text-xs text-[#6B6560] mt-0.5 truncate">
              {activeAudience !== 'all' && mode !== 'list' ? (
                <>
                  {AUDIENCE_BUTTONS.find((b) => b.key === activeAudience)?.label}{' '}
                  {activeCards.length}枚のみ対象 · 直近3回重複なし
                </>
              ) : (
                <>
                  全{cards.length}枚（初期{cards.length - customCount}
                  {customCount > 0 ? `＋追加${customCount}` : ''}）· 直近3回重複なし
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {mode === 'list' ? (
              <>
                {listAudience !== 'all' ? (
                  <HoverTooltip
                    placement="bottom"
                    content={`いま選んだ「${AUDIENCE_BUTTONS.find((b) => b.key === listAudience)?.label}」の${listAudienceCards.length}枚だけで練習画面へ移ります`}
                  >
                    <button
                      type="button"
                      onClick={() => applyAudienceAndPractice(listAudience)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-semibold text-white bg-[#2E7D5B] hover:bg-[#25664a] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <span>この一覧だけで練習する</span>
                    </button>
                  </HoverTooltip>
                ) : activeAudience !== 'all' ? (
                  <HoverTooltip
                    placement="bottom"
                    content={`絞り込みを外して、全${cards.length}枚で練習画面へ戻ります`}
                  >
                    <button
                      type="button"
                      onClick={() => applyAudienceAndPractice('all')}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-semibold text-white bg-[#2E7D5B] hover:bg-[#25664a] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <span>全カードで練習する</span>
                    </button>
                  </HoverTooltip>
                ) : null}
                <HoverTooltip
                  placement="bottom"
                  content="一覧を閉じて元のカード画面へ戻ります"
                >
                  <button
                    type="button"
                    onClick={() => setMode(returnMode)}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-xl transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    戻る
                  </button>
                </HoverTooltip>
              </>
            ) : (
              <>
                {activeAudience !== 'all' ? (
                  <HoverTooltip
                    placement="bottom"
                    content={`いま「${AUDIENCE_BUTTONS.find((b) => b.key === activeAudience)?.label}」の${activeCards.length}枚だけで練習中です。クリックすると全${cards.length}枚（全て表示）に戻ります`}
                  >
                    <button
                      type="button"
                      onClick={handleClearActiveAudience}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-semibold text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-xl transition-colors whitespace-nowrap"
                    >
                      <span>
                        {AUDIENCE_BUTTONS.find((b) => b.key === activeAudience)?.badgeLabel}
                      </span>
                      <X className="w-3 h-3 opacity-75" />
                    </button>
                  </HoverTooltip>
                ) : (
                  <HoverTooltip
                    placement="bottom"
                    content={`いま全${cards.length}枚すべてが対象です。クリックすると場面・対象を選んで絞り込めます`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenCardList(mode)}
                      className="inline-flex items-center px-2.5 min-h-[36px] text-xs font-medium text-[#6B6560] bg-[#FAF8F5] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:text-[#3D5A58] rounded-xl transition-colors whitespace-nowrap"
                    >
                      全て表示
                    </button>
                  </HoverTooltip>
                )}
                <HoverTooltip
                  placement="bottom"
                  content={`全${cards.length}枚のカード一覧から見たいカードや対象を選んで切り替えます`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenCardList(mode)}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:text-[#3D5A58] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <List className="w-3.5 h-3.5 text-[#3D5A58]" />
                    <span>{simpleMode ? 'カード一覧' : '一覧'}</span>
                  </button>
                </HoverTooltip>
                {mode === 'practice' && (
                  <HoverTooltip
                    placement="bottom"
                    content="入力画面を閉じて、カードの例文全体を見る画面へ戻ります"
                  >
                    <button
                      type="button"
                      onClick={() => setMode('browse')}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-xl transition-colors whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      カード全体
                    </button>
                  </HoverTooltip>
                )}
              </>
            )}
            <button
              type="button"
              onClick={handleSafeClose}
              aria-label="閉じる"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29] rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* BODY: Switch cleanly between Browse Mode, Card List Mode & Practice Mode without leaving the modal */}
        {mode === 'list' ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#F4F1EA]/60">
            {/* Search, Generation & Reframing Filter Bar */}
            <div className="shrink-0 px-4 py-3 bg-[#FAF8F5] border-b border-[#DFDAD2] space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B6560] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={listQuery}
                  onChange={(e) => setListQuery(e.target.value)}
                  placeholder={
                    simpleMode
                      ? 'テーマや場面のことばでさがす...'
                      : 'テーマ・場面・つなぎ言葉で検索...'
                  }
                  aria-label="予習カードを検索"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560]/65 border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
                />
              </div>

              {/* Audience (Generation) Kit Filter Row — single click filters, double click starts scoped practice */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                role="group"
                aria-label="場面・対象で絞り込む"
              >
                {AUDIENCE_BUTTONS.map((aud) => {
                  const active = !showCustomOnly && listAudience === aud.key;
                  const count = audienceCounts[aud.key];
                  return (
                    <HoverTooltip
                      key={aud.key}
                      className="shrink-0"
                      placement="bottom"
                      content={aud.tooltip}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomOnly(false);
                          setListAudience(aud.key);
                        }}
                        onDoubleClick={() => {
                          setShowCustomOnly(false);
                          applyAudienceAndPractice(aud.key);
                        }}
                        className={`px-3 min-h-[34px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#2C2A29] text-white'
                            : 'bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB]'
                        }`}
                      >
                        {aud.label}（{count}）
                      </button>
                    </HoverTooltip>
                  );
                })}
                {customCount > 0 && (
                  <HoverTooltip
                    className="shrink-0"
                    placement="bottom"
                    content={
                      simpleMode
                        ? '自分でAIから追加した練習カードだけを表示します'
                        : '外部AIから追加登録したカスタム予習カードのみを表示します'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => setShowCustomOnly((prev) => !prev)}
                      className={`px-3 min-h-[34px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                        showCustomOnly
                          ? 'bg-[#3D5A58] text-white'
                          : 'bg-[#FFFFFF] text-[#6B6560] border border-[#DFDAD2] hover:text-[#2C2A29]'
                      }`}
                    >
                      追加カード（{customCount}）
                    </button>
                  </HoverTooltip>
                )}
              </div>

              {/* Sort & Theme Group Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setGroupByTheme((prev) => !prev)}
                    className={`px-2.5 min-h-[30px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      groupByTheme
                        ? 'bg-[#E3ECEB] text-[#3D5A58] border-[#3D5A58]/40'
                        : 'bg-[#FFFFFF] text-[#6B6560] border-[#DFDAD2] hover:text-[#2C2A29]'
                    }`}
                  >
                    テーマ別見出し：{groupByTheme ? 'ON' : 'OFF'}
                  </button>
                  <HoverTooltip
                    placement="bottom"
                    content="表示中の対象からまだ使ったことのない予習カードを優先して選びます"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const untried = filteredListCards.filter(
                          (c) => (usageCounts[c.key] ?? 0) === 0,
                        );
                        const pool = untried.length > 0 ? untried : filteredListCards;
                        if (pool.length === 0) return;
                        const picked = pool[Math.floor(Math.random() * pool.length)];
                        handleSelectCardFromList(picked);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[30px] text-xs font-medium bg-[#E3ECEB] text-[#3D5A58] hover:bg-[#d3e2e0] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Shuffle className="w-3 h-3 shrink-0" />
                      未体験
                    </button>
                  </HoverTooltip>
                </div>
                <select
                  value={listSortBy}
                  onChange={(e) =>
                    setListSortBy(
                      e.target.value as 'default' | 'mostUsed' | 'leastUsed',
                    )
                  }
                  aria-label="予習カードの並び替え"
                  className="h-[30px] px-2 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-lg focus:outline-none focus:border-[#3D5A58]"
                >
                  <option value="default">標準順</option>
                  <option value="mostUsed">よく使う順</option>
                  <option value="leastUsed">未体験を先に</option>
                </select>
              </div>
            </div>

            {/* Scrollable Card Directory */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2">
              {filteredListCards.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#6B6560]">
                  条件に合うカードが見つかりませんでした。
                </div>
              ) : groupByTheme ? (
                <div className="space-y-4">
                  {groupedListSections.map((section) => (
                    <section key={section.theme} className="space-y-2">
                      <div className="flex items-center justify-between px-1 border-b border-[#DFDAD2] pb-1">
                        <h3 className="text-xs font-bold text-[#3D5A58]">
                          {section.label}
                        </h3>
                        <span className="font-mono-num text-xs text-[#6B6560]">
                          {section.cards.length}枚
                        </span>
                      </div>
                      <div className="space-y-2">
                        {section.cards.map((card) => {
                          const isCurrent = card.key === currentCard.key;
                          return (
                            <button
                              key={card.key}
                              type="button"
                              onClick={() => handleSelectCardFromList(card)}
                              className={`w-full text-left p-3 rounded-2xl border transition-colors space-y-1 ${
                                isCurrent
                                  ? 'bg-[#E3ECEB]/70 border-[#3D5A58]'
                                  : 'bg-[#FFFFFF] border-[#DFDAD2] hover:border-[#3D5A58]/50 hover:bg-[#FAF8F5]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs sm:text-sm font-bold text-[#3D5A58] leading-snug">
                                  {card.lens}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isCurrent && (
                                    <span className="text-xs font-semibold text-[#2E7D5B]">
                                      表示中
                                    </span>
                                  )}
                                  <UsageCountBadge
                                    count={usageCounts[card.key] ?? 0}
                                    placement="bottom"
                                  />
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6560]">
                                <span className="font-medium text-[#2C2A29]">
                                  {card.category} / {card.title}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{card.scene}</span>
                              </div>
                              <p className="text-xs text-[#6B6560] line-clamp-1 leading-relaxed">
                                {card.guide}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                filteredListCards.map((card) => {
                  const isCurrent = card.key === currentCard.key;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => handleSelectCardFromList(card)}
                      className={`w-full text-left p-3 rounded-2xl border transition-colors space-y-1 ${
                        isCurrent
                          ? 'bg-[#E3ECEB]/70 border-[#3D5A58]'
                          : 'bg-[#FFFFFF] border-[#DFDAD2] hover:border-[#3D5A58]/50 hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#3D5A58] leading-snug">
                          {card.lens}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCurrent && (
                            <span className="text-xs font-semibold text-[#2E7D5B]">
                              表示中
                            </span>
                          )}
                          <UsageCountBadge
                            count={usageCounts[card.key] ?? 0}
                            placement="bottom"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6560]">
                        <span className="font-medium text-[#2C2A29]">
                          {card.category} / {card.title}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#2E7D5B]">
                          {simpleMode
                            ? REFRAME_SIMPLE_LABELS[card.reframing]
                            : REFRAME_LABELS[card.reframing]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{card.scene}</span>
                        {card.isCustom && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#B86B27] font-medium">追加カード</span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-[#6B6560] line-clamp-1 leading-relaxed">
                        {card.guide}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : mode === 'browse' ? (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 bg-[#F4F1EA]/60">
              {/* 3 Reframing Category Quick Switch Buttons */}
              <div
                className="grid grid-cols-3 gap-1.5"
                role="group"
                aria-label="カードのテーマ切替"
              >
                {REFRAME_BUTTONS.map((item) => {
                  const isActive = currentCard.reframing === item.key;
                  return (
                    <HoverTooltip
                      key={item.key}
                      className="flex min-w-0"
                      placement="bottom"
                      content={simpleMode ? item.simpleTooltip : item.standardTooltip}
                    >
                      <button
                        type="button"
                        onClick={() => pickCardByReframe(item.key)}
                        className={`w-full px-2 min-h-[36px] text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap truncate ${
                          isActive
                            ? 'bg-[#3D5A58] text-white border-[#3D5A58]'
                            : 'bg-[#FFFFFF] text-[#2C2A29] border-[#DFDAD2] hover:bg-[#E3ECEB] hover:text-[#3D5A58]'
                        }`}
                      >
                        {item.label}
                      </button>
                    </HoverTooltip>
                  );
                })}
              </div>

              {/* Main Preview Card Box */}
              <div className="p-3.5 rounded-2xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#3D5A58] leading-snug">
                      【今日のR80予習｜{currentCard.lens}】
                    </h3>
                    <div className="shrink-0 flex items-center gap-1.5">
                      <UsageCountBadge
                        count={usageCounts[currentCard.key] ?? 0}
                        placement="bottom"
                      />
                    {currentCard.isCustom && (
                      <div className="shrink-0 flex items-center gap-1">
                        {confirmDeleteKey === currentCard.key ? (
                          <>
                            <button
                              type="button"
                              onClick={handleDeleteCurrentCustom}
                              className="px-2 py-1 text-xs font-medium bg-[#B84A39] text-white rounded-lg"
                            >
                              削除確定
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1.5 py-1 text-xs text-[#6B6560]"
                            >
                              取消
                            </button>
                          </>
                        ) : (
                          <HoverTooltip content="ご自身で追加したこの練習カードを削除します">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(currentCard.key)}
                              aria-label="追加した予習カードを削除"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#6B6560] hover:text-[#B84A39] rounded-lg"
                            >
                              <Trash2 className="w-3 h-3" />
                              削除
                            </button>
                          </HoverTooltip>
                        )}
                      </div>
                    )}
                    </div>
                  </div>

                  {/* Quiet metadata row */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6560]">
                    <span className="font-semibold text-[#2C2A29]">
                      {currentCard.category} / {currentCard.title}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#2E7D5B] font-medium">
                      {simpleMode
                        ? REFRAME_SIMPLE_LABELS[currentCard.reframing]
                        : REFRAME_LABELS[currentCard.reframing]}
                    </span>
                    {currentCard.isCustom && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#B86B27] font-medium">追加カード</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Guide */}
                <div className="px-3 py-2 rounded-xl bg-[#FAF8F5] border border-dashed border-[#DFDAD2] text-xs font-medium text-[#2C2A29] leading-relaxed">
                  ガイド：{currentCard.guide}
                </div>

                {/* 3 Panels */}
                {renderThreePanels(false)}
              </div>

              {/* In-Modal AI Card Addition Drawer (Always available, gentle labels when simpleMode is ON) */}
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#DFDAD2]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddDrawerOpen((v) => !v);
                    setImportError('');
                    setDuplicateCard(null);
                    setPendingImport(null);
                  }}
                  aria-expanded={isAddDrawerOpen}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-3 text-left hover:bg-[#E3ECEB]/40 transition-colors ${
                    isAddDrawerOpen ? 'rounded-t-2xl' : 'rounded-2xl'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Plus className="w-4 h-4 text-[#3D5A58] shrink-0" />
                    <span className="text-xs font-semibold text-[#2C2A29] truncate">
                      {simpleMode
                        ? 'AIで新しい練習カードを増やす'
                        : '外部AIで予習カードを増やす（コピー＆JSON貼付）'}
                    </span>
                  </div>
                  {isAddDrawerOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#6B6560] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#6B6560] shrink-0" />
                  )}
                </button>

                {isAddDrawerOpen && (
                  <div className="px-3.5 pb-3.5 pt-2 space-y-2.5 border-t border-[#DFDAD2]">
                    <p className="text-xs text-[#6B6560] leading-relaxed">
                      {simpleMode
                        ? 'AIに下の文章を貼って新しい練習カードを作ってもらい、返ってきた内容をそのまま貼り付けるとカード集に追加されます。'
                        : 'ご自身のGeminiへプロンプトを貼って新しい予習カードを作成し、返ってきたJSONをそのまま下に貼り付けるとカード集に追加されます。'}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <HoverTooltip
                        className="flex min-w-0"
                        content={
                          simpleMode
                            ? '新しい練習カードを作ってもらうための指示文をコピーします。このままGeminiやChatGPTに貼り付けて送ってください。'
                            : '新しい予習カードを自動生成するための作成プロンプトをコピーします。Gemini等にそのまま貼り付けて送信してください。'
                        }
                      >
                        <button
                          type="button"
                          onClick={handleCopyPrompt}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium bg-[#E3ECEB] text-[#3D5A58] hover:bg-[#3D5A58] hover:text-white rounded-xl transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          {simpleMode ? 'AIにお願いする文をコピー' : '外部AI用プロンプトコピー'}
                        </button>
                      </HoverTooltip>

                      <HoverTooltip
                        className="flex min-w-0"
                        content={
                          simpleMode
                            ? 'いま表示中のカードをお手本としてコピーします。AIに「これと同じ形式で別の例を作って」と頼むときや、手元に残すときに使えます。'
                            : '現在表示中のカード内容をJSON形式でコピーします。AIに「この形式を参考に似たカードを作って」と渡すお手本やバックアップに使えます。'
                        }
                      >
                        <button
                          type="button"
                          onClick={handleCopyCardJson}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-xl transition-colors"
                        >
                          <FileJson className="w-3.5 h-3.5 shrink-0 text-[#6B6560]" />
                          {simpleMode ? 'このカードのデータをコピー' : 'このカードのJSONコピー'}
                        </button>
                      </HoverTooltip>
                    </div>

                    {importError && (
                      <div className="px-3 py-2 rounded-xl bg-[#B84A39]/10 text-xs font-medium text-[#B84A39] leading-relaxed">
                        {importError}
                      </div>
                    )}

                    {duplicateCard && (
                      <div className="px-3 py-2.5 rounded-xl bg-[#B86B27]/12 border border-[#B86B27]/35 space-y-2">
                        <div className="flex items-start gap-2 text-xs text-[#2C2A29]">
                          <AlertTriangle className="w-4 h-4 text-[#B86B27] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 leading-relaxed">
                            <p className="font-semibold text-[#B86B27]">
                              すでに同じ内容のカードが登録されています
                            </p>
                            <p className="text-[#6B6560]">
                              既存カード：{duplicateCard.category} / {duplicateCard.title}（{duplicateCard.lens}）
                            </p>
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <HoverTooltip content="すでに登録されているカードへ直接切り替えて内容を確認します">
                            <button
                              type="button"
                              onClick={() => {
                                setCurrentCardKey(duplicateCard.key);
                                setDuplicateCard(null);
                                setIsAddDrawerOpen(false);
                                showLocalStatus(`既存カード「${duplicateCard.title}」を表示しました`);
                              }}
                              className="px-3 py-1.5 text-xs font-medium bg-[#FFFFFF] text-[#3D5A58] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg transition-colors"
                            >
                              既存のカードを表示
                            </button>
                          </HoverTooltip>
                        </div>
                      </div>
                    )}

                    {pendingImport && (
                      <div className="px-3 py-2.5 rounded-xl bg-[#B86B27]/12 border border-[#B86B27]/35 space-y-2">
                        <div className="flex items-start gap-2 text-xs text-[#2C2A29]">
                          <AlertTriangle className="w-4 h-4 text-[#B86B27] shrink-0 mt-0.5" />
                          <div className="space-y-1 leading-relaxed">
                            <p className="font-semibold text-[#B86B27]">
                              文字数の目安から少し外れています（このまま追加もできます）
                            </p>
                            <ul className="list-disc pl-4 text-[#6B6560] space-y-0.5">
                              {pendingImport.warnings.map((w, idx) => (
                                <li key={idx}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <HoverTooltip content="貼り付けたJSONの文字数を直してからやり直します">
                            <button
                              type="button"
                              onClick={() => setPendingImport(null)}
                              className="px-3 py-1.5 text-xs font-medium text-[#6B6560] hover:text-[#2C2A29] rounded-lg transition-colors"
                            >
                              修正する
                            </button>
                          </HoverTooltip>
                          <HoverTooltip content="文字数の目安外であることを確認のうえ、このカードを追加します">
                            <button
                              type="button"
                              onClick={() => commitCustomCard(pendingImport.card)}
                              className="px-3 py-1.5 text-xs font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-lg transition-colors"
                            >
                              このまま追加する
                            </button>
                          </HoverTooltip>
                        </div>
                      </div>
                    )}

                    <textarea
                      rows={5}
                      value={jsonInput}
                      onChange={(e) => {
                        setJsonInput(e.target.value);
                        setImportError('');
                        setDuplicateCard(null);
                        setPendingImport(null);
                      }}
                      placeholder={
                        simpleMode
                          ? 'AIから返ってきたカードの内容をここに貼り付け...'
                          : 'Geminiから返ってきた予習カードJSONをここに貼り付け...'
                      }
                      aria-label="追加する予習カードのJSON"
                      className="w-full p-2.5 text-xs font-mono-num bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560]/60 border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58] resize-y"
                    />

                    <div className="flex justify-end">
                      <HoverTooltip
                        content={
                          jsonInput.trim()
                            ? '貼り付けた内容のルール（文頭括弧・文字数・重複）を確認して登録します'
                            : '上の枠にAIから返ってきた内容を貼り付けると追加できます'
                        }
                      >
                        <button
                          type="button"
                          disabled={!jsonInput.trim()}
                          onClick={handleImportPreviewCard}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-xl transition-colors disabled:opacity-45"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {simpleMode ? '練習カードに追加' : '予習カードに追加'}
                        </button>
                      </HoverTooltip>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Browse Footer */}
            <div className="shrink-0 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5] space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <HoverTooltip
                  className="flex min-w-0"
                  content="直近3回とかぶらない別の練習カードへ切り替えます"
                >
                  <button
                    type="button"
                    onClick={() => pickNextCard(false)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs sm:text-sm font-semibold bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-xl transition-colors"
                  >
                    <Shuffle className="w-4 h-4 text-[#3D5A58] shrink-0" />
                    別の予習カード
                  </button>
                </HoverTooltip>
                <HoverTooltip
                  className="flex min-w-0"
                  content="上の3パネルを見比べながら、この場で音声・文字入力して練習します"
                >
                  <button
                    type="button"
                    onClick={handleEnterPractice}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs sm:text-sm font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-xl transition-colors"
                  >
                    <Mic className="w-4 h-4 shrink-0" />
                    この型で話す
                  </button>
                </HoverTooltip>
              </div>
              {localStatus && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs text-[#3D5A58] truncate text-center"
                >
                  {localStatus}
                </p>
              )}
            </div>
          </>
        ) : (
          /* PRACTICE MODE: Top ~1.5-panel height scrollable reference frame + Bottom live input area */
          <div className="flex-1 min-h-0 flex flex-col bg-[#F4F1EA]/60">
            {/* Compact Guide Strip */}
            <div className="shrink-0 px-4 py-2 bg-[#E3ECEB] border-b border-[#DFDAD2]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#3D5A58] truncate">
                  {currentCard.lens}（{currentCard.category}）
                </span>
                <span className="text-[#6B6560] shrink-0">
                  上下スクロールで3パネル参照
                </span>
              </div>
              <p className="text-xs font-semibold text-[#2C2A29] mt-0.5 leading-snug">
                {currentCard.guide}
              </p>
            </div>

            {/* ~1.5 Panel Height Scrollable Reference Region (3 Panels stacked vertically) */}
            <div
              ref={panelsScrollRef}
              aria-label="予習カード参照パネル（上下スクロール）"
              className="shrink-0 h-[36%] min-h-[168px] max-h-[245px] overflow-y-auto px-3.5 py-2.5 border-b border-[#DFDAD2] bg-[#FAF8F5]"
            >
              {renderThreePanels(true)}
            </div>

            {/* Remaining Space: Practice Input Card */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#FFFFFF]">
              <textarea
                ref={practiceTextareaRef}
                value={practiceText}
                onChange={(e) => {
                  setPracticeText(e.target.value);
                  if (lastSavedNotice && e.target.value.length > 0) {
                    setLastSavedNotice(null);
                  }
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSavePractice();
                  }
                }}
                placeholder="上の例文やつなぎ言葉メモを見ながら、自分の出来事を80字前後で話してみましょう..."
                aria-label="予習メモ入力欄"
                className="flex-1 min-h-0 w-full p-3.5 text-base sm:text-base leading-relaxed text-[#2C2A29] placeholder:text-[#6B6560]/65 bg-transparent resize-none focus:outline-none overflow-y-auto"
              />

              {isRecording && (
                <div className="shrink-0 px-3.5 py-1.5 bg-[#B84A39]/8 border-t border-[#B84A39]/20 flex items-center justify-between gap-2 text-xs text-[#B84A39]">
                  <span className="font-medium truncate">
                    {interimText ? `認識中：${interimText}` : '音声を聴き取っています...'}
                  </span>
                  <span className="font-mono-num text-xs shrink-0">ja-JP</span>
                </div>
              )}

              {/* Realtime 80-char counter */}
              <div className="shrink-0 px-3.5 py-2 bg-[#FAF8F5] border-t border-[#DFDAD2] space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="font-mono-num text-sm font-semibold whitespace-nowrap"
                    style={{ color: counterColor }}
                  >
                    {practiceCharCount}
                    <span className="text-xs font-normal text-[#6B6560]"> / 80字</span>
                  </span>
                  <span
                    className="text-xs sm:text-xs truncate"
                    style={{ color: counterColor }}
                  >
                    {practiceEval.message}
                  </span>
                </div>
                <div
                  className="h-1.5 w-full bg-[#DFDAD2]/80 rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.min(practiceCharCount, 100)}
                  aria-valuemin={0}
                  aria-valuemax={80}
                  aria-label="80字目標の進捗"
                >
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${practiceEval.progressPercent}%`,
                      backgroundColor: counterColor,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Practice Footer */}
            <div className="shrink-0 px-3.5 py-2.5 border-t border-[#DFDAD2] bg-[#FAF8F5] space-y-2">
              {lastSavedNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-2.5 rounded-xl bg-[#E3ECEB] border border-[#3D5A58]/25 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#2E7D5B]">
                      ✓ 履歴の「予習」タブに保存しました（{lastSavedNotice.length}字）
                    </p>
                    <p className="text-xs text-[#6B6560] mt-0.5 leading-snug">
                      連続日数に反映済みです。あとから「編集」で60の型へ移すこともできます。
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenPreviewHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          setLastSavedNotice(null);
                          onOpenPreviewHistory();
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#3D5A58] hover:bg-[#314a48] rounded-lg transition-colors whitespace-nowrap"
                      >
                        予習履歴を見る
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLastSavedNotice(null)}
                      className="px-2 py-1.5 text-xs font-medium text-[#6B6560] hover:text-[#2C2A29] rounded-lg whitespace-nowrap"
                    >
                      閉じる
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <HoverTooltip
                  className="flex min-w-0"
                  content={
                    isRecording
                      ? '音声入力を止めます'
                      : '上の例文を見ながら声に出して文字入力します'
                  }
                >
                  <button
                    type="button"
                    onClick={toggleRecording}
                    className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs sm:text-sm font-semibold text-white rounded-xl transition-colors ${
                      isRecording
                        ? 'bg-[#B84A39] hover:bg-[#9e3d2e]'
                        : 'bg-[#3D5A58] hover:bg-[#314a48]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-4 h-4 fill-current shrink-0" />
                        録音停止
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 shrink-0" />
                        音声入力
                      </>
                    )}
                  </button>
                </HoverTooltip>

                <HoverTooltip
                  className="flex min-w-0"
                  content="予習メモとして履歴の「予習」タブへ保存します（連続日数にカウント・あとから60型へ変更可）"
                >
                  <button
                    type="button"
                    onClick={handleSavePractice}
                    className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs sm:text-sm font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-xl transition-colors"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    予習として保存
                  </button>
                </HoverTooltip>
              </div>

              <div className="flex items-center justify-between gap-2 min-h-[24px] px-0.5">
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs text-[#6B6560] truncate min-w-0 flex-1"
                >
                  {localStatus || '保存先：履歴の「予習」タブ（連続日数に反映）'}
                </p>
                <div className="flex items-center gap-2.5 shrink-0">
                  <HoverTooltip content="入力画面のままカード一覧から別のカードを直接選びます">
                    <button
                      type="button"
                      onClick={() => handleOpenCardList('practice')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#3D5A58] hover:underline whitespace-nowrap"
                    >
                      <List className="w-3 h-3" />
                      一覧
                    </button>
                  </HoverTooltip>
                  <HoverTooltip content="入力画面のままランダムで別の練習カードへ切り替えます">
                    <button
                      type="button"
                      onClick={() => pickNextCard(false)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#3D5A58] hover:underline whitespace-nowrap"
                    >
                      <Shuffle className="w-3 h-3" />
                      別のカード
                    </button>
                  </HoverTooltip>
                  <HoverTooltip content="練習入力欄の文字を消します">
                    <button
                      type="button"
                      onClick={handleClearPractice}
                      disabled={!practiceText && !isRecording}
                      className="text-xs font-medium text-[#6B6560] hover:text-[#2C2A29] disabled:opacity-40 whitespace-nowrap"
                    >
                      クリア
                    </button>
                  </HoverTooltip>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
