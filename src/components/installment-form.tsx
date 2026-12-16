'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';
import { CLASS_TYPE_LABELS, todayISO } from '@/lib/format';
import { CLASS_TYPES, type CardDto, type InstallmentDto, type ItemClassDto } from '@/lib/types';
import { btnPrimary, btnSecondary, ErrorBox, Field, inputCls, Modal } from './ui';

interface Props {
  classes: ItemClassDto[];
  cards: CardDto[];
  installment?: InstallmentDto;
  onSaved: () => void;
  onClose: () => void;
}

const EXPENSE_TYPES = CLASS_TYPES.filter((t) => t !== 'RECEITA' && t !== 'TRANSFERENCIA_INTERNA');

export function InstallmentForm({ classes, cards, installment, onSaved, onClose }: Props) {
  const expenseClasses = classes.filter((c) => !c.isReceipt && c.type !== 'TRANSFERENCIA_INTERNA');
  const activeCards = cards.filter((c) => !c.inactivatedAt);

  const [description, setDescription] = useState(installment?.description ?? '');
  const [cardId, setCardId] = useState(installment?.cardId ?? '');
  const [classificationId, setClassificationId] = useState(installment?.classificationId ?? '');
  const [installmentsCount, setInstallmentsCount] = useState(
    installment ? String(installment.installmentsCount) : '',
  );
  const [installmentValue, setInstallmentValue] = useState(
    installment ? String(installment.installmentValue) : '',
  );
  const [firstDate, setFirstDate] = useState(installment?.firstInstallmentDate ?? todayISO());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const count = Number(installmentsCount);
    const value = Number(installmentValue.replace(',', '.'));
    if (!Number.isInteger(count) || count < 1) {
      setError('Quantidade de parcelas inválida.');
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      setError('Valor da parcela deve ser maior que zero.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        description,
        cardId,
        classificationId,
        installmentsCount: count,
        installmentValue: value,
        firstInstallmentDate: firstDate,
      };
      if (installment) await api(`/installments/${installment.id}`, { method: 'PATCH', json: payload });
      else await api('/installments', { method: 'POST', json: payload });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
      setSaving(false);
    }
  }

  return (
    <Modal title={installment ? 'Editar parcelamento' : 'Novo parcelamento'} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <ErrorBox message={error} />
        {installment && (
          <p className="rounded-lg border border-warning-soft bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
            Alterações aplicam-se apenas às parcelas <b>futuras</b> (data posterior a hoje), mesmo que já
            tenham sido editadas individualmente.
          </p>
        )}
        <Field label="Descrição">
          <input
            required
            autoFocus
            maxLength={255}
            className={inputCls}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="Cartão">
          <select required className={inputCls} value={cardId} onChange={(e) => setCardId(e.target.value)}>
            <option value="" disabled>
              Selecione…
            </option>
            {activeCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            {installment && !activeCards.some((c) => c.id === installment.cardId) && installment.card && (
              <option value={installment.cardId}>{installment.card.name} (inativo)</option>
            )}
          </select>
        </Field>
        <Field label="Classificação">
          <select
            required
            className={inputCls}
            value={classificationId}
            onChange={(e) => setClassificationId(e.target.value)}
          >
            <option value="" disabled>
              Selecione…
            </option>
            {EXPENSE_TYPES.map((type) => {
              const group = expenseClasses.filter((c) => c.type === type);
              if (group.length === 0) return null;
              return (
                <optgroup key={type} label={CLASS_TYPE_LABELS[type]}>
                  {group.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Qtd. de parcelas">
            <input
              required
              type="number"
              min={1}
              max={360}
              className={inputCls}
              value={installmentsCount}
              onChange={(e) => setInstallmentsCount(e.target.value)}
            />
          </Field>
          <Field label="Valor da parcela (R$)">
            <input
              required
              inputMode="decimal"
              placeholder="0,00"
              className={inputCls}
              value={installmentValue}
              onChange={(e) => setInstallmentValue(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Data da primeira parcela">
          <input
            required
            type="date"
            className={inputCls}
            value={firstDate}
            onChange={(e) => setFirstDate(e.target.value)}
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
