import { AlertTriangle, GitMerge, Replace, X } from 'lucide-react';
import type { PendingRestoreData } from '../types';
import { HoverTooltip } from './HoverTooltip';

interface RestoreConfirmModalProps {
  pending: PendingRestoreData | null;
  simpleMode?: boolean;
  currentCounts: {
    logs: number;
    customPatterns: number;
    favorites: number;
    customPreviewCards: number;
  };
  onClose: () => void;
  onMerge: () => void;
  onOverwrite: () => void;
}

function formatExportedAt(iso: string | null): string {
  if (!iso) return '不明';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RestoreConfirmModal({
  pending,
  simpleMode = false,
  currentCounts,
  onClose,
  onMerge,
  onOverwrite,
}: RestoreConfirmModalProps) {
  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#2C2A29]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-confirm-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#DFDAD2]">
          <h2 id="restore-confirm-title" className="text-base font-bold text-[#2C2A29]">
            {simpleMode ? 'メモをもどす方法を選ぶ' : 'JSON復元の方法を選択'}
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

        <div className="p-4 space-y-4">
          <div className="text-xs text-[#6B6560] space-y-0.5">
            <p className="font-medium text-[#2C2A29] truncate">
              ファイル：{pending.fileName}
            </p>
            <p className="font-mono-num">
              書き出し日時：{formatExportedAt(pending.exportedAt)}
            </p>
          </div>

          {/* Count comparison table */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] divide-y divide-[#DFDAD2] text-xs">
            <div className="grid grid-cols-3 px-3 py-2 text-[#6B6560] font-medium bg-[#F4F1EA]/60">
              <span>項目</span>
              <span className="text-right">現在この端末</span>
              <span className="text-right text-[#3D5A58]">バックアップ</span>
            </div>
            <div className="grid grid-cols-3 px-3 py-2.5 font-mono-num">
              <span className="font-sans text-[#2C2A29]">記録件数</span>
              <span className="text-right text-[#6B6560]">{currentCounts.logs}件</span>
              <span className="text-right font-semibold text-[#2C2A29]">
                {pending.logs.length}件
              </span>
            </div>
            <div className="grid grid-cols-3 px-3 py-2.5 font-mono-num">
              <span className="font-sans text-[#2C2A29]">カスタム型</span>
              <span className="text-right text-[#6B6560]">
                {currentCounts.customPatterns}件
              </span>
              <span className="text-right font-semibold text-[#2C2A29]">
                {pending.customPatterns.length}件
              </span>
            </div>
            <div className="grid grid-cols-3 px-3 py-2.5 font-mono-num">
              <span className="font-sans text-[#2C2A29]">お気に入り</span>
              <span className="text-right text-[#6B6560]">{currentCounts.favorites}件</span>
              <span className="text-right font-semibold text-[#2C2A29]">
                {pending.favorites.length}件
              </span>
            </div>
            {(currentCounts.customPreviewCards > 0 ||
              pending.customPreviewCards.length > 0) && (
              <div className="grid grid-cols-3 px-3 py-2.5 font-mono-num">
                <span className="font-sans text-[#2C2A29]">予習追加カード</span>
                <span className="text-right text-[#6B6560]">
                  {currentCounts.customPreviewCards}件
                </span>
                <span className="text-right font-semibold text-[#2C2A29]">
                  {pending.customPreviewCards.length}件
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <HoverTooltip
              className="block w-full"
              content="いまこの端末にある記録は消さず、バックアップ側の未登録データだけを安全に足し合わせます"
            >
              <button
                type="button"
                onClick={onMerge}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2E7D5B] hover:bg-[#25664a] text-white rounded-xl transition-colors"
              >
                <GitMerge className="w-4 h-4 shrink-0" />
                {simpleMode
                  ? 'いまのメモを残して追加する（おすすめ）'
                  : '重複を除いて統合（おすすめ）'}
              </button>
            </HoverTooltip>
            <p className="text-[11px] text-[#6B6560] px-1 leading-relaxed">
              いま端末にある記録は残したまま、未登録の記録と追加カードだけを取り込みます。
            </p>
          </div>

          <div className="pt-2 border-t border-[#DFDAD2] space-y-2">
            <HoverTooltip
              className="block w-full"
              content="いまの端末内の記録をすべて消し、バックアップファイルの内容と完全に入れ替えます"
            >
              <button
                type="button"
                onClick={onOverwrite}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#FFFFFF] text-[#B84A39] border border-[#B84A39]/40 hover:bg-[#B84A39] hover:text-white rounded-xl transition-colors"
              >
                <Replace className="w-4 h-4 shrink-0" />
                {simpleMode ? '全部入れ替える（いまのメモは消えます）' : '全件上書き復元する'}
              </button>
            </HoverTooltip>
            <p className="flex items-start gap-1.5 text-[11px] text-[#B86B27] px-1 leading-relaxed">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              現在の端末データ（記録{currentCounts.logs}件）はすべて置き換えられます。
            </p>
          </div>
        </div>

        <div className="flex justify-end px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <HoverTooltip content="復元せずに元のデータのまま戻ります">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#6B6560] bg-[#FFFFFF] border border-[#DFDAD2] rounded-xl hover:text-[#2C2A29] min-h-[40px]"
            >
              {simpleMode ? 'やめる' : 'キャンセル'}
            </button>
          </HoverTooltip>
        </div>
      </div>
    </div>
  );
}
