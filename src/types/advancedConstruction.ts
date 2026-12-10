export type RfiStatus = 'Draft' | 'Submitted' | 'Under Review' | 'Answered' | 'Closed' | 'Reopened' | 'Overdue';
export type SubmittalStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Approved as Noted'
  | 'Revise and Resubmit'
  | 'Rejected'
  | 'Closed';
export type PunchListStatus =
  | 'Open'
  | 'Assigned'
  | 'In Progress'
  | 'Ready for Inspection'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';
export type ChangeOrderStatus = 'Pending' | 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Rejected' | 'Implemented';
export type WorkflowPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Rfi {
  id: string;
  company_id: string;
  project_id: string;
  rfi_number: string;
  title: string;
  question: string;
  category: string;
  priority: WorkflowPriority;
  related_document_id: string | null;
  assigned_to: string | null;
  responsible_party: string | null;
  status: RfiStatus;
  response: string | null;
  due_date: string | null;
  submitted_at: string | null;
  responded_at: string | null;
  client_visible: boolean;
  submitted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RfiComment {
  id: string;
  company_id: string;
  rfi_id: string;
  author_id: string | null;
  comment: string;
  client_visible: boolean;
  created_at: string;
}

export interface Submittal {
  id: string;
  company_id: string;
  project_id: string;
  submittal_number: string;
  title: string;
  submittal_type: string;
  specification_section: string | null;
  supplier_id: string | null;
  contractor: string | null;
  status: SubmittalStatus;
  current_revision: number;
  reviewer_id: string | null;
  review_comments: string | null;
  submitted_at: string | null;
  required_approval_date: string | null;
  reviewed_at: string | null;
  client_visible: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectChangeOrder {
  id: string;
  company_id: string;
  project_id: string;
  change_order_number: string | null;
  title: string;
  description: string | null;
  reason: string | null;
  original_scope: string | null;
  proposed_scope: string | null;
  amount_delta: number;
  schedule_days: number;
  proposed_completion_date: string | null;
  additional_materials: unknown[];
  additional_labour: unknown[];
  status: ChangeOrderStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  implemented_at: string | null;
  applied_at: string | null;
  client_visible: boolean;
  client_review_required: boolean;
  idempotency_key: string;
  requested_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PunchListItem {
  id: string;
  company_id: string;
  project_id: string;
  item_number: string;
  location: string;
  floor_or_room: string | null;
  title: string;
  description: string;
  category: string;
  priority: WorkflowPriority;
  severity: WorkflowPriority;
  responsible_worker_id: string | null;
  responsible_contractor: string | null;
  due_date: string | null;
  target_completion_date: string | null;
  status: PunchListStatus;
  resolution: string | null;
  client_visible: boolean;
  idempotency_key: string;
  created_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientProjectAccess {
  id: string;
  company_id: string;
  project_id: string;
  user_id: string;
  client_name: string;
  client_email: string;
  can_comment: boolean;
  can_review_change_orders: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export interface ClientPortalProject {
  company_id: string;
  project_id: string;
  project_name: string;
  project_code: string;
  client_name: string;
  site_location: string;
  start_date: string;
  expected_completion_date: string;
  status: string;
  progress_percentage: number;
}

export interface OfflinePunchDraft {
  idempotencyKey: string;
  userId: string;
  companyId: string;
  projectId: string;
  title: string;
  description: string;
  location: string;
  floorOrRoom: string;
  priority: WorkflowPriority;
  dueDate: string | null;
  createdAt: string;
  error?: string;
}
