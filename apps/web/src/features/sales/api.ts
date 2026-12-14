import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateCustomerInput,
  CreateInvoiceInput,
  CustomerDetailDTO,
  CustomerDTO,
  CustomerPaymentInput,
  InvoiceDTO,
  InvoiceListItemDTO,
  Paginated,
  SalesSummary,
  ShopSettingsDTO,
  ShopSettingsInput,
} from '@ims/shared';
import { api } from '@/lib/api';

export const salesKeys = {
  invoices: ['invoices'] as const,
  list: (p: { search: string; status: string; page: number }) => ['invoices', 'list', p] as const,
  invoice: (id: string) => ['invoices', 'detail', id] as const,
  summary: ['invoices', 'summary'] as const,
  customers: ['customers'] as const,
  customerList: (search: string, dues: boolean) => ['customers', 'list', search, dues] as const,
  customer: (id: string) => ['customers', 'detail', id] as const,
  shop: ['shop'] as const,
};

// ── Invoices ──
export function useInvoices(p: { search: string; status: string; page: number }) {
  const qs = new URLSearchParams({ page: String(p.page) });
  if (p.search) qs.set('search', p.search);
  if (p.status) qs.set('status', p.status);
  return useQuery({
    queryKey: salesKeys.list(p),
    queryFn: () => api<Paginated<InvoiceListItemDTO>>(`/invoices?${qs}`),
    placeholderData: keepPreviousData,
  });
}

export const useInvoice = (id: string) =>
  useQuery({ queryKey: salesKeys.invoice(id), queryFn: () => api<InvoiceDTO>(`/invoices/${id}`) });

export const useSalesSummary = () =>
  useQuery({ queryKey: salesKeys.summary, queryFn: () => api<SalesSummary>('/invoices/summary') });

/** A sale touches bills, stock, customers' udhaar and the dashboard. Refresh all of it. */
function useInvalidateAfterSale() {
  const qc = useQueryClient();
  return () => {
    for (const key of [salesKeys.invoices, salesKeys.customers, ['products']]) void qc.invalidateQueries({ queryKey: key });
  };
}

export function useCreateInvoice() {
  const invalidate = useInvalidateAfterSale();
  return useMutation({
    mutationFn: (body: CreateInvoiceInput) =>
      api<{ id: string; invoiceNumber: string }>('/invoices', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useCancelInvoice() {
  const invalidate = useInvalidateAfterSale();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/invoices/${id}/cancel`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

// ── Customers ──
export function useCustomers(search = '', dues = false, enabled = true) {
  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (dues) qs.set('dues', 'true');
  return useQuery({
    queryKey: salesKeys.customerList(search, dues),
    queryFn: () => api<CustomerDTO[]>(`/customers?${qs}`),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export const useCustomer = (id: string) =>
  useQuery({ queryKey: salesKeys.customer(id), queryFn: () => api<CustomerDetailDTO>(`/customers/${id}`) });

export function useSaveCustomer(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCustomerInput) =>
      id
        ? api<CustomerDTO>(`/customers/${id}`, { method: 'PATCH', body })
        : api<CustomerDTO>('/customers', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: salesKeys.customers }),
  });
}

export function useRecordCustomerPayment(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CustomerPaymentInput) =>
      api<{ id: string }>(`/customers/${customerId}/payments`, { method: 'POST', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: salesKeys.customers });
      void qc.invalidateQueries({ queryKey: salesKeys.summary });
    },
  });
}

// ── Shop settings ──
export const useShop = () =>
  useQuery({ queryKey: salesKeys.shop, queryFn: () => api<ShopSettingsDTO>('/shop'), staleTime: 5 * 60_000 });

export function useUpdateShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopSettingsInput) => api<ShopSettingsDTO>('/shop', { method: 'PATCH', body }),
    onSuccess: (shop) => qc.setQueryData(salesKeys.shop, shop),
  });
}
