import React, { useState, useMemo, useRef, useEffect } from 'react';
import { BookingConfirmation, CompanyProfile } from '../types';
import {
  formatContainerSummary,
  getEtaArrivalInfo,
  getLocalTodayYmd,
} from '../utils/interconnection';
import { downloadPaginatedBlocksAsPdf, printElement } from '../utils/pdfExport';
import { CompanyLogo } from './CompanyLogo';
import { JapaneseSeal } from './JapaneseSeal';
import {
  X,
  Download,
  Printer,
  Loader2,
  Check,
  CalendarClock,
  Ship,
  Search,
  Filter,
  ShieldCheck,
} from 'lucide-react';

export interface EtaScheduleReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookings: BookingConfirmation[];
  company: CompanyProfile;
  preparedByName?: string;
}

type EtaHorizon = 'ALL_UPCOMING' | 'TODAY' | 'NEXT_7_DAYS' | 'NEXT_14_DAYS' | 'NEXT_30_DAYS';

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export const EtaScheduleReportModal: React.FC<EtaScheduleReportModalProps> = ({
  isOpen,
  onClose,
  bookings,
  company,
  preparedByName = 'Operations Team',
}) => {
  const [horizon, setHorizon] = useState<EtaHorizon>('ALL_UPCOMING');
  const [customerFilter, setCustomerFilter] = useState<string>('ALL');
  const [shippingLineFilter, setShippingLineFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [includeBlankEta, setIncludeBlankEta] = useState<boolean>(false);
  const [ownerNote, setOwnerNote] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const reportContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDownloadSuccess(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const todayYmd = getLocalTodayYmd();

  const { customerOptions, shippingLineOptions } = useMemo(() => {
    const customers = new Set<string>();
    const lines = new Set<string>();
    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      if (b.customerCompany?.trim()) customers.add(b.customerCompany.trim());
      if (b.shippingCompany?.trim()) lines.add(b.shippingCompany.trim());
    });
    return {
      customerOptions: Array.from(customers).sort((a, b) => a.localeCompare(b)),
      shippingLineOptions: Array.from(lines).sort((a, b) => a.localeCompare(b)),
    };
  }, [bookings]);

  const analysis = useMemo(() => {
    let excludedPastCount = 0;
    let excludedCancelledCount = 0;
    let excludedBlankEtaCount = 0;
    let arrivingTodayCount = 0;
    let arrivingWithin7dCount = 0;

    const eligibleRows: Array<{
      booking: BookingConfirmation;
      etaInfo: ReturnType<typeof getEtaArrivalInfo>;
    }> = [];

    const q = searchTerm.trim().toLowerCase();

    bookings.forEach((booking) => {
      if (booking.status === 'CANCELLED') {
        excludedCancelledCount += 1;
        return;
      }

      const rawEta = (booking.eta || '').trim();
      const etaInfo = getEtaArrivalInfo(rawEta, booking.status);

      // STRICT RULE: Any ETA earlier than today's local date is NEVER included in PDF
      if (rawEta && etaInfo.valid && etaInfo.diffDays !== null && etaInfo.diffDays < 0) {
        excludedPastCount += 1;
        return;
      }

      if (!rawEta || !etaInfo.valid) {
        if (!includeBlankEta) {
          excludedBlankEtaCount += 1;
          return;
        }
      }

      if (etaInfo.valid && etaInfo.diffDays !== null) {
        if (etaInfo.diffDays === 0) arrivingTodayCount += 1;
        if (etaInfo.diffDays >= 0 && etaInfo.diffDays <= 7) arrivingWithin7dCount += 1;
      }

      if (horizon !== 'ALL_UPCOMING') {
        if (!etaInfo.valid || etaInfo.diffDays === null) return;
        if (horizon === 'TODAY' && etaInfo.diffDays !== 0) return;
        if (horizon === 'NEXT_7_DAYS' && etaInfo.diffDays > 7) return;
        if (horizon === 'NEXT_14_DAYS' && etaInfo.diffDays > 14) return;
        if (horizon === 'NEXT_30_DAYS' && etaInfo.diffDays > 30) return;
      }

      if (
        customerFilter !== 'ALL' &&
        (booking.customerCompany || '').trim() !== customerFilter
      ) {
        return;
      }

      if (
        shippingLineFilter !== 'ALL' &&
        (booking.shippingCompany || '').trim() !== shippingLineFilter
      ) {
        return;
      }

      if (q) {
        const hay = [
          booking.customerCompany,
          booking.bookingNumber,
          booking.shipmentNo,
          booking.blNo,
          booking.vessel,
          booking.voyage,
          booking.shippingCompany,
          booking.pol,
          booking.pod,
          booking.fpod,
          booking.eta,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return;
      }

      eligibleRows.push({ booking, etaInfo });
    });

    eligibleRows.sort((a, b) => {
      const aEta = (a.booking.eta || '').trim();
      const bEta = (b.booking.eta || '').trim();
      if (aEta && !bEta) return -1;
      if (!aEta && bEta) return 1;
      if (aEta !== bEta) return aEta.localeCompare(bEta);
      return (a.booking.customerCompany || '').localeCompare(b.booking.customerCompany || '');
    });

    const uniqueCustomers = new Set(
      eligibleRows.map((r) => (r.booking.customerCompany || '').trim()).filter(Boolean)
    ).size;

    return {
      rows: eligibleRows,
      excludedPastCount,
      excludedCancelledCount,
      excludedBlankEtaCount,
      arrivingTodayCount,
      arrivingWithin7dCount,
      uniqueCustomers,
    };
  }, [
    bookings,
    horizon,
    customerFilter,
    shippingLineFilter,
    searchTerm,
    includeBlankEta,
  ]);

  if (!isOpen) return null;

  const rowChunks = chunkArray(analysis.rows, 14);

  const horizonLabel =
    horizon === 'TODAY'
      ? `Arriving Today (${todayYmd})`
      : horizon === 'NEXT_7_DAYS'
      ? `Next 7 Days (From ${todayYmd})`
      : horizon === 'NEXT_14_DAYS'
      ? `Next 14 Days (From ${todayYmd})`
      : horizon === 'NEXT_30_DAYS'
      ? `Next 30 Days (From ${todayYmd})`
      : `Today & All Upcoming ETAs (≥ ${todayYmd})`;

  const handleDownloadPdf = async () => {
    if (!reportContainerRef.current) return;
    try {
      setIsDownloading(true);
      await new Promise((r) => setTimeout(r, 80));
      await downloadPaginatedBlocksAsPdf({
        container: reportContainerRef.current,
        filename: `Owner_Shipment_ETA_Schedule_${todayYmd}.pdf`,
        footerLabel: `${company.companyNameEn || 'YOKOHAMA TRADING & LOGISTICS'} · DAILY OWNER ETA SCHEDULE`,
      });
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3500);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto print:bg-white print:p-0 print:static"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-slate-100 rounded-t-2xl sm:rounded-xl shadow-2xl w-full max-w-6xl max-h-[92dvh] sm:max-h-[95vh] flex flex-col overflow-hidden print:max-h-none print:shadow-none print:rounded-none print:bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Action Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 print:hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-sky-900 text-sky-100 text-[10px] font-bold uppercase tracking-wider">
                  Owner Daily Arrival Brief
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Customer Shipment ETA Arrival Schedule PDF
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Shows which customer shipment arrives on which date (from{' '}
                <strong className="font-mono text-slate-800">{todayYmd}</strong> onwards). Past
                arrived ETAs are automatically hidden.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Close ETA report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="min-h-[44px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : downloadSuccess ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>Downloaded!</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download ETA PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => printElement()}
              className="min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              aria-label="Close ETA report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 space-y-2.5 text-xs shrink-0 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search customer, booking, vessel, POD..."
                className="w-full pl-8 pr-2.5 py-2 sm:py-1.5 bg-white border border-slate-300 rounded-lg text-base sm:text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <select
                value={horizon}
                onChange={(e) => setHorizon(e.target.value as EtaHorizon)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-slate-800"
              >
                <option value="ALL_UPCOMING">Today &amp; All Upcoming ETAs</option>
                <option value="TODAY">Arriving Today Only</option>
                <option value="NEXT_7_DAYS">Next 7 Days</option>
                <option value="NEXT_14_DAYS">Next 14 Days</option>
                <option value="NEXT_30_DAYS">Next 30 Days</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Customers ({customerOptions.length})</option>
                {customerOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={shippingLineFilter}
              onChange={(e) => setShippingLineFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-medium text-slate-800"
            >
              <option value="ALL">All Shipping Lines</option>
              {shippingLineOptions.map((line) => (
                <option key={line} value={line}>
                  {line}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  Auto-Excluded Past ETAs (&lt; {todayYmd}):{' '}
                  <strong className="font-mono">{analysis.excludedPastCount}</strong>
                </span>
              </span>

              {analysis.excludedCancelledCount > 0 && (
                <span className="px-2 py-1 rounded-md bg-slate-200/80 text-slate-700 font-medium">
                  Cancelled Excluded: {analysis.excludedCancelledCount}
                </span>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={includeBlankEta}
                  onChange={(e) => setIncludeBlankEta(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                <span>
                  Include Blank / TBD ETA ({analysis.excludedBlankEtaCount})
                </span>
              </label>
            </div>

            <input
              type="text"
              value={ownerNote}
              onChange={(e) => setOwnerNote(e.target.value)}
              placeholder="Optional note for Owner (e.g. Verified with shipping lines today)..."
              className="sm:w-80 bg-white border border-slate-300 rounded-md px-2.5 py-2 sm:py-1 text-base sm:text-xs text-slate-800"
            />
          </div>
        </div>

        {/* Scrollable A4 Preview (794px width, horizontal scroll on mobile) */}
        <div className="flex-1 overflow-y-auto overflow-x-auto p-3 sm:p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
          <div
            ref={reportContainerRef}
            className="mx-auto w-[794px] max-w-[794px] bg-white shadow-xl border border-slate-300 p-5 space-y-4 print:shadow-none print:border-none print:p-0"
            style={{ boxSizing: 'border-box' }}
          >
            {/* BLOCK 1: HEADER */}
            <div data-pdf-block="eta-header" className="bg-white pb-1">
              <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-900">
                <div className="flex items-center gap-3">
                  <CompanyLogo
                    customLogoUrl={company.customLogoUrl}
                    size="document"
                    className="max-h-[58px]"
                  />
                  <div>
                    <div className="text-base font-extrabold text-slate-900 tracking-tight">
                      {company.companyNameEn}
                    </div>
                    <div className="text-[11px] text-slate-600 font-medium">
                      {company.companyNameJp}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      TEL: {company.phone} · EMAIL: {company.email}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="text-right text-[10.5px] text-slate-600 space-y-0.5">
                    <div className="inline-block px-2 py-0.5 rounded bg-sky-900 text-sky-100 text-[9.5px] font-bold uppercase tracking-wider">
                      Daily Shipment ETA Arrival Schedule
                    </div>
                    <div className="font-mono font-bold text-slate-900 pt-0.5">
                      Report Date: {todayYmd}
                    </div>
                    <div>
                      Scope: <strong className="text-slate-900">{horizonLabel}</strong>
                    </div>
                    <div>
                      Prepared By: <strong className="text-slate-900">{preparedByName}</strong>
                    </div>
                  </div>
                  <JapaneseSeal text="到着予定表" size="sm" />
                </div>
              </div>

              <div className="mt-2.5 bg-slate-900 text-white px-4 py-2 rounded flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold tracking-wide uppercase">
                    CUSTOMER SHIPMENT ARRIVAL SCHEDULE (ETA REPORT)
                  </div>
                  <div className="text-[10px] text-slate-300">
                    Active Shipments Arriving Today or Later (Sorted Earliest ETA First · Past
                    Arrived ETAs Excluded)
                  </div>
                </div>
                <div className="text-right font-mono text-[10.5px] text-amber-300 font-bold">
                  {analysis.rows.length} SHIPMENT{analysis.rows.length !== 1 ? 'S' : ''}
                </div>
              </div>

              {/* Quick Summary Strip */}
              <div className="grid grid-cols-4 gap-2.5 mt-2.5">
                <div className="border border-sky-300 bg-sky-50/70 rounded-lg p-2">
                  <div className="text-[9.5px] font-bold uppercase text-sky-900">
                    Active Shipments
                  </div>
                  <div className="text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                    {analysis.rows.length}
                  </div>
                  <div className="text-[9px] text-slate-600">
                    Across {analysis.uniqueCustomers} customer{analysis.uniqueCustomers !== 1 ? 's' : ''}
                  </div>
                </div>

                <div className="border border-emerald-400 bg-emerald-50/70 rounded-lg p-2">
                  <div className="text-[9.5px] font-bold uppercase text-emerald-900">
                    Arriving Today
                  </div>
                  <div className="text-lg font-mono font-extrabold text-emerald-800 tabular-nums">
                    {analysis.arrivingTodayCount}
                  </div>
                  <div className="text-[9px] text-emerald-800">ETA = {todayYmd}</div>
                </div>

                <div className="border border-amber-300 bg-amber-50/70 rounded-lg p-2">
                  <div className="text-[9.5px] font-bold uppercase text-amber-900">
                    Due Within 7 Days
                  </div>
                  <div className="text-lg font-mono font-extrabold text-amber-900 tabular-nums">
                    {analysis.arrivingWithin7dCount}
                  </div>
                  <div className="text-[9px] text-amber-900">Next 7 calendar days</div>
                </div>

                <div className="border border-slate-300 bg-slate-50 rounded-lg p-2">
                  <div className="text-[9.5px] font-bold uppercase text-slate-700">
                    Past ETAs Hidden
                  </div>
                  <div className="text-lg font-mono font-extrabold text-slate-700 tabular-nums">
                    {analysis.excludedPastCount}
                  </div>
                  <div className="text-[9px] text-slate-500">Before {todayYmd}</div>
                </div>
              </div>

              {ownerNote.trim() && (
                <div className="mt-2.5 bg-amber-50 border-l-4 border-amber-500 px-3 py-1.5 text-xs text-slate-800">
                  <strong className="text-amber-900 uppercase text-[9.5px] tracking-wider block">
                    Operations Note:
                  </strong>
                  <span className="font-medium">{ownerNote.trim()}</span>
                </div>
              )}
            </div>

            {/* BLOCK 2: ETA TABLE CHUNKS */}
            {analysis.rows.length === 0 ? (
              <div
                data-pdf-block="eta-empty"
                className="border border-slate-300 bg-slate-50 rounded-lg p-8 text-center space-y-1.5"
              >
                <Ship className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  No Upcoming Shipments Found From {todayYmd}
                </div>
                <p className="text-xs text-slate-500">
                  All past-ETA shipments ({analysis.excludedPastCount}) are excluded. Update a
                  booking&apos;s ETA to {todayYmd} or later to include it in this schedule.
                </p>
              </div>
            ) : (
              rowChunks.map((chunk, chunkIdx) => {
                const startIdx = chunkIdx * 14;
                return (
                  <div
                    key={`eta-chunk-${chunkIdx}`}
                    data-pdf-block={`eta-table-${chunkIdx}`}
                    className="bg-white"
                  >
                    <table className="w-full text-[10px] border-collapse border border-slate-300">
                      <thead>
                        <tr className="bg-slate-800 text-white font-bold border-b border-slate-700">
                          <th className="p-1.5 border-r border-slate-700 text-center w-[4%]">#</th>
                          <th className="p-1.5 border-r border-slate-700 text-left w-[14%]">
                            ETA &amp; Countdown
                          </th>
                          <th className="p-1.5 border-r border-slate-700 text-left w-[22%]">
                            Customer
                          </th>
                          <th className="p-1.5 border-r border-slate-700 text-left w-[15%]">
                            Booking / B/L #
                          </th>
                          <th className="p-1.5 border-r border-slate-700 text-left w-[17%]">
                            Carrier &amp; Vessel
                          </th>
                          <th className="p-1.5 border-r border-slate-700 text-left w-[18%]">
                            Route (POL → POD/FPOD)
                          </th>
                          <th className="p-1.5 text-left w-[10%]">ETD &amp; Cargo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chunk.map(({ booking, etaInfo }, idx) => {
                          const rowNum = startIdx + idx + 1;
                          const dest =
                            booking.fpod &&
                            booking.pod &&
                            booking.fpod.trim().toUpperCase() !==
                              booking.pod.trim().toUpperCase()
                              ? `${booking.pod} / ${booking.fpod}`
                              : booking.pod || booking.fpod || '—';
                          return (
                            <tr
                              key={booking.id}
                              className={`border-b border-slate-200 ${
                                etaInfo.isToday
                                  ? 'bg-emerald-50/70'
                                  : idx % 2 === 1
                                  ? 'bg-slate-50/60'
                                  : 'bg-white'
                              }`}
                            >
                              <td className="p-1.5 border-r border-slate-200 text-center font-mono text-slate-500">
                                {rowNum}
                              </td>
                              <td className="p-1.5 border-r border-slate-200">
                                <div className="font-mono font-extrabold text-slate-900 text-[11px] tabular-nums">
                                  {booking.eta || 'TBD'}
                                </div>
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-extrabold uppercase mt-0.5 ${
                                    etaInfo.isToday
                                      ? 'bg-emerald-600 text-white'
                                      : etaInfo.diffDays !== null && etaInfo.diffDays <= 3
                                      ? 'bg-amber-200 text-amber-950'
                                      : etaInfo.valid
                                      ? 'bg-sky-100 text-sky-900'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {etaInfo.badgeLabel}
                                </span>
                              </td>
                              <td className="p-1.5 border-r border-slate-200">
                                <div className="font-extrabold text-slate-900 leading-snug">
                                  {booking.customerCompany}
                                </div>
                                {booking.consigneeCompany &&
                                  booking.consigneeCompany !== booking.customerCompany && (
                                    <div className="text-[8.5px] text-slate-500 truncate max-w-[160px]">
                                      Cnee: {booking.consigneeCompany}
                                    </div>
                                  )}
                              </td>
                              <td className="p-1.5 border-r border-slate-200 font-mono">
                                <div className="font-bold text-sky-900">
                                  {booking.bookingNumber}
                                </div>
                                {booking.blNo && (
                                  <div className="text-[8.5px] text-slate-600">
                                    B/L: {booking.blNo}
                                  </div>
                                )}
                                {booking.shipmentNo && (
                                  <div className="text-[8.5px] text-slate-500">
                                    SHP: {booking.shipmentNo}
                                  </div>
                                )}
                              </td>
                              <td className="p-1.5 border-r border-slate-200">
                                <div className="font-semibold text-slate-900 truncate max-w-[130px]">
                                  {booking.shippingCompany || '—'}
                                </div>
                                <div className="text-[8.5px] font-mono text-slate-600 truncate max-w-[130px]">
                                  {booking.vessel || '—'}
                                  {booking.voyage ? ` / ${booking.voyage}` : ''}
                                </div>
                              </td>
                              <td className="p-1.5 border-r border-slate-200">
                                <div className="font-semibold text-slate-900">
                                  {booking.pol || booking.por || '—'} →{' '}
                                  <span className="text-sky-900">{dest}</span>
                                </div>
                                {booking.containerNumbers && (
                                  <div className="text-[8.5px] font-mono text-slate-500 truncate max-w-[135px]">
                                    {booking.containerNumbers}
                                  </div>
                                )}
                              </td>
                              <td className="p-1.5 font-mono">
                                <div className="text-slate-700 font-semibold tabular-nums">
                                  ETD: {booking.etd || '—'}
                                </div>
                                <div className="text-[8.5px] text-slate-500 truncate max-w-[75px]">
                                  {formatContainerSummary(booking).split('[')[0].trim()}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
