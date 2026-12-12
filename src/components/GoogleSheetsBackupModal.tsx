import React, { useState } from 'react';
import {
  BackupChangeLogEntry,
  FullBackupDataset,
  GoogleSheetsBackupConfig,
} from '../services/googleSheetsBackup';
import { formatInvoiceCreatedDateTime } from '../utils/interconnection';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';

interface GoogleSheetsBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: GoogleSheetsBackupConfig;
  dataset: FullBackupDataset;
  googleEmail: string | null;
  hasActiveToken: boolean;
  isSyncing: boolean;
  syncError: string | null;
  pendingLogs: BackupChangeLogEntry[];
  sessionAutoConsentGranted: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleDisconnect: () => Promise<void>;
  onCreateBackupSheet: (customTitle: string) => Promise<void>;
  onLinkExistingSheet: (urlOrId: string) => Promise<void>;
  onSyncNowConfirmed: () => Promise<void>;
  onConfirmEnableAutoBackup: () => Promise<void>;
  onDisableAutoBackup: () => void;
}

type ConfirmAction =
  | null
  | {
      type: 'CREATE_SHEET' | 'SYNC_NOW' | 'ENABLE_AUTO';
      title: string;
      description: string;
      confirmLabel: string;
      customTitle?: string;
    };

export const GoogleSheetsBackupModal: React.FC<GoogleSheetsBackupModalProps> = ({
  isOpen,
  onClose,
  config,
  dataset,
  googleEmail,
  hasActiveToken,
  isSyncing,
  syncError,
  pendingLogs,
  sessionAutoConsentGranted,
  onGoogleSignIn,
  onGoogleDisconnect,
  onCreateBackupSheet,
  onLinkExistingSheet,
  onSyncNowConfirmed,
  onConfirmEnableAutoBackup,
  onDisableAutoBackup,
}) => {
  const [newSheetTitle, setNewSheetTitle] = useState(
    `Yokohama_Logistics_Full_Backup_${new Date().toISOString().slice(0, 10)}`
  );
  const [existingSheetInput, setExistingSheetInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  if (!isOpen) return null;

  const totalRecordsCount =
    dataset.bookings.length +
    dataset.customSiRecords.length +
    dataset.drayages.length +
    dataset.invoices.length +
    dataset.quotations.length +
    dataset.customers.length +
    dataset.kycRecords.length +
    dataset.salaries.length;

  const handleSignInClick = async () => {
    setLocalError(null);
    setIsConnecting(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Google sign-in failed. Please allow popup and try again.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleRequestCreateSheet = () => {
    setLocalError(null);
    const title =
      newSheetTitle.trim() ||
      `Yokohama_Logistics_Full_Backup_${new Date().toISOString().slice(0, 10)}`;
    setConfirmAction({
      type: 'CREATE_SHEET',
      title: 'Create New Backup Google Sheet?',
      description: `This will create "${title}" in your Google Sheets account with 13 structured backup tabs and write all ${totalRecordsCount} current records (${dataset.bookings.length} Bookings, ${dataset.invoices.length} Invoices, ${dataset.quotations.length} Quotations, ${dataset.drayages.length} Drayage, ${dataset.customers.length} Customers, ${dataset.kycRecords.length} KYC, ${dataset.salaries.length} Salary) plus Master Data.`,
      confirmLabel: 'Confirm & Create Backup Sheet',
      customTitle: title,
    });
  };

  const handleRequestSyncNow = () => {
    setLocalError(null);
    if (!config.spreadsheetId) {
      setLocalError('Create or link a Google Sheet first before syncing.');
      return;
    }
    setConfirmAction({
      type: 'SYNC_NOW',
      title: 'Update Linked Google Sheet Backup?',
      description: `This will update all 12 data tabs in "${
        config.spreadsheetTitle || config.spreadsheetId
      }" with your latest ${totalRecordsCount} records and append ${
        pendingLogs.length > 0 ? `${pendingLogs.length} pending change(s)` : 'a full sync record'
      } to the Backup Change Log tab. Web app data will never be overwritten by the sheet.`,
      confirmLabel: 'Confirm & Save Backup Now',
    });
  };

  const handleRequestEnableAuto = () => {
    setLocalError(null);
    if (!config.spreadsheetId) {
      setLocalError('Create or link a Google Sheet first.');
      return;
    }
    setConfirmAction({
      type: 'ENABLE_AUTO',
      title: 'Enable Live Auto-Backup to Google Sheets?',
      description: `Whenever you add, edit, or delete any record in Bookings, Custom & SI, Drayage, Freight Invoices, Quotations, Customers, KYC, Salary, or Master Data, this app will automatically update "${
        config.spreadsheetTitle || config.spreadsheetId
      }" and append a permanent snapshot row to the Backup Change Log tab.`,
      confirmLabel: 'Confirm & Enable Auto-Backup',
    });
  };

  const handleLinkSheetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!existingSheetInput.trim()) {
      setLocalError('Paste your Google Sheet URL or Spreadsheet ID.');
      return;
    }
    try {
      await onLinkExistingSheet(existingSheetInput.trim());
      setExistingSheetInput('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to link Google Sheet.');
    }
  };

  const handleExecuteConfirmed = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    setLocalError(null);
    try {
      if (action.type === 'CREATE_SHEET') {
        await onCreateBackupSheet(action.customTitle || newSheetTitle);
      } else if (action.type === 'SYNC_NOW') {
        await onSyncNowConfirmed();
      } else if (action.type === 'ENABLE_AUTO') {
        await onConfirmEnableAutoBackup();
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google Sheets operation failed.');
    }
  };

  const isLiveAutoActive =
    hasActiveToken &&
    Boolean(config.spreadsheetId) &&
    config.autoBackupEnabled &&
    sessionAutoConsentGranted;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 pr-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                Google Sheets Live Data Backup
              </h3>
              <p className="text-xs text-slate-500 truncate">
                One-way backup only — every entry &amp; change is saved safely to your Google Sheet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Backup-Only Guarantee Banner */}
          <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 flex items-start gap-2.5 text-xs text-sky-950">
            <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Data Backup Only (One-Way Sync):</span>{' '}
              Your web app database stays the primary source of truth. Every create, edit, and delete is backed up to 13 organized tabs plus a permanent <strong className="font-mono">Backup Change Log</strong> snapshot tab.
            </div>
          </div>

          {(syncError || localError) && (
            <div className="bg-rose-50 border border-rose-300 rounded-lg p-3 flex items-start gap-2 text-xs text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-semibold">{localError || syncError}</div>
            </div>
          )}

          {/* Step 1: Google Account Sign-In */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Step 1 · Google Account Permission
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {hasActiveToken
                    ? `Connected: ${googleEmail || 'Google Account Active'}`
                    : 'Sign in with Google to enable Sheets backup'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {hasActiveToken
                    ? 'Active Google Sheets access ready for this browser session.'
                    : config.spreadsheetId
                    ? 'Reconnect Google when starting a new session to resume automatic backup.'
                    : 'Authorize Google Sheets access to create or link your backup spreadsheet.'}
                </div>
              </div>

              <div className="w-full sm:w-auto shrink-0">
                {hasActiveToken ? (
                  <button
                    type="button"
                    onClick={onGoogleDisconnect}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect Google</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSignInClick}
                    disabled={isConnecting}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2.5 px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg shadow-2xs text-xs font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {isConnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                    ) : (
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        className="w-4 h-4 shrink-0"
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                    )}
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Linked Backup Spreadsheet */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Step 2 · Linked Backup Google Sheet
                </div>
                {config.spreadsheetId ? (
                  <div className="mt-1 space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{config.spreadsheetTitle || 'Linked Backup Spreadsheet'}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 break-all">
                      ID: {config.spreadsheetId}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-600 mt-1">
                    No Google Sheet linked yet. Create a fresh backup sheet below or paste an existing sheet link.
                  </div>
                )}
              </div>

              {config.spreadsheetUrl && (
                <a
                  href={config.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>Open Google Sheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {hasActiveToken && (
              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Create New Sheet */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase">
                    Option A · Create New Backup Sheet
                  </label>
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    placeholder="Backup sheet title..."
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-sky-600"
                  />
                  <button
                    type="button"
                    onClick={handleRequestCreateSheet}
                    disabled={isSyncing}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    {isSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Create New Backup Google Sheet</span>
                  </button>
                </div>

                {/* Link Existing Sheet */}
                <form
                  onSubmit={handleLinkSheetSubmit}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2"
                >
                  <label className="block text-[11px] font-bold text-slate-700 uppercase">
                    Option B · Link Existing Google Sheet URL / ID
                  </label>
                  <input
                    type="text"
                    value={existingSheetInput}
                    onChange={(e) => setExistingSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-sky-600"
                  />
                  <button
                    type="submit"
                    disabled={isSyncing}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    <Link2 className="w-3.5 h-3.5 text-sky-700" />
                    <span>Link Existing Sheet</span>
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Step 3: Live Auto-Backup & Sync Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Step 3 · Auto-Backup Status &amp; Manual Sync
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                      isLiveAutoActive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isLiveAutoActive
                      ? 'Auto-Backup Active (Every Change Saved)'
                      : !config.spreadsheetId
                      ? 'Waiting for Sheet Link'
                      : !hasActiveToken
                      ? 'Sign In to Resume Auto-Backup'
                      : 'Confirmation Required to Enable Auto-Backup'}
                  </span>
                  {pendingLogs.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                      {pendingLogs.length} Pending Change(s) Queued
                    </span>
                  )}
                </div>
                {config.lastBackupAt && (
                  <div className="text-[11px] text-slate-500 mt-1.5">
                    Last Backup:{' '}
                    <strong className="text-slate-700 font-mono">
                      {formatInvoiceCreatedDateTime(config.lastBackupAt) || config.lastBackupAt}
                    </strong>
                    {config.lastBackupCounts ? ` · ${config.lastBackupCounts}` : ''}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                {hasActiveToken && config.spreadsheetId && (
                  <>
                    {isLiveAutoActive ? (
                      <button
                        type="button"
                        onClick={onDisableAutoBackup}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Pause Auto-Backup
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRequestEnableAuto}
                        disabled={isSyncing}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        Enable Auto-Backup
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleRequestSyncNow}
                      disabled={isSyncing}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {isSyncing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isSyncing ? 'Backing Up...' : 'Sync Full Backup Now'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Data Covered Breakdown */}
            <div className="pt-3 border-t border-slate-200">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-sky-700" />
                <span>Every Module Included in Backup ({totalRecordsCount} Total Records)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  { label: 'Bookings', count: dataset.bookings.length },
                  { label: 'Custom & SI', count: dataset.customSiRecords.length },
                  { label: 'Drayage', count: dataset.drayages.length },
                  { label: 'Freight Invoices', count: dataset.invoices.length },
                  { label: 'Quotations', count: dataset.quotations.length },
                  { label: 'Customers', count: dataset.customers.length },
                  { label: 'KYC Records', count: dataset.kycRecords.length },
                  { label: 'Salary Payroll', count: dataset.salaries.length },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between"
                  >
                    <span className="text-slate-600 font-medium truncate">{item.label}</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Queued Change Log Preview */}
            {pendingLogs.length > 0 && (
              <div className="pt-3 border-t border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-1.5">
                  Recent Changes Queued for Sheet Backup ({pendingLogs.length})
                </div>
                <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-[11px]">
                  {pendingLogs
                    .slice(-5)
                    .reverse()
                    .map((log) => (
                      <div
                        key={log.id}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2 bg-white"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-bold text-sky-800">{log.action}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="font-semibold text-slate-800">{log.module}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600">{log.summary}</span>
                        </div>
                        <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                          {log.recordRef}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            All 13 tabs + permanent Backup Change Log are updated safely.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 sm:py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
          >
            Close
          </button>
        </div>
      </div>

      {/* Explicit User Confirmation Modal before Mutating Google Sheets */}
      {confirmAction && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{confirmAction.title}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmAction.description}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteConfirmed}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
