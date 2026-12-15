import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { normalizePersianSearch } from '../lib/iran-locations';

export interface SearchableSelectOption {
  value: string;
  label: string;
}

export interface SearchableSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[] | readonly SearchableSelectOption[];
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  disabledPlaceholder?: string;
  ariaLabel?: string;
}

export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'جستجو...',
  emptyText = 'موردی یافت نشد.',
  disabled = false,
  disabledPlaceholder,
  ariaLabel,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const normalizedOptions = useMemo<SearchableSelectOption[]>(() => {
    return options.map((opt) =>
      typeof opt === 'string' ? { value: opt, label: opt } : opt
    );
  }, [options]);

  const filteredOptions = useMemo(() => {
    const cleanQuery = normalizePersianSearch(query);
    if (!cleanQuery) return normalizedOptions;
    return normalizedOptions.filter((opt) =>
      normalizePersianSearch(opt.label).includes(cleanQuery)
    );
  }, [normalizedOptions, query]);

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === value) ?? null,
    [normalizedOptions, value]
  );

  const displayText = useMemo(() => {
    if (disabled && disabledPlaceholder && !value) {
      return disabledPlaceholder;
    }
    if (selectedOption) return selectedOption.label;
    if (value) return value;
    return disabled && disabledPlaceholder ? disabledPlaceholder : placeholder;
  }, [disabled, disabledPlaceholder, placeholder, selectedOption, value]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }

    const selectedIdx = filteredOptions.findIndex((opt) => opt.value === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);

    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(0);
    }
  }, [filteredOptions.length, highlightedIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    setIsOpen(false);
    setQuery('');
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) =>
          prev - 1 < 0 ? filteredOptions.length - 1 : prev - 1
        );
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) {
        selectValue(target.value);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        onClick={() => {
          if (!disabled) {
            setIsOpen((prev) => !prev);
          }
        }}
        className={`w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm text-right transition-colors duration-150 focus:outline-none ${
          disabled
            ? 'border-[var(--exo-border)] bg-[var(--exo-surface-2)] text-[var(--exo-text-muted)] opacity-65 cursor-not-allowed'
            : isOpen
              ? 'border-[var(--exo-accent)] bg-[var(--exo-surface)] text-[var(--exo-text-primary)] cursor-pointer'
              : 'border-[var(--exo-border)] bg-[var(--exo-surface-2)] text-[var(--exo-text-primary)] hover:border-[var(--exo-accent-border)] focus:border-[var(--exo-accent)] focus:bg-[var(--exo-surface)] cursor-pointer'
        }`}
      >
        <span
          className={`truncate ${
            value ? 'text-[var(--exo-text-primary)] font-medium' : 'text-[var(--exo-text-muted)]'
          }`}
        >
          {displayText}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-[var(--exo-text-muted)] transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[var(--exo-accent)]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && !disabled && (
        <div
          className="absolute inset-x-0 top-full z-40 mt-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface)] shadow-[var(--exo-card-shadow-hover)] overflow-hidden"
        >
          <div className="p-2 border-b border-[var(--exo-divider)] bg-[var(--exo-surface-2)]">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[var(--exo-text-muted)] absolute right-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                dir="rtl"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-lg border border-[var(--exo-border)] bg-[var(--exo-surface)] pr-9 pl-8 py-2 text-xs sm:text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:border-[var(--exo-accent)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setHighlightedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="پاک کردن جستجو"
                  className="absolute left-2 rounded p-0.5 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            ref={listRef}
            id={listboxId}
            role="listbox"
            className="max-h-60 overflow-y-auto mini-scrollbar py-1"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-5 text-center text-xs text-[var(--exo-text-muted)]">
                {emptyText}
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-option-index={idx}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectValue(opt.value)}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs sm:text-sm text-right transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--exo-accent-soft)] text-[var(--exo-accent-text)] font-bold'
                        : isHighlighted
                          ? 'bg-[var(--exo-surface-2)] text-[var(--exo-text-primary)] font-medium'
                          : 'text-[var(--exo-text-body)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check className="w-4 h-4 shrink-0 text-[var(--exo-accent)]" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
