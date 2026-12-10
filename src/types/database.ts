export type UserRole = 'admin' | 'project_manager' | 'site_engineer' | 'supervisor';

export type ProjectStatus =
  | 'Planning'
  | 'Not Started'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Delayed';

export type WorkerJobRole =
  | 'Project Manager'
  | 'Site Engineer'
  | 'Supervisor'
  | 'Electrician'
  | 'Plumber'
  | 'Mason'
  | 'Carpenter'
  | 'Painter'
  | 'General Labour';

export type EmploymentStatus = 'Active' | 'Inactive' | 'On Leave';
export type AttendanceStatus = 'Present' | 'Absent' | 'Half Day';

export type MaterialCategory =
  | 'Cement'
  | 'Steel'
  | 'Sand'
  | 'Bricks'
  | 'Gravel'
  | 'Concrete'
  | 'Tiles'
  | 'Paint'
  | 'Pipes'
  | 'Electrical Materials';

export type MaterialTransactionType =
  | 'Purchase Receipt'
  | 'Consumption'
  | 'Transfer Out'
  | 'Transfer In'
  | 'Adjustment'
  | 'Return';

export type PurchaseStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Ordered'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export type PaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';

export type ExpenseCategory =
  | 'Labour'
  | 'Materials'
  | 'Equipment'
  | 'Transportation'
  | 'Contractor Payments'
  | 'Electricity'
  | 'Maintenance'
  | 'Miscellaneous';

export type PaymentMethod = 'Bank Transfer' | 'UPI' | 'Cash' | 'Cheque' | 'Credit Card';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Overdue';

export type SeverityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type NotificationType =
  | 'Low Stock'
  | 'Upcoming Deadline'
  | 'Overdue Task'
  | 'Budget Exceeded'
  | 'Purchase Approval'
  | 'Goods Received'
  | 'Project Assignment'
  | 'Safety Issue'
  | 'Site Report Added';

export type DocumentCategory =
  | 'Project Agreements'
  | 'Bills'
  | 'Invoices'
  | 'Drawings'
  | 'Purchase Orders'
  | 'Site Photographs'
  | 'Safety Documents'
  | 'Other Files';

export interface Company {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  gst_number: string | null;
  logo_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  default_company_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  company?: Company;
  profile?: Profile;
}

export interface Project {
  id: string;
  company_id: string;
  project_code: string;
  name: string;
  description: string | null;
  client_name: string;
  site_location: string;
  project_manager_id: string | null;
  start_date: string;
  expected_completion_date: string;
  actual_completion_date: string | null;
  total_budget: number;
  actual_expenses: number;
  status: ProjectStatus;
  progress_percentage: number;
  image_url: string | null;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project_manager?: Profile | null;
}

export interface ProjectBudget {
  id: string;
  company_id: string;
  project_id: string;
  previous_budget: number;
  approved_budget: number;
  revision_reason: string | null;
  revised_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Worker {
  id: string;
  company_id: string;
  worker_code: string;
  full_name: string;
  profile_image_url: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  job_role: WorkerJobRole;
  daily_wage: number;
  assigned_project_id: string | null;
  joining_date: string;
  employment_status: EmploymentStatus;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  assigned_project?: { id: string; name: string; project_code: string } | null;
}

export interface WorkerAssignment {
  id: string;
  company_id: string;
  worker_id: string;
  project_id: string;
  assigned_role: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  assigned_by: string | null;
  created_at: string;
  project?: { id: string; name: string; project_code: string } | null;
  worker?: { id: string; full_name: string; worker_code: string } | null;
}

export interface AttendanceRecord {
  id: string;
  company_id: string;
  worker_id: string;
  project_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  hours_worked: number;
  wage_amount: number;
  payroll_expense_id: string | null;
  notes: string | null;
  marked_by: string | null;
  created_at: string;
  updated_at: string;
  worker?: { id: string; full_name: string; worker_code: string; job_role: string; daily_wage: number } | null;
  project?: { id: string; name: string } | null;
}

export interface Supplier {
  id: string;
  company_id: string;
  name: string;
  company_name: string;
  contact_person: string;
  phone: string;
  email: string | null;
  address: string | null;
  materials_supplied: string[];
  payment_terms: string;
  total_purchased: number;
  total_paid: number;
  outstanding_balance: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Material {
  id: string;
  company_id: string;
  material_code: string;
  name: string;
  category: MaterialCategory;
  quantity: number;
  unit: string;
  unit_price: number;
  stock_value: number;
  minimum_stock: number;
  supplier_id: string | null;
  project_id: string | null;
  image_url: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  supplier?: { id: string; name: string; company_name: string } | null;
  project?: { id: string; name: string } | null;
}

export interface MaterialTransaction {
  id: string;
  company_id: string;
  material_id: string;
  project_id: string | null;
  transaction_type: MaterialTransactionType;
  quantity_delta: number;
  quantity_after: number;
  unit_cost: number;
  total_cost: number;
  reference_id: string | null;
  reference_type: string | null;
  notes: string | null;
  override_negative: boolean;
  performed_by: string | null;
  created_at: string;
  material?: { id: string; name: string; unit: string; category: string } | null;
  project?: { id: string; name: string } | null;
}

export interface MaterialRequest {
  id: string;
  company_id: string;
  request_number: string;
  project_id: string;
  material_id: string;
  requested_quantity: number;
  urgency: 'Low' | 'Normal' | 'High' | 'Critical';
  needed_by: string | null;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Converted to PO';
  notes: string | null;
  requested_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string } | null;
  material?: { id: string; name: string; unit: string; unit_price: number; supplier_id: string | null } | null;
}

export interface PurchaseOrderItem {
  id: string;
  purchase_order_id: string;
  material_id: string;
  quantity: number;
  received_quantity: number;
  unit: string;
  unit_price: number;
  tax_amount: number;
  discount_amount: number;
  line_total: number;
  material?: { id: string; name: string; material_code: string; category: string } | null;
}

export interface PurchaseOrder {
  id: string;
  company_id: string;
  po_number: string;
  project_id: string;
  supplier_id: string;
  request_id: string | null;
  order_date: string;
  expected_delivery: string | null;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  status: PurchaseStatus;
  payment_status: PaymentStatus;
  paid_amount: number;
  notes: string | null;
  is_demo: boolean;
  created_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string; project_code: string } | null;
  supplier?: { id: string; name: string; company_name: string } | null;
  items?: PurchaseOrderItem[];
}

