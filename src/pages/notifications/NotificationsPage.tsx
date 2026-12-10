import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useNotifications } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function NotificationsPage() {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: notifications = [] } = useNotifications();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const filtered = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications),
    [notifications, filter]
  );

  const handleMarkAllRead = async () => {
    if (!activeCompany) return;
    await buildtrackService.markAllNotificationsRead(activeCompany.id);
    await invalidateAll();
    toast.success('All notifications marked as read.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Real-time alerts for low stock, budget overruns, overdue tasks, goods receipts, and safety issues."
        actions={
          <div className="flex gap-2">
            <Button variant={filter === 'all' ? 'primary' : 'outline'} size="sm" onClick={() => setFilter('all')}>
              All ({notifications.length})
            </Button>
            <Button variant={filter === 'unread' ? 'primary' : 'outline'} size="sm" onClick={() => setFilter('unread')}>
              Unread ({notifications.filter((n) => !n.is_read).length})
            </Button>
            <Button variant="accent" size="sm" icon={<CheckCheck className="h-4 w-4" />} onClick={handleMarkAllRead}>
              Mark All Read
            </Button>
          </div>
        }
      />

      <div className="space-y-3">
        {filtered.map((n) => (
          <div
            key={n.id}
            className={`bt-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
              !n.is_read ? 'border-l-4 border-l-accent-500' : 'opacity-85'
            }`}
          >
            <div
              className="cursor-pointer"
              onClick={async () => {
                if (!n.is_read) {
                  await buildtrackService.markNotificationRead(n.id, true);
                  await invalidateAll();
                }
                if (n.link_path) navigate(n.link_path);
              }}
            >
              <div className="flex items-center gap-2">
                <Badge>{n.type}</Badge>
                <span className="text-xs text-slate-400">{formatDateTime(n.created_at)}</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-navy-900 dark:text-white">{n.title}</p>
              <p className="text-xs text-slate-500">{n.message}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!n.is_read && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await buildtrackService.markNotificationRead(n.id, true);
                    await invalidateAll();
                  }}
                >
                  Mark Read
                </Button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await buildtrackService.deleteNotification(n.id);
                  await invalidateAll();
                  toast.info('Notification deleted.');
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Delete notification"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="bt-card py-12 text-center text-sm text-slate-500">
            <Bell className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            No notifications to display.
          </div>
        )}
      </div>
    </div>
  );
}
