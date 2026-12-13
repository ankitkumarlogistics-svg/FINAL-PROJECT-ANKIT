import React, { useState, useMemo, useEffect } from 'react';
import {
  BookingConfirmation,
  FreightInvoice,
  InvoiceStatus,
  Language,
} from '../types';
import { translations } from '../utils/translations';
import {
  Search,
  Plus,
  Eye,
  Edit3,
  Trash2,
  Copy,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Filter,
  Receipt,
  Download,
  Mail,
  X,
  TrendingUp,
  TrendingDown,
  Calculator,
  Lock,
  FileText,
} from 'lucide-react';
import {
  computeCustomerInvoiceFinance,
  computeInvoiceProfitLoss,
  formatInvoiceAmount,
  isUsdOnlyInvoice,
  roundUsd,
} from '../utils/interconnection';
import { exportInvoicesToExcel } from '../utils/excelExport';

interface InvoiceListProps {
  invoices: FreightInvoice[];
  bookings?: BookingConfirmation[];
  language?: Language;
  canExportExcel?: boolean;
  canViewProfitLoss?: boolean;
  canEditCosting?: boolean;
  onView: (invoice: FreightInvoice) => void;
  onEdit: (invoice: FreightInvoice) => void;
  onEditCosting: (invoice: FreightInvoice) => void;
  onDelete: (id: string) => void;
  onDuplicate: (invoice: FreightInvoice) => void;
  onToggleStatus: (id: string) => void;
  onDownloadPdf: (invoice: FreightInvoice) => void;
  onSendCustomer: (invoice: FreightInvoice) => void;
  onCreateNew: () => void;
  onOpenTeamReport?: (scopedInvoices: FreightInvoice[], isFiltered: boolean) => void;
}