export interface GoodsReceipt {
  id: string;
  company_id: string;
  receipt_number: string;
  purchase_order_id: string;
  project_id: string;
  supplier_id: string;
  idempotency_key: string;
  received_date: string;
  total_received_value: number;
  status: 'Processed' | 'Reversed';
  notes: string | null;
  received_by: string | null;
  created_at: string;
  purchase_order?: { po_number: string } | null;
  project?: { name: string } | null;
  supplier?: { company_name: string } | null;
}

export interface Expense {
  id: string;
  company_id: string;
  expense_code: string;
  project_id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  expense_date: string;
  supplier_id: string | null;
  purchase_order_id: string | null;
  goods_receipt_id: string | null;
  receipt_url: string | null;
  is_reversal: boolean;
  reversed_expense_id: string | null;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string; project_code: string } | null;
  supplier?: { id: string; company_name: string } | null;
  purchase_order?: { id: string; po_number: string } | null;
}

export interface SupplierPayment {
  id: string;
  company_id: string;
  supplier_id: string;
  purchase_order_id: string | null;
  project_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
  idempotency_key: string;
  recorded_by: string | null;
  created_at: string;
  supplier?: { company_name: string } | null;
  purchase_order?: { po_number: string } | null;
}

export interface ProjectMilestone {
  id: string;
  company_id: string;
  project_id: string;
  title: string;
  description: string | null;
  weight: number;
  due_date: string | null;
  completed_at: string | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskItem {
  id: string;
  company_id: string;
  task_code: string;
  project_id: string;
  milestone_id: string | null;
  title: string;
  description: string | null;
  assigned_worker_id: string | null;
  start_date: string;
  due_date: string;
  actual_completion_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  estimated_duration: number;
  weight: number;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string; project_code: string } | null;
  assigned_worker?: { id: string; full_name: string; job_role: string } | null;
}

export interface NotificationItem {
  id: string;
  company_id: string;
  user_id: string | null;
  project_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  link_path: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ProjectDocument {
  id: string;
  company_id: string;
  project_id: string;
  title: string;
  category: DocumentCategory;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
  project?: { id: string; name: string } | null;
}

export interface SiteReport {
  id: string;
  company_id: string;
  project_id: string;
  report_date: string;
  work_completed: string;
  description: string;
  progress_percentage: number;
  weather: string | null;
  worker_count: number | null;
  image_paths: string[];
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string } | null;
}

export interface SafetyInspection {
  id: string;
  company_id: string;
  project_id: string;
  inspection_date: string;
  inspection_officer: string;
  observation: string;
  severity: SeverityLevel;
  corrective_action: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  resolved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string } | null;
}

export interface SafetyIncident {
  id: string;
  company_id: string;
  project_id: string;
  incident_date: string;
  title: string;
  description: string;
  severity: SeverityLevel;
  injured_worker_id: string | null;
  corrective_action: string | null;
  status: 'Reported' | 'Investigating' | 'Closed';
  reported_by: string | null;
  created_at: string;
  updated_at: string;
  project?: { id: string; name: string } | null;
  injured_worker?: { id: string; full_name: string } | null;
}

export interface AuditLog {
  id: string;
  company_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  module: string;
  record_id: string | null;
  record_label: string | null;
  previous_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  created_at: string;
}

export interface ProjectChangeOrder {
  id: string;
  company_id: string;
  project_id: string;
  title: string;
  description: string | null;
  amount_delta: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  requested_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface HealthDimension {
  label: string;
  score: number;
  status: 'Healthy' | 'At Risk' | 'Critical';
  reason: string;
}

export interface ProjectHealthResult {
  overallScore: number;
  status: 'Healthy' | 'At Risk' | 'Critical';
  dimensions: {
    budget: HealthDimension;
    schedule: HealthDimension;
    progress: HealthDimension;
    inventory: HealthDimension;
    safety: HealthDimension;
  };
  explanations: string[];
}
