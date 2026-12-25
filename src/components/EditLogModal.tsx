import { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { BUILTIN_CATEGORIES } from '../data/patterns';
import type { R80Log, R80Pattern } from '../types';
import {
  countR80Chars,
  getCharCountEvaluation,
  isPreviewLog,
  normalizeTag,
} from '../utils/r80';
import { HoverTooltip } from './HoverTooltip';

interface EditLogModalProps {
  isOpen: boolean;
  log: R80Log | null;
  allPatterns: R80Pattern[];
  onClose: () => void;
  onSave: (updatedLog: R80Log) => void;
}

export function EditLogModal({
  isOpen,
  log,
  allPatterns,
  onClose,
  onSave,
}: EditLogModalProps) {
  const [selectionValue, setSelectionValue] = useState<string>('free');
  const [syncTagsOnPatternChange, setSyncTagsOnPatternChange] = useState(true);
  const [r80Text, setR80Text] = useState('');
  const [rawText, setRawText] = useState('');
  const [dateKey, setDateKey] = useState('');
  const [time, setTime] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen || !log) return;
    const isPreview = isPreviewLog(log);
    if (isPreview) {
      setSelectionValue('preview');
    } else if (!log.isOrganized) {
      setSelectionValue('free');
    } else if (
      log.patternId !== null &&
      allPatterns.some((p) => p.id === log.patternId)
    ) {
      setSelectionValue(String(log.patternId));
    } else {
      setSelectionValue('legacy');
    }

    setSyncTagsOnPatternChange(true);
    setR80Text(log.isOrganized || isPreview ? log.r80Text || log.rawText : '');
    setRawText(log.rawText);
    setDateKey(log.dateKey);
    setTime(log.time);
    setTags([...log.tags]);
    setTagInput('');
    setErrorMessage('');
  }, [isOpen, log, allPatterns]);

  const groupedPatterns = useMemo(() => {
    const groups = new Map<string, R80Pattern[]>();
    for (const cat of BUILTIN_CATEGORIES) {
      groups.set(cat, []);
    }
    for (const pattern of allPatterns) {
      const list = groups.get(pattern.category) ?? [];
      list.push(pattern);
      groups.set(pattern.category, list);
    }
    return Array.from(groups.entries()).filter(([, list]) => list.length > 0);
  }, [allPatterns]);

  const selectedPattern = useMemo(() => {
    if (
      selectionValue === 'free' ||
      selectionValue === 'preview' ||
      selectionValue === 'legacy'
    ) {
      return null;
    }
    return allPatterns.find((p) => String(p.id) === selectionValue) ?? null;
  }, [allPatterns, selectionValue]);

  const isPreviewSelected = selectionValue === 'preview';
  const isLegacySelected = selectionValue === 'legacy';
  const isOrganizedMode = selectionValue !== 'free';
  const primaryText = isOrganizedMode ? r80Text : rawText;
  const primaryCharCount = useMemo(() => countR80Chars(primaryText), [primaryText]);
  const charEval = useMemo(
    () => getCharCountEvaluation(primaryCharCount),
    [primaryCharCount],
  );

  if (!isOpen || !log) return null;

  const originalIsPreview = isPreviewLog(log);
  const originalIsLegacy =
    log.isOrganized &&
    !originalIsPreview &&
    (log.patternId === null || !allPatterns.some((p) => p.id === log.patternId));

  const handlePatternChange = (nextValue: string) => {
    const prevWasFree = selectionValue === 'free';
    const nextIsFree = nextValue === 'free';
    const prevPattern =
      selectionValue !== 'free' &&
      selectionValue !== 'preview' &&
      selectionValue !== 'legacy'
        ? allPatterns.find((p) => String(p.id) === selectionValue) ?? null
        : null;
    const nextPattern =
      nextValue !== 'free' && nextValue !== 'preview' && nextValue !== 'legacy'
        ? allPatterns.find((p) => String(p.id) === nextValue) ?? null
        : null;

    // Preserve text smoothly when switching between free and organized/preview
    if (prevWasFree && !nextIsFree && !r80Text.trim()) {
      setR80Text(rawText);
    }
    if (!prevWasFree && nextIsFree && !rawText.trim()) {
      setRawText(r80Text);
    }

    setSelectionValue(nextValue);

    if (syncTagsOnPatternChange) {
      setTags((prevTags) => {
        // Remove previous automatic tags
        const removeSet = new Set<string>(['#未整理', '#予習']);
        if (prevPattern) {
          removeSet.add(`#${prevPattern.category}`);
          removeSet.add(`#${prevPattern.title}`);
        } else if (log.category || log.title) {
          if (log.category) removeSet.add(`#${log.category}`);
          if (log.title) removeSet.add(`#${log.title}`);
        }

        const keptCustomTags = prevTags.filter((t) => !removeSet.has(t));
        const autoTags = nextPattern
          ? [`#${nextPattern.category}`, `#${nextPattern.title}`]
          : nextValue === 'preview'
            ? ['#予習', `#${log.title}`]
            : nextValue === 'legacy'
              ? [`#${log.category}`, `#${log.title}`]
              : ['#未整理'];

        return Array.from(new Set([...autoTags, ...keptCustomTags]));
      });
    }
  };

  const handleAddTag = () => {
    const normalized = normalizeTag(tagInput);
    if (!normalized) return;
    setTags((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = () => {
    const trimmedRaw = rawText.trim();
    const trimmedR80 = r80Text.trim();

    if (isOrganizedMode && !trimmedR80) {
      setErrorMessage('R80完成文を入力してください。');
      return;
    }
    if (!isOrganizedMode && !trimmedRaw) {
      setErrorMessage('メモ本文を入力してください。');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      setErrorMessage('日付を正しい形式（YYYY-MM-DD）で入力してください。');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setErrorMessage('時刻を正しい形式（HH:mm）で入力してください。');
      return;
    }

    const finalRaw = trimmedRaw || trimmedR80;
    const finalR80 = isOrganizedMode ? trimmedR80 : '';
    const finalCategory = selectedPattern
      ? selectedPattern.category
      : isPreviewSelected || isLegacySelected
        ? log.category
        : '未整理';
    const finalTitle = selectedPattern
      ? selectedPattern.title
      : isPreviewSelected || isLegacySelected
        ? log.title
        : 'フリー入力';
    const finalGuide = selectedPattern
      ? selectedPattern.guide
      : isPreviewSelected || isLegacySelected
        ? log.guide
        : '';

    // Include any pending tag typed in the input field
    const pendingTag = normalizeTag(tagInput);
    const cleanedTags = Array.from(
      new Set(
        [...tags, ...(pendingTag ? [pendingTag] : [])]
          .map(normalizeTag)
          .filter(Boolean)
          // 60の型やフリーへ変更した際は矛盾する自動タグ（#予習 / #未整理）を除去
          .filter((tag) => {
            if (!isPreviewSelected && tag === '#予習') return false;
            if (isOrganizedMode && !isPreviewSelected && tag === '#未整理') return false;
            return true;
          }),
      ),
    );

    const updatedLog: R80Log = {
      ...log,
      dateKey,
      time,
      isOrganized: isOrganizedMode,
      isPreview: isPreviewSelected,
      patternId: selectedPattern ? selectedPattern.id : null,
      category: finalCategory,
      title: finalTitle,
      guide: finalGuide,
      tags:
        cleanedTags.length > 0
          ? cleanedTags
          : isPreviewSelected
            ? ['#予習', `#${finalTitle}`]
            : isOrganizedMode
              ? [`#${finalCategory}`, `#${finalTitle}`]
              : ['#未整理'],
      rawText: finalRaw,
      r80Text: finalR80,
      length: countR80Chars(isOrganizedMode ? finalR80 : finalRaw),
    };

    onSave(updatedLog);
    onClose();
  };

  const counterColor =
    charEval.state === 'optimal'
      ? '#2E7D5B'
      : charEval.state === 'over'
        ? '#B86B27'
        : charEval.state === 'short'
          ? '#3D5A58'
          : '#6B6560';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-[#2C2A29]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-log-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#DFDAD2]">
          <h2 id="edit-log-modal-title" className="text-base font-bold text-[#2C2A29]">
            記録を手動編集
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29] rounded-xl"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {errorMessage && (
            <div className="px-3 py-2 rounded-xl bg-[#B84A39]/10 text-xs font-medium text-[#B84A39]">
              {errorMessage}
            </div>
          )}

          {/* Pattern Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-log-pattern"
              className="block text-xs font-semibold text-[#2C2A29]"
            >
              思考の型
            </label>
            <select
              id="edit-log-pattern"
              value={selectionValue}
              onChange={(e) => handlePatternChange(e.target.value)}
              className="w-full h-10 px-3 text-xs sm:text-sm bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
            >
              {originalIsPreview && (
                <option value="preview">
                  予習のまま保持（{log.category} / {log.title}）
                </option>
              )}
              {originalIsLegacy && (
                <option value="legacy">
                  元の型を保持（{log.category} / {log.title}）
                </option>
              )}
              <option value="free">フリー入力（未整理）</option>
              {groupedPatterns.map(([category, list]) => (
                <optgroup key={category} label={category}>
                  {list.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {String(p.id).padStart(2, '0')}. {p.title}
                      {p.isCustom ? '（カスタム）' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {selectedPattern ? (
              <p className="px-3 py-2 rounded-xl bg-[#E3ECEB]/75 text-xs text-[#2C2A29] leading-relaxed">
                {selectedPattern.guide}
              </p>
            ) : isPreviewSelected ? (
              <p className="px-3 py-2 rounded-xl bg-[#E3ECEB]/75 text-xs text-[#2C2A29] leading-relaxed">
                {log.guide ? `${log.guide} — ` : ''}
                上の「思考の型」から60の型を選び直すと、予習から本番の「整理済み」記録へ昇格できます。
              </p>
            ) : null}

            <label className="inline-flex items-center gap-2 text-xs text-[#6B6560] pt-0.5 cursor-pointer">
              <input
                type="checkbox"
                checked={syncTagsOnPatternChange}
                onChange={(e) => setSyncTagsOnPatternChange(e.target.checked)}
                className="rounded accent-[#3D5A58]"
              />
              型を変更したとき、カテゴリ・題名タグも自動で切り替える
            </label>
          </div>

          {/* Primary Text (R80 or Free Raw) */}
          {isOrganizedMode ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="edit-log-r80"
                    className="text-xs font-semibold text-[#2C2A29]"
                  >
                    R80完成文
                  </label>
                  <span
                    className="font-mono-num text-xs font-semibold"
                    style={{ color: counterColor }}
                  >
                    {primaryCharCount} / 80字 · {charEval.message}
                  </span>
                </div>
                <textarea
                  id="edit-log-r80"
                  rows={4}
                  value={r80Text}
                  onChange={(e) => {
                    setR80Text(e.target.value);
                    setErrorMessage('');
                  }}
                  className="w-full p-3 text-sm leading-relaxed bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58] resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-log-raw"
                  className="block text-xs font-semibold text-[#6B6560]"
                >
                  元の音声メモ（原文）
                </label>
                <textarea
                  id="edit-log-raw"
                  rows={3}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="w-full p-3 text-xs leading-relaxed bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58] resize-y"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="edit-log-free-raw"
                  className="text-xs font-semibold text-[#2C2A29]"
                >
                  メモ本文（フリー入力）
                </label>
                <span
                  className="font-mono-num text-xs font-semibold"
                  style={{ color: counterColor }}
                >
                  {primaryCharCount} / 80字 · {charEval.message}
                </span>
              </div>
              <textarea
                id="edit-log-free-raw"
                rows={4}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setErrorMessage('');
                }}
                className="w-full p-3 text-sm leading-relaxed bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58] resize-y"
              />
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="edit-log-date"
                className="block text-xs font-semibold text-[#2C2A29]"
              >
                日付
              </label>
              <input
                id="edit-log-date"
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full h-10 px-3 text-xs font-mono-num bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-log-time"
                className="block text-xs font-semibold text-[#2C2A29]"
              >
                時刻
              </label>
              <input
                id="edit-log-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full h-10 px-3 text-xs font-mono-num bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
              />
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <label
              htmlFor="edit-log-tag-input"
              className="block text-xs font-semibold text-[#2C2A29]"
            >
              タグ（検索・絞り込みに使用）
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {tags.length === 0 ? (
                <span className="text-xs text-[#6B6560]">タグなし</span>
              ) : (
                tags.map((tag) => (
                  <HoverTooltip key={tag} content={`クリックするとタグ「${tag}」を外します`}>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#DFDAD2] rounded-lg transition-colors"
                    >
                      <span>{tag}</span>
                      <X className="w-3 h-3" />
                    </button>
                  </HoverTooltip>
                ))
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="edit-log-tag-input"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="タグを追加（例：読書、仕事）"
                className="flex-1 h-10 px-3 text-xs bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560]/70 border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
              />
              <HoverTooltip content="入力した言葉を検索用タグとして追加します（#は自動で付きます）">
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="inline-flex items-center gap-1 px-3 h-10 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-xl transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#3D5A58]" />
                  追加
                </button>
              </HoverTooltip>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <HoverTooltip content="編集内容を破棄して元の記録のまま閉じます">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#6B6560] bg-[#FFFFFF] border border-[#DFDAD2] rounded-xl hover:text-[#2C2A29] min-h-[42px]"
            >
              キャンセル
            </button>
          </HoverTooltip>
          <HoverTooltip content="本文・型・日時・タグの変更を確定し、連続日数も再計算します">
            <button
              type="button"
              onClick={handleSubmit}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2E7D5B] hover:bg-[#25664a] rounded-xl transition-colors min-h-[42px]"
            >
              変更を保存
            </button>
          </HoverTooltip>
        </div>
      </div>
    </div>
  );
}