export const InvoiceList: React.FC<InvoiceListProps> = ({
  invoices,
  bookings = [],
  language = 'en',
  canExportExcel = false,
  canViewProfitLoss = true,
  canEditCosting = true,
  onView,
  onEdit,
  onEditCosting,
  onDelete,
  onDuplicate,
  onToggleStatus,
  onDownloadPdf,
  onSendCustomer,
  onCreateNew,
  onOpenTeamReport,
}) => {
  const t = translations[language];
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [plFilter, setPlFilter] = useState<'ALL' | 'PROFIT' | 'LOSS' | 'COST_PENDING'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingInvoice, setDeletingInvoice] = useState<FreightInvoice | null>(null);

  // Internal Overall Selling, Actual Cost, Profit/Loss & Payment Collection KPIs across all invoices
  const plTotals = useMemo(() => {
    let totalSelling = 0;
    let costedSelling = 0;
    let totalActualCost = 0;
    let totalProfit = 0;
    let totalLoss = 0;
    let profitCount = 0;
    let lossCount = 0;
    let costedCount = 0;
    let totalReceived = 0;
    let totalPending = 0;
    let overdueBalance = 0;
    let overdueCount = 0;
    let approachingBalance = 0;
    let approachingCount = 0;
    let paidInvoiceCount = 0;
    let totalExcessJpy = 0;
    let totalExcessUsd = 0;
    let excessCount = 0;

    let usdCount = 0;
    let totalSellingUsd = 0;
    let costedSellingUsd = 0;
    let totalActualCostUsd = 0;
    let totalProfitUsd = 0;
    let totalLossUsd = 0;
    let totalReceivedUsd = 0;
    let totalPendingUsd = 0;
    let overdueBalanceUsd = 0;
    let approachingBalanceUsd = 0;

    invoices.forEach((inv) => {
      const pl = computeInvoiceProfitLoss(inv);
      const fin = computeCustomerInvoiceFinance(inv);

      if (pl.isUsdInvoice) {
        usdCount += 1;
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
        totalSelling += pl.sellingJpy;
        if (pl.hasCostEntered) {
          costedSelling += pl.sellingJpy;
          totalActualCost += pl.actualCostJpy;
          if (pl.netProfitLossJpy >= 0) {
            totalProfit += pl.netProfitLossJpy;
            profitCount += 1;
          } else {
            totalLoss += Math.abs(pl.netProfitLossJpy);
            lossCount += 1;
          }
        }
      }
      if (pl.hasCostEntered) costedCount += 1;

      if (fin.isUsdInvoice) {
        totalReceivedUsd += fin.receivedUsd;
        totalPendingUsd += fin.outstandingUsd;
        totalExcessUsd += fin.excessUsd;
      } else {
        totalReceived += fin.receivedJpy;
        totalPending += fin.outstandingJpy;
        totalExcessJpy += fin.excessJpy;
      }
      if (fin.hasExcessCredit) excessCount += 1;
      if (fin.receivedAmount > 0) paidInvoiceCount += 1;

      if (fin.outstandingAmount > 0) {
        if (fin.deadlineInfo.isOverdue || fin.displayStatus === 'Overdue') {
          if (fin.isUsdInvoice) overdueBalanceUsd += fin.outstandingUsd;
          else overdueBalance += fin.outstandingJpy;
          overdueCount += 1;
        } else if (fin.deadlineInfo.isApproaching) {
          if (fin.isUsdInvoice) approachingBalanceUsd += fin.outstandingUsd;
          else approachingBalance += fin.outstandingJpy;
          approachingCount += 1;
        }
      }
    });

    const netProfitLoss = costedSelling - totalActualCost;
    const netProfitLossUsd = roundUsd(costedSellingUsd - totalActualCostUsd);
    const marginPct =
      costedSelling > 0
        ? Math.round((netProfitLoss / costedSelling) * 1000) / 10
        : totalActualCost > 0
        ? -100
        : costedSellingUsd > 0
        ? Math.round((netProfitLossUsd / costedSellingUsd) * 1000) / 10
        : totalActualCostUsd > 0
        ? -100
        : 0;
    const collectionRatePct =
      totalSelling > 0
        ? Math.min(100, Math.round((totalReceived / totalSelling) * 1000) / 10)
        : totalSellingUsd > 0
        ? Math.min(100, Math.round((totalReceivedUsd / totalSellingUsd) * 1000) / 10)
        : 0;

    return {
      totalSelling,
      costedSelling,
      totalActualCost,
      totalProfit,
      totalLoss,
      netProfitLoss,
      marginPct,
      profitCount,
      lossCount,
      costedCount,
      totalReceived,
      totalPending,
      totalExcessJpy,
      totalExcessUsd: roundUsd(totalExcessUsd),
      excessCount,
      overdueBalance,
      overdueCount,
      approachingBalance,
      approachingCount,
      paidInvoiceCount,
      collectionRatePct,
      usdCount,
      totalSellingUsd: roundUsd(totalSellingUsd),
      costedSellingUsd: roundUsd(costedSellingUsd),
      totalActualCostUsd: roundUsd(totalActualCostUsd),
      totalProfitUsd: roundUsd(totalProfitUsd),
      totalLossUsd: roundUsd(totalLossUsd),
      netProfitLossUsd,
      totalReceivedUsd: roundUsd(totalReceivedUsd),
      totalPendingUsd: roundUsd(totalPendingUsd),
      overdueBalanceUsd: roundUsd(overdueBalanceUsd),
      approachingBalanceUsd: roundUsd(approachingBalanceUsd),
    };
  }, [invoices]);

  // Filtered and searched records by Invoice Number, Booking Number, Customer Name, Status & P/L filter
  const filteredInvoices = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return invoices.filter((inv) => {
      // 1. Status Filter
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) {
        return false;
      }

      // 1B. Internal P&L Filter
      if (canViewProfitLoss && plFilter !== 'ALL') {
        const pl = computeInvoiceProfitLoss(inv);
        if (plFilter === 'LOSS' && !pl.isLoss) return false;
        if (plFilter === 'PROFIT' && (!pl.hasCostEntered || pl.isLoss)) return false;
        if (plFilter === 'COST_PENDING' && pl.hasCostEntered) return false;
      }

      if (!term) return true;

      // 2. Invoice Number match
      if (inv.invoiceNo.toLowerCase().includes(term)) return true;

      // 3. Customer Name match
      if (inv.customerName?.toLowerCase().includes(term)) return true;
      if (inv.customerAddress?.toLowerCase().includes(term)) return true;

      // 4. Booking Number / Shipment No / Quotation No match
      if (inv.bookingNo?.toLowerCase().includes(term)) return true;
      if (inv.shipmentNo?.toLowerCase().includes(term)) return true;
      if (inv.quotationNo?.toLowerCase().includes(term)) return true;

      // 5. B/L Number match
      if (inv.blNo?.toLowerCase().includes(term)) return true;

      // 6. Routing & Vessel match
      if (inv.portFrom?.toLowerCase().includes(term)) return true;
      if (inv.portTo?.toLowerCase().includes(term)) return true;
      if (inv.vesselVoyage?.toLowerCase().includes(term)) return true;
      if (inv.shippingCompany?.toLowerCase().includes(term)) return true;

      // 7. Check if linked booking has matching shipper/consignee
      if (bookings.length > 0 && inv.bookingNo) {
        const linkedBooking = bookings.find(
          (b) => b.bookingNumber.toLowerCase() === inv.bookingNo.toLowerCase()
        );
        if (linkedBooking) {
          if (linkedBooking.customerCompany?.toLowerCase().includes(term)) return true;
          if (linkedBooking.shipperCompany?.toLowerCase().includes(term)) return true;
          if (linkedBooking.consigneeCompany?.toLowerCase().includes(term)) return true;
        }
      }

      return false;
    });
  }, [invoices, bookings, canViewProfitLoss, searchTerm, statusFilter, plFilter]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredInvoices.map((i) => i.id));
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
        ? invoices.filter((i) => selectedIds.includes(i.id))
        : filteredInvoices;
    exportInvoicesToExcel(listToExport);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setPlFilter('ALL');
  };

  const statusStyles: Record<InvoiceStatus, { text: string; icon: any }> = {
    PAID: { text: 'text-emerald-700 font-semibold', icon: CheckCircle2 },
    UNPAID: { text: 'text-amber-700 font-semibold', icon: AlertCircle },
    PENDING: { text: 'text-amber-700 font-semibold', icon: AlertCircle },
    PARTIAL: { text: 'text-sky-700 font-semibold', icon: AlertCircle },
    OVERDUE: { text: 'text-rose-700 font-semibold', icon: AlertCircle },
  };

  const isFilteringActive =
    searchTerm.trim().length > 0 || statusFilter !== 'ALL' || plFilter !== 'ALL';

  const handleTriggerTeamReport = () => {
    if (!onOpenTeamReport) return;
    const scoped =
      selectedIds.length > 0
        ? invoices.filter((i) => selectedIds.includes(i.id))
        : filteredInvoices;
    onOpenTeamReport(scoped, isFilteringActive || selectedIds.length > 0);
  };

  return (
    <div className="space-y-4">
      {/* INTERNAL PROFIT & LOSS + PAYMENT BRIEFING SUMMARY (Hidden from Customer PDF & restricted Staff) */}
      {canViewProfitLoss && (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              <Lock className="w-3 h-3" /> Internal Accounting
            </span>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
              Selling Price, Actual Shipping Line Cost &amp; Net Profit/Loss Summary
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500 hidden lg:inline">
              Single entry linked via Booking No · Excludes provisional quotes
            </span>
            {onOpenTeamReport && (
              <button
                type="button"
                onClick={handleTriggerTeamReport}
                className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
                title="Generate detailed Team Briefing PDF with P&L, Overdue Payments, Received Payments & Shipping Line Payables"
              >
                <FileText className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>
                  Team Briefing PDF (P&amp;L, Overdue &amp; Received)
                  {selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-sky-50/60 border border-sky-200 rounded-xl p-3">
            <div className="text-[10.5px] font-bold uppercase text-sky-800">
              Total Selling Amount
            </div>
            <div className="mt-1 text-lg sm:text-xl font-mono font-extrabold text-slate-900 tabular-nums">
              ¥{plTotals.totalSelling.toLocaleString()}
            </div>
            {plTotals.usdCount > 0 && (
              <div className="text-xs font-mono font-bold text-sky-800 tabular-nums">
                + {formatInvoiceAmount(plTotals.totalSellingUsd, 'USD')} USD ({plTotals.usdCount})
              </div>
            )}
            <div className="text-[10.5px] text-slate-500 mt-0.5">
              Across {invoices.length} freight invoice(s)
            </div>
          </div>

          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3">
            <div className="text-[10.5px] font-bold uppercase text-amber-900">
              Actual Shipping Line Cost
            </div>
            <div className="mt-1 text-lg sm:text-xl font-mono font-extrabold text-amber-950 tabular-nums">
              ¥{plTotals.totalActualCost.toLocaleString()}
            </div>
            {plTotals.usdCount > 0 && (
              <div className="text-xs font-mono font-bold text-amber-900 tabular-nums">
                + {formatInvoiceAmount(plTotals.totalActualCostUsd, 'USD')} USD
              </div>
            )}
            <div className="text-[10.5px] text-slate-600 mt-0.5">
              {plTotals.costedCount} of {invoices.length} shipments costed
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="text-[10.5px] font-bold uppercase text-slate-600">
              Total Profit / Total Loss
            </div>
            <div className="mt-1 text-sm font-mono font-extrabold text-emerald-700 tabular-nums">
              +¥{plTotals.totalProfit.toLocaleString()}{' '}
              {plTotals.usdCount > 0 && (
                <span className="text-[11px]">
                  / +{formatInvoiceAmount(plTotals.totalProfitUsd, 'USD')}
                </span>
              )}{' '}
              <span className="text-[10px] font-sans font-semibold text-slate-500">
                ({plTotals.profitCount})
              </span>
            </div>
            <div className="text-sm font-mono font-extrabold text-rose-700 tabular-nums">
              -¥{plTotals.totalLoss.toLocaleString()}{' '}
              {plTotals.usdCount > 0 && plTotals.totalLossUsd > 0 && (
                <span className="text-[11px]">
                  / -{formatInvoiceAmount(plTotals.totalLossUsd, 'USD')}
                </span>
              )}{' '}
              <span className="text-[10px] font-sans font-semibold text-slate-500">
                ({plTotals.lossCount} loss)
              </span>
            </div>
          </div>

          {(() => {
            const hasHeadlineLoss =
              plTotals.netProfitLoss < 0 ||
              (plTotals.netProfitLoss === 0 &&
                plTotals.costedSelling === 0 &&
                plTotals.netProfitLossUsd < 0);
            const isUsdPrimary =
              plTotals.costedSelling === 0 &&
              plTotals.totalActualCost === 0 &&
              plTotals.usdCount > 0;
            return (
              <div
                className={`border-2 rounded-xl p-3 ${
                  !hasHeadlineLoss
                    ? 'bg-emerald-50/80 border-emerald-400'
                    : 'bg-rose-50 border-rose-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10.5px] font-extrabold uppercase ${
                      !hasHeadlineLoss ? 'text-emerald-900' : 'text-rose-900'
                    }`}
                  >
                    Overall Net {!hasHeadlineLoss ? 'Profit' : 'Loss'}
                  </span>
                  {!hasHeadlineLoss ? (
                    <TrendingUp className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-rose-700" />
                  )}
                </div>
                {isUsdPrimary ? (
                  <div
                    className={`mt-1 text-lg sm:text-xl font-mono font-extrabold tabular-nums ${
                      plTotals.netProfitLossUsd >= 0 ? 'text-emerald-800' : 'text-rose-700'
                    }`}
                  >
                    {plTotals.netProfitLossUsd >= 0 ? '+' : '-'}
                    {formatInvoiceAmount(Math.abs(plTotals.netProfitLossUsd), 'USD')} USD
                  </div>
                ) : (
                  <>
                    <div
                      className={`mt-1 text-lg sm:text-xl font-mono font-extrabold tabular-nums ${
                        plTotals.netProfitLoss >= 0 ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                    >
                      {plTotals.netProfitLoss >= 0 ? '+' : '-'}¥
                      {Math.abs(plTotals.netProfitLoss).toLocaleString()}
                    </div>
                    {plTotals.usdCount > 0 && (
                      <div
                        className={`text-xs font-mono font-extrabold tabular-nums ${
                          plTotals.netProfitLossUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        USD: {plTotals.netProfitLossUsd >= 0 ? '+' : '-'}
                        {formatInvoiceAmount(Math.abs(plTotals.netProfitLossUsd), 'USD')}
                      </div>
                    )}
                  </>
                )}
                <div className="text-[10.5px] font-semibold text-slate-600 mt-0.5">
                  Net Margin: {plTotals.marginPct}% · {plTotals.costedCount} costed
                </div>
              </div>
            );
          })()}
        </div>

        {/* Received Payment & Overdue Payment Breakdown Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/80">
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase text-emerald-800">
                Received Payment (Customer)
              </div>
              <div className="text-sm font-mono font-extrabold text-emerald-800 tabular-nums">
                ¥{plTotals.totalReceived.toLocaleString()}
                {plTotals.usdCount > 0 && (
                  <span className="ml-1.5 text-xs">
                    + {formatInvoiceAmount(plTotals.totalReceivedUsd, 'USD')}
                  </span>
                )}
              </div>
              {plTotals.excessCount > 0 && (
                <div className="text-[10px] font-mono font-bold text-teal-800 mt-0.5">
                  Excess Credit: +¥{plTotals.totalExcessJpy.toLocaleString()}
                  {plTotals.totalExcessUsd > 0 && ` + ${formatInvoiceAmount(plTotals.totalExcessUsd, 'USD')}`} ({plTotals.excessCount})
                </div>
              )}
            </div>
            <span className="text-[10.5px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
              {plTotals.collectionRatePct}% ({plTotals.paidInvoiceCount} inv)
            </span>
          </div>

          <div
            className={`border rounded-lg px-3 py-2 flex items-center justify-between ${
              plTotals.overdueBalance > 0 || plTotals.overdueBalanceUsd > 0
                ? 'bg-rose-50 border-rose-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <div className="text-[10px] font-bold uppercase text-rose-800">
                Overdue Payment (Follow-Up)
              </div>
              <div className="text-sm font-mono font-extrabold text-rose-700 tabular-nums">
                ¥{plTotals.overdueBalance.toLocaleString()}
                {plTotals.overdueBalanceUsd > 0 && (
                  <span className="ml-1.5 text-xs">
                    + {formatInvoiceAmount(plTotals.overdueBalanceUsd, 'USD')}
                  </span>
                )}
              </div>
            </div>
            <span
              className={`text-[10.5px] font-bold px-2 py-0.5 rounded ${
                plTotals.overdueCount > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {plTotals.overdueCount} Overdue
            </span>
          </div>

          <div className="bg-amber-50/50 border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase text-amber-900">
                Total Pending / Due ≤5d
              </div>
              <div className="text-sm font-mono font-extrabold text-slate-900 tabular-nums">
                ¥{plTotals.totalPending.toLocaleString()}
                {plTotals.usdCount > 0 && (
                  <span className="ml-1.5 text-xs text-amber-900">
                    + {formatInvoiceAmount(plTotals.totalPendingUsd, 'USD')}
                  </span>
                )}
              </div>
            </div>
            <span className="text-[10.5px] font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded font-mono">
              ≤5d: ¥{plTotals.approachingBalance.toLocaleString()} ({plTotals.approachingCount})
            </span>
          </div>
        </div>
      </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Top Filter & Action Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Bar - High Visibility Input */}
            <div className="flex flex-1 flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 max-w-3xl">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t.searchInvoicesPlaceholder || 'Search by invoice #, booking #, or customer name...'}
                  className="w-full pl-10 pr-9 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-lg shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-sky-600 focus:border-sky-600 placeholder:text-slate-400 transition-all font-medium text-slate-900"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                    title={t.clearSearch || 'Clear search'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className={`grid ${canViewProfitLoss ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2`}>
                {/* Status Dropdown */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Filter className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full sm:w-auto text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2.5 sm:py-2 text-slate-700 font-semibold focus:ring-2 focus:ring-sky-600 shadow-2xs"
                  >
                    <option value="ALL">{t.allStatuses}</option>
                    <option value="PENDING">PENDING</option>
                    <option value="UNPAID">UNPAID</option>
                    <option value="PAID">PAID</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="OVERDUE">OVERDUE</option>
                  </select>
                </div>

                {/* Internal P&L Filter */}
                {canViewProfitLoss && (
                  <select
                    value={plFilter}
                    onChange={(e) => setPlFilter(e.target.value as any)}
                    className="w-full sm:w-auto text-base sm:text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-2.5 sm:py-2 text-slate-800 font-semibold focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  >
                    <option value="ALL">All Cost &amp; P/L</option>
                    <option value="PROFIT">Profitable Shipments</option>
                    <option value="LOSS">Loss Shipments</option>
                    <option value="COST_PENDING">Actual Cost Pending</option>
                  </select>
                )}
              </div>
            </div>

          {/* Right Action Buttons */}
          <div className="grid grid-cols-1 sm:flex items-center gap-2 shrink-0 w-full lg:w-auto justify-between sm:justify-end">
            {/* Excel download (Admin permission required) */}
            {canExportExcel && (
              <button
                type="button"
                onClick={handleExportSelected}
                className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors"
                title="Download records in Excel"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Excel ({selectedIds.length > 0 ? selectedIds.length : 'All'})
              </button>
            )}

            {/* Create New Invoice Button */}
            <button
              type="button"
              onClick={onCreateNew}
              className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t.addNewInvoice}
            </button>
          </div>
        </div>

        {/* Live Filter Indicator & Results Counter */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-200/60">
          <div className="flex items-center gap-2">
            <span className="font-medium">
              Showing <strong className="text-slate-900 font-bold">{filteredInvoices.length}</strong> of{' '}
              <strong className="text-slate-900 font-bold">{invoices.length}</strong> invoices
            </span>

            {isFilteringActive && (
              <span className="inline-flex items-center gap-1 bg-sky-100 text-sky-900 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                <span>Active Filter</span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="hover:text-rose-700 p-0.5"
                  title="Clear all filters"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>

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

      {/* Invoices Display: Mobile Touch Cards (< md) & Desktop Table (>= md) */}
      {filteredInvoices.length === 0 ? (
        <div className="py-12 sm:py-16 text-center px-4">
          <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h4 className="text-sm font-semibold text-slate-700">{t.noRecordsFound}</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
            {searchTerm
              ? `No invoices match "${searchTerm}". Check the invoice #, booking #, or customer name.`
              : 'Create your first freight invoice or convert from an existing booking confirmation.'}
          </p>
          {isFilteringActive ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-lg transition-colors"
            >
              {t.clearSearch || 'Clear search'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-xs"
            >
              {t.addNewInvoice}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 1. MOBILE TOUCH CARDS VIEW (Visible on mobile/tablet screens < 768px) */}
          <div className="block md:hidden divide-y divide-slate-200">
            {filteredInvoices.map((inv) => {
              const fin = computeCustomerInvoiceFinance(inv);
              const pl = computeInvoiceProfitLoss(inv);
              const StatusIcon = (statusStyles[inv.status] || statusStyles.PENDING).icon;
              return (
                <div
                  key={inv.id}
                  className={`p-3.5 sm:p-4 transition-colors space-y-2.5 ${
                    fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0
                      ? 'bg-rose-50/60 hover:bg-rose-50'
                      : 'bg-white hover:bg-slate-50/80'
                  }`}
                >
                  {/* Header: Invoice #, Date, Quick Toggle Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Receipt className="w-4 h-4 text-sky-700 shrink-0" />
                      <span className="font-mono font-bold text-sky-950 text-sm truncate">
                        {inv.invoiceNo}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium shrink-0">
                        · {inv.date}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleStatus(inv.id)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition-transform active:scale-95 shrink-0 whitespace-nowrap ${
                        fin.displayStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : fin.displayStatus === 'Overdue'
                          ? 'bg-rose-600 text-white border border-rose-700'
                          : fin.displayStatus === 'Partially Paid'
                          ? 'bg-sky-100 text-sky-800 border border-sky-300'
                          : 'bg-amber-50 text-amber-800 border border-amber-300'
                      }`}
                      title="Tap to toggle Paid / Pending"
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{fin.displayStatus}</span>
                    </button>
                  </div>

                  {/* Customer & Ref */}
                  <div className="bg-slate-50/80 border border-slate-100 rounded-lg p-2.5 text-xs">
                    <div className="font-bold text-slate-900 text-sm truncate">{inv.customerName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-x-2">
                      {inv.bookingNo && <span>Booking: <strong>{inv.bookingNo}</strong></span>}
                      {inv.shipmentNo && <span>· SHP: <strong>{inv.shipmentNo}</strong></span>}
                      {inv.blNo && <span>· B/L: <strong>{inv.blNo}</strong></span>}
                      {inv.quotationNo && <span>· QT: <strong>{inv.quotationNo}</strong></span>}
                      {inv.updatedByName && <span>· By: <strong>{inv.updatedByName}</strong></span>}
                    </div>
                  </div>

                  {/* Route & Grand Total in JPY/USD */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-sky-50/60 border border-sky-100 rounded-lg p-2">
                      <div className="text-[10px] uppercase font-semibold text-sky-800">Route</div>
                      <div className="font-bold text-sky-950 mt-0.5 truncate">
                        {inv.portFrom} → {inv.portTo}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {inv.vesselVoyage || 'Ocean Freight'}
                      </div>
                    </div>

                    <div
                      className={`border rounded-lg p-2 ${
                        fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0
                          ? 'bg-rose-100/70 border-rose-300'
                          : 'bg-emerald-50/60 border-emerald-100'
                      }`}
                    >
                      <div className="text-[10px] uppercase font-semibold text-slate-700">
                        Total / Bal Due
                      </div>
                      <div className="font-mono font-extrabold text-slate-900 text-sm mt-0.5 tabular-nums">
                        {formatInvoiceAmount(fin.totalAmount, fin.currency)}
                      </div>
                      <div
                        className={`text-[10px] truncate mt-0.5 font-mono font-semibold ${
                          fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0
                            ? 'text-rose-700'
                            : fin.hasExcessCredit
                            ? 'text-teal-800 font-bold'
                            : 'text-slate-500'
                        }`}
                      >
                        {fin.outstandingAmount > 0
                          ? `Bal: ${formatInvoiceAmount(fin.outstandingAmount, fin.currency)} · ${fin.deadlineInfo.badgeLabel}`
                          : fin.hasExcessCredit
                          ? `+${formatInvoiceAmount(fin.excessAmount, fin.currency)} Excess Credit`
                          : `Settled · ${inv.paymentDueDate || '—'}`}
                      </div>
                    </div>
                  </div>

                  {/* Internal Selling / Actual Cost / Profit & Loss Strip */}
                  {canViewProfitLoss && (
                  <div className="grid grid-cols-3 gap-1.5 bg-amber-50/60 border border-amber-200 rounded-lg p-2 text-[10.5px]">
                    <div>
                      <div className="text-slate-500 font-semibold">Selling</div>
                      <div className="font-mono font-bold text-slate-900">
                        {formatInvoiceAmount(pl.sellingAmount, pl.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-amber-800 font-semibold">Actual Cost</div>
                      <div className="font-mono font-bold text-amber-950">
                        {formatInvoiceAmount(pl.actualCostAmount, pl.currency)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-500 font-semibold">
                        {pl.hasCostEntered ? (pl.isLoss ? 'Loss' : 'Profit') : 'Cost Pending'}
                      </div>
                      {pl.hasCostEntered ? (
                        <div
                          className={`font-mono font-extrabold ${
                            pl.isLoss ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {pl.netProfitLossAmount >= 0 ? '+' : '-'}
                          {formatInvoiceAmount(Math.abs(pl.netProfitLossAmount), pl.currency)}
                        </div>
                      ) : (
                        <div className="font-mono font-semibold text-slate-400">—</div>
                      )}
                    </div>
                  </div>
                  )}

                  {/* Mobile Action Bar (2 spacious touch rows to avoid narrow overflow) */}
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDownloadPdf(inv)}
                        className="flex-1 min-h-[44px] py-2 px-3 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 active:scale-95 rounded-lg flex items-center justify-center gap-1.5 shadow-xs transition-transform"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>

                      {canEditCosting && (
                        <button
                          type="button"
                          onClick={() => onEditCosting(inv)}
                          className="min-h-[44px] py-2 px-3 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 rounded-lg flex items-center gap-1"
                          title="Manage Actual Shipment Cost & P/L"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>Cost</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onSendCustomer(inv)}
                        className="min-h-[44px] py-2 px-3 text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 active:scale-95 rounded-lg flex items-center justify-center gap-1 transition-transform"
                        title="Send Invoice"
                      >
                        <Mail className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Send</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => onView(inv)}
                        className="min-h-[40px] px-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 rounded-lg flex items-center justify-center gap-1"
                        title="Preview Invoice"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(inv)}
                        className="min-h-[40px] px-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 rounded-lg flex items-center justify-center gap-1"
                        title="Edit Invoice"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(inv)}
                        className="min-h-[40px] px-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 rounded-lg flex items-center justify-center gap-1"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingInvoice(inv)}
                        className="min-h-[40px] px-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 active:scale-95 rounded-lg flex items-center justify-center gap-1"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Del</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. DESKTOP FULL TABLE VIEW (Visible on >= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-3 w-8">
                    <input
                      type="checkbox"
                      checked={
                        selectedIds.length === filteredInvoices.length &&
                        filteredInvoices.length > 0
                      }
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                  </th>
                  <th className="py-3 px-3 font-bold">{t.invoiceNo}</th>
                  <th className="py-3 px-3 font-bold">{t.customer}</th>
                  <th className="py-3 px-3 font-bold">{t.vesselVoyage}</th>
                  <th className="py-3 px-3 font-bold">B/L & Ref</th>
                  <th className="py-3 px-3 font-bold">Rate</th>
                  <th className="py-3 px-3 font-bold text-right">Selling (Inv)</th>
                  {canViewProfitLoss && (
                    <th className="py-3 px-3 font-bold text-right bg-amber-50/70">Actual Cost &amp; P/L</th>
                  )}
                  <th className="py-3 px-3 font-bold">{t.dueDate}</th>
                  <th className="py-3 px-3 font-bold">{t.paymentStatus}</th>
                  <th className="py-3 px-3 font-bold text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredInvoices.map((inv) => {
                  const fin = computeCustomerInvoiceFinance(inv);
                  const pl = computeInvoiceProfitLoss(inv);
                  const StatusIcon = (statusStyles[inv.status] || statusStyles.PENDING).icon;
                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors group text-slate-800 ${
                        fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0
                          ? 'bg-rose-50/60 hover:bg-rose-50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(inv.id)}
                          onChange={() => handleSelectOne(inv.id)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                      </td>

                      {/* Invoice Number */}
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-sky-900 flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          {inv.invoiceNo}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{inv.date}</div>
                      </td>

                      {/* Customer */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{inv.customerName}</div>
                        <div className="text-[10px] text-slate-500 truncate max-w-[170px]">
                          {inv.customerAddress}
                        </div>
                      </td>

                      {/* Routing & Vessel */}
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">
                          {inv.portFrom} → <span className="font-bold text-sky-900">{inv.portTo}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                          {inv.vesselVoyage}
                        </div>
                      </td>

                      {/* B/L & Booking Ref */}
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div>BL: {inv.blNo || '—'}</div>
                        <div className="text-slate-500">BK: {inv.bookingNo || '—'}</div>
                        {inv.shipmentNo && <div className="text-slate-500">SHP: {inv.shipmentNo}</div>}
                        {inv.quotationNo && <div className="text-indigo-700 font-semibold">QT: {inv.quotationNo}</div>}
                      </td>

                      {/* Rate & Containers */}
                      <td className="py-3 px-3 text-[11px]">
                        {isUsdOnlyInvoice(inv) ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded border border-emerald-300">
                            USD Only (No FX)
                          </span>
                        ) : (
                          <div className="font-mono text-slate-700">¥{inv.exchangeRate}/$</div>
                        )}
                        <div className="mt-0.5">
                          {inv.containerCount && inv.containerCount > 1 ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold text-sky-800 bg-sky-100 rounded border border-sky-300 shadow-2xs">
                              {inv.containerCount} Containers {inv.containerSize ? `(${inv.containerSize})` : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-medium">
                              1 Container {inv.containerSize ? `(${inv.containerSize})` : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Grand Total & Outstanding Balance */}
                      <td className="py-3 px-3 text-right">
                        <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                          {formatInvoiceAmount(fin.totalAmount, fin.currency)}
                        </div>
                        {fin.outstandingAmount > 0 ? (
                          <div className="text-[10.5px] font-mono font-bold text-rose-700">
                            Bal: {formatInvoiceAmount(fin.outstandingAmount, fin.currency)}
                          </div>
                        ) : fin.hasExcessCredit ? (
                          <div className="text-[10.5px] font-mono font-bold text-teal-800">
                            +{formatInvoiceAmount(fin.excessAmount, fin.currency)} Credit
                          </div>
                        ) : (
                          <div className="text-[10.5px] font-mono font-semibold text-emerald-700">
                            Paid in Full
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {inv.items.length} line items
                        </div>
                      </td>

                      {/* Internal Actual Shipment Cost & Profit/Loss */}
                      {canViewProfitLoss && (
                      <td className="py-3 px-3 text-right bg-amber-50/30">
                        {pl.hasCostEntered ? (
                          <div className="space-y-0.5">
                            <div className="text-[10.5px] font-mono text-amber-900 font-semibold">
                              Cost: {formatInvoiceAmount(pl.actualCostAmount, pl.currency)}
                            </div>
                            <div
                              className={`font-mono font-extrabold text-xs tabular-nums ${
                                pl.isLoss ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {pl.netProfitLossAmount >= 0 ? '+' : '-'}
                              {formatInvoiceAmount(Math.abs(pl.netProfitLossAmount), pl.currency)}
                            </div>
                            <div className="flex items-center justify-end gap-1">
                              <span
                                className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded ${
                                  pl.isLoss
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {pl.isLoss ? 'LOSS' : 'PROFIT'} {pl.marginPct}%
                              </span>
                              {canEditCosting && (
                                <button
                                  type="button"
                                  onClick={() => onEditCosting(inv)}
                                  className="text-[9.5px] font-bold text-amber-800 hover:underline"
                                  title="Edit Actual Cost"
                                >
                                  Edit
                                </button>
                              )}
                            </div>
                          </div>
                        ) : canEditCosting ? (
                          <button
                            type="button"
                            onClick={() => onEditCosting(inv)}
                            className="px-2 py-1 text-[10.5px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded inline-flex items-center gap-1"
                            title="Enter Actual Shipment Cost for this Invoice"
                          >
                            <Calculator className="w-3 h-3" />
                            + Actual Cost
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-slate-400">Pending</span>
                        )}
                      </td>
                      )}

                      {/* Due Date with RED Deadline Alert */}
                      <td className="py-3 px-3 font-mono text-xs">
                        <div
                          className={
                            fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0
                              ? 'text-rose-700 font-extrabold'
                              : 'text-slate-700'
                          }
                        >
                          {inv.paymentDueDate || '—'}
                        </div>
                        {fin.outstandingAmount > 0 && (
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-sans font-bold px-1.5 py-0.5 rounded ${
                              fin.deadlineInfo.isUrgentRed
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {fin.deadlineInfo.badgeLabel}
                          </span>
                        )}
                      </td>

                      {/* Status with Toggle Button */}
                      <td className="py-3 px-3 text-xs">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(inv.id)}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs transition-colors ${
                            fin.displayStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : fin.displayStatus === 'Overdue'
                              ? 'bg-rose-600 text-white hover:bg-rose-700'
                              : fin.displayStatus === 'Partially Paid'
                              ? 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                          }`}
                          title="Click to toggle Paid/Pending"
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          <span className="font-semibold">{fin.displayStatus}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Direct PDF Download */}
                          <button
                            type="button"
                            onClick={() => onDownloadPdf(inv)}
                            className="px-2.5 py-1 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded flex items-center gap-1 shadow-xs transition-colors"
                            title="Download PDF to send to customer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>

                          {canEditCosting && !canViewProfitLoss && (
                            <button
                              type="button"
                              onClick={() => onEditCosting(inv)}
                              className="px-2 py-1 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded flex items-center gap-1 transition-colors"
                              title="Add or Edit Actual Cost"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                              Cost
                            </button>
                          )}

                          {/* Send to Customer */}
                          <button
                            type="button"
                            onClick={() => onSendCustomer(inv)}
                            className="px-2 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded flex items-center gap-1 transition-colors"
                            title="Send invoice to customer via email or message"
                          >
                            <Mail className="w-3.5 h-3.5 text-emerald-600" />
                            Send
                          </button>

                          {/* View & Preview */}
                          <button
                            type="button"
                            onClick={() => onView(inv)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="Preview Invoice"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => onEdit(inv)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="Edit Invoice"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Duplicate */}
                          <button
                            type="button"
                            onClick={() => onDuplicate(inv)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="Duplicate Invoice"
                          >
                            <Copy className="w-4 h-4" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setDeletingInvoice(inv)}
                            className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded"
                            title="Delete Invoice"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Table Footer info */}
      <div className="px-4 py-2.5 sm:py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-1.5">
        <div>
          Showing {filteredInvoices.length} of {invoices.length} invoices
        </div>
        <div className="text-[11px] text-slate-400">
          Touch status badge to toggle Paid / Unpaid
        </div>
      </div>

      {/* In-App Delete Confirmation Modal (iFrame safe, never blocked by browser) */}
      {deletingInvoice && (
        <DeleteInvoiceModalBackdrop
          onClose={() => setDeletingInvoice(null)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 bg-rose-50 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Delete Freight Invoice?</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">#{deletingInvoice.invoiceNo}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete invoice <strong className="text-slate-800">#{deletingInvoice.invoiceNo}</strong> for <strong className="text-slate-800">{deletingInvoice.customerName}</strong>? This action will permanently remove the record from Cloud Firestore and local storage.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingInvoice(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deletingInvoice.id);
                  setDeletingInvoice(null);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </DeleteInvoiceModalBackdrop>
      )}
      </div>
    </div>
  );
};

const DeleteInvoiceModalBackdrop: React.FC<{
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
