import {Check, Copy, ExternalLink, Share2, X} from 'lucide-react';
import QRCode from 'qrcode';
import React, {useCallback, useEffect, useRef, useState} from 'react';

export type ShareModalTheme = 'light' | 'dark' | 'washi';

export interface ShareModalProps {
  /** モーダル表示状態 */
  isOpen: boolean;
  /** モーダルを閉じるコールバック */
  onClose: () => void;
  /** アプリ名（ヘッダーおよび Web Share API の title に使用） */
  title: string;
  /** Web Share API で共有する説明文（省略時は title を使用） */
  shareText?: string;
  /** 共有対象の URL（省略時は window.location.href） */
  url?: string;
  /** 見た目テーマ（既定: 'light'） */
  theme?: ShareModalTheme;
  /** QR コード下の案内文 */
  qrHint?: string;
  /** クリック効果音を鳴らす任意コールバック */
  onPlayClick?: () => void;
}

const THEME_STYLES: Record<
  ShareModalTheme,
  {
    overlay: string;
    card: string;
    headerBorder: string;
    icon: string;
    closeBtn: string;
    qrBox: string;
    qrDark: string;
    qrLight: string;
    muted: string;
    input: string;
    copyIdle: string;
    copyDone: string;
    nativeBtn: string;
    newTabBtn: string;
    note: string;
  }
> = {
  light: {
    overlay: 'bg-slate-900/60 backdrop-blur-[2px]',
    card: 'bg-white text-slate-900 border-slate-300',
    headerBorder: 'border-slate-200',
    icon: 'text-blue-600',
    closeBtn: 'bg-slate-100 hover:bg-slate-200 text-slate-700',
    qrBox: 'bg-slate-50 border-slate-200',
    qrDark: '#0F172A',
    qrLight: '#FFFFFF',
    muted: 'text-slate-600',
    input: 'bg-slate-50 border-slate-300 text-slate-800 focus:ring-blue-500/40',
    copyIdle: 'bg-blue-600 hover:bg-blue-700 border-blue-700 text-white',
    copyDone: 'bg-emerald-700 border-emerald-500 text-white',
    nativeBtn: 'bg-emerald-700 hover:bg-emerald-800 border-emerald-500 text-white',
    newTabBtn: 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800',
    note: 'text-amber-900 bg-amber-50 border-amber-300',
  },
  dark: {
    overlay: 'bg-black/75 backdrop-blur-[2px]',
    card: 'bg-zinc-900 text-zinc-100 border-zinc-700',
    headerBorder: 'border-zinc-700',
    icon: 'text-sky-400',
    closeBtn: 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200',
    qrBox: 'bg-white border-zinc-600',
    qrDark: '#09090B',
    qrLight: '#FFFFFF',
    muted: 'text-zinc-600',
    input: 'bg-zinc-800 border-zinc-600 text-zinc-100 focus:ring-sky-500/40',
    copyIdle: 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white',
    copyDone: 'bg-emerald-700 border-emerald-400 text-white',
    nativeBtn: 'bg-emerald-700 hover:bg-emerald-600 border-emerald-400 text-white',
    newTabBtn: 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-zinc-100',
    note: 'text-amber-200 bg-amber-950/60 border-amber-600/50',
  },
  washi: {
    overlay: 'bg-[#1C140E]/75 backdrop-blur-[2px]',
    card: 'bg-[#F7F1E3] text-[#1D140D] border-[#8D5B2B]',
    headerBorder: 'border-[#C7B089]',
    icon: 'text-[#8D5B2B]',
    closeBtn: 'bg-[#EFE5CE] hover:bg-[#E2D3B2] text-[#3A2C21]',
    qrBox: 'bg-[#FFFDF7] border-[#D4C09B]',
    qrDark: '#1D140D',
    qrLight: '#FFFDF7',
    muted: 'text-[#5C4430]',
    input: 'bg-[#FFFDF7] border-[#C7B089] text-[#2E2117] focus:ring-[#8D5B2B]/50',
    copyIdle: 'bg-[#8D5B2B] hover:bg-[#754A22] border-[#6E441D] text-[#FFFBEB]',
    copyDone: 'bg-[#065F46] border-[#6EE7B7] text-[#ECFDF5]',
    nativeBtn: 'bg-[#065F46] hover:bg-[#047857] border-[#6EE7B7]/80 text-[#ECFDF5]',
    newTabBtn: 'bg-[#EFE5CE] hover:bg-[#E2D3B2] border-[#B59A72] text-[#2E2117]',
    note: 'text-[#5C3A1E] bg-[#FEF3C7]/75 border-[#D97706]/40',
  },
};

/**
 * 汎用 QR 共有モーダル
 * - アプリ内でオフライン対応の QR コードを生成（外部通信なし）
 * - URL コピー（クリップボード＋非 HTTPS 環境向けフォールバック）
 * - Web Share API 対応端末向けの OS 共有メニュー呼び出し
 * - 新しいタブで開くリンク＋既定ブラウザ制限の但し書き
 */
