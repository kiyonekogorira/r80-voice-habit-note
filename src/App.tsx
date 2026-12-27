import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  FileJson,
  HelpCircle,
  History,
  Loader2,
  Mic,
  Pencil,
  RefreshCw,
  Settings,
  Share2,
  Shuffle,
  Sparkles,
  Square,
  Star,
  WifiOff,
  X,
} from 'lucide-react';
import { BUILTIN_PATTERNS } from './data/patterns';
import { BUILTIN_PREVIEW_CARDS } from './data/previewCards';
import {
  type ConnectorChipItem,
  pickDirectionalConnectorChips,
} from './data/r80Connectors';
import { DecisionPanel } from './components/DecisionPanel';
import { HoverTooltip } from './components/HoverTooltip';
import { PWAInstallButton } from './components/PWAInstallButton';
import { R80GuideText } from './components/R80GuideText';
import { UsageCountBadge } from './components/UsageCountBadge';

const EditLogModal = lazy(() =>
  import('./components/EditLogModal').then((m) => ({ default: m.EditLogModal })),
);
const HelpGuideModal = lazy(() =>
  import('./components/HelpGuideModal').then((m) => ({ default: m.HelpGuideModal })),
);
const HistoryModal = lazy(() =>
  import('./components/HistoryModal').then((m) => ({ default: m.HistoryModal })),
);
const JsonImportModal = lazy(() =>
  import('./components/JsonImportModal').then((m) => ({ default: m.JsonImportModal })),
);
const PatternsModal = lazy(() =>
  import('./components/PatternsModal').then((m) => ({ default: m.PatternsModal })),
);
const PreviewModal = lazy(() =>
  import('./components/PreviewModal').then((m) => ({ default: m.PreviewModal })),
);
const RestoreConfirmModal = lazy(() =>
  import('./components/RestoreConfirmModal').then((m) => ({ default: m.RestoreConfirmModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal })),
);
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSpeechInput } from './hooks/useSpeechInput';
import type {
  AppSettings,
  DecisionEvaluation,
  PatternCandidate,
  PendingRestoreData,
  PreviewCard,
  R80Log,
  R80Pattern,
} from './types';
import { evaluateNoteWithDecisionApi } from './utils/decisionApi';
import {
  AI_TARGET_OPTIONS,
  buildAiPrompt,
  buildMarkdownExport,
  calculateStreak,
  copyToClipboard,
  countPatternUsage,
  countPreviewCardUsage,
  countR80Chars,
  createBackupPayload,
  formatDateKey,
  formatTime,
  getCharCountEvaluation,
  isPreviewLog,
  loadStoredCustomPatterns,
  loadStoredCustomPreviewCards,
  loadStoredFavorites,
  loadStoredLogs,
  loadStoredRecentPatternIds,
  loadStoredSettings,
  mergeBackupData,
  parseAiImportJson,
  saveStoredCustomPatterns,
  saveStoredCustomPreviewCards,
  saveStoredFavorites,
  saveStoredLogs,
  saveStoredRecentPatternIds,
  saveStoredSettings,
  validateBackupPayload,
} from './utils/r80';

