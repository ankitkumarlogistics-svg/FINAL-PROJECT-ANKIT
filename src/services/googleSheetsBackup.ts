import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { doc, onSnapshot, setDoc, Unsubscribe } from 'firebase/firestore';
import {
  AppUser,
  BookingConfirmation,
  CompanyProfile,
  CustomSiRecord,
  Customer,
  DrayageRecord,
  FreightInvoice,
  KycRecord,
  MasterData,
  Quotation,
  SalaryRecord,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  compareCyCutDatesDesc,
  computeCustomerInvoiceFinance,
  computeInvoiceProfitLoss,
  computeOverallProfitLossSummary,
  formatInvoiceCreatedDateTime,
  getLocalTodayYmd,
  isUsdOnlyInvoice,
} from '../utils/interconnection';

// Least-privilege scope strictly for Google Sheets backup operations
export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

const provider = new GoogleAuthProvider();
GOOGLE_SHEETS_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// In-memory only OAuth access token cache (never stored in localStorage/sessionStorage/Firestore)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class GoogleAuthExpiredError extends Error {
  constructor(message = 'Google session expired. Please click Sign in with Google again to continue backup.') {
    super(message);
    this.name = 'GoogleAuthExpiredError';
  }
}

export const initGoogleBackupAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): Unsubscribe => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onAuthFailure?.();
    }
  });
};

export const googleBackupSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets permission token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleBackupAccessToken = (): string | null => cachedAccessToken;

export const clearCachedGoogleBackupToken = (): void => {
  cachedAccessToken = null;
};

export const googleBackupLogout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

// ==========================================
// PERSISTENT BACKUP CONFIGURATION (LINK ONLY — NO TOKENS)
// ==========================================

export interface GoogleSheetsBackupConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  autoBackupEnabled: boolean;
  lastBackupAt?: string;
  lastBackupStatus?: string;
  lastBackupCounts?: string;
  linkedGoogleEmail?: string;
  updatedAt?: string;
}

const BACKUP_CONFIG_STORAGE_KEY = 'ytl_google_sheets_backup_config_v1';
const BACKUP_PENDING_LOG_STORAGE_KEY = 'ytl_google_sheets_pending_logs_v1';
const BACKUP_CONFIG_COLLECTION = 'masters';
const BACKUP_CONFIG_DOC_ID = 'google_sheets_backup_config';

export const DEFAULT_BACKUP_CONFIG: GoogleSheetsBackupConfig = {
  spreadsheetId: '',
  spreadsheetUrl: '',
  spreadsheetTitle: '',
  autoBackupEnabled: true,
};

