import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';

import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { ProfilePage } from '@/pages/auth/ProfilePage';

import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { ProjectsPage } from '@/pages/projects/ProjectsPage';
import { ProjectFormPage } from '@/pages/projects/ProjectFormPage';
import { ProjectDetailsPage } from '@/pages/projects/ProjectDetailsPage';
import { ProjectComparisonPage } from '@/pages/projects/ProjectComparisonPage';

import { WorkersPage } from '@/pages/workers/WorkersPage';
import { WorkerFormPage } from '@/pages/workers/WorkerFormPage';
import { WorkerProfilePage } from '@/pages/workers/WorkerProfilePage';
import { AttendancePage } from '@/pages/attendance/AttendancePage';

import { MaterialsPage } from '@/pages/materials/MaterialsPage';
import { MaterialFormPage } from '@/pages/materials/MaterialFormPage';
import { MaterialDetailsPage } from '@/pages/materials/MaterialDetailsPage';

import { ProcurementPage } from '@/pages/procurement/ProcurementPage';
import { PurchaseOrderDetailsPage } from '@/pages/procurement/PurchaseOrderDetailsPage';

import { SuppliersPage } from '@/pages/suppliers/SuppliersPage';
import { SupplierFormPage } from '@/pages/suppliers/SupplierFormPage';
import { SupplierDetailsPage } from '@/pages/suppliers/SupplierDetailsPage';

import { ExpensesPage } from '@/pages/expenses/ExpensesPage';
import { ExpenseFormPage } from '@/pages/expenses/ExpenseFormPage';
import { ExpenseDetailsPage } from '@/pages/expenses/ExpenseDetailsPage';

import { TasksPage } from '@/pages/tasks/TasksPage';
import { TaskFormPage } from '@/pages/tasks/TaskFormPage';
import { TaskDetailsPage } from '@/pages/tasks/TaskDetailsPage';

import { SiteMonitoringPage } from '@/pages/monitoring/SiteMonitoringPage';
import { SafetyPage } from '@/pages/safety/SafetyPage';
import { DocumentsPage } from '@/pages/documents/DocumentsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { NotificationsPage } from '@/pages/notifications/NotificationsPage';
import { ActivityHistoryPage } from '@/pages/activity/ActivityHistoryPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { RfiPage } from '@/pages/rfis/RfiPage';
import { SubmittalsPage } from '@/pages/submittals/SubmittalsPage';
import { ChangeOrdersPage } from '@/pages/change-orders/ChangeOrdersPage';
import { PunchListPage } from '@/pages/punch-list/PunchListPage';
import { ClientAccessPage } from '@/pages/client/ClientAccessPage';
import { ClientPortalPage } from '@/pages/client/ClientPortalPage';
import { ClientRegisterPage } from '@/pages/client/ClientRegisterPage';
import { ClientProtectedRoute } from '@/routes/ClientProtectedRoute';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public & Auth Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/client/register" element={<ClientRegisterPage />} />
              <Route element={<ClientProtectedRoute />}>
                <Route path="/client" element={<ClientPortalPage />} />
              </Route>

              {/* Authenticated Application Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/new" element={<ProjectFormPage />} />
                  <Route path="/projects/compare" element={<ProjectComparisonPage />} />
                  <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
                  <Route path="/projects/:projectId/edit" element={<ProjectFormPage />} />

                  <Route path="/workers" element={<WorkersPage />} />
                  <Route path="/workers/new" element={<WorkerFormPage />} />
                  <Route path="/workers/:workerId" element={<WorkerProfilePage />} />
                  <Route path="/workers/:workerId/edit" element={<WorkerFormPage />} />

                  <Route path="/attendance" element={<AttendancePage />} />

                  <Route path="/materials" element={<MaterialsPage />} />
                  <Route path="/materials/new" element={<MaterialFormPage />} />
                  <Route path="/materials/:materialId" element={<MaterialDetailsPage />} />
                  <Route path="/materials/:materialId/edit" element={<MaterialFormPage />} />

                  <Route path="/procurement" element={<ProcurementPage />} />
                  <Route path="/procurement/:poId" element={<PurchaseOrderDetailsPage />} />

                  <Route path="/suppliers" element={<SuppliersPage />} />
                  <Route path="/suppliers/new" element={<SupplierFormPage />} />
                  <Route path="/suppliers/:supplierId" element={<SupplierDetailsPage />} />
                  <Route path="/suppliers/:supplierId/edit" element={<SupplierFormPage />} />

                  <Route path="/expenses" element={<ExpensesPage />} />
                  <Route path="/expenses/new" element={<ExpenseFormPage />} />
                  <Route path="/expenses/:expenseId" element={<ExpenseDetailsPage />} />
                  <Route path="/expenses/:expenseId/edit" element={<ExpenseFormPage />} />

                  <Route path="/tasks" element={<TasksPage />} />
                  <Route path="/tasks/new" element={<TaskFormPage />} />
                  <Route path="/tasks/:taskId" element={<TaskDetailsPage />} />
                  <Route path="/tasks/:taskId/edit" element={<TaskFormPage />} />

                  <Route path="/monitoring" element={<SiteMonitoringPage />} />
                  <Route path="/safety" element={<SafetyPage />} />
                  <Route path="/documents" element={<DocumentsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/activity" element={<ActivityHistoryPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/rfis" element={<RfiPage />} />
                  <Route path="/submittals" element={<SubmittalsPage />} />
                  <Route path="/change-orders" element={<ChangeOrdersPage />} />
                  <Route path="/punch-list" element={<PunchListPage />} />
                  <Route path="/client-access" element={<ClientAccessPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
