import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreatePurchaseInput,
  CreateSupplierInput,
  Paginated,
  PurchaseDetailDTO,
  PurchaseListItemDTO,
  PurchaseReturnDTO,
  PurchaseReturnInput,
  UpdatePurchaseInput,
  SupplierDetailDTO,
  SupplierDTO,
  SupplierPaymentInput,
} from '@ims/shared';
import { api } from '@/lib/api';

export const purchaseKeys = {
  all: ['purchases'] as const,
  list: (page: number) => ['purchases', 'list', page] as const,
  detail: (id: string) => ['purchases', 'detail', id] as const,
};
export const supplierKeys = {
  all: ['suppliers'] as const,
  detail: (id: string) => ['suppliers', 'detail', id] as const,
};

export const usePurchases = (page: number) =>
  useQuery({
    queryKey: purchaseKeys.list(page),
    queryFn: () => api<Paginated<PurchaseListItemDTO>>(`/purchases?page=${page}`),
    placeholderData: keepPreviousData,
  });

export const usePurchase = (id: string) =>
  useQuery({ queryKey: purchaseKeys.detail(id), queryFn: () => api<PurchaseDetailDTO>(`/purchases/${id}`) });

export const useSuppliers = () => useQuery({ queryKey: supplierKeys.all, queryFn: () => api<SupplierDTO[]>('/suppliers') });

export const useSupplier = (id: string) =>
  useQuery({ queryKey: supplierKeys.detail(id), queryFn: () => api<SupplierDetailDTO>(`/suppliers/${id}`) });

export function useCreatePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePurchaseInput) => api<{ id: string }>('/purchases', { method: 'POST', body }),
    // A purchase changes stock, cost prices, categories (new ones) and supplier dues.
    onSuccess: () => {
      for (const key of [purchaseKeys.all, supplierKeys.all, ['products'], ['categories']]) {
        void qc.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export function useSaveSupplier(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSupplierInput) =>
      id
        ? api<SupplierDTO>(`/suppliers/${id}`, { method: 'PATCH', body })
        : api<SupplierDTO>('/suppliers', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: supplierKeys.all }),
  });
}

export function useRecordSupplierPayment(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SupplierPaymentInput) =>
      api<{ id: string }>(`/suppliers/${supplierId}/payments`, { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: supplierKeys.all }),
  });
}

// Fixing a saved purchase changes stock, cost prices, supplier dues and the finance
// report, so every cached screen is refreshed afterwards.
function useFixMutation<TBody, TResult>(fn: (body: TBody) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries() });
}

export const useUpdatePurchase = (id: string) =>
  useFixMutation((body: UpdatePurchaseInput) => api<{ id: string }>(`/purchases/${id}`, { method: 'PUT', body }));

export const useCancelPurchase = (id: string) =>
  useFixMutation((_: void) => api<{ id: string }>(`/purchases/${id}/cancel`, { method: 'POST' }));

export const useReturnPurchase = (id: string) =>
  useFixMutation((body: PurchaseReturnInput) => api<PurchaseReturnDTO>(`/purchases/${id}/returns`, { method: 'POST', body }));
