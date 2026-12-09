'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Users,
  FileText,
  Activity,
  Settings,
  ClipboardList,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Ban,
  RotateCcw,
  Trash2,
  Eye,
  Edit2,
  Database,
  Cpu,
  Server,
  Lock,
  ChevronLeft,
  ChevronRight,
  X,
  FolderGit2,
  Flag,
} from 'lucide-react';
import { User, AuditLog, AIRequestLog, SystemErrorLog, ContentReport, PlatformSettings, ActivityLog } from '@/lib/db/types';

type AdminTab = 'overview' | 'users' | 'content' | 'monitoring' | 'settings' | 'audit';

interface AdminPanelProps {
  currentUser: User | null;
  onExitAdmin?: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ currentUser, onExitAdmin }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Overview state
  const [overviewData, setOverviewData] = useState<any>(null);

  // Users state
  const [usersList, setUsersList] = useState<any[]>([]);
  const [usersPagination, setUsersPagination] = useState({ total: 0, page: 1, limit: 12, totalPages: 1 });
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [selectedUserDetail, setSelectedUserDetail] = useState<{
    user: User;
    projects: any[];
    activities: ActivityLog[];
  } | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserInst, setEditUserInst] = useState('');
  const [editUserField, setEditUserField] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<any | null>(null);

  // Content state
  const [contentData, setContentData] = useState<any>(null);
  const [contentSearch, setContentSearch] = useState('');

  // Monitoring state
  const [monitoringData, setMonitoringData] = useState<any>(null);

  // Settings state
  const [settingsData, setSettingsData] = useState<PlatformSettings | null>(null);
  const [settingsProviders, setSettingsProviders] = useState<any[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditPagination, setAuditPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load admin overview');
      setOverviewData(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async (page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
      });
      if (userSearch.trim()) params.set('search', userSearch.trim());
      if (userRoleFilter !== 'all') params.set('role', userRoleFilter);
      if (userStatusFilter !== 'all') params.set('status', userStatusFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      setUsersList(data.users || []);
      setUsersPagination(data.pagination || { total: 0, page: 1, limit: 12, totalPages: 1 });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [userSearch, userRoleFilter, userStatusFilter]);

  const fetchContent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (contentSearch.trim()) params.set('search', contentSearch.trim());
      const res = await fetch(`/api/admin/content?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load content governance');
      setContentData(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [contentSearch]);

  const fetchMonitoring = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/monitoring', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load system monitoring');
      setMonitoringData(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load platform settings');
      setSettingsData(data.settings);
      setSettingsProviders(data.providers || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async (page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (auditActionFilter !== 'all') params.set('action', auditActionFilter);
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load audit logs');
      setAuditLogs(data.logs || []);
      setAuditPagination(data.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auditActionFilter]);

  useEffect(() => {
    if (currentUser?.role !== 'ADMIN') return;
    if (activeTab === 'overview') fetchOverview();
    else if (activeTab === 'users') fetchUsers(1);
    else if (activeTab === 'content') fetchContent();
    else if (activeTab === 'monitoring') fetchMonitoring();
    else if (activeTab === 'settings') fetchSettings();
    else if (activeTab === 'audit') fetchAuditLogs(1);
  }, [activeTab, currentUser?.role, fetchOverview, fetchUsers, fetchContent, fetchMonitoring, fetchSettings, fetchAuditLogs]);

  // Guard for non-admin view
  if (!currentUser || currentUser.role !== 'ADMIN') {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#0f1422] text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Administrator Access Required
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          This administrative console is protected by server-side role-based access control (RBAC). Sign in with an authorized <code className="font-mono text-xs bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">ADMIN</code> account to continue.
        </p>
        {onExitAdmin && (
          <button
            onClick={onExitAdmin}
            className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Return to Research Workspace
          </button>
        )}
      </div>
    );
  }

  // Admin user mutation actions
  const handleInspectUser = async (userId: string) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to inspect user');
      setSelectedUserDetail(data);
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  const handlePatchUser = async (userId: string, payload: Record<string, unknown>, successMsg: string) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      showToast('success', successMsg);
      fetchUsers(usersPagination.page);
      if (selectedUserDetail?.user.id === userId) {
        handleInspectUser(userId);
      }
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    await handlePatchUser(
      editingUser.id,
      { name: editUserName, institution: editUserInst, fieldOfStudy: editUserField },
      `Updated profile for ${editUserName}`
    );
    setEditingUser(null);
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    try {
      const res = await fetch(`/api/admin/users/${confirmDeleteUser.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');
      showToast('success', data.message || 'Account deleted');
      setConfirmDeleteUser(null);
      if (selectedUserDetail?.user.id === confirmDeleteUser.id) setSelectedUserDetail(null);
      fetchUsers(usersPagination.page);
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsData) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save settings');
      setSettingsData(data.settings);
      showToast('success', 'Platform settings updated and recorded in audit log.');
    } catch (err: any) {
      showToast('error', err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleModerateReport = async (reportId: string, status: string) => {
    try {
      const res = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionType: 'moderate_report', reportId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update report');
      showToast('success', `Report marked as ${status}`);
      fetchContent();
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  const handleTogglePublicProject = async (projectId: string, isDemo: boolean) => {
    try {
      const res = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionType: 'toggle_public_resource', projectId, isDemo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update visibility');
      showToast('success', isDemo ? 'Project enabled as shared public resource' : 'Project restricted to owner');
      fetchContent();
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: Shield },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'content', label: 'Content & Moderation', icon: FileText },
    { id: 'monitoring', label: 'AI & System Health', icon: Activity },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
    { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Header Banner */}
      <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Platform Administration Console
              </h1>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-semibold">
                ADMIN RBAC
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Live database telemetry, user governance, AI reliability monitoring, and immutable audit logs.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              if (activeTab === 'overview') fetchOverview();
              else if (activeTab === 'users') fetchUsers(usersPagination.page);
              else if (activeTab === 'content') fetchContent();
              else if (activeTab === 'monitoring') fetchMonitoring();
              else if (activeTab === 'settings') fetchSettings();
              else fetchAuditLogs(auditPagination.page);
            }}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center space-x-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {onExitAdmin && (
            <button
              onClick={onExitAdmin}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Researcher Workspace
            </button>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Admin Sub-Navigation */}
      <div className="flex items-center space-x-1 overflow-x-auto pb-1 border-b border-zinc-200 dark:border-zinc-800">
        {navItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-t-lg text-xs font-medium flex items-center space-x-2 transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
                active
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && overviewData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800">
              <p className="text-[11px] font-mono uppercase text-zinc-500">Registered Users</p>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {overviewData.stats.users.total}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {overviewData.stats.users.active} active · {overviewData.stats.users.suspended} suspended · {overviewData.stats.users.inactive} inactive
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800">
              <p className="text-[11px] font-mono uppercase text-zinc-500">Research Content</p>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {overviewData.stats.papers.total}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {overviewData.stats.papers.uploaded} uploaded PDFs · {overviewData.stats.projects} projects
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800">
              <p className="text-[11px] font-mono uppercase text-zinc-500">AI Requests Logged</p>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {overviewData.stats.ai.totalRequests}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {overviewData.stats.ai.failedRequests} failed · {overviewData.stats.ai.averageLatencyMs}ms avg
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800">
              <p className="text-[11px] font-mono uppercase text-zinc-500">Database & Health</p>
              <div className="flex items-center space-x-2 mt-1">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    overviewData.health.database.connected ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <p className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {overviewData.health.database.connected ? 'Operational' : 'Degraded'}
                </p>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                SQLite {overviewData.health.database.latencyMs}ms · {overviewData.stats.openReports} open reports
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Registrations */}
            <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Recent Registrations</h3>
                <button
                  onClick={() => setActiveTab('users')}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Manage All
                </button>
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {overviewData.recentUsers.map((u: User) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{u.name}</p>
                      <p className="text-[11px] text-zinc-500 truncate">{u.email}</p>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          u.role === 'ADMIN'
                            ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {u.role}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          u.status === 'active'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Platform Activity */}
            <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Recent Platform Activity</h3>
              {overviewData.recentActivities.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No platform activities logged yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-72 overflow-y-auto">
                  {overviewData.recentActivities.map((act: ActivityLog) => (
                    <div key={act.id} className="py-2 text-xs flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200 truncate">{act.title}</p>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          {act.type} · {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchUsers(1)}
                placeholder="Search by name, email, institution, or field..."
                className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
            >
              <option value="all">All Roles</option>
              <option value="USER">USER</option>
              <option value="ADMIN">ADMIN</option>
            </select>

            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>

            <button
              onClick={() => fetchUsers(1)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Apply
            </button>
          </div>

          {/* Users Table */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Researcher</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Workspace</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">{u.name}</p>
                      <p className="text-[11px] text-zinc-500">{u.email}</p>
                      <p className="text-[10px] text-zinc-400">{u.institution}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        disabled={u.id === currentUser.id}
                        onChange={(e) =>
                          handlePatchUser(u.id, { role: e.target.value }, `Updated ${u.email} role to ${e.target.value}`)
                        }
                        className="text-[11px] font-mono px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 disabled:opacity-50"
                      >
                        <option value="USER">USER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-semibold ${
                          u.status === 'active'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : u.status === 'suspended'
                            ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400 font-mono">
                      {u.stats?.projectCount || 0} proj · {u.stats?.uploadedPapersCount || 0} PDFs
                    </td>
                    <td className="px-4 py-3 text-zinc-500">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end space-x-1">
                        <button
                          onClick={() => handleInspectUser(u.id)}
                          title="Inspect Activity & Details"
                          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingUser(u);
                            setEditUserName(u.name);
                            setEditUserInst(u.institution || '');
                            setEditUserField(u.fieldOfStudy || '');
                          }}
                          title="Edit Permitted Profile Fields"
                          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== currentUser.id && (
                          <>
                            {u.status === 'active' ? (
                              <button
                                onClick={() => handlePatchUser(u.id, { status: 'suspended' }, `Suspended ${u.email}`)}
                                title="Suspend Account"
                                className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handlePatchUser(u.id, { status: 'active' }, `Restored ${u.email}`)}
                                title="Restore / Activate Account"
                                className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => setConfirmDeleteUser(u)}
                              title="Delete Account"
                              className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
              <span>
                Showing {usersList.length} of {usersPagination.total} users (Page {usersPagination.page} of{' '}
                {usersPagination.totalPages})
              </span>
              <div className="flex items-center space-x-2">
                <button
                  disabled={usersPagination.page <= 1}
                  onClick={() => fetchUsers(usersPagination.page - 1)}
                  className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={usersPagination.page >= usersPagination.totalPages}
                  onClick={() => fetchUsers(usersPagination.page + 1)}
                  className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* User Details & Activity Drawer */}
          {selectedUserDetail && (
            <div className="bg-white dark:bg-[#0f1422] border border-blue-200 dark:border-blue-900/60 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {selectedUserDetail.user.name} ({selectedUserDetail.user.email})
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {selectedUserDetail.user.institution} · {selectedUserDetail.user.fieldOfStudy}
                  </p>
                </div>
                <button onClick={() => setSelectedUserDetail(null)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <p className="font-semibold text-zinc-700 dark:text-zinc-300">Owned Projects ({selectedUserDetail.projects.length})</p>
                  {selectedUserDetail.projects.length === 0 ? (
                    <p className="text-zinc-500">No private projects created.</p>
                  ) : (
                    selectedUserDetail.projects.map((p) => (
                      <div key={p.id} className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">{p.title}</p>
                        <p className="text-[11px] text-zinc-500">{p.paperCount} papers · {p.researchField}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="space-y-2">
                  <p className="font-semibold text-zinc-700 dark:text-zinc-300">Activity History ({selectedUserDetail.activities.length})</p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {selectedUserDetail.activities.length === 0 ? (
                      <p className="text-zinc-500">No recorded activity yet.</p>
                    ) : (
                      selectedUserDetail.activities.map((a) => (
                        <div key={a.id} className="p-2 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                          <p className="font-medium text-zinc-800 dark:text-zinc-200">{a.title}</p>
                          <p className="text-[10px] text-zinc-500 font-mono">
                            {a.type} · {new Date(a.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESEARCH CONTENT & MODERATION */}
      {activeTab === 'content' && contentData && (
        <div className="space-y-6">
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 flex items-center space-x-2.5">
            <Lock className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>{contentData.privacyNotice}</span>
          </div>

          {/* Search */}
          <div className="flex gap-2">
            <input
              type="text"
              value={contentSearch}
              onChange={(e) => setContentSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchContent()}
              placeholder="Filter platform projects or uploaded papers by title..."
              className="flex-1 px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
            <button
              onClick={fetchContent}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              Filter
            </button>
          </div>

          {/* Reported Content Queue */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center space-x-2">
              <Flag className="w-4 h-4 text-amber-500" />
              <span>Reported Content Queue ({contentData.reports?.length || 0})</span>
            </h3>
            {!contentData.reports || contentData.reports.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">No content reports submitted.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {contentData.reports.map((rep: ContentReport) => (
                  <div key={rep.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        [{rep.targetType}] {rep.targetTitle || rep.targetId}
                      </p>
                      <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">{rep.reason}</p>
                      <p className="text-[10px] text-zinc-400 font-mono mt-0.5">
                        Reporter: {rep.reporterEmail || rep.reporterId} · Status: {rep.status}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleModerateReport(rep.id, 'resolved')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        onClick={() => handleModerateReport(rep.id, 'dismissed')}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-[11px] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Projects Metadata & Public Resource Controls */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center space-x-2">
              <FolderGit2 className="w-4 h-4 text-blue-500" />
              <span>Research Projects Metadata ({contentData.projectsTotal})</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase text-zinc-500">
                  <tr>
                    <th className="py-2 pr-4">Project Title</th>
                    <th className="py-2 pr-4">Owner</th>
                    <th className="py-2 pr-4">Papers</th>
                    <th className="py-2 pr-4">Visibility</th>
                    <th className="py-2 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {contentData.projects.map((p: any) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100">{p.title}</td>
                      <td className="py-2.5 pr-4 text-zinc-500">{p.ownerEmail || 'System'}</td>
                      <td className="py-2.5 pr-4 font-mono">{p.paperCount}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                            p.isDemo
                              ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {p.isDemo ? 'Shared Public' : 'Private'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleTogglePublicProject(p.id, !p.isDemo)}
                          className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {p.isDemo ? 'Set Private' : 'Make Shared'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paper Upload Activity Metadata */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Platform Papers & Upload Metadata ({contentData.papersTotal})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase text-zinc-500">
                  <tr>
                    <th className="py-2 pr-4">Title</th>
                    <th className="py-2 pr-4">Source</th>
                    <th className="py-2 pr-4">Owner</th>
                    <th className="py-2 pr-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {contentData.papers.map((pa: any) => (
                    <tr key={pa.id}>
                      <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100 max-w-md truncate">
                        {pa.title}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-zinc-500">{pa.sourceProvider}</td>
                      <td className="py-2.5 pr-4 text-zinc-500">{pa.ownerEmail || 'Demo'}</td>
                      <td className="py-2.5 pr-4 font-mono text-emerald-600 dark:text-emerald-400">
                        {pa.processingStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AI & SYSTEM MONITORING */}
      {activeTab === 'monitoring' && monitoringData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="flex items-center space-x-2 text-zinc-500 text-xs font-mono uppercase">
                <Database className="w-4 h-4 text-blue-500" />
                <span>Database Connectivity</span>
              </div>
              <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                {monitoringData.database.connected ? 'Connected' : 'Error'} ({monitoringData.database.latencyMs}ms)
              </p>
              <p className="text-[11px] text-zinc-500">{monitoringData.database.engine}</p>
              <p className="text-[10px] font-mono text-zinc-400">
                PostgreSQL DATABASE_URL: {monitoringData.database.postgresConfigured ? 'Configured' : 'Not configured (using SQLite)'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="flex items-center space-x-2 text-zinc-500 text-xs font-mono uppercase">
                <Cpu className="w-4 h-4 text-emerald-500" />
                <span>AI Request Telemetry</span>
              </div>
              <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                {monitoringData.aiStats.totalRequests} total ({monitoringData.aiStats.failedRequests} failed)
              </p>
              <p className="text-[11px] text-zinc-500">
                Avg latency: {monitoringData.aiStats.averageLatencyMs}ms
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="flex items-center space-x-2 text-zinc-500 text-xs font-mono uppercase">
                <Server className="w-4 h-4 text-amber-500" />
                <span>Background Workers</span>
              </div>
              <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">Not Configured</p>
              <p className="text-[11px] text-zinc-500">
                PDF extraction & RAG run inline synchronously. PDF errors: {monitoringData.errors.pdfProcessing.length}
              </p>
            </div>
          </div>

          {/* AI Provider Configuration Matrix */}
          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              AI Provider Environment Status (Server-Side Only)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {monitoringData.providers.map((p: any) => (
                <div key={p.name} className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{p.name}</span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        p.configured
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {p.configured ? 'Configured' : 'Unconfigured'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">Model: {p.model}</p>
                  <p className="text-[10px] font-mono text-zinc-400">Env: {p.envVar}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Error Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                PDF Processing Failures ({monitoringData.errors.pdfProcessing.length})
              </h3>
              {monitoringData.errors.pdfProcessing.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No PDF processing failures recorded.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {monitoringData.errors.pdfProcessing.map((e: SystemErrorLog) => (
                    <div key={e.id} className="p-2.5 rounded-lg bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs">
                      <p className="font-medium text-red-800 dark:text-red-300">{e.message}</p>
                      <p className="text-[10px] font-mono text-zinc-500 mt-0.5">{new Date(e.createdAt).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Recent AI Request Log ({monitoringData.recentAIRequests.length})
              </h3>
              {monitoringData.recentAIRequests.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No AI requests logged yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {monitoringData.recentAIRequests.map((req: AIRequestLog) => (
                    <div key={req.id} className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {req.task} · {req.model}
                        </p>
                        <p className="text-[10px] font-mono text-zinc-500">
                          {req.latencyMs}ms · {new Date(req.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                          req.status === 'success'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PLATFORM SETTINGS */}
      {activeTab === 'settings' && settingsData && (
        <form onSubmit={handleSaveSettings} className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5 max-w-3xl">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Platform Governance & Configuration</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-300">Platform Name</label>
              <input
                type="text"
                value={settingsData.platformName}
                onChange={(e) => setSettingsData({ ...settingsData, platformName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-300">Max PDF Upload Size (MB)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={settingsData.maxUploadSizeMb}
                onChange={(e) => setSettingsData({ ...settingsData, maxUploadSizeMb: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <label className="font-semibold text-zinc-700 dark:text-zinc-300">Global Announcement Banner (optional)</label>
            <input
              type="text"
              value={settingsData.announcementBanner || ''}
              onChange={(e) => setSettingsData({ ...settingsData, announcementBanner: e.target.value })}
              placeholder="e.g. Scheduled maintenance Sunday 02:00 UTC"
              className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-3 pt-2 text-xs">
            {[
              {
                key: 'allowRegistration',
                label: 'Allow New User Registrations',
                desc: 'Disable to restrict platform access to existing researcher accounts.',
              },
              {
                key: 'maintenanceMode',
                label: 'Maintenance Mode',
                desc: 'Blocks non-administrator logins while maintenance is underway.',
              },
              {
                key: 'notificationsEnabled',
                label: 'Platform Notifications',
                desc: 'Dispatch automated indexing and security notifications to users.',
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-start justify-between p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
              >
                <div>
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">{toggle.label}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{toggle.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean((settingsData as any)[toggle.key])}
                  onChange={(e) => setSettingsData({ ...settingsData, [toggle.key]: e.target.checked })}
                  className="mt-1 rounded text-blue-600"
                />
              </label>
            ))}
          </div>

          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
            <strong>Secret Security Policy:</strong> API keys ({settingsProviders.map((p) => p.envVar).join(', ')}) are configured exclusively via server environment variables and are never stored in the database.
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 6: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
            >
              <option value="all">All Administrative Actions</option>
              <option value="user_role_changed">Role Changes</option>
              <option value="user_suspended">Account Suspensions</option>
              <option value="user_restored">Account Restorations</option>
              <option value="user_deleted">Account Deletions</option>
              <option value="settings_updated">Platform Settings Changes</option>
              <option value="content_moderated">Content Moderation</option>
              <option value="report_resolved">Report Resolutions</option>
            </select>
            <span className="text-xs text-zinc-500 font-mono">{auditPagination.total} total events</span>
          </div>

          <div className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                      No administrative audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">{log.actorName}</p>
                        <p className="text-[10px] text-zinc-500">{log.actorEmail}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {log.targetLabel || log.targetId}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-zinc-500 max-w-xs truncate">
                        {JSON.stringify(log.metadata || {})}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUserEdit}
            className="bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Edit Researcher Profile ({editingUser.email})
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Institution</label>
                <input
                  type="text"
                  value={editUserInst}
                  onChange={(e) => setEditUserInst(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">Field of Study</label>
                <input
                  type="text"
                  value={editUserField}
                  onChange={(e) => setEditUserField(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f1422] border border-red-200 dark:border-red-900/60 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
              <XCircle className="w-5 h-5" />
              <h3 className="text-sm font-semibold">Confirm Permanent Account Deletion</h3>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Are you sure you want to permanently delete <strong>{confirmDeleteUser.name}</strong> (
              <span className="font-mono">{confirmDeleteUser.email}</span>)? All private research projects, uploaded papers, and saved collections owned by this user will be removed. This action is recorded in the audit log.
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setConfirmDeleteUser(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteUser}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
