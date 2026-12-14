import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { GuestOnly, RequireAuth } from '@/features/auth/guards';
import { AppLayout } from '@/components/AppLayout';
import { RouteError } from '@/components/RouteError';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { ProductDetailPage } from '@/pages/ProductDetailPage';
import { PurchasesPage } from '@/pages/PurchasesPage';
import { NewPurchasePage } from '@/pages/NewPurchasePage';
import { PurchaseDetailPage } from '@/pages/PurchaseDetailPage';
import { SuppliersPage } from '@/pages/SuppliersPage';
import { SupplierDetailPage } from '@/pages/SupplierDetailPage';
import { BillingPage } from '@/pages/BillingPage';
import { SalesPage } from '@/pages/SalesPage';
import { InvoicePage } from '@/pages/InvoicePage';
import { CustomersPage } from '@/pages/CustomersPage';
import { CustomerDetailPage } from '@/pages/CustomerDetailPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { FinancePage } from '@/pages/FinancePage';
import { StaffAttendancePage } from '@/pages/StaffAttendancePage';
import { StaffSalaryPage } from '@/pages/StaffSalaryPage';
import { StaffDetailPage } from '@/pages/StaffDetailPage';

const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    errorElement: <RouteError />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/billing', element: <BillingPage /> },
          { path: '/sales', element: <SalesPage /> },
          { path: '/sales/:id', element: <InvoicePage /> },
          { path: '/inventory', element: <InventoryPage /> },
          { path: '/inventory/:id', element: <ProductDetailPage /> },
          { path: '/purchases', element: <PurchasesPage /> },
          { path: '/purchases/new', element: <NewPurchasePage /> },
          { path: '/purchases/:id', element: <PurchaseDetailPage /> },
          { path: '/suppliers', element: <SuppliersPage /> },
          { path: '/suppliers/:id', element: <SupplierDetailPage /> },
          { path: '/customers', element: <CustomersPage /> },
          { path: '/customers/:id', element: <CustomerDetailPage /> },
          { path: '/finance', element: <FinancePage /> },
          { path: '/staff', element: <StaffAttendancePage /> },
          { path: '/staff/salary', element: <StaffSalaryPage /> },
          { path: '/staff/:id', element: <StaffDetailPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
