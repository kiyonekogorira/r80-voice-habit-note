import { HoverTooltip } from './HoverTooltip';

interface UsageCountBadgeProps {
  count: number;
  className?: string;
  placement?: 'top' | 'bottom';
}

/**
 * 型・予習カードの使用回数を控えめに示す丸バッジ（1回以上のみ表示）。
 * 赤い通知バッジではなく、アプリの深緑トーン（#E3ECEB / #3D5A58）で
 * プレッシャーを与えずに活用状況だけを伝えます。
 */
export function UsageCountBadge({
  count,
  className = '',
  placement = 'top',
}: UsageCountBadgeProps) {
  if (!count || count <= 0) return null;

  const display = count > 99 ? '99+' : String(count);
  const label = `これまで${count}回使用`;

  return (
    <HoverTooltip content={label} placement={placement} className={`shrink-0 ${className}`}>
      <span
        aria-label={label}
        className="inline-flex items-center justify-center min-w-[1.35rem] h-[1.35rem] px-1.5 rounded-full bg-[#E3ECEB] text-[#3D5A58] border border-[#3D5A58]/15 font-mono-num text-xs font-semibold leading-none select-none"
      >
        {display}
      </span>
    </HoverTooltip>
  );
}
