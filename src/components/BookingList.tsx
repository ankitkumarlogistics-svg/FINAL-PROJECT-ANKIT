import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BookingConfirmation,
  BookingStatus,
  CustomSiRecord,
  FreightInvoice,
  Language,
} from '../types';
import { translations } from '../utils/translations';
import {
  compareCyCutDatesDesc,
  getEtaArrivalInfo,
  getYokohamaCustomUrgentAlerts,
} from '../utils/interconnection';
import {
  Search,
  Plus,
  Eye,
  Edit3,
  Trash2,
  Copy,
  FileSpreadsheet,
  ArrowRight,
  Ship,
  Anchor,
  Download,
  Mail,
  X,
  FileCheck2,
  MoreHorizontal,
  CalendarClock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Check,
  Calendar,
} from 'lucide-react';
import { exportBookingsToExcel, exportKycToExcel } from '../utils/excelExport';

interface BookingListProps {
  bookings: BookingConfirmation[];
  invoices?: FreightInvoice[];
  customSiRecords?: CustomSiRecord[];
  language?: Language;
  canExportExcel?: boolean;
  onView: (booking: BookingConfirmation) => void;
  onEdit: (booking: BookingConfirmation) => void;
  onDelete: (id: string) => void;
  onDuplicate: (booking: BookingConfirmation) => void;
  onConvertToInvoice: (booking: BookingConfirmation) => void;
  onDownloadPdf: (booking: BookingConfirmation) => void;
  onSendCustomer: (booking: BookingConfirmation) => void;
  onPrintKyc?: (booking: BookingConfirmation) => void;
  onOpenCustomSi?: () => void;
  onOpenEtaReport?: () => void;
  onQuickUpdateEta?: (booking: BookingConfirmation, newEta: string) => void;
  onCreateNew: () => void;
}

