import { Check, AlertCircle, Sparkles, ArrowRight, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { DecisionEvaluation, PatternCandidate } from '../types';
import { runLocalSelfCheck } from '../utils/r80';
import { HoverTooltip } from './HoverTooltip';

interface DecisionPanelProps {
  evaluation: DecisionEvaluation | null;
  isLoading: boolean;
  error: string | null;
  targetLabel?: string;
  draftText?: string;
  isOnline?: boolean;
  onApplyPattern: (candidate: PatternCandidate) => void;
  onCopyAiPrompt?: () => void;
  onRetry?: () => void;
  canRun?: boolean;
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function DecisionPanel({
  evaluation,
  isLoading,
  error,
  targetLabel,
  draftText = '',
  isOnline = true,
  onApplyPattern,
  onCopyAiPrompt,
  onRetry,
  canRun = false,
}: DecisionPanelProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
        <Loader2 className="w-6 h-6 text-[#3D5A58] animate-spin mb-3" />
        <p className="text-sm font-medium text-[#2C2A29]">
          60の型とR80基準で判定・採点中...
        </p>
        <p className="text-xs text-[#6B6560] mt-1">
          カテゴリ分類・最適型の候補・構造チェック・完成度スコアを算出しています
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#DFDAD2]">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B84A39] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-[#2C2A29]">AI判定を実行できませんでした</p>
            <p className="text-xs text-[#6B6560] mt-1 break-words">{error}</p>
            {onRetry && (
              <HoverTooltip content="同じメモでもう一度AI判定を実行します">
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#3D5A58] border border-[#3D5A58] rounded-lg hover:bg-[#E3ECEB] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  再試行する
                </button>
              </HoverTooltip>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!evaluation) {
    const trimmedDraft = draftText.trim();
    const showLocalCheck = !isOnline && trimmedDraft.length > 0;
    const localCheck = showLocalCheck ? runLocalSelfCheck(trimmedDraft) : null;

    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <div className="w-10 h-10 rounded-full bg-[#E3ECEB] flex items-center justify-center mb-3">
          {!isOnline ? (
            <WifiOff className="w-5 h-5 text-[#B86B27]" />
          ) : (
            <Sparkles className="w-5 h-5 text-[#3D5A58]" />
          )}
        </div>
        <p className="text-sm font-medium text-[#2C2A29]">
          {!isOnline ? 'オフライン簡易チェック' : 'AI型判定・R80採点'}
        </p>
        <p className="text-xs text-[#6B6560] mt-1.5 leading-relaxed max-w-xs">
          {!isOnline
            ? '端末内ルールによる簡易チェックです（AI採点ではありません）。そのまま保存でき、オンライン復帰後にまとめて採点できます。'
            : '音声入力したメモから最適な型の上位3候補を確率付きで判定し、理由の有無やR80完成度を即座に採点します。'}
        </p>

        {localCheck && (
          <div className="w-full mt-4 p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] text-left space-y-2.5">
            <div className="flex items-center justify-between text-xs border-b border-[#DFDAD2] pb-2">
              <span className="font-semibold text-[#2C2A29]">基本構造チェック</span>
              <span className="font-mono-num text-[#3D5A58] font-medium">
                {localCheck.passedCount} / {localCheck.items.length}
              </span>
            </div>
            <ul className="space-y-2">
              {localCheck.items.map((item) => (
                <li key={item.key} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 ${
                      item.passed
                        ? 'bg-[#E3ECEB] text-[#2E7D5B]'
                        : 'bg-[#F4F1EA] text-[#B86B27]'
                    }`}
                  >
                    {item.passed ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <span className="text-[10px] font-bold">!</span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#2C2A29]">{item.label}</p>
                    <p className="text-[11px] text-[#6B6560] leading-snug mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {canRun && onRetry && (
          <HoverTooltip content="左の入力欄のメモをAIで採点し、相性の良い型を提案します">
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#3D5A58] text-white rounded-lg hover:bg-[#314a48] transition-colors min-h-[40px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              入力中のメモを判定・採点する
            </button>
          </HoverTooltip>
        )}
      </div>
    );
  }

  const { category, pattern, checks, rubric } = evaluation;
  const checkItems = [
    {
      key: 'hasReason',
      label: '理由・根拠の明示',
      result: checks.hasReason,
    },
    {
      key: 'isOwnWords',
      label: '自分の言葉・視点',
      result: checks.isOwnWords,
    },
    ...(checks.fitsSelectedPattern
      ? [
          {
            key: 'fitsSelectedPattern',
            label: '選択中の型との整合',
            result: checks.fitsSelectedPattern,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {targetLabel && (
        <div className="flex items-center justify-between text-xs text-[#6B6560] border-b border-[#DFDAD2] pb-2">
          <span className="truncate">{targetLabel}</span>
          {onRetry && (
            <HoverTooltip content="最新の内容でもう一度AI判定・採点を行います">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 text-[#3D5A58] hover:underline shrink-0 ml-2"
              >
                <RefreshCw className="w-3 h-3" />
                再判定
              </button>
            </HoverTooltip>
          )}
        </div>
      )}

      {/* 1. Rubric Scores */}
      <section aria-label="R80採点スコア">
        <h3 className="text-xs font-medium text-[#6B6560] mb-2.5">R80 ルーブリック採点</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[#6B6560]">R80完成度</span>
              <span className="font-mono-num text-base font-semibold text-[#2C2A29]">
                {rubric.r80Quality.score.toFixed(1)}
                <span className="text-xs font-normal text-[#6B6560]">
                  /{rubric.r80Quality.maxScore}
                </span>
              </span>
            </div>
            <div className="h-1.5 bg-[#E3ECEB] rounded-full overflow-hidden mt-2">
              <div
                className="h-full rounded-full transition-transform duration-200 origin-left"
                style={{
                  width: `${Math.max(6, Math.round(rubric.r80Quality.normalized * 100))}%`,
                  backgroundColor:
                    rubric.r80Quality.normalized >= 0.7
                      ? '#2E7D5B'
                      : rubric.r80Quality.normalized >= 0.45
                        ? '#3D5A58'
                        : '#B86B27',
                }}
              />
            </div>
            <p className="text-[11px] text-[#6B6560] mt-2 leading-snug">
              {rubric.r80Quality.topLevelLabel}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[#6B6560]">具体性・解像度</span>
              <span className="font-mono-num text-base font-semibold text-[#2C2A29]">
                {rubric.specificity.score.toFixed(1)}
                <span className="text-xs font-normal text-[#6B6560]">
                  /{rubric.specificity.maxScore}
                </span>
              </span>
            </div>
            <div className="h-1.5 bg-[#E3ECEB] rounded-full overflow-hidden mt-2">
              <div
                className="h-full rounded-full transition-transform duration-200 origin-left"
                style={{
                  width: `${Math.max(6, Math.round(rubric.specificity.normalized * 100))}%`,
                  backgroundColor:
                    rubric.specificity.normalized >= 0.66
                      ? '#2E7D5B'
                      : rubric.specificity.normalized >= 0.4
                        ? '#3D5A58'
                        : '#B86B27',
                }}
              />
            </div>
            <p className="text-[11px] text-[#6B6560] mt-2 leading-snug">
              {rubric.specificity.topLevelLabel}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Yes/No Checks */}
      <section aria-label="構造チェック">
        <h3 className="text-xs font-medium text-[#6B6560] mb-2">構造チェック（Yes / No）</h3>
        <div className="divide-y divide-[#DFDAD2] rounded-xl bg-[#FFFFFF] border border-[#DFDAD2]">
          {checkItems.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {item.result.passed ? (
                  <Check className="w-3.5 h-3.5 text-[#2E7D5B] shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-[#B86B27] shrink-0" />
                )}
                <span className="text-[#2C2A29] font-medium truncate">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono-num">
                <span
                  className={
                    item.result.passed
                      ? 'text-[#2E7D5B] font-medium'
                      : 'text-[#B86B27] font-medium'
                  }
                >
                  {item.result.passed ? '満たしている' : '補強の余地あり'}
                </span>
                <span className="text-[#6B6560]">·</span>
                <span className="text-[#6B6560] w-9 text-right">
                  {formatPercent(item.result.probability)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Pattern Candidates */}
      <section aria-label="最適な型の候補">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="text-xs font-medium text-[#6B6560]">
            最適な型の候補（カテゴリ：{category.choice} · {formatPercent(category.confidence)}）
          </h3>
        </div>
        <div className="space-y-2">
          {pattern.topCandidates.map((candidate, index) => (
            <div
              key={`${candidate.patternId ?? 'new'}-${index}`}
              className="p-3 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-mono-num text-[#6B6560]">#{index + 1}</span>
                    <span className="text-[#3D5A58] font-medium">{candidate.category}</span>
                    <span className="text-[#6B6560]">/</span>
                    <span className="text-[#2C2A29] font-semibold truncate">
                      {candidate.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B6560] mt-1 leading-relaxed">
                    {candidate.guide}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="font-mono-num text-xs font-semibold text-[#3D5A58]">
                    {formatPercent(candidate.probability)}
                  </span>
                  {candidate.patternId !== null ? (
                    <HoverTooltip content="この型を選んで入力欄または対象の記録にすぐ反映します">
                      <button
                        type="button"
                        onClick={() => onApplyPattern(candidate)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#E3ECEB] text-[#3D5A58] hover:bg-[#3D5A58] hover:text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        この型を適用
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </HoverTooltip>
                  ) : (
                    onCopyAiPrompt && (
                      <HoverTooltip content="外部AIで新しいカスタム型を作るための指示文をコピーします">
                        <button
                          type="button"
                          onClick={onCopyAiPrompt}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#FAF8F5] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg transition-colors whitespace-nowrap"
                        >
                          AI用コピーで新規作成
                        </button>
                      </HoverTooltip>
                    )
                  )}
                </div>
              </div>
              <div className="h-1 bg-[#F4F1EA] rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-[#3D5A58] rounded-full"
                  style={{ width: `${Math.max(4, Math.round(candidate.probability * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {pattern.suggestNewPattern && onCopyAiPrompt && (
          <div className="mt-2.5 px-3 py-2 rounded-lg bg-[#E3ECEB]/70 text-[11px] text-[#2C2A29] flex items-center justify-between gap-2">
            <span>既存の型への一致度が低めです。AI用コピーから新しいカスタム型を作成できます。</span>
            <HoverTooltip content="外部AIに貼るプロンプトをコピーします">
              <button
                type="button"
                onClick={onCopyAiPrompt}
                className="text-[#3D5A58] font-semibold underline shrink-0"
              >
                コピー
              </button>
            </HoverTooltip>
          </div>
        )}
      </section>
    </div>
  );
}