export default function App() {
  // Persistent state
  const [logs, setLogs] = useState<R80Log[]>(() => loadStoredLogs());
  const [customPatterns, setCustomPatterns] = useState<R80Pattern[]>(() =>
    loadStoredCustomPatterns(),
  );
  const [customPreviewCards, setCustomPreviewCards] = useState<PreviewCard[]>(() =>
    loadStoredCustomPreviewCards(),
  );
  const [favorites, setFavorites] = useState<number[]>(() => loadStoredFavorites());
  const [recentPatternIds, setRecentPatternIds] = useState<number[]>(() =>
    loadStoredRecentPatternIds(logs),
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadStoredSettings());

  // Connectivity state
  const isOnline = useOnlineStatus();

  // Editor state (free mode default)
  const [selectedPatternId, setSelectedPatternId] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [refAnim, setRefAnim] = useState<{
    mode: 'idle' | 'pick' | 'tick' | 'settle';
    key: number;
  }>({ mode: 'idle', key: 0 });
  const [isRouletteSpinning, setIsRouletteSpinning] = useState(false);

  // Toast feedback & timers
  const [toastMessage, setToastMessage] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const rouletteTimersRef = useRef<number[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Modals & companion panel
  const [isPatternsOpen, setIsPatternsOpen] = useState(false);
  const [patternsModalCategory, setPatternsModalCategory] = useState<string>('すべて');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyInitialFilter, setHistoryInitialFilter] = useState<string>('すべて');
  const [showOfflineRecoveryAction, setShowOfflineRecoveryAction] = useState(false);
  const [showAiLaunchAction, setShowAiLaunchAction] = useState(false);
  const [connectorChips, setConnectorChips] = useState<ConnectorChipItem[]>(() =>
    pickDirectionalConnectorChips(null, 3),
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHelpGuideOpen, setIsHelpGuideOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<R80Log | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestoreData | null>(null);
  const [jsonImportTarget, setJsonImportTarget] = useState<{
    open: boolean;
    log: R80Log | null;
  }>({ open: false, log: null });
  const [desktopTab, setDesktopTab] = useState<'decision' | 'recent'>(() =>
    loadStoredSettings().aiDecisionEnabled ? 'decision' : 'recent',
  );
  const [isMobileDecisionOpen, setIsMobileDecisionOpen] = useState(false);

  // Gemini Decision 2 state
  const [decisionState, setDecisionState] = useState<{
    targetLogId: number | null; // null = current draft
    targetLabel: string;
    evaluation: DecisionEvaluation | null;
    isLoading: boolean;
    error: string | null;
  }>({
    targetLogId: null,
    targetLabel: '',
    evaluation: null,
    isLoading: false,
    error: null,
  });
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const batchAbortRef = useRef(false);
  const prevOnlineRef = useRef(isOnline);

  // Sync persistence
  useEffect(() => {
    saveStoredLogs(logs);
  }, [logs]);

  useEffect(() => {
    saveStoredCustomPatterns(customPatterns);
  }, [customPatterns]);

  useEffect(() => {
    saveStoredCustomPreviewCards(customPreviewCards);
  }, [customPreviewCards]);

  useEffect(() => {
    saveStoredFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    saveStoredRecentPatternIds(recentPatternIds);
  }, [recentPatternIds]);

  useEffect(() => {
    saveStoredSettings(settings);
    const scale = settings.textScale ?? (settings.largeText ? 'large' : 'normal');
    document.documentElement.classList.toggle('r80-large-text', scale === 'large');
    document.documentElement.classList.toggle('r80-xlarge-text', scale === 'xlarge');
    document.documentElement.classList.toggle('r80-xxlarge-text', scale === 'xxlarge');
    if (!settings.aiDecisionEnabled) {
      setDesktopTab('recent');
      setIsMobileDecisionOpen(false);
    }
  }, [settings]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove(
        'r80-large-text',
        'r80-xlarge-text',
        'r80-xxlarge-text',
      );
    };
  }, []);

  // Close topmost open modal with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isHelpGuideOpen) {
        setIsHelpGuideOpen(false);
      } else if (editingLog) {
        setEditingLog(null);
      } else if (jsonImportTarget.open) {
        setJsonImportTarget({ open: false, log: null });
      } else if (pendingRestore) {
        setPendingRestore(null);
      } else if (isSettingsOpen) {
        setIsSettingsOpen(false);
      } else if (isPreviewOpen) {
        setIsPreviewOpen(false);
      } else if (isHistoryOpen) {
        setIsHistoryOpen(false);
      } else if (isPatternsOpen) {
        setIsPatternsOpen(false);
      } else if (isMobileDecisionOpen) {
        setIsMobileDecisionOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isHelpGuideOpen,
    editingLog,
    jsonImportTarget.open,
    pendingRestore,
    isSettingsOpen,
    isPreviewOpen,
    isHistoryOpen,
    isPatternsOpen,
    isMobileDecisionOpen,
  ]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 3400);
  }, []);

  // Notify once when connection comes back online if unjudged logs exist
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline && settings.aiDecisionEnabled) {
      const unjudgedCount = logs.filter(
        (log) => !log.decision && !isPreviewLog(log),
      ).length;
      if (unjudgedCount > 0) {
        setShowOfflineRecoveryAction(true);
        showToast(
          `オンラインに戻りました。未判定のメモが${unjudgedCount}件あります`,
        );
      }
    } else if (!isOnline) {
      setShowOfflineRecoveryAction(false);
    }
  }, [isOnline, settings.aiDecisionEnabled, logs, showToast]);

  const cancelRouletteSpin = useCallback(() => {
    if (rouletteTimersRef.current.length > 0) {
      rouletteTimersRef.current.forEach((id) => window.clearTimeout(id));
      rouletteTimersRef.current = [];
    }
    setIsRouletteSpinning(false);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      rouletteTimersRef.current.forEach((id) => window.clearTimeout(id));
      rouletteTimersRef.current = [];
    };
  }, []);

  const allPatterns = useMemo(
    () => [...BUILTIN_PATTERNS, ...customPatterns],
    [customPatterns],
  );

  const allPreviewCards = useMemo(
    () => [...BUILTIN_PREVIEW_CARDS, ...customPreviewCards],
    [customPreviewCards],
  );

  const patternUsageCounts = useMemo(() => countPatternUsage(logs), [logs]);

  const previewUsageCounts = useMemo(
    () => countPreviewCardUsage(logs, allPreviewCards),
    [logs, allPreviewCards],
  );

  const selectedPattern = useMemo(
    () => allPatterns.find((p) => p.id === selectedPatternId) ?? null,
    [allPatterns, selectedPatternId],
  );

  // 型カテゴリ変更時に、論理の向きが被らない3つの接続詞チップを更新
  useEffect(() => {
    setConnectorChips(
      pickDirectionalConnectorChips(selectedPattern?.category ?? null, 3),
    );
  }, [selectedPattern?.category]);

  const handleRefreshConnectorChips = useCallback(() => {
    setConnectorChips((prev) =>
      pickDirectionalConnectorChips(
        selectedPattern?.category ?? null,
        3,
        prev.map((c) => c.word),
      ),
    );
  }, [selectedPattern?.category]);

  const handleInsertConnector = useCallback(
    (word: string) => {
      const insertToken = `${word}、`;
      setText((prev) => {
        const trimmedEnd = prev.trimEnd();
        if (!trimmedEnd) return insertToken;
        if (/[。！？!?]$/.test(trimmedEnd)) {
          return `${trimmedEnd}${insertToken}`;
        }
        return `${trimmedEnd}。${insertToken}`;
      });
      textareaRef.current?.focus();
      showToast(`「${insertToken}」を挿入しました（続けて2文目を入力できます）`);
    },
    [showToast],
  );

  const favoritePatterns = useMemo(() => {
    const byId = new Map(allPatterns.map((p) => [p.id, p]));
    return favorites
      .map((id) => byId.get(id))
      .filter((p): p is R80Pattern => Boolean(p));
  }, [allPatterns, favorites]);

  const recentPatterns = useMemo(() => {
    const byId = new Map(allPatterns.map((p) => [p.id, p]));
    return recentPatternIds
      .map((id) => byId.get(id))
      .filter((p): p is R80Pattern => Boolean(p))
      .slice(0, 5);
  }, [allPatterns, recentPatternIds]);

  const recordRecentPattern = useCallback((patternId: number) => {
    setRecentPatternIds((prev) =>
      [patternId, ...prev.filter((id) => id !== patternId)].slice(0, 5),
    );
  }, []);

  const streakDays = useMemo(() => calculateStreak(logs), [logs]);

  const charCount = useMemo(() => countR80Chars(text), [text]);
  const charEval = useMemo(() => getCharCountEvaluation(charCount), [charCount]);

  // Speech input
  const handleFinalTranscript = useCallback((transcript: string) => {
    setText((prev) => {
      const trimmedPrev = prev.trimEnd();
      if (!trimmedPrev) return transcript;
      const needsSpace = !/[。、！？!?.\s]$/.test(trimmedPrev);
      return `${trimmedPrev}${needsSpace ? ' ' : ''}${transcript}`;
    });
  }, []);

  const handleSpeechFallback = useCallback(
    (message: string) => {
      showToast(message);
      textareaRef.current?.focus();
    },
    [showToast],
  );

  const { isRecording, interimText, toggleRecording, stopRecording } = useSpeechInput({
    onFinalTranscript: handleFinalTranscript,
    onFallback: handleSpeechFallback,
  });

  // Random pattern picker with decelerating roulette slide-down animation
  const handlePickRandom = () => {
    cancelRouletteSpin();
    const pool = allPatterns.filter((p) => p.id !== selectedPatternId);
    if (pool.length === 0) return;

    const finalPicked = pool[Math.floor(Math.random() * pool.length)];

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || pool.length < 2) {
      setSelectedPatternId(finalPicked.id);
      recordRecentPattern(finalPicked.id);
      setRefAnim((prev) => ({ mode: 'pick', key: prev.key + 1 }));
      showToast(`今日の型：「${finalPicked.category} / ${finalPicked.title}」`);
      return;
    }

    // Build 6 distinct intermediate patterns + finalPicked at the end
    const reelSteps: R80Pattern[] = [];
    const intermediatePool = allPatterns.filter((p) => p.id !== finalPicked.id);
    let lastId = selectedPatternId;
    for (let i = 0; i < 6; i += 1) {
      const candidates = intermediatePool.filter((p) => p.id !== lastId);
      const source = candidates.length > 0 ? candidates : intermediatePool;
      const step = source[Math.floor(Math.random() * source.length)];
      reelSteps.push(step);
      lastId = step.id;
    }
    reelSteps.push(finalPicked);

    // Decelerating cumulative schedule (ms): rapid -> braking -> final settle
    const stepDelays = [0, 75, 165, 280, 435, 650, 940];
    setIsRouletteSpinning(true);

    const timers: number[] = [];
    reelSteps.forEach((stepPattern, index) => {
      const isFinal = index === reelSteps.length - 1;
      const timerId = window.setTimeout(() => {
        setSelectedPatternId(stepPattern.id);
        setRefAnim((prev) => ({
          mode: isFinal ? 'settle' : 'tick',
          key: prev.key + 1,
        }));
        if (isFinal) {
          rouletteTimersRef.current = [];
          setIsRouletteSpinning(false);
          recordRecentPattern(stepPattern.id);
          showToast(`今日の型：「${stepPattern.category} / ${stepPattern.title}」`);
        }
      }, stepDelays[index]);
      timers.push(timerId);
    });

    rouletteTimersRef.current = timers;
  };

  const openPatternsModal = (initialCategory = 'すべて') => {
    setPatternsModalCategory(initialCategory);
    setIsPatternsOpen(true);
  };

  // Toggle favorite (unlimited)
  const handleToggleFavorite = (patternId: number) => {
    setFavorites((prev) => {
      if (prev.includes(patternId)) {
        showToast('お気に入りから外しました');
        return prev.filter((id) => id !== patternId);
      }
      showToast('お気に入りに追加しました');
      return [...prev, patternId];
    });
  };

  // Custom pattern edit & delete (ID 61+)
  const handleUpdateCustomPattern = (updated: R80Pattern) => {
    setCustomPatterns((prev) =>
      prev.map((p) => (p.id === updated.id ? { ...updated, isCustom: true } : p)),
    );
    showToast(`カスタム型「${updated.category} / ${updated.title}」を更新しました`);
  };

  const handleDeleteCustomPattern = (patternId: number) => {
    cancelRouletteSpin();
    setCustomPatterns((prev) => prev.filter((p) => p.id !== patternId));
    setFavorites((prev) => prev.filter((id) => id !== patternId));
    setRecentPatternIds((prev) => prev.filter((id) => id !== patternId));
    if (selectedPatternId === patternId) {
      setSelectedPatternId(null);
    }
    showToast('カスタム型を削除しました（保存済みの履歴は保持されます）');
  };

  // Preview cards: add custom card, delete custom card, and save separated preview log
  const handleAddCustomPreviewCard = (card: PreviewCard) => {
    setCustomPreviewCards((prev) => [...prev, { ...card, isCustom: true }]);
  };

  const handleDeleteCustomPreviewCard = (cardKey: string) => {
    setCustomPreviewCards((prev) => prev.filter((c) => c.key !== cardKey));
    showToast('追加した予習カードを削除しました');
  };

  const handleSavePreviewLog = (card: PreviewCard, practiceText: string) => {
    const trimmed = practiceText.trim();
    if (!trimmed) return;
    const now = new Date();
    const newLog: R80Log = {
      id: Date.now(),
      dateKey: formatDateKey(now),
      time: formatTime(now),
      isOrganized: true,
      isPreview: true,
      previewCardKey: card.key,
      patternId: null,
      category: card.category,
      title: card.title,
      guide: card.guide,
      tags: ['#予習', `#${card.title}`],
      rawText: trimmed,
      r80Text: trimmed,
      length: countR80Chars(trimmed),
    };
    setLogs((prev) => [newLog, ...prev]);
    showToast(`予習「${card.title}」として保存しました（${newLog.length}字）`);
  };

  // Save log
  const handleSave = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      showToast('保存するテキストを入力してください');
      textareaRef.current?.focus();
      return;
    }

    if (isRecording) {
      stopRecording();
    }

    const now = new Date();
    const isOrganized = selectedPattern !== null;
    const draftEvaluation =
      decisionState.targetLogId === null ? decisionState.evaluation ?? undefined : undefined;

    const newLog: R80Log = {
      id: Date.now(),
      dateKey: formatDateKey(now),
      time: formatTime(now),
      isOrganized,
      patternId: selectedPattern ? selectedPattern.id : null,
      category: selectedPattern ? selectedPattern.category : '未整理',
      title: selectedPattern ? selectedPattern.title : 'フリー入力',
      guide: selectedPattern ? selectedPattern.guide : '',
      tags: selectedPattern
        ? [`#${selectedPattern.category}`, `#${selectedPattern.title}`]
        : ['#未整理'],
      rawText: trimmed,
      r80Text: isOrganized ? trimmed : '',
      length: countR80Chars(trimmed),
      decision: draftEvaluation,
    };

    setLogs((prev) => [newLog, ...prev]);
    if (selectedPattern) {
      recordRecentPattern(selectedPattern.id);
    }
    setText('');
    setDecisionState((prev) =>
      prev.targetLogId === null
        ? {
            targetLogId: null,
            targetLabel: '',
            evaluation: null,
            isLoading: false,
            error: null,
          }
        : prev,
    );
    showToast(
      isOrganized
        ? `「${selectedPattern.title}」として保存しました（${newLog.length}字）`
        : `未整理メモとして保存しました（${newLog.length}字）`,
    );
  };

  // Manual edit save
  const handleSaveEditedLog = (updatedLog: R80Log) => {
    const savedLog: R80Log = {
      ...updatedLog,
      editedAt: new Date().toISOString(),
    };
    setLogs((prev) =>
      prev
        .map((item) => (item.id === savedLog.id ? savedLog : item))
        .sort((a, b) => {
          const dateCmp = b.dateKey.localeCompare(a.dateKey);
          if (dateCmp !== 0) return dateCmp;
          const timeCmp = b.time.localeCompare(a.time);
          if (timeCmp !== 0) return timeCmp;
          return b.id - a.id;
        }),
    );
    showToast('記録の変更を保存しました');
  };

  // Copy AI prompt (for draft or specific log)
  const handleCopyPromptForText = async (sourceText: string, label?: string) => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      showToast('コピーするテキストを入力してください');
      return;
    }
    const prompt = buildAiPrompt(trimmed, allPatterns);
    const ok = await copyToClipboard(prompt);
    if (ok) {
      setShowAiLaunchAction(true);
      showToast(
        label
          ? `${label}のAI用プロンプトをコピーしました`
          : 'AI用プロンプトをコピーしました',
      );
    } else {
      showToast('クリップボードへのコピーに失敗しました');
    }
  };

  // Run Gemini Decision 2 on draft
  const handleEvaluateDraft = async () => {
    if (!settings.aiDecisionEnabled) return;
    if (!isOnline) {
      showToast('オフライン中はAI判定を使えません。「AI用コピー」をご利用ください。');
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) {
      showToast('判定するメモを入力してください');
      textareaRef.current?.focus();
      return;
    }

    setDesktopTab('decision');
    setIsMobileDecisionOpen(true);
    setDecisionState({
      targetLogId: null,
      targetLabel: selectedPattern
        ? `入力中のメモ（${selectedPattern.category} / ${selectedPattern.title}）`
        : '入力中のメモ（フリー入力）',
      evaluation: null,
      isLoading: true,
      error: null,
    });

    try {
      const evaluation = await evaluateNoteWithDecisionApi({
        text: trimmed,
        patterns: allPatterns,
        selectedPattern,
      });
      setDecisionState({
        targetLogId: null,
        targetLabel: selectedPattern
          ? `入力中のメモ（${selectedPattern.category} / ${selectedPattern.title}）`
          : '入力中のメモ（フリー入力）',
        evaluation,
        isLoading: false,
        error: null,
      });
      const top = evaluation.pattern.topCandidates[0];
      if (top) {
        showToast(
          `AI判定完了：おすすめ「${top.category} / ${top.title}」（${Math.round(top.probability * 100)}%）`,
        );
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI判定中にエラーが発生しました。';
      setDecisionState((prev) => ({
        ...prev,
        isLoading: false,
        error: message,
      }));
      showToast(message);
    }
  };

  // Run Gemini Decision 2 on a saved log
  const handleEvaluateLog = async (log: R80Log) => {
    if (!settings.aiDecisionEnabled) return;
    if (!isOnline) {
      showToast('オフライン中はAI判定を使えません。「AI用コピー」をご利用ください。');
      return;
    }

    const sourceText = log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
    const matchedPattern =
      log.patternId !== null
        ? allPatterns.find((p) => p.id === log.patternId) ?? null
        : null;

    setDesktopTab('decision');
    setIsMobileDecisionOpen(true);
    setDecisionState({
      targetLogId: log.id,
      targetLabel: `記録（${log.dateKey} ${log.time}）`,
      evaluation: log.decision ?? null,
      isLoading: true,
      error: null,
    });

    try {
      const evaluation = await evaluateNoteWithDecisionApi({
        text: sourceText,
        patterns: allPatterns,
        selectedPattern: matchedPattern,
      });
      setLogs((prev) =>
        prev.map((item) => (item.id === log.id ? { ...item, decision: evaluation } : item)),
      );
      setDecisionState({
        targetLogId: log.id,
        targetLabel: `記録（${log.dateKey} ${log.time}）`,
        evaluation,
        isLoading: false,
        error: null,
      });
      showToast('記録のAI判定・採点を更新しました');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI判定中にエラーが発生しました。';
      setDecisionState((prev) => ({
        ...prev,
        isLoading: false,
        error: message,
      }));
      showToast(message);
    }
  };

  // Batch-evaluate unjudged logs sequentially with safety cap and cancellation support
  const handleBatchEvaluateLogs = async (targetLogs: R80Log[]) => {
    if (!settings.aiDecisionEnabled || !isOnline || targetLogs.length === 0) return;
    if (batchProgress) return;

    const cappedLogs = targetLogs.slice(0, 10);
    batchAbortRef.current = false;
    setBatchProgress({ current: 0, total: cappedLogs.length });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < cappedLogs.length; i += 1) {
      if (batchAbortRef.current) break;
      const log = cappedLogs[i];
      setBatchProgress({ current: i + 1, total: cappedLogs.length });

      const sourceText = log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
      const matchedPattern =
        log.patternId !== null
          ? allPatterns.find((p) => p.id === log.patternId) ?? null
          : null;

      try {
        const evaluation = await evaluateNoteWithDecisionApi({
          text: sourceText,
          patterns: allPatterns,
          selectedPattern: matchedPattern,
        });
        setLogs((prev) =>
          prev.map((item) => (item.id === log.id ? { ...item, decision: evaluation } : item)),
        );
        successCount += 1;
      } catch {
        failCount += 1;
      }
    }

    const aborted = batchAbortRef.current;
    batchAbortRef.current = false;
    setBatchProgress(null);

    if (aborted) {
      showToast(`判定を停止しました（完了${successCount}件 / スキップ${failCount}件）`);
    } else if (failCount > 0) {
      showToast(`判定完了：成功${successCount}件 / スキップ${failCount}件`);
    } else {
      showToast(`未判定メモ${successCount}件のAI判定・採点が完了しました`);
    }
  };

  const handleCancelBatchEvaluate = () => {
    batchAbortRef.current = true;
  };

  // Apply pattern from Gemini Decision 2 recommendation
  const handleApplyCandidate = (candidate: PatternCandidate) => {
    if (candidate.patternId === null) return;
    const matched = allPatterns.find((p) => p.id === candidate.patternId);
    if (!matched) return;

    recordRecentPattern(matched.id);

    if (decisionState.targetLogId === null) {
      cancelRouletteSpin();
      setSelectedPatternId(matched.id);
      setRefAnim((prev) => ({ mode: 'pick', key: prev.key + 1 }));
      setIsMobileDecisionOpen(false);
      showToast(`型を「${matched.category} / ${matched.title}」に切り替えました`);
    } else {
      const targetId = decisionState.targetLogId;
      setLogs((prev) =>
        prev.map((log) => {
          if (log.id !== targetId) return log;
          const r80Body = log.r80Text || log.rawText;
          return {
            ...log,
            isOrganized: true,
            isPreview: false,
            patternId: matched.id,
            category: matched.category,
            title: matched.title,
            guide: matched.guide,
            tags: [`#${matched.category}`, `#${matched.title}`],
            r80Text: r80Body,
            length: countR80Chars(r80Body),
            decision: decisionState.evaluation ?? log.decision,
          };
        }),
      );
      setIsMobileDecisionOpen(false);
      showToast(`記録を「${matched.category} / ${matched.title}」として整理しました`);
    }
  };

  // Import AI JSON into target log (or create new organized log)
  const handleImportAiJson = (jsonInput: string, targetLog: R80Log | null): boolean => {
    try {
      const parsed = parseAiImportJson(jsonInput);

      let matchedPattern = allPatterns.find(
        (p) => p.category === parsed.category && p.title === parsed.title,
      );

      let addedNewPattern = false;
      if (parsed.isNew || !matchedPattern) {
        const maxId = allPatterns.reduce((acc, p) => Math.max(acc, p.id), 60);
        const created: R80Pattern = {
          id: maxId + 1,
          category: parsed.category,
          title: parsed.title,
          guide: parsed.guide || `${parsed.title}は〇〇だ。なぜなら、〜からだ。`,
          isCustom: true,
        };
        setCustomPatterns((prev) => [...prev, created]);
        matchedPattern = created;
        addedNewPattern = true;
      }

      const tags = [`#${matchedPattern.category}`, `#${matchedPattern.title}`];
      const r80Length = countR80Chars(parsed.r80);

      if (targetLog) {
        setLogs((prev) =>
          prev.map((item) =>
            item.id === targetLog.id
              ? {
                  ...item,
                  isOrganized: true,
                  isPreview: false,
                  patternId: matchedPattern!.id,
                  category: matchedPattern!.category,
                  title: matchedPattern!.title,
                  guide: matchedPattern!.guide,
                  tags,
                  r80Text: parsed.r80,
                  length: r80Length,
                }
              : item,
          ),
        );
      } else {
        const now = new Date();
        const createdLog: R80Log = {
          id: Date.now(),
          dateKey: formatDateKey(now),
          time: formatTime(now),
          isOrganized: true,
          patternId: matchedPattern.id,
          category: matchedPattern.category,
          title: matchedPattern.title,
          guide: matchedPattern.guide,
          tags,
          rawText: parsed.r80,
          r80Text: parsed.r80,
          length: r80Length,
        };
        setLogs((prev) => [createdLog, ...prev]);
      }

      recordRecentPattern(matchedPattern.id);

      showToast(
        addedNewPattern
          ? `新しい型「${matchedPattern.category} / ${matchedPattern.title}」を追加し、記録を登録しました`
          : targetLog
            ? `「${matchedPattern.category} / ${matchedPattern.title}」で記録を整理しました`
            : `「${matchedPattern.category} / ${matchedPattern.title}」として新規記録を追加しました`,
      );
      setShowAiLaunchAction(false);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'JSONの取り込みに失敗しました。';
      showToast(msg);
      return false;
    }
  };

  const handleDeleteLog = (logId: number) => {
    setLogs((prev) => prev.filter((item) => item.id !== logId));
    if (decisionState.targetLogId === logId) {
      setDecisionState({
        targetLogId: null,
        targetLabel: '',
        evaluation: null,
        isLoading: false,
        error: null,
      });
    }
    showToast('記録を削除しました');
  };

  const handleCopyVisibleMarkdown = async (visibleLogs: R80Log[]) => {
    const md = buildMarkdownExport(visibleLogs);
    const ok = await copyToClipboard(md);
    showToast(
      ok
        ? `表示中の${visibleLogs.length}件をMarkdown形式でコピーしました`
        : 'Markdownのコピーに失敗しました',
    );
  };

  const handleExportBackup = () => {
    const payload = createBackupPayload(
      favorites,
      customPatterns,
      logs,
      customPreviewCards,
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `r80-backup-${formatDateKey(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('バックアップJSONを保存しました');
  };

  // Validate backup file first and show preview dialog (no immediate overwrite!)
  const handleSelectRestoreFile = async (file: File) => {
    try {
      const content = await file.text();
      const raw = JSON.parse(content);
      const validated = validateBackupPayload(raw);
      setPendingRestore({
        fileName: file.name,
        exportedAt: validated.exportedAt,
        favorites: validated.favorites,
        customPatterns: validated.customPatterns,
        customPreviewCards: validated.customPreviewCards,
        logs: validated.logs,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'バックアップJSONの読み込みに失敗しました。';
      showToast(msg);
    }
  };

  const handleMergeRestore = () => {
    if (!pendingRestore) return;
    const merged = mergeBackupData(
      { logs, customPatterns, customPreviewCards, favorites },
      {
        logs: pendingRestore.logs,
        customPatterns: pendingRestore.customPatterns,
        customPreviewCards: pendingRestore.customPreviewCards,
        favorites: pendingRestore.favorites,
      },
    );
    setLogs(merged.logs);
    setCustomPatterns(merged.customPatterns);
    setCustomPreviewCards(merged.customPreviewCards);
    setFavorites(merged.favorites);
    setPendingRestore(null);
    const previewSuffix =
      merged.addedPreviewCardsCount > 0
        ? `・予習カード+${merged.addedPreviewCardsCount}件`
        : '';
    showToast(
      `統合復元しました（新規記録+${merged.addedLogsCount}件・カスタム型+${merged.addedPatternsCount}件${previewSuffix}）`,
    );
  };

  const handleOverwriteRestore = () => {
    if (!pendingRestore) return;
    setFavorites(pendingRestore.favorites);
    setCustomPatterns(pendingRestore.customPatterns);
    setCustomPreviewCards(pendingRestore.customPreviewCards);
    setLogs(pendingRestore.logs);
    setSelectedPatternId(null);
    setPendingRestore(null);
    showToast(
      `全件上書き復元しました（記録${pendingRestore.logs.length}件・カスタム型${pendingRestore.customPatterns.length}件）`,
    );
  };

  const handleClear = () => {
    if (isRecording) {
      stopRecording();
    }
    setText('');
    if (decisionState.targetLogId === null) {
      setDecisionState({
        targetLogId: null,
        targetLabel: '',
        evaluation: null,
        isLoading: false,
        error: null,
      });
    }
    showToast('入力内容をクリアしました');
  };

  const retryCurrentDecision = () => {
    if (decisionState.targetLogId !== null) {
      const target = logs.find((l) => l.id === decisionState.targetLogId);
      if (target) {
        void handleEvaluateLog(target);
        return;
      }
    }
    void handleEvaluateDraft();
  };

  const counterColor =
    charEval.state === 'optimal'
      ? '#2E7D5B'
      : charEval.state === 'over'
        ? '#B86B27'
        : charEval.state === 'short'
          ? '#3D5A58'
          : '#6B6560';

  const recentLogs = useMemo(() => logs.slice(0, 10), [logs]);
  const isSimple = settings.simpleMode;
  const showAiDecision = settings.aiDecisionEnabled;

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#F4F1EA] text-[#2C2A29] flex flex-col">
      <div className="w-full max-w-7xl mx-auto h-full flex flex-col lg:flex-row lg:gap-5 px-3 sm:px-5 py-2.5 sm:py-4 min-h-0">
        {/* PRIMARY SINGLE-SCREEN VOICE STUDIO */}
        <main className="flex-1 lg:flex-none lg:w-[56%] h-full flex flex-col gap-2.5 min-h-0">
          {/* 1. Fixed Header Bar */}
          <header className="shrink-0 flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#2C2A29] truncate">
                R80 音声習慣化ノート
              </h1>
              <p className="font-mono-num text-[10.5px] sm:text-xs text-[#6B6560] leading-tight mt-0.5 whitespace-nowrap">
                連続 {streakDays}日 <span aria-hidden="true">·</span> 合計 {logs.length}件
                {!isOnline && (
                  <>
                    {' '}
                    <span aria-hidden="true">·</span>{' '}
                    <span className="font-sans text-[#B86B27] font-medium">オフライン</span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <HoverTooltip
                placement="bottom"
                content="全型の中からルーレットでランダムに1つお題を選びます"
              >
                <button
                  type="button"
                  onClick={handlePickRandom}
                  className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 min-h-[38px] sm:min-h-[40px] text-xs sm:text-xs font-medium border rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    isRouletteSpinning
                      ? 'bg-[#E3ECEB] text-[#3D5A58] border-[#3D5A58]/50'
                      : 'bg-[#FAF8F5] text-[#2C2A29] border-[#DFDAD2] hover:bg-[#E3ECEB] hover:border-[#3D5A58]/40'
                  }`}
                >
                  <Shuffle className="hidden sm:block w-3.5 h-3.5 text-[#3D5A58] shrink-0" />
                  <span className="sm:hidden">ランダム</span>
                  <span className="hidden sm:inline">今日のランダム</span>
                </button>
              </HoverTooltip>

              <HoverTooltip
                placement="bottom"
                content={
                  isSimple
                    ? 'すべてのお題（思考の型）から検索やカテゴリで選びます'
                    : '全60型と追加したカスタム型から検索・絞り込みで選びます'
                }
              >
                <button
                  type="button"
                  onClick={() => openPatternsModal('すべて')}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 min-h-[38px] sm:min-h-[40px] text-xs sm:text-xs font-medium bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:border-[#3D5A58]/40 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <BookOpen className="hidden sm:block w-3.5 h-3.5 text-[#3D5A58] shrink-0" />
                  {isSimple ? 'お題一覧' : `全${allPatterns.length}型`}
                </button>
              </HoverTooltip>

              <HoverTooltip
                placement="bottom"
                content="つなぎ言葉の例文を見ながら、画面を変えずに声出し練習できます"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isRecording) stopRecording();
                    setIsPreviewOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 min-h-[38px] sm:min-h-[40px] text-xs sm:text-xs font-medium bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:border-[#3D5A58]/40 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Compass className="hidden sm:block w-3.5 h-3.5 text-[#3D5A58] shrink-0" />
                  予習
                </button>
              </HoverTooltip>

              <HoverTooltip
                placement="bottom"
                content="これまでに保存したメモの検索・修正・バックアップを行います"
              >
                <button
                  type="button"
                  onClick={() => {
                    setHistoryInitialFilter('すべて');
                    setIsHistoryOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 min-h-[38px] sm:min-h-[40px] text-xs sm:text-xs font-medium bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:border-[#3D5A58]/40 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <History className="hidden sm:block w-3.5 h-3.5 text-[#3D5A58] shrink-0" />
                  履歴
                </button>
              </HoverTooltip>

              <HoverTooltip
                placement="bottom"
                content="QRコードやURLコピーでスマホや家族にこのアプリを共有します"
              >
                <button
                  type="button"
                  onClick={() => setIsShareOpen(true)}
                  aria-label="アプリを共有"
                  className="inline-flex items-center justify-center min-w-[34px] sm:min-w-[40px] min-h-[38px] sm:min-h-[40px] bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:text-[#2C2A29] rounded-xl transition-colors shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </HoverTooltip>

              <HoverTooltip
                placement="bottom"
                content="文字サイズ・やさしい言葉表示・ホーム画面追加・使い方ガイドを開きます"
              >
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  aria-label="アプリ設定を開く"
                  className="inline-flex items-center justify-center min-w-[34px] sm:min-w-[40px] min-h-[38px] sm:min-h-[40px] bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:text-[#2C2A29] rounded-xl transition-colors shrink-0"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </HoverTooltip>
            </div>
          </header>

          {/* 2. Fixed 2-Tier Pattern Bar (1-row horizontal scroll: Free + Favorites trigger + 5 Recently Used) */}
          <nav
            aria-label="型クイック切替（最近使った5件）"
            className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
          >
            <HoverTooltip
              placement="bottom"
              className="inline-flex shrink-0"
              content="お題を決めずにそのまま話して保存します（あとから型を付けられます）"
            >
              <button
                type="button"
                onClick={() => {
                  cancelRouletteSpin();
                  setSelectedPatternId(null);
                  setRefAnim((prev) => ({ mode: 'idle', key: prev.key }));
                }}
                className={`px-3 min-h-[38px] text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  selectedPatternId === null
                    ? 'bg-[#3D5A58] text-white'
                    : 'bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:text-[#2C2A29]'
                }`}
              >
                フリー
              </button>
            </HoverTooltip>

            <HoverTooltip
              placement="bottom"
              className="inline-flex shrink-0"
              content="★を付けたお気に入りの型一覧を開きます（件数制限なし）"
            >
              <button
                type="button"
                onClick={() => openPatternsModal('お気に入り')}
                aria-label={`お気に入りの型を見る（${favoritePatterns.length}/${allPatterns.length}）`}
                className="inline-flex items-center gap-1 px-2.5 min-h-[38px] text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] hover:border-[#3D5A58]/40"
              >
                <Star className="w-3.5 h-3.5 fill-[#B86B27] text-[#B86B27] shrink-0" />
                <span>お気に入り</span>
                <span className="font-mono-num text-xs text-[#6B6560]">
                  {favoritePatterns.length}/{allPatterns.length}
                </span>
              </button>
            </HoverTooltip>

            {recentPatterns.length > 0 && (
              <span
                className="w-px h-5 bg-[#DFDAD2] shrink-0 mx-0.5"
                aria-hidden="true"
              />
            )}

            {recentPatterns.map((pattern) => {
              const isSelected = selectedPatternId === pattern.id;
              return (
                <HoverTooltip
                  key={pattern.id}
                  placement="bottom"
                  className="inline-flex shrink-0"
                  content={`最近使った型「${pattern.category} / ${pattern.title}」に切り替えます`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      cancelRouletteSpin();
                      setSelectedPatternId(pattern.id);
                      setRefAnim((prev) => ({ mode: 'pick', key: prev.key + 1 }));
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#3D5A58] text-white'
                        : 'bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:text-[#2C2A29]'
                    }`}
                  >
                    <span>{pattern.title}</span>
                    {!isSelected && (
                      <UsageCountBadge
                        count={patternUsageCounts[pattern.id] ?? 0}
                        placement="bottom"
                      />
                    )}
                  </button>
                </HoverTooltip>
              );
            })}
          </nav>

          {/* 3. Main Input Card (Flexible Region) */}
          <section
            aria-label="R80入力カード"
            className="flex-1 min-h-0 flex flex-col bg-[#FAF8F5] border border-[#DFDAD2] rounded-2xl overflow-hidden"
          >
            {/* Fixed Reference Bar — NEVER disappears while typing */}
            <div className="shrink-0 px-3.5 py-2.5 min-h-[66px] bg-[#E3ECEB] border-b border-[#DFDAD2] overflow-hidden flex flex-col justify-center">
              <div
                key={refAnim.key}
                className={
                  refAnim.mode === 'tick'
                    ? 'animate-roulette-tick'
                    : refAnim.mode === 'settle'
                      ? 'animate-roulette-settle'
                      : refAnim.mode === 'pick'
                        ? 'animate-ref-pick'
                        : ''
                }
              >
                {selectedPattern ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-xs">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className="font-semibold text-[#3D5A58]">
                          {selectedPattern.category}
                        </span>
                        <span className="text-[#6B6560]">/</span>
                        <span className="font-bold text-[#2C2A29] truncate">
                          {selectedPattern.title}
                        </span>
                      </div>
                      <span className="font-mono-num text-[#6B6560] shrink-0">
                        {isRouletteSpinning
                          ? '抽選中...'
                          : `${selectedPattern.id} / ${allPatterns.length}`}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#2C2A29] font-medium mt-1 leading-snug">
                      <R80GuideText guide={selectedPattern.guide} />
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-xs">
                      <span className="font-semibold text-[#3D5A58]">
                        {isSimple ? '自由に話すモード' : 'フリー入力モード'}
                      </span>
                      <span className="text-[#6B6560]">
                        {isSimple ? 'お題はあとから選べます' : '型はあとから分類できます'}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#2C2A29] mt-0.5 leading-snug">
                      聴き終えた直後の気づきをそのまま声に出して残しましょう。
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Directional Connector Chips (1-tap insert into 2nd sentence) */}
            <div
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF8F5]/90 border-b border-[#DFDAD2]/80 overflow-x-auto no-scrollbar"
              role="group"
              aria-label="2文目の接続詞ヒント（タップで挿入）"
            >
              <span className="text-xs font-medium text-[#6B6560] whitespace-nowrap shrink-0">
                2文目:
              </span>
              {connectorChips.map((chip) => (
                <HoverTooltip
                  key={chip.word}
                  placement="bottom"
                  className="inline-flex shrink-0"
                  content={`${chip.shortLabel}：${chip.description}（タップで挿入）`}
                >
                  <button
                    type="button"
                    onClick={() => handleInsertConnector(chip.word)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-[#FFFFFF] hover:bg-[#E3ECEB] border border-[#DFDAD2] hover:border-[#3D5A58]/40 rounded-full transition-colors whitespace-nowrap shrink-0 min-h-[28px]"
                  >
                    <span className="px-1 py-0.5 rounded bg-[#E3ECEB] text-[#3D5A58] font-semibold leading-none">
                      {chip.shortLabel}
                    </span>
                    <span className="font-medium text-[#2C2A29]">{chip.word}、</span>
                  </button>
                </HoverTooltip>
              ))}
              <HoverTooltip
                placement="bottom"
                className="inline-flex shrink-0 ml-auto"
                content={
                  selectedPattern
                    ? `同じ型カテゴリ（${selectedPattern.category}）から別の論理の向き・接続詞の3候補に入れ替わります`
                    : '別の論理の向き・接続詞の3候補に入れ替わります'
                }
              >
                <button
                  type="button"
                  onClick={handleRefreshConnectorChips}
                  aria-label="接続詞ヒントを入れ替える"
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#3D5A58] hover:bg-[#E3ECEB] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[28px]"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  入替
                </button>
              </HoverTooltip>
            </div>

            {/* Flexible Multiline Textarea (ONLY vertically elastic region) */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#FFFFFF] relative">
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSave();
                  }
                }}
                placeholder={
                  selectedPattern
                    ? '上のガイドを見ながら、自分の言葉で80字前後に話してみましょう...'
                    : 'マイクボタンまたはキーボードの音声入力で、思いついたことを話してみましょう...'
                }
                aria-label="R80メモ入力欄"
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
            </div>

            {/* Fixed Realtime 80-Char Counter + 3-Stage Gauge + Conditional AI Decision Trigger */}
            <div className="shrink-0 px-3.5 py-2.5 bg-[#FAF8F5] border-t border-[#DFDAD2] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span
                    className="font-mono-num text-sm font-semibold whitespace-nowrap"
                    style={{ color: counterColor }}
                  >
                    {charCount}
                    <span className="text-xs font-normal text-[#6B6560]"> / 80字</span>
                  </span>
                  <span
                    className="text-xs sm:text-xs truncate"
                    style={{ color: counterColor }}
                  >
                    {charEval.message}
                  </span>
                </div>

                {showAiDecision && (
                  <HoverTooltip
                    className="inline-flex shrink-0"
                    content={
                      !isOnline
                        ? 'オフライン中はAI判定を使えません。「AI用コピー」はそのまま使えます'
                        : !text.trim()
                          ? 'メモを入力すると、AIがおすすめの型の上位3候補と完成度を採点します'
                          : '入力中のメモをAIが採点し、ぴったりの型の上位3候補を提案します'
                    }
                  >
                    <button
                      type="button"
                      disabled={!text.trim() || decisionState.isLoading || !isOnline}
                      onClick={handleEvaluateDraft}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs sm:text-xs font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[32px] disabled:opacity-45"
                    >
                      {!isOnline ? (
                        <>
                          <WifiOff className="w-3.5 h-3.5" />
                          オフライン
                        </>
                      ) : decisionState.isLoading && decisionState.targetLogId === null ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          判定中
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          {isSimple ? 'AIチェック' : 'AI判定・採点'}
                        </>
                      )}
                    </button>
                  </HoverTooltip>
                )}
              </div>

              <div
                className="h-1.5 w-full bg-[#DFDAD2]/80 rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.min(charCount, 100)}
                aria-valuemin={0}
                aria-valuemax={80}
                aria-label="80字目標の進捗"
              >
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${charEval.progressPercent}%`,
                    backgroundColor: counterColor,
                  }}
                />
              </div>
            </div>
          </section>

          {/* 4. Fixed Footer Action Bar */}
          <footer className="shrink-0 space-y-1.5">
            {/* Persistent AI Copy -> Open AI -> Import Reply Mini Guide Bar */}
            {showAiLaunchAction && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#E3ECEB] border border-[#3D5A58]/25"
              >
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-[#2C2A29] mr-0.5">
                    コピー済み:
                  </span>
                  {(() => {
                    const target = AI_TARGET_OPTIONS.find(
                      (opt) => opt.key === (settings.aiTargetApp ?? 'gemini'),
                    );
                    if (!target?.url) return null;
                    return (
                      <a
                        href={target.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#3D5A58] hover:bg-[#314a48] rounded-lg whitespace-nowrap transition-colors min-h-[32px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        ① {target.label}を開く
                      </a>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setJsonImportTarget({ open: true, log: null })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#2E7D5B] hover:bg-[#25664a] rounded-lg whitespace-nowrap transition-colors min-h-[32px]"
                  >
                    <FileJson className="w-3.5 h-3.5 shrink-0" />
                    {(settings.aiTargetApp ?? 'gemini') !== 'none'
                      ? '② 返事を入れる'
                      : '返事を入れる'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAiLaunchAction(false)}
                  aria-label="案内を閉じる"
                  className="p-1 text-[#6B6560] hover:text-[#2C2A29] rounded-lg shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Top Row: 3 Equal Buttons (All features always usable) */}
            <div className="grid grid-cols-3 gap-2">
              <HoverTooltip
                className="flex min-w-0"
                content={
                  isRecording
                    ? '音声入力を止めます'
                    : !isOnline
                      ? '電波がない環境ではキーボード入力が確実です（音声入力は端末により利用できます）'
                      : 'マイクに向かって話した内容をそのまま文字にします'
                }
              >
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`w-full flex items-center justify-center gap-1.5 min-h-[46px] px-2 text-xs sm:text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap ${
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
                content={
                  isSimple
                    ? 'GeminiやChatGPTにそのまま貼って80字に整えてもらう文をコピーします'
                    : '外部AI（Gemini等）へ貼ってR80整形・型分類してもらうプロンプトをコピーします'
                }
              >
                <button
                  type="button"
                  onClick={() => handleCopyPromptForText(text)}
                  className="w-full flex items-center justify-center gap-1.5 min-h-[46px] px-2 text-xs sm:text-sm font-semibold bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-xl transition-colors whitespace-nowrap"
                >
                  <Copy className="w-4 h-4 text-[#3D5A58] shrink-0" />
                  {isSimple ? (
                    <>
                      <span className="sm:hidden">AIに送る</span>
                      <span className="hidden sm:inline">AIに送るコピー</span>
                    </>
                  ) : (
                    'AI用コピー'
                  )}
                </button>
              </HoverTooltip>

              <HoverTooltip
                className="flex min-w-0"
                content="いま入力したメモをこの端末に保存します（連続日数にカウントされます）"
              >
                <button
                  type="button"
                  onClick={handleSave}
                  className="w-full flex items-center justify-center gap-1.5 min-h-[46px] px-2 text-xs sm:text-sm font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-xl transition-colors whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  保存する
                </button>
              </HoverTooltip>
            </div>

            {/* Bottom Row: Left Toast / Offline Notice + Right PWA Install, Help & Clear */}
            <div className="flex items-center justify-between gap-2 min-h-[28px] px-0.5">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-xs truncate min-w-0 ${
                    !toastMessage && !isOnline ? 'text-[#B86B27]' : 'text-[#3D5A58]'
                  }`}
                >
                  {toastMessage ||
                    (!isOnline
                      ? 'オフライン中（キーボード入力・保存OK）'
                      : '')}
                </p>
                {showOfflineRecoveryAction && isOnline && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowOfflineRecoveryAction(false);
                      setHistoryInitialFilter('未判定');
                      setIsHistoryOpen(true);
                    }}
                    className="shrink-0 px-2 py-0.5 text-xs font-semibold text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#d3e2e0] rounded-lg whitespace-nowrap transition-colors"
                  >
                    未判定を開く
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <HoverTooltip content="外部AIから返ってきた内容（JSON）を貼り付けて新しい記録として取り込みます">
                  <button
                    type="button"
                    onClick={() => setJsonImportTarget({ open: true, log: null })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#3D5A58] hover:underline px-1.5 py-1 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <FileJson className="w-3.5 h-3.5 shrink-0" />
                    {isSimple ? '返事を入れる' : 'JSON取込'}
                  </button>
                </HoverTooltip>
                <PWAInstallButton
                  variant="compact"
                  onInstalled={() => showToast('ホーム画面へアプリを追加しました')}
                  onShowToast={showToast}
                />
                {isSimple && (
                  <HoverTooltip content="はじめての方向けの3ステップ説明と困ったときの対処を見ます">
                    <button
                      type="button"
                      onClick={() => setIsHelpGuideOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#3D5A58] hover:underline px-1.5 py-1 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      使い方
                    </button>
                  </HoverTooltip>
                )}
                <HoverTooltip content="入力欄の文字を消します（保存済みの履歴は消えません）">
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={!text && !isRecording}
                    className="text-xs font-medium text-[#6B6560] hover:text-[#2C2A29] px-2 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    クリア
                  </button>
                </HoverTooltip>
              </div>
            </div>
          </footer>
        </main>

        {/* DESKTOP COMPANION PANE (lg+): Live Gemini Decision 2 Scoring & Recent Notes */}
        <aside
          aria-label="AI判定・最近の記録"
          className="hidden lg:flex lg:w-[44%] h-full flex-col bg-[#FAF8F5] border border-[#DFDAD2] rounded-2xl overflow-hidden min-h-0"
        >
          <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#DFDAD2]">
            {showAiDecision ? (
              <div className="flex items-center gap-1 p-1 bg-[#F4F1EA] rounded-xl">
                <HoverTooltip
                  placement="bottom"
                  content="AIの採点結果とぴったりの型候補を表示します"
                >
                  <button
                    type="button"
                    onClick={() => setDesktopTab('decision')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      desktopTab === 'decision'
                        ? 'bg-[#FFFFFF] text-[#2C2A29] shadow-2xs'
                        : 'text-[#6B6560] hover:text-[#2C2A29]'
                    }`}
                  >
                    {isSimple ? 'AIチェック' : 'AI判定・採点'}
                  </button>
                </HoverTooltip>
                <HoverTooltip
                  placement="bottom"
                  content="最近保存したメモを一覧で見返します"
                >
                  <button
                    type="button"
                    onClick={() => setDesktopTab('recent')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      desktopTab === 'recent'
                        ? 'bg-[#FFFFFF] text-[#2C2A29] shadow-2xs'
                        : 'text-[#6B6560] hover:text-[#2C2A29]'
                    }`}
                  >
                    最近の記録（{logs.length}）
                  </button>
                </HoverTooltip>
              </div>
            ) : (
              <span className="text-sm font-bold text-[#2C2A29]">
                最近の記録（{logs.length}）
              </span>
            )}

            {(desktopTab === 'recent' || !showAiDecision) && (
              <HoverTooltip
                placement="bottom"
                content="全履歴を開いて検索・絞り込み・バックアップを行います"
              >
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(true)}
                  className="text-xs font-medium text-[#3D5A58] hover:underline whitespace-nowrap"
                >
                  すべて表示
                </button>
              </HoverTooltip>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4">
            {showAiDecision && desktopTab === 'decision' ? (
              <DecisionPanel
                evaluation={decisionState.evaluation}
                isLoading={decisionState.isLoading}
                error={decisionState.error}
                targetLabel={decisionState.targetLabel}
                draftText={text}
                isOnline={isOnline}
                onApplyPattern={handleApplyCandidate}
                onCopyAiPrompt={() => {
                  const targetLog =
                    decisionState.targetLogId !== null
                      ? logs.find((l) => l.id === decisionState.targetLogId)
                      : null;
                  void handleCopyPromptForText(
                    targetLog ? targetLog.rawText : text,
                    targetLog ? `${targetLog.dateKey}の記録` : undefined,
                  );
                }}
                onRetry={isOnline ? retryCurrentDecision : undefined}
                canRun={Boolean(text.trim()) && isOnline}
              />
            ) : recentLogs.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <p className="text-sm font-medium text-[#2C2A29]">まだ記録がありません</p>
                <p className="text-xs text-[#6B6560] mt-1.5 leading-relaxed">
                  左の入力欄から音声入力またはタイピングで最初のR80を保存すると、ここに最新履歴が表示されます。
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#DFDAD2]">
                {recentLogs.map((log) => {
                  const isPreview = isPreviewLog(log);
                  const body = log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
                  return (
                    <div key={log.id} className="py-3 first:pt-0 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[#2C2A29]">
                          <span
                            className={
                              isPreview || log.isOrganized
                                ? 'text-[#3D5A58]'
                                : 'text-[#B86B27]'
                            }
                          >
                            {isPreview || log.isOrganized ? log.category : '未整理'}
                          </span>
                          <span className="text-[#6B6560] mx-1">/</span>
                          {isPreview || log.isOrganized ? log.title : 'フリー入力'}
                        </span>
                        <span className="font-mono-num text-xs text-[#6B6560] shrink-0">
                          {log.dateKey.slice(5)} {log.time} · {countR80Chars(body)}字
                          {isPreview && (
                            <span className="font-sans text-[#3D5A58] font-medium">
                              {' '}
                              · 予習
                            </span>
                          )}
                        </span>
                      </div>

                      <p className="text-xs text-[#2C2A29] leading-relaxed line-clamp-3">
                        {body}
                      </p>

                      {log.decision && (
                        <p className="font-mono-num text-xs text-[#6B6560]">
                          完成度 {log.decision.rubric.r80Quality.score.toFixed(1)}/
                          {log.decision.rubric.r80Quality.maxScore} · 具体性{' '}
                          {log.decision.rubric.specificity.score.toFixed(1)}/
                          {log.decision.rubric.specificity.maxScore}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <HoverTooltip content="本文・思考の型・日時・タグを手動で書き直します">
                          <button
                            type="button"
                            onClick={() => setEditingLog(log)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg transition-colors"
                          >
                            <Pencil className="w-3 h-3 text-[#3D5A58]" />
                            {isSimple ? 'なおす' : '編集'}
                          </button>
                        </HoverTooltip>
                        {showAiDecision && (
                          <HoverTooltip
                            content={
                              !isOnline
                                ? 'オフライン中はAI判定を利用できません'
                                : 'この記録をAIが採点し、おすすめの型候補を提案します'
                            }
                          >
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() => handleEvaluateLog(log)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-lg transition-colors disabled:opacity-45"
                            >
                              <Sparkles className="w-3 h-3" />
                              {isSimple ? 'AIチェック' : 'AI判定'}
                            </button>
                          </HoverTooltip>
                        )}
                        <HoverTooltip
                          content={
                            isSimple
                              ? 'このメモを外部AIに貼って整えてもらうための文をコピーします'
                              : 'この記録を外部AI（Gemini等）へ送るプロンプトをコピーします'
                          }
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyPromptForText(log.rawText, `${log.dateKey}の記録`)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-lg transition-colors"
                          >
                            <Copy className="w-3 h-3 text-[#6B6560]" />
                            {isSimple ? 'AIに送るコピー' : 'AI用コピー'}
                          </button>
                        </HoverTooltip>
                        <HoverTooltip
                          content={
                            isSimple
                              ? 'AIから返ってきた整形文をこのメモへ反映して保存します'
                              : '外部AIが返したJSONを貼り付けてこの記録を整理済みに更新します'
                          }
                        >
                          <button
                            type="button"
                            onClick={() => setJsonImportTarget({ open: true, log })}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-lg transition-colors"
                          >
                            <FileJson className="w-3 h-3 text-[#6B6560]" />
                            {isSimple ? 'AIの返事を入れる' : 'JSON取込'}
                          </button>
                        </HoverTooltip>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* MOBILE DECISION BOTTOM SHEET (< lg) */}
      {showAiDecision && isMobileDecisionOpen && (
        <div
          className="fixed inset-0 z-[55] lg:hidden flex items-end justify-center bg-[#2C2A29]/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-decision-title"
          onClick={() => setIsMobileDecisionOpen(false)}
        >
          <div
            className="w-full max-h-[86dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl border-t border-[#DFDAD2] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#DFDAD2] rounded-full mx-auto mt-2.5 mb-1 shrink-0" />
            <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-[#DFDAD2]">
              <h2
                id="mobile-decision-title"
                className="text-sm font-bold text-[#2C2A29]"
              >
                AI型判定・R80採点
              </h2>
              <button
                type="button"
                onClick={() => setIsMobileDecisionOpen(false)}
                aria-label="閉じる"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              <DecisionPanel
                evaluation={decisionState.evaluation}
                isLoading={decisionState.isLoading}
                error={decisionState.error}
                targetLabel={decisionState.targetLabel}
                draftText={text}
                isOnline={isOnline}
                onApplyPattern={handleApplyCandidate}
                onCopyAiPrompt={() => {
                  const targetLog =
                    decisionState.targetLogId !== null
                      ? logs.find((l) => l.id === decisionState.targetLogId)
                      : null;
                  void handleCopyPromptForText(
                    targetLog ? targetLog.rawText : text,
                    targetLog ? `${targetLog.dateKey}の記録` : undefined,
                  );
                }}
                onRetry={isOnline ? retryCurrentDecision : undefined}
                canRun={Boolean(text.trim()) && isOnline}
              />
            </div>
          </div>
        </div>
      )}

      {/* LAZY-LOADED MODALS */}
      <Suspense fallback={null}>
      {/* ALL 60+ PATTERNS MODAL */}
      <PatternsModal
        isOpen={isPatternsOpen}
        onClose={() => setIsPatternsOpen(false)}
        initialCategory={patternsModalCategory}
        patterns={allPatterns}
        selectedPatternId={selectedPatternId}
        favorites={favorites}
        usageCounts={patternUsageCounts}
        onSelectPattern={(pattern) => {
          cancelRouletteSpin();
          setSelectedPatternId(pattern.id);
          recordRecentPattern(pattern.id);
          setRefAnim((prev) => ({ mode: 'pick', key: prev.key + 1 }));
          showToast(`「${pattern.category} / ${pattern.title}」を選択しました`);
        }}
        onToggleFavorite={handleToggleFavorite}
        onUpdateCustomPattern={handleUpdateCustomPattern}
        onDeleteCustomPattern={handleDeleteCustomPattern}
      />

      {/* HISTORY & REFLECTION MODAL */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        initialFilter={historyInitialFilter}
        logs={logs}
        aiDecisionEnabled={showAiDecision}
        simpleMode={isSimple}
        isOnline={isOnline}
        evaluatingLogId={
          decisionState.isLoading ? decisionState.targetLogId : null
        }
        batchProgress={batchProgress}
        onEditLog={(log) => setEditingLog(log)}
        onCopyAiPrompt={(log) =>
          handleCopyPromptForText(log.rawText, `${log.dateKey}の記録`)
        }
        onOpenJsonImport={(log) => setJsonImportTarget({ open: true, log })}
        onEvaluateLog={handleEvaluateLog}
        onBatchEvaluateLogs={handleBatchEvaluateLogs}
        onCancelBatchEvaluate={handleCancelBatchEvaluate}
        onDeleteLog={handleDeleteLog}
        onCopyVisibleMarkdown={handleCopyVisibleMarkdown}
        onExportBackup={handleExportBackup}
        onSelectRestoreFile={handleSelectRestoreFile}
      />

      {/* MANUAL LOG EDIT MODAL */}
      <EditLogModal
        isOpen={Boolean(editingLog)}
        log={editingLog}
        allPatterns={allPatterns}
        onClose={() => setEditingLog(null)}
        onSave={handleSaveEditedLog}
      />

      {/* JSON IMPORT MODAL */}
      <JsonImportModal
        isOpen={jsonImportTarget.open}
        targetLog={jsonImportTarget.log}
        simpleMode={isSimple}
        onClose={() => setJsonImportTarget({ open: false, log: null })}
        onImport={handleImportAiJson}
      />

      {/* PREVIEW & REFRAMING PRACTICE MODAL */}
      <PreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        cards={allPreviewCards}
        usageCounts={previewUsageCounts}
        simpleMode={isSimple}
        onAddCustomCard={handleAddCustomPreviewCard}
        onDeleteCustomCard={handleDeleteCustomPreviewCard}
        onSavePreviewLog={handleSavePreviewLog}
        onOpenPreviewHistory={() => {
          setIsPreviewOpen(false);
          setHistoryInitialFilter('予習');
          setIsHistoryOpen(true);
        }}
        onShowToast={showToast}
      />

      {/* JSON RESTORE CONFIRMATION MODAL (MERGE OR OVERWRITE) */}
      <RestoreConfirmModal
        pending={pendingRestore}
        simpleMode={isSimple}
        currentCounts={{
          logs: logs.length,
          customPatterns: customPatterns.length,
          favorites: favorites.length,
          customPreviewCards: customPreviewCards.length,
        }}
        onClose={() => setPendingRestore(null)}
        onMerge={handleMergeRestore}
        onOverwrite={handleOverwriteRestore}
      />

      {/* SETTINGS & PWA INSTALL MODAL */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        isOnline={isOnline}
        onUpdateSettings={setSettings}
        onOpenHelpGuide={() => setIsHelpGuideOpen(true)}
        onShowToast={showToast}
      />

      {/* GENTLE 3-STEP HELP & TROUBLESHOOTING GUIDE MODAL */}
      <HelpGuideModal
        isOpen={isHelpGuideOpen}
        onClose={() => setIsHelpGuideOpen(false)}
        onShowToast={showToast}
      />

      {/* QR SHARE MODAL */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title="R80 音声習慣化ノート"
        shareText="音声入力と60の思考の型で毎日のR80（80字構造化メモ）を習慣化するローカルファースト記録ノート"
        url="https://kiyonekogorira.github.io/r80-voice-habit-note/"
        theme="washi"
      />
      </Suspense>
    </div>
  );
}
