import { Check, HelpCircle, Mic, Smartphone, WifiOff, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast: (message: string) => void;
}

export function HelpGuideModal({
  isOpen,
  onClose,
  onShowToast,
}: HelpGuideModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-[#2C2A29]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#DFDAD2]">
          <div className="flex items-center gap-2 min-w-0">
            <HelpCircle className="w-4 h-4 text-[#3D5A58] shrink-0" />
            <h2
              id="help-guide-modal-title"
              className="text-base font-bold text-[#2C2A29] truncate"
            >
              はじめての使い方・困ったとき
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29] rounded-xl"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* 1. 3-step daily usage */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <h3 className="text-sm font-bold text-[#2C2A29] flex items-center gap-2">
              <Check className="w-4 h-4 text-[#2E7D5B] shrink-0" />
              まいにちの使い方（3ステップ）
            </h3>
            <ol className="space-y-2 text-xs text-[#2C2A29] leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">1.</span>
                <span>
                  下の<strong>「音声入力」</strong>を押して、思ったことを声に出します（文字を打っても大丈夫です）。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">2.</span>
                <span>
                  文字数が<strong>70〜90字</strong>くらいになると、バーが緑色になります。ぴったりでなくても大丈夫です。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono-num font-bold text-[#3D5A58] shrink-0">3.</span>
                <span>
                  緑色の<strong>「保存する」</strong>を押すと記録完了です。あとから「履歴」で読み返したり直したりできます。
                </span>
              </li>
            </ol>
          </section>

          {/* 2. Microphone & Offline tips */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <h3 className="text-sm font-bold text-[#2C2A29] flex items-center gap-2">
              <Mic className="w-4 h-4 text-[#3D5A58] shrink-0" />
              マイクが動かない・電波がないとき
            </h3>
            <ul className="space-y-2 text-xs text-[#2C2A29] leading-relaxed">
              <li>
                ・初めて「音声入力」を押したときに<strong>「マイクの使用を許可しますか？」</strong>と出たら、<strong>「許可」</strong>を選んでください。
              </li>
              <li className="flex items-start gap-1.5">
                <WifiOff className="w-3.5 h-3.5 text-[#B86B27] shrink-0 mt-0.5" />
                <span>
                  地下鉄や飛行機など<strong>電波がない場所</strong>でも、文字入力・保存・予習・履歴の見直しはそのまま使えます。マイクが止まったときは、スマホのキーボード入力へ切り替えてください。
                </span>
              </li>
            </ul>
          </section>

          {/* 3. Home screen icon setup */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <h3 className="text-sm font-bold text-[#2C2A29] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#3D5A58] shrink-0" />
              ホーム画面にアイコンを置く（おすすめ）
            </h3>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              ホーム画面に追加しておくと、ふつうのアプリのように1タップで開け、電波がない場所でもすぐ使えます。LINEやメールから開いた場合は、先にSafariまたはChromeで開き直してください。
            </p>
            <PWAInstallButton
              variant="full"
              onInstalled={() => onShowToast('ホーム画面へアプリを追加しました')}
              onShowToast={onShowToast}
            />
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-3 border-t border-[#DFDAD2] bg-[#FAF8F5]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] text-xs font-semibold bg-[#3D5A58] text-white hover:bg-[#314a48] rounded-xl transition-colors"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
