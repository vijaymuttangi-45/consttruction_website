import React, { useMemo, useState } from 'react';
import { Download, FileText, Plus, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useDocuments, useInvalidateAll, useProjects } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatFileSize } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { DocumentCategory, ProjectDocument } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';

const DOC_CATEGORIES: DocumentCategory[] = [
  'Project Agreements',
  'Bills',
  'Invoices',
  'Drawings',
  'Purchase Orders',
  'Site Photographs',
  'Safety Documents',
  'Other Files',
];

export function DocumentsPage() {
  const { activeCompany, activeRole, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: documents = [] } = useDocuments();
  const { data: projects = [] } = useProjects();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | DocumentCategory>('All');
  const [projFilter, setProjFilter] = useState('All');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectDocument | null>(null);

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Drawings');
  const [file, setFile] = useState<File | null>(null);

  const canUpload = permissions.canUploadDocuments(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (catFilter !== 'All' && d.category !== catFilter) return false;
      if (projFilter !== 'All' && d.project_id !== projFilter) return false;
      if (!q) return true;
      return `${d.title} ${d.file_name} ${d.category}`.toLowerCase().includes(q);
    });
  }, [documents, search, catFilter, projFilter]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !file) {
      toast.error('Please select a file.');
      return;
    }
    const targetProject = projectId || projects[0]?.id;
    if (!targetProject) {
      toast.error('Create a project first before uploading documents.');
      return;
    }
    setUploading(true);
    try {
      await buildtrackService.createDocument({
        companyId: activeCompany.id,
        projectId: targetProject,
        title: title.trim() || file.name,
        category,
        file,
        uploadedBy: user?.id,
        actorName: profile?.full_name,
      });
      await invalidateAll();
      toast.success('Document uploaded to secure Supabase Storage.');
      setUploadOpen(false);
      setTitle('');
      setFile(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: ProjectDocument) => {
    try {
      const signed = await buildtrackService.getSignedUrl('project-documents', doc.file_path);
      window.open(signed, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await buildtrackService.deleteDocument(deleteTarget, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success('Document deleted.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Management"
        subtitle="Securely store agreements, CAD drawings, invoices, POs, and safety files with signed URL access."
        actions={
          canUpload && (
            <Button
              variant="accent"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setProjectId(projects[0]?.id || '');
                setUploadOpen(true);
              }}
            >
              Upload Document
            </Button>
          )
        }
      />

      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className="bt-input pl-9" />
        </div>
        <select value={projFilter} onChange={(e) => setProjFilter(e.target.value)} className="bt-input sm:w-48">
          <option value="All">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as 'All' | DocumentCategory)} className="bt-input sm:w-52">
          <option value="All">All Categories</option>
          {DOC_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-7 w-7" />}
          title="No Documents Uploaded"
          description="Upload project drawings, agreements, bills, and invoices linked to your construction sites."
          actionLabel={canUpload ? 'Upload Document' : undefined}
          onAction={canUpload ? () => setUploadOpen(true) : undefined}
        />
      ) : (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Document Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Size & Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold">{d.title}</p>
                    <p className="text-xs text-slate-500">{d.file_name}</p>
                  </td>
                  <td className="px-4 py-3"><Badge>{d.category}</Badge></td>
                  <td className="px-4 py-3">{d.project?.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatFileSize(d.file_size)} • {formatDate(d.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <Button size="sm" variant="outline" icon={<Download className="h-3.5 w-3.5" />} onClick={() => handleDownload(d)}>
                        Preview / Download
                      </Button>
                      {canUpload && (
                        <button type="button" onClick={() => setDeleteTarget(d)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Project Document" size="md">
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="bt-label">Document Title</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Structural Slab Drawing — Rev 2" className="bt-input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Project</label>
              <select required value={projectId} onChange={(e) => setProjectId(e.target.value)} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} className="bt-input">
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="bt-label">Select File (Max 20 MB)</label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 p-4 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              <Upload className="h-4 w-4" />
              {file ? file.name : 'Choose PDF, Drawing, Image, or Spreadsheet'}
              <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="hidden" />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={uploading}>Upload</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Document"
        description={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
