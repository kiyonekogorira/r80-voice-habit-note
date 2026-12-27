import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Search, Shuffle, Star, Trash2, X } from 'lucide-react';
import { BUILTIN_CATEGORIES } from '../data/patterns';
import type { R80Pattern } from '../types';
import { HoverTooltip } from './HoverTooltip';
import { R80GuideText } from './R80GuideText';
import { UsageCountBadge } from './UsageCountBadge';

interface PatternsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: string;
  patterns: R80Pattern[];
  selectedPatternId: number | null;
  favorites: number[];
  usageCounts?: Record<number, number>;
  onSelectPattern: (pattern: R80Pattern) => void;
  onToggleFavorite: (patternId: number) => void;
  onUpdateCustomPattern: (updated: R80Pattern) => void;
  onDeleteCustomPattern: (patternId: number) => void;
}

export function PatternsModal({
  isOpen,
  onClose,
  initialCategory = 'すべて',
  patterns,
  selectedPatternId,
  favorites,
  usageCounts = {},
  onSelectPattern,
  onToggleFavorite,
  onUpdateCustomPattern,
  onDeleteCustomPattern,
}: PatternsModalProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(initialCategory);
  const [sortBy, setSortBy] = useState<'id' | 'mostUsed' | 'leastUsed'>('id');
  const [editingPatternId, setEditingPatternId] = useState<number | null>(null);
  const [editCategory, setEditCategory] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editGuide, setEditGuide] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
      setQuery('');
      setEditingPatternId(null);
      setConfirmDeleteId(null);
    }
  }, [isOpen, initialCategory]);

  const validFavoriteCount = useMemo(() => {
    const favSet = new Set(favorites);
    return patterns.reduce((acc, p) => (favSet.has(p.id) ? acc + 1 : acc), 0);
  }, [patterns, favorites]);

  const categories = useMemo(() => {
    const builtinSet = new Set<string>(BUILTIN_CATEGORIES);
    const customCategories = Array.from(
      new Set(patterns.map((p) => p.category).filter((c) => !builtinSet.has(c))),
    );
    return ['すべて', 'お気に入り', ...BUILTIN_CATEGORIES, ...customCategories];
  }, [patterns]);

  const filteredPatterns = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = patterns.filter((p) => {
      if (activeCategory === 'お気に入り') {
        if (!favorites.includes(p.id)) return false;
      } else if (activeCategory !== 'すべて' && p.category !== activeCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        p.category.toLowerCase().includes(normalizedQuery) ||
        p.title.toLowerCase().includes(normalizedQuery) ||
        p.guide.toLowerCase().includes(normalizedQuery)
      );
    });
    if (sortBy === 'mostUsed') {
      return [...filtered].sort(
        (a, b) => (usageCounts[b.id] ?? 0) - (usageCounts[a.id] ?? 0) || a.id - b.id,
      );
    }
    if (sortBy === 'leastUsed') {
      return [...filtered].sort(
        (a, b) => (usageCounts[a.id] ?? 0) - (usageCounts[b.id] ?? 0) || a.id - b.id,
      );
    }
    return filtered;
  }, [patterns, activeCategory, favorites, query, sortBy, usageCounts]);

  if (!isOpen) return null;

  const startEdit = (pattern: R80Pattern) => {
    setEditingPatternId(pattern.id);
    setEditCategory(pattern.category);
    setEditTitle(pattern.title);
    setEditGuide(pattern.guide);
    setConfirmDeleteId(null);
  };

  const cancelEdit = () => {
    setEditingPatternId(null);
    setEditCategory('');
    setEditTitle('');
    setEditGuide('');
  };

  const saveEdit = (pattern: R80Pattern) => {
    const cat = editCategory.trim();
    const title = editTitle.trim();
    const guide = editGuide.trim();
    if (!cat || !title) return;
    onUpdateCustomPattern({
      ...pattern,
      category: cat,
      title,
      guide: guide || `${title}は〇〇だ。なぜなら、〜からだ。`,
      isCustom: true,
    });
    cancelEdit();
  };

  const handlePickUntriedRandom = () => {
    const untried = patterns.filter((p) => (usageCounts[p.id] ?? 0) === 0);
    const pool = untried.length > 0 ? untried : patterns;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    onSelectPattern(picked);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C2A29]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patterns-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl h-[90dvh] sm:h-[84dvh] flex flex-col bg-[#FAF8F5] rounded-t-3xl sm:rounded-2xl border border-[#DFDAD2] overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#DFDAD2]">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2
              id="patterns-modal-title"
              className="text-base font-bold text-[#2C2A29] whitespace-nowrap"
            >
              全{patterns.length}型から選ぶ
            </h2>
            <span className="font-mono-num text-xs text-[#6B6560] whitespace-nowrap">
              お気に入り {validFavoriteCount}/{patterns.length}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <HoverTooltip
              placement="bottom"
              content="まだ使ったことのない型（0回）を優先してランダムに選びます"
            >
              <button
                type="button"
                onClick={handlePickUntriedRandom}
                className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-medium bg-[#E3ECEB] text-[#3D5A58] hover:bg-[#d3e2e0] rounded-xl transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                未体験ランダム
              </button>
            </HoverTooltip>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B6560] hover:text-[#2C2A29] rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 space-y-2.5 border-b border-[#DFDAD2] bg-[#F4F1EA]/60">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6B6560] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="カテゴリ・題名・ガイド文で検索..."
                className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] text-[#2C2A29] placeholder:text-[#6B6560] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'id' | 'mostUsed' | 'leastUsed')
              }
              aria-label="並び替え"
              className="shrink-0 h-10 px-2.5 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-xl focus:outline-none focus:border-[#3D5A58]"
            >
              <option value="id">番号順</option>
              <option value="mostUsed">よく使う順</option>
              <option value="leastUsed">未体験を先に</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              const isFavTab = cat === 'お気に入り';
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors min-h-[36px] ${
                    isActive
                      ? 'bg-[#3D5A58] text-white'
                      : 'bg-[#FAF8F5] text-[#6B6560] border border-[#DFDAD2] hover:text-[#2C2A29]'
                  }`}
                >
                  {isFavTab && (
                    <Star
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive
                          ? 'fill-white text-white'
                          : 'fill-[#B86B27] text-[#B86B27]'
                      }`}
                    />
                  )}
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#DFDAD2]">
          {filteredPatterns.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-[#6B6560]">
              {activeCategory === 'お気に入り' && !query.trim()
                ? 'お気に入りに登録された型がありません。★アイコンから追加できます。'
                : '条件に一致する型が見つかりませんでした。'}
            </div>
          ) : (
            filteredPatterns.map((pattern) => {
              const isSelected = selectedPatternId === pattern.id;
              const isFav = favorites.includes(pattern.id);
              const isEditing = editingPatternId === pattern.id;
              const isConfirmingDelete = confirmDeleteId === pattern.id;

              if (isEditing) {
                return (
                  <div key={pattern.id} className="px-4 py-3.5 bg-[#E3ECEB]/40 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#3D5A58]">
                        カスタム型 #{pattern.id} を編集
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="カテゴリ名"
                        aria-label="カテゴリ名"
                        className="h-9 px-2.5 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-lg focus:outline-none focus:border-[#3D5A58]"
                      />
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="短い題名"
                        aria-label="短い題名"
                        className="h-9 px-2.5 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-lg focus:outline-none focus:border-[#3D5A58]"
                      />
                    </div>
                    <input
                      type="text"
                      value={editGuide}
                      onChange={(e) => setEditGuide(e.target.value)}
                      placeholder="ガイド文（例：「〇〇で、理由は〜」）"
                      aria-label="ガイド文"
                      className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] text-[#2C2A29] border border-[#DFDAD2] rounded-lg focus:outline-none focus:border-[#3D5A58]"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-3 py-1.5 text-xs text-[#6B6560] bg-[#FFFFFF] border border-[#DFDAD2] rounded-lg min-h-[34px]"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={!editCategory.trim() || !editTitle.trim()}
                        onClick={() => saveEdit(pattern)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#2E7D5B] text-white rounded-lg min-h-[34px] disabled:opacity-45"
                      >
                        <Check className="w-3.5 h-3.5" />
                        保存
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={pattern.id}
                  className={`px-4 py-3 transition-colors ${
                    isSelected ? 'bg-[#E3ECEB]/75' : 'hover:bg-[#F4F1EA]/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPattern(pattern);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left py-0.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono-num text-[#6B6560]">
                          {String(pattern.id).padStart(2, '0')}
                        </span>
                        <span className="text-[#3D5A58] font-medium">{pattern.category}</span>
                        <span className="text-[#6B6560]">/</span>
                        <span className="text-[#2C2A29] font-semibold truncate">
                          {pattern.title}
                        </span>
                        {pattern.isCustom && (
                          <span className="text-xs text-[#B86B27] font-medium shrink-0">
                            · カスタム
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B6560] mt-1 leading-relaxed">
                        <R80GuideText guide={pattern.guide} />
                      </p>
                    </button>

                    <UsageCountBadge count={usageCounts[pattern.id] ?? 0} />

                    <HoverTooltip
                      content={
                        isFav
                          ? 'お気に入りから外します'
                          : 'お気に入りに登録します（件数制限なし）'
                      }
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(pattern.id);
                        }}
                        aria-label={isFav ? 'お気に入りから外す' : 'お気に入りに追加'}
                        aria-pressed={isFav}
                        className="min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-xl hover:bg-[#E3ECEB] transition-colors shrink-0"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            isFav
                              ? 'fill-[#B86B27] text-[#B86B27]'
                              : 'text-[#6B6560]/60 hover:text-[#2C2A29]'
                          }`}
                        />
                      </button>
                    </HoverTooltip>
                  </div>

                  {/* Custom pattern management actions (ID 61+ only) */}
                  {pattern.isCustom && (
                    <div className="flex items-center gap-2 mt-2 pl-5">
                      <HoverTooltip content="この追加カスタム型のカテゴリ・題名・ガイド文を書き換えます">
                        <button
                          type="button"
                          onClick={() => startEdit(pattern)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2C2A29] bg-[#FFFFFF] border border-[#DFDAD2] hover:bg-[#E3ECEB] rounded-lg min-h-[30px]"
                        >
                          <Pencil className="w-3 h-3 text-[#3D5A58]" />
                          編集
                        </button>
                      </HoverTooltip>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteCustomPattern(pattern.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 text-xs font-medium bg-[#B84A39] text-white rounded-lg min-h-[30px]"
                          >
                            削除確定
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-[#6B6560] hover:text-[#2C2A29] min-h-[30px]"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <HoverTooltip content="このカスタム型を一覧から削除します（過去の記録は残ります）">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pattern.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#6B6560] hover:text-[#B84A39] rounded-lg min-h-[30px]"
                          >
                            <Trash2 className="w-3 h-3" />
                            削除
                          </button>
                        </HoverTooltip>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
