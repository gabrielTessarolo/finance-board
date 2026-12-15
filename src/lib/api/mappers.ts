import type {
  CardDto,
  ClassificationRefDto,
  ClassType,
  InstallmentDto,
  InstallmentRefDto,
  ItemClassDto,
  Role,
  TransactionDto,
  TransactionSource,
  UserDto,
} from '@/lib/types';

// Linhas como vêm do banco (snake_case)
export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  created_at: string;
}

export interface ClassRow {
  id: string;
  name: string;
  type: ClassType;
  is_receipt: boolean;
  is_default: boolean;
  user_id: string | null;
  created_at: string;
}

interface ClassJoin {
  id: string;
  name: string;
  type: ClassType;
  is_receipt: boolean;
}

interface CardJoin {
  id: string;
  name: string;
}

export interface TransactionRow {
  id: string;
  description: string;
  classification_id: string;
  value: number;
  transaction_date: string;
  created_at: string;
  custom_data: Record<string, unknown>;
  user_id: string;
  classification?: ClassJoin | null;
}

export interface InstallmentItemRow {
  id: string;
  installment_id: string;
  sequence: number;
  description: string;
  classification_id: string;
  value: number;
  transaction_date: string;
  created_at: string;
  custom_data: Record<string, unknown>;
  user_id: string;
  classification?: ClassJoin | null;
  installment?: {
    id: string;
    description: string;
    installments_count: number;
    card_id: string;
    card?: CardJoin | null;
  } | null;
}

export interface CardRow {
  id: string;
  user_id: string;
  name: string;
  closing_day: number;
  inactivated_at: string | null;
  created_at: string;
}

export interface InstallmentRow {
  id: string;
  user_id: string;
  card_id: string;
  classification_id: string;
  description: string;
  installments_count: number;
  installment_value: number;
  first_installment_date: string;
  cancelled_at: string | null;
  created_at: string;
  card?: CardJoin | null;
  classification?: ClassJoin | null;
}

export const USER_COLUMNS = 'id, name, email, role, created_at';
export const CLASS_COLUMNS = 'id, name, type, is_receipt, is_default, user_id, created_at';
export const TRANSACTION_SELECT =
  'id, description, classification_id, value, transaction_date, created_at, custom_data, user_id, classification:items_classes(id, name, type, is_receipt)';
export const INSTALLMENT_ITEM_SELECT =
  'id, installment_id, sequence, description, classification_id, value, transaction_date, created_at, custom_data, user_id, classification:items_classes(id, name, type, is_receipt), installment:installments(id, description, installments_count, card_id, card:cards(id, name))';
export const CARD_COLUMNS = 'id, user_id, name, closing_day, inactivated_at, created_at';
export const INSTALLMENT_SELECT =
  'id, user_id, card_id, classification_id, description, installments_count, installment_value, first_installment_date, cancelled_at, created_at, card:cards(id, name), classification:items_classes(id, name, type, is_receipt)';

export const toUserDto = (r: UserRow): UserDto => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role,
  createdAt: r.created_at,
});

export const toClassDto = (r: ClassRow): ItemClassDto => ({
  id: r.id,
  name: r.name,
  type: r.type,
  isReceipt: r.is_receipt,
  isDefault: r.is_default,
  userId: r.user_id,
  createdAt: r.created_at,
});

const toClassRef = (c: ClassJoin): ClassificationRefDto => ({
  id: c.id,
  name: c.name,
  type: c.type,
  isReceipt: c.is_receipt,
});

export const toTransactionDto = (r: TransactionRow): TransactionDto => ({
  id: r.id,
  source: 'transaction',
  description: r.description,
  classificationId: r.classification_id,
  classification: r.classification ? toClassRef(r.classification) : null,
  value: Number(r.value),
  transactionDate: r.transaction_date,
  createdAt: r.created_at,
  customData: r.custom_data ?? {},
  userId: r.user_id,
  installment: null,
});

export const toInstallmentItemAsTransactionDto = (r: InstallmentItemRow): TransactionDto => {
  const parent = r.installment ?? null;
  const ref: InstallmentRefDto | null = parent
    ? {
        installmentId: parent.id,
        sequence: r.sequence,
        total: parent.installments_count,
        cardId: parent.card_id,
        cardName: parent.card?.name ?? '',
      }
    : null;
  return {
    id: r.id,
    source: 'installment' as TransactionSource,
    description: r.description,
    classificationId: r.classification_id,
    classification: r.classification ? toClassRef(r.classification) : null,
    value: Number(r.value),
    transactionDate: r.transaction_date,
    createdAt: r.created_at,
    customData: r.custom_data ?? {},
    userId: r.user_id,
    installment: ref,
  };
};

export const toCardDto = (r: CardRow): CardDto => ({
  id: r.id,
  name: r.name,
  closingDay: r.closing_day,
  inactivatedAt: r.inactivated_at,
  createdAt: r.created_at,
});

export const toInstallmentDto = (r: InstallmentRow): InstallmentDto => ({
  id: r.id,
  description: r.description,
  cardId: r.card_id,
  card: r.card ? { id: r.card.id, name: r.card.name } : null,
  classificationId: r.classification_id,
  classification: r.classification ? toClassRef(r.classification) : null,
  installmentsCount: r.installments_count,
  installmentValue: Number(r.installment_value),
  firstInstallmentDate: r.first_installment_date,
  cancelledAt: r.cancelled_at,
  createdAt: r.created_at,
});