export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  title,
  shareText,
  url,
  theme = 'light',
  qrHint = 'スマホのカメラで読み取るとすぐ開けます',
  onPlayClick,
}) => {
  const s = THEME_STYLES[theme];
  const shareUrl =
    url ?? (typeof window !== 'undefined' ? window.location.href : '');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied'>('idle');
  const timerRef = useRef<number | null>(null);

  const canUseWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  // QR コード生成（外部通信なし・Data URL 出力）
  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    let cancelled = false;
    setQrError(false);
    QRCode.toDataURL(shareUrl, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: s.qrDark,
        light: s.qrLight,
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shareUrl, s.qrDark, s.qrLight]);

  // Escape キーで閉じる
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const handleCopyUrl = useCallback(async () => {
    onPlayClick?.();
    let copied = false;
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopyFeedback('copied');
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopyFeedback('idle');
        timerRef.current = null;
      }, 2000);
    }
  }, [shareUrl, onPlayClick]);

  const handleNativeShare = useCallback(async () => {
    onPlayClick?.();
    if (!canUseWebShare) return;
    try {
      await navigator.share({
        title,
        text: shareText ?? title,
        url: shareUrl,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      await handleCopyUrl();
    }
  }, [canUseWebShare, title, shareText, shareUrl, onPlayClick, handleCopyUrl]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title}を共有`}
      data-testid="share-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onPlayClick?.();
          onClose();
        }
      }}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-3 ${s.overlay}`}>
      <div
        className={`relative w-full max-w-[360px] max-h-[calc(100dvh-24px)] overflow-y-auto overflow-x-hidden flex flex-col gap-3 rounded-2xl border-2 shadow-2xl p-4 ${s.card}`}>
        {/* ヘッダー */}
        <div className={`flex items-center justify-between border-b pb-2 ${s.headerBorder}`}>
          <div className="flex items-center gap-1.5">
            <Share2 size={16} className={s.icon} />
            <h2 className="text-base font-extrabold">{title}を共有</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onPlayClick?.();
              onClose();
            }}
            data-testid="share-modal-close"
            aria-label="共有画面を閉じる"
            className={`w-7 h-7 rounded-md flex items-center justify-center ${s.closeBtn}`}>
            <X size={15} />
          </button>
        </div>

        {/* QR コード表示 */}
        <div className={`flex flex-col items-center gap-1.5 border rounded-xl p-3 ${s.qrBox}`}>
          {qrDataUrl && !qrError ? (
            <img
              src={qrDataUrl}
              alt={`${title}のQRコード`}
              data-testid="share-qr-image"
              className="w-[172px] h-[172px] [@media(max-height:450px)]:w-[132px] [@media(max-height:450px)]:h-[132px] object-contain"
            />
          ) : qrError ? (
            <div className="w-[172px] h-[172px] flex items-center justify-center text-xs text-red-700 text-center p-2">
              QRコードを作成できませんでした
            </div>
          ) : (
            <div className={`w-[172px] h-[172px] flex items-center justify-center text-xs ${s.muted}`}>
              QRコードを作成中…
            </div>
          )}
          <span className={`text-xs font-bold text-center ${s.muted}`}>
            {qrHint}
          </span>
        </div>

        {/* URL 表示 */}
        <input
          type="text"
          readOnly
          value={shareUrl}
          aria-label="共有URL"
          data-testid="share-url-input"
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
          className={`w-full h-9 px-2.5 rounded-lg border text-xs font-mono focus:outline-none focus:ring-2 ${s.input}`}
        />

        {/* アクションボタン */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            data-testid="share-copy-button"
            className={`w-full min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
              copyFeedback === 'copied' ? s.copyDone : s.copyIdle
            }`}>
            {copyFeedback === 'copied' ? (
              <>
                <Check size={15} className="shrink-0" />
                <span>URL をコピーしました</span>
              </>
            ) : (
              <>
                <Copy size={15} className="shrink-0" />
                <span>URL をコピー</span>
              </>
            )}
          </button>

          <div
            className={`grid gap-2 ${canUseWebShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {canUseWebShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                data-testid="share-native-button"
                className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${s.nativeBtn}`}>
                <Share2 size={14} className="shrink-0" />
                <span>LINE等で共有</span>
              </button>
            )}
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onPlayClick?.()}
              data-testid="share-open-new-tab"
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${s.newTabBtn}`}>
              <ExternalLink size={14} className="shrink-0" />
              <span>新しいタブで開く</span>
            </a>
          </div>
        </div>

        {/* 既定ブラウザ制限の但し書き */}
        <p
          data-testid="share-browser-note"
          className={`text-xs leading-relaxed border rounded-lg px-2.5 py-2 ${s.note}`}>
          ※ セキュリティ上の制約により、この画面から OS
          の既定ブラウザ（別の Chrome
          等）を直接起動することはできません。内蔵ブラウザでご覧の場合、外部ブラウザで開くには
          <strong>「URL をコピー」</strong>してアドレスバーに貼り付けてください。
        </p>
      </div>
    </div>
  );
};