export function getStoredBackupConfig(): GoogleSheetsBackupConfig {
  try {
    const raw = localStorage.getItem(BACKUP_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_BACKUP_CONFIG;
    return { ...DEFAULT_BACKUP_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BACKUP_CONFIG;
  }
}

export function saveStoredBackupConfig(config: GoogleSheetsBackupConfig): void {
  try {
    localStorage.setItem(BACKUP_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeToCloudBackupConfig(
  onData: (config: GoogleSheetsBackupConfig) => void
): Unsubscribe {
  const path = `${BACKUP_CONFIG_COLLECTION}/${BACKUP_CONFIG_DOC_ID}`;
  return onSnapshot(
    doc(db, BACKUP_CONFIG_COLLECTION, BACKUP_CONFIG_DOC_ID),
    (docSnap) => {
      if (docSnap.exists()) {
        const merged = {
          ...DEFAULT_BACKUP_CONFIG,
          ...(docSnap.data() as Partial<GoogleSheetsBackupConfig>),
        };
        saveStoredBackupConfig(merged);
        onData(merged);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveBackupConfigToCloud(
  config: GoogleSheetsBackupConfig
): Promise<void> {
  const path = `${BACKUP_CONFIG_COLLECTION}/${BACKUP_CONFIG_DOC_ID}`;
  saveStoredBackupConfig(config);
  try {
    const clean: Record<string, unknown> = {};
    Object.entries(config).forEach(([k, v]) => {
      if (v !== undefined) clean[k] = v;
    });
    await setDoc(doc(db, BACKUP_CONFIG_COLLECTION, BACKUP_CONFIG_DOC_ID), clean, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface BackupChangeLogEntry {
  id: string;
  timestamp: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'FULL_SYNC';
  module: string;
  recordRef: string;
  changedBy: string;
  summary: string;
  snapshotJson: string;
}

export function getStoredPendingBackupLogs(): BackupChangeLogEntry[] {
  try {
    const raw = localStorage.getItem(BACKUP_PENDING_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredPendingBackupLogs(logs: BackupChangeLogEntry[]): void {
  try {
    localStorage.setItem(
      BACKUP_PENDING_LOG_STORAGE_KEY,
      JSON.stringify(logs.slice(-200))
    );
  } catch {
    // ignore storage errors
  }
}

// ==========================================
// GOOGLE SHEETS STRUCTURE & API OPERATIONS
// ==========================================

export const BACKUP_TAB_NAMES = [
  'Summary Overview',
  'Bookings',
  'Custom & SI',
  'Drayage',
  'Freight Invoices',
  'Invoice Line Items',
  'Invoice Cost Items',
  'Quotations',
  'Customers',
  'KYC Records',
  'Salary Payroll',
  'Master Data & Team',
  'Backup Change Log',
] as const;

export type BackupTabName = (typeof BACKUP_TAB_NAMES)[number];

export interface FullBackupDataset {
  bookings: BookingConfirmation[];
  customSiRecords: CustomSiRecord[];
  drayages: DrayageRecord[];
  invoices: FreightInvoice[];
  quotations: Quotation[];
  customers: Customer[];
  kycRecords: KycRecord[];
  salaries: SalaryRecord[];
  masters: MasterData;
  company: CompanyProfile;
  users: AppUser[];
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) return trimmed;
  return '';
}

function escapeA1SheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function safeCell(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean') {
    return value ? 'YES' : 'NO';
  }
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  return str.length > 45000 ? `${str.slice(0, 45000)}...` : str;
}

function formatUpdatedByCell(record?: {
  updatedByName?: string;
  updatedByUserId?: string;
}): string {
  if (!record) return '';
  if (record.updatedByName && record.updatedByUserId) {
    return `${record.updatedByName} (${record.updatedByUserId})`;
  }
  return record.updatedByName || record.updatedByUserId || '';
}

export function buildBackupSnapshotJson(record: unknown): string {
  try {
    const json = JSON.stringify(record);
    return json.length > 40000 ? `${json.slice(0, 40000)}...` : json;
  } catch {
    return '';
  }
}

export function buildAllBackupTabValues(
  data: FullBackupDataset,
  syncedAtIso = new Date().toISOString()
): Record<Exclude<BackupTabName, 'Backup Change Log'>, (string | number)[][]> {
  const pl = computeOverallProfitLossSummary(data.quotations, data.invoices);

  // 1. Summary Overview
  const summaryRows: (string | number)[][] = [
    ['Metric', 'Value'],
    ['Backup Mode', 'One-Way Web Backup Only (Google Sheets)'],
    ['Last Synced Timestamp', formatInvoiceCreatedDateTime(syncedAtIso) || syncedAtIso],
    ['Company Name', data.company.companyNameEn],
    ['Total Bookings', data.bookings.length],
    ['Total Custom & SI Records', data.customSiRecords.length],
    ['Total Drayage Dispatches', data.drayages.length],
    ['Total Freight Invoices', data.invoices.length],
    ['Total Standalone Quotations', data.quotations.length],
    ['Total Customers', data.customers.length],
    ['Total KYC Documents', data.kycRecords.length],
    ['Total Salary Payroll Records', data.salaries.length],
    ['Team Users Count', data.users.length],
    ['Invoices With Actual Cost', pl.costEnteredCount],
    ['Invoices Missing Actual Cost', pl.missingCostCount],
    ['Total Selling (JPY)', pl.totalRevenueJpy],
    ['Costed Shipments Selling (JPY)', pl.costedRevenueJpy],
    ['Total Actual Cost (JPY)', pl.totalCostJpy],
    ['Overall Net Profit / Loss (JPY)', pl.netProfitLossJpy],
    ['Customer Received (JPY)', pl.collectedCustomerJpy],
    ['Customer Pending (JPY)', pl.pendingCustomerJpy],
    ['Total Selling (USD)', pl.totalRevenueUsd],
    ['Total Actual Cost (USD)', pl.totalCostUsd],
    ['Overall Net Profit / Loss (USD)', pl.netProfitLossUsd],
    ['Customer Received (USD)', pl.collectedCustomerUsd],
    ['Customer Pending (USD)', pl.pendingCustomerUsd],
  ];

  // 2. Bookings (sorted latest CY Cut Date first)
  const sortedBookings = [...data.bookings].sort((a, b) =>
    compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.date, b.date)
  );
  const bookingsRows: (string | number)[][] = [
    [
      'ID',
      'Booking Number',
      'Shipment No',
      'B/L No',
      'Status',
      'Custom By',
      'Booking Date',
      'Customer Company',
      'Forwarder Company',
      'Shipper on B/L',
      'Consignee on B/L',
      'Notify Party',
      'Also Notify Party',
      'Shipping Line',
      'Vessel',
      'Voyage',
      'POR',
      'POL',
      'POD',
      'FPOD',
      'CY Open',
      'Doc CY Cut',
      'CY Cut Date',
      'ETD',
      'ETA',
      'Cargo Volume / Size',
      'Container Count',
      'Container Size',
      'Container Numbers',
      'Seal Numbers',
      'Gross Weight',
      'Measurement CBM',
      'HS Code',
      'Commodity',
      'Freight Term',
      'Remarks',
      'Note',
      'Last Updated By',
      'Created At',
      'Updated At',
    ],
    ...sortedBookings.map((b) =>
      [
        b.id,
        b.bookingNumber,
        b.shipmentNo || '',
        b.blNo || '',
        b.status,
        b.customBy === 'YOKOHAMA_TRADING'
          ? 'Yokohama Trading'
          : b.customBy === 'CUSTOMER'
          ? 'Customer'
          : '',
        b.date,
        b.customerCompany,
        b.forwarderCompany || '',
        b.shipperCompany,
        b.consigneeCompany,
        b.notifyParty,
        b.alsoNotifyParty || '',
        b.shippingCompany,
        b.vessel,
        b.voyage,
        b.por || '',
        b.pol || '',
        b.pod,
        b.fpod,
        b.cyCutOpen || b.cyOpenDate || '',
        b.docCyCut || '',
        b.cyCutDate,
        b.etd,
        b.eta,
        b.cargoVolumeSize,
        b.containerCount ?? '',
        b.containerSize || '',
        b.containerNumbers || '',
        b.sealNumbers || '',
        b.grossWeightKg || '',
        b.measurementCbm || '',
        b.hsCode || '',
        b.commodity,
        b.freightTerm || '',
        b.remarks,
        b.note || '',
        formatUpdatedByCell(b),
        b.createdAt,
        b.updatedAt,
      ].map(safeCell)
    ),
  ];

  // 3. Custom & SI
  const yokohamaBookings = sortedBookings.filter(
    (b) => b.customBy === 'YOKOHAMA_TRADING'
  );
  const customSiRows: (string | number)[][] = [
    [
      'Booking ID',
      'Booking Number',
      'Customer Company',
      'Shipping Line',
      'POL -> POD',
      'CY Cut Date',
      'ETD',
      'Doc Received Status',
      'Custom Status',
      'B/L Status',
      'Google Docs Link',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...yokohamaBookings.map((b) => {
      const rec =
        data.customSiRecords.find((r) => r.bookingId === b.id) ||
        data.customSiRecords.find((r) => r.bookingNumber === b.bookingNumber);
      return [
        b.id,
        b.bookingNumber,
        b.customerCompany,
        b.shippingCompany,
        `${b.pol || 'Japan'} -> ${b.pod || ''}`,
        b.cyCutDate,
        b.etd,
        rec?.docReceivedStatus || 'PENDING',
        rec?.customStatus || 'PENDING',
        rec?.blStatus || 'DRAFT S/I PENDING',
        rec?.googleDriveLink || '',
        rec?.remarks || '',
        formatUpdatedByCell(rec || b),
        rec?.updatedAt || b.updatedAt,
      ].map(safeCell);
    }),
  ];

  // 4. Drayage
  const sortedDrayages = [...data.drayages].sort((a, b) =>
    compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.date, b.date)
  );
  const drayageRows: (string | number)[][] = [
    [
      'ID',
      'Drayage No',
      'Date',
      'Booking No',
      'Customer',
      'Trucking Company',
      'Container No',
      'Container Size',
      'Pickup Location',
      'Delivery Location',
      'Pickup Date',
      'Delivery Date',
      'CY Cut Date',
      'Drayage Cost (JPY)',
      'Selling Rate (JPY)',
      'Profit / Loss (JPY)',
      'Margin %',
      'Linked Invoice No',
      'Status',
      'Driver Contact',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...sortedDrayages.map((d) => {
      const cost = d.drayageCostJpy || 0;
      const sell = d.sellingRateJpy || 0;
      const pl = sell - cost;
      const marginPct = sell > 0 ? `${Math.round((pl / sell) * 1000) / 10}%` : cost > 0 ? '-100%' : '0%';
      return [
        d.id,
        d.drayageNo,
        d.date,
        d.bookingNo,
        d.customerCompany,
        d.truckingCompany,
        d.containerNo,
        d.containerSize,
        d.pickupLocation,
        d.deliveryLocation,
        d.pickupDate,
        d.deliveryDate,
        d.cyCutDate,
        cost,
        sell,
        pl,
        marginPct,
        d.linkedInvoiceNo || '',
        d.status,
        d.driverContact || '',
        d.remarks || '',
        formatUpdatedByCell(d),
        d.updatedAt,
      ].map(safeCell);
    }),
  ];

  // 5. Freight Invoices
  const invoiceRows: (string | number)[][] = [
    [
      'ID',
      'Invoice No',
      'Invoice Date',
      'Created Date & Time',
      'Due Date',
      'Display Status',
      'Customer',
      'Booking No',
      'Shipment No',
      'B/L No',
      'Shipping Line',
      'Vessel & Voyage',
      'Port From',
      'Port To',
      'ETD',
      'ETA',
      'Currency',
      'Exchange Rate',
      'Grand Total',
      'Amount Received',
      'Outstanding Balance',
      'Excess / Advance Credit',
      'Actual Cost Entered',
      'Actual Shipping Cost',
      'Net Profit / Loss',
      'Margin (%)',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...data.invoices.map((inv) => {
      const fin = computeCustomerInvoiceFinance(inv);
      const invPl = computeInvoiceProfitLoss(inv);
      const isUsd = isUsdOnlyInvoice(inv);
      return [
        inv.id,
        inv.invoiceNo,
        inv.date,
        formatInvoiceCreatedDateTime(inv.createdAt) || inv.createdAt,
        inv.paymentDueDate,
        fin.displayStatus,
        inv.customerName,
        inv.bookingNo || '',
        inv.shipmentNo || '',
        inv.blNo || '',
        inv.shippingCompany,
        inv.vesselVoyage,
        inv.portFrom,
        inv.portTo,
        inv.etd,
        inv.eta,
        fin.currency,
        isUsd ? 'Blank (USD)' : inv.exchangeRate,
        fin.totalAmount,
        fin.receivedAmount,
        fin.outstandingAmount,
        fin.excessAmount,
        invPl.hasCostEntered ? 'YES' : 'NO',
        invPl.hasCostEntered ? invPl.actualCostAmount : 0,
        invPl.hasCostEntered ? invPl.netProfitLossAmount : 0,
        invPl.hasCostEntered ? invPl.marginPct : 0,
        inv.remarks || '',
        formatUpdatedByCell(inv),
        inv.updatedAt,
      ].map(safeCell);
    }),
  ];

  // 6. Invoice Line Items
  const invoiceItemRows: (string | number)[][] = [
    [
      'Invoice No',
      'Booking No',
      'Customer',
      'Item Head',
      'Description',
      'Currency',
      'Unit Price',
      'Quantity',
      'Tax Rate (%)',
      'Line Total (JPY)',
      'Line Total (USD)',
    ],
  ];
  data.invoices.forEach((inv) => {
    (inv.items || []).forEach((item) => {
      invoiceItemRows.push(
        [
          inv.invoiceNo,
          inv.bookingNo || '',
          inv.customerName,
          item.details,
          item.description,
          item.currency,
          item.unitPrice,
          item.quantity ?? '',
          item.taxRate,
          item.lineTotalJpy,
          item.lineTotalUsd ?? 0,
        ].map(safeCell)
      );
    });
  });

  // 7. Invoice Cost Items
  const invoiceCostRows: (string | number)[][] = [
    [
      'Invoice No',
      'Booking No',
      'Customer',
      'Cost Head',
      'Description',
      'Supplier',
      'Currency',
      'FX Rate',
      'Unit Cost',
      'Quantity',
      'Tax Rate (%)',
      'Line Cost (JPY)',
      'Penalty / Extra',
      'Cost Date',
    ],
  ];
  data.invoices.forEach((inv) => {
    (inv.actualCostItems || []).forEach((cost) => {
      invoiceCostRows.push(
        [
          inv.invoiceNo,
          inv.bookingNo || '',
          inv.customerName,
          cost.category,
          cost.description,
          cost.supplierName || '',
          cost.currency,
          cost.exchangeRate ?? inv.exchangeRate ?? '',
          cost.unitCost,
          cost.quantity ?? '',
          cost.taxRate,
          cost.lineCostJpy,
          cost.isPenaltyOrExtra ? 'YES' : 'NO',
          cost.costDate || '',
        ].map(safeCell)
      );
    });
  });

  // 8. Quotations
  const quotationRows: (string | number)[][] = [
    [
      'ID',
      'Quotation No',
      'Status',
      'Date',
      'Valid Until',
      'Shipping Line',
      'Port From',
      'Port To',
      'Vessel & Voyage',
      'CY Open',
      'CY Cut Date',
      'ETD',
      'ETA',
      'Shipment Mode',
      'FX Rate',
      'Quoted Amount (JPY)',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...data.quotations.map((q) =>
      [
        q.id,
        q.quotationNo,
        q.status,
        q.date,
        q.validUntil,
        q.shippingCompany,
        q.portFrom,
        q.portTo,
        q.vesselVoyage,
        q.cyOpenDate || '',
        q.cyCutDate || '',
        q.etd,
        q.eta,
        q.shipmentMode || `${q.containerCount} x ${q.containerSize || "40' HC"}`,
        q.exchangeRate,
        q.totalSellingJpy,
        q.remarks,
        formatUpdatedByCell(q),
        q.updatedAt,
      ].map(safeCell)
    ),
  ];

  // 9. Customers
  const customerRows: (string | number)[][] = [
    [
      'ID',
      'Customer Name',
      'Address Line 1',
      'Address Line 2',
      'Tel',
      'Fax',
      'Email',
      'Tax ID',
      'Sales Person',
      'Remark 1',
      'Remark 2',
      'Last Updated By',
      'Updated At',
    ],
    ...data.customers.map((c) =>
      [
        c.id,
        c.name,
        c.addressLine1,
        c.addressLine2,
        c.tel,
        c.fax,
        c.email,
        c.taxId,
        c.salesPerson,
        c.remark1,
        c.remark2,
        formatUpdatedByCell(c),
        c.updatedAt,
      ].map(safeCell)
    ),
  ];

  // 10. KYC Records
  const kycRows: (string | number)[][] = [
    [
      'ID',
      'KYC Number',
      'Document Date',
      'Status',
      'Customer Company',
      'Shipper Name',
      'Shipper Tax ID',
      'Consignee Name',
      'Consignee Tax ID',
      'Notify Party Name',
      'Also Notify Party',
      'POD',
      'FPOD',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...data.kycRecords.map((k) =>
      [
        k.id,
        k.kycNumber,
        k.documentDate,
        k.status,
        k.customerCompany,
        k.shipper?.name || '',
        k.shipper?.taxId || '',
        k.consignee?.name || '',
        k.consignee?.taxId || '',
        k.notifyParty?.name || '',
        k.hasAlsoNotify ? k.alsoNotifyParty?.name || '' : '',
        k.pod || '',
        k.fpod || '',
        k.remarks || '',
        formatUpdatedByCell(k),
        k.updatedAt,
      ].map(safeCell)
    ),
  ];

  // 11. Salary Payroll
  const salaryRows: (string | number)[][] = [
    [
      'ID',
      'Salary Month',
      'Employee Code',
      'Employee Name',
      'Department',
      'Designation',
      'Basic (JPY)',
      'Allowances (JPY)',
      'Overtime (JPY)',
      'Deductions (JPY)',
      'Net Salary (JPY)',
      'Status',
      'Payment Date',
      'Payment Method',
      'Remarks',
      'Last Updated By',
      'Updated At',
    ],
    ...data.salaries.map((s) =>
      [
        s.id,
        s.salaryMonth,
        s.employeeCode,
        s.employeeName,
        s.department,
        s.designation,
        s.basicSalaryJpy,
        s.allowancesJpy,
        s.overtimeJpy,
        s.deductionsJpy,
        s.netSalaryJpy,
        s.status,
        s.paymentDate,
        s.paymentMethod,
        s.remarks || '',
        formatUpdatedByCell(s),
        s.updatedAt,
      ].map(safeCell)
    ),
  ];

  // 12. Master Data & Team (Never includes user passwords)
  const masterRows: (string | number)[][] = [
    ['Section', 'Item / Key', 'Value / Details'],
    ...data.masters.shippingCompanies.map((v) => ['Shipping Line', 'Name', v]),
    ...data.masters.portNames.map((v) => ['Port of Loading (POL)', 'Port', v]),
    ...data.masters.destinations.map((v) => ['Port of Discharge (POD)', 'Port', v]),
    ...data.masters.finalDestinations.map((v) => ['Final Destination (FPOD)', 'Location', v]),
    ...data.masters.makeModels.map((v) => ['Vehicle Make/Model', 'Model', v]),
    ...data.masters.vehicleColors.map((v) => ['Vehicle Color', 'Color', v]),
    ...data.users.map((u) => [
      'Team Account',
      u.userId,
      `${u.name} | Role: ${u.role} | Status: ${u.status} | Dept: ${u.department || 'General'}`,
    ]),
  ];

  return {
    'Summary Overview': summaryRows,
    Bookings: bookingsRows,
    'Custom & SI': customSiRows,
    Drayage: drayageRows,
    'Freight Invoices': invoiceRows,
    'Invoice Line Items': invoiceItemRows,
    'Invoice Cost Items': invoiceCostRows,
    Quotations: quotationRows,
    Customers: customerRows,
    'KYC Records': kycRows,
    'Salary Payroll': salaryRows,
    'Master Data & Team': masterRows,
  };
}

async function googleSheetsFetch(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<Response> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    clearCachedGoogleBackupToken();
    throw new GoogleAuthExpiredError();
  }

  return res;
}

export interface SpreadsheetMetadataResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitles: string[];
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadataResult> {
  const res = await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Unable to read Google Sheet (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    title: data.properties?.title || 'Logistics Backup Sheet',
    sheetTitles: Array.isArray(data.sheets)
      ? data.sheets
          .map((s: { properties?: { title?: string } }) => s.properties?.title || '')
          .filter(Boolean)
      : [],
  };
}

export async function createBackupSpreadsheet(
  accessToken: string,
  customTitle?: string
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}> {
  const datePart = getLocalTodayYmd();
  const title =
    (customTitle || '').trim() ||
    `Yokohama_Logistics_Full_Backup_${datePart}`;

  const body = {
    properties: { title },
    sheets: BACKUP_TAB_NAMES.map((tabName) => ({
      properties: {
        title: tabName,
        gridProperties: {
          frozenRowCount: 1,
        },
      },
    })),
  };

  const res = await googleSheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Google Sheet (${res.status}): ${errText}`);
  }

  const created = await res.json();
  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title || title,
  };
}

async function ensureBackupTabsExist(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadataResult> {
  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  const existingSet = new Set(meta.sheetTitles);
  const missingTabs = BACKUP_TAB_NAMES.filter((t) => !existingSet.has(t));

  if (missingTabs.length > 0) {
    const res = await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to create missing backup tabs (${res.status}): ${errText}`);
    }
  }

  return meta;
}

export async function syncFullBackupToGoogleSheet(
  spreadsheetId: string,
  accessToken: string,
  dataset: FullBackupDataset,
  pendingLogs: BackupChangeLogEntry[] = [],
  performedBy = 'System'
): Promise<{
  syncedAt: string;
  title: string;
  spreadsheetUrl: string;
  summaryText: string;
}> {
  const meta = await ensureBackupTabsExist(spreadsheetId, accessToken);
  const nowIso = new Date().toISOString();
  const tabData = buildAllBackupTabValues(dataset, nowIso);
  const snapshotTabNames = Object.keys(tabData) as Array<
    Exclude<BackupTabName, 'Backup Change Log'>
  >;

  // 1. Clear snapshot tabs (never clears 'Backup Change Log' so history is preserved)
  const clearRes = await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: snapshotTabNames.map((t) => escapeA1SheetName(t)),
      }),
    }
  );

  if (!clearRes.ok) {
    const errText = await clearRes.text();
    throw new Error(`Failed to refresh Google Sheet tabs (${clearRes.status}): ${errText}`);
  }

  // 2. Write all 12 module tabs atomically via batchUpdate (valueInputOption: RAW)
  const writeRes = await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: snapshotTabNames.map((tabName) => ({
          range: `${escapeA1SheetName(tabName)}!A1`,
          majorDimension: 'ROWS',
          values: tabData[tabName],
        })),
      }),
    }
  );

  if (!writeRes.ok) {
    const errText = await writeRes.text();
    throw new Error(`Failed to write backup rows (${writeRes.status}): ${errText}`);
  }

  // 3. Ensure header on 'Backup Change Log' and append change history rows
  const logRange = `${escapeA1SheetName('Backup Change Log')}!A1:G1`;
  const checkLogRes = await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(logRange)}`,
    accessToken
  );

  let hasHeader = false;
  if (checkLogRes.ok) {
    const logJson = await checkLogRes.json();
    hasHeader = Array.isArray(logJson.values) && logJson.values.length > 0;
  }

  const logRowsToAppend: (string | number)[][] = [];
  if (!hasHeader) {
    logRowsToAppend.push([
      'Timestamp',
      'Action',
      'Module',
      'Record Ref',
      'Changed By',
      'Summary',
      'Record Snapshot (JSON)',
    ]);
  }

  if (pendingLogs.length > 0) {
    pendingLogs.forEach((entry) => {
      logRowsToAppend.push([
        safeCell(formatInvoiceCreatedDateTime(entry.timestamp) || entry.timestamp),
        safeCell(entry.action),
        safeCell(entry.module),
        safeCell(entry.recordRef),
        safeCell(entry.changedBy),
        safeCell(entry.summary),
        safeCell(entry.snapshotJson),
      ]);
    });
  } else {
    logRowsToAppend.push([
      safeCell(formatInvoiceCreatedDateTime(nowIso) || nowIso),
      'FULL_SYNC',
      'ALL_MODULES',
      'MANUAL_OR_INITIAL_SYNC',
      safeCell(performedBy),
      safeCell(
        `Bookings: ${dataset.bookings.length}, Invoices: ${dataset.invoices.length}, Quotations: ${dataset.quotations.length}, Drayage: ${dataset.drayages.length}, Customers: ${dataset.customers.length}, KYC: ${dataset.kycRecords.length}, Salaries: ${dataset.salaries.length}`
      ),
      '',
    ]);
  }

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(
    `${escapeA1SheetName('Backup Change Log')}!A1`
  )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

  const appendRes = await googleSheetsFetch(appendUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values: logRowsToAppend,
    }),
  });

  if (!appendRes.ok) {
    const errText = await appendRes.text();
    throw new Error(`Failed to append Backup Change Log (${appendRes.status}): ${errText}`);
  }

  const summaryText = `${dataset.bookings.length} Bookings · ${dataset.invoices.length} Invoices · ${dataset.quotations.length} Quotations · ${dataset.drayages.length} Drayage · ${dataset.customers.length} Customers`;

  return {
    syncedAt: nowIso,
    title: meta.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    summaryText,
  };
}
