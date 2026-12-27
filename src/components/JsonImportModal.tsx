import { useEffect, useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import type { R80Log } from '../types';
import { HoverTooltip } from './HoverTooltip';

interface JsonImportModalProps {
  isOpen: boolean;
  targetLog: R80Log | null;
  simpleMode?: boolean;
  onClose: () => void;
  onImport: (jsonText: string, targetLog: R80Log | null) => boolean;
}

export function JsonImportModal({
  isOpen,
  targetLog,
  simpleMode = false,
  onClose,
  onImport,
}: JsonImportModalProps) {
  const [jsonText, setJsonText] = useState('');
  const [pasteNotice, setPasteNotice] = useState('');

  useEffect(() => {
    if (isOpen) {
      setJsonText('');
      setPasteNotice('');
    }
  }, [isOpen, targetLog?.id]);

  if (!isOpen) return null;

  const handlePasteFromClipboard = async () => {
    setPasteNotice('');
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        setPasteNotice('長押しまたは Ctrl+V で貼り付けてください');
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setPasteNotice('クリップボードが空です');
        return;
      }
      setJsonText(clipText);
      setPasteNotice('貼り付けました');
    } catch {
      setPasteNotice('長押しまたは Ctrl+V で貼り付けてください');
    }
  };

  const handleSubmit = () => {
    const ok = onImport(jsonText, targetLog);
    if (ok) {
      setJsonText('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#2C2A29]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-import-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#DFDAD2]">
          <h2 id="json-import-title" className="text-base font-bold text-[#2C2A29]">
            {simpleMode ? 'AIの返事を入れる' : 'AI出力のJSONを取り込む'}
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

        <div className="p-4 space-y-3">
          {targetLog ? (
            <div className="px-3 py-2.5 rounded-xl bg-[#E3ECEB]/70 text-xs text-[#2C2A29]">
              <p className="text-[#3D5A58] font-medium mb-0.5">
                {simpleMode ? '反映するメモ' : '反映先の記録'}（{targetLog.dateKey} {targetLog.time}）
              </p>
              <p className="line-clamp-2 text-[#6B6560]">{targetLog.rawText}</p>
            </div>
          ) : (
            <div className="px-3 py-2.5 rounded-xl bg-[#E3ECEB]/70 text-xs text-[#2C2A29]">
              <p className="text-[#3D5A58] font-medium">
                {simpleMode
                  ? '新しいメモとして登録します'
                  : '新規の整理済みR80記録として登録します'}
              </p>
              <p className="text-[#6B6560] mt-0.5">
                {simpleMode
                  ? '入力画面の「AIに送る」でAIに作ってもらった返事をそのまま取り込めます。'
                  : '入力画面で保存前に「AI用コピー」して得たJSONをそのまま取り込めます。'}
              </p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="json-import-textarea"
                className="block text-xs font-medium text-[#6B6560]"
              >
                {simpleMode
                  ? 'AIから返ってきた内容をそのまま貼り付け'
                  : 'AIチャットからコピーしたJSONを貼り付け'}
              </label>
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#d3e2e0] rounded-lg transition-colors min-h-[30px]"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                貼り付け
              </button>
            </div>
            {pasteNotice && (
              <p role="status" className="text-xs text-[#3D5A58] mb-1.5">
                {pasteNotice}
              </p>
            )}
            <textarea
              id="json-import-textarea"
              rows={7}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder={
                simpleMode
                  ? 'AIから返ってきた内容をここに貼り付け...'
                  : `{\n  "isNew": false,\n  "category": "更新",\n  "title": "過去との対比",\n  "guide": "「以前は〇〇と思っていたけれど、今回〜と気づいた理由は〜」",\n  "r80": "70〜90字に整えたR80の完成文"\n}`
              }
              className="w-full p-3 text-xs font-mono-num bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560]/60 border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58] resize-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <HoverTooltip content="取り込まずにこの画面を閉じます">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#6B6560] bg-[#FFFFFF] border border-[#DFDAD2] rounded-xl hover:text-[#2C2A29] min-h-[42px]"
            >
              {simpleMode ? 'やめる' : 'キャンセル'}
            </button>
          </HoverTooltip>
          <HoverTooltip
            content={
              jsonText.trim()
                ? targetLog
                  ? '貼り付けたAIの返事を読み取って、この記録を整理済みに更新します'
                  : '貼り付けたAIの返事を読み取って、新しい整理済み記録として保存します'
                : '上の枠にAIから返ってきた内容を貼り付けると保存できます'
            }
          >
            <button
              type="button"
              disabled={!jsonText.trim()}
              onClick={handleSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2E7D5B] hover:bg-[#25664a] rounded-xl transition-colors min-h-[42px] disabled:opacity-45"
            >
              {simpleMode ? '取り込んで保存' : '反映して保存'}
            </button>
          </HoverTooltip>
        </div>
      </div>
    </div>
  );
}
