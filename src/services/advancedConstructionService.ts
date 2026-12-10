import { supabase } from '@/integrations/supabase/client';
import { buildtrackService } from '@/services/buildtrackService';
import type {
  ChangeOrderStatus,
  ClientPortalProject,
  ClientProjectAccess,
  OfflinePunchDraft,
  PunchListItem,
  PunchListStatus,
  Rfi,
  RfiComment,
  RfiStatus,
  Submittal,
  SubmittalStatus,
} from '@/types/advancedConstruction';
import type { ProjectDocument } from '@/types/database';

function assertNoError<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export const advancedConstructionService = {
  async getRfis(companyId: string): Promise<Rfi[]> {
    const result = await supabase.from('rfis').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    return assertNoError(result) as Rfi[];
  },

  async createRfi(payload: Pick<Rfi, 'company_id' | 'project_id' | 'title' | 'question' | 'category' | 'priority'> & Partial<Rfi>): Promise<Rfi> {
    const result = await supabase.from('rfis').insert(payload).select().single();
    return assertNoError(result) as Rfi;
  },

  async updateRfi(id: string, updates: Partial<Pick<Rfi, 'title' | 'question' | 'category' | 'priority' | 'due_date' | 'assigned_to' | 'responsible_party' | 'related_document_id' | 'client_visible'>>): Promise<Rfi> {
    const result = await supabase.from('rfis').update(updates).eq('id', id).select().single();
    return assertNoError(result) as Rfi;
  },

  async transitionRfi(id: string, status: RfiStatus, response?: string): Promise<string> {
    const result = await supabase.rpc('transition_rfi', {
      p_rfi_id: id,
      p_status: status,
      p_response: response ?? null,
    });
    return assertNoError(result) as string;
  },

  async getRfiComments(companyId: string, rfiId: string): Promise<RfiComment[]> {
    const result = await supabase
      .from('rfi_comments')
      .select('*')
      .eq('company_id', companyId)
      .eq('rfi_id', rfiId)
      .order('created_at');
    return assertNoError(result) as RfiComment[];
  },

  async addRfiComment(payload: Pick<RfiComment, 'company_id' | 'rfi_id' | 'comment' | 'client_visible'> & { author_id: string }): Promise<RfiComment> {
    const result = await supabase.from('rfi_comments').insert(payload).select().single();
    return assertNoError(result) as RfiComment;
  },

  async uploadRfiAttachment(params: { companyId: string; projectId: string; rfiId: string; file: File; userId: string; clientVisible: boolean }): Promise<void> {
    const path = await buildtrackService.uploadFile('project-documents', params.companyId, `${params.projectId}/rfi/${params.rfiId}`, params.file);
    try {
      const result = await supabase.from('rfi_attachments').insert({
        company_id: params.companyId,
        rfi_id: params.rfiId,
        file_name: params.file.name,
        file_path: path,
        file_size: params.file.size,
        mime_type: params.file.type || null,
        client_visible: params.clientVisible,
        uploaded_by: params.userId,
      });
      assertNoError(result);
    } catch (error) {
      await buildtrackService.deleteStorageFile('project-documents', path);
      throw error;
    }
  },

  async getSubmittals(companyId: string): Promise<Submittal[]> {
    const result = await supabase.from('submittals').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    return assertNoError(result) as Submittal[];
  },

  async createSubmittal(payload: Pick<Submittal, 'company_id' | 'project_id' | 'title' | 'submittal_type'> & Partial<Submittal>): Promise<Submittal> {
    const result = await supabase.from('submittals').insert(payload).select().single();
    return assertNoError(result) as Submittal;
  },

  async updateSubmittal(
    id: string,
    updates: Pick<Submittal, 'title' | 'submittal_type' | 'specification_section' | 'supplier_id' | 'contractor' | 'reviewer_id' | 'required_approval_date' | 'client_visible'>
  ): Promise<void> {
    const result = await supabase.from('submittals').update(updates).eq('id', id).select('id').maybeSingle();
    if (!assertNoError(result)) throw new Error('Submittal was not found or you do not have permission to edit it.');
  },

  async startSubmittalReview(id: string): Promise<void> {
    const result = await supabase.rpc('start_submittal_review', {
      p_submittal_id: id,
    });
    assertNoError(result);
  },

  async submitSubmittalRevision(id: string, description: string): Promise<number> {
    const result = await supabase.rpc('submit_submittal_revision', {
      p_submittal_id: id,
      p_description: description || null,
    });
    return assertNoError(result) as number;
  },

  async reviewSubmittal(id: string, decision: SubmittalStatus, comments: string, clientVisible: boolean): Promise<string> {
    const result = await supabase.rpc('review_submittal', {
      p_submittal_id: id,
      p_decision: decision,
      p_comments: comments || null,
      p_client_visible: clientVisible,
    });
    return assertNoError(result) as string;
  },

  async uploadSubmittalAttachment(params: { companyId: string; projectId: string; submittalId: string; revision: number; file: File; userId: string; clientVisible: boolean }): Promise<void> {
    const path = await buildtrackService.uploadFile('project-documents', params.companyId, `${params.projectId}/submittals/${params.submittalId}`, params.file);
    try {
      const result = await supabase.from('submittal_attachments').insert({
        company_id: params.companyId,
        submittal_id: params.submittalId,
        revision_number: params.revision,
        file_name: params.file.name,
        file_path: path,
        file_size: params.file.size,
        mime_type: params.file.type || null,
        client_visible: params.clientVisible,
        uploaded_by: params.userId,
      });
      assertNoError(result);
    } catch (error) {
      await buildtrackService.deleteStorageFile('project-documents', path);
      throw error;
    }
  },

  async getChangeOrders(companyId: string): Promise<import('@/types/advancedConstruction').ProjectChangeOrder[]> {
    const result = await supabase.from('project_change_orders').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    return assertNoError(result) as import('@/types/advancedConstruction').ProjectChangeOrder[];
  },

  async createChangeOrder(payload: Pick<import('@/types/advancedConstruction').ProjectChangeOrder, 'company_id' | 'project_id' | 'title' | 'amount_delta'> & Partial<import('@/types/advancedConstruction').ProjectChangeOrder>): Promise<import('@/types/advancedConstruction').ProjectChangeOrder> {
    const result = await supabase.from('project_change_orders').insert(payload).select().single();
    return assertNoError(result) as import('@/types/advancedConstruction').ProjectChangeOrder;
  },

  async updateChangeOrder(id: string, updates: Partial<import('@/types/advancedConstruction').ProjectChangeOrder>): Promise<void> {
    const result = await supabase.from('project_change_orders').update(updates).eq('id', id).select('id').maybeSingle();
    if (!assertNoError(result)) throw new Error('Change order was not found or you do not have permission to edit it.');
  },

  async submitChangeOrder(id: string): Promise<string> {
    const result = await supabase.rpc('submit_project_change_order', { p_change_order_id: id });
    return assertNoError(result) as string;
  },

  async startChangeOrderReview(id: string): Promise<void> {
    const result = await supabase.rpc('start_project_change_order_review', {
      p_change_order_id: id,
    });
    assertNoError(result);
  },

  async reviewChangeOrder(id: string, decision: 'Approved' | 'Rejected', reason: string): Promise<string> {
    const result = await supabase.rpc('approve_project_change_order', {
      p_change_order_id: id,
      p_decision: decision,
      p_rejection_reason: reason || null,
    });
    return assertNoError(result) as string;
  },

  async implementChangeOrder(id: string): Promise<string> {
    const result = await supabase.rpc('implement_project_change_order', { p_change_order_id: id });
    return assertNoError(result) as string;
  },

  async getPunchList(companyId: string): Promise<PunchListItem[]> {
    const result = await supabase.from('punch_list_items').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    return assertNoError(result) as PunchListItem[];
  },

  async createPunchListItem(payload: Pick<PunchListItem, 'company_id' | 'project_id' | 'location' | 'title' | 'description'> & Partial<PunchListItem>): Promise<PunchListItem> {
    const result = await supabase.from('punch_list_items').insert(payload).select().single();
    return assertNoError(result) as PunchListItem;
  },

  async updatePunchListItem(
    id: string,
    updates: Pick<PunchListItem, 'project_id' | 'location' | 'title' | 'description' | 'floor_or_room' | 'category' | 'priority' | 'severity' | 'responsible_worker_id' | 'responsible_contractor' | 'due_date' | 'target_completion_date' | 'client_visible'>
  ): Promise<void> {
    const result = await supabase.from('punch_list_items').update(updates).eq('id', id).select('id').maybeSingle();
    if (!assertNoError(result)) throw new Error('Punch list item was not found or you do not have permission to edit it.');
  },

  async transitionPunchListItem(id: string, status: PunchListStatus, resolution?: string): Promise<string> {
    const result = await supabase.rpc('transition_punch_list_item', {
      p_item_id: id,
      p_status: status,
      p_resolution: resolution ?? null,
    });
    return assertNoError(result) as string;
  },

  async inspectPunchListItem(id: string, resultValue: 'Passed' | 'Failed', notes: string): Promise<string> {
    const result = await supabase.rpc('record_punch_list_inspection', {
      p_item_id: id,
      p_result: resultValue,
      p_notes: notes || null,
    });
    return assertNoError(result) as string;
  },

  async uploadPunchListAttachment(params: { companyId: string; projectId: string; itemId: string; photoType: string; file: File; userId: string; clientVisible: boolean }): Promise<void> {
    const path = await buildtrackService.uploadFile('site-photos', params.companyId, `${params.projectId}/punch/${params.itemId}`, params.file);
    try {
      const result = await supabase.from('punch_list_attachments').insert({
        company_id: params.companyId,
        punch_list_item_id: params.itemId,
        photo_type: params.photoType,
        file_name: params.file.name,
        file_path: path,
        file_size: params.file.size,
        mime_type: params.file.type || null,
        client_visible: params.clientVisible,
        uploaded_by: params.userId,
      });
      assertNoError(result);
    } catch (error) {
      await buildtrackService.deleteStorageFile('site-photos', path);
      throw error;
    }
  },

  async getClientProjects(): Promise<ClientPortalProject[]> {
    const result = await supabase.rpc('client_portal_projects');
    return assertNoError(result) as ClientPortalProject[];
  },

  async getClientProjectRfis(projectId: string): Promise<Rfi[]> {
    const result = await supabase.from('rfis').select('*').eq('project_id', projectId).order('created_at', { ascending: false });
    return assertNoError(result) as Rfi[];
  },

  async getClientProjectSubmittals(projectId: string): Promise<Submittal[]> {
    const result = await supabase.from('submittals').select('*').eq('project_id', projectId).order('created_at', { ascending: false });
    return assertNoError(result) as Submittal[];
  },

  async getClientProjectChangeOrders(projectId: string): Promise<import('@/types/advancedConstruction').ProjectChangeOrder[]> {
    const result = await supabase.from('project_change_orders').select('*').eq('project_id', projectId).order('created_at', { ascending: false });
    return assertNoError(result) as import('@/types/advancedConstruction').ProjectChangeOrder[];
  },

  async getClientProjectPunchItems(projectId: string): Promise<PunchListItem[]> {
    const result = await supabase.from('punch_list_items').select('*').eq('project_id', projectId).order('created_at', { ascending: false });
    return assertNoError(result) as PunchListItem[];
  },

  async getClientProjectDocuments(projectId: string): Promise<ProjectDocument[]> {
    const result = await supabase
      .from('project_documents')
      .select('id,company_id,project_id,title,category,file_name,file_path,file_size,mime_type,uploaded_by,created_at')
      .eq('project_id', projectId)
      .eq('client_visible', true)
      .order('created_at', { ascending: false });
    return assertNoError(result) as ProjectDocument[];
  },

  async getClientProjectComments(companyId: string, projectId: string): Promise<Array<{ id: string; user_id: string; target_type: string; target_id: string | null; comment: string; created_at: string }>> {
    const result = await supabase
      .from('client_comments')
      .select('id,user_id,target_type,target_id,comment,created_at')
      .eq('company_id', companyId)
      .eq('project_id', projectId)
      .order('created_at', { ascending: true });
    return assertNoError(result) as Array<{ id: string; user_id: string; target_type: string; target_id: string | null; comment: string; created_at: string }>;
  },

  async getClientApprovals(projectId: string): Promise<Array<{ id: string; change_order_id: string; decision: 'Approved' | 'Rejected'; comments: string | null }>> {
    const result = await supabase
      .from('client_approvals')
      .select('id,change_order_id,decision,comments')
      .eq('project_id', projectId);
    return assertNoError(result) as Array<{ id: string; change_order_id: string; decision: 'Approved' | 'Rejected'; comments: string | null }>;
  },

  async grantClientProjectAccessByEmail(params: { companyId: string; projectId: string; email: string; canComment: boolean; canReviewChangeOrders: boolean }): Promise<string> {
    const result = await supabase.rpc('grant_client_project_access_by_email', {
      p_company_id: params.companyId,
      p_project_id: params.projectId,
      p_client_email: params.email.trim(),
      p_can_comment: params.canComment,
      p_can_review_change_orders: params.canReviewChangeOrders,
    });
    return assertNoError(result) as string;
  },

  async getClientProjectAccess(companyId?: string): Promise<ClientProjectAccess[]> {
    let request = supabase.from('client_project_access').select('*').order('created_at', { ascending: false });
    if (companyId) request = request.eq('company_id', companyId);
    const result = await request;
    return assertNoError(result) as ClientProjectAccess[];
  },

  async grantClientProjectAccess(payload: Omit<ClientProjectAccess, 'id' | 'created_at' | 'created_by'> & { created_by: string }): Promise<ClientProjectAccess> {
    const result = await supabase.from('client_project_access').insert(payload).select().single();
    return assertNoError(result) as ClientProjectAccess;
  },

  async revokeClientProjectAccess(id: string): Promise<void> {
    const result = await supabase.from('client_project_access').update({ is_active: false }).eq('id', id).select('id').maybeSingle();
    if (!assertNoError(result)) throw new Error('Client access was not found or you do not have permission to revoke it.');
  },

  async updateClientProjectAccessPermissions(
    id: string,
    companyId: string,
    permissions: Pick<ClientProjectAccess, 'can_comment' | 'can_review_change_orders'>
  ): Promise<void> {
    const result = await supabase
      .from('client_project_access')
      .update(permissions)
      .eq('id', id)
      .eq('company_id', companyId)
      .select('id')
      .maybeSingle();
    if (!assertNoError(result)) throw new Error('Client access was not found or you do not have permission to edit it.');
  },

  async addClientComment(payload: { company_id: string; project_id: string; user_id: string; target_type: string; target_id: string | null; comment: string }): Promise<void> {
    const result = await supabase.from('client_comments').insert(payload);
    assertNoError(result);
  },

  async getClientComments(companyId: string, projectId: string): Promise<Array<{ id: string; user_id: string; target_type: string; target_id: string | null; comment: string; created_at: string }>> {
    const result = await supabase
      .from('client_comments')
      .select('id,user_id,target_type,target_id,comment,created_at')
      .eq('company_id', companyId)
      .eq('project_id', projectId)
      .order('created_at', { ascending: true });
    return assertNoError(result) as Array<{ id: string; user_id: string; target_type: string; target_id: string | null; comment: string; created_at: string }>;
  },

  async recordClientApproval(payload: { company_id: string; project_id: string; change_order_id: string; user_id: string; decision: 'Approved' | 'Rejected'; comments: string; idempotency_key: string }): Promise<void> {
    const result = await supabase.from('client_approvals').insert(payload);
    assertNoError(result);
  },

  async syncOfflinePunchDraft(draft: OfflinePunchDraft): Promise<string> {
    const result = await supabase.rpc('create_offline_punch_list_item', {
      p_company_id: draft.companyId,
      p_project_id: draft.projectId,
      p_idempotency_key: draft.idempotencyKey,
      p_title: draft.title,
      p_description: draft.description,
      p_location: draft.location,
      p_floor_or_room: draft.floorOrRoom || null,
      p_priority: draft.priority,
      p_due_date: draft.dueDate,
    });
    return assertNoError(result) as string;
  },
};

export type { ChangeOrderStatus };
