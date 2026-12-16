'use client';

import { useId, useState } from 'react';
import { monthSpan } from '@/lib/format';
import { inputCls } from './ui';

export interface MonthRange {
  from: string; // YYYY-MM
  to: string;   // YYYY-MM
}

interface Props {
  value: MonthRange;
  onChange: (range: MonthRange) => void;
  maxMonths?: number;
  label?: string;
}

export function MonthRangePicker({ value, onChange, maxMonths = 24, label }: Props) {
  const [error, setError] = useState<string | null>(null);
  const labelId = useId();

  function tryCommit(next: Partial<MonthRange>) {
    const nextFrom = next.from ?? value.from;
    const nextTo = next.to ?? value.to;
    if (!nextFrom || !nextTo) return;
    if (nextFrom > nextTo) {
      setError('O mês inicial deve ser anterior ao final.');
      return;
    }
    if (monthSpan(nextFrom, nextTo) > maxMonths) {
      setError(`Período máximo é de ${maxMonths} meses.`);
      return;
    }
    setError(null);
    if (nextFrom !== value.from || nextTo !== value.to) {
      onChange({ from: nextFrom, to: nextTo });
    }
  }

  const fieldCls = `${inputCls} w-auto px-2 py-1.5 text-sm`;

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <span id={labelId} className="text-xs font-medium text-subtle-foreground">
          {label}
        </span>
      )}
      <div className="flex items-center gap-2">
        <input
          type="month"
          aria-label="Mês inicial"
          aria-labelledby={label ? labelId : undefined}
          className={fieldCls}
          value={value.from}
          max={value.to}
          onChange={(e) => tryCommit({ from: e.target.value })}
        />
        <span className="text-sm text-subtle-foreground">até</span>
        <input
          type="month"
          aria-label="Mês final"
          aria-labelledby={label ? labelId : undefined}
          className={fieldCls}
          value={value.to}
          min={value.from}
          onChange={(e) => tryCommit({ to: e.target.value })}
        />
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
