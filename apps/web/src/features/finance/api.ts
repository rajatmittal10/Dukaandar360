import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateExpenseInput, DateRange, ExpenseDTO, FinanceSummary, Paginated } from '@ims/shared';
import { api } from '@/lib/api';

const keys = {
  all: ['finance'] as const,
  summary: (r: DateRange) => ['finance', 'summary', r] as const,
  expenses: (r: DateRange, page: number) => ['finance', 'expenses', r, page] as const,
  categories: ['finance', 'categories'] as const,
};

export const useFinanceSummary = (r: DateRange) =>
  useQuery({
    queryKey: keys.summary(r),
    queryFn: () => api<FinanceSummary>(`/finance/summary?from=${r.from}&to=${r.to}`),
    placeholderData: keepPreviousData,
  });

export const useExpenses = (r: DateRange, page: number) =>
  useQuery({
    queryKey: keys.expenses(r, page),
    queryFn: () => api<Paginated<ExpenseDTO>>(`/finance/expenses?from=${r.from}&to=${r.to}&page=${page}`),
    placeholderData: keepPreviousData,
  });

export const useExpenseCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<string[]>('/finance/expense-categories') });

export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateExpenseInput) => api<ExpenseDTO>('/finance/expenses', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/finance/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
  });
}
