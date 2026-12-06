import React, { useState, useMemo, useEffect } from 'react';
import {
  BookingConfirmation,
  FreightInvoice,
  Quotation,
  ShippingLinePayment,
  PaymentTransaction,
  ActiveTab,
} from '../types';
import {
  computeCustomerInvoiceFinance,
  computeInvoiceProfitLoss,
  computeOverallProfitLossSummary,
  computeShippingPaymentFinance,
} from '../utils/interconnection';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  Download,
  Calculator,
  Eye,
  PlusCircle,
  Search,
  Anchor,
  ArrowRight,
  Plus,
  Receipt,
  Ship,
  X,
} from 'lucide-react';

export interface OwnerSimpleDashboardProps {
  bookings: BookingConfirmation[];
  invoices: FreightInvoice[];
  quotations: Quotation[];
  shippingPayments: ShippingLinePayment[];
  onSaveInvoice: (invoice: FreightInvoice) => void;
  onEditCosting: (invoice: FreightInvoice) => void;
  onViewInvoice: (invoice: FreightInvoice) => void;
  onOpenTeamReport: () => void;
  onCreateBooking: () => void;
  onCreateInvoice: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

type OwnerLang = 'en' | 'hi';
type OwnerSubTab = 'action_today' | 'received_log' | 'shipment_pl' | 'carrier_due';
type PlListFilter = 'ALL' | 'PROFIT' | 'LOSS' | 'NO_COST';

const COPY = {
  en: {
    pageTitle: 'Easy Business Summary',
    pageSubtitle:
      'Clear answers for your business: How much profit you made, who paid, and who is late.',
    downloadPdf: 'Download Simple PDF Report',
    netProfitTitle: 'Your Net Profit',
    netLossTitle: 'Your Net Loss',
    formulaText: 'Customer Bills − Shipping Line Cost = Net Result',
    receivedTitle: 'Money Received in Bank',
    receivedSub: 'Collected from customers so far',
    pendingTitle: 'Money Yet to Collect',
    overdueSub: 'Overdue / Late right now',
    dueSoonSub: 'Due within 5 days',
    carrierDueTitle: 'To Pay Shipping Lines',
    carrierPaidSub: 'Already paid to shipping lines',
    tabToday: 'Late & Urgent Money',
    tabReceived: 'Received Payments',
    tabShipmentPL: 'Each Shipment Profit / Loss',
    tabCarrier: 'Shipping Line Bills',
    collectBtn: 'Record Payment',
    viewBillBtn: 'View Bill',
    fixCostBtn: 'Add Shipping Cost',
    customerBill: 'Customer Bill',
    shippingCost: 'Shipping Cost',
    profitLabel: 'Profit',
    lossLabel: 'Loss',
    costPendingLabel: 'Cost Not Added Yet',
    missingCostWarn: 'shipments are missing Shipping Line Cost. Add cost to see exact profit.',
    noOverdueTitle: 'Great news — zero customers are overdue right now.',
    noOverdueDesc: 'All customer payments are on time.',
    searchPlaceholder: 'Search customer name, booking #, or invoice #...',
    all: 'All',
    onlyProfit: 'Profit Only',
    onlyLoss: 'Loss Only',
    missingCostFilter: 'Cost Missing',
    newBooking: 'New Booking',
    newInvoice: 'New Invoice',
    allInvoices: 'Open All Invoices',
    customerPayPage: 'Open Customer Payments',
    shippingPayPage: 'Open Shipping Bills',
  },
  hi: {
    pageTitle: 'Business Ka Aasan Hisaab (Owner View)',
    pageSubtitle:
      'Seedha aur aasan hisaab: Kitna munafa hua, kitna paisa aa gaya, aur kis customer ka paisa baaki ya late hai.',
    downloadPdf: 'Aasan PDF Report Nikalein',
    netProfitTitle: 'Aapka Shuddh Munafa (Profit)',
    netLossTitle: 'Aapka Nuksaan (Loss)',
    formulaText: 'Customer Bill − Shipping Kharcha = Aapka Bachaa / Nuksaan',
    receivedTitle: 'Bank Mein Paisa Aa Gaya',
    receivedSub: 'Ab tak customers se mila paisa',
    pendingTitle: 'Customers Se Lena Baaki Hai',
    overdueSub: 'Late / Overdue paisa (turant maangein)',
    dueSoonSub: 'Agle 5 din mein due hai',
    carrierDueTitle: 'Shipping Line Ko Dena Baaki',
    carrierPaidSub: 'Shipping line ko ab tak diya gaya',
    tabToday: 'Late & Urgent Paisa',
    tabReceived: 'Aaya Hua Paisa',
    tabShipmentPL: 'Har Shipment Ka Profit / Loss',
    tabCarrier: 'Shipping Line Bills',
    collectBtn: 'Paisa Jama Karein',
    viewBillBtn: 'Bill Dekhein',
    fixCostBtn: 'Kharcha Daalein',
    customerBill: 'Customer Bill',
    shippingCost: 'Shipping Kharcha',
    profitLabel: 'Munafa (Profit)',
    lossLabel: 'Nuksaan (Loss)',
    costPendingLabel: 'Kharcha Baaki Hai',
    missingCostWarn: 'shipments ka Shipping Line kharcha abhi nahi dala hai. Sahi munafa dekhne ke liye kharcha daalein.',
    noOverdueTitle: 'Bahut badhiya — kisi bhi customer ka paisa late (overdue) nahi hai.',
    noOverdueDesc: 'Sabhi customers ke payments time par hain.',
    searchPlaceholder: 'Customer ka naam, booking number, ya invoice number likhein...',
    all: 'Sabhi',
    onlyProfit: 'Sirf Munafa',
    onlyLoss: 'Sirf Nuksaan',
    missingCostFilter: 'Kharcha Missing',
    newBooking: 'Nayi Booking',
    newInvoice: 'Naya Invoice',
    allInvoices: 'Saare Invoices Dekhein',
    customerPayPage: 'Customer Payment Page',
    shippingPayPage: 'Shipping Line Payment Page',
  },
};

export const OwnerSimpleDashboard: React.FC<OwnerSimpleDashboardProps> = ({
  bookings,
  invoices,
  quotations,
  shippingPayments,
  onSaveInvoice,
  onEditCosting,
  onViewInvoice,
  onOpenTeamReport,
  onCreateBooking,
  onCreateInvoice,
  onNavigateTab,
}) => {
  const [ownerLang, setOwnerLang] = useState<OwnerLang>(() => {
    try {
      const saved = localStorage.getItem('ytl_owner_lang_v1');
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const [subTab, setSubTab] = useState<OwnerSubTab>('action_today');
  const [searchTerm, setSearchTerm] = useState('');
  const [plFilter, setPlFilter] = useState<PlListFilter>('ALL');

  // Quick collect modal inside Owner View so owner doesn't have to switch pages
  const [collectingInvoice, setCollectingInvoice] = useState<FreightInvoice | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectDate, setCollectDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [collectMethod, setCollectMethod] = useState<string>('Bank Transfer (SMBC)');

  useEffect(() => {
    if (!collectingInvoice) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCollectingInvoice(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [collectingInvoice]);

  const text = COPY[ownerLang];

  const handleChangeLang = (lang: OwnerLang) => {
    setOwnerLang(lang);
    try {
      localStorage.setItem('ytl_owner_lang_v1', lang);
    } catch {
      // ignore
    }
  };

  const summary = useMemo(
    () => computeOverallProfitLossSummary(quotations, invoices, shippingPayments),
    [quotations, invoices, shippingPayments]
  );

  const enrichedInvoices = useMemo(() => {
    return invoices.map((inv) => ({
      invoice: inv,
      finance: computeCustomerInvoiceFinance(inv),
      pl: computeInvoiceProfitLoss(inv, shippingPayments),
    }));
  }, [invoices, shippingPayments]);

  const overdueRows = useMemo(
    () =>
      enrichedInvoices
        .filter(
          ({ finance }) =>
            finance.outstandingJpy > 0 &&
            (finance.deadlineInfo.isOverdue || finance.displayStatus === 'Overdue')
        )
        .sort(
          (a, b) =>
            (a.finance.deadlineInfo.diffDays ?? 0) - (b.finance.deadlineInfo.diffDays ?? 0)
        ),
    [enrichedInvoices]
  );

  const dueSoonRows = useMemo(
    () =>
      enrichedInvoices
        .filter(
          ({ finance }) =>
            finance.outstandingJpy > 0 &&
            !finance.deadlineInfo.isOverdue &&
            finance.displayStatus !== 'Overdue' &&
            finance.deadlineInfo.isApproaching
        )
        .sort(
          (a, b) =>
            (a.finance.deadlineInfo.diffDays ?? 99) - (b.finance.deadlineInfo.diffDays ?? 99)
        ),
    [enrichedInvoices]
  );

  const urgentRows = useMemo(() => [...overdueRows, ...dueSoonRows], [overdueRows, dueSoonRows]);

  const receivedRows = useMemo(
    () =>
      enrichedInvoices
        .filter(({ finance }) => finance.receivedJpy > 0)
        .sort((a, b) => {
          const da = a.invoice.lastPaymentDate || a.invoice.date || '';
          const db = b.invoice.lastPaymentDate || b.invoice.date || '';
          return db.localeCompare(da);
        }),
    [enrichedInvoices]
  );

  const missingCostRows = useMemo(
    () => enrichedInvoices.filter(({ pl }) => !pl.hasCostEntered),
    [enrichedInvoices]
  );

  const overdueTotalJpy = useMemo(
    () => overdueRows.reduce((s, r) => s + r.finance.outstandingJpy, 0),
    [overdueRows]
  );

  const dueSoonTotalJpy = useMemo(
    () => dueSoonRows.reduce((s, r) => s + r.finance.outstandingJpy, 0),
    [dueSoonRows]
  );

  const collectionPct =
    summary.totalRevenueJpy > 0
      ? Math.min(100, Math.round((summary.collectedCustomerJpy / summary.totalRevenueJpy) * 100))
      : 0;

  const carrierRows = useMemo(
    () =>
      shippingPayments
        .map((p) => ({
          payment: p,
          finance: computeShippingPaymentFinance(p),
        }))
        .sort((a, b) => {
          const aDue = a.finance.outstandingJpy > 0 ? 0 : 1;
          const bDue = b.finance.outstandingJpy > 0 ? 0 : 1;
          if (aDue !== bDue) return aDue - bDue;
          return (a.payment.paymentDeadline || '9999-12-31').localeCompare(
            b.payment.paymentDeadline || '9999-12-31'
          );
        }),
    [shippingPayments]
  );

  const filteredShipmentRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedInvoices.filter(({ invoice, pl }) => {
      if (plFilter === 'PROFIT' && (!pl.hasCostEntered || pl.isLoss)) return false;
      if (plFilter === 'LOSS' && !pl.isLoss) return false;
      if (plFilter === 'NO_COST' && pl.hasCostEntered) return false;

      if (!q) return true;
      return (
        invoice.customerName.toLowerCase().includes(q) ||
        invoice.invoiceNo.toLowerCase().includes(q) ||
        (invoice.bookingNo || '').toLowerCase().includes(q) ||
        (invoice.portTo || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedInvoices, searchTerm, plFilter]);

  const openQuickCollect = (inv: FreightInvoice) => {
    const fin = computeCustomerInvoiceFinance(inv);
    setCollectingInvoice(inv);
    setCollectAmount(fin.outstandingJpy);
    setCollectDate(new Date().toISOString().slice(0, 10));
    setCollectMethod('Bank Transfer (SMBC)');
  };

  const handleSaveQuickCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingInvoice) return;
    const prevFin = computeCustomerInvoiceFinance(collectingInvoice);
    const addAmt = Math.max(0, Math.round(Number(collectAmount) || 0));
    if (addAmt <= 0) {
      setCollectingInvoice(null);
      return;
    }
    const newReceived = Math.min(prevFin.totalJpy, prevFin.receivedJpy + addAmt);
    const newOutstanding = Math.max(0, prevFin.totalJpy - newReceived);
    const newTx: PaymentTransaction = {
      id: `cpay-${Date.now()}`,
      date: collectDate,
      amountJpy: addAmt,
      method: collectMethod,
      notes: 'Recorded from Owner View',
    };
    const draft: FreightInvoice = {
      ...collectingInvoice,
      amountReceivedJpy: newReceived,
      outstandingBalanceJpy: newOutstanding,
      lastPaymentDate: collectDate,
      paymentHistory: [...(collectingInvoice.paymentHistory || []), newTx],
      updatedAt: new Date().toISOString(),
    };
    const nextFin = computeCustomerInvoiceFinance(draft);
    draft.status = nextFin.invoiceStatus;
    onSaveInvoice(draft);
    setCollectingInvoice(null);
  };

  return (
    <div className="space-y-6">
      {/* 1. CLEAN HEADER BANNER & READING LANGUAGE HELPER */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 font-medium">
            {bookings.length} Bookings · {invoices.length} Invoices · {quotations.length} Quotations
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
            {text.pageTitle}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">{text.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Plain Language Toggle: Simple English vs Hinglish/Hindi */}
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
            role="group"
            aria-label="Reading Language"
          >
            <button
              type="button"
              onClick={() => handleChangeLang('en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                ownerLang === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Simple English
            </button>
            <button
              type="button"
              onClick={() => handleChangeLang('hi')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                ownerLang === 'hi'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              आसान Hindi / Hinglish
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenTeamReport}
            className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{text.downloadPdf}</span>
          </button>
        </div>
      </div>

      {/* 2. THE 4 BIG SIMPLE QUESTION CARDS (Single-level elevation, clean typography) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Net Profit / Loss with Simple Equation */}
        <div
          className={`rounded-xl p-5 border flex flex-col justify-between gap-3 ${
            summary.netProfitLossJpy >= 0
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-rose-50/50 border-rose-200'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">
                {summary.netProfitLossJpy >= 0 ? text.netProfitTitle : text.netLossTitle}
              </span>
              {summary.netProfitLossJpy >= 0 ? (
                <TrendingUp className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : (
                <TrendingDown className="w-5 h-5 text-rose-700 shrink-0" />
              )}
            </div>

            <div
              className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums ${
                summary.netProfitLossJpy >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {summary.netProfitLossJpy >= 0 ? '+' : '-'}¥
              {Math.abs(summary.netProfitLossJpy).toLocaleString()}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200/80 text-xs text-slate-700 space-y-1">
            <div className="flex items-center justify-between">
              <span>{text.customerBill}:</span>
              <strong className="font-mono tabular-nums">
                ¥{summary.totalRevenueJpy.toLocaleString()}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span>{text.shippingCost}:</span>
              <strong className="font-mono tabular-nums text-amber-800">
                − ¥{summary.totalCostJpy.toLocaleString()}
              </strong>
            </div>
            <div className="text-[11px] text-slate-500 pt-0.5">{text.formulaText}</div>
          </div>
        </div>

        {/* Card 2: Money Received */}
        <button
          type="button"
          onClick={() => setSubTab('received_log')}
          className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="space-y-1.5 w-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">{text.receivedTitle}</span>
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-700 tabular-nums">
              ¥{summary.collectedCustomerJpy.toLocaleString()}
            </div>
            <div className="text-xs text-slate-600">{text.receivedSub}</div>
          </div>

          <div className="w-full pt-3 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                {receivedRows.length} / {invoices.length} invoices
              </span>
              <strong className="font-mono text-emerald-700">{collectionPct}% Paid</strong>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
          </div>
        </button>

        {/* Card 3: Money Pending & Overdue */}
        <button
          type="button"
          onClick={() => setSubTab('action_today')}
          className={`text-left border rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors ${
            overdueRows.length > 0
              ? 'bg-rose-50/40 border-rose-300 hover:border-rose-400'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="space-y-1.5 w-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">{text.pendingTitle}</span>
              <AlertTriangle
                className={`w-5 h-5 shrink-0 ${
                  overdueRows.length > 0 ? 'text-rose-600' : 'text-amber-600'
                }`}
              />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
              ¥{summary.pendingCustomerJpy.toLocaleString()}
            </div>
          </div>

          <div className="w-full pt-3 border-t border-slate-200/70 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className={overdueRows.length > 0 ? 'text-rose-700 font-bold' : 'text-slate-600'}>
                {text.overdueSub}:
              </span>
              <strong
                className={`font-mono tabular-nums ${
                  overdueRows.length > 0 ? 'text-rose-700' : 'text-slate-700'
                }`}
              >
                ¥{overdueTotalJpy.toLocaleString()} ({overdueRows.length})
              </strong>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>{text.dueSoonSub}:</span>
              <strong className="font-mono tabular-nums text-amber-800">
                ¥{dueSoonTotalJpy.toLocaleString()} ({dueSoonRows.length})
              </strong>
            </div>
          </div>
        </button>

        {/* Card 4: Shipping Line Payables */}
        <button
          type="button"
          onClick={() => setSubTab('carrier_due')}
          className="text-left bg-white border border-slate-200 hover:border-sky-300 rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="space-y-1.5 w-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">{text.carrierDueTitle}</span>
              <Anchor className="w-5 h-5 text-sky-700 shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
              ¥{summary.pendingShippingLineJpy.toLocaleString()}
            </div>
          </div>

          <div className="w-full pt-3 border-t border-slate-100 space-y-1 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>{text.carrierPaidSub}:</span>
              <strong className="font-mono tabular-nums text-slate-800">
                ¥{summary.paidShippingLineJpy.toLocaleString()}
              </strong>
            </div>
            {summary.urgentShippingLineCount > 0 ? (
              <div className="text-rose-700 font-bold">
                {summary.urgentShippingLineCount} carrier bill(s) due soon / overdue
              </div>
            ) : (
              <div className="text-emerald-700 font-medium">All carrier deadlines on track</div>
            )}
          </div>
        </button>
      </div>

      {/* Warning Notice if Shipping Costs are missing on any shipment */}
      {missingCostRows.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-sm text-amber-950">
            <Calculator className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <strong className="font-bold">{missingCostRows.length}</strong> {text.missingCostWarn}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubTab('shipment_pl');
              setPlFilter('NO_COST');
            }}
            className="px-4 py-2 text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white rounded-lg whitespace-nowrap shrink-0"
          >
            {text.fixCostBtn} ({missingCostRows.length})
          </button>
        </div>
      )}

      {/* 3. DETAIL TABS FOR EASY BROWSING */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('action_today')}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'action_today'
                  ? 'bg-rose-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {text.tabToday} ({urgentRows.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('received_log')}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'received_log'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {text.tabReceived} ({receivedRows.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('shipment_pl')}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'shipment_pl'
                  ? 'bg-sky-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>
                {text.tabShipmentPL} ({invoices.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('carrier_due')}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'carrier_due'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Anchor className="w-3.5 h-3.5" />
              <span>
                {text.tabCarrier} ({carrierRows.length})
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenTeamReport}
            className="text-xs font-bold text-sky-700 hover:text-sky-900 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>{text.downloadPdf}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* SUB-TAB 1: OVERDUE & URGENT PAYMENTS TODAY */}
        {subTab === 'action_today' && (
          <div className="divide-y divide-slate-200">
            {urgentRows.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <div className="text-base font-bold text-slate-900">{text.noOverdueTitle}</div>
                <p className="text-sm text-slate-500">{text.noOverdueDesc}</p>
              </div>
            ) : (
              urgentRows.map(({ invoice, finance }) => {
                const isOverdue =
                  finance.deadlineInfo.isOverdue || finance.displayStatus === 'Overdue';
                return (
                  <div
                    key={invoice.id}
                    className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isOverdue ? 'bg-rose-50/40' : 'bg-amber-50/30'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            isOverdue
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-200 text-amber-950'
                          }`}
                        >
                          {finance.deadlineInfo.badgeLabel}
                        </span>
                        <span className="text-base font-bold text-slate-900">
                          {invoice.customerName}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Invoice #{invoice.invoiceNo} · Booking {invoice.bookingNo || 'Manual'} ·{' '}
                        {invoice.portFrom} → {invoice.portTo} · Due Date:{' '}
                        <strong className="font-mono text-slate-900">
                          {invoice.paymentDueDate || 'Not set'}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 shrink-0">
                      <div className="text-left md:text-right">
                        <div className="text-[11px] text-slate-500">
                          Bill: ¥{finance.totalJpy.toLocaleString()} · Paid: ¥
                          {finance.receivedJpy.toLocaleString()}
                        </div>
                        <div className="text-lg font-mono font-extrabold text-rose-700 tabular-nums">
                          Due: ¥{finance.outstandingJpy.toLocaleString()}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openQuickCollect(invoice)}
                          className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>{text.collectBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewInvoice(invoice)}
                          className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{text.viewBillBtn}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* SUB-TAB 2: RECEIVED PAYMENTS LOG */}
        {subTab === 'received_log' && (
          <div className="divide-y divide-slate-200">
            {receivedRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No customer payments recorded yet.
              </div>
            ) : (
              receivedRows.map(({ invoice, finance }) => (
                <div
                  key={invoice.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          finance.displayStatus === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {finance.displayStatus}
                      </span>
                      <span className="text-base font-bold text-slate-900">
                        {invoice.customerName}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Invoice #{invoice.invoiceNo} · Booking {invoice.bookingNo || 'Manual'} · Date:{' '}
                      <strong className="font-mono">
                        {invoice.lastPaymentDate || invoice.date}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-left md:text-right">
                      <div className="text-lg font-mono font-extrabold text-emerald-700 tabular-nums">
                        +¥{finance.receivedJpy.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Total Bill: ¥{finance.totalJpy.toLocaleString()}
                        {finance.outstandingJpy > 0
                          ? ` · Remaining: ¥${finance.outstandingJpy.toLocaleString()}`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewInvoice(invoice)}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{text.viewBillBtn}</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* SUB-TAB 3: EACH SHIPMENT SIMPLE PROFIT / LOSS */}
        {subTab === 'shipment_pl' && (
          <div>
            <div className="p-3 sm:p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={text.searchPlaceholder}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: text.all },
                  { id: 'PROFIT', label: text.onlyProfit },
                  { id: 'LOSS', label: text.onlyLoss },
                  { id: 'NO_COST', label: `${text.missingCostFilter} (${missingCostRows.length})` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlFilter(opt.id as PlListFilter)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      plFilter === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredShipmentRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No shipments match your search.
                </div>
              ) : (
                filteredShipmentRows.map(({ invoice, finance, pl }) => (
                  <div
                    key={invoice.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">
                          {invoice.customerName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            finance.displayStatus === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : finance.displayStatus === 'Overdue'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {finance.displayStatus}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Invoice #{invoice.invoiceNo} · Booking {invoice.bookingNo || 'Manual'} ·{' '}
                        {invoice.portFrom} → {invoice.portTo} · {invoice.date}
                      </div>
                    </div>

                    {/* Clear 3-number Profit Equation per Shipment */}
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
                      <div className="grid grid-cols-3 gap-4 sm:gap-6 text-right">
                        <div>
                          <div className="text-[11px] text-slate-500">{text.customerBill}</div>
                          <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                            ¥{pl.sellingJpy.toLocaleString()}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500">{text.shippingCost}</div>
                          {pl.hasCostEntered ? (
                            <div className="text-sm font-mono font-bold text-amber-800 tabular-nums">
                              ¥{pl.actualCostJpy.toLocaleString()}
                            </div>
                          ) : (
                            <div className="text-xs font-bold text-amber-700">
                              {text.costPendingLabel}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500">
                            {pl.isLoss ? text.lossLabel : text.profitLabel}
                          </div>
                          <div
                            className={`text-sm font-mono font-extrabold tabular-nums ${
                              pl.isLoss ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {pl.netProfitLossJpy >= 0 ? '+' : '-'}¥
                            {Math.abs(pl.netProfitLossJpy).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditCosting(invoice)}
                          className="px-3 py-2 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 rounded-lg whitespace-nowrap shrink-0"
                        >
                          {pl.hasCostEntered ? 'Edit Cost' : text.fixCostBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewInvoice(invoice)}
                          className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg whitespace-nowrap shrink-0"
                        >
                          {text.viewBillBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 4: SHIPPING LINE BILLS TO PAY */}
        {subTab === 'carrier_due' && (
          <div className="divide-y divide-slate-200">
            {carrierRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No shipping line bills recorded yet.
              </div>
            ) : (
              carrierRows.map(({ payment, finance }) => (
                <div
                  key={payment.id}
                  className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    finance.outstandingJpy > 0 && finance.deadlineInfo.isUrgentRed
                      ? 'bg-rose-50/40'
                      : 'bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {payment.shippingLineName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          finance.displayStatus === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : finance.deadlineInfo.isUrgentRed
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {finance.displayStatus === 'Paid' ? 'Paid' : finance.deadlineInfo.badgeLabel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Booking {payment.bookingNo || '—'} · B/L {payment.blNo || '—'} · Deadline:{' '}
                      <strong className="font-mono">{payment.paymentDeadline || 'Not set'}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-left md:text-right">
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        Total: ¥{finance.payableJpy.toLocaleString()} · Paid: ¥
                        {finance.paidJpy.toLocaleString()}
                      </div>
                      <div
                        className={`text-base font-mono font-extrabold tabular-nums ${
                          finance.outstandingJpy > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {finance.outstandingJpy > 0
                          ? `Remaining: ¥${finance.outstandingJpy.toLocaleString()}`
                          : 'Paid in Full'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('shippingPayments')}
                      className="px-3 py-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* 4. QUICK SHORTCUTS BAR (Avoid hunting across 9 tabs) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCreateBooking}
            className="px-3.5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Ship className="w-4 h-4" />
            <span>{text.newBooking}</span>
          </button>

          <button
            type="button"
            onClick={onCreateInvoice}
            className="px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{text.newInvoice}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('invoices')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>{text.allInvoices}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('customerPayments')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{text.customerPayPage}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('shippingPayments')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Anchor className="w-3.5 h-3.5" />
            <span>{text.shippingPayPage}</span>
          </button>
        </div>
      </div>

      {/* QUICK RECORD PAYMENT MODAL INSIDE OWNER VIEW */}
      {collectingInvoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCollectingInvoice(null);
          }}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">{text.collectBtn}</h3>
                <p className="text-xs text-slate-300">
                  {collectingInvoice.customerName} · #{collectingInvoice.invoiceNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectingInvoice(null)}
                className="p-1 text-slate-400 hover:text-white rounded"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickCollect} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Amount Received (JPY)
                </label>
                <input
                  type="number"
                  min="0"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2.5 text-base font-mono font-bold border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={collectDate}
                    onChange={(e) => setCollectDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Method</label>
                  <input
                    type="text"
                    value={collectMethod}
                    onChange={(e) => setCollectMethod(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCollectingInvoice(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
