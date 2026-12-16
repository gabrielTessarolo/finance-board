'use client';

import { useMemo, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { LayoutDashboard } from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  Rectangle,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { api } from '@/lib/client/api';
import {
  currentMonth,
  formatBRL,
  formatMonth,
  formatMonthShort,
  monthSpan,
  monthsInRange,
  shiftMonth,
} from '@/lib/format';
import type { ItemClassDto, SummaryDto } from '@/lib/types';
import { Combobox, type ComboboxOption } from './combobox';
import { MonthRangePicker, type MonthRange } from './month-range-picker';
import { ErrorBox, LoadingOverlay, PageHeader } from './ui';

const COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e',
  '#06b6d4', '#6366f1', '#ec4899', '#14b8a6',
  '#f43f5e', '#84cc16',
];

const FILTER_COLOR = '#6366f1';

function defaultRange(): MonthRange {
  const to = currentMonth();
  return { from: shiftMonth(to, -5), to };
}

function tickY(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(0)}k`;
  return String(v);
}

interface MonthData {
  month: string;
  summary: SummaryDto | null;
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone: 'green' | 'red' | 'slate' }) {
  const color = { green: 'text-success', red: 'text-danger', slate: 'text-foreground' }[tone];
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
      <div className="text-sm text-subtle-foreground">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

interface StackedBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: Record<string, unknown>;
}

/** Shape que arredonda o topo apenas do segmento mais alto (último não-zero) da coluna. */
function makeStackedBarShape(name: string, stackOrder: string[]) {
  const RoundedTopBar = (props: StackedBarShapeProps) => {
    const { payload } = props;
    let topKey: string | null = null;
    if (payload) {
      for (const k of stackOrder) {
        if (Number(payload[k]) > 0) topKey = k;
      }
    }
    const isTop = topKey === name;
    return <Rectangle {...props} radius={isTop ? [6, 6, 0, 0] : 0} />;
  };
  RoundedTopBar.displayName = `RoundedTopBar(${name})`;
  return RoundedTopBar;
}

function Top5Tooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const sorted = [...payload]
    .filter((p) => Number(p.value) > 0)
    .sort((a, b) => Number(b.value) - Number(a.value))
    .slice(0, 5);
  if (sorted.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-surface-elevated p-3 shadow-lg">
      <p className="mb-2 text-xs font-semibold text-subtle-foreground">{label} - Maiores Gastos</p>
      <ul className="space-y-1.5">
        {sorted.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="flex-1 truncate text-muted-foreground">{String(p.name)}</span>
            <span className="font-medium text-foreground">{formatBRL(Number(p.value))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OverviewDashboard() {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const cursorFill = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(148, 163, 184, 0.08)';
  const [range, setRange] = useState<MonthRange>(defaultRange);
  const [monthData, setMonthData] = useState<MonthData[]>([]);
  const [classes, setClasses] = useState<ItemClassDto[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ data: ItemClassDto[] }>('/classes')
      .then((r) => setClasses(r.data))
      .catch(() => { /* dropdown opcional; silencia erro */ });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const months = monthsInRange(range.from, range.to);
    Promise.allSettled(
      months.map((m) => api<{ data: SummaryDto }>(`/transactions/summary?month=${m}`)),
    )
      .then((results) => {
        if (cancelled) return;
        setMonthData(
          results.map((r, i) => ({
            month: months[i],
            summary: r.status === 'fulfilled' ? r.value.data : null,
          })),
        );
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Erro ao carregar dados.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [range.from, range.to]);

  const expenseCategories = useMemo(() => {
    const seen = new Map<string, string>();
    monthData.forEach(({ summary }) => {
      summary?.byClass
        .filter((c) => !c.isReceipt && c.type !== 'TRANSFERENCIA_INTERNA')
        .forEach((c) => seen.set(c.classificationId, c.name));
    });
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [monthData]);

  const stackOrder = useMemo(() => expenseCategories.map((c) => c.name), [expenseCategories]);

  const classOptions = useMemo<ComboboxOption[]>(() => {
    return classes
      .filter((c) => !c.isReceipt && c.type !== 'TRANSFERENCIA_INTERNA')
      .map((c) => ({ value: c.id, label: c.name }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [classes]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId],
  );

  const barData = useMemo(() => {
    return monthData.map(({ month, summary }) => {
      const entry: Record<string, string | number> = {
        monthKey: month,
        month: formatMonthShort(month),
      };
      if (selectedClass) {
        const cat = summary?.byClass.find((c) => c.classificationId === selectedClass.id);
        entry[selectedClass.name] = cat?.total ?? 0;
      } else {
        expenseCategories.forEach(({ id, name }) => {
          const cat = summary?.byClass.find((c) => c.classificationId === id);
          entry[name] = cat?.total ?? 0;
        });
      }
      return entry;
    });
  }, [monthData, expenseCategories, selectedClass]);

  const lineData = useMemo(
    () =>
      monthData.map(({ month, summary }) => ({
        monthKey: month,
        month: formatMonthShort(month),
        Receitas: summary?.receipts ?? 0,
        Despesas: summary?.expenses ?? 0,
      })),
    [monthData],
  );

  const totals = useMemo(
    () =>
      monthData.reduce(
        (acc, { summary }) => ({
          receipts: acc.receipts + (summary?.receipts ?? 0),
          expenses: acc.expenses + (summary?.expenses ?? 0),
          balance: acc.balance + (summary?.balance ?? 0),
        }),
        { receipts: 0, expenses: 0, balance: 0 },
      ),
    [monthData],
  );

  const savingsRate =
    totals.receipts > 0 ? Math.round((totals.balance / totals.receipts) * 100) : null;

  const span = monthSpan(range.from, range.to);
  const spanLabel = span === 1 ? '1 mês' : `${span} meses`;

  const hasData = monthData.some((d) => d.summary !== null);
  const allFailed =
    !loading && monthData.length > 0 && monthData.every((d) => d.summary === null);

  function handleChartClick(data: unknown) {
    const d = data as { activePayload?: Array<{ payload: Record<string, unknown> }> } | null;
    const monthKey = d?.activePayload?.[0]?.payload?.monthKey as string | undefined;
    if (monthKey) router.push(`/transactions?month=${monthKey}`);
  }

  function handleRangeChange(next: MonthRange) {
    setLoading(true);
    setRange(next);
  }

  const rangePicker = (
    <MonthRangePicker value={range} onChange={handleRangeChange} label="Período" />
  );

  if (loading && monthData.length === 0) {
    return (
      <>
        <PageHeader title="Dashboard" icon={<LayoutDashboard className="h-6 w-6" />} action={rangePicker} />
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-2xl bg-muted" />
          <div className="h-56 animate-pulse rounded-xl bg-muted" />
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
      </>
    );
  }

  const isRefreshing = loading && monthData.length > 0;

  return (
    <>
      <PageHeader title="Dashboard" icon={<LayoutDashboard className="h-6 w-6" />} action={rangePicker} />
      <ErrorBox message={error} />

      <div className="relative">
      {isRefreshing && <LoadingOverlay label="Atualizando..." />}
      <div
        className={isRefreshing ? 'pointer-events-none transition-opacity duration-150 opacity-60' : 'transition-opacity duration-150'}
      >
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label={`Receitas (${spanLabel})`} value={formatBRL(totals.receipts)} tone="green" />
        <KpiCard label={`Despesas (${spanLabel})`} value={formatBRL(totals.expenses)} tone="red" />
        <KpiCard
          label={`Saldo (${spanLabel})`}
          value={formatBRL(totals.balance)}
          tone={totals.balance < 0 ? 'red' : 'slate'}
        />
        <KpiCard
          label="Taxa de poupança"
          value={savingsRate !== null ? `${savingsRate}%` : '—'}
          tone={savingsRate === null ? 'slate' : savingsRate < 0 ? 'red' : 'green'}
        />
      </div>

      {allFailed ? (
        <div className="rounded-xl border border-border bg-surface p-16 text-center text-subtle-foreground">
          Não foi possível carregar os dados. Verifique sua conexão e tente novamente.
        </div>
      ) : !hasData ? (
        <div className="rounded-xl border border-border bg-surface p-16 text-center text-subtle-foreground">
          Nenhuma transação encontrada no período selecionado.{' '}
          <Link href="/transactions" className="font-medium text-primary hover:underline">
            Adicionar transações
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6 rounded-2xl border border-border bg-surface p-6 shadow-sm">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-foreground">Despesas por categoria</h3>
                <p className="mt-0.5 text-xs text-subtle-foreground">
                  {selectedClass
                    ? `Filtrado por "${selectedClass.name}" · clique num mês para ver as transações`
                    : 'Passe o mouse para ver as 5 maiores · clique num mês para ver as transações'}
                </p>
              </div>
              <div className="w-full sm:w-64">
                <Combobox
                  options={classOptions}
                  value={selectedClassId}
                  onChange={setSelectedClassId}
                  placeholder="Filtrar por categoria..."
                />
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={barData}
                onClick={handleChartClick}
                barCategoryGap="22%"
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                style={{ cursor: 'pointer' }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: axisColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={tickY}
                  tick={{ fontSize: 12, fill: axisColor }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  cursor={{ fill: cursorFill }}
                  content={<Top5Tooltip />}
                />
                {!selectedClass && <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />}
                {selectedClass ? (
                  <Bar
                    key={selectedClass.id}
                    dataKey={selectedClass.name}
                    fill={FILTER_COLOR}
                    radius={[8, 8, 0, 0]}
                    maxBarSize={56}
                  />
                ) : (
                  expenseCategories.map(({ name }, idx) => (
                    <Bar
                      key={name}
                      dataKey={name}
                      stackId="a"
                      fill={COLORS[idx % COLORS.length]}
                      shape={makeStackedBarShape(name, stackOrder)}
                    />
                  ))
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
            <p className="mb-4 text-sm font-medium text-subtle-foreground">
              Receitas × Despesas · clique num mês para ver as transações
            </p>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={lineData} onClick={handleChartClick} style={{ cursor: 'pointer' }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: axisColor }} />
                <YAxis tickFormatter={tickY} tick={{ fontSize: 12, fill: axisColor }} width={48} />
                <Tooltip
                  formatter={(v: unknown) => formatBRL(Number(v))}
                  contentStyle={{
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: '0.5rem',
                    color: 'var(--foreground)',
                  }}
                  labelStyle={{ color: 'var(--subtle-foreground)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted-foreground)' }} />
                <Line
                  type="monotone"
                  dataKey="Receitas"
                  stroke="#22c55e"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Despesas"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted text-subtle-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Mês</th>
                  <th className="px-4 py-3 text-right font-medium">Receitas</th>
                  <th className="px-4 py-3 text-right font-medium">Despesas</th>
                  <th className="px-4 py-3 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...monthData].reverse().map(({ month, summary }) => (
                  <tr key={month} className="hover:bg-muted">
                    <td className="px-4 py-3">
                      <Link
                        href={`/transactions?month=${month}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {formatMonth(month)}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right text-success">
                      {formatBRL(summary?.receipts ?? 0)}
                    </td>
                    <td className="px-4 py-3 text-right text-danger">
                      {formatBRL(summary?.expenses ?? 0)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium ${(summary?.balance ?? 0) < 0 ? 'text-danger' : 'text-foreground'}`}
                    >
                      {formatBRL(summary?.balance ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      </div>
      </div>
    </>
  );
}
