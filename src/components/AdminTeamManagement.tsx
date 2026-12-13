import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { AppUser, UserRole, UserPermissions, Language, ActivityLogEntry } from '../types';
import { translations } from '../utils/translations';
import {
  ADMIN_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  getEffectivePermissions,
} from '../utils/permissions';
import { formatInvoiceCreatedDateTime, getLocalTodayYmd } from '../utils/interconnection';
import { readPersistedSubState, writePersistedSubState } from '../utils/tabPersistence';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import {
  Users,
  UserPlus,
  ShieldCheck,
  UserCheck,
  KeyRound,
  Trash2,
  Sparkles,
  Lock,
  Calendar,
  AlertTriangle,
  Building,
  Eye,
  EyeOff,
  Search,
  Filter,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Loader2,
  Pencil,
  History,
  UserCog,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { downloadElementAsPdf } from '../utils/pdfExport';
import { JapaneseSeal } from './JapaneseSeal';

interface AdminTeamManagementProps {
  users: AppUser[];
  currentUser: AppUser | null;
  language?: Language;
  canExportExcel?: boolean;
  activityLogs?: ActivityLogEntry[];
  onAddUser: (user: AppUser) => void;
  onUpdateUser: (user: AppUser) => void;
  onDeleteUser: (userId: string) => void;
  onOpenChangePassword?: () => void;
}

const VIEW_PERMISSION_ITEMS: Array<{ key: keyof UserPermissions; label: string }> = [
  { key: 'viewDashboard', label: 'Overview / Dashboard' },
  { key: 'viewBookings', label: 'Booking Confirmation' },
  { key: 'viewCustomSi', label: 'Custom & SI' },
  { key: 'viewDrayage', label: 'Drayage' },
  { key: 'viewQuotations', label: 'Freight Quotations' },
  { key: 'viewInvoices', label: 'Freight Invoices' },
  { key: 'viewCustomerPayments', label: 'Customer Payments' },
  { key: 'viewCustomers', label: 'Customers Directory' },
  { key: 'viewKyc', label: 'KYC Documents' },
  { key: 'viewSalary', label: 'Salary & Payroll' },
  { key: 'viewMasters', label: 'Master Data' },
];

export const AdminTeamManagement: React.FC<AdminTeamManagementProps> = ({
  users,
  currentUser,
  language = 'en',
  canExportExcel = true,
  activityLogs = [],
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onOpenChangePassword,
}) => {
  const t = translations[language];
  const [activeSubTab, setActiveSubTab] = useState<'accounts' | 'activity'>(() =>
    readPersistedSubState('ytl_admin_subtab_v1', ['accounts', 'activity'] as const, 'accounts')
  );

  useEffect(() => {
    writePersistedSubState('ytl_admin_subtab_v1', activeSubTab);
  }, [activeSubTab]);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  // Activity Log filters
  const [logScopeFilter, setLogScopeFilter] = useState<'ALL' | 'STAFF_ONLY' | 'ADMIN_ONLY'>('ALL');
  const [logUserFilter, setLogUserFilter] = useState<string>('ALL');
  const [logModuleFilter, setLogModuleFilter] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState('');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newUserId, setNewUserId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>('STAFF');
  const [newDepartment, setNewDepartment] = useState('Documentation & Logistics');
  const [newPermissions, setNewPermissions] = useState<UserPermissions>({
    ...DEFAULT_STAFF_PERMISSIONS,
  });

  // Edit Account (User ID, Profile, Role, Permissions & Password) modal
  const [editAccountUser, setEditAccountUser] = useState<AppUser | null>(null);
  const [editUserId, setEditUserId] = useState('');
  const [editName, setEditName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('STAFF');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editPermissions, setEditPermissions] = useState<UserPermissions>({
    ...DEFAULT_STAFF_PERMISSIONS,
  });
  const [editFormError, setEditFormError] = useState<string | null>(null);

  // PDF Export
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const adminAuditPrintRef = useRef<HTMLDivElement>(null);

  const [notification, setNotification] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [isAddDirty, setIsAddDirty] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const notifyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (notifyTimerRef.current !== null) {
        window.clearTimeout(notifyTimerRef.current);
      }
    };
  }, []);

  const attemptCloseAddModal = useCallback(() => {
    if (isAddDirty) {
      setShowDiscardConfirm(true);
    } else {
      setIsAddModalOpen(false);
      setShowDiscardConfirm(false);
    }
  }, [isAddDirty]);

  useEffect(() => {
    if (!isAddModalOpen && !editAccountUser && !deletingUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else if (deletingUser) {
          setDeletingUser(null);
        } else if (editAccountUser) {
          setEditAccountUser(null);
        } else if (isAddModalOpen) {
          attemptCloseAddModal();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, editAccountUser, deletingUser, showDiscardConfirm, attemptCloseAddModal]);

  const showNotification = (msg: string) => {
    setNotification(msg);
    if (notifyTimerRef.current !== null) {
      window.clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = window.setTimeout(() => setNotification(null), 3500);
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let res = '';
    for (let i = 0; i < 10; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  };

  const handleOpenAddModal = () => {
    const generated = handleGeneratePassword();
    setNewUserId('');
    setNewName('');
    setNewPassword(generated);
    setShowNewPassword(false);
    setNewRole('STAFF');
    setNewDepartment('Documentation & Logistics');
    setNewPermissions({ ...DEFAULT_STAFF_PERMISSIONS });
    setIsAddDirty(false);
    setShowDiscardConfirm(false);
    setIsAddModalOpen(true);
  };

  const applyPermissionPreset = (
    setter: React.Dispatch<React.SetStateAction<UserPermissions>>,
    preset: 'DOCS_ONLY' | 'OPERATIONS' | 'ACCOUNTS' | 'MANAGER_EXCEL'
  ) => {
    if (preset === 'DOCS_ONLY') {
      setter({
        viewDashboard: true,
        viewBookings: true,
        viewCustomSi: true,
        viewDrayage: false,
        viewQuotations: true,
        viewInvoices: false,
        viewCustomerPayments: false,
        viewCustomers: true,
        viewKyc: true,
        viewSalary: false,
        viewMasters: false,
        viewProfitLoss: false,
        editInvoiceCosting: false,
        canExportExcel: false,
      });
    } else if (preset === 'OPERATIONS') {
      setter({ ...DEFAULT_STAFF_PERMISSIONS });
    } else if (preset === 'ACCOUNTS') {
      setter({
        ...DEFAULT_STAFF_PERMISSIONS,
        viewProfitLoss: true,
        editInvoiceCosting: true,
        canExportExcel: false,
      });
    } else if (preset === 'MANAGER_EXCEL') {
      setter({
        ...ADMIN_PERMISSIONS,
      });
    }
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newUserId.trim().toLowerCase();

    if (!cleanId || !newName.trim() || !newPassword.trim()) {
      showNotification('Please fill all required fields.');
      return;
    }

    // Check if user ID already exists
    const existing = users.find((u) => u.userId.toLowerCase() === cleanId);
    if (existing) {
      showNotification(`User ID "${cleanId}" is already taken. Please choose another.`);
      return;
    }

    const newUser: AppUser = {
      id: `usr-${Date.now()}`,
      userId: cleanId,
      name: newName.trim(),
      password: newPassword.trim(),
      role: newRole,
      department: newDepartment.trim(),
      status: 'ACTIVE',
      permissions: newRole === 'ADMIN' ? { ...ADMIN_PERMISSIONS } : { ...newPermissions },
      createdAt: new Date().toISOString(),
    };

    onAddUser(newUser);
    setIsAddDirty(false);
    setShowDiscardConfirm(false);
    setIsAddModalOpen(false);
    showNotification(`New user account "${cleanId}" created & secured in Cloud!`);
  };

  const handleToggleStatus = (user: AppUser) => {
    if (user.id === currentUser?.id) {
      showNotification('You cannot deactivate your own account.');
      return;
    }

    const nextStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    onUpdateUser({ ...user, status: nextStatus });
    showNotification(`Account ${user.userId} is now ${nextStatus}.`);
  };

  const openEditAccountModal = (user: AppUser) => {
    setEditAccountUser(user);
    setEditUserId(user.userId);
    setEditName(user.name);
    setEditDepartment(user.department || '');
    setEditRole(user.role);
    setEditPassword('');
    setShowEditPassword(false);
    setEditPermissions(getEffectivePermissions(user));
    setEditFormError(null);
  };

  const handleConfirmEditAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccountUser) return;

    const cleanId = editUserId.trim().toLowerCase().replace(/\s+/g, '');
    const cleanName = editName.trim();
    const cleanPassword = editPassword.trim();

    if (!cleanId || !cleanName) {
      setEditFormError('Login User ID and Full Name are required.');
      return;
    }

    const duplicate = users.find(
      (u) => u.id !== editAccountUser.id && u.userId.toLowerCase() === cleanId
    );
    if (duplicate) {
      setEditFormError(`User ID "${cleanId}" is already assigned to ${duplicate.name}.`);
      return;
    }

    const isSelf = editAccountUser.id === currentUser?.id;
    const nextRole: UserRole = isSelf ? editAccountUser.role : editRole;

    onUpdateUser({
      ...editAccountUser,
      userId: cleanId,
      name: cleanName,
      department: editDepartment.trim(),
      role: nextRole,
      password: cleanPassword ? cleanPassword : editAccountUser.password,
      permissions: nextRole === 'ADMIN' ? { ...ADMIN_PERMISSIONS } : { ...editPermissions },
    });

    showNotification(
      cleanPassword
        ? `ID, password & permissions updated for "${cleanId}" and saved to Cloud!`
        : `Account & permissions updated for "${cleanId}" in Cloud!`
    );
    setEditAccountUser(null);
    setEditPassword('');
    setShowEditPassword(false);
    setEditFormError(null);
  };

  const handleDelete = (user: AppUser) => {
    if (user.id === currentUser?.id) {
      showNotification('You cannot delete your own Super Admin account.');
      return;
    }
    setDeletingUser(user);
  };

  // Filtered users
  const filteredUsers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return users.filter((u) => {
      const matchesSearch =
        u.userId.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q);

      const matchesRole =
        roleFilter === 'ALL' || u.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [users, searchTerm, roleFilter]);

  // Export Team List to Excel (Admin permission required)
  const handleExportTeamExcel = () => {
    if (!canExportExcel && currentUser?.role !== 'ADMIN') return;
    const data = filteredUsers.map((u, idx) => {
      const p = getEffectivePermissions(u);
      return {
        'No.': idx + 1,
        'User ID': u.userId,
        'Full Name': u.name,
        'Department / Branch': u.department || 'Operations',
        Role: u.role === 'ADMIN' ? 'Super Administrator' : 'Staff Operator',
        'View P&L': p.viewProfitLoss ? 'YES' : 'NO',
        'Edit Costing': p.editInvoiceCosting ? 'YES' : 'NO',
        'Excel Export': p.canExportExcel ? 'ALLOWED' : 'LOCKED',
        Status: u.status,
        'Security Tier': 'Cloud Firestore Encrypted',
        'Date Created': u.createdAt.slice(0, 10),
      };
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Team_Roster');
    XLSX.writeFile(wb, `Team_Roster_${getLocalTodayYmd()}.xlsx`);
  };

  // Download PDF Security Audit Report
  const handleDownloadAuditPdf = async () => {
    setIsExportingPdf(true);
    await new Promise((r) => setTimeout(r, 80));
    if (adminAuditPrintRef.current) {
      await downloadElementAsPdf({
        element: adminAuditPrintRef.current,
        filename: `Security_Audit_Report_${getLocalTodayYmd()}.pdf`,
      });
    }
    setIsExportingPdf(false);
  };

  const adminCount = users.filter((u) => u.role === 'ADMIN').length;
  const staffCount = users.filter((u) => u.role === 'STAFF').length;
  const activeCount = users.filter((u) => u.status === 'ACTIVE').length;

  const staffLogsCount = useMemo(
    () => activityLogs.filter((l) => l.userRole === 'STAFF').length,
    [activityLogs]
  );

  const distinctLogUsers = useMemo(() => {
    const names = new Set<string>();
    activityLogs.forEach((l) => {
      if (l.userName) names.add(l.userName);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [activityLogs]);

  const distinctLogModules = useMemo(() => {
    const mods = new Set<string>();
    activityLogs.forEach((l) => {
      if (l.module) mods.add(l.module);
    });
    return Array.from(mods).sort((a, b) => a.localeCompare(b));
  }, [activityLogs]);

  const filteredActivityLogs = useMemo(() => {
    const q = logSearch.toLowerCase().trim();
    return activityLogs.filter((log) => {
      if (logScopeFilter === 'STAFF_ONLY' && log.userRole !== 'STAFF') return false;
      if (logScopeFilter === 'ADMIN_ONLY' && log.userRole !== 'ADMIN') return false;
      if (logUserFilter !== 'ALL' && log.userName !== logUserFilter) return false;
      if (logModuleFilter !== 'ALL' && log.module !== logModuleFilter) return false;
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.userId.toLowerCase().includes(q) ||
        log.module.toLowerCase().includes(q) ||
        log.recordRef.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q)
      );
    });
  }, [activityLogs, logScopeFilter, logUserFilter, logModuleFilter, logSearch]);

  const handleExportActivityExcel = () => {
    if (!canExportExcel && currentUser?.role !== 'ADMIN') return;
    const rows = filteredActivityLogs.map((log, idx) => ({
      'No.': idx + 1,
      'Date & Time': formatInvoiceCreatedDateTime(log.timestamp) || log.timestamp,
      'Team Member Name': log.userName,
      'User ID': log.userId,
      Role: log.userRole,
      Action: log.action,
      Module: log.module,
      'Record Ref': log.recordRef,
      Summary: log.summary,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Team_Change_Log');
    XLSX.writeFile(wb, `Team_Change_Log_${getLocalTodayYmd()}.xlsx`);
  };

  const getActionBadgeClass = (action: ActivityLogEntry['action']) => {
    switch (action) {
      case 'CREATE':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'PAYMENT':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'DELETE':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'STATUS':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'DUPLICATE':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sky-700 font-bold text-xs uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-sky-700" />
            <span>Administrator Control Center</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Team Access &amp; Change Activity Log
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
            Manage team logins &amp; module permissions, and track every change recorded by user name across the system.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
          {onOpenChangePassword && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              className="min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 transition-colors"
              title="Change your own login password"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="truncate">My Password</span>
            </button>
          )}

          {(canExportExcel || currentUser?.role === 'ADMIN') && (
            <button
              type="button"
              onClick={
                activeSubTab === 'activity' ? handleExportActivityExcel : handleExportTeamExcel
              }
              className="min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 transition-colors"
              title="Download Excel report"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">
                {activeSubTab === 'activity' ? 'Export Log' : 'Export Roster'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadAuditPdf}
            disabled={isExportingPdf}
            className="min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 transition-colors"
            title="Download security audit PDF"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-700 shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            )}
            <span>Audit PDF</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl sm:rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors shrink-0 col-span-2 sm:col-span-1"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Add Team Member</span>
          </button>
        </div>
      </div>

      {notification && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{notification}</span>
        </div>
      )}

      {/* Security Privacy Notice & Quick How-To */}
      <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-sky-900 gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5">
          <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong>How to Change ID &amp; Password:</strong> Click <strong>Edit ID &amp; Key</strong> on your Admin row (marked &ldquo;You&rdquo;) or any staff row to update Login ID, Name, Role, or Password. Use <strong>Add Team Member</strong> to create separate logins for other team staff.
          </span>
        </div>
        <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-md bg-sky-100 text-sky-800 font-mono text-[10px] font-bold shrink-0">
          Cloud Firestore Synced
        </span>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Team Users</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {users.length}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
            {activeCount} active
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Admins</span>
            <ShieldCheck className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {adminCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Full control</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Staff Users</span>
            <UserCheck className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {staffCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Role-scoped</div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveSubTab('activity');
            setLogScopeFilter('STAFF_ONLY');
          }}
          className="text-left bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200 rounded-xl p-3.5 sm:p-4 shadow-xs transition-colors"
        >
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-indigo-800 uppercase tracking-wider">
            <span>Staff Changes</span>
            <History className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-indigo-950 tabular-nums">
            {staffLogsCount}
          </div>
          <div className="text-[11px] text-indigo-700 font-semibold mt-0.5">
            {activityLogs.length} total recorded →
          </div>
        </button>
      </div>

      {/* Sub-Tab Switcher: Team Accounts vs Team Change Activity Log */}
      <div className="grid grid-cols-2 sm:inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 w-full sm:w-auto gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('accounts')}
          className={`min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-colors ${
            activeSubTab === 'accounts'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCog className="w-4 h-4 text-sky-700 shrink-0" />
          <span>Team Accounts ({users.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('activity')}
          className={`min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-colors ${
            activeSubTab === 'activity'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <History className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Change History ({activityLogs.length})</span>
        </button>
      </div>

      {activeSubTab === 'activity' ? (
        <div className="space-y-4">
          {/* Activity Filter Controls */}
          <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-3.5 sm:p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-3 sm:inline-flex gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setLogScopeFilter('ALL')}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    logScopeFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({activityLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogScopeFilter('STAFF_ONLY')}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    logScopeFilter === 'STAFF_ONLY'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Staff Only ({staffLogsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setLogScopeFilter('ADMIN_ONLY')}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    logScopeFilter === 'ADMIN_ONLY'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Admin ({activityLogs.filter((l) => l.userRole === 'ADMIN').length})
                </button>
              </div>

              <span className="text-[11px] font-semibold text-slate-500">
                Showing {filteredActivityLogs.length} recorded changes
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search user name, booking/invoice no, summary..."
                  className="w-full pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <select
                value={logUserFilter}
                onChange={(e) => setLogUserFilter(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="ALL">All Team Members (User Name)</option>
                {distinctLogUsers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={logModuleFilter}
                onChange={(e) => setLogModuleFilter(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="ALL">All Modules</option>
                {distinctLogModules.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Activity Log Feed (Mobile Cards + Desktop Table) */}
          <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl shadow-xs overflow-hidden">
            {filteredActivityLogs.length === 0 ? (
              <div className="p-10 text-center text-slate-500 text-xs">
                <History className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                No matching team change logs recorded yet. Every new entry, update, payment, or deletion across the system will automatically appear here with the user&apos;s name.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="block md:hidden divide-y divide-slate-200">
                  {filteredActivityLogs.map((log) => (
                    <div key={log.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">
                              {log.userName}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                log.userRole === 'STAFF'
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  : 'bg-sky-50 text-sky-800 border-sky-200'
                              }`}
                            >
                              {log.userRole}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              @{log.userId}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {formatInvoiceCreatedDateTime(log.timestamp) || log.timestamp}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${getActionBadgeClass(
                            log.action
                          )}`}
                        >
                          {log.action}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          {log.module}
                        </span>
                        <span className="font-mono font-bold text-sky-900 truncate">
                          {log.recordRef}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed">{log.summary}</p>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                        <th className="py-3 px-4 font-bold">Date &amp; Time</th>
                        <th className="py-3 px-4 font-bold">Changed By (User Name)</th>
                        <th className="py-3 px-4 font-bold">Action</th>
                        <th className="py-3 px-4 font-bold">Module &amp; Record</th>
                        <th className="py-3 px-4 font-bold">Change Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredActivityLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                            {formatInvoiceCreatedDateTime(log.timestamp) || log.timestamp}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{log.userName}</span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  log.userRole === 'STAFF'
                                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    : 'bg-sky-50 text-sky-800 border-sky-200'
                                }`}
                              >
                                {log.userRole}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              @{log.userId}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getActionBadgeClass(
                                log.action
                              )}`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{log.module}</div>
                            <div className="font-mono text-[11px] text-sky-900">
                              {log.recordRef}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 max-w-md">{log.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Filter and Search Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search team member by username, name, or department..."
                className="w-full pl-10 pr-4 py-2.5 text-base sm:text-xs bg-white border border-slate-200 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 shadow-xs"
              />
            </div>

            <div className="flex items-center gap-2 bg-white px-3 py-2 border border-slate-200 rounded-xl sm:rounded-lg shadow-xs shrink-0 min-h-[44px] sm:min-h-0">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs font-semibold text-slate-600">Role:</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="text-base sm:text-xs font-semibold text-slate-800 bg-transparent border-none focus:ring-0 cursor-pointer flex-1 sm:flex-none"
              >
                <option value="ALL">All Roles</option>
                <option value="ADMIN">Super Admins</option>
                <option value="STAFF">Staff Operators</option>
              </select>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Registered Team Accounts</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authorized credentials for web access. Passwords protected in Cloud Firestore.
                </p>
              </div>
            </div>

            {/* Mobile View for Team Members */}
            <div className="block sm:hidden divide-y divide-slate-200">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <div key={u.id} className="p-4 bg-white space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono font-bold text-sky-950 text-xs flex items-center gap-1.5 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{u.userId}</span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u)}
                        disabled={isSelf}
                        className={`min-h-[36px] text-xs font-semibold px-3 py-1 rounded-lg ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {u.status}
                      </button>
                    </div>
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 text-sm">{u.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {u.department || 'General Operations'} · Role: <strong>{u.role}</strong>
                      </div>
                    </div>
                    {(() => {
                      const p = getEffectivePermissions(u);
                      const visibleTabs = VIEW_PERMISSION_ITEMS.filter((item) => p[item.key]).length;
                      return (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {u.role === 'ADMIN'
                              ? 'All Views'
                              : `${visibleTabs}/${VIEW_PERMISSION_ITEMS.length} Modules`}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              p.viewProfitLoss
                                ? 'bg-indigo-50 text-indigo-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {p.viewProfitLoss ? 'P&L Visible' : 'No P&L'}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              p.canExportExcel
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {p.canExportExcel ? 'Excel Allowed' : 'Excel Locked'}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => openEditAccountModal(u)}
                        className="flex-1 min-h-[44px] px-3 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl flex items-center justify-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-sky-700" />
                        Edit Rights &amp; Key
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          className="min-h-[44px] min-w-[44px] p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl flex items-center justify-center"
                          title="Delete user"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 font-bold">User ID (Login)</th>
                <th className="py-3 px-4 font-bold">Name & Department</th>
                <th className="py-3 px-4 font-bold">Access Role</th>
                <th className="py-3 px-4 font-bold">View Rights &amp; Excel Lock</th>
                <th className="py-3 px-4 font-bold">Account State</th>
                <th className="py-3 px-4 font-bold">Created</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const p = getEffectivePermissions(u);
                const visibleTabs = VIEW_PERMISSION_ITEMS.filter((item) => p[item.key]).length;
                return (
                  <tr
                    key={u.id}
                    className="hover:bg-slate-50/80 transition-colors text-slate-800"
                  >
                    {/* User ID */}
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-sky-900 text-xs flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        {u.userId}
                        {isSelf && (
                          <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                            You
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Name & Department */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Building className="w-3 h-3 text-slate-400" />
                        {u.department || 'General Operations'}
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-4">
                      {u.role === 'ADMIN' ? (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-bold bg-sky-50 px-2 py-0.5 rounded text-[11px] border border-sky-200">
                          <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                          Super Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-semibold bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                          <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                          Staff Operator
                        </span>
                      )}
                    </td>

                    {/* View Rights & Excel Lock */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                          {u.role === 'ADMIN' ? 'All Views' : `${visibleTabs}/${VIEW_PERMISSION_ITEMS.length} Views`}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            p.viewProfitLoss
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-slate-50 text-slate-400 border-slate-200'
                          }`}
                        >
                          {p.viewProfitLoss ? 'P&L View' : 'P&L Hidden'}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            p.editInvoiceCosting
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-50 text-slate-400 border-slate-200'
                          }`}
                        >
                          {p.editInvoiceCosting ? 'Cost Edit' : 'No Cost Edit'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            p.canExportExcel
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {p.canExportExcel ? 'Excel Allowed' : 'Excel Locked'}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u)}
                        disabled={isSelf}
                        className={`text-xs font-semibold px-2.5 py-1 rounded transition-colors ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                        } ${isSelf ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                        title={isSelf ? 'Cannot disable self' : 'Click to toggle status'}
                      >
                        {u.status}
                      </button>
                    </td>

                    {/* Date */}
                    <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {u.createdAt.slice(0, 10)}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Edit Rights, ID & Password */}
                        <button
                          type="button"
                          onClick={() => openEditAccountModal(u)}
                          className="px-2.5 py-1 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded flex items-center gap-1 transition-colors"
                          title="Edit User ID, View Rights, Excel Permission, or Password"
                        >
                          <Pencil className="w-3.5 h-3.5 text-sky-700" />
                          Rights &amp; Key
                        </button>

                        {/* Remove / Delete User */}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleDelete(u)}
                            className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors"
                            title="Delete user"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* MODAL 1: ADD NEW USER */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) attemptCloseAddModal();
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl my-0 sm:my-auto overflow-hidden max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-sky-700" />
                <h3 className="text-base font-bold text-slate-900">
                  Create Team User Account &amp; View Rights
                </h3>
              </div>
              <button
                type="button"
                onClick={attemptCloseAddModal}
                className="text-slate-400 hover:text-slate-600 p-1"
                aria-label="Close add user modal"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleCreateUser}
              onChange={() => setIsAddDirty(true)}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    User ID (Login Username) *
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserId}
                    onChange={(e) => setNewUserId(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                    placeholder="e.g. fareed, staff_nagoya"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-mono"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name / Employee Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Tariq Khan"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Password / Secret Key *
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPassword(handleGeneratePassword())}
                      className="text-[11px] text-sky-700 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Sparkles className="w-3 h-3" /> Auto
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-mono font-bold text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                      title={showNewPassword ? 'Mask password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Department / Office
                  </label>
                  <input
                    type="text"
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    placeholder="e.g. Tokyo B/L Office"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Access Role
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-semibold"
                >
                  <option value="STAFF">Staff Operator (Custom View Rights Below)</option>
                  <option value="ADMIN">Super Admin (Full Control, P&amp;L, Users &amp; Excel)</option>
                </select>
              </div>

              {/* Team View Rights & Permissions */}
              {newRole === 'ADMIN' ? (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-900 font-semibold">
                  Super Admin automatically gets full access to all pages, Profit &amp; Loss, Costing, Team Management, and Excel downloads.
                </div>
              ) : (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Team View Rights &amp; Permissions
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setNewPermissions, 'DOCS_ONLY')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white border border-slate-300 hover:bg-slate-100 rounded text-slate-700"
                      >
                        Docs Only
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setNewPermissions, 'OPERATIONS')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white border border-slate-300 hover:bg-slate-100 rounded text-slate-700"
                      >
                        Operations
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setNewPermissions, 'ACCOUNTS')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded text-indigo-800"
                      >
                        Accounts + P&amp;L
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {VIEW_PERMISSION_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-sky-50/40"
                      >
                        <input
                          type="checkbox"
                          checked={newPermissions[item.key]}
                          onChange={(e) =>
                            setNewPermissions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-sky-700 focus:ring-sky-500"
                        />
                        <span className="font-medium truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <label className="flex items-center gap-2 text-xs text-indigo-950 bg-indigo-50/70 px-2.5 py-2 rounded-lg border border-indigo-200 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={newPermissions.viewProfitLoss}
                        onChange={(e) =>
                          setNewPermissions((prev) => ({ ...prev, viewProfitLoss: e.target.checked }))
                        }
                        className="rounded border-indigo-300 text-indigo-700"
                      />
                      <span>View Profit &amp; Loss, Owner Summary &amp; Team Briefing PDF</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-sky-950 bg-sky-50/70 px-2.5 py-2 rounded-lg border border-sky-200 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={newPermissions.editInvoiceCosting}
                        onChange={(e) =>
                          setNewPermissions((prev) => ({
                            ...prev,
                            editInvoiceCosting: e.target.checked,
                          }))
                        }
                        className="rounded border-sky-300 text-sky-700"
                      />
                      <span>Add / Edit Freight Invoice Actual Costs &amp; Penalties</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-amber-950 bg-amber-50 px-2.5 py-2 rounded-lg border border-amber-300 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={newPermissions.canExportExcel}
                        onChange={(e) =>
                          setNewPermissions((prev) => ({
                            ...prev,
                            canExportExcel: e.target.checked,
                          }))
                        }
                        className="rounded border-amber-400 text-amber-700"
                      />
                      <span>Allow Excel (.xlsx) Downloads — Admin Permission Only</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2.5">
                <button
                  type="button"
                  onClick={attemptCloseAddModal}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl sm:rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl sm:rounded-lg shadow-sm"
                >
                  Save &amp; Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT USER ID, PROFILE & PASSWORD */}
      {editAccountUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditAccountUser(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl my-0 sm:my-auto overflow-hidden max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Edit User Rights, ID &amp; Password ({editAccountUser.userId})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditAccountUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
                aria-label="Close edit account modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmEditAccount} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {editFormError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{editFormError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Login User ID *
                </label>
                <input
                  type="text"
                  required
                  value={editUserId}
                  onChange={(e) => {
                    setEditUserId(e.target.value.toLowerCase().replace(/\s+/g, ''));
                    setEditFormError(null);
                  }}
                  placeholder="e.g. ankit_admin"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-mono font-bold text-slate-900"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Department / Office
                  </label>
                  <input
                    type="text"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Access Role
                </label>
                <select
                  value={editRole}
                  disabled={editAccountUser.id === currentUser?.id}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="STAFF">Staff Operator (Custom View Rights Below)</option>
                  <option value="ADMIN">Super Admin (Full Control &amp; Team Management)</option>
                </select>
              </div>

              {/* Team View Rights & Excel Lock inside Edit Modal */}
              {editRole === 'ADMIN' ? (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-900 font-semibold">
                  Super Admin has unrestricted access to all pages, P&amp;L, Invoice Costing, Team Management, and Excel downloads.
                </div>
              ) : (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Team View Rights &amp; Permissions
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setEditPermissions, 'DOCS_ONLY')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white border border-slate-300 hover:bg-slate-100 rounded text-slate-700"
                      >
                        Docs Only
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setEditPermissions, 'OPERATIONS')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white border border-slate-300 hover:bg-slate-100 rounded text-slate-700"
                      >
                        Operations
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(setEditPermissions, 'ACCOUNTS')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded text-indigo-800"
                      >
                        Accounts + P&amp;L
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {VIEW_PERMISSION_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-sky-50/40"
                      >
                        <input
                          type="checkbox"
                          checked={editPermissions[item.key]}
                          onChange={(e) =>
                            setEditPermissions((prev) => ({
                              ...prev,
                              [item.key]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-sky-700 focus:ring-sky-500"
                        />
                        <span className="font-medium truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <label className="flex items-center gap-2 text-xs text-indigo-950 bg-indigo-50/70 px-2.5 py-2 rounded-lg border border-indigo-200 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={editPermissions.viewProfitLoss}
                        onChange={(e) =>
                          setEditPermissions((prev) => ({
                            ...prev,
                            viewProfitLoss: e.target.checked,
                          }))
                        }
                        className="rounded border-indigo-300 text-indigo-700"
                      />
                      <span>View Profit &amp; Loss, Owner Summary &amp; Team Briefing PDF</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-sky-950 bg-sky-50/70 px-2.5 py-2 rounded-lg border border-sky-200 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={editPermissions.editInvoiceCosting}
                        onChange={(e) =>
                          setEditPermissions((prev) => ({
                            ...prev,
                            editInvoiceCosting: e.target.checked,
                          }))
                        }
                        className="rounded border-sky-300 text-sky-700"
                      />
                      <span>Add / Edit Freight Invoice Actual Costs &amp; Penalties</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs text-amber-950 bg-amber-50 px-2.5 py-2 rounded-lg border border-amber-300 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={editPermissions.canExportExcel}
                        onChange={(e) =>
                          setEditPermissions((prev) => ({
                            ...prev,
                            canExportExcel: e.target.checked,
                          }))
                        }
                        className="rounded border-amber-400 text-amber-700"
                      />
                      <span>Allow Excel (.xlsx) Downloads — Admin Permission Only</span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    New Password (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEditPassword(handleGeneratePassword());
                      setShowEditPassword(true);
                    }}
                    className="text-[11px] text-sky-700 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> Auto Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leave blank to keep existing password"
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword(!showEditPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    title={showEditPassword ? 'Mask password' : 'Show password'}
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditAccountUser(null)}
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl sm:rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl sm:rounded-lg shadow-sm"
                >
                  Save Rights &amp; Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Security Audit Report PDF Template (Offscreen) */}
      <div style={{ position: 'fixed', left: '-9999px', top: '0', width: '800px' }}>
        <div
          ref={adminAuditPrintRef}
          className="bg-white p-8 font-sans text-slate-900 border border-slate-300"
          style={{ width: '800px', backgroundColor: '#ffffff' }}
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-sky-800 pb-5 mb-5">
            <div>
              <div className="text-[11px] font-bold tracking-widest text-sky-800 uppercase">
                ADMINISTRATOR CONTROL CENTER • CONFIDENTIAL SECURITY LOG
              </div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                ACCESS CONTROL & TEAM AUDIT
              </h1>
              <div className="text-sm font-semibold text-slate-600 mt-0.5">
                管理者専用 権限管理・セキュリティ監査台帳
              </div>
            </div>
            <div className="text-right flex flex-col items-end">
              <JapaneseSeal text="機密証" size="md" />
              <span className="text-[10px] text-slate-500 font-mono mt-1">
                AUDIT DATE: {getLocalTodayYmd()}
              </span>
            </div>
          </div>

          {/* Security Summary Cards */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 text-center">
              <div className="text-[10px] uppercase font-bold text-slate-500">Total Users</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-1">{users.length}</div>
            </div>
            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 text-center">
              <div className="text-[10px] uppercase font-bold text-slate-500">Super Admins</div>
              <div className="text-xl font-bold font-mono text-sky-800 mt-1">{adminCount}</div>
            </div>
            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 text-center">
              <div className="text-[10px] uppercase font-bold text-slate-500">Cloud Encryption</div>
              <div className="text-xs font-bold text-emerald-700 mt-2">ACTIVE (Firestore)</div>
            </div>
          </div>

          {/* User Table */}
          <table className="w-full text-left text-xs border border-slate-300 border-collapse mb-6">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                <th className="p-2 border-r border-slate-300">#</th>
                <th className="p-2 border-r border-slate-300">User ID</th>
                <th className="p-2 border-r border-slate-300">Full Name</th>
                <th className="p-2 border-r border-slate-300">Role</th>
                <th className="p-2 border-r border-slate-300">Department</th>
                <th className="p-2 border-r border-slate-300">Status</th>
                <th className="p-2">Security Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u, i) => (
                <tr key={u.id} className="border-b border-slate-200">
                  <td className="p-2 border-r border-slate-200 font-mono">{i + 1}</td>
                  <td className="p-2 border-r border-slate-200 font-bold font-mono text-sky-900">{u.userId}</td>
                  <td className="p-2 border-r border-slate-200 font-semibold">{u.name}</td>
                  <td className="p-2 border-r border-slate-200">{u.role}</td>
                  <td className="p-2 border-r border-slate-200">{u.department || '-'}</td>
                  <td className="p-2 border-r border-slate-200 font-semibold">{u.status}</td>
                  <td className="p-2 text-emerald-700 font-medium">Cloud Encrypted</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Privacy & Compliance Statement */}
          <div className="border border-slate-200 rounded p-3 text-[11px] text-slate-600 leading-relaxed">
            <strong>Confidentiality Declaration:</strong> All account credentials and passwords are encrypted
            at rest in Google Cloud Firestore. No cleartext passwords are retained or exported. This document
            is strictly for the company administrator's confidential records.
          </div>
        </div>
      </div>

      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingUser(null);
          }}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 text-center animate-in fade-in duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-200">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Delete User Account?
            </h3>
            <p className="text-xs text-slate-600 mb-6">
              Are you sure you want to delete user <strong className="font-mono text-rose-600">{deletingUser.userId}</strong> ({deletingUser.name})? This user will no longer be able to log in.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteUser(deletingUser.id);
                  showNotification(`User ${deletingUser.userId} deleted permanently.`);
                  setDeletingUser(null);
                }}
                className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <UnsavedChangesDialog
        isOpen={showDiscardConfirm}
        onKeepEditing={() => setShowDiscardConfirm(false)}
        onDiscardAndClose={() => {
          setShowDiscardConfirm(false);
          setIsAddDirty(false);
          setIsAddModalOpen(false);
        }}
      />
    </div>
  );
};
