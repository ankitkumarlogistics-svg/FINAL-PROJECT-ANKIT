import React, { useState } from 'react';
import { ActiveTab, AppUser, Language } from '../types';
import { translations } from '../utils/translations';
import { canAccessTab, getEffectivePermissions } from '../utils/permissions';
import {
  FileSpreadsheet,
  Settings,
  ShieldCheck,
  LogOut,
  User,
  Cloud,
  Users,
  Ship,
  Database,
  Menu,
  X,
  LayoutDashboard,
  Receipt,
  FileCheck2,
  FileText,
  Wallet,
  Building2,
  KeyRound,
  ClipboardCheck,
  Truck,
  Banknote,
} from 'lucide-react';

import { CloudSyncStatus } from '../services/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currentUser: AppUser | null;
  language: Language;
  cloudStatus?: CloudSyncStatus;
  urgentCustomerCount?: number;
  customSiPendingCount?: number;
  sheetBackupLinked?: boolean;
  sheetBackupActive?: boolean;
  sheetBackupPendingCount?: number;
  onToggleLanguage: (lang: Language) => void;
  onOpenSettings: () => void;
  onOpenChangePassword: () => void;
  onOpenGoogleSheetsBackup?: () => void;
  onExportAllExcel: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  language,
  cloudStatus,
  urgentCustomerCount = 0,
  customSiPendingCount = 0,
  sheetBackupLinked = false,
  sheetBackupActive = false,
  sheetBackupPendingCount = 0,
  onToggleLanguage,
  onOpenSettings,
  onOpenChangePassword,
  onOpenGoogleSheetsBackup,
  onExportAllExcel,
  onLogout,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const isAdmin = currentUser?.role === 'ADMIN';
  const perms = getEffectivePermissions(currentUser);
  const t = translations[language];

  const handleTabClick = (tab: ActiveTab) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    alertCount?: number;
  }[] = [
    {
      id: 'dashboard',
      label: t.overview || 'Overview',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'bookings',
      label: 'Bookings',
      icon: <Ship className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'customSi',
      label: 'Custom & SI',
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
      alertCount: customSiPendingCount,
    },
    {
      id: 'drayage',
      label: 'Drayage',
      icon: <Truck className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      icon: <FileText className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'invoices',
      label: t.invoices || 'Invoices',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'customerPayments',
      label: 'Customer Payments',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
      alertCount: urgentCustomerCount,
    },
    {
      id: 'customers',
      label: 'Customers',
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'kyc',
      label: 'KYC',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'salary',
      label: 'Salary',
      icon: <Banknote className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'masters',
      label: 'Masters',
      icon: <Database className="w-4 h-4 shrink-0" />,
    },
  ];

  const visibleNavItems = navItems.filter((item) => canAccessTab(currentUser, item.id));

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
      {/* Tier 1: Workspace Identity & Global Utilities */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14">
          {/* Left: Mobile Menu Button + Neutral Workspace Portal Title */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg focus:outline-none shrink-0"
              title="Toggle Menu"
              aria-label="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('dashboard')}
              className="flex items-center gap-2 text-left select-none group min-w-0"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:bg-sky-800 transition-colors">
                <Ship className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 tracking-tight truncate sm:hidden">
                  Yokohama Freight
                </div>
                <div className="text-sm font-bold text-slate-900 tracking-tight truncate hidden sm:block">
                  Freight Operations &amp; Accounting
                </div>
                <div className="text-[10px] font-medium text-slate-500 hidden md:block truncate">
                  Freight Quotations, Bookings, Invoices &amp; Customer Payments
                </div>
              </div>
            </button>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Language Switcher (Desktop/Tablet header; mobile has it in drawer) */}
            <div className="hidden sm:flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => onToggleLanguage('en')}
                className={`px-1.5 py-0.5 text-[11px] font-bold rounded transition-all ${
                  language === 'en'
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLanguage('ja')}
                className={`px-1.5 py-0.5 text-[11px] font-bold rounded transition-all ${
                  language === 'ja'
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JP
              </button>
            </div>

            {/* Cloud Synced Status */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                cloudStatus?.isConnected !== false
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
              title={`Cloud Firestore: ${cloudStatus?.statusText || 'Active'}`}
            >
              <Cloud
                className={`w-3.5 h-3.5 ${
                  cloudStatus?.isConnected !== false ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
              <span>
                {cloudStatus?.isConnected !== false ? 'Cloud Synced' : 'Connecting...'}
              </span>
            </div>

            {/* Install Mobile App Trigger (auto-hidden when already installed) */}
            <PWAInstallButton variant="header" />

            {/* Google Sheets Live Backup Trigger */}
            {onOpenGoogleSheetsBackup && (
              <button
                type="button"
                onClick={onOpenGoogleSheetsBackup}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  sheetBackupActive
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    : sheetBackupLinked
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                }`}
                title="Google Sheets Live Data Backup (One-Way Backup Only)"
              >
                <FileSpreadsheet
                  className={`w-3.5 h-3.5 shrink-0 ${
                    sheetBackupActive
                      ? 'text-emerald-700'
                      : sheetBackupLinked
                      ? 'text-amber-700'
                      : 'text-sky-700'
                  }`}
                />
                <span className="hidden md:inline">
                  {sheetBackupActive
                    ? 'Sheet Backup'
                    : sheetBackupLinked
                    ? 'Reconnect Sheet'
                    : 'Sheet Backup'}
                </span>
                <span className="md:hidden text-[11px]">Sheet</span>
                {sheetBackupPendingCount > 0 && (
                  <span className="px-1 py-0.2 rounded bg-amber-600 text-white text-[10px] font-mono font-bold tabular-nums">
                    {sheetBackupPendingCount}
                  </span>
                )}
              </button>
            )}

            {/* Export All Excel Button (Strictly requires Admin or Excel Export permission) */}
            {perms.canExportExcel && (
              <button
                type="button"
                onClick={onExportAllExcel}
                className="hidden sm:flex px-2.5 py-1 text-xs font-semibold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition-colors items-center gap-1 whitespace-nowrap shrink-0"
                title="Download all Bookings, Quotations & Invoices into Excel"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
                <span className="hidden md:inline">Excel</span>
              </button>
            )}

            {/* Document Letterhead, Logo & Bank Settings Modal Trigger (Admin Only - Desktop) */}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors shrink-0 whitespace-nowrap"
                title="Configure Document Letterhead, Logo & Bank Details for PDFs"
              >
                <Building2 className="w-3.5 h-3.5 text-sky-700" />
                <span>Document Branding &amp; Bank</span>
              </button>
            )}

            {/* Current User, Change Password & Logout */}
            {currentUser && (
              <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 border-l border-slate-200">
                <div className="text-right hidden sm:block">
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-end gap-1">
                    <User className="w-3 h-3 text-slate-400" />
                    <span>{currentUser.userId}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {currentUser.role === 'ADMIN' ? 'Admin' : 'Staff'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenChangePassword}
                  className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                  title="Change My Password"
                >
                  <KeyRound className="w-3.5 h-3.5 text-sky-700" />
                  <span className="hidden lg:inline">Password</span>
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="p-2 sm:p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title={t.logout}
                  aria-label="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Desktop Horizontal Single-Line Module Navigation */}
      <div className="hidden lg:block bg-slate-50/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center gap-1 py-1.5 overflow-x-auto scrollbar-none text-xs font-semibold">
            {visibleNavItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-sky-700 text-white font-bold shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {typeof item.alertCount === 'number' && item.alertCount > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold font-mono ${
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

            {isAdmin && (
              <>
                <div className="h-4 w-px bg-slate-300 mx-1 shrink-0" />
                <button
                  type="button"
                  onClick={() => handleTabClick('admin')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    activeTab === 'admin'
                      ? 'bg-slate-900 text-white font-bold shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t.adminTeam}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="flex items-center gap-1 px-2 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg whitespace-nowrap shrink-0"
                  title={t.settings}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Doc Settings</span>
                </button>
              </>
            )}
          </nav>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg max-h-[85vh] overflow-y-auto">
          {visibleNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabClick(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-lg font-semibold transition-all ${
                activeTab === item.id
                  ? 'bg-sky-50 text-sky-900 font-bold border border-sky-200'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </div>
              {typeof item.alertCount === 'number' && item.alertCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-600 text-white rounded">
                  {item.alertCount} Urgent
                </span>
              )}
            </button>
          ))}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleTabClick('admin')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg font-semibold transition-all ${
                activeTab === 'admin'
                  ? 'bg-sky-50 text-sky-900 font-bold border border-sky-200'
                  : 'text-sky-800 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              <span>{t.adminTeam}</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-sm bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100 rounded-lg font-bold"
            >
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-sky-700" />
                <span>Document Logo, Address &amp; Bank</span>
              </div>
              <span className="text-xs text-sky-700 font-semibold">Edit</span>
            </button>
          )}

          {onOpenGoogleSheetsBackup && (
            <button
              type="button"
              onClick={() => {
                onOpenGoogleSheetsBackup();
                setIsMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-sm bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 rounded-lg font-bold"
            >
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Google Sheets Live Backup</span>
              </div>
              <span className="text-xs font-semibold">
                {sheetBackupActive ? 'Active' : sheetBackupLinked ? 'Reconnect' : 'Setup'}
              </span>
            </button>
          )}

          <div>
            <PWAInstallButton variant="drawer" />
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenChangePassword();
              setIsMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 text-sm bg-slate-50 text-slate-800 border border-slate-200 hover:bg-slate-100 rounded-lg font-bold"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-sky-700" />
              <span>Change My Password</span>
            </div>
            <span className="text-xs text-sky-700 font-semibold">Update</span>
          </button>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => onToggleLanguage('en')}
                className={`px-2 py-1 text-xs font-bold rounded ${
                  language === 'en' ? 'bg-sky-700 text-white' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLanguage('ja')}
                className={`px-2 py-1 text-xs font-bold rounded ${
                  language === 'ja' ? 'bg-sky-700 text-white' : 'text-slate-600'
                }`}
              >
                JP
              </button>
            </div>

            {perms.canExportExcel && (
              <button
                type="button"
                onClick={() => {
                  onExportAllExcel();
                  setIsMobileMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-950 bg-emerald-200 rounded-lg"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
