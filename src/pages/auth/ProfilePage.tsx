import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, KeyRound, LogOut, Save, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { buildtrackService } from '@/services/buildtrackService';
import { ROLE_LABELS } from '@/utils/permissions';
import { PageHeader } from '@/components/common/EmptyState';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export function ProfilePage() {
  const { user, profile, activeCompany, activeRole, refreshAuthData, signOut } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
    if (profile?.avatar_url) {
      buildtrackService
        .getSignedUrl('profile-images', profile.avatar_url)
        .then(setAvatarPreview)
        .catch(() => setAvatarPreview(null));
    }
  }, [profile]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const path = await buildtrackService.uploadFile('profile-images', user.id, 'avatar', file);
      await buildtrackService.updateProfile(user.id, { avatar_url: path });
      const signed = await buildtrackService.getSignedUrl('profile-images', path);
      setAvatarPreview(signed);
      await refreshAuthData();
      toast.success('Profile photo updated.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await buildtrackService.updateProfile(user.id, { full_name: fullName.trim(), phone: phone.trim() });
      await refreshAuthData();
      toast.success('Profile saved successfully.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setChangingPwd(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setChangingPwd(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    toast.success('Password changed successfully.');
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="My Profile"
        subtitle="Manage your personal information, password, and company workspace details."
        actions={
          <Button variant="outline" icon={<LogOut className="h-4 w-4" />} onClick={handleLogout}>
            Logout
          </Button>
        }
      />

      <div className="grid gap-6 md:grid-cols-3">
        <div className="bt-card flex flex-col items-center p-6 text-center">
          <div className="relative h-24 w-24 overflow-hidden rounded-full bg-navy-900 text-white ring-4 ring-navy-100 dark:ring-navy-800">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Profile" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-bold">
                {profile?.full_name?.[0]?.toUpperCase() || <UserIcon className="h-8 w-8" />}
              </div>
            )}
          </div>
          <label className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Camera className="h-3.5 w-3.5" />
            Upload Photo
            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </label>
          <h2 className="mt-4 text-lg font-bold text-navy-900 dark:text-white">{profile?.full_name}</h2>
          <p className="text-xs text-slate-500">{profile?.email}</p>
          <div className="mt-3">
            <Badge tone="navy">{activeRole ? ROLE_LABELS[activeRole] : 'Member'}</Badge>
          </div>
          <div className="mt-5 w-full rounded-xl bg-slate-50 p-3.5 text-left text-xs dark:bg-slate-800">
            <p className="font-semibold uppercase tracking-wider text-slate-400">Company</p>
            <p className="mt-1 font-bold text-navy-900 dark:text-white">{activeCompany?.name || '—'}</p>
            {activeCompany?.gst_number && <p className="mt-0.5 text-slate-500">GSTIN: {activeCompany.gst_number}</p>}
          </div>
        </div>

        <div className="space-y-6 md:col-span-2">
          <form onSubmit={handleSaveProfile} className="bt-card space-y-4 p-6">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Edit Profile</h3>
            <div>
              <label className="bt-label">Full Name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Email Address</label>
              <input type="email" disabled value={profile?.email || ''} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Phone Number</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="bt-input" />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={saving} icon={<Save className="h-4 w-4" />}>
                Save Changes
              </Button>
            </div>
          </form>

          <form onSubmit={handleChangePassword} className="bt-card space-y-4 p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-navy-900 dark:text-white">
              <KeyRound className="h-4 w-4 text-accent-500" />
              Change Password
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="bt-label">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="bt-input"
                />
              </div>
              <div>
                <label className="bt-label">Confirm Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  className="bt-input"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="accent" loading={changingPwd}>
                Update Password
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
