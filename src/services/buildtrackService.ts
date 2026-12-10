import { supabase } from '@/integrations/supabase/client';
import type {
  AttendanceRecord,
  AuditLog,
  Company,
  CompanyMember,
  DocumentCategory,
  Expense,
  GoodsReceipt,
  Material,
  MaterialRequest,
  MaterialTransaction,
  NotificationItem,
  Profile,
  Project,
  ProjectBudget,
  ProjectChangeOrder,
  ProjectDocument,
  ProjectMilestone,
  PurchaseOrder,
  SafetyIncident,
  SafetyInspection,
  SiteReport,
  Supplier,
  SupplierPayment,
  TaskItem,
  UserRole,
  Worker,
  WorkerAssignment,
} from '@/types/database';

function assertNoError<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(result.error.message);
  }
  return result.data;
}

export const buildtrackService = {
  // ---------------- STORAGE HELPERS ----------------
  async uploadFile(bucket: string, companyId: string, folder: string, file: File): Promise<string> {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${companyId}/${folder}/${Date.now()}_${cleanName}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false });
    if (error) throw new Error(error.message);
    return path;
  },

  async getSignedUrl(bucket: string, path: string, expiresInSeconds = 3600): Promise<string> {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
    if (error || !data?.signedUrl) throw new Error(error?.message || 'Unable to generate signed URL');
    return data.signedUrl;
  },

  async deleteStorageFile(bucket: string, path: string): Promise<void> {
    const { error } = await supabase.storage.from(bucket).remove([path]);
    if (error) throw new Error(error.message);
  },

  // ---------------- AUDIT LOG HELPER ----------------
  async logActivity(params: {
    company_id: string;
    actor_id?: string | null;
    actor_name?: string | null;
    action: string;
    module: string;
    record_id?: string | null;
    record_label?: string | null;
    previous_values?: Record<string, unknown> | null;
    new_values?: Record<string, unknown> | null;
  }): Promise<void> {
    await supabase.from('audit_logs').insert({
      company_id: params.company_id,
      actor_id: params.actor_id ?? null,
      actor_name: params.actor_name ?? null,
      action: params.action,
      module: params.module,
      record_id: params.record_id ?? null,
      record_label: params.record_label ?? null,
      previous_values: params.previous_values ?? null,
      new_values: params.new_values ?? null,
    });
  },

  // ---------------- SEEDING DEMO DATA ----------------
  async seedIndianDemoData(companyId: string): Promise<boolean> {
    const res = await supabase.rpc('seed_indian_demo_data', { p_company_id: companyId });
    return assertNoError(res) as boolean;
  },

  // ---------------- PROJECTS ----------------
  async getProjects(companyId: string): Promise<Project[]> {
    const res = await supabase
      .from('projects')
      .select('*, project_manager:profiles!projects_project_manager_id_fkey(id, full_name, email)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as Project[];
  },

  async createProject(payload: Partial<Project> & { company_id: string; name: string }, actorName?: string): Promise<Project> {
    const res = await supabase.from('projects').insert(payload).select().single();
    const created = assertNoError(res) as Project;
    await supabase.from('project_budgets').insert({
      company_id: created.company_id,
      project_id: created.id,
      previous_budget: 0,
      approved_budget: created.total_budget,
      revision_reason: 'Initial Approved Budget',
      revised_by: created.created_by,
    });
    await this.logActivity({
      company_id: created.company_id,
      actor_id: created.created_by,
      actor_name: actorName,
      action: 'Project Created',
      module: 'Projects',
      record_id: created.id,
      record_label: created.name,
      new_values: { total_budget: created.total_budget, status: created.status },
    });
    return created;
  },

  async updateProject(id: string, companyId: string, updates: Partial<Project>, actorId?: string, actorName?: string): Promise<Project> {
    const res = await supabase.from('projects').update(updates).eq('id', id).select().single();
    const updated = assertNoError(res) as Project;
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Project Updated',
      module: 'Projects',
      record_id: id,
      record_label: updated.name,
      new_values: updates as Record<string, unknown>,
    });
    return updated;
  },

  async deleteProject(id: string, companyId: string, name: string, actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase.from('projects').delete().eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Project Deleted',
      module: 'Projects',
      record_id: id,
      record_label: name,
    });
  },

  async reviseProjectBudget(projectId: string, newBudget: number, reason: string): Promise<void> {
    const res = await supabase.rpc('revise_project_budget', {
      p_project_id: projectId,
      p_new_budget: newBudget,
      p_reason: reason,
    });
    assertNoError(res);
  },

  async getProjectBudgets(companyId: string): Promise<ProjectBudget[]> {
    const res = await supabase
      .from('project_budgets')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as ProjectBudget[];
  },

  async getChangeOrders(companyId: string): Promise<ProjectChangeOrder[]> {
    const res = await supabase
      .from('project_change_orders')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as ProjectChangeOrder[];
  },

  async createChangeOrder(payload: Partial<ProjectChangeOrder>): Promise<ProjectChangeOrder> {
    const res = await supabase.from('project_change_orders').insert(payload).select().single();
    return assertNoError(res) as ProjectChangeOrder;
  },

  async getMilestones(companyId: string): Promise<ProjectMilestone[]> {
    const res = await supabase
      .from('project_milestones')
      .select('*')
      .eq('company_id', companyId)
      .order('due_date', { ascending: true });
    return assertNoError(res) as ProjectMilestone[];
  },

  async createMilestone(payload: Partial<ProjectMilestone>): Promise<ProjectMilestone> {
    const res = await supabase.from('project_milestones').insert(payload).select().single();
    return assertNoError(res) as ProjectMilestone;
  },

  async toggleMilestone(id: string, isCompleted: boolean): Promise<ProjectMilestone> {
    const res = await supabase
      .from('project_milestones')
      .update({
        is_completed: isCompleted,
        completed_at: isCompleted ? new Date().toISOString() : null,
      })
      .eq('id', id)
      .select()
      .single();
    return assertNoError(res) as ProjectMilestone;
  },

  // ---------------- WORKERS & ATTENDANCE ----------------
  async getWorkers(companyId: string): Promise<Worker[]> {
    const res = await supabase
      .from('workers')
      .select('*, assigned_project:projects(id, name, project_code)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as Worker[];
  },

  async getWorkerAssignments(companyId: string): Promise<WorkerAssignment[]> {
    const res = await supabase
      .from('worker_assignments')
      .select('*, project:projects(id, name, project_code), worker:workers(id, full_name, worker_code)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as WorkerAssignment[];
  },

  async createWorker(payload: Partial<Worker>): Promise<Worker> {
    if (
      !payload.company_id || !payload.worker_code || !payload.full_name ||
      !payload.phone || !payload.job_role || payload.daily_wage === undefined ||
      !payload.joining_date || !payload.employment_status
    ) {
      throw new Error('Worker details are incomplete.');
    }
    const result = await supabase.rpc('save_worker_with_assignment', {
      p_company_id: payload.company_id,
      p_worker_id: null,
      p_worker_code: payload.worker_code,
      p_full_name: payload.full_name,
      p_phone: payload.phone,
      p_email: payload.email ?? null,
      p_address: payload.address ?? null,
      p_job_role: payload.job_role,
      p_daily_wage: Number(payload.daily_wage),
      p_assigned_project_id: payload.assigned_project_id ?? null,
      p_joining_date: payload.joining_date,
      p_employment_status: payload.employment_status,
    });
    const workerId = assertNoError(result) as string;
    const workerResult = await supabase
      .from('workers')
      .select('*, assigned_project:projects(id, name, project_code)')
      .eq('id', workerId)
      .single();
    return assertNoError(workerResult) as Worker;
  },

  async updateWorker(id: string, companyId: string, updates: Partial<Worker>): Promise<Worker> {
    const currentResult = await supabase
      .from('workers')
      .select('*')
      .eq('id', id)
      .eq('company_id', companyId)
      .single();
    const current = assertNoError(currentResult) as Worker;
    const worker = { ...current, ...updates };
    const result = await supabase.rpc('save_worker_with_assignment', {
      p_company_id: companyId,
      p_worker_id: id,
      p_worker_code: worker.worker_code,
      p_full_name: worker.full_name,
      p_phone: worker.phone,
      p_email: worker.email,
      p_address: worker.address,
      p_job_role: worker.job_role,
      p_daily_wage: Number(worker.daily_wage),
      p_assigned_project_id: worker.assigned_project_id,
      p_joining_date: worker.joining_date,
      p_employment_status: worker.employment_status,
    });
    assertNoError(result);
    const updatedResult = await supabase
      .from('workers')
      .select('*, assigned_project:projects(id, name, project_code)')
      .eq('id', id)
      .single();
    return assertNoError(updatedResult) as Worker;
  },

  async deleteWorker(id: string, companyId: string): Promise<void> {
    const result = await supabase.rpc('deactivate_worker', {
      p_worker_id: id,
      p_company_id: companyId,
    });
    assertNoError(result);
  },

  async assignWorkerToProject(workerId: string, projectId: string | null, role?: string): Promise<void> {
    const res = await supabase.rpc('assign_worker_to_project', {
      p_worker_id: workerId,
      p_project_id: projectId,
      p_role: role ?? null,
    });
    assertNoError(res);
  },

  async getAttendance(companyId: string): Promise<AttendanceRecord[]> {
    const res = await supabase
      .from('attendance')
      .select('*, worker:workers(id, full_name, worker_code, job_role, daily_wage), project:projects(id, name)')
      .eq('company_id', companyId)
      .order('attendance_date', { ascending: false });
    return assertNoError(res) as AttendanceRecord[];
  },

  async upsertAttendance(payload: {
    company_id: string;
    worker_id: string;
    project_id: string;
    attendance_date: string;
    status: 'Present' | 'Absent' | 'Half Day';
    hours_worked: number;
    wage_amount: number;
    notes?: string;
    marked_by?: string;
  }): Promise<AttendanceRecord> {
    const res = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'worker_id,project_id,attendance_date' })
      .select()
      .single();
    return assertNoError(res) as AttendanceRecord;
  },

  async processAttendancePayroll(projectId: string, startDate: string, endDate: string): Promise<string> {
    const res = await supabase.rpc('process_attendance_payroll', {
      p_project_id: projectId,
      p_start_date: startDate,
      p_end_date: endDate,
    });
    return assertNoError(res) as string;
  },

  // ---------------- MATERIALS & INVENTORY ----------------
  async getMaterials(companyId: string): Promise<Material[]> {
    const res = await supabase
      .from('materials')
      .select('*, supplier:suppliers(id, name, company_name), project:projects(id, name)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as Material[];
  },

  async getMaterialTransactions(companyId: string): Promise<MaterialTransaction[]> {
    const res = await supabase
      .from('material_transactions')
      .select('*, material:materials(id, name, unit, category), project:projects(id, name)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as MaterialTransaction[];
  },

  async createMaterial(payload: Partial<Material>, actorId?: string, actorName?: string): Promise<Material> {
    const res = await supabase.from('materials').insert(payload).select().single();
    const created = assertNoError(res) as Material;
    if (created.quantity > 0) {
      await supabase.from('material_transactions').insert({
        company_id: created.company_id,
        material_id: created.id,
        project_id: created.project_id,
        transaction_type: 'Adjustment',
        quantity_delta: created.quantity,
        quantity_after: created.quantity,
        unit_cost: created.unit_price,
        total_cost: created.quantity * created.unit_price,
        notes: 'Opening stock on material creation',
        performed_by: actorId ?? null,
      });
    }
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Material Added',
      module: 'Materials',
      record_id: created.id,
      record_label: created.name,
      new_values: { quantity: created.quantity, unit_price: created.unit_price },
    });
    return created;
  },

  async updateMaterial(id: string, companyId: string, updates: Partial<Material>, actorId?: string, actorName?: string): Promise<Material> {
    const res = await supabase.from('materials').update(updates).eq('id', id).select().single();
    const updated = assertNoError(res) as Material;
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Material Updated',
      module: 'Materials',
      record_id: id,
      record_label: updated.name,
    });
    return updated;
  },

  async deleteMaterial(id: string, companyId: string, name: string, actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase.from('materials').delete().eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Material Deleted',
      module: 'Materials',
      record_id: id,
      record_label: name,
    });
  },

  async consumeOrTransferMaterial(params: {
    materialId: string;
    projectId: string | null;
    quantity: number;
    type: 'Consumption' | 'Transfer Out' | 'Adjustment' | 'Return';
    targetMaterialId?: string | null;
    notes?: string;
    overrideNegative?: boolean;
  }): Promise<string> {
    const res = await supabase.rpc('consume_or_transfer_material', {
      p_material_id: params.materialId,
      p_project_id: params.projectId,
      p_quantity: params.quantity,
      p_type: params.type,
      p_target_material_id: params.targetMaterialId ?? null,
      p_notes: params.notes ?? null,
      p_override_negative: params.overrideNegative ?? false,
    });
    return assertNoError(res) as string;
  },

  // ---------------- SUPPLIERS ----------------
  async getSuppliers(companyId: string): Promise<Supplier[]> {
    const res = await supabase
      .from('suppliers')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as Supplier[];
  },

  async createSupplier(payload: Partial<Supplier>, actorId?: string, actorName?: string): Promise<Supplier> {
    const res = await supabase.from('suppliers').insert(payload).select().single();
    const created = assertNoError(res) as Supplier;
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Supplier Added',
      module: 'Suppliers',
      record_id: created.id,
      record_label: created.company_name,
    });
    return created;
  },

  async updateSupplier(id: string, companyId: string, updates: Partial<Supplier>, actorId?: string, actorName?: string): Promise<Supplier> {
    const res = await supabase.from('suppliers').update(updates).eq('id', id).select().single();
    const updated = assertNoError(res) as Supplier;
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Supplier Updated',
      module: 'Suppliers',
      record_id: id,
      record_label: updated.company_name,
    });
    return updated;
  },

  async deleteSupplier(id: string, companyId: string, name: string, actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase.from('suppliers').delete().eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Supplier Deleted',
      module: 'Suppliers',
      record_id: id,
      record_label: name,
    });
  },

  async getSupplierPayments(companyId: string): Promise<SupplierPayment[]> {
    const res = await supabase
      .from('supplier_payments')
      .select('*, supplier:suppliers(company_name), purchase_order:purchase_orders(po_number)')
      .eq('company_id', companyId)
      .order('payment_date', { ascending: false });
    return assertNoError(res) as SupplierPayment[];
  },

  async recordSupplierPayment(params: {
    supplierId: string;
    poId?: string | null;
    projectId?: string | null;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    referenceNumber?: string;
    idempotencyKey: string;
    notes?: string;
  }): Promise<string> {
    const res = await supabase.rpc('record_supplier_payment', {
      p_supplier_id: params.supplierId,
      p_po_id: params.poId ?? null,
      p_project_id: params.projectId ?? null,
      p_amount: params.amount,
      p_payment_date: params.paymentDate,
      p_payment_method: params.paymentMethod,
      p_reference_number: params.referenceNumber ?? null,
      p_idempotency_key: params.idempotencyKey,
      p_notes: params.notes ?? null,
    });
    return assertNoError(res) as string;
  },

  // ---------------- PROCUREMENT ----------------
  async getMaterialRequests(companyId: string): Promise<MaterialRequest[]> {
    const res = await supabase
      .from('material_requests')
      .select('*, project:projects(id, name), material:materials(id, name, unit, unit_price, supplier_id)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as MaterialRequest[];
  },

  async createMaterialRequest(payload: Partial<MaterialRequest>): Promise<MaterialRequest> {
    const res = await supabase.from('material_requests').insert(payload).select().single();
    return assertNoError(res) as MaterialRequest;
  },

  async updateMaterialRequestStatus(id: string, status: MaterialRequest['status'], approvedBy?: string): Promise<MaterialRequest> {
    const res = await supabase
      .from('material_requests')
      .update({ status, approved_by: approvedBy ?? null })
      .eq('id', id)
      .select()
      .single();
    return assertNoError(res) as MaterialRequest;
  },

  async getPurchaseOrders(companyId: string): Promise<PurchaseOrder[]> {
    const res = await supabase
      .from('purchase_orders')
      .select(
        '*, project:projects(id, name, project_code), supplier:suppliers(id, name, company_name), items:purchase_order_items(*, material:materials(id, name, material_code, category))'
      )
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as PurchaseOrder[];
  },

  async createPurchaseOrder(
    po: Partial<PurchaseOrder> & { company_id: string; po_number: string; project_id: string; supplier_id: string },
    items: Array<{
      material_id: string;
      quantity: number;
      unit: string;
      unit_price: number;
      tax_amount: number;
      discount_amount: number;
      line_total: number;
    }>,
    actorName?: string
  ): Promise<PurchaseOrder> {
    const res = await supabase.from('purchase_orders').insert(po).select().single();
    const createdPo = assertNoError(res) as PurchaseOrder;

    const itemRows = items.map((item) => ({
      ...item,
      purchase_order_id: createdPo.id,
      received_quantity: 0,
    }));
    const itemRes = await supabase.from('purchase_order_items').insert(itemRows);
    assertNoError(itemRes);

    if (po.request_id) {
      await supabase.from('material_requests').update({ status: 'Converted to PO' }).eq('id', po.request_id);
    }

    await this.logActivity({
      company_id: createdPo.company_id,
      actor_id: createdPo.created_by,
      actor_name: actorName,
      action: 'Purchase Order Created',
      module: 'Procurement',
      record_id: createdPo.id,
      record_label: createdPo.po_number,
      new_values: { total_amount: createdPo.total_amount, status: createdPo.status },
    });

    return createdPo;
  },

  async updatePurchaseOrderStatus(id: string, companyId: string, status: PurchaseOrder['status'], actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase
      .from('purchase_orders')
      .update({
        status,
        approved_by: status === 'Approved' || status === 'Ordered' ? actorId ?? null : undefined,
      })
      .eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: `PO ${status}`,
      module: 'Procurement',
      record_id: id,
      record_label: status,
    });
  },

  async receiveGoods(params: {
    poId: string;
    items: Array<{ po_item_id: string; receive_qty: number }>;
    idempotencyKey: string;
    notes?: string;
  }): Promise<string> {
    const res = await supabase.rpc('receive_purchase_order_goods', {
      p_po_id: params.poId,
      p_items: params.items,
      p_idempotency_key: params.idempotencyKey,
      p_notes: params.notes ?? null,
    });
    return assertNoError(res) as string;
  },

  async reversePurchaseOrder(poId: string, reason: string): Promise<boolean> {
    const res = await supabase.rpc('reverse_purchase_order', {
      p_po_id: poId,
      p_reason: reason,
    });
    return assertNoError(res) as boolean;
  },

  async getGoodsReceipts(companyId: string): Promise<GoodsReceipt[]> {
    const res = await supabase
      .from('goods_receipts')
      .select('*, purchase_order:purchase_orders(po_number), project:projects(name), supplier:suppliers(company_name)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as GoodsReceipt[];
  },

  // ---------------- EXPENSES ----------------
  async getExpenses(companyId: string): Promise<Expense[]> {
    const res = await supabase
      .from('expenses')
      .select('*, project:projects(id, name, project_code), supplier:suppliers(id, company_name), purchase_order:purchase_orders(id, po_number)')
      .eq('company_id', companyId)
      .order('expense_date', { ascending: false });
    return assertNoError(res) as Expense[];
  },

  async createExpense(payload: Partial<Expense>, actorId?: string, actorName?: string): Promise<Expense> {
    const res = await supabase.from('expenses').insert(payload).select().single();
    const created = assertNoError(res) as Expense;
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Expense Recorded',
      module: 'Expenses',
      record_id: created.id,
      record_label: `${created.expense_code} (${created.category})`,
      new_values: { amount: created.amount, project_id: created.project_id },
    });
    return created;
  },

  async updateExpense(id: string, companyId: string, updates: Partial<Expense>, actorId?: string, actorName?: string): Promise<Expense> {
    const res = await supabase.from('expenses').update(updates).eq('id', id).select().single();
    const updated = assertNoError(res) as Expense;
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Expense Updated',
      module: 'Expenses',
      record_id: id,
      record_label: updated.expense_code,
    });
    return updated;
  },

  async deleteExpense(id: string, companyId: string, code: string, actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase.from('expenses').delete().eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Expense Deleted',
      module: 'Expenses',
      record_id: id,
      record_label: code,
    });
  },

  // ---------------- TASKS ----------------
  async getTasks(companyId: string): Promise<TaskItem[]> {
    const res = await supabase
      .from('tasks')
      .select('*, project:projects(id, name, project_code), assigned_worker:workers(id, full_name, job_role)')
      .eq('company_id', companyId)
      .order('due_date', { ascending: true });
    return assertNoError(res) as TaskItem[];
  },

  async createTask(payload: Partial<TaskItem>, actorId?: string, actorName?: string): Promise<TaskItem> {
    const res = await supabase.from('tasks').insert(payload).select().single();
    const created = assertNoError(res) as TaskItem;
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Task Created',
      module: 'Tasks',
      record_id: created.id,
      record_label: created.title,
    });
    return created;
  },

  async updateTask(id: string, companyId: string, updates: Partial<TaskItem>, actorId?: string, actorName?: string): Promise<TaskItem> {
    const nextUpdates = { ...updates };
    if (updates.status === 'Completed' && !updates.actual_completion_date) {
      nextUpdates.actual_completion_date = new Date().toISOString().slice(0, 10);
    } else if (updates.status && updates.status !== 'Completed') {
      nextUpdates.actual_completion_date = null;
    }
    const res = await supabase.from('tasks').update(nextUpdates).eq('id', id).select().single();
    const updated = assertNoError(res) as TaskItem;
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: updates.status === 'Completed' ? 'Task Completed' : 'Task Updated',
      module: 'Tasks',
      record_id: id,
      record_label: updated.title,
      new_values: nextUpdates as Record<string, unknown>,
    });
    return updated;
  },

  async deleteTask(id: string, companyId: string, title: string, actorId?: string, actorName?: string): Promise<void> {
    const res = await supabase.from('tasks').delete().eq('id', id);
    assertNoError(res);
    await this.logActivity({
      company_id: companyId,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Task Deleted',
      module: 'Tasks',
      record_id: id,
      record_label: title,
    });
  },

  // ---------------- SITE MONITORING & SAFETY ----------------
  async getSiteReports(companyId: string): Promise<SiteReport[]> {
    const res = await supabase
      .from('site_reports')
      .select('*, project:projects(id, name)')
      .eq('company_id', companyId)
      .order('report_date', { ascending: false });
    return assertNoError(res) as SiteReport[];
  },

  async createSiteReport(payload: Partial<SiteReport>, actorId?: string, actorName?: string): Promise<SiteReport> {
    const res = await supabase.from('site_reports').insert(payload).select().single();
    const created = assertNoError(res) as SiteReport;
    await supabase.from('notifications').insert({
      company_id: created.company_id,
      project_id: created.project_id,
      type: 'Site Report Added',
      title: 'New Daily Site Report',
      message: `${created.work_completed} (${created.progress_percentage}% reported progress).`,
      link_path: '/monitoring',
    });
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Site Report Added',
      module: 'Site Monitoring',
      record_id: created.id,
      record_label: created.work_completed,
    });
    return created;
  },

  async getSafetyInspections(companyId: string): Promise<SafetyInspection[]> {
    const res = await supabase
      .from('safety_inspections')
      .select('*, project:projects(id, name)')
      .eq('company_id', companyId)
      .order('inspection_date', { ascending: false });
    return assertNoError(res) as SafetyInspection[];
  },

  async createSafetyInspection(payload: Partial<SafetyInspection>, actorId?: string, actorName?: string): Promise<SafetyInspection> {
    const res = await supabase.from('safety_inspections').insert(payload).select().single();
    const created = assertNoError(res) as SafetyInspection;
    if (created.severity === 'High' || created.severity === 'Critical') {
      await supabase.from('notifications').insert({
        company_id: created.company_id,
        project_id: created.project_id,
        type: 'Safety Issue',
        title: `${created.severity} Safety Observation`,
        message: created.observation,
        link_path: '/safety',
      });
    }
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Safety Inspection Recorded',
      module: 'Safety',
      record_id: created.id,
      record_label: created.observation.slice(0, 60),
    });
    return created;
  },

  async updateSafetyInspectionStatus(id: string, status: SafetyInspection['status']): Promise<SafetyInspection> {
    const res = await supabase
      .from('safety_inspections')
      .update({ status, resolved_at: status === 'Resolved' ? new Date().toISOString() : null })
      .eq('id', id)
      .select()
      .single();
    return assertNoError(res) as SafetyInspection;
  },

  async getSafetyIncidents(companyId: string): Promise<SafetyIncident[]> {
    const res = await supabase
      .from('safety_incidents')
      .select('*, project:projects(id, name), injured_worker:workers(id, full_name)')
      .eq('company_id', companyId)
      .order('incident_date', { ascending: false });
    return assertNoError(res) as SafetyIncident[];
  },

  async createSafetyIncident(payload: Partial<SafetyIncident>, actorId?: string, actorName?: string): Promise<SafetyIncident> {
    const res = await supabase.from('safety_incidents').insert(payload).select().single();
    const created = assertNoError(res) as SafetyIncident;
    await supabase.from('notifications').insert({
      company_id: created.company_id,
      project_id: created.project_id,
      type: 'Safety Issue',
      title: `Incident Reported: ${created.title}`,
      message: created.description,
      link_path: '/safety',
    });
    await this.logActivity({
      company_id: created.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Safety Incident Reported',
      module: 'Safety',
      record_id: created.id,
      record_label: created.title,
    });
    return created;
  },

  async updateSafetyIncidentStatus(id: string, status: SafetyIncident['status']): Promise<SafetyIncident> {
    const res = await supabase.from('safety_incidents').update({ status }).eq('id', id).select().single();
    return assertNoError(res) as SafetyIncident;
  },

  // ---------------- DOCUMENTS ----------------
  async getDocuments(companyId: string): Promise<ProjectDocument[]> {
    const res = await supabase
      .from('project_documents')
      .select('*, project:projects(id, name)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    return assertNoError(res) as ProjectDocument[];
  },

  async createDocument(params: {
    companyId: string;
    projectId: string;
    title: string;
    category: DocumentCategory;
    file: File;
    uploadedBy?: string;
    actorName?: string;
  }): Promise<ProjectDocument> {
    const path = await this.uploadFile('project-documents', params.companyId, params.projectId, params.file);
    const res = await supabase
      .from('project_documents')
      .insert({
        company_id: params.companyId,
        project_id: params.projectId,
        title: params.title,
        category: params.category,
        file_name: params.file.name,
        file_path: path,
        file_size: params.file.size,
        mime_type: params.file.type || 'application/octet-stream',
        uploaded_by: params.uploadedBy ?? null,
      })
      .select()
      .single();
    const doc = assertNoError(res) as ProjectDocument;
    await this.logActivity({
      company_id: params.companyId,
      actor_id: params.uploadedBy,
      actor_name: params.actorName,
      action: 'Document Uploaded',
      module: 'Documents',
      record_id: doc.id,
      record_label: doc.title,
    });
    return doc;
  },

  async deleteDocument(doc: ProjectDocument, actorId?: string, actorName?: string): Promise<void> {
    try {
      await this.deleteStorageFile('project-documents', doc.file_path);
    } catch {
      // Proceed even if storage file was already missing
    }
    const res = await supabase.from('project_documents').delete().eq('id', doc.id);
    assertNoError(res);
    await this.logActivity({
      company_id: doc.company_id,
      actor_id: actorId,
      actor_name: actorName,
      action: 'Document Deleted',
      module: 'Documents',
      record_id: doc.id,
      record_label: doc.title,
    });
  },

  // ---------------- NOTIFICATIONS & AUDIT & SETTINGS ----------------
  async getNotifications(companyId: string): Promise<NotificationItem[]> {
    const res = await supabase
      .from('notifications')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(100);
    return assertNoError(res) as NotificationItem[];
  },

  async markNotificationRead(id: string, isRead = true): Promise<void> {
    const res = await supabase.from('notifications').update({ is_read: isRead }).eq('id', id);
    assertNoError(res);
  },

  async markAllNotificationsRead(companyId: string): Promise<void> {
    const res = await supabase.from('notifications').update({ is_read: true }).eq('company_id', companyId).eq('is_read', false);
    assertNoError(res);
  },

  async deleteNotification(id: string): Promise<void> {
    const res = await supabase.from('notifications').delete().eq('id', id);
    assertNoError(res);
  },

  async getAuditLogs(companyId: string): Promise<AuditLog[]> {
    const res = await supabase
      .from('audit_logs')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(250);
    return assertNoError(res) as AuditLog[];
  },

  async getCompanyMembers(companyId: string): Promise<CompanyMember[]> {
    const res = await supabase
      .from('company_members')
      .select('*, profile:profiles(id, full_name, email, phone, avatar_url)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true });
    return assertNoError(res) as CompanyMember[];
  },

  async updateCompany(companyId: string, updates: Partial<Company>): Promise<Company> {
    const res = await supabase.from('companies').update(updates).eq('id', companyId).select().single();
    return assertNoError(res) as Company;
  },

  async updateMemberRole(memberId: string, role: UserRole): Promise<void> {
    const res = await supabase.from('company_members').update({ role }).eq('id', memberId);
    assertNoError(res);
  },

  async updateProfile(userId: string, updates: Partial<Profile>): Promise<Profile> {
    const res = await supabase.from('profiles').update(updates).eq('id', userId).select().single();
    return assertNoError(res) as Profile;
  },
};
