import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FreightInvoice,
  Quotation,
  CompanyProfile,
  BookingConfirmation,
} from '../types';
import {
  addDaysToLocalYmd,
  computeCustomerInvoiceFinance,
  computeInvoiceProfitLoss,
  formatInvoiceAmount,
  getLocalTodayYmd,
  roundUsd,
} from '../utils/interconnection';
import { downloadPaginatedBlocksAsPdf, printElement } from '../utils/pdfExport';
import { CompanyLogo } from './CompanyLogo';
import { JapaneseSeal } from './JapaneseSeal';
import {
  X,
  Download,
  Printer,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  FileText,
  Calendar,
  Clock,
  Check,
  ShieldAlert,
} from 'lucide-react';

export interface TeamFinanceReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoices: FreightInvoice[];
  filteredInvoices?: FreightInvoice[];
  isFilteredViewActive?: boolean;
  bookings?: BookingConfirmation[];
  quotations?: Quotation[];
  company: CompanyProfile;
  preparedByName?: string;
}

type DateScope = 'ALL' | 'CURRENT_FILTER' | 'THIS_MONTH' | 'LAST_30_DAYS' | 'CUSTOM';

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export const TeamFinanceReportModal: React.FC<TeamFinanceReportModalProps> = ({
  isOpen,
  onClose,
  invoices,
  filteredInvoices,
  isFilteredViewActive = false,
  quotations = [],
  company,
  preparedByName = 'Management / Admin',
}) => {
  const [scope, setScope] = useState<DateScope>(
    isFilteredViewActive && filteredInvoices && filteredInvoices.length > 0
      ? 'CURRENT_FILTER'
      : 'ALL'
  );
  const [fromDate, setFromDate] = useState<string>(() => {
    const today = getLocalTodayYmd();
    return `${today.slice(0, 7)}-01`;
  });
  const [toDate, setToDate] = useState<string>(() => getLocalTodayYmd());
  const [teamNote, setTeamNote] = useState<string>('');

  // Report Sections Toggle
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeOverdue, setIncludeOverdue] = useState(true);
  const [includeReceived, setIncludeReceived] = useState(true);
  const [includeShipmentPL, setIncludeShipmentPL] = useState(true);
  const [includeUpcomingAndChecklist, setIncludeUpcomingAndChecklist] = useState(true);

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const reportContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (isFilteredViewActive && filteredInvoices && filteredInvoices.length > 0) {
      setScope('CURRENT_FILTER');
    } else {
      setScope('ALL');
    }
    setDownloadSuccess(false);
  }, [isOpen, isFilteredViewActive, filteredInvoices]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const scopedInvoices = useMemo(() => {
    if (scope === 'CURRENT_FILTER' && filteredInvoices) {
      return filteredInvoices;
    }
    if (scope === 'THIS_MONTH') {
      const prefix = getLocalTodayYmd().slice(0, 7);
      return invoices.filter((inv) => (inv.date || '').startsWith(prefix));
    }
    if (scope === 'LAST_30_DAYS') {
      const cutoff = addDaysToLocalYmd(-30);
      return invoices.filter((inv) => (inv.date || '') >= cutoff);
    }
    if (scope === 'CUSTOM') {
      return invoices.filter((inv) => {
        const d = inv.date || '';
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
        return true;
      });
    }
    return invoices;
  }, [scope, invoices, filteredInvoices, fromDate, toDate]);

  const analytics = useMemo(() => {
    const rows = scopedInvoices.map((inv) => {
      const fin = computeCustomerInvoiceFinance(inv);
      const pl = computeInvoiceProfitLoss(inv);
      return { invoice: inv, finance: fin, pl };
    });

    let totalSellingJpy = 0;
    let costedSellingJpy = 0;
    let totalActualCostJpy = 0;
    let totalProfitJpy = 0;
    let totalLossJpy = 0;
    let profitCount = 0;
    let lossCount = 0;
    let costedCount = 0;

    let totalReceivedJpy = 0;
    let totalOutstandingJpy = 0;
    let totalExcessJpy = 0;
    let overdueBalanceJpy = 0;
    let approachingBalanceJpy = 0;
    let upcomingSafeBalanceJpy = 0;

    let usdInvoiceCount = 0;
    let totalSellingUsd = 0;
    let costedSellingUsd = 0;
    let totalActualCostUsd = 0;
    let totalProfitUsd = 0;
    let totalLossUsd = 0;
    let totalReceivedUsd = 0;
    let totalOutstandingUsd = 0;
    let totalExcessUsd = 0;
    let overdueBalanceUsd = 0;
    let approachingBalanceUsd = 0;
    let upcomingSafeBalanceUsd = 0;

    rows.forEach(({ finance, pl }) => {
      if (pl.isUsdInvoice) {
        usdInvoiceCount += 1;
        totalSellingUsd += pl.sellingUsd;
        if (pl.hasCostEntered) {
          costedSellingUsd += pl.sellingUsd;
          totalActualCostUsd += pl.actualCostUsd;
          if (pl.netProfitLossUsd >= 0) {
            totalProfitUsd += pl.netProfitLossUsd;
            profitCount += 1;
          } else {
            totalLossUsd += Math.abs(pl.netProfitLossUsd);
            lossCount += 1;
          }
        }
      } else {
        totalSellingJpy += pl.sellingJpy;
        if (pl.hasCostEntered) {
          costedSellingJpy += pl.sellingJpy;
          totalActualCostJpy += pl.actualCostJpy;
          if (pl.netProfitLossJpy >= 0) {
            totalProfitJpy += pl.netProfitLossJpy;
            profitCount += 1;
          } else {
            totalLossJpy += Math.abs(pl.netProfitLossJpy);
            lossCount += 1;
          }
        }
      }
      if (pl.hasCostEntered) costedCount += 1;

      if (finance.isUsdInvoice) {
        totalReceivedUsd += finance.receivedUsd;
        totalOutstandingUsd += finance.outstandingUsd;
        totalExcessUsd += finance.excessUsd;
      } else {
        totalReceivedJpy += finance.receivedJpy;
        totalOutstandingJpy += finance.outstandingJpy;
        totalExcessJpy += finance.excessJpy;
      }

      if (finance.outstandingAmount > 0) {
        if (finance.deadlineInfo.isOverdue || finance.displayStatus === 'Overdue') {
          if (finance.isUsdInvoice) overdueBalanceUsd += finance.outstandingUsd;
          else overdueBalanceJpy += finance.outstandingJpy;
        } else if (finance.deadlineInfo.isApproaching) {
          if (finance.isUsdInvoice) approachingBalanceUsd += finance.outstandingUsd;
          else approachingBalanceJpy += finance.outstandingJpy;
        } else {
          if (finance.isUsdInvoice) upcomingSafeBalanceUsd += finance.outstandingUsd;
          else upcomingSafeBalanceJpy += finance.outstandingJpy;
        }
      }
    });

    const netProfitLossJpy = costedSellingJpy - totalActualCostJpy;
    const netProfitLossUsd = roundUsd(costedSellingUsd - totalActualCostUsd);
    const netMarginPct =
      costedSellingJpy > 0
        ? Math.round((netProfitLossJpy / costedSellingJpy) * 1000) / 10
        : totalActualCostJpy > 0
        ? -100
        : costedSellingUsd > 0
        ? Math.round((netProfitLossUsd / costedSellingUsd) * 1000) / 10
        : totalActualCostUsd > 0
        ? -100
        : 0;
    const collectionRatePct =
      totalSellingJpy > 0
        ? Math.min(100, Math.round((totalReceivedJpy / totalSellingJpy) * 1000) / 10)
        : totalSellingUsd > 0
        ? Math.min(100, Math.round((totalReceivedUsd / totalSellingUsd) * 1000) / 10)
        : 0;

    // 1. Overdue & Urgent Approaching Due List (strictly Overdue first, then Approaching <= 5 days)
    const overdueOnlyRows = rows
      .filter(
        ({ finance }) =>
          finance.outstandingAmount > 0 &&
          (finance.deadlineInfo.isOverdue || finance.displayStatus === 'Overdue')
      )
      .sort(
        (a, b) =>
          (a.finance.deadlineInfo.diffDays ?? 0) - (b.finance.deadlineInfo.diffDays ?? 0)
      );

    const approachingDueRows = rows
      .filter(
        ({ finance }) =>
          finance.outstandingAmount > 0 &&
          !finance.deadlineInfo.isOverdue &&
          finance.displayStatus !== 'Overdue' &&
          finance.deadlineInfo.isApproaching
      )
      .sort(
        (a, b) =>
          (a.finance.deadlineInfo.diffDays ?? 999) - (b.finance.deadlineInfo.diffDays ?? 999)
      );

    const urgentReceivableRows = [...overdueOnlyRows, ...approachingDueRows];

    // 2. Received Payments Detail (Paid in full or partially paid)
    const receivedRows = rows
      .filter(({ finance }) => finance.receivedAmount > 0)
      .sort((a, b) => {
        const aDate = a.invoice.lastPaymentDate || a.invoice.date || '';
        const bDate = b.invoice.lastPaymentDate || b.invoice.date || '';
        return bDate.localeCompare(aDate);
      });

    // 3. Upcoming Safe Receivables (Not overdue & not due within 5 days)
    const upcomingSafeRows = rows
      .filter(
        ({ finance }) =>
          finance.outstandingAmount > 0 &&
          !finance.deadlineInfo.isOverdue &&
          finance.displayStatus !== 'Overdue' &&
          !finance.deadlineInfo.isApproaching
      )
      .sort((a, b) =>
        (a.invoice.paymentDueDate || '9999-12-31').localeCompare(
          b.invoice.paymentDueDate || '9999-12-31'
        )
      );

    // 4. Cost Missing & Loss Alerts (things team must fix)
    const missingCostRows = rows.filter(({ pl }) => !pl.hasCostEntered);
    const lossMakingRows = rows.filter(({ pl }) => pl.isLoss);
    const missingDueDateRows = rows.filter(
      ({ invoice, finance }) =>
        finance.outstandingAmount > 0 && !(invoice.paymentDueDate || '').trim()
    );

    const excludedQuotesCount = quotations.length;

    return {
      rows,
      totalSellingJpy,
      totalActualCostJpy,
      totalProfitJpy,
      totalLossJpy,
      netProfitLossJpy,
      usdInvoiceCount,
      totalSellingUsd: roundUsd(totalSellingUsd),
      totalActualCostUsd: roundUsd(totalActualCostUsd),
      totalProfitUsd: roundUsd(totalProfitUsd),
      totalLossUsd: roundUsd(totalLossUsd),
      netProfitLossUsd,
      netMarginPct,
      profitCount,
      lossCount,
      costedCount,
      totalReceivedJpy,
      totalReceivedUsd: roundUsd(totalReceivedUsd),
      totalExcessJpy,
      totalExcessUsd: roundUsd(totalExcessUsd),
      collectionRatePct,
      totalOutstandingJpy,
      totalOutstandingUsd: roundUsd(totalOutstandingUsd),
      overdueBalanceJpy,
      overdueBalanceUsd: roundUsd(overdueBalanceUsd),
      approachingBalanceJpy,
      approachingBalanceUsd: roundUsd(approachingBalanceUsd),
      upcomingSafeBalanceJpy,
      upcomingSafeBalanceUsd: roundUsd(upcomingSafeBalanceUsd),
      overdueOnlyRows,
      approachingDueRows,
      urgentReceivableRows,
      receivedRows,
      upcomingSafeRows,
      missingCostRows,
      lossMakingRows,
      missingDueDateRows,
      excludedQuotesCount,
    };
  }, [scopedInvoices, quotations]);

  if (!isOpen) return null;

  const scopeLabel =
    scope === 'ALL'
      ? `All Shipments (${scopedInvoices.length})`
      : scope === 'CURRENT_FILTER'
      ? `Filtered Selection (${scopedInvoices.length})`
      : scope === 'THIS_MONTH'
      ? `Current Month (${getLocalTodayYmd().slice(0, 7)})`
      : scope === 'LAST_30_DAYS'
      ? 'Last 30 Days'
      : `Custom Range (${fromDate || 'Start'} to ${toDate || 'Today'})`;

  const urgentChunks = chunkArray(analytics.urgentReceivableRows, 11);
  const receivedChunks = chunkArray(analytics.receivedRows, 11);
  const shipmentChunks = chunkArray(analytics.rows, 12);
  const upcomingChunks = chunkArray(analytics.upcomingSafeRows, 10);

  const handleDownloadPdf = async () => {
    if (!reportContainerRef.current) return;
    try {
      setIsDownloading(true);
      await new Promise((r) => setTimeout(r, 80));
      const todayStamp = getLocalTodayYmd();
      await downloadPaginatedBlocksAsPdf({
        container: reportContainerRef.current,
        filename: `Team_ProfitLoss_Payments_Report_${todayStamp}.pdf`,
        footerLabel: `${company.companyNameEn || 'YOKOHAMA TRADING & LOGISTICS'} · INTERNAL TEAM BRIEFING`,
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
        {/* Top Modal Action Bar (Not Printed) */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 print:hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  Team Briefing Report
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Selling, Actual Shipping Cost, P&amp;L, Overdue &amp; Received Payments PDF
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Clean multi-page A4 executive report designed for sharing status &amp; payment follow-ups with your team.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Close report"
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
                  <span>Download PDF</span>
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
              aria-label="Close report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Report Configuration Controls (Not Printed) */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 space-y-2.5 text-xs shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <Calendar className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span className="font-bold text-slate-700">Period / Scope:</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as DateScope)}
                className="flex-1 sm:flex-none bg-white border border-slate-300 rounded-md px-2.5 py-2 sm:py-1 text-base sm:text-xs font-semibold text-slate-800"
              >
                {isFilteredViewActive && filteredInvoices && filteredInvoices.length > 0 && (
                  <option value="CURRENT_FILTER">
                    Current Filtered / Selected ({filteredInvoices.length})
                  </option>
                )}
                <option value="ALL">All Invoices ({invoices.length})</option>
                <option value="THIS_MONTH">This Month</option>
                <option value="LAST_30_DAYS">Last 30 Days</option>
                <option value="CUSTOM">Custom Date Range</option>
              </select>
            </div>

            {scope === 'CUSTOM' && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="flex-1 sm:flex-none bg-white border border-slate-300 rounded px-2 py-1.5 sm:py-1 text-base sm:text-xs font-mono"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="flex-1 sm:flex-none bg-white border border-slate-300 rounded px-2 py-1.5 sm:py-1 text-base sm:text-xs font-mono"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
              <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeSummary}
                  onChange={(e) => setIncludeSummary(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                KPI Summary
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={includeOverdue}
                  onChange={(e) => setIncludeOverdue(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                Overdue ({analytics.overdueOnlyRows.length})
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-emerald-700">
                <input
                  type="checkbox"
                  checked={includeReceived}
                  onChange={(e) => setIncludeReceived(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Received ({analytics.receivedRows.length})
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeShipmentPL}
                  onChange={(e) => setIncludeShipmentPL(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                Shipment P&amp;L ({analytics.rows.length})
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer font-semibold text-amber-800">
                <input
                  type="checkbox"
                  checked={includeUpcomingAndChecklist}
                  onChange={(e) => setIncludeUpcomingAndChecklist(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
                Upcoming &amp; Checklist
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
            <span className="font-bold text-slate-600 shrink-0">Team Note (Optional):</span>
            <input
              type="text"
              value={teamNote}
              onChange={(e) => setTeamNote(e.target.value)}
              placeholder="e.g. Priority: Follow up overdue customers today and update pending shipping line bills before Friday."
              className="flex-1 bg-white border border-slate-300 rounded-md px-2.5 py-2 sm:py-1 text-base sm:text-xs text-slate-800"
            />
          </div>
        </div>

        {/* Scrollable Preview Sheet (794px A4 width) */}
        <div className="flex-1 overflow-y-auto overflow-x-auto p-3 sm:p-6 bg-slate-200/70 print:p-0 print:bg-white print:overflow-visible">
          <div
            ref={reportContainerRef}
            className="mx-auto w-[794px] max-w-[794px] bg-white shadow-xl border border-slate-300 p-5 space-y-4 print:shadow-none print:border-none print:p-0"
            style={{ boxSizing: 'border-box' }}
          >
            {/* BLOCK 1: CORPORATE HEADER & REPORT METADATA */}
            <div data-pdf-block="header" className="bg-white pb-2">
              <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-800">
                <div className="flex items-center gap-3">
                  <CompanyLogo
                    customLogoUrl={company.customLogoUrl}
                    size="document"
                    className="max-h-[60px]"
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
                    <div className="inline-block px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[9.5px] font-bold uppercase tracking-wider">
                      Internal Management &amp; Team Briefing
                    </div>
                    <div className="font-mono font-semibold text-slate-800 pt-0.5">
                      Date: {getLocalTodayYmd()}
                    </div>
                    <div>Scope: <strong className="text-slate-900">{scopeLabel}</strong></div>
                    <div>Prepared By: <strong className="text-slate-900">{preparedByName}</strong></div>
                  </div>
                  <JapaneseSeal text="社内管理報告" size="sm" />
                </div>
              </div>

              <div className="mt-2.5 bg-slate-900 text-white px-4 py-2 rounded flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold tracking-wide uppercase">
                    PROFIT &amp; LOSS, OVERDUE &amp; RECEIVED PAYMENT BRIEFING REPORT
                  </div>
                  <div className="text-[10.5px] text-slate-300">
                    Selling Price vs. Actual Shipment Cost · Customer Collections · Overdue Follow-ups · Action Items
                  </div>
                </div>
                <div className="text-right font-mono text-[10.5px] text-amber-300 font-bold">
                  {scopedInvoices.length} SHIPMENTS
                </div>
              </div>

              {teamNote.trim() && (
                <div className="mt-2.5 bg-amber-50 border-l-4 border-amber-500 px-3 py-2 text-xs text-slate-800">
                  <strong className="text-amber-900 uppercase text-[10px] tracking-wider block">
                    Manager&apos;s Note to Team:
                  </strong>
                  <span className="font-medium">{teamNote.trim()}</span>
                </div>
              )}
            </div>

            {/* BLOCK 2: EXECUTIVE FINANCIAL & CASHFLOW SUMMARY */}
            {includeSummary && (
              <div data-pdf-block="summary" className="bg-white space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1 flex items-center justify-between">
                  <span>1. Executive Financial &amp; Payment Snapshot (Overall Summary)</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    Currency: {analytics.usdInvoiceCount > 0 ? 'JPY (¥) & USD ($)' : 'JPY (¥)'} · Provisional quotations excluded
                  </span>
                </div>

                {/* Row 1: Selling, Actual Cost, Profit/Loss Breakdown, Net P&L */}
                <div className="grid grid-cols-4 gap-2.5">
                  <div className="border border-sky-300 bg-sky-50/70 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-bold uppercase text-sky-900">
                      Total Selling Amount
                    </div>
                    <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      ¥{analytics.totalSellingJpy.toLocaleString()}
                    </div>
                    {analytics.usdInvoiceCount > 0 && (
                      <div className="text-[10.5px] font-mono font-bold text-sky-800 tabular-nums">
                        + {formatInvoiceAmount(analytics.totalSellingUsd, 'USD')} USD
                      </div>
                    )}
                    <div className="text-[9.5px] text-slate-600 mt-0.5">
                      {scopedInvoices.length} confirmed invoice(s)
                    </div>
                  </div>

                  <div className="border border-amber-300 bg-amber-50/70 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-bold uppercase text-amber-900">
                      Actual Shipping Line Cost
                    </div>
                    <div className="text-base font-mono font-extrabold text-amber-950 mt-0.5 tabular-nums">
                      ¥{analytics.totalActualCostJpy.toLocaleString()}
                    </div>
                    {analytics.usdInvoiceCount > 0 && (
                      <div className="text-[10.5px] font-mono font-bold text-amber-900 tabular-nums">
                        + {formatInvoiceAmount(analytics.totalActualCostUsd, 'USD')} USD
                      </div>
                    )}
                    <div className="text-[9.5px] text-slate-600 mt-0.5">
                      {analytics.costedCount}/{scopedInvoices.length} costed ({analytics.missingCostRows.length} pending)
                    </div>
                  </div>

                  <div className="border border-slate-300 bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-bold uppercase text-slate-700">
                      Profit vs Loss Split
                    </div>
                    <div className="text-xs font-mono font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                      +¥{analytics.totalProfitJpy.toLocaleString()}
                      {analytics.usdInvoiceCount > 0 && ` / +${formatInvoiceAmount(analytics.totalProfitUsd, 'USD')}`}{' '}
                      <span className="text-[9.5px] font-sans text-slate-500">
                        ({analytics.profitCount})
                      </span>
                    </div>
                    <div className="text-xs font-mono font-extrabold text-rose-700 tabular-nums">
                      -¥{analytics.totalLossJpy.toLocaleString()}
                      {analytics.totalLossUsd > 0 && ` / -${formatInvoiceAmount(analytics.totalLossUsd, 'USD')}`}{' '}
                      <span className="text-[9.5px] font-sans text-slate-500">
                        ({analytics.lossCount} loss)
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const hasHeadlineLoss =
                      analytics.netProfitLossJpy < 0 ||
                      (analytics.netProfitLossJpy === 0 &&
                        analytics.totalActualCostJpy === 0 &&
                        analytics.netProfitLossUsd < 0);
                    return (
                      <div
                        className={`border-2 rounded-lg p-2.5 ${
                          !hasHeadlineLoss
                            ? 'border-emerald-500 bg-emerald-50/80'
                            : 'border-rose-500 bg-rose-50'
                        }`}
                      >
                        <div
                          className={`text-[9.5px] font-extrabold uppercase flex items-center justify-between ${
                            !hasHeadlineLoss ? 'text-emerald-900' : 'text-rose-900'
                          }`}
                        >
                          <span>Net {!hasHeadlineLoss ? 'Profit' : 'Loss'}</span>
                          {!hasHeadlineLoss ? (
                            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5 text-rose-700" />
                          )}
                        </div>
                        <div
                          className={`text-base font-mono font-extrabold mt-0.5 tabular-nums ${
                            analytics.netProfitLossJpy >= 0 ? 'text-emerald-800' : 'text-rose-700'
                          }`}
                        >
                          {analytics.netProfitLossJpy >= 0 ? '+' : '-'}¥
                          {Math.abs(analytics.netProfitLossJpy).toLocaleString()}
                        </div>
                        {analytics.usdInvoiceCount > 0 && (
                          <div
                            className={`text-[10.5px] font-mono font-extrabold tabular-nums ${
                              analytics.netProfitLossUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            USD: {analytics.netProfitLossUsd >= 0 ? '+' : '-'}
                            {formatInvoiceAmount(Math.abs(analytics.netProfitLossUsd), 'USD')}
                          </div>
                        )}
                        <div className="text-[9.5px] font-bold text-slate-700 mt-0.5">
                          Net Margin: {analytics.netMarginPct}% ({analytics.costedCount} costed)
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Row 2: Payment Collection, Overdue, Approaching & SL Outflow */}
                <div className="grid grid-cols-4 gap-2.5">
                  <div className="border-2 border-emerald-400 bg-emerald-50/60 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-extrabold uppercase text-emerald-900">
                      Received Payments (In)
                    </div>
                    <div className="text-base font-mono font-extrabold text-emerald-800 mt-0.5 tabular-nums">
                      ¥{analytics.totalReceivedJpy.toLocaleString()}
                    </div>
                    {analytics.usdInvoiceCount > 0 && (
                      <div className="text-[10.5px] font-mono font-bold text-emerald-800 tabular-nums">
                        + {formatInvoiceAmount(analytics.totalReceivedUsd, 'USD')} USD
                      </div>
                    )}
                    <div className="text-[9.5px] font-semibold text-emerald-800 mt-0.5">
                      {analytics.receivedRows.length} paid/partial · {analytics.collectionRatePct}% collected
                    </div>
                    {(analytics.totalExcessJpy > 0 || analytics.totalExcessUsd > 0) && (
                      <div className="text-[9px] font-mono font-bold text-teal-800 mt-0.5">
                        Excess Credit: +¥{analytics.totalExcessJpy.toLocaleString()}
                        {analytics.totalExcessUsd > 0 && ` + ${formatInvoiceAmount(analytics.totalExcessUsd, 'USD')}`}
                      </div>
                    )}
                  </div>

                  <div
                    className={`border-2 rounded-lg p-2.5 ${
                      analytics.overdueBalanceJpy > 0 || analytics.overdueBalanceUsd > 0
                        ? 'border-rose-500 bg-rose-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="text-[9.5px] font-extrabold uppercase text-rose-900">
                      Overdue Payment (Urgent)
                    </div>
                    <div className="text-base font-mono font-extrabold text-rose-700 mt-0.5 tabular-nums">
                      ¥{analytics.overdueBalanceJpy.toLocaleString()}
                    </div>
                    {analytics.overdueBalanceUsd > 0 && (
                      <div className="text-[10.5px] font-mono font-bold text-rose-700 tabular-nums">
                        + {formatInvoiceAmount(analytics.overdueBalanceUsd, 'USD')} USD
                      </div>
                    )}
                    <div className="text-[9.5px] font-semibold text-rose-800 mt-0.5">
                      {analytics.overdueOnlyRows.length} overdue invoice(s)
                    </div>
                  </div>

                  <div className="border border-amber-300 bg-amber-50/50 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-bold uppercase text-amber-900">
                      Due Soon / Pending Recv.
                    </div>
                    <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      ¥{(analytics.approachingBalanceJpy + analytics.upcomingSafeBalanceJpy).toLocaleString()}
                    </div>
                    {analytics.approachingBalanceUsd + analytics.upcomingSafeBalanceUsd > 0 && (
                      <div className="text-[10.5px] font-mono font-bold text-amber-900 tabular-nums">
                        + {formatInvoiceAmount(roundUsd(analytics.approachingBalanceUsd + analytics.upcomingSafeBalanceUsd), 'USD')} USD
                      </div>
                    )}
                    <div className="text-[9.5px] text-amber-900 mt-0.5">
                      Due ≤5d: ¥{analytics.approachingBalanceJpy.toLocaleString()} ({analytics.approachingDueRows.length})
                    </div>
                  </div>

                  <div className="border border-slate-300 bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[9.5px] font-bold uppercase text-slate-700">
                      Costing Audit Status
                    </div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      Costed: {analytics.costedCount} / {scopedInvoices.length}
                    </div>
                    <div className="text-xs font-mono font-extrabold text-amber-800 tabular-nums">
                      Pending: {analytics.missingCostRows.length} inv
                    </div>
                    <div className="text-[9.5px] text-slate-500 mt-0.5">
                      Loss Shipments: {analytics.lossCount}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* BLOCK 3: OVERDUE & URGENT CUSTOMER PAYMENTS IN DETAIL */}
            {includeOverdue && (
              <>
                {analytics.urgentReceivableRows.length === 0 ? (
                  <div
                    data-pdf-block="overdue-empty"
                    className="border border-emerald-300 bg-emerald-50/60 rounded-lg p-3 flex items-center gap-2.5 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <strong>2. Overdue &amp; Urgent Customer Payments:</strong> Zero overdue or approaching-due invoices in this period. All customer receivables are current.
                    </div>
                  </div>
                ) : (
                  urgentChunks.map((chunk, chunkIdx) => {
                    const isFirst = chunkIdx === 0;
                    const isLast = chunkIdx === urgentChunks.length - 1;
                    return (
                      <div key={`urg-${chunkIdx}`} data-pdf-block={`overdue-${chunkIdx}`} className="bg-white">
                        {isFirst && (
                          <div className="bg-rose-700 text-white px-3 py-1.5 rounded-t flex items-center justify-between">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                              <span>
                                2. OVERDUE &amp; URGENT CUSTOMER PAYMENTS — PRIORITY TEAM FOLLOW-UP
                              </span>
                            </div>
                            <span className="font-mono text-[10.5px] font-bold">
                              Overdue: ¥{analytics.overdueBalanceJpy.toLocaleString()} · Due ≤5d: ¥
                              {analytics.approachingBalanceJpy.toLocaleString()}
                            </span>
                          </div>
                        )}
                        <table className="w-full text-[10px] border-collapse border border-rose-300">
                          <thead>
                            <tr className="bg-rose-50 text-rose-950 font-bold border-b border-rose-300">
                              <th className="p-1.5 border-r border-rose-200 text-left w-[14%]">Invoice #</th>
                              <th className="p-1.5 border-r border-rose-200 text-left w-[22%]">Customer</th>
                              <th className="p-1.5 border-r border-rose-200 text-left w-[18%]">Booking / B/L &amp; Route</th>
                              <th className="p-1.5 border-r border-rose-200 text-left w-[15%]">Due Date &amp; Delay</th>
                              <th className="p-1.5 border-r border-rose-200 text-right w-[10%]">Invoiced</th>
                              <th className="p-1.5 border-r border-rose-200 text-right w-[10%]">Received</th>
                              <th className="p-1.5 text-right w-[11%]">Balance Due</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chunk.map(({ invoice, finance }, idx) => {
                              const isOverdue =
                                finance.deadlineInfo.isOverdue || finance.displayStatus === 'Overdue';
                              return (
                                <tr
                                  key={invoice.id}
                                  className={`border-b border-rose-100 ${
                                    idx % 2 === 1 ? 'bg-rose-50/30' : 'bg-white'
                                  }`}
                                >
                                  <td className="p-1.5 border-r border-rose-100 font-mono">
                                    <div className="font-bold text-slate-900">{invoice.invoiceNo}</div>
                                    <div className="text-[9px] text-slate-500">Inv: {invoice.date}</div>
                                  </td>
                                  <td className="p-1.5 border-r border-rose-100">
                                    <div className="font-bold text-slate-900">{invoice.customerName}</div>
                                    <div className="text-[9px] text-slate-500 truncate max-w-[160px]">
                                      {invoice.customerAddress}
                                    </div>
                                  </td>
                                  <td className="p-1.5 border-r border-rose-100 font-mono">
                                    <div className="font-semibold text-slate-800">
                                      BK: {invoice.bookingNo || 'Manual'}
                                    </div>
                                    <div className="text-[9px] text-slate-500">
                                      {invoice.portFrom} → {invoice.portTo}
                                    </div>
                                  </td>
                                  <td className="p-1.5 border-r border-rose-100">
                                    <div className="font-mono font-bold text-rose-800">
                                      {invoice.paymentDueDate || 'Not Set'}
                                    </div>
                                    <span
                                      className={`inline-block px-1.5 py-0.2 rounded text-[8.5px] font-extrabold uppercase mt-0.5 ${
                                        isOverdue
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-amber-200 text-amber-950'
                                      }`}
                                    >
                                      {finance.deadlineInfo.badgeLabel}
                                    </span>
                                  </td>
                                  <td className="p-1.5 border-r border-rose-100 text-right font-mono tabular-nums">
                                    {formatInvoiceAmount(finance.totalAmount, finance.currency)}
                                  </td>
                                  <td className="p-1.5 border-r border-rose-100 text-right font-mono text-emerald-700 tabular-nums">
                                    {formatInvoiceAmount(finance.receivedAmount, finance.currency)}
                                  </td>
                                  <td className="p-1.5 text-right font-mono font-extrabold text-rose-700 tabular-nums">
                                    {formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                                  </td>
                                </tr>
                              );
                            })}
                            {isLast && (
                              <tr className="bg-rose-100/80 font-extrabold text-rose-950 border-t-2 border-rose-400">
                                <td colSpan={4} className="p-1.5 text-right uppercase text-[9.5px]">
                                  Total Overdue + Approaching Due Receivables ({analytics.urgentReceivableRows.length} invoices):
                                </td>
                                <td className="p-1.5 text-right font-mono tabular-nums">
                                  ¥
                                  {analytics.urgentReceivableRows
                                    .reduce((s, r) => s + r.finance.totalJpy, 0)
                                    .toLocaleString()}
                                  {analytics.urgentReceivableRows.some((r) => r.finance.isUsdInvoice) && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(roundUsd(analytics.urgentReceivableRows.reduce((s, r) => s + r.finance.totalUsd, 0)), 'USD')}
                                    </div>
                                  )}
                                </td>
                                <td className="p-1.5 text-right font-mono text-emerald-800 tabular-nums">
                                  ¥
                                  {analytics.urgentReceivableRows
                                    .reduce((s, r) => s + r.finance.receivedJpy, 0)
                                    .toLocaleString()}
                                  {analytics.urgentReceivableRows.some((r) => r.finance.isUsdInvoice) && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(roundUsd(analytics.urgentReceivableRows.reduce((s, r) => s + r.finance.receivedUsd, 0)), 'USD')}
                                    </div>
                                  )}
                                </td>
                                <td className="p-1.5 text-right font-mono text-rose-800 tabular-nums">
                                  ¥
                                  {(
                                    analytics.overdueBalanceJpy + analytics.approachingBalanceJpy
                                  ).toLocaleString()}
                                  {(analytics.overdueBalanceUsd + analytics.approachingBalanceUsd) > 0 && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(roundUsd(analytics.overdueBalanceUsd + analytics.approachingBalanceUsd), 'USD')}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {/* BLOCK 4: RECEIVED PAYMENTS IN DETAIL */}
            {includeReceived && (
              <>
                {analytics.receivedRows.length === 0 ? (
                  <div
                    data-pdf-block="received-empty"
                    className="border border-slate-300 bg-slate-50 rounded-lg p-3 text-xs text-slate-700"
                  >
                    <strong>3. Received Customer Payments:</strong> No customer payments have been recorded for the selected period yet.
                  </div>
                ) : (
                  receivedChunks.map((chunk, chunkIdx) => {
                    const isFirst = chunkIdx === 0;
                    const isLast = chunkIdx === receivedChunks.length - 1;
                    return (
                      <div key={`rec-${chunkIdx}`} data-pdf-block={`received-${chunkIdx}`} className="bg-white">
                        {isFirst && (
                          <div className="bg-emerald-800 text-white px-3 py-1.5 rounded-t flex items-center justify-between">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                              <span>3. RECEIVED PAYMENTS DETAIL (CUSTOMER COLLECTIONS LOG)</span>
                            </div>
                            <span className="font-mono text-[10.5px] font-bold">
                              Total Received: ¥{analytics.totalReceivedJpy.toLocaleString()} (
                              {analytics.collectionRatePct}%)
                            </span>
                          </div>
                        )}
                        <table className="w-full text-[10px] border-collapse border border-emerald-300">
                          <thead>
                            <tr className="bg-emerald-50 text-emerald-950 font-bold border-b border-emerald-300">
                              <th className="p-1.5 border-r border-emerald-200 text-left w-[14%]">Invoice #</th>
                              <th className="p-1.5 border-r border-emerald-200 text-left w-[20%]">Customer</th>
                              <th className="p-1.5 border-r border-emerald-200 text-left w-[17%]">Booking / Route</th>
                              <th className="p-1.5 border-r border-emerald-200 text-left w-[19%]">Payment Date &amp; Method / Ref</th>
                              <th className="p-1.5 border-r border-emerald-200 text-right w-[10%]">Invoiced</th>
                              <th className="p-1.5 border-r border-emerald-200 text-right w-[10%]">Received</th>
                              <th className="p-1.5 text-right w-[10%]">Balance / Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chunk.map(({ invoice, finance }, idx) => {
                              const txList = invoice.paymentHistory || [];
                              return (
                                <tr
                                  key={invoice.id}
                                  className={`border-b border-emerald-100 ${
                                    idx % 2 === 1 ? 'bg-emerald-50/25' : 'bg-white'
                                  }`}
                                >
                                  <td className="p-1.5 border-r border-emerald-100 font-mono">
                                    <div className="font-bold text-slate-900">{invoice.invoiceNo}</div>
                                    <div className="text-[9px] text-slate-500">Inv: {invoice.date}</div>
                                  </td>
                                  <td className="p-1.5 border-r border-emerald-100 font-semibold text-slate-900">
                                    {invoice.customerName}
                                  </td>
                                  <td className="p-1.5 border-r border-emerald-100 font-mono">
                                    <div>{invoice.bookingNo || 'Manual'}</div>
                                    <div className="text-[9px] text-slate-500">
                                      {invoice.portFrom} → {invoice.portTo}
                                    </div>
                                  </td>
                                  <td className="p-1.5 border-r border-emerald-100">
                                    {txList.length > 0 ? (
                                      <div className="space-y-0.5">
                                        {txList.map((tx) => {
                                          const isUsdTx = typeof tx.amountUsd === 'number' && tx.amountUsd !== 0;
                                          const rawAmt = isUsdTx ? tx.amountUsd || 0 : tx.amountJpy;
                                          const isNegative = rawAmt < 0 || tx.kind === 'REFUND';
                                          return (
                                            <div key={tx.id} className="text-[9px] leading-tight">
                                              <strong className="font-mono text-slate-800">{tx.date}</strong>:{' '}
                                              <span
                                                className={`font-mono font-bold ${
                                                  isNegative ? 'text-amber-800' : 'text-emerald-800'
                                                }`}
                                              >
                                                {rawAmt < 0 ? '-' : ''}
                                                {isUsdTx
                                                  ? formatInvoiceAmount(Math.abs(rawAmt), 'USD')
                                                  : `¥${Math.abs(rawAmt).toLocaleString()}`}
                                              </span>{' '}
                                              <span className="text-slate-500">
                                                {tx.method || ''}
                                                {tx.reference ? ` (${tx.reference})` : ''}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <div className="text-[9.5px] text-slate-700 font-mono">
                                        {invoice.lastPaymentDate || invoice.updatedAt?.slice(0, 10) || 'Recorded'}
                                        <div className="text-[8.5px] font-sans text-slate-500">
                                          Marked {finance.displayStatus}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                  <td className="p-1.5 border-r border-emerald-100 text-right font-mono tabular-nums">
                                    {formatInvoiceAmount(finance.totalAmount, finance.currency)}
                                  </td>
                                  <td className="p-1.5 border-r border-emerald-100 text-right font-mono font-extrabold text-emerald-700 tabular-nums">
                                    {formatInvoiceAmount(finance.receivedAmount, finance.currency)}
                                  </td>
                                  <td className="p-1.5 text-right">
                                    {finance.hasExcessCredit ? (
                                      <div className="font-mono font-bold text-teal-800 tabular-nums">
                                        +{formatInvoiceAmount(finance.excessAmount, finance.currency)} Credit
                                      </div>
                                    ) : (
                                      <div className="font-mono font-semibold text-slate-700 tabular-nums">
                                        {formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                                      </div>
                                    )}
                                    <span
                                      className={`inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold uppercase ${
                                        finance.hasExcessCredit
                                          ? 'bg-teal-100 text-teal-900'
                                          : finance.displayStatus === 'Paid'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-sky-100 text-sky-800'
                                      }`}
                                    >
                                      {finance.hasExcessCredit ? 'Paid + Credit' : finance.displayStatus}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                            {isLast && (
                              <tr className="bg-emerald-100/80 font-extrabold text-emerald-950 border-t-2 border-emerald-400">
                                <td colSpan={4} className="p-1.5 text-right uppercase text-[9.5px]">
                                  Total Received Payments ({analytics.receivedRows.length} invoices):
                                </td>
                                <td className="p-1.5 text-right font-mono tabular-nums">
                                  ¥
                                  {analytics.receivedRows
                                    .reduce((s, r) => s + r.finance.totalJpy, 0)
                                    .toLocaleString()}
                                  {analytics.receivedRows.some((r) => r.finance.isUsdInvoice) && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(roundUsd(analytics.receivedRows.reduce((s, r) => s + r.finance.totalUsd, 0)), 'USD')}
                                    </div>
                                  )}
                                </td>
                                <td className="p-1.5 text-right font-mono text-emerald-800 tabular-nums">
                                  ¥{analytics.totalReceivedJpy.toLocaleString()}
                                  {analytics.totalReceivedUsd > 0 && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(analytics.totalReceivedUsd, 'USD')}
                                    </div>
                                  )}
                                </td>
                                <td className="p-1.5 text-right font-mono text-rose-700 tabular-nums">
                                  ¥
                                  {analytics.receivedRows
                                    .reduce((s, r) => s + r.finance.outstandingJpy, 0)
                                    .toLocaleString()}
                                  {analytics.receivedRows.some((r) => r.finance.outstandingUsd > 0) && (
                                    <div className="text-[8.5px]">
                                      +{formatInvoiceAmount(roundUsd(analytics.receivedRows.reduce((s, r) => s + r.finance.outstandingUsd, 0)), 'USD')}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {/* BLOCK 5: SHIPMENT-WISE SELLING PRICE, ACTUAL SHIPPING LINE COST & NET PROFIT/LOSS */}
            {includeShipmentPL && (
              <>
                {shipmentChunks.length === 0 ? (
                  <div
                    data-pdf-block="pl-empty"
                    className="border border-slate-300 bg-slate-50 rounded-lg p-3 text-xs text-slate-700"
                  >
                    <strong>4. Shipment-Wise Selling Price, Actual Shipping Line Cost &amp; Net Profit/Loss:</strong> No freight invoices match the selected date range or filter.
                  </div>
                ) : (
                  shipmentChunks.map((chunk, chunkIdx) => {
                  const isFirst = chunkIdx === 0;
                  const isLast = chunkIdx === shipmentChunks.length - 1;
                  return (
                    <div key={`pl-${chunkIdx}`} data-pdf-block={`pl-${chunkIdx}`} className="bg-white">
                      {isFirst && (
                        <div className="bg-sky-900 text-white px-3 py-1.5 rounded-t flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                            <FileText className="w-3.5 h-3.5 text-sky-300" />
                            <span>
                              4. SHIPMENT-WISE SELLING PRICE, ACTUAL SHIPPING LINE COST &amp; NET PROFIT/LOSS
                            </span>
                          </div>
                          <span className="font-mono text-[10.5px] font-bold">
                            Net {analytics.netProfitLossJpy >= 0 ? 'Profit' : 'Loss'}:{' '}
                            {analytics.netProfitLossJpy >= 0 ? '+' : '-'}¥
                            {Math.abs(analytics.netProfitLossJpy).toLocaleString()} ({analytics.netMarginPct}%)
                          </span>
                        </div>
                      )}
                      <table className="w-full text-[9.5px] border-collapse border border-slate-300">
                        <thead>
                          <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                            <th className="p-1.5 border-r border-slate-300 text-left w-[14%]">Invoice #</th>
                            <th className="p-1.5 border-r border-slate-300 text-left w-[15%]">Booking / B/L</th>
                            <th className="p-1.5 border-r border-slate-300 text-left w-[24%]">Customer &amp; Route</th>
                            <th className="p-1.5 border-r border-slate-300 text-right w-[12%]">
                              Selling {analytics.usdInvoiceCount > 0 ? '(¥/$)' : '(¥)'}
                            </th>
                            <th className="p-1.5 border-r border-slate-300 text-right w-[13%]">
                              Actual Cost {analytics.usdInvoiceCount > 0 ? '(¥/$)' : '(¥)'}
                            </th>
                            <th className="p-1.5 border-r border-slate-300 text-right w-[13%]">Net P/L &amp; %</th>
                            <th className="p-1.5 text-center w-[9%]">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chunk.map(({ invoice, finance, pl }, idx) => (
                            <tr
                              key={invoice.id}
                              className={`border-b border-slate-200 ${
                                pl.isLoss
                                  ? 'bg-rose-50/50'
                                  : idx % 2 === 1
                                  ? 'bg-slate-50/50'
                                  : 'bg-white'
                              }`}
                            >
                              <td className="p-1.5 border-r border-slate-200 font-mono">
                                <div className="font-bold text-sky-900">{invoice.invoiceNo}</div>
                                <div className="text-[8.5px] text-slate-500">{invoice.date}</div>
                              </td>
                              <td className="p-1.5 border-r border-slate-200 font-mono">
                                <div className="font-semibold text-slate-900">
                                  {invoice.bookingNo || 'Manual'}
                                </div>
                                <div className="text-[8.5px] text-slate-500">
                                  BL: {invoice.blNo || '—'} · {invoice.containerCount || 1}C
                                </div>
                              </td>
                              <td className="p-1.5 border-r border-slate-200">
                                <div className="font-bold text-slate-900 truncate max-w-[175px]">
                                  {invoice.customerName}
                                </div>
                                <div className="text-[8.5px] text-slate-500 truncate max-w-[175px]">
                                  {invoice.portFrom} → {invoice.portTo} · {invoice.shippingCompany || 'Carrier'}
                                </div>
                              </td>
                              <td className="p-1.5 border-r border-slate-200 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {formatInvoiceAmount(pl.sellingAmount, pl.currency)}
                              </td>
                              <td className="p-1.5 border-r border-slate-200 text-right font-mono tabular-nums">
                                {pl.hasCostEntered ? (
                                  <>
                                    <div className="font-bold text-amber-950">
                                      {formatInvoiceAmount(pl.actualCostAmount, pl.currency)}
                                    </div>
                                    <div className="text-[8px] font-sans text-slate-500">
                                      {pl.extraOrPenaltyCount > 0
                                        ? `${pl.extraOrPenaltyCount} extra/penalty`
                                        : 'Entered'}
                                    </div>
                                  </>
                                ) : (
                                  <span className="inline-block px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 text-[8.5px] font-sans font-bold">
                                    COST PENDING
                                  </span>
                                )}
                              </td>
                              <td className="p-1.5 border-r border-slate-200 text-right font-mono tabular-nums">
                                {pl.hasCostEntered ? (
                                  <>
                                    <div
                                      className={`font-extrabold ${
                                        pl.isLoss ? 'text-rose-700' : 'text-emerald-700'
                                      }`}
                                    >
                                      {pl.netProfitLossAmount >= 0 ? '+' : '-'}
                                      {formatInvoiceAmount(Math.abs(pl.netProfitLossAmount), pl.currency)}
                                    </div>
                                    <div className="text-[8.5px] text-slate-500">
                                      {pl.marginPct}%
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="font-bold text-slate-400">—</div>
                                    <div className="text-[8.5px] text-slate-400">Pending Cost</div>
                                  </>
                                )}
                              </td>
                              <td className="p-1.5 text-center">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-bold uppercase ${
                                    finance.displayStatus === 'Paid'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : finance.displayStatus === 'Overdue'
                                      ? 'bg-rose-600 text-white'
                                      : finance.displayStatus === 'Partially Paid'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {finance.displayStatus}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {isLast && (
                            <tr className="bg-slate-900 text-white font-extrabold border-t-2 border-slate-900">
                              <td colSpan={3} className="p-2 text-right uppercase text-[9.5px]">
                                Grand Totals ({analytics.rows.length} Shipments):
                              </td>
                              <td className="p-2 text-right font-mono tabular-nums">
                                ¥{analytics.totalSellingJpy.toLocaleString()}
                                {analytics.usdInvoiceCount > 0 && (
                                  <div className="text-[8.5px] text-sky-300">
                                    +{formatInvoiceAmount(analytics.totalSellingUsd, 'USD')}
                                  </div>
                                )}
                              </td>
                              <td className="p-2 text-right font-mono text-amber-300 tabular-nums">
                                ¥{analytics.totalActualCostJpy.toLocaleString()}
                                {analytics.usdInvoiceCount > 0 && (
                                  <div className="text-[8.5px]">
                                    +{formatInvoiceAmount(analytics.totalActualCostUsd, 'USD')}
                                  </div>
                                )}
                              </td>
                              <td
                                className={`p-2 text-right font-mono tabular-nums ${
                                  analytics.netProfitLossJpy >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                {analytics.netProfitLossJpy >= 0 ? '+' : '-'}¥
                                {Math.abs(analytics.netProfitLossJpy).toLocaleString()} ({analytics.netMarginPct}%)
                                {analytics.usdInvoiceCount > 0 && (
                                  <div className="text-[8.5px]">
                                    USD: {analytics.netProfitLossUsd >= 0 ? '+' : '-'}
                                    {formatInvoiceAmount(Math.abs(analytics.netProfitLossUsd), 'USD')}
                                  </div>
                                )}
                              </td>
                              <td className="p-2 text-center font-mono text-[8.5px] text-slate-300">
                                {analytics.collectionRatePct}% Paid
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })
                )}
              </>
            )}

            {/* BLOCK 6: UPCOMING RECEIVABLES & TEAM AUDIT CHECKLIST */}
            {includeUpcomingAndChecklist && (
              <>
                {/* Upcoming Safe Customer Receivables (Not Overdue Yet) */}
                {upcomingChunks.map((chunk, chunkIdx) => {
                  const isFirst = chunkIdx === 0;
                  return (
                    <div key={`upc-${chunkIdx}`} data-pdf-block={`upcoming-${chunkIdx}`} className="bg-white">
                      {isFirst && (
                        <div className="bg-amber-700 text-white px-3 py-1.5 rounded-t flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                            <Clock className="w-3.5 h-3.5 text-amber-200" />
                            <span>5. UPCOMING CUSTOMER RECEIVABLES (NOT YET OVERDUE)</span>
                          </div>
                          <span className="font-mono text-[10.5px] font-bold">
                            Pending: ¥{analytics.upcomingSafeBalanceJpy.toLocaleString()}
                          </span>
                        </div>
                      )}
                      <table className="w-full text-[9.5px] border-collapse border border-amber-300">
                        <thead>
                          <tr className="bg-amber-50 text-amber-950 font-bold border-b border-amber-200">
                            <th className="p-1.5 border-r border-amber-200 text-left w-[15%]">Invoice #</th>
                            <th className="p-1.5 border-r border-amber-200 text-left w-[25%]">Customer</th>
                            <th className="p-1.5 border-r border-amber-200 text-left w-[20%]">Booking / Route</th>
                            <th className="p-1.5 border-r border-amber-200 text-left w-[16%]">Due Date</th>
                            <th className="p-1.5 border-r border-amber-200 text-right w-[12%]">Invoiced</th>
                            <th className="p-1.5 text-right w-[12%]">Balance Due</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chunk.map(({ invoice, finance }) => (
                            <tr key={invoice.id} className="border-b border-amber-100">
                              <td className="p-1.5 border-r border-amber-100 font-mono font-bold">
                                {invoice.invoiceNo}
                              </td>
                              <td className="p-1.5 border-r border-amber-100 font-semibold">
                                {invoice.customerName}
                              </td>
                              <td className="p-1.5 border-r border-amber-100 font-mono">
                                {invoice.bookingNo || 'Manual'} · {invoice.portFrom}→{invoice.portTo}
                              </td>
                              <td className="p-1.5 border-r border-amber-100 font-mono">
                                {invoice.paymentDueDate || 'Not Set'} ({finance.deadlineInfo.badgeLabel})
                              </td>
                              <td className="p-1.5 border-r border-amber-100 text-right font-mono tabular-nums">
                                {formatInvoiceAmount(finance.totalAmount, finance.currency)}
                              </td>
                              <td className="p-1.5 text-right font-mono font-bold text-amber-900 tabular-nums">
                                {formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}

                {/* Team Action & Audit Checklist (Important Reminders) */}
                <div
                  data-pdf-block="checklist"
                  className="border-2 border-slate-300 bg-slate-50 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    <span>6. Team Action Checklist &amp; Audit Exceptions (Important Reminders)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-[10px]">
                    <div className="bg-white border border-slate-200 rounded p-2">
                      <div className="font-bold text-amber-900">
                        • Missing Actual Shipping Line Costs ({analytics.missingCostRows.length})
                      </div>
                      {analytics.missingCostRows.length === 0 ? (
                        <div className="text-emerald-700 mt-0.5">
                          All shipments in this report have actual carrier costs entered.
                        </div>
                      ) : (
                        <div className="text-slate-600 mt-0.5 font-mono">
                          Update SL cost for:{' '}
                          {analytics.missingCostRows
                            .slice(0, 8)
                            .map((r) => `${r.invoice.invoiceNo}${r.invoice.bookingNo ? ` (${r.invoice.bookingNo})` : ''}`)
                            .join(', ')}
                          {analytics.missingCostRows.length > 8
                            ? ` +${analytics.missingCostRows.length - 8} more`
                            : ''}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded p-2">
                      <div className="font-bold text-rose-800">
                        • Loss-Making Shipments Review ({analytics.lossMakingRows.length})
                      </div>
                      {analytics.lossMakingRows.length === 0 ? (
                        <div className="text-emerald-700 mt-0.5">
                          No loss-making shipments detected in this report.
                        </div>
                      ) : (
                        <div className="text-rose-700 mt-0.5 font-mono">
                          {analytics.lossMakingRows
                            .slice(0, 6)
                            .map(
                              (r) =>
                                `${r.invoice.invoiceNo} (-${formatInvoiceAmount(Math.abs(r.pl.netProfitLossAmount), r.pl.currency)})`
                            )
                            .join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded p-2">
                      <div className="font-bold text-slate-800">
                        • Unpaid Invoices Without Due Date ({analytics.missingDueDateRows.length})
                      </div>
                      {analytics.missingDueDateRows.length === 0 ? (
                        <div className="text-emerald-700 mt-0.5">
                          All unpaid invoices have valid 5-day payment due dates assigned.
                        </div>
                      ) : (
                        <div className="text-amber-800 mt-0.5 font-mono">
                          Set due date:{' '}
                          {analytics.missingDueDateRows
                            .slice(0, 6)
                            .map((r) => r.invoice.invoiceNo)
                            .join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded p-2">
                      <div className="font-bold text-slate-800">
                        • Provisional Quotations Excluded ({analytics.excludedQuotesCount})
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {analytics.excludedQuotesCount} unconfirmed/reference quotation(s) are strictly excluded from selling, cost, and net profit/loss figures.
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
