import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoryDTO,
  CreateProductInput,
  InventorySummary,
  Paginated,
  ProductDetailDTO,
  ProductDTO,
  StockAdjustmentInput,
  UpdateProductInput,
} from '@ims/shared';
import { api } from '@/lib/api';

// Query keys are arrays. Everything product-related starts with 'products',
// so invalidating ['products'] refreshes lists, details and the summary at once.
export const keys = {
  products: ['products'] as const,
  list: (p: ProductListParams) => ['products', 'list', p] as const,
  detail: (id: string) => ['products', 'detail', id] as const,
  summary: ['products', 'summary'] as const,
  categories: ['categories'] as const,
};

export interface ProductListParams {
  search: string;
  categoryId: string;
  lowStock: boolean;
  page: number;
}

export function useProducts(p: ProductListParams) {
  const qs = new URLSearchParams({ page: String(p.page) });
  if (p.search) qs.set('search', p.search);
  if (p.categoryId) qs.set('categoryId', p.categoryId);
  if (p.lowStock) qs.set('lowStock', 'true');
  return useQuery({
    queryKey: keys.list(p),
    queryFn: () => api<Paginated<ProductDTO>>(`/products?${qs}`),
    placeholderData: keepPreviousData, // keep showing old rows while the next page loads
  });
}

export const useInventorySummary = () =>
  useQuery({ queryKey: keys.summary, queryFn: () => api<InventorySummary>('/products/summary') });

export const useProduct = (id: string) =>
  useQuery({ queryKey: keys.detail(id), queryFn: () => api<ProductDetailDTO>(`/products/${id}`) });

export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<CategoryDTO[]>('/categories') });

function useInvalidateInventory() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.products });
    void qc.invalidateQueries({ queryKey: keys.categories });
  };
}

export function useCreateProduct() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: (body: CreateProductInput) => api<ProductDTO>('/products', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUpdateProduct(id: string) {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: (body: UpdateProductInput) => api<ProductDTO>(`/products/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useArchiveProduct() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useAdjustStock(id: string) {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: (body: StockAdjustmentInput) =>
      api<{ currentStock: number }>(`/products/${id}/adjust`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}