export const BookingList: React.FC<BookingListProps> = ({
  bookings,
  invoices = [],
  customSiRecords = [],
  language = 'en',
  canExportExcel = false,
  onView,
  onEdit,
  onDelete,
  onDuplicate,
  onConvertToInvoice,
  onDownloadPdf,
  onSendCustomer,
  onPrintKyc,
  onOpenCustomSi,
  onOpenEtaReport,
  onQuickUpdateEta,
  onCreateNew,
}) => {
  const t = translations[language];
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [customByFilter, setCustomByFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'LATEST_CY_CUT' | 'UPCOMING_CY_CUT' | 'BOOKING_DATE'>(
    'LATEST_CY_CUT'
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingBooking, setDeletingBooking] = useState<BookingConfirmation | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [mobileMoreId, setMobileMoreId] = useState<string | null>(null);
  const [editingEtaId, setEditingEtaId] = useState<string | null>(null);
  const [editingEtaValue, setEditingEtaValue] = useState<string>('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const startInlineEtaEdit = (booking: BookingConfirmation) => {
    setEditingEtaId(booking.id);
    setEditingEtaValue(booking.eta || '');
  };

  const saveInlineEtaEdit = (booking: BookingConfirmation) => {
    if (onQuickUpdateEta) {
      onQuickUpdateEta(booking, editingEtaValue.trim());
    }
    setEditingEtaId(null);
  };

  const renderEtaPill = (booking: BookingConfirmation) => {
    const info = getEtaArrivalInfo(booking.eta, booking.status);
    if (!info.valid) return null;
    if (booking.status === 'CANCELLED') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium">
          Cancelled
        </span>
      );
    }
    if (info.isPast) {
      return (
        <span
          className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium"
          title="Excluded from Owner ETA PDF because ETA is before today"
        >
          Arrived ({info.badgeLabel})
        </span>
      );
    }
    if (info.isToday) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
          {info.badgeLabel}
        </span>
      );
    }
    if (info.diffDays !== null && info.diffDays <= 5) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
          {info.badgeLabel}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
        {info.badgeLabel}
      </span>
    );
  };

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuId]);

  // Executive KPI summary across bookings
  const summaryStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let confirmed = 0;
    let shipped = 0;
    let yokohamaCustom = 0;
    let upcomingCutoffs = 0;

    bookings.forEach((b) => {
      if (b.status === 'CONFIRMED') confirmed += 1;
      if (b.status === 'SHIPPED') shipped += 1;
      if (b.customBy === 'YOKOHAMA_TRADING') yokohamaCustom += 1;
      if (b.cyCutDate && b.status !== 'CANCELLED' && b.status !== 'SHIPPED') {
        const parts = b.cyCutDate.split('-').map((p) => parseInt(p, 10));
        if (parts.length === 3 && !parts.some(isNaN)) {
          const cut = new Date(parts[0], parts[1] - 1, parts[2]);
          cut.setHours(0, 0, 0, 0);
          const diff = Math.round((cut.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          if (diff >= 0 && diff <= 3) upcomingCutoffs += 1;
        }
      }
    });

    return {
      total: bookings.length,
      confirmed,
      shipped,
      yokohamaCustom,
      upcomingCutoffs,
    };
  }, [bookings]);

  const urgentCustomAlerts = useMemo(
    () => getYokohamaCustomUrgentAlerts(bookings, customSiRecords),
    [bookings, customSiRecords]
  );

  const urgentAlertMap = useMemo(
    () => new Map(urgentCustomAlerts.map((a) => [a.booking.id, a])),
    [urgentCustomAlerts]
  );

  const filteredBookings = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    const matched = bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (customByFilter === 'YOKOHAMA_TRADING' && b.customBy !== 'YOKOHAMA_TRADING') return false;
      if (customByFilter === 'CUSTOMER' && b.customBy !== 'CUSTOMER') return false;
      if (customByFilter === 'UNSET' && Boolean(b.customBy)) return false;

      if (!term) return true;

      if (b.bookingNumber.toLowerCase().includes(term)) return true;
      if (b.shipmentNo?.toLowerCase().includes(term)) return true;
      if (b.blNo?.toLowerCase().includes(term)) return true;
      if (b.customerCompany?.toLowerCase().includes(term)) return true;
      if (b.shipperCompany?.toLowerCase().includes(term)) return true;
      if (b.consigneeCompany?.toLowerCase().includes(term)) return true;
      if (b.notifyParty?.toLowerCase().includes(term)) return true;

      if (invoices.length > 0) {
        const hasMatchingInvoice = invoices.some(
          (inv) =>
            inv.bookingNo.toLowerCase() === b.bookingNumber.toLowerCase() &&
            inv.invoiceNo.toLowerCase().includes(term)
        );
        if (hasMatchingInvoice) return true;
      }

      if (b.vessel?.toLowerCase().includes(term)) return true;
      if (b.voyage?.toLowerCase().includes(term)) return true;
      if (b.shippingCompany?.toLowerCase().includes(term)) return true;
      if (b.por?.toLowerCase().includes(term)) return true;
      if (b.pol?.toLowerCase().includes(term)) return true;
      if (b.pod?.toLowerCase().includes(term)) return true;
      if (b.commodity?.toLowerCase().includes(term)) return true;

      return false;
    });

    return [...matched].sort((a, b) => {
      if (sortOrder === 'UPCOMING_CY_CUT') {
        const aCut = (a.cyCutDate || '').trim();
        const bCut = (b.cyCutDate || '').trim();
        if (aCut && !bCut) return -1;
        if (!aCut && bCut) return 1;
        if (aCut && bCut && aCut !== bCut) return aCut.localeCompare(bCut);
        return (b.date || '').localeCompare(a.date || '');
      }
      if (sortOrder === 'BOOKING_DATE') {
        return (b.date || '').localeCompare(a.date || '');
      }
      return compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.date, b.date);
    });
  }, [bookings, invoices, searchTerm, statusFilter, customByFilter, sortOrder]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredBookings.map((b) => b.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleExportSelected = () => {
    if (!canExportExcel) return;
    const listToExport =
      selectedIds.length > 0
        ? bookings.filter((b) => selectedIds.includes(b.id))
        : filteredBookings;
    exportBookingsToExcel(listToExport);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setCustomByFilter('ALL');
  };

  const statusBadgeClass: Record<BookingStatus, string> = {
    CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
    SHIPPED: 'bg-sky-50 text-sky-700 border-sky-200',
    CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  const getCutoffBadge = (cyCutDate?: string) => {
    if (!cyCutDate) return null;
    const parts = cyCutDate.split('-').map((p) => parseInt(p, 10));
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    const cut = new Date(parts[0], parts[1] - 1, parts[2]);
    cut.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((cut.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diff < 0) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium">
          Closed
        </span>
      );
    }
    if (diff === 0) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
          Cutoff Today
        </span>
      );
    }
    if (diff <= 3) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
          {diff}d left
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
        {diff}d
      </span>
    );
  };

  const renderCustomByIndicator = (customBy?: BookingConfirmation['customBy']) => {
    if (customBy === 'YOKOHAMA_TRADING') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold whitespace-nowrap">
          <ShieldCheck className="w-3 h-3 text-sky-700 shrink-0" />
          Yokohama Trading
        </span>
      );
    }
    if (customBy === 'CUSTOMER') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium whitespace-nowrap">
          Customer
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium whitespace-nowrap">
        Select Option
      </span>
    );
  };

  const isFilteringActive =
    searchTerm.trim().length > 0 || statusFilter !== 'ALL' || customByFilter !== 'ALL';

  return (
    <div className="space-y-4">
      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Bookings
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {summaryStats.total}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 text-slate-700 shrink-0">
            <Ship className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Confirmed / Shipped
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-emerald-700 tabular-nums">
              {summaryStats.confirmed}
              <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
                / {summaryStats.shipped} shipped
              </span>
            </div>
          </div>
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Custom By Yokohama
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-sky-700 tabular-nums">
              {summaryStats.yokohamaCustom}
              <span className="text-[11px] font-sans font-medium text-slate-500 ml-1.5">
                in Custom &amp; SI
              </span>
            </div>
          </div>
          <div className="p-2 rounded-lg bg-sky-50 text-sky-700 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Cutoffs Due ≤3 Days
            </div>
            <div
              className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                summaryStats.upcomingCutoffs > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {summaryStats.upcomingCutoffs}
            </div>
          </div>
          <div
            className={`p-2 rounded-lg shrink-0 ${
              summaryStats.upcomingCutoffs > 0
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Urgent Yokohama Trading Custom 1-Day-Before CY Cut Alert */}
      {urgentCustomAlerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-rose-900">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs">
              <div className="font-bold">
                Custom Clearance Alert ({urgentCustomAlerts.length}): Yokohama Trading Custom Not Done Before CY Cut!
              </div>
              <div className="text-rose-800 mt-0.5">
                {urgentCustomAlerts.slice(0, 3).map((a) => `${a.booking.bookingNumber} (${a.booking.cyCutDate} · ${a.label})`).join(' · ')}
                {urgentCustomAlerts.length > 3 ? ` +${urgentCustomAlerts.length - 3} more` : ''}
              </div>
            </div>
          </div>
          {onOpenCustomSi && (
            <button
              type="button"
              onClick={onOpenCustomSi}
              className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap shrink-0 flex items-center"
            >
              Open Custom &amp; SI
            </button>
          )}
        </div>
      )}

      {/* Main Bookings Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-visible">
        {/* Clean Toolbar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50/60 space-y-3 rounded-t-xl">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-1 flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              <div className="relative flex-1 min-w-0 sm:min-w-[220px] sm:max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    t.searchBookingsPlaceholder ||
                    'Search booking #, B/L #, customer, vessel...'
                  }
                  className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-sky-600 focus:border-sky-600 placeholder:text-slate-400 text-slate-900"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-full"
                    title={t.clearSearch || 'Clear search'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by booking status"
                  className="w-full sm:w-auto text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2.5 sm:py-2 text-slate-700 font-medium focus:ring-2 focus:ring-sky-600"
                >
                  <option value="ALL">{t.allStatuses}</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="SHIPPED">SHIPPED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>

                <select
                  value={customByFilter}
                  onChange={(e) => setCustomByFilter(e.target.value)}
                  aria-label="Filter by Custom By"
                  className="w-full sm:w-auto text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2.5 sm:py-2 text-slate-700 font-medium focus:ring-2 focus:ring-sky-600"
                >
                  <option value="ALL">Custom By: All</option>
                  <option value="YOKOHAMA_TRADING">Yokohama Trading</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="UNSET">Not Selected</option>
                </select>

                <select
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(
                      e.target.value as 'LATEST_CY_CUT' | 'UPCOMING_CY_CUT' | 'BOOKING_DATE'
                    )
                  }
                  aria-label="Sort bookings"
                  className="w-full sm:w-auto text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2.5 sm:py-2 text-slate-700 font-medium focus:ring-2 focus:ring-sky-600"
                >
                  <option value="LATEST_CY_CUT">Sort: Latest CY Cut First</option>
                  <option value="UPCOMING_CY_CUT">Sort: Nearest CY Cut First</option>
                  <option value="BOOKING_DATE">Sort: Booking Date</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
              {onOpenEtaReport && (
                <button
                  type="button"
                  onClick={onOpenEtaReport}
                  className="col-span-2 sm:col-span-1 justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap shrink-0"
                  title="Download daily customer arrival ETA PDF (excludes past ETAs before today)"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-amber-300" />
                  <span>Owner ETA PDF</span>
                </button>
              )}

              {canExportExcel && (
                <>
                  <button
                    type="button"
                    onClick={handleExportSelected}
                    className="justify-center min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    title="Download bookings in Excel"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Excel ({selectedIds.length > 0 ? selectedIds.length : 'All'})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!canExportExcel) return;
                      const listToExport =
                        selectedIds.length > 0
                          ? bookings.filter((b) => selectedIds.includes(b.id))
                          : filteredBookings;
                      exportKycToExcel(listToExport);
                    }}
                    className="justify-center min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    title="Export KYC Parties & Verification Details (.xlsx)"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                    <span>Export KYC</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onCreateNew}
                className="col-span-2 sm:col-span-1 justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addNewBooking}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-1">
            <span>
              Showing <strong className="text-slate-900 font-semibold">{filteredBookings.length}</strong> of{' '}
              <strong className="text-slate-900 font-semibold">{bookings.length}</strong> bookings
              {selectedIds.length > 0 && ` · ${selectedIds.length} selected`}
            </span>
            {isFilteringActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-sky-700 hover:text-sky-900 font-medium text-xs hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Empty State */}
        {filteredBookings.length === 0 ? (
          <div className="py-14 text-center px-4">
            <Ship className="w-11 h-11 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-slate-700">{t.noRecordsFound}</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
              {searchTerm
                ? `No bookings match "${searchTerm}".`
                : 'Create your first booking confirmation to manage routing, customs responsibility, and invoices.'}
            </p>
            {isFilteringActive ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-lg"
              >
                {t.clearSearch || 'Clear search'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onCreateNew}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg"
              >
                {t.addNewBooking}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* 1. MOBILE TOUCH CARDS (< md) */}
            <div className="block md:hidden divide-y divide-slate-200">
              {filteredBookings.map((b) => {
                const urgentAlert = urgentAlertMap.get(b.id);
                return (
                <div
                  key={b.id}
                  className={`p-4 space-y-3 ${urgentAlert ? 'bg-rose-50/50' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Anchor className="w-4 h-4 text-sky-700 shrink-0" />
                        <span className="font-mono font-bold text-slate-900 text-sm truncate">
                          {b.bookingNumber}
                        </span>
                        {urgentAlert && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            Custom Due
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {b.date}
                        {b.blNo ? ` · B/L ${b.blNo}` : ''}
                        {b.updatedByName ? ` · By ${b.updatedByName}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-md border font-semibold uppercase shrink-0 ${statusBadgeClass[b.status]}`}
                    >
                      {b.status}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {b.customerCompany}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {b.shippingCompany} · {b.vessel}
                      </div>
                    </div>
                    {renderCustomByIndicator(b.customBy)}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="border border-slate-200 rounded-lg p-2.5">
                      <div className="text-[10px] uppercase font-semibold text-slate-500">
                        Route &amp; ETD
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5 truncate">
                        {b.pol || b.por || '—'} → {b.pod || '—'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        ETD: {b.etd || '—'}
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg p-2.5">
                      <div className="text-[10px] uppercase font-semibold text-slate-500">
                        CY Cut &amp; Cargo
                      </div>
                      <div className="font-mono font-semibold text-rose-700 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{b.cyCutDate || '—'}</span>
                        {getCutoffBadge(b.cyCutDate)}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {b.cargoVolumeSize}
                      </div>
                    </div>
                  </div>

                  {/* Prominent ETA Arrival Strip + Quick Inline ETA Edit */}
                  <div className="border border-sky-200/80 bg-sky-50/50 rounded-lg p-2.5">
                    {editingEtaId === b.id ? (
                      <div className="space-y-2">
                        <div className="text-[10px] uppercase font-bold text-sky-900">
                          Update Arrival ETA
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={editingEtaValue}
                            onChange={(e) => setEditingEtaValue(e.target.value)}
                            className="flex-1 min-h-[40px] px-2.5 py-1.5 text-base font-mono bg-white border border-sky-400 rounded-lg text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => saveInlineEtaEdit(b)}
                            className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1 shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEtaId(null)}
                            className="min-h-[40px] min-w-[40px] p-2 text-slate-600 bg-white border border-slate-300 rounded-lg flex items-center justify-center shrink-0"
                            aria-label="Cancel ETA edit"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase font-bold text-sky-900 flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-sky-700" />
                            <span>Arrival ETA</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="font-mono font-bold text-slate-900 text-xs tabular-nums">
                              {b.eta || 'Not Set'}
                            </span>
                            {renderEtaPill(b)}
                          </div>
                        </div>
                        {onQuickUpdateEta && (
                          <button
                            type="button"
                            onClick={() => startInlineEtaEdit(b)}
                            className="min-h-[36px] px-2.5 py-1.5 text-[11px] font-bold text-sky-800 bg-white hover:bg-sky-100 border border-sky-300 rounded-lg whitespace-nowrap shrink-0"
                          >
                            Edit ETA
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onDownloadPdf(b)}
                      className="flex-1 min-h-[44px] py-2 px-3 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(b)}
                      className="min-h-[44px] py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConvertToInvoice(b)}
                      className="min-h-[44px] py-2 px-3 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center gap-1 whitespace-nowrap"
                      title="Convert to Freight Invoice"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileMoreId(mobileMoreId === b.id ? null : b.id)}
                      className={`min-h-[44px] min-w-[44px] p-2 rounded-lg shrink-0 border flex items-center justify-center ${
                        mobileMoreId === b.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-100'
                      }`}
                      title="More actions"
                      aria-label="More booking actions"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>

                  {mobileMoreId === b.id && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreId(null);
                          onView(b);
                        }}
                        className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreId(null);
                          onSendCustomer(b);
                        }}
                        className="min-h-[40px] px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                      {onPrintKyc && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMoreId(null);
                            onPrintKyc(b);
                          }}
                          className="min-h-[40px] px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-center gap-1.5"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Print KYC</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreId(null);
                          onDuplicate(b);
                        }}
                        className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreId(null);
                          setDeletingBooking(b);
                        }}
                        className={`${onPrintKyc ? 'col-span-2' : ''} min-h-[40px] px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-center gap-1.5`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Booking</span>
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
            </div>

            {/* 2. DESKTOP EXECUTIVE TABLE (>= md) */}
            <div className="hidden md:block overflow-x-auto" ref={menuContainerRef}>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[11px] uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-9">
                      <input
                        type="checkbox"
                        checked={
                          selectedIds.length === filteredBookings.length &&
                          filteredBookings.length > 0
                        }
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                    </th>
                    <th className="py-3 px-3 font-semibold">{t.bkgNumber}</th>
                    <th className="py-3 px-3 font-semibold">{t.customer}</th>
                    <th className="py-3 px-3 font-semibold">Custom By</th>
                    <th className="py-3 px-3 font-semibold">Carrier &amp; Route</th>
                    <th className="py-3 px-3 font-semibold">CY Cut / ETD</th>
                    <th className="py-3 px-3 font-semibold">{t.volume}</th>
                    <th className="py-3 px-3 font-semibold">{t.status}</th>
                    <th className="py-3 pl-3 pr-4 font-semibold text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {filteredBookings.map((b) => {
                    const isMenuOpen = openMenuId === b.id;
                    const urgentAlert = urgentAlertMap.get(b.id);
                    return (
                      <tr
                        key={b.id}
                        className={`transition-colors text-slate-800 ${
                          urgentAlert ? 'bg-rose-50/50 hover:bg-rose-50/80' : 'hover:bg-slate-50/90'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2 align-top">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(b.id)}
                            onChange={() => handleSelectOne(b.id)}
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 mt-0.5"
                          />
                        </td>

                        {/* Booking Number & Refs */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5 whitespace-nowrap">
                            <Anchor className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span>{b.bookingNumber}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {b.date}
                          </div>
                          {(b.shipmentNo || b.blNo) && (
                            <div className="text-[10.5px] font-mono text-slate-500 mt-0.5 truncate max-w-[175px]">
                              {b.blNo ? `B/L: ${b.blNo}` : `SHP: ${b.shipmentNo}`}
                            </div>
                          )}
                        </td>

                        {/* Customer & Shipper */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-slate-900 max-w-[190px] truncate">
                            {b.customerCompany}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[190px] mt-0.5">
                            Shipper: {b.shipperCompany || 'AS ACTUAL'}
                          </div>
                        </td>

                        {/* Custom By */}
                        <td className="py-3.5 px-3 align-top space-y-1">
                          {renderCustomByIndicator(b.customBy)}
                          {urgentAlert && (
                            <div>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold whitespace-nowrap">
                                <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                {urgentAlert.label}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Carrier, Vessel & Route */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-slate-900 whitespace-nowrap">
                            {b.pol || b.por || '—'} →{' '}
                            <span className="text-sky-800">{b.pod || '—'}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 truncate max-w-[180px] mt-0.5">
                            {b.shippingCompany || '—'}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500 truncate max-w-[180px]">
                            {b.vessel}
                            {b.voyage ? ` / ${b.voyage}` : ''}
                          </div>
                        </td>

                        {/* CY Cut, ETD & Quick Editable ETA */}
                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-rose-700 tabular-nums">
                              {b.cyCutDate || '—'}
                            </span>
                            {getCutoffBadge(b.cyCutDate)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            ETD: {b.etd || '—'}
                          </div>
                          {editingEtaId === b.id ? (
                            <div className="flex items-center gap-1 mt-1">
                              <input
                                type="date"
                                value={editingEtaValue}
                                onChange={(e) => setEditingEtaValue(e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] font-mono border border-sky-400 rounded bg-white text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => saveInlineEtaEdit(b)}
                                className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                                title="Save ETA"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEtaId(null)}
                                className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded"
                                title="Cancel"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className="text-[11px] font-mono font-semibold text-sky-900 tabular-nums">
                                ETA: {b.eta || '—'}
                              </span>
                              {renderEtaPill(b)}
                              {onQuickUpdateEta && (
                                <button
                                  type="button"
                                  onClick={() => startInlineEtaEdit(b)}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 hover:text-sky-950 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded"
                                  title="Quick Update ETA"
                                >
                                  Edit
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Volume & Commodity */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-medium text-slate-900 whitespace-nowrap">
                            {b.cargoVolumeSize}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[140px] mt-0.5">
                            {b.commodity || '—'}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 align-top">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold uppercase whitespace-nowrap ${statusBadgeClass[b.status]}`}
                          >
                            {b.status}
                          </span>
                        </td>

                        {/* Streamlined Actions */}
                        <td className="py-3.5 pl-3 pr-4 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 relative">
                            <button
                              type="button"
                              onClick={() => onDownloadPdf(b)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                              title="Download Booking PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onEdit(b)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                              title="Edit Booking"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setOpenMenuId(isMenuOpen ? null : b.id)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors shrink-0"
                              title="More actions"
                              aria-label="More actions"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div className="absolute right-0 top-9 z-30 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onView(b);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Preview Document</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onSendCustomer(b);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Mail className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Send to Customer</span>
                                </button>
                                {onPrintKyc && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onPrintKyc(b);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                  >
                                    <FileCheck2 className="w-3.5 h-3.5 text-teal-600" />
                                    <span>Print KYC Copy</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onConvertToInvoice(b);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 flex items-center gap-2"
                                >
                                  <ArrowRight className="w-3.5 h-3.5 text-sky-600" />
                                  <span>Convert to Invoice</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDuplicate(b);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Duplicate Booking</span>
                                </button>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setDeletingBooking(b);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Booking</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 rounded-b-xl flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-1.5">
          <div>
            Showing {filteredBookings.length} of {bookings.length} booking records
          </div>
          <div className="text-[11px] text-slate-400">
            Bookings marked Custom By: Yokohama Trading automatically sync to Custom &amp; SI
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deletingBooking && (
        <DeleteBookingModalBackdrop onClose={() => setDeletingBooking(null)}>
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 bg-rose-50 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Delete Booking Confirmation?</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  #{deletingBooking.bookingNumber}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete this booking for{' '}
              <strong className="text-slate-800">{deletingBooking.customerCompany}</strong>? This
              action permanently removes the record from Cloud Firestore and local storage.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingBooking(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deletingBooking.id);
                  setDeletingBooking(null);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </DeleteBookingModalBackdrop>
      )}
    </div>
  );
};

const DeleteBookingModalBackdrop: React.FC<{
  onClose: () => void;
  children: React.ReactNode;
}> = ({ onClose, children }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
};
