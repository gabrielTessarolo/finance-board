'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { formatBRL, formatDate } from '@/lib/format';
import type { CardDto, InstallmentDto, ItemClassDto } from '@/lib/types';
import { CalendarClock } from 'lucide-react';
import { InstallmentForm } from './installment-form';
import { btnLink, btnLinkDanger, btnPrimary, ErrorBox, PageHeader } from './ui';

type FormState = { installment?: InstallmentDto } | null;

export function InstallmentsManager() {
  const [installments, setInstallments] = useState<InstallmentDto[]>([]);
  const [classes, setClasses] = useState<ItemClassDto[]>([]);
  const [cards, setCards] = useState<CardDto[]>([]);
  const [showCancelled, setShowCancelled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<{ data: InstallmentDto[] }>(`/installments${showCancelled ? '?includeCancelled=true' : ''}`),
      api<{ data: ItemClassDto[] }>('/classes'),
      api<{ data: CardDto[] }>('/cards'),
    ])
      .then(([i, cl, c]) => {
        if (cancelled) return;
        setInstallments(i.data);
        setClasses(cl.data);
        setCards(c.data);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reloadKey, showCancelled]);

  async function cancel(it: InstallmentDto) {
    if (
      !window.confirm(
        `Cancelar o parcelamento "${it.description}"? As parcelas futuras serão apagadas e as passadas permanecem.`,
      )
    )
      return;
    try {
      await api(`/installments/${it.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao cancelar.');
    }
  }

  const activeCards = cards.filter((c) => !c.inactivatedAt);
  const canCreate = classes.length > 0 && activeCards.length > 0;

  return (
    <>
      <PageHeader
        title="Parcelamentos"
        icon={<CalendarClock className="h-6 w-6" />}
        action={
          <button className={btnPrimary} onClick={() => setForm({})} disabled={!canCreate}>
            + Novo parcelamento
          </button>
        }
      />

      {!canCreate && !loading && (
        <p className="mb-4 rounded-lg border border-warning-soft bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          Para criar um parcelamento você precisa de ao menos um cartão ativo e uma classe de despesa.
        </p>
      )}

      <div className="mb-4 flex items-center gap-2 text-sm">
        <label className="flex items-center gap-2 text-foreground">
          <input
            type="checkbox"
            checked={showCancelled}
            onChange={(e) => {
              setLoading(true);
              setShowCancelled(e.target.checked);
            }}
          />
          Mostrar cancelados
        </label>
      </div>

      <ErrorBox message={error} />

      <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-subtle-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Descrição</th>
              <th className="px-4 py-3 font-medium">Cartão</th>
              <th className="px-4 py-3 font-medium">Classe</th>
              <th className="px-4 py-3 text-right font-medium">Parcelas</th>
              <th className="px-4 py-3 text-right font-medium">Valor</th>
              <th className="px-4 py-3 font-medium">1ª parcela</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {installments.map((it) => {
              const cancelled = it.cancelledAt !== null;
              const pending = it.pendingCount ?? 0;
              return (
                <tr key={it.id} className={`hover:bg-muted ${cancelled ? 'text-subtle-foreground' : 'text-foreground'}`}>
                  <td className="px-4 py-3">
                    <div className={cancelled ? 'line-through' : ''}>{it.description}</div>
                    {cancelled && <div className="text-xs">Cancelado</div>}
                  </td>
                  <td className="px-4 py-3">{it.card?.name ?? '—'}</td>
                  <td className="px-4 py-3">{it.classification?.name ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {pending > 0 ? (
                      <span>
                        {pending} / {it.installmentsCount} futuras
                      </span>
                    ) : (
                      <span>{it.installmentsCount} total</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">{formatBRL(it.installmentValue)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatDate(it.firstInstallmentDate)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {!cancelled && (
                      <>
                        <button className={btnLink} onClick={() => setForm({ installment: it })}>
                          Editar
                        </button>
                        <span className="mx-2 text-border-strong">|</span>
                        <button className={btnLinkDanger} onClick={() => cancel(it)}>
                          Cancelar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {!loading && installments.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-subtle-foreground">
                  Nenhum parcelamento.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-subtle-foreground">
                  Carregando…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {form && (
        <InstallmentForm
          classes={classes}
          cards={cards}
          installment={form.installment}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            load();
          }}
        />
      )}
    </>
  );
}
