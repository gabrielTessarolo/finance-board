'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { CreditCard } from 'lucide-react';
import type { CardDto } from '@/lib/types';
import { btnLink, btnPrimary, btnSecondary, ErrorBox, Field, inputCls, Modal, PageHeader } from './ui';

type FormState = { card?: CardDto } | null;

function CardForm({ card, onSaved, onClose }: { card?: CardDto; onSaved: () => void; onClose: () => void }) {
  const [name, setName] = useState(card?.name ?? '');
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const day = Number(closingDay);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      setError('Dia de fechamento deve estar entre 1 e 31.');
      return;
    }
    setSaving(true);
    try {
      const payload = { name, closingDay: day };
      if (card) await api(`/cards/${card.id}`, { method: 'PATCH', json: payload });
      else await api('/cards', { method: 'POST', json: payload });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
      setSaving(false);
    }
  }

  return (
    <Modal title={card ? 'Editar cartão' : 'Novo cartão'} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Nome">
          <input
            required
            autoFocus
            maxLength={60}
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Dia de fechamento">
          <input
            required
            type="number"
            min={1}
            max={31}
            className={inputCls}
            value={closingDay}
            onChange={(e) => setClosingDay(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CardsManager() {
  const [cards, setCards] = useState<CardDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<{ data: CardDto[] }>('/cards')
      .then((r) => {
        if (cancelled) return;
        setCards(r.data);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function toggleActive(c: CardDto) {
    const action = c.inactivatedAt ? 'reativar' : 'inativar';
    if (!window.confirm(`Deseja ${action} o cartão "${c.name}"?`)) return;
    try {
      await api(`/cards/${c.id}`, { method: 'PATCH', json: { inactivated: !c.inactivatedAt } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : `Erro ao ${action}.`);
    }
  }

  const active = cards.filter((c) => !c.inactivatedAt);
  const inactive = cards.filter((c) => c.inactivatedAt);

  return (
    <>
      <PageHeader
        title="Meus Cartões"
        icon={<CreditCard className="h-6 w-6" />}
        action={
          <button className={btnPrimary} onClick={() => setForm({})}>
            + Novo cartão
          </button>
        }
      />
      <ErrorBox message={error} />
      {loading && <p className="text-subtle-foreground">Carregando…</p>}

      {!loading && (
        <div className="mt-4 space-y-6">
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-subtle-foreground">Ativos</h2>
            {active.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-6 text-center text-sm text-subtle-foreground">
                Nenhum cartão ativo.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
                {active.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <div className="font-medium text-foreground">{c.name}</div>
                      <div className="text-xs text-subtle-foreground">Fechamento dia {c.closingDay}</div>
                    </div>
                    <div className="whitespace-nowrap">
                      <button className={btnLink} onClick={() => setForm({ card: c })}>
                        Editar
                      </button>
                      <span className="mx-2 text-border-strong">|</span>
                      <button className={btnLink} onClick={() => toggleActive(c)}>
                        Inativar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {inactive.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-subtle-foreground">Inativos</h2>
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
                {inactive.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <div className="font-medium text-subtle-foreground line-through">{c.name}</div>
                      <div className="text-xs text-subtle-foreground">Fechamento dia {c.closingDay}</div>
                    </div>
                    <div className="whitespace-nowrap">
                      <button className={btnLink} onClick={() => setForm({ card: c })}>
                        Editar
                      </button>
                      <span className="mx-2 text-border-strong">|</span>
                      <button className={btnLink} onClick={() => toggleActive(c)}>
                        Reativar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {form && (
        <CardForm
          card={form.card}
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
