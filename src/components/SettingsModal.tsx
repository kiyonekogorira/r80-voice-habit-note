import {
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  Sparkles,
  Type,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { AiTargetApp, AppSettings, TextScale } from '../types';
import { AI_TARGET_OPTIONS } from '../utils/r80';
import { HoverTooltip } from './HoverTooltip';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  isOnline: boolean;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenHelpGuide: () => void;
  onShowToast: (message: string) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  isOnline,
  onUpdateSettings,
  onOpenHelpGuide,
  onShowToast,
}: SettingsModalProps) {
  if (!isOpen) return null;

  const currentTextScale: TextScale =
    settings.textScale ?? (settings.largeText ? 'large' : 'normal');

  const changeTextScale = (next: TextScale) => {
    onUpdateSettings({
      ...settings,
      textScale: next,
      largeText: next !== 'normal',
    });
    const label =
      next === 'normal'
        ? '文字サイズを標準（100%）にしました'
        : next === 'large'
          ? '文字サイズを大（118%）にしました'
          : next === 'xlarge'
            ? '文字サイズを特大（132%）にしました'
            : '文字サイズを最大（145%）にしました';
    onShowToast(label);
  };

  const toggleSimpleMode = () => {
    const next = !settings.simpleMode;
    onUpdateSettings({ ...settings, simpleMode: next });
    onShowToast(
      next
        ? 'やさしい言葉表示にしました（すべての機能がそのまま使えます）'
        : '標準の言葉表示に戻しました',
    );
  };

  const currentAiTarget: AiTargetApp = settings.aiTargetApp ?? 'gemini';

  const changeAiTarget = (next: AiTargetApp) => {
    onUpdateSettings({ ...settings, aiTargetApp: next });
    const found = AI_TARGET_OPTIONS.find((opt) => opt.key === next);
    onShowToast(
      next === 'none'
        ? 'コピー後のAIリンク表示をオフにしました'
        : `AI用コピー後の貼り付け先を「${found?.label ?? next}」にしました`,
    );
  };

  const toggleAiDecision = () => {
    const nextEnabled = !settings.aiDecisionEnabled;
    onUpdateSettings({ ...settings, aiDecisionEnabled: nextEnabled });
    onShowToast(
      nextEnabled
        ? '「AI判定・採点」ボタンをONにしました'
        : '「AI判定・採点」ボタンをOFFにしました（AI通信なし）',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C2A29]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#DFDAD2]">
          <h2 id="settings-modal-title" className="text-base font-bold text-[#2C2A29]">
            アプリ設定・表示切替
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* Gentle Usage Guide shortcut */}
          <HoverTooltip
            className="block w-full"
            placement="bottom"
            content="毎日の3ステップ・マイク許可・オフライン時の使い方をわかりやすく表示します"
          >
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenHelpGuide();
              }}
              className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#E3ECEB]/75 border border-[#3D5A58]/25 hover:bg-[#E3ECEB] transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <HelpCircle className="w-5 h-5 text-[#3D5A58] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#2C2A29]">
                    はじめての使い方・困ったとき
                  </p>
                  <p className="text-xs text-[#6B6560] mt-0.5">
                    3ステップの使い方・マイクや電波がないときの案内
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#3D5A58] shrink-0">見る</span>
            </button>
          </HoverTooltip>

          {/* Text Scale Selector (Normal / Large / Extra Large) */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Type className="w-4 h-4 text-[#3D5A58] shrink-0" />
                <span className="text-sm font-semibold text-[#2C2A29]">
                  文字の大きさ
                </span>
              </div>
              <span className="font-mono-num text-xs text-[#6B6560] shrink-0">
                {currentTextScale === 'normal'
                  ? '100%'
                  : currentTextScale === 'large'
                    ? '118%'
                    : currentTextScale === 'xlarge'
                      ? '132%'
                      : '145%'}
              </span>
            </div>
            <div
              className="grid grid-cols-4 gap-1.5"
              role="group"
              aria-label="文字の大きさ"
            >
              {(
                [
                  { key: 'normal', label: '標準', tip: '標準サイズ（100%）で表示します' },
                  { key: 'large', label: '大', tip: '少し大きめ（118%）で表示します' },
                  { key: 'xlarge', label: '特大', tip: 'とても大きく（132%）で表示します' },
                  { key: 'xxlarge', label: '最大', tip: '最大サイズ（145%）で表示します' },
                ] as const
              ).map((opt) => {
                const active = currentTextScale === opt.key;
                return (
                  <HoverTooltip key={opt.key} content={opt.tip} className="flex min-w-0">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => changeTextScale(opt.key)}
                      className={`w-full min-h-[38px] text-xs font-semibold rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#3D5A58] text-white border-[#3D5A58]'
                          : 'bg-[#FAF8F5] text-[#2C2A29] border-[#DFDAD2] hover:bg-[#E3ECEB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  </HoverTooltip>
                );
              })}
            </div>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              画面全体の文字やボタンを大きく読みやすくします。ご家族みんなで使いたいときにもおすすめです。
            </p>
          </section>

          {/* Friendly Wording Mode Toggle (All features stay available) */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <LayoutGrid className="w-4 h-4 text-[#3D5A58] shrink-0" />
                <span className="text-sm font-semibold text-[#2C2A29]">
                  やさしい言葉で表示する
                </span>
              </div>
              <HoverTooltip
                content={
                  settings.simpleMode
                    ? 'クリックすると標準の表記（全60型・JSON取込など）へ戻します'
                    : 'クリックすると機能はそのままで表記だけやさしい日本語へ切り替えます'
                }
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.simpleMode}
                  aria-label="やさしい言葉で表示する"
                  onClick={toggleSimpleMode}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.simpleMode ? 'bg-[#3D5A58]' : 'bg-[#DFDAD2]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.simpleMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </HoverTooltip>
            </div>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              すべての機能はそのままで、「JSON取込」「MDコピー」「プロンプト」などのむずかしい言葉を「AIの返事を入れる」「まとめてコピー」などわかりやすい言い方に変えます。
            </p>
          </section>

          {/* Home Screen Setup (PWA) */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#2C2A29]">
                ホーム画面にアイコンを追加（オフライン準備）
              </h3>
              <p className="text-xs text-[#6B6560] mt-1 leading-relaxed">
                スマホのホーム画面に置くと、ふつうのアプリのように1タップで開け、地下鉄や機内モードでもそのまま使えます。
              </p>
            </div>
            <PWAInstallButton
              variant="full"
              onInstalled={() => onShowToast('ホーム画面へアプリを追加しました')}
              onShowToast={onShowToast}
            />
          </section>

          {/* AI Copy Target Selector */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <ExternalLink className="w-4 h-4 text-[#3D5A58] shrink-0" />
              <span className="text-sm font-semibold text-[#2C2A29]">
                AI用コピーの貼り付け先
              </span>
            </div>
            <div
              className="grid grid-cols-4 gap-1.5"
              role="group"
              aria-label="AI用コピーの貼り付け先"
            >
              {AI_TARGET_OPTIONS.map((opt) => {
                const active = currentAiTarget === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => changeAiTarget(opt.key)}
                    className={`w-full min-h-[38px] text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap px-1 ${
                      active
                        ? 'bg-[#3D5A58] text-white border-[#3D5A58]'
                        : 'bg-[#FAF8F5] text-[#2C2A29] border-[#DFDAD2] hover:bg-[#E3ECEB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              「AI用コピー」を押したあと、選んだサービスを開くボタンを表示します（各サービスの制約によりアプリ内埋め込みではなく新しいタブで開きます）。
            </p>
          </section>

          {/* AI Decision ON/OFF Toggle */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#3D5A58] shrink-0" />
                <span className="text-sm font-semibold text-[#2C2A29]">
                  AI判定・採点機能
                </span>
              </div>
              <HoverTooltip
                content={
                  settings.aiDecisionEnabled
                    ? 'OFFにするとAI判定ボタンを非表示にし、AI通信を行いません'
                    : 'ONにするとAIによる型候補提案と採点ボタンを表示します'
                }
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.aiDecisionEnabled}
                  aria-label="AI判定・採点機能"
                  onClick={toggleAiDecision}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.aiDecisionEnabled ? 'bg-[#3D5A58]' : 'bg-[#DFDAD2]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.aiDecisionEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </HoverTooltip>
            </div>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              メモの内容をAIが自動で採点・分類する機能です。OFFにするとAI通信を一切行いません（電波がないときは自動で休止します）。
            </p>
          </section>

          {/* Connectivity Info */}
          <section className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DFDAD2] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2C2A29]">
                {isOnline ? (
                  <Wifi className="w-4 h-4 text-[#2E7D5B]" />
                ) : (
                  <WifiOff className="w-4 h-4 text-[#B86B27]" />
                )}
                <span>いまの通信状態</span>
              </div>
              <span
                className={`text-xs font-medium ${
                  isOnline ? 'text-[#2E7D5B]' : 'text-[#B86B27]'
                }`}
              >
                {isOnline ? 'オンライン' : 'オフライン動作中'}
              </span>
            </div>
            <p className="text-xs text-[#6B6560] leading-relaxed">
              {isOnline
                ? '記録や予習メモはこの端末の中に保存されるため、電波がなくなってもそのまま使えます。'
                : '電波がない場所でも、入力・保存・予習・履歴の見直しや編集はすべてそのまま使えます。'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
