export type EntryType = 'INCOME' | 'EXPENSE';

export interface BudgetEntry {
  id: number;
  type: EntryType;
  description: string;
  category: string;
  amount: number;
  date: string;
}

export interface BudgetSummary {
  income: number;
  expenses: number;
  balance: number;
  count: number;
  categories: {category: string; amount: number}[];
}

export function localDate(): string {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}
