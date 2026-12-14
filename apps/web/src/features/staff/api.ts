import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdvanceInput,
  AttendanceDTO,
  AttendanceInput,
  DayAttendanceRow,
  EmployeeDetailDTO,
  EmployeeDTO,
  EmployeeInput,
  PaySalaryInput,
  SalarySummary,
  StaffLoginDTO,
  StaffLoginInput,
} from '@ims/shared';
import { api } from '@/lib/api';
import { dateLocale } from '@/i18n';

const keys = {
  all: ['staff'] as const,
  day: (date: string) => ['staff', 'day', date] as const,
  salary: (month: string) => ['staff', 'salary', month] as const,
  detail: (id: string, month: string) => ['staff', 'detail', id, month] as const,
};

export const useDayAttendance = (date: string) =>
  useQuery({
    queryKey: keys.day(date),
    queryFn: () => api<DayAttendanceRow[]>(`/staff/attendance?date=${date}`),
    placeholderData: keepPreviousData,
  });

export const useSalaryList = (month: string) =>
  useQuery({
    queryKey: keys.salary(month),
    queryFn: () => api<{ employee: EmployeeDTO; salary: SalarySummary }[]>(`/staff/salary?month=${month}`),
    placeholderData: keepPreviousData,
  });

export const useEmployee = (id: string, month: string) =>
  useQuery({
    queryKey: keys.detail(id, month),
    queryFn: () => api<EmployeeDetailDTO>(`/staff/${id}?month=${month}`),
    placeholderData: keepPreviousData,
  });

/** Every staff change can move attendance, salary and Finance numbers: refresh them all. */
function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.all });
    void qc.invalidateQueries({ queryKey: ['finance'] });
  };
}

export function useSaveEmployee(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Partial<EmployeeInput> & { isActive?: boolean }) =>
      id ? api<EmployeeDTO>(`/staff/${id}`, { method: 'PATCH', body }) : api<EmployeeDTO>('/staff', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useMarkAttendance() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ employeeId, ...body }: AttendanceInput & { employeeId: string }) =>
      api<AttendanceDTO>(`/staff/${employeeId}/attendance`, { method: 'PUT', body }),
    onSuccess: invalidate,
  });
}

export function useGiveAdvance(employeeId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: AdvanceInput) => api<{ id: string }>(`/staff/${employeeId}/advances`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useDeleteAdvance() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<void>(`/staff/advances/${id}`, { method: 'DELETE' }), onSuccess: invalidate });
}

export function usePaySalary() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ employeeId, ...body }: PaySalaryInput & { employeeId: string }) =>
      api<{ id: string; net: number }>(`/staff/${employeeId}/salary`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUndoSalary() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<void>(`/staff/salary-payments/${id}`, { method: 'DELETE' }), onSuccess: invalidate });
}

// ── App login for a staff member ──

export function useCreateLogin(employeeId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: StaffLoginInput) => api<StaffLoginDTO>(`/staff/${employeeId}/login`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useResetLoginPassword(employeeId: string) {
  return useMutation({
    mutationFn: (password: string) => api<void>(`/staff/${employeeId}/login/password`, { method: 'PUT', body: { password } }),
  });
}

export function useSetLoginActive(employeeId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (isActive: boolean) => api<StaffLoginDTO>(`/staff/${employeeId}/login`, { method: 'PATCH', body: { isActive } }),
    onSuccess: invalidate,
  });
}

// ── small date helpers (user's own calendar) ──
const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isoMonth = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const shiftDay = (iso: string, by: number) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return isoDay(new Date(y, m - 1, d + by));
};
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return isoMonth(new Date(y, m - 1 + by, 1));
};
export const nowHHMM = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
};
export const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(dateLocale(), opts);
};
/** 0 = Sunday … 6 = Saturday, in the chosen language. (1 Jan 2023 was a Sunday.) */
export const weekdayName = (i: number, style: 'long' | 'narrow' = 'long') =>
  new Date(2023, 0, 1 + i).toLocaleDateString(dateLocale(), { weekday: style });
