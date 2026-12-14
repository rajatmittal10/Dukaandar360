import type { Unit } from './schemas/inventory';

export type Role = 'OWNER' | 'STAFF';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthShop {
  id: string;
  name: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
  shop: AuthShop;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ── Inventory ──
// DTO = "data transfer object": the exact shape the API sends.
// Money in paise, quantities as plain numbers.

export interface CategoryDTO {
  id: string;
  name: string;
  productCount: number;
}

export interface ProductDTO {
  id: string;
  name: string;
  category: { id: string; name: string } | null;
  unit: Unit;
  salePrice: number;
  costPrice: number;
  mrp: number | null;
  gstRate: number;
  hsnCode: string | null;
  barcode: string | null;
  sku: string | null;
  reorderLevel: number;
  currentStock: number;
  isLowStock: boolean;
  updatedAt: string;
}

export type MovementType =
  | 'OPENING'
  | 'PURCHASE_IN'
  | 'SALE_OUT'
  | 'SALE_RETURN'
  | 'PURCHASE_RETURN'
  | 'DAMAGE'
  | 'ADJUSTMENT';

export interface MovementDTO {
  id: string;
  type: MovementType;
  quantity: number; // + in, - out
  unitCost: number | null;
  note: string | null;
  refType: string | null;
  refId: string | null;
  createdAt: string;
}

export interface ProductDetailDTO {
  product: ProductDTO;
  movements: MovementDTO[];
}

export interface InventorySummary {
  totalProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockValue: number; // paise, at cost price
}

// ── Suppliers & purchases ──

export interface SupplierDTO {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  balance: number; // paise we owe them
  purchaseCount: number;
  lastPurchaseAt: string | null;
}

export interface SupplierPaymentDTO {
  id: string;
  amount: number;
  mode: string;
  date: string;
  note: string | null;
  purchaseId: string | null;
}

export interface PurchaseListItemDTO {
  id: string;
  billNumber: string | null;
  billDate: string;
  supplier: { id: string; name: string } | null;
  itemCount: number;
  total: number;
  paidAmount: number;
  source: 'MANUAL' | 'SCAN';
  hasPhoto: boolean;
  status: 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
  /** Paise credited back by returns to the supplier. */
  returnedTotal: number;
}

export interface PurchaseItemDTO {
  id: string;
  productId: string | null;
  name: string;
  quantity: number;
  unit: string;
  unitCost: number;
  gstRate: number;
  lineTotal: number;
  /** Already sent back to the supplier. */
  returnedQty: number;
}

export interface PurchaseReturnDTO {
  id: string;
  purchaseId: string;
  date: string;
  total: number;
  note: string | null;
  items: { name: string; quantity: number; unit: string; lineTotal: number }[];
}

export interface PurchaseDetailDTO extends PurchaseListItemDTO {
  subtotal: number;
  taxTotal: number;
  adjustment: number;
  items: PurchaseItemDTO[];
  returns: PurchaseReturnDTO[];
  createdAt: string;
  cancelledAt: string | null;
}

export interface SupplierDetailDTO {
  supplier: SupplierDTO;
  purchases: PurchaseListItemDTO[];
  payments: SupplierPaymentDTO[];
  returns: PurchaseReturnDTO[];
}

// ── Sales, customers, shop ──

export type InvoiceStatus = 'PAID' | 'PARTIAL' | 'UNPAID' | 'CANCELLED';

export interface ShopSettingsDTO {
  id: string;
  name: string;
  businessType: string;
  address: string | null;
  phone: string | null;
  gstin: string | null;
  state: string | null;
  upiId: string | null;
}

export interface InvoiceListItemDTO {
  id: string;
  invoiceNumber: string;
  date: string;
  customer: { id: string; name: string; phone: string | null } | null;
  customerName: string | null; // walk-in name typed on the bill
  itemCount: number;
  total: number;
  paidAmount: number;
  paymentMode: string;
  status: InvoiceStatus;
}

export interface InvoiceItemDTO {
  id: string;
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  discount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface InvoiceDTO extends InvoiceListItemDTO {
  subtotal: number;
  discount: number;
  taxTotal: number;
  roundOff: number;
  items: InvoiceItemDTO[];
  cancelledAt: string | null;
  createdAt: string;
  shop: ShopSettingsDTO;
}

export interface CustomerDTO {
  id: string;
  name: string;
  phone: string | null;
  balance: number; // paise the customer owes
  invoiceCount: number;
  lastInvoiceAt: string | null;
}

export interface CustomerPaymentDTO {
  id: string;
  amount: number;
  mode: string;
  date: string;
  note: string | null;
  invoiceId: string | null;
}

export interface CustomerDetailDTO {
  customer: CustomerDTO;
  invoices: InvoiceListItemDTO[];
  payments: CustomerPaymentDTO[];
}

export interface SalesSummary {
  todaySales: number;
  todayBills: number;
  todayProfit: number; // sale value before GST minus cost of goods sold
  customerDues: number;
}

// ── Finance ──

export interface ExpenseDTO {
  id: string;
  category: string;
  amount: number;
  date: string;
  paymentMode: string;
  note: string | null;
  /** Set when created by another module (e.g. "payroll"); such expenses are managed there. */
  refType: string | null;
}

export interface FinanceSummary {
  range: { from: string; to: string };
  sales: {
    bills: number;
    gross: number; // what customers were billed, GST included
    discount: number;
    gst: number; // GST collected (belongs to the government)
    net: number; // gross - gst: the shop's real sales income
  };
  costOfGoods: number; // what the sold items cost the shop
  grossProfit: number; // net sales - cost of goods
  expenses: { total: number; byCategory: { category: string; amount: number }[] };
  netProfit: number; // gross profit - expenses
  purchases: { bills: number; total: number; gst: number };
  gst: { collected: number; paidOnPurchases: number; net: number };
  /** Actual money that moved, by payment mode (cash, UPI, card, bank). */
  money: {
    in: Record<string, number>;
    out: Record<string, number>;
    totalIn: number;
    totalOut: number;
  };
}

// ── Staff ──

export interface EmployeeDTO {
  id: string;
  name: string;
  phone: string | null;
  jobTitle: string | null;
  monthlySalary: number;
  dailyHours: number;
  weeklyOff: number | null;
  joinedOn: string; // "2026-12-01"
  isActive: boolean;
}

export interface AttendanceDTO {
  date: string; // "2026-12-04"
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT';
  checkIn: string | null; // "09:05" India time
  checkOut: string | null;
  hours: number | null; // worked hours, when both times are set
  note: string | null;
}

/** One worker on the attendance screen for a given day. */
export interface DayAttendanceRow {
  employee: EmployeeDTO;
  attendance: AttendanceDTO | null; // null = not marked yet
  isWeeklyOff: boolean;
}

/** Salary for one worker for one month: worked out live, or frozen once paid. */
export interface SalarySummary {
  employeeId: string;
  month: string;
  monthlySalary: number;
  daysInMonth: number;
  eligibleDays: number; // days in the month they were employed
  presentDays: number;
  halfDays: number;
  absentDays: number; // absent + half days as halves, weekly offs excluded
  weeklyOffDays: number;
  notMarkedDays: number; // counted as present, shown so the owner can check
  fullHourDays: number;
  totalHours: number;
  gross: number;
  advances: number; // advances to deduct (or deducted, if paid)
  net: number;
  paid: { id: string; paidAt: string; mode: string; netPaid: number } | null;
}

export interface AdvanceDTO {
  id: string;
  amount: number;
  date: string;
  mode: string;
  note: string | null;
  deducted: boolean;
}

/** One item line read from a supplier's bill photo. Everything may be wrong: the user checks it. */
export interface ScannedLineDTO {
  text: string; // the line exactly as it was read, to compare with the photo
  name: string;
  quantity: number | null;
  unitCost: number | null; // paise per unit, before GST
  gstRate: number | null; // basis points (1800 = 18%), only if it is one of GST_RATES
  product: ProductDTO | null; // an existing item with a similar name
}

/** What the bill scanner read from a photo. Fills the New purchase form; nothing is saved by scanning. */
export interface BillScanDTO {
  supplierName: string | null;
  supplier: { id: string; name: string } | null; // an existing supplier with a similar name
  billNumber: string | null;
  billDate: string | null; // YYYY-MM-DD
  total: number | null; // paise, the bill total as printed, to compare with the form
  lines: ScannedLineDTO[];
  text: string; // all the text that was read
  confidence: number; // Tesseract's own 0-100 score for the whole photo
}

/** A staff member's login to the app. Staff can bill, sell and add stock, but never see profit, Money or Staff. */
export interface StaffLoginDTO {
  email: string;
  isActive: boolean; // false = turned off by the owner, or the person has left
  createdAt: string;
}

export interface EmployeeDetailDTO {
  employee: EmployeeDTO;
  login: StaffLoginDTO | null; // null = no app login yet
  month: string;
  days: (AttendanceDTO & { isWeeklyOff: boolean })[]; // marked days in the month
  salary: SalarySummary;
  advances: AdvanceDTO[];
  payments: { id: string; month: string; netPaid: number; paidAt: string; mode: string }[];
}
