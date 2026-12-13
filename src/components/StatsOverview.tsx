import React from 'react';
import {
  BookingConfirmation,
  FreightInvoice,
  Quotation,
} from '../types';
import {
  computeOverallProfitLossSummary,
  computeCustomerInvoiceFinance,
  formatInvoiceAmount,
  roundUsd,
} from '../utils/interconnection';
import {
  FileText,
  Receipt,
  TrendingUp,
  TrendingDown,
  Clock,
  Calculator,
  AlertTriangle,
  Download,
} from 'lucide-react';

interface StatsOverviewProps {
  bookings: BookingConfirmation[];
  invoices: FreightInvoice[];
  quotations?: Quotation[];
  onSelectBookingsTab: () => void;
  onSelectQuotationsTab?: () => void;
  onSelectInvoicesTab: () => void;
  onSelectCustomerPaymentsTab?: () => void;
  onOpenTeamReport?: () => void;
}

export const StatsOverview: React.FC<StatsOverviewProps> = ({
  bookings,
  invoices,
  quotations = [],
  onSelectBookingsTab,
  onSelectInvoicesTab,
  onSelectCustomerPaymentsTab,
  onOpenTeamReport,
}) => {
  const pl = computeOverallProfitLossSummary(quotations, invoices);
  const activeBookingsCount = bookings.filter((b) => b.status === 'CONFIRMED').length;

  const paymentSummary = invoices.reduce(
    (acc, inv) => {
      const fin = computeCustomerInvoiceFinance(inv);
      if (fin.isUsdInvoice) {
        acc.receivedUsd += fin.receivedUsd;
        if (
          fin.outstandingAmount > 0 &&
          (fin.deadlineInfo.isOverdue || fin.displayStatus === 'Overdue')
        ) {
          acc.overdueUsd += fin.outstandingUsd;
          acc.overdueCount += 1;
        }
      } else {
        acc.receivedJpy += fin.receivedJpy;
        if (
          fin.outstandingAmount > 0 &&
          (fin.deadlineInfo.isOverdue || fin.displayStatus === 'Overdue')
        ) {
          acc.overdueJpy += fin.outstandingJpy;
          acc.overdueCount += 1;
        }
      }
      return acc;
    },
    { receivedJpy: 0, overdueJpy: 0, receivedUsd: 0, overdueUsd: 0, overdueCount: 0 }
  );

  return (
    <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-6">
      {onOpenTeamReport && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900 text-white rounded-xl px-4 py-2.5 shadow-xs">
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider">
              Team Briefing
            </span>
            <span className="font-semibold text-slate-100">
              Selling, Actual Shipping Cost, Net P&amp;L, Overdue &amp; Received Payments Summary
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenTeamReport}
            className="px-3.5 py-1.5 text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Team P&amp;L &amp; Payments PDF</span>
          </button>
        </div>
      )}

      {/* Row 1: Financial Profitability Summary (Selling Amount, Actual Shipping Line Cost, Net Profit/Loss, Operations) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Card 1: Total Selling / Revenue */}
        <div
          onClick={onSelectInvoicesTab}
          className="cursor-pointer bg-white border border-slate-200 rounded-xl p-3 sm:p-4 hover:border-sky-300 transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              Total Selling (Invoices)
            </span>
            <div className="p-1.5 bg-sky-50 text-sky-700 rounded-lg shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono text-slate-900 tabular-nums truncate">
            ¥{pl.totalRevenueJpy.toLocaleString()}
          </div>
          {pl.usdInvoiceCount > 0 && (
            <div className="text-xs font-mono font-bold text-sky-700 tabular-nums">
              + {formatInvoiceAmount(pl.totalRevenueUsd, 'USD')} USD ({pl.usdInvoiceCount})
            </div>
          )}
          <div className="mt-1 text-[10.5px] text-slate-500 flex items-center justify-between">
            <span>{pl.confirmedShipmentsCount} invoices · {pl.standaloneQuotesCount} standalone quotes</span>
          </div>
        </div>

        {/* Card 2: Total Actual Shipping & Shipment Cost */}
        <div
          onClick={onSelectInvoicesTab}
          className="cursor-pointer bg-white border border-slate-200 rounded-xl p-3 sm:p-4 hover:border-amber-300 transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              Actual Shipping Cost
            </span>
            <div className="p-1.5 bg-amber-50 text-amber-700 rounded-lg shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono text-slate-900 tabular-nums truncate">
            ¥{pl.totalCostJpy.toLocaleString()}
          </div>
          {pl.usdInvoiceCount > 0 && (
            <div className="text-xs font-mono font-bold text-amber-800 tabular-nums">
              + {formatInvoiceAmount(pl.totalCostUsd, 'USD')} USD
            </div>
          )}
          <div className="mt-1 text-[10.5px] text-slate-500 flex items-center justify-between">
            <span>{pl.costEnteredCount} costed · {pl.missingCostCount} pending cost</span>
          </div>
        </div>

        {/* Card 3: Overall Net Profit / Loss */}
        {(() => {
          const hasHeadlineLoss =
            pl.netProfitLossJpy < 0 ||
            (pl.netProfitLossJpy === 0 && pl.costedRevenueJpy === 0 && pl.netProfitLossUsd < 0);
          const isUsdPrimary =
            pl.costedRevenueJpy === 0 && pl.totalCostJpy === 0 && pl.usdInvoiceCount > 0;
          return (
            <div
              onClick={onSelectInvoicesTab}
              className={`cursor-pointer border rounded-xl p-3 sm:p-4 transition-all shadow-xs ${
                !hasHeadlineLoss
                  ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300'
                  : 'bg-rose-50/60 border-rose-300 hover:border-rose-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] sm:text-xs font-bold uppercase tracking-wider truncate ${
                    !hasHeadlineLoss ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  Overall Net {!hasHeadlineLoss ? 'Profit' : 'Loss'}
                </span>
                <div
                  className={`p-1.5 rounded-lg shrink-0 ${
                    !hasHeadlineLoss
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {!hasHeadlineLoss ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                </div>
              </div>
              {isUsdPrimary ? (
                <div
                  className={`mt-1.5 text-lg sm:text-2xl font-extrabold font-mono tabular-nums truncate ${
                    pl.netProfitLossUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {pl.netProfitLossUsd >= 0 ? '+' : '-'}
                  {formatInvoiceAmount(Math.abs(pl.netProfitLossUsd), 'USD')} USD
                </div>
              ) : (
                <>
                  <div
                    className={`mt-1.5 text-lg sm:text-2xl font-extrabold font-mono tabular-nums truncate ${
                      pl.netProfitLossJpy >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {pl.netProfitLossJpy >= 0 ? '+' : '-'}¥{Math.abs(pl.netProfitLossJpy).toLocaleString()}
                  </div>
                  {pl.usdInvoiceCount > 0 && (
                    <div
                      className={`text-xs font-mono font-extrabold tabular-nums ${
                        pl.netProfitLossUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      USD: {pl.netProfitLossUsd >= 0 ? '+' : '-'}
                      {formatInvoiceAmount(Math.abs(pl.netProfitLossUsd), 'USD')}
                    </div>
                  )}
                </>
              )}
              <div className="mt-1 text-[10px] font-medium flex items-center justify-between text-slate-600">
                <span>Margin: {pl.overallMarginPct}% ({pl.costEnteredCount} costed)</span>
                <span>
                  +¥{pl.totalProfitJpy.toLocaleString()} / -¥{pl.totalLossJpy.toLocaleString()}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Card 4: Bookings & Quotations */}
        <div
          onClick={onSelectBookingsTab}
          className="cursor-pointer bg-white border border-slate-200 rounded-xl p-3 sm:p-4 hover:border-sky-300 transition-all shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              Bookings &amp; Quotes
            </span>
            <div className="p-1.5 bg-indigo-50 text-indigo-700 rounded-lg shrink-0">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-lg sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {bookings.length}
            </span>
            <span className="text-[11px] text-sky-700 font-semibold">
              ({activeBookingsCount} active)
            </span>
          </div>
          <div className="mt-1 text-[10.5px] text-slate-500 flex items-center justify-between">
            <span>{quotations.length} quotations</span>
            <span>{invoices.length} invoices</span>
          </div>
        </div>
      </div>

      {/* Row 2: Pending Payments & Deadline Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-4">
        {/* Pending Customer Payments */}
        <div
          onClick={onSelectCustomerPaymentsTab || onSelectInvoicesTab}
          className={`cursor-pointer border rounded-xl p-3.5 sm:p-4 transition-all shadow-xs flex items-center justify-between gap-3 ${
            pl.urgentCustomerCount > 0
              ? 'bg-rose-50/70 border-rose-300 hover:border-rose-400'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Pending Customer Payments
              </span>
              {pl.urgentCustomerCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  {pl.urgentCustomerCount} Due Soon / Overdue
                </span>
              )}
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono text-slate-900 tabular-nums">
              ¥{pl.pendingCustomerJpy.toLocaleString()}
              {pl.usdInvoiceCount > 0 && (
                <span className="ml-2 text-sm text-sky-800">
                  + {formatInvoiceAmount(pl.pendingCustomerUsd, 'USD')}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3">
              <span className="text-emerald-700 font-semibold">
                Received: ¥{paymentSummary.receivedJpy.toLocaleString()}
                {pl.usdInvoiceCount > 0 && ` + ${formatInvoiceAmount(roundUsd(paymentSummary.receivedUsd), 'USD')}`}
              </span>
              <span className={paymentSummary.overdueJpy > 0 || paymentSummary.overdueUsd > 0 ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                Overdue: ¥{paymentSummary.overdueJpy.toLocaleString()}
                {paymentSummary.overdueUsd > 0 && ` + ${formatInvoiceAmount(roundUsd(paymentSummary.overdueUsd), 'USD')}`} ({paymentSummary.overdueCount})
              </span>
              {(pl.excessCustomerJpy > 0 || pl.excessCustomerUsd > 0) && (
                <span className="text-emerald-700 font-bold">
                  Excess Credit: +¥{pl.excessCustomerJpy.toLocaleString()}
                  {pl.excessCustomerUsd > 0 && ` + ${formatInvoiceAmount(pl.excessCustomerUsd, 'USD')}`}
                </span>
              )}
            </div>
          </div>
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              pl.urgentCustomerCount > 0
                ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Actual Costing & Profit Verification Card */}
        <div
          onClick={onSelectInvoicesTab}
          className={`cursor-pointer border rounded-xl p-3.5 sm:p-4 transition-all shadow-xs flex items-center justify-between gap-3 ${
            pl.missingCostCount > 0
              ? 'bg-amber-50/70 border-amber-300 hover:border-amber-400'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Invoice Costing &amp; P/L Status
              </span>
              {pl.missingCostCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  {pl.missingCostCount} Missing Cost
                </span>
              )}
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono text-slate-900 tabular-nums">
              {pl.costEnteredCount} / {pl.confirmedShipmentsCount} Costed
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Enter ocean freight, drayage &amp; penalties inside each Freight Invoice (USD/JPY + custom FX)
            </div>
          </div>
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              pl.missingCostCount > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <Calculator className="w-5 h-5" />
          </div>
        </div>
      </div>
    </div>
  );
};
