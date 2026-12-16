'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { inputCls } from './ui';

export interface ComboboxOption {
  value: string;
  label: string;
}

interface Props {
  options: ComboboxOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  emptyLabel?: string;
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Buscar...',
  emptyLabel = 'Nenhum resultado.',
}: Props) {
  const listboxId = useId();
  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );
  const [query, setQuery] = useState(selected?.label ?? '');
  const [lastSynced, setLastSynced] = useState<string | null>(selected?.value ?? null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sincroniza o texto quando o `value` controlado muda externamente (padrão React 19).
  if (lastSynced !== (selected?.value ?? null)) {
    setLastSynced(selected?.value ?? null);
    setQuery(selected?.label ?? '');
  }

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selected?.label ?? '');
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [selected]);

  const filtered = useMemo(() => {
    const isEditing = query !== (selected?.label ?? '');
    if (!isEditing || !query.trim()) return options;
    const q = query.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query, selected]);

  const effectiveHighlight = highlight < filtered.length ? highlight : 0;

  function select(opt: ComboboxOption | null) {
    onChange(opt?.value ?? null);
    setQuery(opt?.label ?? '');
    setLastSynced(opt?.value ?? null);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => Math.min(h + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && filtered[effectiveHighlight]) {
        e.preventDefault();
        select(filtered[effectiveHighlight]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(selected?.label ?? '');
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        className={`${inputCls} pr-8`}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        role="combobox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {selected && (
        <button
          type="button"
          onClick={() => select(null)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle-foreground hover:text-foreground"
          aria-label="Limpar seleção"
          tabIndex={-1}
        >
          ×
        </button>
      )}
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-surface-elevated py-1 shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-subtle-foreground">{emptyLabel}</li>
          ) : (
            filtered.map((opt, i) => (
              <li
                key={opt.value}
                role="option"
                aria-selected={opt.value === value}
                className={`cursor-pointer px-3 py-2 text-sm ${
                  i === effectiveHighlight ? 'bg-primary-soft text-primary-soft-foreground' : 'text-foreground'
                } hover:bg-primary-soft hover:text-primary-soft-foreground`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(opt);
                }}
                onMouseEnter={() => setHighlight(i)}
              >
                {opt.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
