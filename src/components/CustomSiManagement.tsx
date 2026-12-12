import React, { useMemo, useState } from 'react';
import {
  BookingConfirmation,
  CustomSiDocStatus,
  CustomSiRecord,
} from '../types';
import { exportCustomSiToExcel } from '../utils/excelExport';
import {
  compareCyCutDatesDesc,
  getYokohamaCustomUrgentAlerts,
  isCustomStatusDone,
} from '../utils/interconnection';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  Pencil,
  Search,
  Ship,
  X,
} from 'lucide-react';

interface CustomSiManagementProps {
  bookings: BookingConfirmation[];
  customSiRecords: CustomSiRecord[];
  canExportExcel?: boolean;
  onSaveCustomSiRecord: (record: CustomSiRecord) => void;
}

const CUSTOM_STATUS_OPTIONS = [
  'PENDING',
  'IN REVIEW',
  'SUBMITTED',
  'CLEARED',
  'DONE',
  'HOLD',
];

const BL_STATUS_OPTIONS = [
  'DRAFT S/I PENDING',
  'S/I SUBMITTED',
  'B/L CHECKED',
  'B/L RELEASED',
  'SURRENDERED',
];

function normalizeSafeExternalUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return '';
}

export const CustomSiManagement: React.FC<CustomSiManagementProps> = ({
  bookings,
  customSiRecords,
  canExportExcel = false,
  onSaveCustomSiRecord,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [docFilter, setDocFilter] = useState<'ALL' | 'PENDING' | 'DONE'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<{
    booking: BookingConfirmation;
    record: CustomSiRecord;
  } | null>(null);

  // Modal edit fields
  const [modalDocStatus, setModalDocStatus] = useState<CustomSiDocStatus>('PENDING');
  const [modalCustomStatus, setModalCustomStatus] = useState('PENDING');
  const [modalBlStatus, setModalBlStatus] = useState('DRAFT S/I PENDING');
  const [modalGoogleLink, setModalGoogleLink] = useState('');
  const [modalRemarks, setModalRemarks] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const mergedRows = useMemo(() => {
    const yokohamaBookings = bookings.filter((b) => b.customBy === 'YOKOHAMA_TRADING');
    return yokohamaBookings
      .map((booking) => {
        const existing =
          customSiRecords.find((r) => r.bookingId === booking.id) ||
          customSiRecords.find(
            (r) =>
              r.bookingNumber &&
              booking.bookingNumber &&
              r.bookingNumber.toUpperCase() === booking.bookingNumber.toUpperCase()
          );

        const record: CustomSiRecord = existing || {
          id: `csi-${booking.id}`,
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
          docReceivedStatus: 'PENDING',
          customStatus: 'PENDING',
          blStatus: 'DRAFT S/I PENDING',
          googleDriveLink: '',
          remarks: '',
          createdAt: booking.createdAt || new Date().toISOString(),
          updatedAt: booking.updatedAt || new Date().toISOString(),
        };

        return { booking, record };
      })
      .sort((a, b) =>
        compareCyCutDatesDesc(
          a.booking.cyCutDate,
          b.booking.cyCutDate,
          a.booking.date,
          b.booking.date
        )
      );
  }, [bookings, customSiRecords]);

  const urgentAlerts = useMemo(
    () => getYokohamaCustomUrgentAlerts(bookings, customSiRecords),
    [bookings, customSiRecords]
  );

  const urgentAlertMap = useMemo(
    () => new Map(urgentAlerts.map((a) => [a.booking.id, a])),
    [urgentAlerts]
  );

  const stats = useMemo(() => {
    const total = mergedRows.length;
    const done = mergedRows.filter((r) => r.record.docReceivedStatus === 'DONE').length;
    const pending = total - done;
    const withLinks = mergedRows.filter(
      (r) => Boolean(normalizeSafeExternalUrl(r.record.googleDriveLink))
    ).length;
    return { total, done, pending, withLinks };
  }, [mergedRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return mergedRows.filter(({ booking, record }) => {
      const matchesDoc =
        docFilter === 'ALL' || record.docReceivedStatus === docFilter;
      if (!matchesDoc) return false;
      if (!q) return true;
      return (
        booking.bookingNumber.toLowerCase().includes(q) ||
        booking.customerCompany.toLowerCase().includes(q) ||
        (booking.vessel || '').toLowerCase().includes(q) ||
        (booking.pod || '').toLowerCase().includes(q) ||
        (record.customStatus || '').toLowerCase().includes(q) ||
        (record.blStatus || '').toLowerCase().includes(q)
      );
    });
  }, [mergedRows, searchTerm, docFilter]);

  const handleQuickPatch = (
    booking: BookingConfirmation,
    record: CustomSiRecord,
    patch: Partial<CustomSiRecord>
  ) => {
    onSaveCustomSiRecord({
      ...record,
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditModal = (booking: BookingConfirmation, record: CustomSiRecord) => {
    setEditingRow({ booking, record });
    setModalDocStatus(record.docReceivedStatus || 'PENDING');
    setModalCustomStatus(record.customStatus || 'PENDING');
    setModalBlStatus(record.blStatus || 'DRAFT S/I PENDING');
    setModalGoogleLink(record.googleDriveLink || '');
    setModalRemarks(record.remarks || '');
    setLinkError(null);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const rawLink = modalGoogleLink.trim();
    const safeLink = rawLink ? normalizeSafeExternalUrl(rawLink) : '';
    if (rawLink && !safeLink) {
      setLinkError('Please enter a valid web URL (e.g. https://drive.google.com/...).');
      return;
    }

    handleQuickPatch(editingRow.booking, editingRow.record, {
      docReceivedStatus: modalDocStatus,
      customStatus: modalCustomStatus.trim() || 'PENDING',
      blStatus: modalBlStatus.trim() || 'DRAFT S/I PENDING',
      googleDriveLink: safeLink,
      remarks: modalRemarks.trim(),
    });
    setEditingRow(null);
  };

  const handleCopyLink = (id: string, url: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Custom &amp; S/I Operations
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically synced from Bookings where Custom By is set to Yokohama Trading. Manage documents, customs clearance, B/L status, and shared Google Drive doc links.
          </p>
        </div>

        {canExportExcel && (
          <button
            type="button"
            onClick={() => exportCustomSiToExcel(filteredRows)}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Export Custom &amp; SI (.xlsx)</span>
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Yokohama Custom Jobs</span>
            <Ship className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Auto-linked from Bookings</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 uppercase tracking-wider">
            <span>DOC Pending</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-amber-800 tabular-nums">
            {stats.pending}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">Awaiting export docs</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">
            <span>DOC Received Done</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-emerald-800 tabular-nums">
            {stats.done}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Ready for clearance</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Google Links Attached</span>
            <FolderOpen className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.withLinks}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Team doc download ready</div>
        </div>
      </div>

      {/* 1-Day-Before-CY-Cut Urgent Custom Clearance Alert */}
      {urgentAlerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-900 font-bold text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>
                Action Required: {urgentAlerts.length} Yokohama Trading Custom{urgentAlerts.length > 1 ? 's' : ''} Pending Within 1 Day of CY Cut
              </span>
            </div>
            <span className="text-[11px] font-semibold text-rose-700 bg-white border border-rose-200 px-2 py-0.5 rounded-md whitespace-nowrap">
              Mark Custom DONE / CLEARED
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {urgentAlerts.map((alert) => {
              const row = mergedRows.find((m) => m.booking.id === alert.booking.id);
              return (
                <div
                  key={alert.booking.id}
                  className="bg-white border border-rose-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-rose-900 truncate">
                      {alert.booking.bookingNumber} · {alert.booking.customerCompany}
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                      CY Cut: <strong className="text-rose-700">{alert.booking.cyCutDate}</strong> · {alert.label}
                    </div>
                  </div>
                  {row && (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickPatch(row.booking, row.record, {
                          customStatus: 'DONE',
                        })
                      }
                      className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap shrink-0"
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Booking No, Customer Name, Vessel, Custom Status or B/L Status..."
            className="w-full pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0 w-full sm:w-auto">
          {(['ALL', 'PENDING', 'DONE'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setDocFilter(status)}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-center ${
                docFilter === status
                  ? 'bg-sky-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status === 'ALL'
                ? `All (${stats.total})`
                : status === 'PENDING'
                ? `Pending (${stats.pending})`
                : `Done (${stats.done})`}
            </button>
          ))}
        </div>
      </div>

      {/* Records List */}
      {filteredRows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-800">
            No Custom &amp; S/I Shipments Found
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Create or edit a Booking and select <strong>Custom By: Yokohama Trading</strong> to manage its documents, customs clearance, B/L status, and Google Drive download link here.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Booking No &amp; Route</th>
                  <th className="py-3 px-4 font-semibold">Customer Name</th>
                  <th className="py-3 px-4 font-semibold">CY Cut Date</th>
                  <th className="py-3 px-4 font-semibold">ETD</th>
                  <th className="py-3 px-4 font-semibold">DOC Received</th>
                  <th className="py-3 px-4 font-semibold">Custom Status</th>
                  <th className="py-3 px-4 font-semibold">B/L Status</th>
                  <th className="py-3 px-4 font-semibold">Google Docs Link</th>
                  <th className="py-3 px-4 font-semibold text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map(({ booking, record }) => {
                  const safeUrl = normalizeSafeExternalUrl(record.googleDriveLink);
                  const isDone = record.docReceivedStatus === 'DONE';
                  const customDone = isCustomStatusDone(record.customStatus);
                  const urgentAlert = urgentAlertMap.get(booking.id);
                  return (
                    <tr
                      key={booking.id}
                      className={`transition-colors ${
                        urgentAlert
                          ? 'bg-rose-50/50 hover:bg-rose-50/80'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-bold text-sky-900 flex items-center gap-1.5">
                          <span>{booking.bookingNumber}</span>
                          {urgentAlert && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-sans font-bold">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Due
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {booking.pol || 'Japan'} &rarr; {booking.pod || booking.fpod || '-'}
                        </div>
                        {booking.vessel && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[170px]">
                            {booking.vessel} {booking.voyage}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-900 max-w-[180px]">
                          {booking.customerCompany}
                        </div>
                        {record.remarks && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 max-w-[180px]">
                            {record.remarks}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top font-mono tabular-nums whitespace-nowrap">
                        <div className={urgentAlert ? 'font-bold text-rose-700' : 'text-slate-800'}>
                          {booking.cyCutDate || '-'}
                        </div>
                        {urgentAlert && (
                          <div className="text-[10px] font-sans font-bold text-rose-700 mt-0.5">
                            {urgentAlert.label}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {booking.etd || '-'}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <select
                          value={record.docReceivedStatus}
                          onChange={(e) =>
                            handleQuickPatch(booking, record, {
                              docReceivedStatus: e.target.value as CustomSiDocStatus,
                            })
                          }
                          aria-label={`DOC Received status for ${booking.bookingNumber}`}
                          className={`px-2 py-1 text-[11px] font-bold rounded-md border cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="DONE">DONE</option>
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <select
                          value={
                            CUSTOM_STATUS_OPTIONS.includes(record.customStatus)
                              ? record.customStatus
                              : '__CUSTOM__'
                          }
                          onChange={(e) => {
                            if (e.target.value === '__CUSTOM__') {
                              openEditModal(booking, record);
                            } else {
                              handleQuickPatch(booking, record, {
                                customStatus: e.target.value,
                              });
                            }
                          }}
                          aria-label={`Custom status for ${booking.bookingNumber}`}
                          className={`px-2 py-1 text-[11px] font-semibold border rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                            customDone
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : urgentAlert
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        >
                          {CUSTOM_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                          {!CUSTOM_STATUS_OPTIONS.includes(record.customStatus) && (
                            <option value="__CUSTOM__">{record.customStatus}</option>
                          )}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <select
                          value={
                            BL_STATUS_OPTIONS.includes(record.blStatus)
                              ? record.blStatus
                              : '__CUSTOM__'
                          }
                          onChange={(e) => {
                            if (e.target.value === '__CUSTOM__') {
                              openEditModal(booking, record);
                            } else {
                              handleQuickPatch(booking, record, {
                                blStatus: e.target.value,
                              });
                            }
                          }}
                          aria-label={`B/L status for ${booking.bookingNumber}`}
                          className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        >
                          {BL_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                          {!BL_STATUS_OPTIONS.includes(record.blStatus) && (
                            <option value="__CUSTOM__">{record.blStatus}</option>
                          )}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {safeUrl ? (
                          <div className="flex items-center gap-1.5">
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Download Docs</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyLink(record.id, safeUrl)}
                              className="p-1 text-slate-500 hover:text-sky-700 hover:bg-slate-100 rounded border border-slate-200"
                              title="Copy Google Link"
                            >
                              {copiedId === record.id ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(booking, record)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md whitespace-nowrap"
                          >
                            <Link2 className="w-3 h-3" />
                            <span>Paste Google Link</span>
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(booking, record)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Update</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="block lg:hidden divide-y divide-slate-200">
            {filteredRows.map(({ booking, record }) => {
              const safeUrl = normalizeSafeExternalUrl(record.googleDriveLink);
              const isDone = record.docReceivedStatus === 'DONE';
              const customDone = isCustomStatusDone(record.customStatus);
              const urgentAlert = urgentAlertMap.get(booking.id);
              const updatedBy = record.updatedByName || booking.updatedByName;
              return (
                <div
                  key={booking.id}
                  className={`p-4 space-y-3 ${urgentAlert ? 'bg-rose-50/50' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-sm text-sky-900 flex items-center gap-1.5 flex-wrap">
                        <span>{booking.bookingNumber}</span>
                        {urgentAlert && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-sans font-bold">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Due
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 mt-0.5 truncate">
                        {booking.customerCompany}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {booking.pol || 'Japan'} &rarr; {booking.pod || booking.fpod || '-'}
                        {updatedBy ? ` · By ${updatedBy}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded border shrink-0 ${
                        isDone
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      DOC: {record.docReceivedStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">
                        CY Cut Date
                      </div>
                      <div className={`font-mono font-semibold tabular-nums ${urgentAlert ? 'text-rose-700 font-bold' : 'text-slate-900'}`}>
                        {booking.cyCutDate || '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">ETD</div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">
                        {booking.etd || '-'}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-1">
                        DOC Received
                      </label>
                      <select
                        value={record.docReceivedStatus}
                        onChange={(e) =>
                          handleQuickPatch(booking, record, {
                            docReceivedStatus: e.target.value as CustomSiDocStatus,
                          })
                        }
                        className={`w-full px-2 py-1.5 text-base sm:text-xs font-bold rounded-md border ${
                          isDone
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="DONE">DONE</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-1">
                        Custom Status
                      </label>
                      <select
                        value={
                          CUSTOM_STATUS_OPTIONS.includes(record.customStatus)
                            ? record.customStatus
                            : '__CUSTOM__'
                        }
                        onChange={(e) => {
                          if (e.target.value === '__CUSTOM__') {
                            openEditModal(booking, record);
                          } else {
                            handleQuickPatch(booking, record, {
                              customStatus: e.target.value,
                            });
                          }
                        }}
                        className={`w-full px-2 py-1.5 text-base sm:text-xs font-semibold border rounded-md ${
                          customDone
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : urgentAlert
                            ? 'bg-rose-50 border-rose-300 text-rose-900'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        {CUSTOM_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                        {!CUSTOM_STATUS_OPTIONS.includes(record.customStatus) && (
                          <option value="__CUSTOM__">{record.customStatus}</option>
                        )}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-1">
                        B/L &amp; S/I Status
                      </label>
                      <select
                        value={
                          BL_STATUS_OPTIONS.includes(record.blStatus)
                            ? record.blStatus
                            : '__CUSTOM__'
                        }
                        onChange={(e) => {
                          if (e.target.value === '__CUSTOM__') {
                            openEditModal(booking, record);
                          } else {
                            handleQuickPatch(booking, record, {
                              blStatus: e.target.value,
                            });
                          }
                        }}
                        className="w-full px-2 py-1.5 text-base sm:text-xs font-semibold bg-white border border-slate-200 rounded-md text-slate-800"
                      >
                        {BL_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                        {!BL_STATUS_OPTIONS.includes(record.blStatus) && (
                          <option value="__CUSTOM__">{record.blStatus}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Download Docs</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openEditModal(booking, record)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Attach Google Link</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(booking, record)}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg"
                    >
                      Edit Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Update Status & Google Link Modal */}
      {editingRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingRow(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Custom &amp; S/I Status — {editingRow.booking.bookingNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {editingRow.booking.customerCompany} · CY Cut: {editingRow.booking.cyCutDate || '-'} · ETD: {editingRow.booking.etd || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  DOC Received Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['PENDING', 'DONE'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setModalDocStatus(status)}
                      className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-lg text-xs font-bold border transition-colors ${
                        modalDocStatus === status
                          ? status === 'DONE'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Custom Clearance Status
                  </label>
                  <input
                    type="text"
                    list="custom-status-presets"
                    value={modalCustomStatus}
                    onChange={(e) => setModalCustomStatus(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-semibold"
                    placeholder="e.g. CLEARED"
                  />
                  <datalist id="custom-status-presets">
                    {CUSTOM_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    B/L &amp; S/I Status
                  </label>
                  <input
                    type="text"
                    list="bl-status-presets"
                    value={modalBlStatus}
                    onChange={(e) => setModalBlStatus(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-semibold"
                    placeholder="e.g. S/I SUBMITTED"
                  />
                  <datalist id="bl-status-presets">
                    {BL_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Google Drive / Docs Download Link
                </label>
                <input
                  type="text"
                  value={modalGoogleLink}
                  onChange={(e) => {
                    setModalGoogleLink(e.target.value);
                    setLinkError(null);
                  }}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 font-mono"
                />
                {linkError && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1">{linkError}</p>
                )}
                <p className="text-[11px] text-slate-500 mt-1">
                  Paste your shared Google Drive folder or file link so the team can open and download shipping documents with one click.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Internal Remarks
                </label>
                <textarea
                  rows={2}
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                  placeholder="Optional notes on export certificates, S/I cutoff, or B/L corrections..."
                  className="w-full px-3 py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-2xs"
                >
                  Save Status &amp; Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
