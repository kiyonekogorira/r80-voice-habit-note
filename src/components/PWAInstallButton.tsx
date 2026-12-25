import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { copyToClipboard } from '../utils/r80';
import { HoverTooltip } from './HoverTooltip';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  onInstalled?: () => void;
  onShowToast?: (message: string) => void;
}

export function PWAInstallButton({
  variant = 'full',
  onInstalled,
  onShowToast,
}: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    inAppBrowserName,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#E3ECEB]/70 text-xs text-[#2E7D5B] font-medium">
        <Check className="w-4 h-4 shrink-0" />
        ホーム画面のアイコンから開いています（電波がなくても使えます）
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (isInstallable && !isInAppBrowser) {
      const ok = await install();
      if (ok) onInstalled?.();
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'compact') {
    if (!isInstallable && !isIOS && !isInAppBrowser) return null;
    return (
      <>
        <HoverTooltip content="スマホのホーム画面にアイコンを置いて、電波のない場所でもすぐ開けるようにします">
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-[11px] font-medium text-[#3D5A58] bg-[#E3ECEB] hover:bg-[#3D5A58] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            ホームに追加
          </button>
        </HoverTooltip>

        {showGuide && (
          <InstallGuideModal
            isIOS={isIOS}
            isInAppBrowser={isInAppBrowser}
            inAppBrowserName={inAppBrowserName}
            onShowToast={onShowToast}
            onClose={() => setShowGuide(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <HoverTooltip
        className="block w-full"
        content="ホーム画面へアイコンを追加し、オフラインでもアプリのように起動できるようにします"
      >
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#3D5A58] text-white hover:bg-[#314a48] rounded-xl transition-colors"
        >
          {isInstallable && !isInAppBrowser ? (
            <>
              <Download className="w-4 h-4 shrink-0" />
              ホーム画面にアイコンを追加する
            </>
          ) : (
            <>
              <Smartphone className="w-4 h-4 shrink-0" />
              {isInAppBrowser
                ? 'ホーム画面に追加する手順を見る（開き直し案内）'
                : isIOS
                  ? 'iPhone / iPad のホーム画面に追加する手順'
                  : 'ホーム画面に追加する手順を見る'}
            </>
          )}
        </button>
      </HoverTooltip>

      {showGuide && (
        <InstallGuideModal
          isIOS={isIOS}
          isInAppBrowser={isInAppBrowser}
          inAppBrowserName={inAppBrowserName}
          onShowToast={onShowToast}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

function InstallGuideModal({
  isIOS,
  isInAppBrowser,
  inAppBrowserName,
  onShowToast,
  onClose,
}: {
  isIOS: boolean;
  isInAppBrowser: boolean;
  inAppBrowserName: string | null;
  onShowToast?: (message: string) => void;
  onClose: () => void;
}) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyUrl = async () => {
    const ok = await copyToClipboard(window.location.href);
    if (ok) {
      setCopiedUrl(true);
      onShowToast?.('このページのURLをコピーしました');
      window.setTimeout(() => setCopiedUrl(false), 2600);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-[#2C2A29]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#DFDAD2]">
          <h3 id="pwa-guide-title" className="text-sm font-bold text-[#2C2A29]">
            {isIOS ? 'iPhone / iPad のホーム画面に追加' : 'ホーム画面に追加する手順'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* In-app browser warning (automatic when opened in LINE / Instagram / etc.) */}
          {isInAppBrowser ? (
            <div className="p-3.5 rounded-xl bg-[#B86B27]/10 border border-[#B86B27]/35 space-y-2.5">
              <div className="flex items-start gap-2 text-xs font-bold text-[#B86B27]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  いまは「{inAppBrowserName ?? '別のアプリ'}」の中で開いています
                </span>
              </div>
              <p className="text-xs text-[#2C2A29] leading-relaxed">
                このままでは「ホーム画面に追加」のボタンが出ません。先に、画面の右下（または右上）のメニューから
                <strong>「{isIOS ? 'Safariで開く' : 'ブラウザで開く（Chrome）'}」</strong>
                を選んで開き直してください。
              </p>
              <HoverTooltip
                className="block w-full"
                content="URLをコピーしてSafariやChromeのアドレス欄へ貼り付けて開き直せます"
              >
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#F4F1EA] rounded-xl transition-colors"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-4 h-4 text-[#2E7D5B]" />
                      URLをコピーしました
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#3D5A58]" />
                      見つからないときはURLをコピーする
                    </>
                  )}
                </button>
              </HoverTooltip>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#F4F1EA] border border-[#DFDAD2] space-y-2">
              <p className="text-xs text-[#2C2A29] leading-relaxed">
                <strong>LINEやメールから開いた方へ：</strong>
                もし下のボタンが見つからないときは、一度
                <strong>「{isIOS ? 'Safari' : 'Chrome'}」</strong>
                で開き直してからお試しください。
              </p>
              <HoverTooltip content="このアプリのURLをコピーして別のブラウザや家族へ共有できます">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-medium bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg transition-colors"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#2E7D5B]" />
                      URLをコピーしました
                    </>
                  ) : (
                    <>
                      <ExternalLink className="w-3.5 h-3.5 text-[#3D5A58]" />
                      このページのURLをコピー
                    </>
                  )}
                </button>
              </HoverTooltip>
            </div>
          )}

          {/* Step-by-step plain Japanese instructions */}
          {isIOS ? (
            <ol className="space-y-3 text-xs text-[#2C2A29] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">1.</span>
                <span>
                  Safariの画面の下（または上）にある
                  <span className="inline-flex items-center gap-0.5 mx-1 font-bold text-[#3D5A58]">
                    <Share className="w-3.5 h-3.5" />
                    共有（四角に上向き矢印）
                  </span>
                  を押します。
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">2.</span>
                <span>
                  出てきたメニューを少し下へスクロールして、
                  <strong>「ホーム画面に追加」</strong>を押します。
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">3.</span>
                <span>
                  右上の<strong>「追加」</strong>を押せば完了です。次回からはホーム画面のアイコンから、電波がない場所でもすぐ開けます。
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-xs text-[#2C2A29] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">1.</span>
                <span>
                  Chromeの右上にある<strong>「⋮」（点が3つ並んだボタン）</strong>を押します。
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">2.</span>
                <span>
                  メニューの中の<strong>「ホーム画面に追加」</strong>または
                  <strong>「アプリをインストール」</strong>を押します。
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">3.</span>
                <span>
                  <strong>「追加（インストール）」</strong>を押せば完了です。ホーム画面にアイコンが並び、電波がない場所でもそのまま開けます。
                </span>
              </li>
            </ol>
          )}
        </div>

        <div className="shrink-0 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] text-xs font-semibold bg-[#3D5A58] text-white rounded-xl hover:bg-[#314a48] transition-colors"
          >
            わかった（閉じる）
          </button>
        </div>
      </div>
    </div>
  );
}
