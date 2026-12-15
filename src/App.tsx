import { useState, useEffect, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import {
  BookingConfirmation,
  FreightInvoice,
  InvoiceStatus,
  CompanyProfile,
  ActiveTab,
  AppUser,
  AuthSession,
  Language,
  Customer,
  Shipper,
  Consignee,
  NotifyParty,
  StockItem,
  TruckingSheet,
  TruckingCompany,
  MasterData,
  KycRecord,
  Quotation,
  CustomSiRecord,
  DrayageRecord,
  SalaryRecord,
  ActivityLogEntry,
  AuditActionType,
} from './types';
import {
  getCompanyProfile,
  saveCompanyProfile,
  getBookings,
  saveBookings,
  getInvoices,
  saveInvoices,
  getQuotations,
  saveQuotations,
  getUsers,
  saveUsers,
  getCurrentSession,
  saveCurrentSession,
  clearCurrentSession,
  resetAllToDefault,
  getCustomers,
  saveCustomers,
  getShippers,
  saveShippers,
  getConsignees,
  saveConsignees,
  getNotifyParties,
  saveNotifyParties,
  getStocks,
  saveStocks,
  getTruckingSheets,
  saveTruckingSheets,
  getTruckingCompanies,
  saveTruckingCompanies,
  getMasters,
  saveMasters,
  getKycRecords,
  saveKycRecords,
  getCustomSiRecords,
  saveCustomSiRecords,
  getDrayages,
  saveDrayages,
  getSalaries,
  saveSalaries,
  getActivityLogs,
  saveActivityLogs,
} from './utils/storage';
import {
  initializeAndSeedCloudData,
  subscribeToCloudBookings,
  saveBookingToCloud,
  deleteBookingFromCloud,
  subscribeToCloudInvoices,
  saveInvoiceToCloud,
  deleteInvoiceFromCloud,
  subscribeToCloudQuotations,
  saveQuotationToCloud,
  deleteQuotationFromCloud,
  subscribeToCloudCompanyProfile,
  saveCompanyProfileToCloud,
  subscribeToCloudUsers,
  saveUserToCloud,
  deleteUserFromCloud,
  subscribeToCloudCustomers,
  saveCustomerToCloud,
  deleteCustomerFromCloud,
  subscribeToCloudShippers,
  saveShipperToCloud,
  deleteShipperFromCloud,
  subscribeToCloudConsignees,
  saveConsigneeToCloud,
  deleteConsigneeFromCloud,
  subscribeToCloudNotifyParties,
  saveNotifyPartyToCloud,
  deleteNotifyPartyFromCloud,
  subscribeToCloudStocks,
  saveStockToCloud,
  deleteStockFromCloud,
  subscribeToCloudTruckingSheets,
  saveTruckingSheetToCloud,
  deleteTruckingSheetFromCloud,
  subscribeToCloudTruckingCompanies,
  saveTruckingCompanyToCloud,
  deleteTruckingCompanyFromCloud,
  subscribeToCloudMasters,
  saveMastersToCloud,
  subscribeToCloudKycRecords,
  saveKycRecordToCloud,
  deleteKycRecordFromCloud,
  subscribeToCloudCustomSiRecords,
  saveCustomSiRecordToCloud,
  subscribeToCloudDrayages,
  saveDrayageToCloud,
  deleteDrayageFromCloud,
  subscribeToCloudSalaries,
  saveSalaryToCloud,
  deleteSalaryFromCloud,
  subscribeToCloudActivityLogs,
  saveActivityLogToCloud,
  subscribeToCloudStatus,
  getCloudStatus,
  CloudSyncStatus,
} from './services/firebase';
import {
  addDaysToLocalYmd,
  compareCyCutDatesDesc,
  computeOverallProfitLossSummary,
  computeCustomerInvoiceFinance,
  computeInvoiceJpyTotalsFromItems,
  formatInvoiceAmount,
  getLocalTodayYmd,
  getYokohamaCustomUrgentAlerts,
  isUsdOnlyInvoice,
  matchByShipmentKeys,
} from './utils/interconnection';
import { exportAllRecordsToExcel } from './utils/excelExport';
import { downloadElementAsPdf } from './utils/pdfExport';
import { getStoredLanguage, setStoredLanguage, translations } from './utils/translations';
import { canAccessTab, getEffectivePermissions, getFirstAllowedTab } from './utils/permissions';
import { Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { AdminTeamManagement } from './components/AdminTeamManagement';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { StatsOverview } from './components/StatsOverview';
import { BookingList } from './components/BookingList';
import { InvoiceList } from './components/InvoiceList';
import { BookingFormModal } from './components/BookingFormModal';
import { InvoiceFormModal } from './components/InvoiceFormModal';
import { DocumentViewModal } from './components/DocumentViewModal';
import { CompanyProfileModal } from './components/CompanyProfileModal';
import { SendCustomerModal } from './components/SendCustomerModal';
import { BookingDocumentView } from './components/BookingDocumentView';
import { InvoiceDocumentView } from './components/InvoiceDocumentView';
import { QuotationDocumentView } from './components/QuotationDocumentView';
import { QuotationManagement } from './components/QuotationManagement';
import { CustomerPaymentManagement } from './components/CustomerPaymentManagement';
import { CustomerManagement } from './components/CustomerManagement';
import { KycManagement } from './components/KycManagement';
import { MasterDataManager } from './components/MasterDataManager';
import { KycPrintModal } from './components/KycPrintModal';
import { TeamFinanceReportModal } from './components/TeamFinanceReportModal';
import { EtaScheduleReportModal } from './components/EtaScheduleReportModal';
import { OwnerSimpleDashboard } from './components/OwnerSimpleDashboard';
import { CustomSiManagement } from './components/CustomSiManagement';
import { DrayageManagement } from './components/DrayageManagement';
import { SalaryManagement } from './components/SalaryManagement';
import { GoogleSheetsBackupModal } from './components/GoogleSheetsBackupModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  BackupChangeLogEntry,
  buildBackupSnapshotJson,
  clearCachedGoogleBackupToken,
  createBackupSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  FullBackupDataset,
  getGoogleBackupAccessToken,
  getStoredBackupConfig,
  getStoredPendingBackupLogs,
  GoogleAuthExpiredError,
  googleBackupLogout,
  googleBackupSignIn,
  GoogleSheetsBackupConfig,
  initGoogleBackupAuth,
  saveBackupConfigToCloud,
  saveStoredPendingBackupLogs,
  subscribeToCloudBackupConfig,
  syncFullBackupToGoogleSheet,
} from './services/googleSheetsBackup';
import {
  FileText,
  Receipt,
  FileSpreadsheet,
  Plus,
  ArrowRight,
  ShieldCheck,
  Download,
  Check,
  Loader2,
  Users,
  FileCheck2,
  Cloud,
  Wallet,
  AlertTriangle,
} from 'lucide-react';

import {
  clearPersistedNavigation,
  readPersistedActiveTab,
  readPersistedSubState,
  readTabFromUrl,
  VALID_PAGE_TABS,
  writePersistedActiveTab,
  writePersistedSubState,
} from './utils/tabPersistence';

export default function App() {
  const [company, setCompany] = useState<CompanyProfile>(getCompanyProfile);
  const [bookings, setBookings] = useState<BookingConfirmation[]>(getBookings);
  const [invoices, setInvoices] = useState<FreightInvoice[]>(getInvoices);
  const [quotations, setQuotations] = useState<Quotation[]>(getQuotations);
  const [users, setUsers] = useState<AppUser[]>(getUsers);
  const [session, setSession] = useState<AuthSession>(getCurrentSession);
  const [language, setLanguage] = useState<Language>(getStoredLanguage);
  const [activeTab, setActiveTabState] = useState<ActiveTab>(readPersistedActiveTab);

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    writePersistedActiveTab(tab, { historyMode: 'push' });
  }, []);

  // Logistics Module State
  const [customers, setCustomers] = useState<Customer[]>(getCustomers);
  const [shippers, setShippers] = useState<Shipper[]>(getShippers);
  const [consignees, setConsignees] = useState<Consignee[]>(getConsignees);
  const [notifyParties, setNotifyParties] = useState<NotifyParty[]>(getNotifyParties);
  const [stocks, setStocks] = useState<StockItem[]>(getStocks);
  const [truckingSheets, setTruckingSheets] = useState<TruckingSheet[]>(getTruckingSheets);
  const [truckingCompanies, setTruckingCompanies] = useState<TruckingCompany[]>(getTruckingCompanies);
  const [masters, setMasters] = useState<MasterData>(getMasters);
  const [kycRecords, setKycRecords] = useState<KycRecord[]>(getKycRecords);
  const [customSiRecords, setCustomSiRecords] = useState<CustomSiRecord[]>(getCustomSiRecords);
  const [drayages, setDrayages] = useState<DrayageRecord[]>(getDrayages);
  const [salaries, setSalaries] = useState<SalaryRecord[]>(getSalaries);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(getActivityLogs);

  const t = translations[language];

  const handleToggleLanguage = (newLang: Language) => {
    setLanguage(newLang);
    setStoredLanguage(newLang);
  };

  // Modals state
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<BookingConfirmation | null>(null);

  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<FreightInvoice | null>(null);
  const [invoiceModalFocusSection, setInvoiceModalFocusSection] = useState<'billing' | 'costing'>(
    'billing'
  );
  const [prefillBookingForInvoice, setPrefillBookingForInvoice] =
    useState<BookingConfirmation | null>(null);
  const [prefillDrayagesForInvoice, setPrefillDrayagesForInvoice] =
    useState<DrayageRecord[] | null>(null);

  // Quotation modal state when opened from DocumentViewModal
  const [isQuoteExternalOpen, setIsQuoteExternalOpen] = useState(false);
  const [editingQuotationForTab, setEditingQuotationForTab] = useState<Quotation | null>(null);

  const [isDocViewOpen, setIsDocViewOpen] = useState(false);
  const [docViewType, setDocViewType] = useState<'booking' | 'invoice' | 'quotation'>('booking');
  const [viewingBooking, setViewingBooking] = useState<BookingConfirmation | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<FreightInvoice | null>(null);
  const [viewingQuotation, setViewingQuotation] = useState<Quotation | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  // KYC Print Modal State
  const [isKycModalOpen, setIsKycModalOpen] = useState(false);
  const [kycBooking, setKycBooking] = useState<BookingConfirmation | null>(null);

  // Team P&L, Overdue & Received Payment Briefing PDF Modal State
  const [isTeamReportOpen, setIsTeamReportOpen] = useState(false);
  const [isEtaReportOpen, setIsEtaReportOpen] = useState(false);
  const [teamReportFilteredInvoices, setTeamReportFilteredInvoices] = useState<
    FreightInvoice[] | undefined
  >(undefined);
  const [teamReportFilterActive, setTeamReportFilterActive] = useState(false);

  const handleOpenTeamReport = (scoped?: FreightInvoice[], isFiltered = false) => {
    if (!getEffectivePermissions(session.currentUser).viewProfitLoss) return;
    setTeamReportFilteredInvoices(scoped);
    setTeamReportFilterActive(isFiltered);
    setIsTeamReportOpen(true);
  };

  // Owner-Friendly Simple Mode vs Full Operations Mode (persisted across reloads)
  const [dashboardViewMode, setDashboardViewMode] = useState<'easy' | 'full'>(() =>
    readPersistedSubState('ytl_dash_view_mode_v1', ['easy', 'full'] as const, 'easy')
  );

  const handleSetDashboardViewMode = (mode: 'easy' | 'full') => {
    setDashboardViewMode(mode);
    writePersistedSubState('ytl_dash_view_mode_v1', mode);
  };

  // Send to Customer Modal state
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [sendDocType, setSendDocType] = useState<'booking' | 'invoice' | 'quotation'>('booking');
  const [sendBooking, setSendBooking] = useState<BookingConfirmation | null>(null);
  const [sendInvoice, setSendInvoice] = useState<FreightInvoice | null>(null);
  const [sendQuotation, setSendQuotation] = useState<Quotation | null>(null);

  // Offscreen PDF state for instant table-row PDF downloads
  const [activeBookingForPdf, setActiveBookingForPdf] = useState<BookingConfirmation | null>(
    () => bookings[0] || null
  );
  const [activeInvoiceForPdf, setActiveInvoiceForPdf] = useState<FreightInvoice | null>(
    () => invoices[0] || null
  );
  const [activeQuotationForPdf, setActiveQuotationForPdf] = useState<Quotation | null>(
    () => quotations[0] || null
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadSuccessMessage, setDownloadSuccessMessage] = useState<string | null>(null);
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);

  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(getCloudStatus);

  // Google Sheets Live Backup State (One-Way Data Backup Only)
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [backupConfig, setBackupConfig] = useState<GoogleSheetsBackupConfig>(
    getStoredBackupConfig
  );
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [sessionAutoConsentGranted, setSessionAutoConsentGranted] = useState(false);
  const [isBackupSyncing, setIsBackupSyncing] = useState(false);
  const [backupSyncError, setBackupSyncError] = useState<string | null>(null);
  const [pendingBackupLogs, setPendingBackupLogs] = useState<BackupChangeLogEntry[]>(
    getStoredPendingBackupLogs
  );

  const backupConfigRef = useRef(backupConfig);
  backupConfigRef.current = backupConfig;
  const pendingBackupLogsRef = useRef(pendingBackupLogs);
  pendingBackupLogsRef.current = pendingBackupLogs;
  const sessionAutoConsentRef = useRef(sessionAutoConsentGranted);
  sessionAutoConsentRef.current = sessionAutoConsentGranted;
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const latestDatasetRef = useRef<FullBackupDataset>({
    bookings,
    customSiRecords,
    drayages,
    invoices,
    quotations,
    customers,
    kycRecords,
    salaries,
    masters,
    company,
    users,
  });
  latestDatasetRef.current = {
    bookings,
    customSiRecords,
    drayages,
    invoices,
    quotations,
    customers,
    kycRecords,
    salaries,
    masters,
    company,
    users,
  };

  const executeSheetBackupSync = useCallback(
    async (
      targetDataset?: FullBackupDataset,
      overrideConfig?: GoogleSheetsBackupConfig
    ): Promise<void> => {
      const cfg = overrideConfig || backupConfigRef.current;
      const token = getGoogleBackupAccessToken();
      if (!cfg.spreadsheetId || !token) return;

      const logsToFlush = [...pendingBackupLogsRef.current];
      const datasetSnapshot = targetDataset || latestDatasetRef.current;
      const actor = session.currentUser
        ? `${session.currentUser.name} (${session.currentUser.userId}) [${session.currentUser.role}]`
        : 'System';

      setIsBackupSyncing(true);
      setBackupSyncError(null);
      try {
        const res = await syncFullBackupToGoogleSheet(
          cfg.spreadsheetId,
          token,
          datasetSnapshot,
          logsToFlush,
          actor
        );
        const remainingLogs = pendingBackupLogsRef.current.slice(logsToFlush.length);
        pendingBackupLogsRef.current = remainingLogs;
        setPendingBackupLogs(remainingLogs);
        saveStoredPendingBackupLogs(remainingLogs);

        const nextConfig: GoogleSheetsBackupConfig = {
          ...cfg,
          spreadsheetTitle: res.title || cfg.spreadsheetTitle,
          spreadsheetUrl: res.spreadsheetUrl || cfg.spreadsheetUrl,
          lastBackupAt: res.syncedAt,
          lastBackupStatus: 'Synced',
          lastBackupCounts: res.summaryText,
          updatedAt: res.syncedAt,
        };
        backupConfigRef.current = nextConfig;
        setBackupConfig(nextConfig);
        saveBackupConfigToCloud(nextConfig).catch(console.error);
      } catch (err) {
        if (err instanceof GoogleAuthExpiredError) {
          clearCachedGoogleBackupToken();
          setHasGoogleToken(false);
          setSessionAutoConsentGranted(false);
          sessionAutoConsentRef.current = false;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Google Sheets backup sync failed. Changes remain queued locally.';
        setBackupSyncError(msg);
      } finally {
        setIsBackupSyncing(false);
      }
    },
    [session.currentUser]
  );

  const stampAuditFields = useCallback(
    <
      T extends {
        createdByName?: string;
        createdByUserId?: string;
        updatedByName?: string;
        updatedByUserId?: string;
        updatedByRole?: 'ADMIN' | 'STAFF' | 'SYSTEM';
      },
    >(
      record: T,
      existing?: { createdByName?: string; createdByUserId?: string }
    ): T => {
      const userName = session.currentUser?.name || 'System';
      const userId = session.currentUser?.userId || 'system';
      const userRole = session.currentUser?.role || 'SYSTEM';
      return {
        ...record,
        createdByName: existing?.createdByName || record.createdByName || userName,
        createdByUserId: existing?.createdByUserId || record.createdByUserId || userId,
        updatedByName: userName,
        updatedByUserId: userId,
        updatedByRole: userRole,
      };
    },
    [session.currentUser]
  );

  const recordTeamActivity = useCallback(
    (
      action: AuditActionType,
      moduleName: string,
      recordRef: string,
      summary: string,
      recordId?: string,
      details?: string
    ) => {
      const current = session.currentUser;
      const entry: ActivityLogEntry = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`.slice(0, 128),
        timestamp: new Date().toISOString().slice(0, 50),
        action,
        module: (moduleName || 'System').slice(0, 60),
        recordId: recordId ? String(recordId).slice(0, 128) : undefined,
        recordRef: (recordRef || '-').slice(0, 150),
        userId: (current?.userId || 'system').slice(0, 100),
        userName: (current?.name || 'System').slice(0, 150),
        userRole: current?.role || 'SYSTEM',
        summary: (summary || 'Updated record').slice(0, 500),
        details: details ? details.slice(0, 1000) : undefined,
      };
      setActivityLogs((prev) => {
        const next = [entry, ...prev].slice(0, 500);
        saveActivityLogs(next);
        return next;
      });
      saveActivityLogToCloud(entry).catch(console.error);
    },
    [session.currentUser]
  );

  const recordBackupChange = useCallback(
    (
      action: 'CREATE' | 'UPDATE' | 'DELETE',
      module: string,
      recordRef: string,
      summary: string,
      snapshotData: unknown,
      datasetOverride?: Partial<FullBackupDataset>,
      auditOverride?: {
        action?: AuditActionType;
        recordId?: string;
        details?: string;
      }
    ) => {
      if (datasetOverride) {
        latestDatasetRef.current = {
          ...latestDatasetRef.current,
          ...datasetOverride,
        };
      }

      const actorDisplay = session.currentUser
        ? `${session.currentUser.name} (${session.currentUser.userId}) [${session.currentUser.role}]`
        : 'System';

      const entry: BackupChangeLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        action,
        module,
        recordRef: recordRef || '-',
        changedBy: actorDisplay,
        summary,
        snapshotJson: buildBackupSnapshotJson(snapshotData),
      };

      const nextLogs = [...pendingBackupLogsRef.current, entry];
      pendingBackupLogsRef.current = nextLogs;
      setPendingBackupLogs(nextLogs);
      saveStoredPendingBackupLogs(nextLogs);

      recordTeamActivity(
        auditOverride?.action || action,
        module,
        recordRef,
        summary,
        auditOverride?.recordId,
        auditOverride?.details
      );

      const cfg = backupConfigRef.current;
      if (
        cfg.spreadsheetId &&
        cfg.autoBackupEnabled &&
        sessionAutoConsentRef.current &&
        getGoogleBackupAccessToken()
      ) {
        if (autoSyncTimerRef.current) {
          clearTimeout(autoSyncTimerRef.current);
        }
        autoSyncTimerRef.current = setTimeout(() => {
          executeSheetBackupSync(latestDatasetRef.current);
        }, 900);
      }
    },
    [executeSheetBackupSync, recordTeamActivity, session.currentUser]
  );

  // Google Sheets OAuth listener (keeps token strictly in memory)
  useEffect(() => {
    const unsubAuth = initGoogleBackupAuth(
      (user) => {
        setGoogleUserEmail(user.email || null);
        setHasGoogleToken(Boolean(getGoogleBackupAccessToken()));
      },
      () => {
        setHasGoogleToken(false);
        setSessionAutoConsentGranted(false);
        sessionAutoConsentRef.current = false;
      }
    );
    const unsubBackupCfg = subscribeToCloudBackupConfig((cfg) => {
      backupConfigRef.current = cfg;
      setBackupConfig(cfg);
    });
    return () => {
      unsubAuth();
      unsubBackupCfg();
      if (autoSyncTimerRef.current) {
        clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, []);

  const handleGoogleBackupSignIn = async () => {
    setBackupSyncError(null);
    const res = await googleBackupSignIn();
    if (res) {
      setGoogleUserEmail(res.user.email || null);
      setHasGoogleToken(true);
      if (backupConfigRef.current.spreadsheetId) {
        const nextCfg: GoogleSheetsBackupConfig = {
          ...backupConfigRef.current,
          linkedGoogleEmail: res.user.email || backupConfigRef.current.linkedGoogleEmail,
        };
        backupConfigRef.current = nextCfg;
        setBackupConfig(nextCfg);
        saveBackupConfigToCloud(nextCfg).catch(console.error);
      }
    }
  };

  const handleGoogleBackupDisconnect = async () => {
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
    }
    await googleBackupLogout();
    setHasGoogleToken(false);
    setGoogleUserEmail(null);
    setSessionAutoConsentGranted(false);
    sessionAutoConsentRef.current = false;
  };

  const handleCreateBackupSheet = async (customTitle: string) => {
    const token = getGoogleBackupAccessToken();
    if (!token) {
      throw new Error('Please Sign in with Google first.');
    }
    setIsBackupSyncing(true);
    setBackupSyncError(null);
    try {
      const created = await createBackupSpreadsheet(token, customTitle);
      const nextConfig: GoogleSheetsBackupConfig = {
        spreadsheetId: created.spreadsheetId,
        spreadsheetUrl: created.spreadsheetUrl,
        spreadsheetTitle: created.title,
        autoBackupEnabled: true,
        linkedGoogleEmail: googleUserEmail || undefined,
        updatedAt: new Date().toISOString(),
      };
      backupConfigRef.current = nextConfig;
      setBackupConfig(nextConfig);
      setSessionAutoConsentGranted(true);
      sessionAutoConsentRef.current = true;
      await saveBackupConfigToCloud(nextConfig);
      await executeSheetBackupSync(latestDatasetRef.current, nextConfig);
      setDownloadSuccessMessage('Google Backup Sheet created & all data saved!');
      setTimeout(() => setDownloadSuccessMessage(null), 3500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create Google Sheet.';
      setBackupSyncError(msg);
      throw err;
    } finally {
      setIsBackupSyncing(false);
    }
  };

  const handleLinkExistingBackupSheet = async (urlOrId: string) => {
    const token = getGoogleBackupAccessToken();
    if (!token) {
      throw new Error('Please Sign in with Google first.');
    }
    const id = extractSpreadsheetId(urlOrId);
    if (!id) {
      throw new Error('Invalid Google Sheet URL or Spreadsheet ID.');
    }
    setBackupSyncError(null);
    const meta = await fetchSpreadsheetMetadata(id, token);
    const nextConfig: GoogleSheetsBackupConfig = {
      ...backupConfigRef.current,
      spreadsheetId: meta.spreadsheetId,
      spreadsheetUrl: meta.spreadsheetUrl,
      spreadsheetTitle: meta.title,
      autoBackupEnabled: true,
      linkedGoogleEmail: googleUserEmail || backupConfigRef.current.linkedGoogleEmail,
      updatedAt: new Date().toISOString(),
    };
    backupConfigRef.current = nextConfig;
    setBackupConfig(nextConfig);
    await saveBackupConfigToCloud(nextConfig);
    setDownloadSuccessMessage(`Linked "${meta.title}" — click Sync or Enable Auto-Backup!`);
    setTimeout(() => setDownloadSuccessMessage(null), 3500);
  };

  const handleSyncBackupNowConfirmed = async () => {
    await executeSheetBackupSync(latestDatasetRef.current);
    setDownloadSuccessMessage('All records backed up to Google Sheets!');
    setTimeout(() => setDownloadSuccessMessage(null), 3500);
  };

  const handleConfirmEnableAutoBackup = async () => {
    const nextConfig: GoogleSheetsBackupConfig = {
      ...backupConfigRef.current,
      autoBackupEnabled: true,
      updatedAt: new Date().toISOString(),
    };
    backupConfigRef.current = nextConfig;
    setBackupConfig(nextConfig);
    setSessionAutoConsentGranted(true);
    sessionAutoConsentRef.current = true;
    await saveBackupConfigToCloud(nextConfig);
    await executeSheetBackupSync(latestDatasetRef.current, nextConfig);
    setDownloadSuccessMessage('Auto-Backup enabled & synced to Google Sheets!');
    setTimeout(() => setDownloadSuccessMessage(null), 3500);
  };

  const handleDisableAutoBackup = () => {
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
    }
    setSessionAutoConsentGranted(false);
    sessionAutoConsentRef.current = false;
    const nextConfig: GoogleSheetsBackupConfig = {
      ...backupConfigRef.current,
      autoBackupEnabled: false,
      updatedAt: new Date().toISOString(),
    };
    backupConfigRef.current = nextConfig;
    setBackupConfig(nextConfig);
    saveBackupConfigToCloud(nextConfig).catch(console.error);
  };

  // Initialize and subscribe to real-time Cloud Firestore updates
  useEffect(() => {
    initializeAndSeedCloudData();

    const unsubStatus = subscribeToCloudStatus(setCloudStatus);
    const unsubBookings = subscribeToCloudBookings(setBookings);
    const unsubInvoices = subscribeToCloudInvoices(setInvoices);
    const unsubQuotations = subscribeToCloudQuotations(setQuotations);
    const unsubCompany = subscribeToCloudCompanyProfile(setCompany);
    const unsubUsers = subscribeToCloudUsers(setUsers);
    const unsubCust = subscribeToCloudCustomers(setCustomers);
    const unsubShip = subscribeToCloudShippers(setShippers);
    const unsubCon = subscribeToCloudConsignees(setConsignees);
    const unsubNot = subscribeToCloudNotifyParties(setNotifyParties);
    const unsubStocks = subscribeToCloudStocks(setStocks);
    const unsubSheets = subscribeToCloudTruckingSheets(setTruckingSheets);
    const unsubTrkCo = subscribeToCloudTruckingCompanies(setTruckingCompanies);
    const unsubMasters = subscribeToCloudMasters(setMasters);
    const unsubKyc = subscribeToCloudKycRecords(setKycRecords);
    const unsubCustomSi = subscribeToCloudCustomSiRecords(setCustomSiRecords);
    const unsubDrayages = subscribeToCloudDrayages(setDrayages);
    const unsubSalaries = subscribeToCloudSalaries(setSalaries);
    const unsubActivityLogs = subscribeToCloudActivityLogs(setActivityLogs);

    return () => {
      unsubStatus();
      unsubBookings();
      unsubInvoices();
      unsubQuotations();
      unsubCompany();
      unsubUsers();
      unsubCust();
      unsubShip();
      unsubCon();
      unsubNot();
      unsubStocks();
      unsubSheets();
      unsubTrkCo();
      unsubMasters();
      unsubKyc();
      unsubCustomSi();
      unsubDrayages();
      unsubSalaries();
      unsubActivityLogs();
    };
  }, []);

  // Keep active module synced across URL, storage, refreshes, pagehide, and Back/Forward
  useEffect(() => {
    if (!session.isAuthenticated) return;
    writePersistedActiveTab(activeTab, { historyMode: 'replace' });

    const flushCurrentTab = () => {
      writePersistedActiveTab(activeTab, { historyMode: 'none' });
    };
    window.addEventListener('pagehide', flushCurrentTab);
    window.addEventListener('beforeunload', flushCurrentTab);
    return () => {
      window.removeEventListener('pagehide', flushCurrentTab);
      window.removeEventListener('beforeunload', flushCurrentTab);
    };
  }, [session.isAuthenticated, activeTab]);

  useEffect(() => {
    const syncFromNavigation = (e: Event) => {
      const rawState = 'state' in e ? (e as PopStateEvent).state : null;
      const stateTab = (rawState as { activeTab?: ActiveTab } | null)?.activeTab;
      const candidate =
        stateTab && VALID_PAGE_TABS.includes(stateTab) ? stateTab : readTabFromUrl();
      if (candidate && VALID_PAGE_TABS.includes(candidate)) {
        setActiveTabState(candidate);
        writePersistedActiveTab(candidate, { historyMode: 'none' });
      }
    };
    window.addEventListener('hashchange', syncFromNavigation);
    window.addEventListener('popstate', syncFromNavigation);
    return () => {
      window.removeEventListener('hashchange', syncFromNavigation);
      window.removeEventListener('popstate', syncFromNavigation);
    };
  }, []);

  // Automatically redirect if the current user does not have access to activeTab
  useEffect(() => {
    if (session.isAuthenticated && session.currentUser) {
      if (!canAccessTab(session.currentUser, activeTab)) {
        const fallbackTab = getFirstAllowedTab(session.currentUser);
        setActiveTabState(fallbackTab);
        writePersistedActiveTab(fallbackTab, { historyMode: 'replace' });
      }
    }
  }, [session.isAuthenticated, session.currentUser, activeTab]);

  // --- Auth Handlers ---
  const handleLoginSuccess = (user: AppUser) => {
    const updatedUsers = users.map((u) => (u.id === user.id ? user : u));
    setUsers(updatedUsers);
    saveUsers(updatedUsers);
    saveUserToCloud(user).catch(console.error);

    const newSession: AuthSession = {
      currentUser: user,
      isAuthenticated: true,
      loginTimestamp: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    };
    setSession(newSession);
    saveCurrentSession(newSession);

    const persistedTab =
      activeTab !== 'dashboard' && VALID_PAGE_TABS.includes(activeTab)
        ? activeTab
        : readPersistedActiveTab();
    const targetTab = canAccessTab(user, persistedTab)
      ? persistedTab
      : getFirstAllowedTab(user);
    setActiveTabState(targetTab);
    writePersistedActiveTab(targetTab, { historyMode: 'replace' });
  };

  const handleChangeOwnPassword = async (newPassword: string) => {
    if (!session.currentUser) return;
    const updatedUser: AppUser = {
      ...session.currentUser,
      password: newPassword,
    };
    const updatedUsers = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    setUsers(updatedUsers);
    saveUsers(updatedUsers);
    await saveUserToCloud(updatedUser).catch((err) => {
      console.error(err);
      setCloudSaveError('Failed to sync new password to cloud database.');
    });

    const updatedSession: AuthSession = {
      ...session,
      currentUser: updatedUser,
    };
    setSession(updatedSession);
    saveCurrentSession(updatedSession);
    recordBackupChange(
      'UPDATE',
      'Team User',
      updatedUser.userId,
      `Password updated for ${updatedUser.userId}`,
      { id: updatedUser.id, userId: updatedUser.userId, name: updatedUser.name },
      { users: updatedUsers }
    );
    setDownloadSuccessMessage('Password changed successfully!');
    setTimeout(() => setDownloadSuccessMessage(null), 3000);
  };

  const handleLogout = () => {
    clearCurrentSession();
    clearPersistedNavigation();
    setActiveTabState('dashboard');
    setSession({
      currentUser: null,
      isAuthenticated: false,
    });
  };

  // --- User Management Handlers (Admin) ---
  const handleAddUser = (newUser: AppUser) => {
    setCloudSaveError(null);
    const updated = [newUser, ...users];
    setUsers(updated);
    saveUsers(updated);
    saveUserToCloud(newUser).catch((err) => {
      console.error(err);
      setCloudSaveError(`Failed to save user "${newUser.userId}" to database.`);
    });
    const { password: _pw, ...safeUser } = newUser;
    recordBackupChange(
      'CREATE',
      'Team User',
      newUser.userId,
      `Added team account ${newUser.name} (${newUser.role})`,
      safeUser,
      { users: updated }
    );
  };

  const handleUpdateUser = (updatedUser: AppUser) => {
    setCloudSaveError(null);
    const updated = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    setUsers(updated);
    saveUsers(updated);
    saveUserToCloud(updatedUser).catch((err) => {
      console.error(err);
      setCloudSaveError(`Failed to update user "${updatedUser.userId}" in database.`);
    });
    if (session.currentUser?.id === updatedUser.id) {
      const updatedSession = { ...session, currentUser: updatedUser };
      setSession(updatedSession);
      saveCurrentSession(updatedSession);
    }
    const { password: _pw, ...safeUser } = updatedUser;
    recordBackupChange(
      'UPDATE',
      'Team User',
      updatedUser.userId,
      `Updated team account ${updatedUser.name} (${updatedUser.role})`,
      safeUser,
      { users: updated }
    );
  };

  const handleDeleteUser = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    const updated = users.filter((u) => u.id !== userId);
    setUsers(updated);
    saveUsers(updated);
    deleteUserFromCloud(userId).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Team User',
      target?.userId || userId,
      `Deleted team account ${target?.name || userId}`,
      { id: userId, userId: target?.userId },
      { users: updated }
    );
  };

  // Direct PDF Download Handler for Bookings
  const handleDirectDownloadBooking = async (booking: BookingConfirmation) => {
    try {
      setDownloadingId(booking.id);
      flushSync(() => {
        setActiveBookingForPdf(booking);
      });
      await new Promise((r) => setTimeout(r, 60));
      await downloadElementAsPdf({
        elementId: 'direct-pdf-booking',
        filename: `Booking_Confirmation_${booking.bookingNumber}.pdf`,
      });
      setDownloadSuccessMessage(`Booking #${booking.bookingNumber} PDF downloaded!`);
      setTimeout(() => setDownloadSuccessMessage(null), 3500);
    } catch (err) {
      console.error('PDF download error:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  // Direct PDF Download Handler for Invoices
  const handleDirectDownloadInvoice = async (invoice: FreightInvoice) => {
    try {
      setDownloadingId(invoice.id);
      flushSync(() => {
        setActiveInvoiceForPdf(invoice);
      });
      await new Promise((r) => setTimeout(r, 60));
      await downloadElementAsPdf({
        elementId: 'direct-pdf-invoice',
        filename: `Freight_Invoice_${invoice.invoiceNo}.pdf`,
      });
      setDownloadSuccessMessage(`Invoice #${invoice.invoiceNo} PDF downloaded!`);
      setTimeout(() => setDownloadSuccessMessage(null), 3500);
    } catch (err) {
      console.error('PDF download error:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  // Direct PDF Download Handler for Quotations
  const handleDirectDownloadQuotation = async (quotation: Quotation) => {
    try {
      setDownloadingId(quotation.id);
      flushSync(() => {
        setActiveQuotationForPdf(quotation);
      });
      await new Promise((r) => setTimeout(r, 60));
      await downloadElementAsPdf({
        elementId: 'direct-pdf-quotation',
        filename: `Quotation_${quotation.quotationNo}.pdf`,
      });
      setDownloadSuccessMessage(`Quotation #${quotation.quotationNo} PDF downloaded!`);
      setTimeout(() => setDownloadSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Quotation PDF download error:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  // Send to Customer Handlers
  const handleSendBooking = (booking: BookingConfirmation) => {
    setSendBooking(booking);
    setSendInvoice(null);
    setSendQuotation(null);
    setSendDocType('booking');
    setIsSendModalOpen(true);
  };

  const handleSendInvoice = (invoice: FreightInvoice) => {
    setSendInvoice(invoice);
    setSendBooking(null);
    setSendQuotation(null);
    setSendDocType('invoice');
    setIsSendModalOpen(true);
  };

  const handleSendQuotation = (quotation: Quotation) => {
    setSendQuotation(quotation);
    setSendBooking(null);
    setSendInvoice(null);
    setSendDocType('quotation');
    setIsSendModalOpen(true);
  };

  // KYC Print Handler
  const handleOpenKycModal = (booking: BookingConfirmation) => {
    setKycBooking(booking);
    setIsKycModalOpen(true);
  };

  // --- Booking CRUD Handlers + Cross-Module Cascade Sync ---
  const handleSaveBooking = (booking: BookingConfirmation) => {
    const existing = bookings.find((b) => b.id === booking.id);
    const exists = Boolean(existing);
    const stampedBooking = stampAuditFields(booking, existing);
    const updated = exists
      ? bookings.map((b) => (b.id === stampedBooking.id ? stampedBooking : b))
      : [stampedBooking, ...bookings];
    setBookings(updated);
    saveBookings(updated);
    saveBookingToCloud(stampedBooking).catch(console.error);

    // Cascade shared booking details across connected Freight Invoices (Quotations remain standalone)
    const targetKeys = {
      id: stampedBooking.id,
      bookingNo: stampedBooking.bookingNumber,
      shipmentNo: stampedBooking.shipmentNo,
      blNo: stampedBooking.blNo,
    };
    const vesselVoy = `${stampedBooking.vessel} ${stampedBooking.voyage}`.trim();
    const now = new Date().toISOString();

    let invsChanged = false;
    const syncedInvs = invoices.map((inv) => {
      if (
        matchByShipmentKeys(
          {
            bookingId: inv.linkedBookingId,
            bookingNo: inv.bookingNo,
            shipmentNo: inv.shipmentNo,
            blNo: inv.blNo,
          },
          targetKeys
        )
      ) {
        invsChanged = true;
        const patched: FreightInvoice = stampAuditFields(
          {
            ...inv,
            linkedBookingId: stampedBooking.id,
            bookingNo: stampedBooking.bookingNumber,
            shipmentNo: stampedBooking.shipmentNo || inv.shipmentNo,
            blNo: stampedBooking.blNo || inv.blNo,
            customerName: stampedBooking.customerCompany || inv.customerName,
            shippingCompany: stampedBooking.shippingCompany || inv.shippingCompany,
            vesselVoyage: vesselVoy || inv.vesselVoyage,
            portFrom: stampedBooking.pol || stampedBooking.por || inv.portFrom,
            portTo: stampedBooking.pod || inv.portTo,
            etd: stampedBooking.etd || inv.etd,
            eta: stampedBooking.eta || inv.eta,
            containerCount: stampedBooking.containerCount || inv.containerCount,
            containerSize: stampedBooking.containerSize || inv.containerSize,
            containerNumbers: stampedBooking.containerNumbers || inv.containerNumbers,
            updatedAt: now,
          },
          inv
        );
        saveInvoiceToCloud(patched).catch(console.error);
        return patched;
      }
      return inv;
    });
    if (invsChanged) {
      setInvoices(syncedInvs);
      saveInvoices(syncedInvs);
    }

    // Auto-create or sync Custom & SI record when Custom By is Yokohama Trading
    let nextCustomSiRecords = customSiRecords;
    if (stampedBooking.customBy === 'YOKOHAMA_TRADING') {
      const existingCsi =
        customSiRecords.find((r) => r.bookingId === stampedBooking.id) ||
        customSiRecords.find((r) => r.bookingNumber === stampedBooking.bookingNumber);
      if (!existingCsi) {
        const newCsi: CustomSiRecord = stampAuditFields<CustomSiRecord>({
          id: `csi-${stampedBooking.id}`,
          bookingId: stampedBooking.id,
          bookingNumber: stampedBooking.bookingNumber,
          docReceivedStatus: 'PENDING',
          customStatus: 'PENDING',
          blStatus: 'DRAFT S/I PENDING',
          googleDriveLink: '',
          remarks: '',
          createdAt: now,
          updatedAt: now,
        });
        nextCustomSiRecords = [newCsi, ...customSiRecords];
        setCustomSiRecords(nextCustomSiRecords);
        saveCustomSiRecords(nextCustomSiRecords);
        saveCustomSiRecordToCloud(newCsi).catch(console.error);
      } else if (
        existingCsi.bookingNumber !== stampedBooking.bookingNumber ||
        existingCsi.bookingId !== stampedBooking.id
      ) {
        const syncedCsi: CustomSiRecord = stampAuditFields(
          {
            ...existingCsi,
            bookingId: stampedBooking.id,
            bookingNumber: stampedBooking.bookingNumber,
            updatedAt: now,
          },
          existingCsi
        );
        nextCustomSiRecords = customSiRecords.map((r) => (r.id === existingCsi.id ? syncedCsi : r));
        setCustomSiRecords(nextCustomSiRecords);
        saveCustomSiRecords(nextCustomSiRecords);
        saveCustomSiRecordToCloud(syncedCsi).catch(console.error);
      }
    }

    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Bookings',
      stampedBooking.bookingNumber,
      `${stampedBooking.customerCompany} · ${stampedBooking.pol || 'Japan'} -> ${stampedBooking.pod || ''} (CY Cut: ${stampedBooking.cyCutDate || '—'} · ETA: ${stampedBooking.eta || '—'}) · Status: ${stampedBooking.status}`,
      stampedBooking,
      {
        bookings: updated,
        invoices: invsChanged ? syncedInvs : invoices,
        customSiRecords: nextCustomSiRecords,
      },
      { recordId: stampedBooking.id }
    );
  };

  const handleQuickUpdateBookingEta = (booking: BookingConfirmation, newEta: string) => {
    handleSaveBooking({
      ...booking,
      eta: newEta,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteBooking = (id: string) => {
    const target = bookings.find((b) => b.id === id);
    const updated = bookings.filter((b) => b.id !== id);
    setBookings(updated);
    saveBookings(updated);
    deleteBookingFromCloud(id).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Bookings',
      target?.bookingNumber || id,
      `Deleted booking ${target?.bookingNumber || id} (${target?.customerCompany || ''})`,
      target || { id },
      { bookings: updated },
      { recordId: id }
    );
  };

  const handleDuplicateBooking = (booking: BookingConfirmation) => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const duplicated: BookingConfirmation = stampAuditFields({
      ...booking,
      id: `bkg-${Date.now()}`,
      bookingNumber: `TYO${randomNum}`,
      date: getLocalTodayYmd(),
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const updated = [duplicated, ...bookings];
    setBookings(updated);
    saveBookings(updated);
    saveBookingToCloud(duplicated).catch(console.error);
    recordBackupChange(
      'CREATE',
      'Bookings',
      duplicated.bookingNumber,
      `Duplicated booking from ${booking.bookingNumber} for ${duplicated.customerCompany}`,
      duplicated,
      { bookings: updated },
      { action: 'DUPLICATE', recordId: duplicated.id }
    );
  };

  const handleViewBooking = (booking: BookingConfirmation) => {
    setViewingBooking(booking);
    setViewingInvoice(null);
    setViewingQuotation(null);
    setDocViewType('booking');
    setIsDocViewOpen(true);
  };

  const handleEditBooking = (booking: BookingConfirmation) => {
    setEditingBooking(booking);
    setIsBookingModalOpen(true);
  };

  // --- Standalone Quotation CRUD Handlers (Zero linkage to Bookings, Invoices, or Costing) ---
  const handleSaveQuotation = (quotation: Quotation) => {
    const existing = quotations.find((q) => q.id === quotation.id);
    const exists = Boolean(existing);
    const stampedQuotation = stampAuditFields(quotation, existing);
    const updated = exists
      ? quotations.map((q) => (q.id === stampedQuotation.id ? stampedQuotation : q))
      : [stampedQuotation, ...quotations];
    setQuotations(updated);
    saveQuotations(updated);
    saveQuotationToCloud(stampedQuotation).catch(console.error);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Quotations',
      stampedQuotation.quotationNo,
      `${stampedQuotation.shippingCompany || 'Quote'} · ${stampedQuotation.portFrom} -> ${stampedQuotation.portTo} (¥${Math.round(stampedQuotation.totalSellingJpy || 0).toLocaleString()})`,
      stampedQuotation,
      { quotations: updated },
      { recordId: stampedQuotation.id }
    );
  };

  const handleDeleteQuotation = (id: string) => {
    const target = quotations.find((q) => q.id === id);
    const updated = quotations.filter((q) => q.id !== id);
    setQuotations(updated);
    saveQuotations(updated);
    deleteQuotationFromCloud(id).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Quotations',
      target?.quotationNo || id,
      `Deleted quotation ${target?.quotationNo || id}`,
      target || { id },
      { quotations: updated }
    );
  };

  const handleViewQuotation = (quotation: Quotation) => {
    setViewingQuotation(quotation);
    setViewingBooking(null);
    setViewingInvoice(null);
    setDocViewType('quotation');
    setIsDocViewOpen(true);
  };

  // --- Invoice CRUD Handlers + Cascade Linking ---
  const handleSaveInvoice = (invoice: FreightInvoice) => {
    setCloudSaveError(null);
    const fin = computeCustomerInvoiceFinance(invoice);
    const activeRate = Number(invoice.exchangeRate) || 0;
    const normalizedItems = (invoice.items || []).map((item) => {
      if (fin.isUsdInvoice || !(activeRate > 0)) return item;
      const qty = !item.quantity || Number(item.quantity) <= 0 ? 1 : Number(item.quantity);
      const withTax = Number(item.unitPrice || 0) * qty * (1 + (Number(item.taxRate) || 0) / 100);
      const expectedJpy =
        item.currency === 'USD' || item.currency === 'EURO'
          ? Math.round(withTax * activeRate)
          : Math.round(withTax);
      const needsRepair =
        !(Number(item.lineTotalJpy) > 0) && Number(item.unitPrice || 0) > 0;
      return needsRepair ? { ...item, lineTotalJpy: expectedJpy } : item;
    });
    const jpyFallback = computeInvoiceJpyTotalsFromItems({
      items: normalizedItems,
      exchangeRate: activeRate,
      discountJpy: invoice.discountJpy,
    });
    const resolvedSubTotalJpy = fin.isUsdInvoice
      ? 0
      : invoice.subTotalJpy > 0 || jpyFallback.subTotalJpy === 0
      ? Math.round(invoice.subTotalJpy || 0)
      : jpyFallback.subTotalJpy;
    const resolvedGrandTotalJpy = fin.isUsdInvoice
      ? 0
      : invoice.grandTotalJpy > 0 || jpyFallback.grandTotalJpy === 0
      ? Math.round(invoice.grandTotalJpy || 0)
      : jpyFallback.grandTotalJpy;

    const existingInv = invoices.find((i) => i.id === invoice.id);
    const exists = Boolean(existingInv);

    const normalized: FreightInvoice = stampAuditFields(
      {
        ...invoice,
        items: normalizedItems,
        invoiceNo:
          (invoice.invoiceNo || '').trim() ||
          `YTL-FI-${Math.floor(100000 + Math.random() * 900000)}`,
        invoiceCurrency: fin.currency,
        subTotalJpy: resolvedSubTotalJpy,
        discountJpy: fin.isUsdInvoice ? 0 : Math.round(invoice.discountJpy || 0),
        grandTotalJpy: resolvedGrandTotalJpy,
        amountReceivedJpy: fin.isUsdInvoice ? 0 : fin.receivedJpy,
        outstandingBalanceJpy: fin.isUsdInvoice ? 0 : fin.outstandingJpy,
        subTotalUsd: fin.isUsdInvoice ? invoice.subTotalUsd : 0,
        discountUsd: fin.isUsdInvoice ? invoice.discountUsd : 0,
        grandTotalUsd: fin.isUsdInvoice ? fin.totalUsd : 0,
        amountReceivedUsd: fin.isUsdInvoice ? fin.receivedUsd : 0,
        outstandingBalanceUsd: fin.isUsdInvoice ? fin.outstandingUsd : 0,
        status: fin.invoiceStatus,
        createdAt: invoice.createdAt || new Date().toISOString(),
      },
      existingInv
    );

    const updated = exists
      ? invoices.map((i) => (i.id === normalized.id ? normalized : i))
      : [normalized, ...invoices];
    setInvoices(updated);
    saveInvoices(updated);
    saveInvoiceToCloud(normalized)
      .then(() => {
        setDownloadSuccessMessage(`Invoice #${normalized.invoiceNo} saved to Cloud Database!`);
        setTimeout(() => setDownloadSuccessMessage(null), 3000);
      })
      .catch((err) => {
        console.error(err);
        setCloudSaveError(
          `Database save failed for Invoice #${normalized.invoiceNo}. Check network connection and try again.`
        );
      });

    // Sync BL/Shipment numbers back to linked Booking (Quotations remain completely standalone)
    const now = new Date().toISOString();
    const invKeys = {
      bookingId: normalized.linkedBookingId,
      bookingNo: normalized.bookingNo,
      shipmentNo: normalized.shipmentNo,
      blNo: normalized.blNo,
    };

    let nextBookingsAfterInv = bookings;
    if (normalized.blNo || normalized.shipmentNo) {
      let bkChanged = false;
      const syncedBk = bookings.map((b) => {
        if (
          matchByShipmentKeys(
            { id: b.id, bookingNo: b.bookingNumber, shipmentNo: b.shipmentNo, blNo: b.blNo },
            invKeys
          )
        ) {
          if (
            (normalized.blNo && b.blNo !== normalized.blNo) ||
            (normalized.shipmentNo && b.shipmentNo !== normalized.shipmentNo)
          ) {
            bkChanged = true;
            const patched: BookingConfirmation = stampAuditFields(
              {
                ...b,
                blNo: normalized.blNo || b.blNo,
                shipmentNo: normalized.shipmentNo || b.shipmentNo,
                updatedAt: now,
              },
              b
            );
            saveBookingToCloud(patched).catch(console.error);
            return patched;
          }
        }
        return b;
      });
      if (bkChanged) {
        nextBookingsAfterInv = syncedBk;
        setBookings(syncedBk);
        saveBookings(syncedBk);
      }
    }

    // Sync linkedInvoiceId / linkedInvoiceNo back onto linked Drayage orders
    let nextDrayagesAfterInv = drayages;
    if (normalized.linkedDrayageIds && normalized.linkedDrayageIds.length > 0) {
      let drgChanged = false;
      const syncedDrg = drayages.map((d) => {
        if (normalized.linkedDrayageIds!.includes(d.id)) {
          if (d.linkedInvoiceId !== normalized.id || d.linkedInvoiceNo !== normalized.invoiceNo) {
            drgChanged = true;
            const patched: DrayageRecord = stampAuditFields(
              {
                ...d,
                linkedInvoiceId: normalized.id,
                linkedInvoiceNo: normalized.invoiceNo,
                updatedAt: now,
              },
              d
            );
            saveDrayageToCloud(patched).catch(console.error);
            return patched;
          }
        }
        return d;
      });
      if (drgChanged) {
        nextDrayagesAfterInv = syncedDrg;
        setDrayages(syncedDrg);
        saveDrayages(syncedDrg);
      }
    }

    const prevHistoryLen = existingInv?.paymentHistory?.length || 0;
    const nextHistoryLen = normalized.paymentHistory?.length || 0;
    const isNewPayment = exists && nextHistoryLen > prevHistoryLen;
    const latestTxn = isNewPayment
      ? normalized.paymentHistory![nextHistoryLen - 1]
      : undefined;
    const isDueDateOnlyChange =
      exists &&
      !isNewPayment &&
      existingInv?.paymentDueDate !== normalized.paymentDueDate &&
      existingInv?.grandTotalJpy === normalized.grandTotalJpy &&
      existingInv?.grandTotalUsd === normalized.grandTotalUsd;

    const activityAction: AuditActionType = isNewPayment
      ? 'PAYMENT'
      : exists && existingInv?.status !== normalized.status
      ? 'STATUS'
      : exists
      ? 'UPDATE'
      : 'CREATE';

    const activityModule = isNewPayment || isDueDateOnlyChange
      ? 'Customer Payments'
      : 'Freight Invoices';

    const latestAmt = latestTxn
      ? fin.isUsdInvoice
        ? latestTxn.amountUsd || 0
        : latestTxn.amountJpy || 0
      : 0;
    const formattedLatestAmt = fin.isUsdInvoice
      ? `$${Math.abs(latestAmt).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `¥${Math.abs(latestAmt).toLocaleString()}`;

    const summaryText =
      isNewPayment && latestTxn
        ? latestTxn.kind === 'REFUND' || latestAmt < 0
          ? `${latestTxn.kind === 'CREDIT_TRANSFER' ? 'Applied excess credit from' : 'Refunded excess payment for'} ${normalized.customerName} (${formattedLatestAmt}) · Now ${fin.displayStatus}`
          : latestTxn.kind === 'CREDIT_TRANSFER'
          ? `Applied advance credit to ${normalized.customerName} (${formattedLatestAmt}) · Now ${fin.displayStatus}`
          : `Recorded payment for ${normalized.customerName} (${formattedLatestAmt}) · Now ${fin.displayStatus}`
        : isDueDateOnlyChange
        ? `Updated payment due date for ${normalized.customerName} to ${normalized.paymentDueDate}`
        : `${normalized.customerName} · ${fin.currency} ${fin.totalAmount} · ${fin.displayStatus}`;

    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      activityModule,
      normalized.invoiceNo,
      summaryText,
      normalized,
      { invoices: updated, bookings: nextBookingsAfterInv, drayages: nextDrayagesAfterInv },
      { action: activityAction, recordId: normalized.id }
    );
  };

  const handleDeleteInvoice = (id: string) => {
    const target = invoices.find((i) => i.id === id);
    const updated = invoices.filter((i) => i.id !== id);
    setInvoices(updated);
    saveInvoices(updated);
    deleteInvoiceFromCloud(id).catch(console.error);

    let nextDrayagesAfterDelete = drayages;
    let drgChanged = false;
    const clearedDrg = drayages.map((d) => {
      if (d.linkedInvoiceId === id || target?.linkedDrayageIds?.includes(d.id)) {
        drgChanged = true;
        const patched: DrayageRecord = stampAuditFields(
          {
            ...d,
            linkedInvoiceId: undefined,
            linkedInvoiceNo: undefined,
            updatedAt: new Date().toISOString(),
          },
          d
        );
        saveDrayageToCloud(patched).catch(console.error);
        return patched;
      }
      return d;
    });
    if (drgChanged) {
      nextDrayagesAfterDelete = clearedDrg;
      setDrayages(clearedDrg);
      saveDrayages(clearedDrg);
    }

    recordBackupChange(
      'DELETE',
      'Freight Invoices',
      target?.invoiceNo || id,
      `Deleted invoice ${target?.invoiceNo || id} (${target?.customerName || ''})`,
      target || { id },
      { invoices: updated, drayages: nextDrayagesAfterDelete },
      { recordId: id }
    );
  };

  const handleDuplicateInvoice = (invoice: FreightInvoice) => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const isUsd = isUsdOnlyInvoice(invoice);
    const fin = computeCustomerInvoiceFinance(invoice);
    const duplicated: FreightInvoice = stampAuditFields({
      ...invoice,
      id: `inv-${Date.now()}`,
      invoiceNo: `YTL-FI-${randomNum}`,
      date: getLocalTodayYmd(),
      paymentDueDate: addDaysToLocalYmd(5),
      status: 'PENDING',
      amountReceivedJpy: 0,
      outstandingBalanceJpy: isUsd ? 0 : fin.totalJpy,
      amountReceivedUsd: 0,
      outstandingBalanceUsd: isUsd ? fin.totalUsd : 0,
      paymentHistory: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const updated = [duplicated, ...invoices];
    setInvoices(updated);
    saveInvoices(updated);
    saveInvoiceToCloud(duplicated).catch(console.error);
    recordBackupChange(
      'CREATE',
      'Freight Invoices',
      duplicated.invoiceNo,
      `Duplicated invoice from ${invoice.invoiceNo} for ${duplicated.customerName}`,
      duplicated,
      { invoices: updated },
      { action: 'DUPLICATE', recordId: duplicated.id }
    );
  };

  const handleToggleInvoiceStatus = (id: string) => {
    const todayYmd = getLocalTodayYmd();
    let changedInvoice: FreightInvoice | null = null;
    const updated: FreightInvoice[] = invoices.map((inv) => {
      if (inv.id === id) {
        const markPaid = inv.status !== 'PAID';
        const prevFin = computeCustomerInvoiceFinance(inv);
        const draft: FreightInvoice = prevFin.isUsdInvoice
          ? {
              ...inv,
              amountReceivedJpy: 0,
              outstandingBalanceJpy: 0,
              amountReceivedUsd: markPaid ? Math.max(prevFin.totalUsd, prevFin.receivedUsd) : 0,
              outstandingBalanceUsd: markPaid ? 0 : prevFin.totalUsd,
              lastPaymentDate: markPaid ? todayYmd : inv.lastPaymentDate,
              status: (markPaid ? 'PAID' : 'PENDING') as InvoiceStatus,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...inv,
              amountReceivedJpy: markPaid ? Math.max(prevFin.totalJpy, prevFin.receivedJpy) : 0,
              outstandingBalanceJpy: markPaid ? 0 : prevFin.totalJpy,
              lastPaymentDate: markPaid ? todayYmd : inv.lastPaymentDate,
              status: (markPaid ? 'PAID' : 'PENDING') as InvoiceStatus,
              updatedAt: new Date().toISOString(),
            };
        const fin = computeCustomerInvoiceFinance(draft);
        changedInvoice = stampAuditFields(
          {
            ...draft,
            status: fin.invoiceStatus,
            outstandingBalanceJpy: fin.isUsdInvoice ? 0 : fin.outstandingJpy,
            outstandingBalanceUsd: fin.isUsdInvoice ? fin.outstandingUsd : draft.outstandingBalanceUsd,
          },
          inv
        );
        return changedInvoice;
      }
      return inv;
    });
    setInvoices(updated);
    saveInvoices(updated);
    if (changedInvoice) {
      saveInvoiceToCloud(changedInvoice).catch(console.error);
      const savedInv = changedInvoice as FreightInvoice;
      recordBackupChange(
        'UPDATE',
        'Freight Invoices',
        savedInv.invoiceNo,
        `Marked invoice ${savedInv.invoiceNo} as ${savedInv.status}`,
        savedInv,
        { invoices: updated },
        { action: 'STATUS', recordId: savedInv.id }
      );
    }
  };

  const handleViewInvoice = (invoice: FreightInvoice) => {
    setViewingInvoice(invoice);
    setViewingBooking(null);
    setViewingQuotation(null);
    setDocViewType('invoice');
    setIsDocViewOpen(true);
  };

  const handleEditInvoice = (invoice: FreightInvoice) => {
    setEditingInvoice(invoice);
    setInvoiceModalFocusSection('billing');
    setPrefillBookingForInvoice(null);
    setPrefillDrayagesForInvoice(null);
    setIsInvoiceModalOpen(true);
  };

  const handleEditInvoiceCosting = (invoice: FreightInvoice) => {
    setEditingInvoice(invoice);
    setInvoiceModalFocusSection('costing');
    setPrefillBookingForInvoice(null);
    setPrefillDrayagesForInvoice(null);
    setIsInvoiceModalOpen(true);
  };

  const handleConvertToInvoice = (booking: BookingConfirmation) => {
    setEditingInvoice(null);
    setInvoiceModalFocusSection('billing');
    setPrefillDrayagesForInvoice(null);
    setPrefillBookingForInvoice(booking);
    setIsInvoiceModalOpen(true);
  };

  const handleCreateInvoiceFromDrayages = (records: DrayageRecord[]) => {
    setEditingInvoice(null);
    setInvoiceModalFocusSection('billing');
    setPrefillBookingForInvoice(null);
    setPrefillDrayagesForInvoice(records);
    setIsInvoiceModalOpen(true);
  };

  // --- Customer CRUD (Module 1) ---
  const handleSaveCustomer = (customer: Customer) => {
    const existing = customers.find((c) => c.id === customer.id);
    const exists = Boolean(existing);
    const stampedCustomer = stampAuditFields(customer, existing);
    const updated = exists
      ? customers.map((c) => (c.id === stampedCustomer.id ? stampedCustomer : c))
      : [stampedCustomer, ...customers];
    setCustomers(updated);
    saveCustomers(updated);
    saveCustomerToCloud(stampedCustomer).catch(console.error);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Customers',
      stampedCustomer.name,
      `${stampedCustomer.name} · ${stampedCustomer.tel || stampedCustomer.email || ''}`,
      stampedCustomer,
      { customers: updated },
      { recordId: stampedCustomer.id }
    );
  };

  const handleDeleteCustomer = (id: string) => {
    const target = customers.find((c) => c.id === id);
    const updated = customers.filter((c) => c.id !== id);
    setCustomers(updated);
    saveCustomers(updated);
    deleteCustomerFromCloud(id).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Customers',
      target?.name || id,
      `Deleted customer ${target?.name || id}`,
      target || { id },
      { customers: updated },
      { recordId: id }
    );
  };

  // --- Stock CRUD (Module 3) ---
  const handleSaveStock = (stock: StockItem) => {
    const exists = stocks.some((s) => s.id === stock.id);
    const updated = exists
      ? stocks.map((s) => (s.id === stock.id ? stock : s))
      : [stock, ...stocks];
    setStocks(updated);
    saveStocks(updated);
    saveStockToCloud(stock).catch(console.error);
  };

  const handleDeleteStock = (id: string) => {
    const updated = stocks.filter((s) => s.id !== id);
    setStocks(updated);
    saveStocks(updated);
    deleteStockFromCloud(id).catch(console.error);
  };

  // --- Trucking Sheets CRUD (Module 3A) ---
  const handleSaveTruckingSheet = (sheet: TruckingSheet) => {
    const exists = truckingSheets.some((s) => s.id === sheet.id);
    const updated = exists
      ? truckingSheets.map((s) => (s.id === sheet.id ? sheet : s))
      : [sheet, ...truckingSheets];
    setTruckingSheets(updated);
    saveTruckingSheets(updated);
    saveTruckingSheetToCloud(sheet).catch(console.error);
  };

  const handleDeleteTruckingSheet = (id: string) => {
    const updated = truckingSheets.filter((s) => s.id !== id);
    setTruckingSheets(updated);
    saveTruckingSheets(updated);
    deleteTruckingSheetFromCloud(id).catch(console.error);
  };

  // --- Trucking Companies CRUD (Module 3B) ---
  const handleSaveTruckingCompany = (company: TruckingCompany) => {
    const exists = truckingCompanies.some((c) => c.id === company.id);
    const updated = exists
      ? truckingCompanies.map((c) => (c.id === company.id ? company : c))
      : [company, ...truckingCompanies];
    setTruckingCompanies(updated);
    saveTruckingCompanies(updated);
    saveTruckingCompanyToCloud(company).catch(console.error);
  };

  const handleDeleteTruckingCompany = (id: string) => {
    const updated = truckingCompanies.filter((c) => c.id !== id);
    setTruckingCompanies(updated);
    saveTruckingCompanies(updated);
    deleteTruckingCompanyFromCloud(id).catch(console.error);
  };

  // --- Masters Save ---
  const handleSaveMasters = (newMasters: MasterData) => {
    setMasters(newMasters);
    saveMasters(newMasters);
    saveMastersToCloud(newMasters).catch(console.error);
    recordBackupChange(
      'UPDATE',
      'Master Data',
      'logistics_masters',
      `Lines: ${newMasters.shippingCompanies.length}, POL: ${newMasters.portNames.length}, POD: ${newMasters.destinations.length}, FPOD: ${newMasters.finalDestinations.length}`,
      newMasters,
      { masters: newMasters }
    );
  };

  // --- Dedicated KYC Record Handlers ---
  const handleSaveKycRecord = async (record: KycRecord) => {
    const existing = kycRecords.find((r) => r.id === record.id);
    const exists = Boolean(existing);
    const stampedRecord = stampAuditFields(record, existing);
    const updated = exists
      ? kycRecords.map((r) => (r.id === stampedRecord.id ? stampedRecord : r))
      : [stampedRecord, ...kycRecords];
    setKycRecords(updated);
    saveKycRecords(updated);
    await saveKycRecordToCloud(stampedRecord);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'KYC Records',
      stampedRecord.kycNumber || stampedRecord.id,
      `${stampedRecord.customerCompany} · Status: ${stampedRecord.status}`,
      stampedRecord,
      { kycRecords: updated },
      { recordId: stampedRecord.id }
    );
  };

  const handleDeleteKycRecord = async (recordId: string) => {
    const target = kycRecords.find((r) => r.id === recordId);
    const updated = kycRecords.filter((r) => r.id !== recordId);
    setKycRecords(updated);
    saveKycRecords(updated);
    await deleteKycRecordFromCloud(recordId);
    recordBackupChange(
      'DELETE',
      'KYC Records',
      target?.kycNumber || recordId,
      `Deleted KYC ${target?.kycNumber || recordId}`,
      target || { id: recordId },
      { kycRecords: updated },
      { recordId }
    );
  };

  // --- Custom & SI Handlers ---
  const handleSaveCustomSiRecord = (record: CustomSiRecord) => {
    const existing = customSiRecords.find((r) => r.id === record.id);
    const exists = Boolean(existing);
    const stampedRecord = stampAuditFields(record, existing);
    const updated = exists
      ? customSiRecords.map((r) => (r.id === stampedRecord.id ? stampedRecord : r))
      : [stampedRecord, ...customSiRecords];
    setCustomSiRecords(updated);
    saveCustomSiRecords(updated);
    saveCustomSiRecordToCloud(stampedRecord).catch(console.error);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Custom & SI',
      stampedRecord.bookingNumber,
      `Docs: ${stampedRecord.docReceivedStatus} · Custom: ${stampedRecord.customStatus} · BL: ${stampedRecord.blStatus}`,
      stampedRecord,
      { customSiRecords: updated },
      { recordId: stampedRecord.id }
    );
  };

  // --- Drayage CRUD Handlers ---
  const handleSaveDrayage = (record: DrayageRecord) => {
    const existing = drayages.find((d) => d.id === record.id);
    const exists = Boolean(existing);
    const stampedRecord = stampAuditFields(record, existing);
    const updated = exists
      ? drayages.map((d) => (d.id === stampedRecord.id ? stampedRecord : d))
      : [stampedRecord, ...drayages];
    setDrayages(updated);
    saveDrayages(updated);
    saveDrayageToCloud(stampedRecord).catch(console.error);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Drayage',
      stampedRecord.drayageNo,
      `${stampedRecord.customerCompany} · ${stampedRecord.bookingNo} · ${stampedRecord.status}`,
      stampedRecord,
      { drayages: updated },
      { recordId: stampedRecord.id }
    );
  };

  const handleDeleteDrayage = (id: string) => {
    const target = drayages.find((d) => d.id === id);
    const updated = drayages.filter((d) => d.id !== id);
    setDrayages(updated);
    saveDrayages(updated);
    deleteDrayageFromCloud(id).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Drayage',
      target?.drayageNo || id,
      `Deleted drayage ${target?.drayageNo || id}`,
      target || { id },
      { drayages: updated },
      { recordId: id }
    );
  };

  // --- Salary CRUD Handlers ---
  const handleSaveSalary = (record: SalaryRecord) => {
    const existing = salaries.find((s) => s.id === record.id);
    const exists = Boolean(existing);
    const stampedRecord = stampAuditFields(record, existing);
    const updated = exists
      ? salaries.map((s) => (s.id === stampedRecord.id ? stampedRecord : s))
      : [stampedRecord, ...salaries];
    setSalaries(updated);
    saveSalaries(updated);
    saveSalaryToCloud(stampedRecord).catch(console.error);
    recordBackupChange(
      exists ? 'UPDATE' : 'CREATE',
      'Salary Payroll',
      `${stampedRecord.employeeCode} (${stampedRecord.salaryMonth})`,
      `${stampedRecord.employeeName} · Net ¥${(stampedRecord.netSalaryJpy || 0).toLocaleString()} · ${stampedRecord.status}`,
      stampedRecord,
      { salaries: updated },
      { recordId: stampedRecord.id }
    );
  };

  const handleDeleteSalary = (id: string) => {
    const target = salaries.find((s) => s.id === id);
    const updated = salaries.filter((s) => s.id !== id);
    setSalaries(updated);
    saveSalaries(updated);
    deleteSalaryFromCloud(id).catch(console.error);
    recordBackupChange(
      'DELETE',
      'Salary Payroll',
      target ? `${target.employeeCode} (${target.salaryMonth})` : id,
      `Deleted salary record ${target?.employeeName || id}`,
      target || { id },
      { salaries: updated },
      { recordId: id }
    );
  };

  // Company Profile save
  const handleSaveCompany = (updated: CompanyProfile) => {
    setCompany(updated);
    saveCompanyProfile(updated);
    saveCompanyProfileToCloud(updated).catch(console.error);
    recordBackupChange(
      'UPDATE',
      'Company Profile',
      updated.companyNameEn,
      `Updated company profile & bank details`,
      updated,
      { company: updated }
    );
  };

  // Reset to default sample records
  const handleResetData = () => {
    resetAllToDefault();
    setCompany(getCompanyProfile());
    setBookings(getBookings());
    setInvoices(getInvoices());
    setQuotations(getQuotations());
    setCustomers(getCustomers());
    setKycRecords(getKycRecords());
    setCustomSiRecords(getCustomSiRecords());
    setDrayages(getDrayages());
    setSalaries(getSalaries());
    setStocks(getStocks());
    setTruckingSheets(getTruckingSheets());
    setTruckingCompanies(getTruckingCompanies());
    setMasters(getMasters());
    setUsers(getUsers());
  };

  const handleExportAllExcel = () => {
    if (!getEffectivePermissions(session.currentUser).canExportExcel) return;
    exportAllRecordsToExcel(bookings, invoices, quotations);
  };

  if (!session.isAuthenticated || !session.currentUser) {
    return (
      <>
        <LoginPage
          users={users}
          onLoginSuccess={handleLoginSuccess}
          companyName=""
          language={language}
          onToggleLanguage={handleToggleLanguage}
        />
        <OfflineIndicator />
      </>
    );
  }

  const isAdmin = session.currentUser.role === 'ADMIN';
  const effectivePerms = getEffectivePermissions(session.currentUser);
  const plSummary = computeOverallProfitLossSummary(quotations, invoices);
  const customSiPendingCount = bookings.filter((b) => {
    if (b.customBy !== 'YOKOHAMA_TRADING') return false;
    const rec =
      customSiRecords.find((r) => r.bookingId === b.id) ||
      customSiRecords.find((r) => r.bookingNumber === b.bookingNumber);
    return !rec || rec.docReceivedStatus !== 'DONE';
  }).length;
  const yokohamaCustomAlerts = getYokohamaCustomUrgentAlerts(bookings, customSiRecords);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans overflow-x-clip">
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={session.currentUser}
        language={language}
        cloudStatus={cloudStatus}
        urgentCustomerCount={plSummary.urgentCustomerCount}
        customSiPendingCount={customSiPendingCount}
        sheetBackupLinked={Boolean(backupConfig.spreadsheetId)}
        sheetBackupActive={Boolean(
          backupConfig.spreadsheetId &&
            hasGoogleToken &&
            backupConfig.autoBackupEnabled &&
            sessionAutoConsentGranted
        )}
        sheetBackupPendingCount={pendingBackupLogs.length}
        onToggleLanguage={handleToggleLanguage}
        onOpenSettings={() => isAdmin && setIsSettingsOpen(true)}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onOpenGoogleSheetsBackup={() => setIsBackupModalOpen(true)}
        onExportAllExcel={handleExportAllExcel}
        onLogout={handleLogout}
      />

      {/* Download / Save Toast Notification */}
      {downloadSuccessMessage && (
        <div className="fixed top-16 sm:top-20 right-3 left-3 sm:left-auto sm:right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-bold">
          <Check className="w-4 h-4 text-white shrink-0" />
          <span className="truncate">{downloadSuccessMessage}</span>
        </div>
      )}

      {/* Cloud Database Save Error Alert */}
      {cloudSaveError && (
        <div className="fixed bottom-20 lg:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 max-w-md bg-rose-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 text-xs font-semibold border border-rose-500">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{cloudSaveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setCloudSaveError(null)}
            className="text-rose-200 hover:text-white font-bold px-2 py-1 shrink-0"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 lg:pb-8">

        {/* Global 1-Day-Before-CY-Cut Alert for Custom By: Yokohama Trading */}
        {yokohamaCustomAlerts.length > 0 &&
          (canAccessTab(session.currentUser, 'customSi') ||
            canAccessTab(session.currentUser, 'bookings')) && (
            <div className="mb-4 bg-rose-50 border border-rose-300 rounded-xl p-3.5 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-rose-950 min-w-0">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-rose-900">
                      Urgent Custom Clearance Alert — Yokohama Trading ({yokohamaCustomAlerts.length})
                    </div>
                    <p className="text-xs text-rose-800 mt-0.5">
                      Custom clearance is still pending 1 day before or past CY Cut Date:
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {yokohamaCustomAlerts.slice(0, 5).map((al) => (
                        <span
                          key={al.booking.id}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-medium text-slate-800 tabular-nums"
                        >
                          <span className="font-mono font-bold text-sky-900">
                            {al.booking.bookingNumber}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="truncate max-w-[140px]">
                            {al.booking.customerCompany}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-rose-700 font-bold">
                            CY {al.booking.cyCutDate} ({al.label})
                          </span>
                        </span>
                      ))}
                      {yokohamaCustomAlerts.length > 5 && (
                        <span className="inline-flex items-center px-2 py-1 rounded-md bg-rose-100 text-rose-900 text-[11px] font-bold">
                          +{yokohamaCustomAlerts.length - 5} more
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 w-full sm:w-auto">
                  {canAccessTab(session.currentUser, 'customSi') && activeTab !== 'customSi' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('customSi')}
                      className="flex-1 sm:flex-none min-h-[40px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg whitespace-nowrap shrink-0 text-center"
                    >
                      Open Custom &amp; SI
                    </button>
                  )}
                  {canAccessTab(session.currentUser, 'bookings') && activeTab !== 'bookings' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="flex-1 sm:flex-none min-h-[40px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-bold bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-lg whitespace-nowrap shrink-0 text-center"
                    >
                      View Bookings
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* VIEW: OVERVIEW DASHBOARD */}
        {activeTab === 'dashboard' && canAccessTab(session.currentUser, 'dashboard') && (
          <div className="space-y-4 sm:space-y-6">
            {/* Simple View vs Full Office View Switcher (Only when P&L view right is granted) */}
            {effectivePerms.viewProfitLoss && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-xl px-3.5 sm:px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  Choose Display Mode:
                </span>
                <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleSetDashboardViewMode('easy')}
                    className={`min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 text-center ${
                      dashboardViewMode === 'easy'
                        ? 'bg-sky-700 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Easy Owner View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetDashboardViewMode('full')}
                    className={`min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 text-center ${
                      dashboardViewMode === 'full'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Full Operations View
                  </button>
                </div>
              </div>
            )}

            {effectivePerms.viewProfitLoss && dashboardViewMode === 'easy' ? (
              <OwnerSimpleDashboard
                bookings={bookings}
                invoices={invoices}
                quotations={quotations}
                canEditCosting={effectivePerms.editInvoiceCosting}
                onSaveInvoice={handleSaveInvoice}
                onEditCosting={handleEditInvoiceCosting}
                onViewInvoice={handleViewInvoice}
                onOpenTeamReport={() => handleOpenTeamReport()}
                onOpenEtaReport={() => setIsEtaReportOpen(true)}
                onCreateBooking={() => {
                  setEditingBooking(null);
                  setIsBookingModalOpen(true);
                }}
                onCreateInvoice={() => {
                  setEditingInvoice(null);
                  setInvoiceModalFocusSection('billing');
                  setPrefillBookingForInvoice(null);
                  setIsInvoiceModalOpen(true);
                }}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            ) : (
              <>
            {/* Hero Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white rounded-2xl p-4 sm:p-7 shadow-sm border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
              <div className="space-y-1 sm:space-y-1.5 max-w-2xl w-full">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold tracking-wider text-sky-400 uppercase">
                  <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
                  <span className="truncate">
                    Freight Operations {effectivePerms.viewProfitLoss ? '& Financial Control' : 'Workspace'}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  {effectivePerms.viewProfitLoss
                    ? 'Operations, Profit/Loss & Payment Console'
                    : 'Freight Operations Overview'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300">
                  {effectivePerms.viewProfitLoss
                    ? 'Manage Bookings, Standalone Quotations, Freight Invoices (with Multi-Currency Costing & P/L), and Customer Receivables.'
                    : 'Manage Shipping Bookings, Freight Quotations, Invoices, and Customer Operations assigned to your account.'}
                </p>

                {/* Cloud Firestore Live Status Indicator */}
                <div className="pt-2 flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/50 px-3 py-1 rounded-lg text-emerald-300 text-xs font-semibold shadow-xs">
                    <span className="inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                    <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Cloud Sync: <strong className="text-white">Active</strong></span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                {canAccessTab(session.currentUser, 'bookings') && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBooking(null);
                      setIsBookingModalOpen(true);
                    }}
                    className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>New Booking</span>
                  </button>
                )}

                {canAccessTab(session.currentUser, 'quotations') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('quotations')}
                    className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>Quotations</span>
                  </button>
                )}

                {canAccessTab(session.currentUser, 'invoices') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('invoices')}
                    className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Receipt className="w-4 h-4 shrink-0" />
                    <span>{effectivePerms.viewProfitLoss ? 'Invoices & P/L' : 'Invoices'}</span>
                  </button>
                )}

                {canAccessTab(session.currentUser, 'customerPayments') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('customerPayments')}
                    className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 text-xs font-bold text-slate-900 bg-white hover:bg-slate-100 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Wallet className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>Customer Pay</span>
                  </button>
                )}
              </div>
            </div>

            {/* Urgent Payment Deadlines Strip */}
            {canAccessTab(session.currentUser, 'customerPayments') && plSummary.urgentCustomerCount > 0 && (
              <div className="bg-rose-50 border-2 border-rose-400 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-rose-900">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <div className="text-xs sm:text-sm font-bold">
                    URGENT PAYMENT DEADLINES:
                    <span className="font-semibold ml-1.5">
                      {plSummary.urgentCustomerCount} customer invoice(s) are overdue or due within 5 days.
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('customerPayments')}
                    className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg"
                  >
                    View Customer Due
                  </button>
                </div>
              </div>
            )}

            {/* Metric KPI cards (Only shown when Profit & Loss permission is granted) */}
            {effectivePerms.viewProfitLoss && (
              <StatsOverview
                bookings={bookings}
                invoices={invoices}
                quotations={quotations}
                onSelectBookingsTab={() => setActiveTab('bookings')}
                onSelectQuotationsTab={() => setActiveTab('quotations')}
                onSelectInvoicesTab={() => setActiveTab('invoices')}
                onSelectCustomerPaymentsTab={() => setActiveTab('customerPayments')}
                onOpenTeamReport={() => handleOpenTeamReport()}
              />
            )}

            {/* Split Grid: Recent Bookings & Invoices with Direct PDF Download */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent Bookings Box */}
              {canAccessTab(session.currentUser, 'bookings') && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-700" />
                      <h2 className="text-sm font-bold text-slate-900">{t.recentBookings}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-xs text-sky-700 hover:text-sky-900 font-semibold flex items-center gap-1"
                    >
                      {t.viewAll} ({bookings.length}) <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 mt-2">
                    {[...bookings]
                      .sort((a, b) =>
                        compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.date, b.date)
                      )
                      .slice(0, 4)
                      .map((b) => (
                      <div
                        key={b.id}
                        className="py-3 flex items-center justify-between gap-2 hover:bg-slate-50/70 px-1.5 sm:px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-sky-900 text-xs shrink-0">
                              {b.bookingNumber}
                            </span>
                            <span className="text-[11px] text-slate-500 shrink-0">·</span>
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {b.customerCompany}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {b.shippingCompany} · {b.pol || 'Japan'} →{' '}
                            <span className="font-semibold text-slate-700">{b.pod}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Print KYC Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenKycModal(b)}
                            className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-bold text-emerald-950 bg-emerald-300 hover:bg-emerald-200 rounded-md flex items-center gap-1 shadow-xs"
                            title="Print KYC Record"
                          >
                            <FileCheck2 className="w-3 h-3 text-emerald-900" />
                            KYC
                          </button>

                          {/* Direct PDF Download */}
                          <button
                            type="button"
                            onClick={() => handleDirectDownloadBooking(b)}
                            disabled={downloadingId === b.id}
                            className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-md flex items-center gap-1 shadow-xs transition-colors disabled:opacity-50"
                            title={t.downloadPdf}
                          >
                            {downloadingId === b.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 mt-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBooking(null);
                      setIsBookingModalOpen(true);
                    }}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-900"
                  >
                    {t.addNewBooking}
                  </button>
                </div>
              </div>
              )}

              {/* Recent Invoices Box */}
              {canAccessTab(session.currentUser, 'invoices') && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-700" />
                      <h2 className="text-sm font-bold text-slate-900">{t.recentInvoices}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('invoices')}
                      className="text-xs text-sky-700 hover:text-sky-900 font-semibold flex items-center gap-1"
                    >
                      {t.viewAll} ({invoices.length}) <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 mt-2">
                    {invoices.slice(0, 4).map((inv) => (
                      <div
                        key={inv.id}
                        className="py-3 flex items-center justify-between gap-2 hover:bg-slate-50/70 px-1.5 sm:px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-sky-900 text-xs shrink-0">
                              {inv.invoiceNo}
                            </span>
                            <span className="text-[11px] text-slate-500 shrink-0">·</span>
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {inv.customerName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {inv.portFrom} → {inv.portTo} · Due: {inv.paymentDueDate}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right mr-0.5 sm:mr-1">
                            <div className="font-mono font-bold text-xs text-slate-900 tabular-nums">
                              {(() => {
                                const fin = computeCustomerInvoiceFinance(inv);
                                return formatInvoiceAmount(fin.totalAmount, fin.currency);
                              })()}
                            </div>
                            <span
                              className={`text-[10px] font-semibold ${
                                inv.status === 'PAID' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDirectDownloadInvoice(inv)}
                            disabled={downloadingId === inv.id}
                            className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-md flex items-center gap-1 shadow-xs transition-colors disabled:opacity-50"
                            title={t.downloadPdf}
                          >
                            {downloadingId === inv.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 mt-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInvoice(null);
                      setPrefillBookingForInvoice(null);
                      setIsInvoiceModalOpen(true);
                    }}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-900"
                  >
                    {t.addNewInvoice}
                  </button>
                </div>
              </div>
              )}
            </div>
              </>
            )}
          </div>
        )}

        {/* VIEW: CUSTOMERS */}
        {activeTab === 'customers' && canAccessTab(session.currentUser, 'customers') && (
          <CustomerManagement
            customers={customers}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
          />
        )}

        {/* VIEW: DEDICATED KYC MODULE */}
        {activeTab === 'kyc' && canAccessTab(session.currentUser, 'kyc') && (
          <KycManagement
            kycRecords={kycRecords}
            companyProfile={company}
            customers={customers}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveKycRecord={handleSaveKycRecord}
            onDeleteKycRecord={handleDeleteKycRecord}
          />
        )}

        {/* VIEW: BOOKINGS */}
        {activeTab === 'bookings' && canAccessTab(session.currentUser, 'bookings') && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Shipping Bookings & Cargo Reservations
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vessel voyages, CY cutoff dates, container sizes, and Bill of Lading operations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingBooking(null);
                  setIsBookingModalOpen(true);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 shadow-xs shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Booking Order</span>
              </button>
            </div>

            <BookingList
              bookings={bookings}
              invoices={invoices}
              customSiRecords={customSiRecords}
              language={language}
              canExportExcel={effectivePerms.canExportExcel}
              onView={handleViewBooking}
              onEdit={handleEditBooking}
              onDelete={handleDeleteBooking}
              onDuplicate={handleDuplicateBooking}
              onConvertToInvoice={handleConvertToInvoice}
              onDownloadPdf={handleDirectDownloadBooking}
              onSendCustomer={handleSendBooking}
              onPrintKyc={handleOpenKycModal}
              onOpenEtaReport={() => setIsEtaReportOpen(true)}
              onQuickUpdateEta={handleQuickUpdateBookingEta}
              onOpenCustomSi={
                canAccessTab(session.currentUser, 'customSi')
                  ? () => setActiveTab('customSi')
                  : undefined
              }
              onCreateNew={() => {
                setEditingBooking(null);
                setIsBookingModalOpen(true);
              }}
            />
          </div>
        )}

        {/* VIEW: CUSTOM & SI */}
        {activeTab === 'customSi' && canAccessTab(session.currentUser, 'customSi') && (
          <CustomSiManagement
            bookings={bookings}
            customSiRecords={customSiRecords}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveCustomSiRecord={handleSaveCustomSiRecord}
          />
        )}

        {/* VIEW: DRAYAGE */}
        {activeTab === 'drayage' && canAccessTab(session.currentUser, 'drayage') && (
          <DrayageManagement
            drayages={drayages}
            bookings={bookings}
            truckingCompanies={truckingCompanies}
            customers={customers}
            invoices={invoices}
            company={company}
            canExportExcel={effectivePerms.canExportExcel}
            canViewProfitLoss={effectivePerms.viewProfitLoss}
            onSaveDrayage={handleSaveDrayage}
            onDeleteDrayage={handleDeleteDrayage}
            onCreateInvoiceFromDrayages={handleCreateInvoiceFromDrayages}
            onViewInvoice={handleViewInvoice}
          />
        )}

        {/* VIEW: SALARY */}
        {activeTab === 'salary' && canAccessTab(session.currentUser, 'salary') && (
          <SalaryManagement
            salaries={salaries}
            users={users}
            company={company}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveSalary={handleSaveSalary}
            onDeleteSalary={handleDeleteSalary}
          />
        )}

        {/* VIEW: STANDALONE FREIGHT QUOTATIONS */}
        {activeTab === 'quotations' && canAccessTab(session.currentUser, 'quotations') && (
          <QuotationManagement
            quotations={quotations}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveQuotation={handleSaveQuotation}
            onDeleteQuotation={handleDeleteQuotation}
            onViewQuotation={handleViewQuotation}
            onDownloadQuotationPdf={handleDirectDownloadQuotation}
            isModalRequestedExternally={isQuoteExternalOpen}
            externalEditingQuotation={editingQuotationForTab}
            onClearExternalModal={() => {
              setIsQuoteExternalOpen(false);
              setEditingQuotationForTab(null);
            }}
          />
        )}

        {/* VIEW: INVOICES TAB (With Integrated Selling, Multi-Currency Actual Costing & P/L) */}
        {activeTab === 'invoices' && canAccessTab(session.currentUser, 'invoices') && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{t.invoiceTitle}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{t.invoiceDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingInvoice(null);
                  setInvoiceModalFocusSection('billing');
                  setPrefillBookingForInvoice(null);
                  setPrefillDrayagesForInvoice(null);
                  setIsInvoiceModalOpen(true);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 shadow-xs shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.addNewInvoice}
              </button>
            </div>

            <InvoiceList
              invoices={invoices}
              bookings={bookings}
              language={language}
              canExportExcel={effectivePerms.canExportExcel}
              canViewProfitLoss={effectivePerms.viewProfitLoss}
              canEditCosting={effectivePerms.editInvoiceCosting}
              onView={handleViewInvoice}
              onEdit={handleEditInvoice}
              onEditCosting={handleEditInvoiceCosting}
              onDelete={handleDeleteInvoice}
              onDuplicate={handleDuplicateInvoice}
              onToggleStatus={handleToggleInvoiceStatus}
              onDownloadPdf={handleDirectDownloadInvoice}
              onSendCustomer={handleSendInvoice}
              onOpenTeamReport={
                effectivePerms.viewProfitLoss
                  ? (scoped, isFiltered) => handleOpenTeamReport(scoped, isFiltered)
                  : undefined
              }
              onCreateNew={() => {
                setEditingInvoice(null);
                setInvoiceModalFocusSection('billing');
                setPrefillBookingForInvoice(null);
                setPrefillDrayagesForInvoice(null);
                setIsInvoiceModalOpen(true);
              }}
            />
          </div>
        )}

        {/* VIEW: CUSTOMER PAYMENTS & DEADLINES */}
        {activeTab === 'customerPayments' && canAccessTab(session.currentUser, 'customerPayments') && (
          <CustomerPaymentManagement
            invoices={invoices}
            onSaveInvoice={handleSaveInvoice}
            onViewInvoiceDocument={handleViewInvoice}
            onOpenTeamReport={
              effectivePerms.viewProfitLoss ? () => handleOpenTeamReport() : undefined
            }
          />
        )}

        {/* VIEW: MASTER DATA */}
        {activeTab === 'masters' && canAccessTab(session.currentUser, 'masters') && (
          <MasterDataManager
            masters={masters}
            canExportExcel={effectivePerms.canExportExcel}
            onSaveMasters={handleSaveMasters}
          />
        )}

        {/* VIEW: ADMIN TEAM & USER ACCESS CONTROL TAB */}
        {activeTab === 'admin' && isAdmin && (
          <AdminTeamManagement
            users={users}
            currentUser={session.currentUser}
            language={language}
            canExportExcel={effectivePerms.canExportExcel}
            activityLogs={activityLogs}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            onOpenChangePassword={() => setIsChangePasswordOpen(true)}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white pt-6 pb-24 lg:pb-6 mt-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <span className="font-semibold text-slate-700">Freight Operations &amp; Accounting Suite</span>
            <span>·</span>
            <span className="text-slate-500">Standalone Quotations, Bookings, Freight Invoices &amp; Customer Payments</span>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 flex-wrap justify-center">
            <button
              type="button"
              onClick={() => setIsBackupModalOpen(true)}
              className="hover:text-slate-900 transition-colors flex items-center gap-1 font-semibold text-sky-800"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
              Google Sheets Backup
            </button>
            {effectivePerms.canExportExcel && (
              <button
                type="button"
                onClick={handleExportAllExcel}
                className="hover:text-slate-900 transition-colors flex items-center gap-1 font-semibold text-emerald-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Download All Records (.xlsx)
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="hover:text-slate-900 transition-colors"
              >
                Settings & Branding
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="text-rose-600 hover:text-rose-800 transition-colors font-medium"
            >
              Logout ({session.currentUser.userId})
            </button>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      {/* 1. Booking Form Modal */}
      <BookingFormModal
        isOpen={isBookingModalOpen}
        onClose={() => {
          setIsBookingModalOpen(false);
          setEditingBooking(null);
        }}
        onSave={handleSaveBooking}
        initialData={editingBooking}
        existingBookings={bookings}
        customers={customers}
        shippers={shippers}
        consignees={consignees}
        notifyParties={notifyParties}
        masters={masters}
      />

      {/* 2. Invoice Form Modal */}
      <InvoiceFormModal
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setEditingInvoice(null);
          setInvoiceModalFocusSection('billing');
          setPrefillBookingForInvoice(null);
          setPrefillDrayagesForInvoice(null);
        }}
        onSave={handleSaveInvoice}
        initialData={editingInvoice}
        availableBookings={bookings}
        customers={customers}
        prefillFromBooking={prefillBookingForInvoice}
        prefillFromDrayages={prefillDrayagesForInvoice}
        initialFocusSection={invoiceModalFocusSection}
        canViewProfitLoss={effectivePerms.viewProfitLoss}
        canEditCosting={effectivePerms.editInvoiceCosting}
      />

      {/* 3. Document View & PDF Generator Modal */}
      <DocumentViewModal
        isOpen={isDocViewOpen}
        onClose={() => {
          setIsDocViewOpen(false);
          setViewingBooking(null);
          setViewingInvoice(null);
          setViewingQuotation(null);
        }}
        documentType={docViewType}
        booking={viewingBooking}
        invoice={viewingInvoice}
        quotation={viewingQuotation}
        company={company}
        canExportExcel={effectivePerms.canExportExcel}
        onEdit={() => {
          if (docViewType === 'booking' && viewingBooking) {
            handleEditBooking(viewingBooking);
          } else if (docViewType === 'invoice' && viewingInvoice) {
            handleEditInvoice(viewingInvoice);
          } else if (docViewType === 'quotation' && viewingQuotation) {
            setEditingQuotationForTab(viewingQuotation);
            setIsQuoteExternalOpen(true);
            setActiveTab('quotations');
          }
        }}
        onConvertToInvoice={(b) => handleConvertToInvoice(b)}
        onOpenSendModal={() => {
          if (docViewType === 'booking' && viewingBooking) {
            handleSendBooking(viewingBooking);
          } else if (docViewType === 'invoice' && viewingInvoice) {
            handleSendInvoice(viewingInvoice);
          } else if (docViewType === 'quotation' && viewingQuotation) {
            handleSendQuotation(viewingQuotation);
          }
        }}
      />

      {/* 4. Company Profile & Settings Modal (Admin Only) */}
      {isAdmin && (
        <CompanyProfileModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          profile={company}
          onSave={handleSaveCompany}
          onResetData={handleResetData}
        />
      )}

      {/* 5. KYC Print Modal */}
      <KycPrintModal
        isOpen={isKycModalOpen}
        onClose={() => {
          setIsKycModalOpen(false);
          setKycBooking(null);
        }}
        booking={kycBooking}
        company={company}
      />

      {/* 6. Send to Customer Modal */}
      <SendCustomerModal
        isOpen={isSendModalOpen}
        onClose={() => {
          setIsSendModalOpen(false);
          setSendBooking(null);
          setSendInvoice(null);
          setSendQuotation(null);
        }}
        documentType={sendDocType}
        booking={sendBooking}
        invoice={sendInvoice}
        quotation={sendQuotation}
        company={company}
        onDownloadPdf={() => {
          if (sendDocType === 'booking' && sendBooking) {
            handleDirectDownloadBooking(sendBooking);
          } else if (sendDocType === 'invoice' && sendInvoice) {
            handleDirectDownloadInvoice(sendInvoice);
          } else if (sendDocType === 'quotation' && sendQuotation) {
            handleDirectDownloadQuotation(sendQuotation);
          }
        }}
      />

      {/* 7. Team P&L, Overdue & Received Payments Briefing PDF Modal */}
      {effectivePerms.viewProfitLoss && (
        <TeamFinanceReportModal
          isOpen={isTeamReportOpen}
          onClose={() => setIsTeamReportOpen(false)}
          invoices={invoices}
          filteredInvoices={teamReportFilteredInvoices}
          isFilteredViewActive={teamReportFilterActive}
          bookings={bookings}
          quotations={quotations}
          company={company}
          preparedByName={session.currentUser?.name || session.currentUser?.userId}
        />
      )}

      {/* 7B. Daily Customer Shipment Arrival Schedule (ETA) PDF Modal */}
      <EtaScheduleReportModal
        isOpen={isEtaReportOpen}
        onClose={() => setIsEtaReportOpen(false)}
        bookings={bookings}
        company={company}
        preparedByName={session.currentUser?.name || session.currentUser?.userId}
      />

      {/* 8. Change Own Password Modal (Admin & Staff) */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        currentUser={session.currentUser}
        onClose={() => setIsChangePasswordOpen(false)}
        onConfirmPasswordChange={handleChangeOwnPassword}
      />

      {/* 9. Google Sheets Live Data Backup Modal (One-Way Backup Only) */}
      <GoogleSheetsBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        config={backupConfig}
        dataset={latestDatasetRef.current}
        googleEmail={googleUserEmail}
        hasActiveToken={hasGoogleToken}
        isSyncing={isBackupSyncing}
        syncError={backupSyncError}
        pendingLogs={pendingBackupLogs}
        sessionAutoConsentGranted={sessionAutoConsentGranted}
        onGoogleSignIn={handleGoogleBackupSignIn}
        onGoogleDisconnect={handleGoogleBackupDisconnect}
        onCreateBackupSheet={handleCreateBackupSheet}
        onLinkExistingSheet={handleLinkExistingBackupSheet}
        onSyncNowConfirmed={handleSyncBackupNowConfirmed}
        onConfirmEnableAutoBackup={handleConfirmEnableAutoBackup}
        onDisableAutoBackup={handleDisableAutoBackup}
      />

      {/* Hidden offscreen containers for direct table-row PDF downloads */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: '-9999px',
          width: '794px',
          opacity: 0,
          pointerEvents: 'none',
          zIndex: -999,
        }}
        aria-hidden="true"
      >
        {activeBookingForPdf && (
          <BookingDocumentView
            booking={activeBookingForPdf}
            company={company}
            id="direct-pdf-booking"
          />
        )}
        {activeInvoiceForPdf && (
          <InvoiceDocumentView
            invoice={activeInvoiceForPdf}
            company={company}
            id="direct-pdf-invoice"
          />
        )}
        {activeQuotationForPdf && (
          <QuotationDocumentView
            quotation={activeQuotationForPdf}
            company={company}
            id="direct-pdf-quotation"
          />
        )}
      </div>

      {/* Mobile Thumb-Zone Bottom Navigation Bar & Modules Drawer */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={session.currentUser}
        urgentCustomerCount={plSummary.urgentCustomerCount}
        customSiPendingCount={customSiPendingCount}
        sheetBackupLinked={Boolean(backupConfig.spreadsheetId)}
        sheetBackupActive={Boolean(
          backupConfig.spreadsheetId &&
            hasGoogleToken &&
            backupConfig.autoBackupEnabled &&
            sessionAutoConsentGranted
        )}
        sheetBackupPendingCount={pendingBackupLogs.length}
        onOpenSettings={() => isAdmin && setIsSettingsOpen(true)}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onOpenGoogleSheetsBackup={() => setIsBackupModalOpen(true)}
        onExportAllExcel={handleExportAllExcel}
        onLogout={handleLogout}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
}
