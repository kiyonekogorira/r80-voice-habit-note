import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { R80Log } from '../types';
import { countR80Chars, isPreviewLog } from '../utils/r80';
import { HoverTooltip } from './HoverTooltip';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFilter?: string;
  logs: R80Log[];
  aiDecisionEnabled: boolean;
  simpleMode?: boolean;
  isOnline: boolean;
  evaluatingLogId: number | null;
  batchProgress?: { current: number; total: number } | null;
  onEditLog: (log: R80Log) => void;
  onCopyAiPrompt: (log: R80Log) => void;
  onOpenJsonImport: (log: R80Log | null) => void;
  onEvaluateLog: (log: R80Log) => void;
  onBatchEvaluateLogs?: (targetLogs: R80Log[]) => void;
  onCancelBatchEvaluate?: () => void;
  onDeleteLog: (logId: number) => void;
  onCopyVisibleMarkdown: (visibleLogs: R80Log[]) => void;
  onExportBackup: () => void;
  onSelectRestoreFile: (file: File) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="bg-[#E3ECEB] text-[#2C2A29] rounded-xs px-0.5 font-medium"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

export function HistoryModal({
  isOpen,
  onClose,
  initialFilter = 'すべて',
  logs,
  aiDecisionEnabled,
  simpleMode = false,
  isOnline,
  evaluatingLogId,
  batchProgress = null,
  onEditLog,
  onCopyAiPrompt,
  onOpenJsonImport,
  onEvaluateLog,
  onBatchEvaluateLogs,
  onCancelBatchEvaluate,
  onDeleteLog,
  onCopyVisibleMarkdown,
  onExportBackup,
  onSelectRestoreFile,
}: HistoryModalProps) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('すべて');
  const [expandedRawIds, setExpandedRawIds] = useState<Record<number, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveFilter(initialFilter);
    }
  }, [isOpen, initialFilter]);

  const MAX_BATCH_EVALUATE = 10;

  const unjudgedLogs = useMemo(
    () =>
      aiDecisionEnabled
        ? logs.filter((log) => !log.decision && !isPreviewLog(log))
        : [],
    [logs, aiDecisionEnabled],
  );

  const reflectionSummary = useMemo(() => {
    if (logs.length === 0) return null;
    let optimalCount = 0;
    const titleCounts = new Map<string, number>();
    for (const log of logs) {
      const body = log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
      const len = countR80Chars(body);
      if (len >= 70 && len <= 90) optimalCount += 1;
      if (log.isOrganized && !isPreviewLog(log) && log.title) {
        titleCounts.set(log.title, (titleCounts.get(log.title) ?? 0) + 1);
      }
    }
    const topTitles = Array.from(titleCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    const optimalRate = Math.round((optimalCount / logs.length) * 100);
    return { optimalCount, optimalRate, topTitles };
  }, [logs]);

  const baseChips = useMemo(() => {
    const chips = ['すべて'];
    if (aiDecisionEnabled && unjudgedLogs.length > 0) {
      chips.push('未判定');
    }
    chips.push('未整理', '整理済み', '予習');
    return chips;
  }, [aiDecisionEnabled, unjudgedLogs.length]);

  const customTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const log of logs) {
      const autoTags = new Set<string>([
        '#未整理',
        '#予習',
        log.category ? `#${log.category}` : '',
        log.title ? `#${log.title}` : '',
      ]);
      for (const tag of log.tags) {
        if (tag && !autoTags.has(tag)) {
          tagSet.add(tag);
        }
      }
    }
    return Array.from(tagSet);
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      const preview = isPreviewLog(log);
      if (activeFilter === '未判定' && (Boolean(log.decision) || preview)) return false;
      if (activeFilter === '未整理' && (log.isOrganized || preview)) return false;
      if (activeFilter === '整理済み' && (!log.isOrganized || preview)) return false;
      if (activeFilter === '予習' && !preview) return false;
      if (
        activeFilter !== 'すべて' &&
        activeFilter !== '未判定' &&
        activeFilter !== '未整理' &&
        activeFilter !== '整理済み' &&
        activeFilter !== '予習' &&
        !log.tags.includes(activeFilter)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        log.rawText.toLowerCase().includes(q) ||
        log.r80Text.toLowerCase().includes(q) ||
        log.category.toLowerCase().includes(q) ||
        log.title.toLowerCase().includes(q) ||
        log.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [logs, activeFilter, query]);

  const savedInFilteredCount = useMemo(
    () => filteredLogs.filter((log) => Boolean(log.editedAt)).length,
    [filteredLogs],
  );

  const groupedLogs = useMemo(() => {
    const map = new Map<string, R80Log[]>();
    for (const log of filteredLogs) {
      const list = map.get(log.dateKey) ?? [];
      list.push(log);
      map.set(log.dateKey, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredLogs]);

  if (!isOpen) return null;

  const toggleRawExpand = (id: number) => {
    setExpandedRawIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C2A29]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl h-[92dvh] sm:h-[86dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#DFDAD2]">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <h2
              id="history-modal-title"
              className="text-base font-bold text-[#2C2A29] whitespace-nowrap"
            >
              {simpleMode ? 'これまでのメモ' : '履歴・振り返り'}
            </h2>
            <span className="font-mono-num text-xs text-[#6B6560] whitespace-nowrap">
              {filteredLogs.length} / {logs.length}件
            </span>
            {logs.length > 0 && (
              <HoverTooltip
                placement="bottom"
                content="表示中の記録のうち、編集から変更を保存済みの件数です"
              >
                <span className="font-mono-num text-xs text-[#3D5A58] whitespace-nowrap">
                  保存済み {savedInFilteredCount} / {filteredLogs.length}件
                </span>
              </HoverTooltip>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29] rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 space-y-2.5 border-b border-[#DFDAD2] bg-[#F4F1EA]/60">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B6560] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                simpleMode
                  ? 'ことばやタグでさがす...'
                  : '本文・R80完成文・型・タグを横断検索...'
              }
              className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {baseChips.map((chip) => {
              const isActive = activeFilter === chip;
              const chipTip =
                chip === 'すべて'
                  ? '全記録をまとめて見るときに押します'
                  : chip === '未判定'
                    ? 'オフラインや忙しい時に残したメモを、後からAI採点するときに押します'
                    : chip === '未整理'
                      ? 'フリー入力でとりあえず残したメモに、後から60の型を当てるときに押します'
                      : chip === '整理済み'
                        ? '予習や未整理を混ぜず、60の型に収まった本番メモだけ振り返る／コピーするときに押します'
                        : '練習カードで書いたメモだけを分離して確認するときに押します';
              return (
                <HoverTooltip
                  key={chip}
                  placement="bottom"
                  className="inline-flex shrink-0"
                  content={chipTip}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFilter(chip)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors min-h-[34px] ${
                      isActive
                        ? 'bg-[#3D5A58] text-white'
                        : 'bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:text-[#2C2A29]'
                    }`}
                  >
                    {chip === '未判定' ? `未判定（${unjudgedLogs.length}）` : chip}
                  </button>
                </HoverTooltip>
              );
            })}

            {customTags.length > 0 && (
              <select
                value={customTags.includes(activeFilter) ? activeFilter : ''}
                onChange={(e) => setActiveFilter(e.target.value || 'すべて')}
                aria-label="カスタムタグで絞り込む"
                className="h-[34px] px-2.5 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-lg focus:outline-none focus:border-[#3D5A58]"
              >
                <option value="">タグで絞る...</option>
                {customTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            )}
          </div>

          {aiDecisionEnabled && unjudgedLogs.length > 0 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#6B6560] truncate">
                  {batchProgress
                    ? `まとめて判定中... ${batchProgress.current} / ${batchProgress.total} 件`
                    : isOnline
                      ? `未判定のメモが${unjudgedLogs.length}件あります`
                      : `未判定のメモが${unjudgedLogs.length}件（オンライン復帰後にまとめて判定できます）`}
                </p>
                {batchProgress ? (
                  <button
                    type="button"
                    onClick={onCancelBatchEvaluate}
                    className="shrink-0 px-2.5 py-1 text-xs font-medium text-[#B84A39] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#FAF8F5] rounded-lg min-h-[30px]"
                  >
                    停止
                  </button>
                ) : (
                  isOnline &&
                  onBatchEvaluateLogs &&
                  !confirmBatchOpen && (
                    <HoverTooltip
                      placement="bottom"
                      content={`誤操作やAPI使いすぎ防止のため、1回あたり最大${MAX_BATCH_EVALUATE}件ずつ確認後に判定します`}
                    >
                      <button
                        type="button"
                        onClick={() => setConfirmBatchOpen(true)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#3D5A58] hover:bg-[#314a48] rounded-lg min-h-[30px]"
                      >
                        <Sparkles className="w-3 h-3" />
                        まとめて判定（最大{Math.min(MAX_BATCH_EVALUATE, unjudgedLogs.length)}件）
                      </button>
                    </HoverTooltip>
                  )
                )}
              </div>

              {confirmBatchOpen && !batchProgress && isOnline && onBatchEvaluateLogs && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] text-xs">
                  <span className="text-[#2C2A29]">
                    未判定の先頭{' '}
                    <strong>{Math.min(MAX_BATCH_EVALUATE, unjudgedLogs.length)}件</strong>{' '}
                    をAI判定（API呼び出し）しますか？
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmBatchOpen(false)}
                      className="px-2.5 py-1 text-[#6B6560] bg-[#FAF8F5] border border-[#DFDAD2] rounded-lg min-h-[28px]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const batch = unjudgedLogs.slice(0, MAX_BATCH_EVALUATE);
                        setConfirmBatchOpen(false);
                        onBatchEvaluateLogs(batch);
                      }}
                      className="px-2.5 py-1 font-medium text-white bg-[#3D5A58] hover:bg-[#314a48] rounded-lg min-h-[28px]"
                    >
                      実行する
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {reflectionSummary && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B6560] px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2]">
              <span className="font-mono-num">
                70〜90字達成:{' '}
                <strong className="text-[#2E7D5B]">
                  {reflectionSummary.optimalRate}%
                </strong>{' '}
                ({reflectionSummary.optimalCount}/{logs.length})
              </span>
              {reflectionSummary.topTitles.length > 0 && (
                <span className="truncate">
                  よく使う型:{' '}
                  {reflectionSummary.topTitles
                    .map(([title, cnt]) => `${title}(${cnt})`)
                    .join(' · ')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Grouped Log List */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {groupedLogs.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-sm font-medium text-[#2C2A29]">
                {logs.length === 0
                  ? 'まだ記録がありません'
                  : '検索条件に一致する記録がありません'}
              </p>
              <p className="text-xs text-[#6B6560] mt-1.5">
                {logs.length === 0
                  ? 'メイン画面から音声入力またはキーボードで最初のR80を残してみましょう。'
                  : 'キーワードや絞り込み条件を変更してみてください。'}
              </p>
            </div>
          ) : (
            groupedLogs.map(([dateKey, dayLogs]) => (
              <section key={dateKey} aria-label={`${dateKey}の記録`}>
                <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2 bg-[#F4F1EA]/95 backdrop-blur-xs border-b border-[#DFDAD2] text-xs">
                  <span className="font-mono-num font-semibold text-[#2C2A29]">
                    {dateKey}
                  </span>
                  <span className="font-mono-num text-[#6B6560]">{dayLogs.length}件</span>
                </div>

                <div className="divide-y divide-[#DFDAD2] bg-[#FAF8F5]">
                  {dayLogs.map((log) => {
                    const isPreview = isPreviewLog(log);
                    const displayBody =
                      log.isOrganized && log.r80Text ? log.r80Text : log.rawText;
                    const displayLen = countR80Chars(displayBody);
                    const hasSeparateRaw =
                      log.isOrganized &&
                      Boolean(log.r80Text) &&
                      Boolean(log.rawText) &&
                      log.rawText !== log.r80Text;
                    const isRawOpen = Boolean(expandedRawIds[log.id]);
                    const isConfirmingDelete = confirmDeleteId === log.id;
                    const isEvaluating = evaluatingLogId === log.id;

                    return (
                      <article key={log.id} className="px-4 py-3.5 space-y-2.5">
                        {/* Quiet Metadata Row */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span
                              className={
                                isPreview || log.isOrganized
                                  ? 'text-[#3D5A58] font-semibold'
                                  : 'text-[#B86B27] font-semibold'
                              }
                            >
                              <HighlightedText
                                text={isPreview || log.isOrganized ? log.category : '未整理'}
                                query={query}
                              />
                            </span>
                            <span className="text-[#6B6560]">/</span>
                            <span className="text-[#2C2A29] font-medium truncate">
                              <HighlightedText
                                text={isPreview || log.isOrganized ? log.title : 'フリー入力'}
                                query={query}
                              />
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 font-mono-num text-[#6B6560]">
                            <span>{log.time}</span>
                            <span aria-hidden="true">·</span>
                            <span>{displayLen}字</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isPreview
                                  ? 'text-[#3D5A58] font-medium'
                                  : log.isOrganized
                                    ? 'text-[#2E7D5B] font-medium'
                                    : 'text-[#B86B27] font-medium'
                              }
                            >
                              {isPreview ? '予習' : log.isOrganized ? '整理済み' : '未整理'}
                            </span>
                            {aiDecisionEnabled && !isPreview && !log.decision && (
                              <span className="ml-0.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#F4F1EA] text-[#B86B27] border border-[#B86B27]/25 text-xs font-sans font-medium leading-none">
                                未判定
                              </span>
                            )}
                            {log.editedAt && (
                              <HoverTooltip content="編集画面から変更を保存済みの記録です">
                                <span className="ml-0.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#E3ECEB] text-[#3D5A58] border border-[#3D5A58]/20 text-xs font-sans font-medium leading-none">
                                  保存済み
                                </span>
                              </HoverTooltip>
                            )}
                          </div>
                        </div>

                        {/* Primary Body */}
                        <p className="text-sm text-[#2C2A29] leading-relaxed whitespace-pre-wrap break-words">
                          <HighlightedText text={displayBody} query={query} />
                        </p>

                        {/* Original raw text toggle when AI-organized */}
                        {hasSeparateRaw && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleRawExpand(log.id)}
                              className="inline-flex items-center gap-1 text-xs text-[#6B6560] hover:text-[#2C2A29] transition-colors"
                            >
                              {isRawOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              元の音声メモを{isRawOpen ? '閉じる' : '表示'}
                            </button>
                            {isRawOpen && (
                              <p className="mt-1.5 pl-3 text-xs text-[#6B6560] leading-relaxed whitespace-pre-wrap break-words">
                                <HighlightedText text={log.rawText} query={query} />
                              </p>
                            )}
                          </div>
                        )}

                        {/* Decision Evaluation Summary if present */}
                        {log.decision && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6560] font-mono-num">
                            <span>
                              完成度 {log.decision.rubric.r80Quality.score.toFixed(1)}/
                              {log.decision.rubric.r80Quality.maxScore}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              具体性 {log.decision.rubric.specificity.score.toFixed(1)}/
                              {log.decision.rubric.specificity.maxScore}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              理由 {Math.round(log.decision.checks.hasReason.probability * 100)}%
                            </span>
                          </div>
                        )}

                        {/* Tags as quiet inline text */}
                        {log.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6560]">
                            {log.tags.map((tag) => (
                              <span key={tag}>
                                <HighlightedText text={tag} query={query} />
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Action Row */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <HoverTooltip content="本文・思考の型（予習から60型への変更含む）・日時・タグを修正します">
                            <button
                              type="button"
                              onClick={() => onEditLog(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg transition-colors min-h-[36px]"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#3D5A58]" />
                              {simpleMode ? 'なおす' : '編集'}
                            </button>
                          </HoverTooltip>

                          {aiDecisionEnabled && (
                            <HoverTooltip
                              content={
                                !isOnline
                                  ? 'オフライン中はAI判定を利用できません'
                                  : 'この記録をAIが採点し、ぴったりの型の上位3候補を提案します'
                              }
                            >
                              <button
                                type="button"
                                disabled={isEvaluating || !isOnline}
                                onClick={() => onEvaluateLog(log)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-lg transition-colors min-h-[36px] disabled:opacity-45"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                {!isOnline
                                  ? 'オフライン'
                                  : isEvaluating
                                    ? '判定中...'
                                    : simpleMode
                                      ? 'AIチェック'
                                      : 'AI判定'}
                              </button>
                            </HoverTooltip>
                          )}

                          <HoverTooltip
                            content={
                              simpleMode
                                ? 'このメモを外部AIに貼って80字へ整えてもらうための文をコピーします'
                                : 'この記録をGemini等の外部AIへ送るためのプロンプトをコピーします'
                            }
                          >
                            <button
                              type="button"
                              onClick={() => onCopyAiPrompt(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-lg transition-colors min-h-[36px]"
                            >
                              <Copy className="w-3.5 h-3.5 text-[#6B6560]" />
                              {simpleMode ? 'AIに送るコピー' : 'AI用コピー'}
                            </button>
                          </HoverTooltip>

                          <HoverTooltip
                            content={
                              simpleMode
                                ? 'AIから返ってきた整形文を貼り付けて、このメモに反映します'
                                : '外部AIが返したJSONを貼り付けて、この記録を整理済みに更新します'
                            }
                          >
                            <button
                              type="button"
                              onClick={() => onOpenJsonImport(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-lg transition-colors min-h-[36px]"
                            >
                              <FileJson className="w-3.5 h-3.5 text-[#6B6560]" />
                              {simpleMode ? 'AIの返事を入れる' : 'JSON取込'}
                            </button>
                          </HoverTooltip>

                          <div className="ml-auto flex items-center gap-1">
                            {isConfirmingDelete ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteLog(log.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium bg-[#B84A39] text-white rounded-lg min-h-[36px]"
                                >
                                  削除確定
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-xs text-[#6B6560] hover:text-[#2C2A29] min-h-[36px]"
                                >
                                  やめる
                                </button>
                              </>
                            ) : (
                              <HoverTooltip content="この記録を削除します（誤操作防止のため2回押し）">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(log.id)}
                                  aria-label="記録を削除"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#6B6560] hover:text-[#B84A39] rounded-lg transition-colors min-h-[36px]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {simpleMode ? '消す' : '削除'}
                                </button>
                              </HoverTooltip>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer Actions: All 4 Buttons Always Available (with gentle labels in simpleMode) */}
        <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <HoverTooltip
            className="flex min-w-0"
            content={
              filteredLogs.length === 0
                ? '表示中の記録がありません'
                : simpleMode
                  ? 'いま一覧に表示されているメモを、ノートやメールに貼り付けやすい形でまとめてコピーします'
                  : '現在絞り込み表示中の記録をMarkdown形式でまとめてクリップボードへコピーします'
            }
          >
            <button
              type="button"
              disabled={filteredLogs.length === 0}
              onClick={() => onCopyVisibleMarkdown(filteredLogs)}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#3D5A58] text-white rounded-xl hover:bg-[#314a48] transition-colors min-h-[42px] whitespace-nowrap disabled:opacity-45"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              {simpleMode ? 'まとめてコピー' : '表示中MDコピー'}
            </button>
          </HoverTooltip>

          <HoverTooltip
            className="flex min-w-0"
            content={
              simpleMode
                ? 'AIから返ってきた内容を貼り付けて、新しいメモとして直接登録します'
                : '外部AIが返したJSONを貼り付けて、新しい整理済み記録（必要なら新規型も）を登録します'
            }
          >
            <button
              type="button"
              onClick={() => onOpenJsonImport(null)}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#E3ECEB] text-[#3D5A58] hover:bg-[#3D5A58] hover:text-white rounded-xl transition-colors min-h-[42px] whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 shrink-0" />
              {simpleMode ? 'AIの返事を入れる' : 'JSON取込'}
            </button>
          </HoverTooltip>

          <HoverTooltip
            className="flex min-w-0"
            content={
              simpleMode
                ? 'これまでのメモ・お気に入り・追加カードを1つのファイルにバックアップ保存します'
                : '全記録・カスタム型・お気に入り・予習追加カードをJSONファイルとして書き出します'
            }
          >
            <button
              type="button"
              onClick={onExportBackup}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl hover:bg-[#F4F1EA] transition-colors min-h-[42px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0 text-[#6B6560]" />
              {simpleMode ? 'メモを保存' : 'JSON保存'}
            </button>
          </HoverTooltip>

          <HoverTooltip
            className="flex min-w-0"
            content={
              simpleMode
                ? '保存しておいたバックアップファイルを選び、いまのメモへ追加または復元します'
                : 'バックアップJSONを読み込み、件数を確認したうえで「統合」または「上書き復元」を選べます'
            }
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl hover:bg-[#F4F1EA] transition-colors min-h-[42px] whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0 text-[#6B6560]" />
              {simpleMode ? 'メモをもどす' : 'JSON復元'}
            </button>
          </HoverTooltip>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onSelectRestoreFile(file);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
