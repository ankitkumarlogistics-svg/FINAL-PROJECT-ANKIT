import React, { useState } from 'react';
import { ActiveTab, AppUser } from '../types';
import { canAccessTab, getEffectivePermissions } from '../utils/permissions';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Banknote,
  Building2,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Receipt,
  ShieldCheck,
  Ship,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currentUser: AppUser | null;
  urgentCustomerCount?: number;
  customSiPendingCount?: number;
  sheetBackupLinked?: boolean;
  sheetBackupActive?: boolean;
  sheetBackupPendingCount?: number;
  onOpenSettings: () => void;
  onOpenChangePassword: () => void;
  onOpenGoogleSheetsBackup: () => void;
  onExportAllExcel: () => void;
  onLogout: () => void;
}

interface NavDestination {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  alertCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  urgentCustomerCount = 0,
  customSiPendingCount = 0,
  sheetBackupLinked = false,
  sheetBackupActive = false,
  sheetBackupPendingCount = 0,
  onOpenSettings,
  onOpenChangePassword,
  onOpenGoogleSheetsBackup,
  onExportAllExcel,
  onLogout,
}) => {
  const [isModulesSheetOpen, setIsModulesSheetOpen] = useState(false);

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'ADMIN';
  const perms = getEffectivePermissions(currentUser);

  const allModules: NavDestination[] = [
    {
      id: 'dashboard',
      label: 'Overview',
      shortLabel: 'Home',
      icon: <LayoutDashboard className="w-5 h-5" />,
    },
    {
      id: 'bookings',
      label: 'Bookings',
      shortLabel: 'Bookings',
      icon: <Ship className="w-5 h-5" />,
    },
    {
      id: 'customSi',
      label: 'Custom & SI',
      shortLabel: 'Custom',
      icon: <ClipboardCheck className="w-5 h-5" />,
      alertCount: customSiPendingCount,
    },
    {
      id: 'invoices',
      label: 'Freight Invoices',
      shortLabel: 'Invoices',
      icon: <Receipt className="w-5 h-5" />,
    },
    {
      id: 'drayage',
      label: 'Drayage',
      shortLabel: 'Drayage',
      icon: <Truck className="w-5 h-5" />,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      shortLabel: 'Quotes',
      icon: <FileText className="w-5 h-5" />,
    },
    {
      id: 'customerPayments',
      label: 'Customer Payments',
      shortLabel: 'Payments',
      icon: <Wallet className="w-5 h-5" />,
      alertCount: urgentCustomerCount,
    },
    {
      id: 'customers',
      label: 'Customers',
      shortLabel: 'Customers',
      icon: <Users className="w-5 h-5" />,
    },
    {
      id: 'kyc',
      label: 'KYC Records',
      shortLabel: 'KYC',
      icon: <FileCheck2 className="w-5 h-5" />,
    },
    {
      id: 'salary',
      label: 'Salary Payroll',
      shortLabel: 'Salary',
      icon: <Banknote className="w-5 h-5" />,
    },
    {
      id: 'masters',
      label: 'Masters',
      shortLabel: 'Masters',
      icon: <Database className="w-5 h-5" />,
    },
  ];

  const allowedModules = allModules.filter((m) => canAccessTab(currentUser, m.id));
  if (isAdmin) {
    allowedModules.push({
      id: 'admin',
      label: 'Admin & Team',
      shortLabel: 'Team',
      icon: <ShieldCheck className="w-5 h-5" />,
    });
  }

  // Up to 4 primary thumb-zone tabs + 1 "Modules" drawer button
  const primaryTabs = allowedModules.slice(0, 4);
  const isOverflowTabActive = !primaryTabs.some((t) => t.id === activeTab);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setIsModulesSheetOpen(false);
  };

  return (
    <>
      {/* Fixed Bottom Thumb Navigation Bar (Mobile & Tablet Portrait) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] no-print"
      >
        <div
          className="grid items-center h-16 max-w-xl mx-auto px-1"
          style={{
            gridTemplateColumns: `repeat(${primaryTabs.length + 1}, minmax(0, 1fr))`,
          }}
        >
          {primaryTabs.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-xl transition-transform active:scale-[0.96] ${
                  isActive ? 'text-sky-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 w-8 h-0.5 bg-sky-700 rounded-b-full" />
                )}
                <div className="relative">
                  {item.icon}
                  {typeof item.alertCount === 'number' && item.alertCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold font-mono flex items-center justify-center tabular-nums">
                      {item.alertCount > 99 ? '99+' : item.alertCount}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] leading-tight tracking-tight truncate max-w-full whitespace-nowrap ${
                    isActive ? 'font-bold text-sky-800' : 'font-medium'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsModulesSheetOpen(true)}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-xl transition-transform active:scale-[0.96] ${
              isModulesSheetOpen || isOverflowTabActive
                ? 'text-sky-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {(isModulesSheetOpen || isOverflowTabActive) && (
              <span className="absolute top-0 w-8 h-0.5 bg-sky-700 rounded-b-full" />
            )}
            <div className="relative">
              <LayoutGrid className="w-5 h-5" />
              {(urgentCustomerCount > 0 || sheetBackupPendingCount > 0) && (
                <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white" />
              )}
            </div>
            <span
              className={`text-[10px] leading-tight tracking-tight whitespace-nowrap ${
                isModulesSheetOpen || isOverflowTabActive
                  ? 'font-bold text-sky-800'
                  : 'font-medium'
              }`}
            >
              Modules
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet: All Modules & Mobile Actions */}
      {isModulesSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs no-print"
          onClick={() => setIsModulesSheetOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-3xl border-t border-slate-200 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
            </div>

            <div className="px-5 py-2.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">All Operations Modules</h3>
                <p className="text-[11px] text-slate-500">
                  Signed in as <strong className="text-slate-700">{currentUser.userId}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModulesSheetOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl"
                aria-label="Close modules sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* All Permitted Modules Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {allowedModules.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors active:scale-[0.98] ${
                        isActive
                          ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0">{item.icon}</span>
                        <span className="text-xs font-bold truncate">{item.label}</span>
                      </div>
                      {typeof item.alertCount === 'number' && item.alertCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums shrink-0 ${
                            isActive
                              ? 'bg-rose-500 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {item.alertCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Mobile Quick Utilities */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1">
                  Mobile Tools &amp; Account
                </div>

                <PWAInstallButton variant="drawer" />

                <button
                  type="button"
                  onClick={() => {
                    setIsModulesSheetOpen(false);
                    onOpenGoogleSheetsBackup();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm bg-emerald-50 text-emerald-950 border border-emerald-200 hover:bg-emerald-100 rounded-xl font-bold"
                >
                  <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Google Sheets Backup</span>
                  </div>
                  <span className="text-xs font-semibold">
                    {sheetBackupActive
                      ? 'Active'
                      : sheetBackupLinked
                      ? 'Reconnect'
                      : 'Setup'}
                    {sheetBackupPendingCount > 0 ? ` (${sheetBackupPendingCount})` : ''}
                  </span>
                </button>

                {perms.canExportExcel && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsModulesSheetOpen(false);
                      onExportAllExcel();
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm bg-slate-50 text-slate-800 border border-slate-200 hover:bg-slate-100 rounded-xl font-semibold"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Download Excel Backup (.xlsx)</span>
                    </div>
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsModulesSheetOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm bg-slate-50 text-slate-800 border border-slate-200 hover:bg-slate-100 rounded-xl font-semibold"
                  >
                    <div className="flex items-center gap-2.5">
                      <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
                      <span>Document Logo, Address &amp; Bank</span>
                    </div>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModulesSheetOpen(false);
                      onOpenChangePassword();
                    }}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-sky-900 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-xl"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsModulesSheetOpen(false);
                      onLogout();
                    }}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
