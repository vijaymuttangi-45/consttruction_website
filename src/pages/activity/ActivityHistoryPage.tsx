import { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useAuditLogs } from '@/hooks/useCompanyData';
import { formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { PageHeader } from '@/components/common/EmptyState';

export function ActivityHistoryPage() {
  const { data: logs = [] } = useAuditLogs();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All');

  const modules = useMemo(() => ['All', ...Array.from(new Set(logs.map((l) => l.module)))], [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== 'All' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return `${l.action} ${l.module} ${l.record_label || ''} ${l.actor_name || ''}`.toLowerCase().includes(q);
    });
  }, [logs, search, moduleFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity History & Audit Log"
        subtitle="Immutable compliance log protected by database RLS against editing or deletion."
      />

      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search actions, actors, or records..." className="bt-input pl-9" />
        </div>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="bt-input sm:w-48">
          {modules.map((m) => (
            <option key={m} value={m}>Module: {m}</option>
          ))}
        </select>
      </div>

      <div className="bt-card divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.map((log) => (
          <div key={log.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone="navy">{log.module}</Badge>
                <span className="text-sm font-bold text-navy-900 dark:text-white">{log.action}</span>
                {log.record_label && <span className="text-xs font-medium text-accent-600">— {log.record_label}</span>}
              </div>
              <span className="text-xs text-slate-400">{formatDateTime(log.created_at)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Performed by: {log.actor_name || 'System'}</p>
            {(log.previous_values || log.new_values) && (
              <div className="mt-2 grid gap-2 text-[11px] sm:grid-cols-2">
                {log.previous_values && (
                  <pre className="overflow-x-auto rounded-lg bg-slate-50 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Prev: {JSON.stringify(log.previous_values)}
                  </pre>
                )}
                {log.new_values && (
                  <pre className="overflow-x-auto rounded-lg bg-slate-50 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    New: {JSON.stringify(log.new_values)}
                  </pre>
                )}
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            <History className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            No audit events recorded yet.
          </div>
        )}
      </div>
    </div>
  );
}
