import React, { useState, useMemo, useEffect } from 'react';
import { FreightInvoice, PaymentTransaction } from '../types';
import {
  computeCustomerInvoiceFinance,
  formatInvoiceAmount,
  getLocalTodayYmd,
  isUsdOnlyInvoice,
  roundUsd,
} from '../utils/interconnection';
import { readPersistedSubState, writePersistedSubState } from '../utils/tabPersistence';
import {
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  PlusCircle,
  History,
  Calendar,
  X,
  Receipt,
  Download,
  ArrowRightLeft,
  RotateCcw,
  Wallet,
} from 'lucide-react';

interface CustomerPaymentManagementProps {
  invoices: FreightInvoice[];
  onSaveInvoice: (invoice: FreightInvoice) => void;
  onViewInvoiceDocument: (invoice: FreightInvoice) => void;
  onOpenTeamReport?: () => void;
}

export const CustomerPaymentManagement: React.FC<CustomerPaymentManagementProps> = ({
  invoices,
  onSaveInvoice,
  onViewInvoiceDocument,
  onOpenTeamReport,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [viewFilter, setViewFilter] = useState<
    'ALL' | 'PENDING_ONLY' | 'URGENT_RED' | 'PAID' | 'EXCESS_CREDIT'
  >(() =>
    readPersistedSubState(
      'ytl_cust_pay_filter_v1',
      ['ALL', 'PENDING_ONLY', 'URGENT_RED', 'PAID', 'EXCESS_CREDIT'] as const,
      'ALL'
    )
  );

  useEffect(() => {
    writePersistedSubState('ytl_cust_pay_filter_v1', viewFilter);
  }, [viewFilter]);
  const [recordingInvoice, setRecordingInvoice] = useState<FreightInvoice | null>(null);
  const [historyInvoice, setHistoryInvoice] = useState<FreightInvoice | null>(null);
  const [excessActionInvoice, setExcessActionInvoice] = useState<FreightInvoice | null>(null);

  // Payment modal fields
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payDate, setPayDate] = useState<string>(() => getLocalTodayYmd());
  const [payMethod, setPayMethod] = useState<string>('Bank Transfer (SMBC)');
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [manualDueDate, setManualDueDate] = useState<string>('');

  // Excess resolution modal fields (Apply Credit to Pending Invoice or Refund)
  const [excessMode, setExcessMode] = useState<'TRANSFER' | 'REFUND'>('TRANSFER');
  const [targetInvoiceId, setTargetInvoiceId] = useState<string>('');
  const [resolveAmount, setResolveAmount] = useState<number>(0);
  const [resolveDate, setResolveDate] = useState<string>(() => getLocalTodayYmd());
  const [resolveMethod, setResolveMethod] = useState<string>('Bank Transfer (SMBC)');
  const [resolveNotes, setResolveNotes] = useState<string>('');

  useEffect(() => {
    if (!recordingInvoice && !historyInvoice && !excessActionInvoice) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (excessActionInvoice) {
          setExcessActionInvoice(null);
        } else if (historyInvoice) {
          setHistoryInvoice(null);
        } else if (recordingInvoice) {
          setRecordingInvoice(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [recordingInvoice, historyInvoice, excessActionInvoice]);

  const enrichedInvoices = useMemo(() => {
    return invoices
      .map((inv) => ({
        invoice: inv,
        finance: computeCustomerInvoiceFinance(inv),
      }))
      .sort((a, b) => {
        // Urgent unpaid red deadlines first, then earliest due date
        const aUrgent = a.finance.deadlineInfo.isUrgentRed && a.finance.outstandingAmount > 0 ? 0 : 1;
        const bUrgent = b.finance.deadlineInfo.isUrgentRed && b.finance.outstandingAmount > 0 ? 0 : 1;
        if (aUrgent !== bUrgent) return aUrgent - bUrgent;
        return (a.invoice.paymentDueDate || '9999-12-31').localeCompare(
          b.invoice.paymentDueDate || '9999-12-31'
        );
      });
  }, [invoices]);

  const metrics = useMemo(() => {
    let totalInvoiced = 0;
    let totalReceived = 0;
    let totalOutstanding = 0;
    let totalExcessJpy = 0;
    let totalInvoicedUsd = 0;
    let totalReceivedUsd = 0;
    let totalOutstandingUsd = 0;
    let totalExcessUsd = 0;
    let usdCount = 0;
    let overdueCount = 0;
    let approachingCount = 0;
    let pendingCount = 0;
    let excessCount = 0;

    enrichedInvoices.forEach(({ finance }) => {
      if (finance.isUsdInvoice) {
        usdCount += 1;
        totalInvoicedUsd += finance.totalUsd;
        totalReceivedUsd += finance.receivedUsd;
        totalOutstandingUsd += finance.outstandingUsd;
        totalExcessUsd += finance.excessUsd;
      } else {
        totalInvoiced += finance.totalJpy;
        totalReceived += finance.receivedJpy;
        totalOutstanding += finance.outstandingJpy;
        totalExcessJpy += finance.excessJpy;
      }
      if (finance.hasExcessCredit) {
        excessCount += 1;
      }
      if (finance.outstandingAmount > 0) {
        pendingCount += 1;
        if (finance.deadlineInfo.isOverdue) overdueCount += 1;
        else if (finance.deadlineInfo.isApproaching) approachingCount += 1;
      }
    });

    return {
      totalInvoiced,
      totalReceived,
      totalOutstanding,
      totalExcessJpy,
      totalInvoicedUsd: roundUsd(totalInvoicedUsd),
      totalReceivedUsd: roundUsd(totalReceivedUsd),
      totalOutstandingUsd: roundUsd(totalOutstandingUsd),
      totalExcessUsd: roundUsd(totalExcessUsd),
      hasUsd: usdCount > 0,
      overdueCount,
      approachingCount,
      pendingCount,
      excessCount,
    };
  }, [enrichedInvoices]);

  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return enrichedInvoices.filter(({ invoice, finance }) => {
      if (viewFilter === 'PENDING_ONLY' && finance.outstandingAmount <= 0) return false;
      if (
        viewFilter === 'URGENT_RED' &&
        (!finance.deadlineInfo.isUrgentRed || finance.outstandingAmount <= 0)
      ) {
        return false;
      }
      if (viewFilter === 'PAID' && finance.displayStatus !== 'Paid') return false;
      if (viewFilter === 'EXCESS_CREDIT' && !finance.hasExcessCredit) return false;

      if (!term) return true;
      return (
        invoice.invoiceNo.toLowerCase().includes(term) ||
        invoice.customerName.toLowerCase().includes(term) ||
        (invoice.bookingNo || '').toLowerCase().includes(term) ||
        (invoice.shipmentNo || '').toLowerCase().includes(term) ||
        (invoice.blNo || '').toLowerCase().includes(term)
      );
    });
  }, [enrichedInvoices, searchTerm, viewFilter]);

  const urgentItems = useMemo(
    () =>
      enrichedInvoices.filter(
        ({ finance }) => finance.deadlineInfo.isUrgentRed && finance.outstandingAmount > 0
      ),
    [enrichedInvoices]
  );

  const excessItems = useMemo(
    () => enrichedInvoices.filter(({ finance }) => finance.hasExcessCredit),
    [enrichedInvoices]
  );

  // Eligible pending invoices for same customer & same currency when transferring excess credit
  const eligibleTransferTargets = useMemo(() => {
    if (!excessActionInvoice) return [];
    const sourceIsUsd = isUsdOnlyInvoice(excessActionInvoice);
    const sourceCustomer = (excessActionInvoice.customerName || '').trim().toLowerCase();
    return enrichedInvoices.filter(({ invoice, finance }) => {
      if (invoice.id === excessActionInvoice.id) return false;
      if (finance.outstandingAmount <= 0) return false;
      if (finance.isUsdInvoice !== sourceIsUsd) return false;
      return (invoice.customerName || '').trim().toLowerCase() === sourceCustomer;
    });
  }, [excessActionInvoice, enrichedInvoices]);

  const openPaymentModal = (inv: FreightInvoice) => {
    const fin = computeCustomerInvoiceFinance(inv);
    setRecordingInvoice(inv);
    setPayAmount(fin.outstandingAmount);
    setPayDate(getLocalTodayYmd());
    setPayMethod('Bank Transfer (SMBC)');
    setPayRef('');
    setPayNotes('');
    setManualDueDate(inv.paymentDueDate || '');
  };

  const openExcessModal = (inv: FreightInvoice) => {
    const fin = computeCustomerInvoiceFinance(inv);
    const sourceIsUsd = fin.isUsdInvoice;
    const sourceCustomer = (inv.customerName || '').trim().toLowerCase();
    const candidates = enrichedInvoices.filter(
      ({ invoice, finance }) =>
        invoice.id !== inv.id &&
        finance.outstandingAmount > 0 &&
        finance.isUsdInvoice === sourceIsUsd &&
        (invoice.customerName || '').trim().toLowerCase() === sourceCustomer
    );

    setExcessActionInvoice(inv);
    setResolveDate(getLocalTodayYmd());
    setResolveMethod('Bank Transfer (SMBC)');
    setResolveNotes('');

    if (candidates.length > 0) {
      setExcessMode('TRANSFER');
      setTargetInvoiceId(candidates[0].invoice.id);
      const suggested = sourceIsUsd
        ? roundUsd(Math.min(fin.excessAmount, candidates[0].finance.outstandingAmount))
        : Math.min(fin.excessAmount, candidates[0].finance.outstandingAmount);
      setResolveAmount(suggested);
    } else {
      setExcessMode('REFUND');
      setTargetInvoiceId('');
      setResolveAmount(fin.excessAmount);
    }
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordingInvoice) return;
    const prevFin = computeCustomerInvoiceFinance(recordingInvoice);
    const isUsd = isUsdOnlyInvoice(recordingInvoice);
    const nowIso = new Date().toISOString();

    if (isUsd) {
      const addUsd = roundUsd(Math.max(0, Number(payAmount) || 0));
      const newReceivedUsd = roundUsd(prevFin.receivedUsd + addUsd);
      const newOutstandingUsd = roundUsd(Math.max(0, prevFin.totalUsd - newReceivedUsd));

      const newTx: PaymentTransaction | null =
        addUsd > 0
          ? {
              id: `cpay-${Date.now()}`,
              date: payDate,
              amountJpy: 0,
              amountUsd: addUsd,
              kind: 'PAYMENT',
              method: payMethod,
              reference: payRef.trim() || undefined,
              notes:
                payNotes.trim() ||
                (newReceivedUsd > prevFin.totalUsd
                  ? `Includes ${formatInvoiceAmount(roundUsd(newReceivedUsd - prevFin.totalUsd), 'USD')} excess credit`
                  : undefined),
            }
          : null;

      const updatedHistory = newTx
        ? [...(recordingInvoice.paymentHistory || []), newTx]
        : recordingInvoice.paymentHistory || [];

      const draftUpdated: FreightInvoice = {
        ...recordingInvoice,
        paymentDueDate: manualDueDate || recordingInvoice.paymentDueDate,
        amountReceivedUsd: newReceivedUsd,
        outstandingBalanceUsd: newOutstandingUsd,
        amountReceivedJpy: 0,
        outstandingBalanceJpy: 0,
        lastPaymentDate: addUsd > 0 ? payDate : recordingInvoice.lastPaymentDate,
        paymentHistory: updatedHistory,
        updatedAt: nowIso,
      };

      const nextFin = computeCustomerInvoiceFinance(draftUpdated);
      draftUpdated.status = nextFin.invoiceStatus;

      onSaveInvoice(draftUpdated);
      setRecordingInvoice(null);
      return;
    }

    const addAmount = Math.max(0, Math.round(Number(payAmount) || 0));
    const newReceived = prevFin.receivedJpy + addAmount;
    const newOutstanding = Math.max(0, prevFin.totalJpy - newReceived);

    const newTx: PaymentTransaction | null =
      addAmount > 0
        ? {
            id: `cpay-${Date.now()}`,
            date: payDate,
            amountJpy: addAmount,
            kind: 'PAYMENT',
            method: payMethod,
            reference: payRef.trim() || undefined,
            notes:
              payNotes.trim() ||
              (newReceived > prevFin.totalJpy
                ? `Includes ¥${(newReceived - prevFin.totalJpy).toLocaleString()} excess credit`
                : undefined),
          }
        : null;

    const updatedHistory = newTx
      ? [...(recordingInvoice.paymentHistory || []), newTx]
      : recordingInvoice.paymentHistory || [];

    const draftUpdated: FreightInvoice = {
      ...recordingInvoice,
      paymentDueDate: manualDueDate || recordingInvoice.paymentDueDate,
      amountReceivedJpy: newReceived,
      outstandingBalanceJpy: newOutstanding,
      lastPaymentDate: addAmount > 0 ? payDate : recordingInvoice.lastPaymentDate,
      paymentHistory: updatedHistory,
      updatedAt: nowIso,
    };

    const nextFin = computeCustomerInvoiceFinance(draftUpdated);
    draftUpdated.status = nextFin.invoiceStatus;

    onSaveInvoice(draftUpdated);
    setRecordingInvoice(null);
  };

  const handleSaveExcessResolution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!excessActionInvoice) return;
    const sourceFin = computeCustomerInvoiceFinance(excessActionInvoice);
    const isUsd = sourceFin.isUsdInvoice;
    const maxAllowed = sourceFin.excessAmount;
    const cleanAmt = isUsd
      ? roundUsd(Math.min(maxAllowed, Math.max(0, Number(resolveAmount) || 0)))
      : Math.min(maxAllowed, Math.max(0, Math.round(Number(resolveAmount) || 0)));

    if (cleanAmt <= 0) {
      setExcessActionInvoice(null);
      return;
    }

    const nowIso = new Date().toISOString();

    if (excessMode === 'TRANSFER') {
      const targetEntry = eligibleTransferTargets.find((x) => x.invoice.id === targetInvoiceId);
      if (!targetEntry) return;
      const targetInv = targetEntry.invoice;
      const targetFin = targetEntry.finance;

      const sourceNewReceived = isUsd
        ? roundUsd(Math.max(0, sourceFin.receivedUsd - cleanAmt))
        : Math.max(0, sourceFin.receivedJpy - cleanAmt);

      const targetNewReceived = isUsd
        ? roundUsd(targetFin.receivedUsd + cleanAmt)
        : targetFin.receivedJpy + cleanAmt;

      const sourceTx: PaymentTransaction = {
        id: `cpay-out-${Date.now()}`,
        date: resolveDate,
        amountJpy: isUsd ? 0 : -cleanAmt,
        amountUsd: isUsd ? -cleanAmt : undefined,
        kind: 'CREDIT_TRANSFER',
        method: 'Excess Credit Applied',
        reference: targetInv.invoiceNo,
        notes:
          resolveNotes.trim() ||
          `Transferred excess credit to Invoice #${targetInv.invoiceNo}`,
      };

      const targetTx: PaymentTransaction = {
        id: `cpay-in-${Date.now() + 1}`,
        date: resolveDate,
        amountJpy: isUsd ? 0 : cleanAmt,
        amountUsd: isUsd ? cleanAmt : undefined,
        kind: 'CREDIT_TRANSFER',
        method: 'Advance / Excess Credit',
        reference: excessActionInvoice.invoiceNo,
        notes:
          resolveNotes.trim() ||
          `Credit applied from Invoice #${excessActionInvoice.invoiceNo}`,
      };

      const nextSourceDraft: FreightInvoice = {
        ...excessActionInvoice,
        amountReceivedUsd: isUsd ? sourceNewReceived : excessActionInvoice.amountReceivedUsd,
        outstandingBalanceUsd: isUsd
          ? roundUsd(Math.max(0, sourceFin.totalUsd - sourceNewReceived))
          : excessActionInvoice.outstandingBalanceUsd,
        amountReceivedJpy: isUsd ? 0 : sourceNewReceived,
        outstandingBalanceJpy: isUsd ? 0 : Math.max(0, sourceFin.totalJpy - sourceNewReceived),
        paymentHistory: [...(excessActionInvoice.paymentHistory || []), sourceTx],
        updatedAt: nowIso,
      };
      nextSourceDraft.status = computeCustomerInvoiceFinance(nextSourceDraft).invoiceStatus;

      const nextTargetDraft: FreightInvoice = {
        ...targetInv,
        amountReceivedUsd: isUsd ? targetNewReceived : targetInv.amountReceivedUsd,
        outstandingBalanceUsd: isUsd
          ? roundUsd(Math.max(0, targetFin.totalUsd - targetNewReceived))
          : targetInv.outstandingBalanceUsd,
        amountReceivedJpy: isUsd ? 0 : targetNewReceived,
        outstandingBalanceJpy: isUsd ? 0 : Math.max(0, targetFin.totalJpy - targetNewReceived),
        lastPaymentDate: resolveDate,
        paymentHistory: [...(targetInv.paymentHistory || []), targetTx],
        updatedAt: nowIso,
      };
      nextTargetDraft.status = computeCustomerInvoiceFinance(nextTargetDraft).invoiceStatus;

      onSaveInvoice(nextSourceDraft);
      onSaveInvoice(nextTargetDraft);
      setExcessActionInvoice(null);
      return;
    }

    // Refund back to customer
    const refundedReceived = isUsd
      ? roundUsd(Math.max(0, sourceFin.receivedUsd - cleanAmt))
      : Math.max(0, sourceFin.receivedJpy - cleanAmt);

    const refundTx: PaymentTransaction = {
      id: `cpay-ref-${Date.now()}`,
      date: resolveDate,
      amountJpy: isUsd ? 0 : -cleanAmt,
      amountUsd: isUsd ? -cleanAmt : undefined,
      kind: 'REFUND',
      method: resolveMethod,
      notes: resolveNotes.trim() || 'Excess payment refunded to customer',
    };

    const nextSourceDraft: FreightInvoice = {
      ...excessActionInvoice,
      amountReceivedUsd: isUsd ? refundedReceived : excessActionInvoice.amountReceivedUsd,
      outstandingBalanceUsd: isUsd
        ? roundUsd(Math.max(0, sourceFin.totalUsd - refundedReceived))
        : excessActionInvoice.outstandingBalanceUsd,
      amountReceivedJpy: isUsd ? 0 : refundedReceived,
      outstandingBalanceJpy: isUsd ? 0 : Math.max(0, sourceFin.totalJpy - refundedReceived),
      paymentHistory: [...(excessActionInvoice.paymentHistory || []), refundTx],
      updatedAt: nowIso,
    };
    nextSourceDraft.status = computeCustomerInvoiceFinance(nextSourceDraft).invoiceStatus;

    onSaveInvoice(nextSourceDraft);
    setExcessActionInvoice(null);
  };

  const handleUpdateDueDateOnly = (inv: FreightInvoice, newDue: string) => {
    const fin = computeCustomerInvoiceFinance({ ...inv, paymentDueDate: newDue });
    onSaveInvoice({
      ...inv,
      paymentDueDate: newDue,
      status: fin.invoiceStatus,
      amountReceivedJpy: fin.isUsdInvoice ? 0 : fin.receivedJpy,
      outstandingBalanceJpy: fin.isUsdInvoice ? 0 : fin.outstandingJpy,
      amountReceivedUsd: fin.isUsdInvoice ? fin.receivedUsd : inv.amountReceivedUsd,
      outstandingBalanceUsd: fin.isUsdInvoice ? fin.outstandingUsd : inv.outstandingBalanceUsd,
      updatedAt: new Date().toISOString(),
    });
  };

  const statusBadgeClasses = (status: 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue') => {
    switch (status) {
      case 'Paid':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Partially Paid':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'Overdue':
        return 'bg-rose-600 text-white border-rose-700';
      default:
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Customer Payment &amp; Deadline Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track invoiced amounts, record customer receipts, manage excess advance credits, and
            monitor RED deadline alerts.
          </p>
        </div>

        {onOpenTeamReport && (
          <button
            type="button"
            onClick={onOpenTeamReport}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>Team Overdue &amp; Received PDF</span>
          </button>
        )}
      </div>

      {/* Customer Excess / Advance Credit Banner (if any customer overpaid) */}
      {excessItems.length > 0 && (
        <div className="bg-sky-50 border-2 border-sky-400 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sky-950 font-bold text-sm">
              <Wallet className="w-5 h-5 text-sky-700 shrink-0" />
              <span>
                Customer Advance / Excess Credit Held ({excessItems.length} invoice
                {excessItems.length > 1 ? 's' : ''})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setViewFilter('EXCESS_CREDIT')}
              className="px-3 py-2 sm:py-1 min-h-[40px] sm:min-h-0 text-xs font-bold bg-sky-700 text-white rounded-lg hover:bg-sky-800 shrink-0"
            >
              Show Excess Credits ({excessItems.length})
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {excessItems.slice(0, 6).map(({ invoice, finance }) => (
              <div
                key={invoice.id}
                className="bg-white border border-sky-300 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{invoice.customerName}</div>
                  <div className="text-[11px] font-mono text-slate-600 truncate">
                    #{invoice.invoiceNo} · Paid:{' '}
                    {formatInvoiceAmount(finance.receivedAmount, finance.currency)}
                  </div>
                  <div className="text-[11px] font-mono font-extrabold text-sky-800">
                    Excess Credit: +{formatInvoiceAmount(finance.excessAmount, finance.currency)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openExcessModal(invoice)}
                  className="px-2.5 py-2 min-h-[40px] sm:min-h-0 bg-sky-700 hover:bg-sky-800 text-white font-bold rounded-lg text-[11px] shrink-0 whitespace-nowrap"
                >
                  Apply / Refund
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RED Urgent Deadlines Alert Banner */}
      {urgentItems.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-400 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>
                Action Required: {urgentItems.length} Customer Payment
                {urgentItems.length > 1 ? 's' : ''} Overdue or Approaching Deadline
              </span>
            </div>
            <button
              type="button"
              onClick={() => setViewFilter('URGENT_RED')}
              className="px-3 py-2 sm:py-1 min-h-[40px] sm:min-h-0 text-xs font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700 shrink-0"
            >
              Show Urgent Only
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {urgentItems.slice(0, 6).map(({ invoice, finance }) => (
              <div
                key={invoice.id}
                className="bg-white border border-rose-300 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-rose-900 truncate">
                    {invoice.customerName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 truncate">
                    {invoice.invoiceNo} · Due:{' '}
                    <strong className="text-rose-700">{invoice.paymentDueDate}</strong>
                  </div>
                  <div className="text-[10px] font-bold text-rose-700 uppercase truncate">
                    {finance.deadlineInfo.badgeLabel} · Bal:{' '}
                    {formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openPaymentModal(invoice)}
                  className="px-3 py-2 min-h-[40px] sm:min-h-0 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[11px] shrink-0"
                >
                  Collect
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-500">
            <span>Total Invoice Amount</span>
            <DollarSign className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-xl font-mono font-bold text-slate-900 tabular-nums">
            ¥{metrics.totalInvoiced.toLocaleString()}
          </div>
          {metrics.hasUsd && (
            <div className="text-xs font-mono font-bold text-sky-700 tabular-nums">
              + {formatInvoiceAmount(metrics.totalInvoicedUsd, 'USD')} USD
            </div>
          )}
          <div className="text-[11px] text-slate-500 mt-1">{invoices.length} Total Invoices</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-emerald-700">
            <span>Amount Received</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-xl font-mono font-bold text-emerald-700 tabular-nums">
            ¥{metrics.totalReceived.toLocaleString()}
          </div>
          {metrics.hasUsd && (
            <div className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
              + {formatInvoiceAmount(metrics.totalReceivedUsd, 'USD')} USD
            </div>
          )}
          {metrics.totalExcessJpy > 0 || metrics.totalExcessUsd > 0 ? (
            <div className="text-[11px] font-bold text-sky-700 mt-1">
              Includes +¥{metrics.totalExcessJpy.toLocaleString()}
              {metrics.totalExcessUsd > 0 && ` / +${formatInvoiceAmount(metrics.totalExcessUsd, 'USD')}`} excess credit
            </div>
          ) : (
            <div className="text-[11px] text-emerald-700/80 mt-1">Collected Payments</div>
          )}
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-amber-800">
            <span>Pending Customer Balance</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-xl font-mono font-bold text-amber-800 tabular-nums">
            ¥{metrics.totalOutstanding.toLocaleString()}
          </div>
          {metrics.hasUsd && (
            <div className="text-xs font-mono font-bold text-amber-800 tabular-nums">
              + {formatInvoiceAmount(metrics.totalOutstandingUsd, 'USD')} USD
            </div>
          )}
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics.pendingCount} Pending Invoice{metrics.pendingCount !== 1 ? 's' : ''}
          </div>
        </div>

        <div
          className={`rounded-xl p-4 shadow-2xs border ${
            metrics.overdueCount + metrics.approachingCount > 0
              ? 'bg-rose-50 border-rose-300'
              : metrics.excessCount > 0
              ? 'bg-sky-50 border-sky-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-rose-800">
            <span>Deadline Alerts (RED)</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-xl font-mono font-black text-rose-700 tabular-nums">
            {metrics.overdueCount + metrics.approachingCount}
          </div>
          <div className="text-[11px] text-rose-700 font-semibold mt-1">
            {metrics.overdueCount} Overdue · {metrics.approachingCount} Due Soon (≤5d)
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search customer, invoice #, booking #, shipment #, or B/L #..."
              className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: 'ALL', label: `All (${enrichedInvoices.length})` },
              { id: 'PENDING_ONLY', label: `Pending (${metrics.pendingCount})` },
              {
                id: 'URGENT_RED',
                label: `Urgent (${urgentItems.length})`,
              },
              {
                id: 'PAID',
                label: `Paid (${enrichedInvoices.filter((x) => x.finance.displayStatus === 'Paid').length})`,
              },
              ...(metrics.excessCount > 0
                ? [{ id: 'EXCESS_CREDIT', label: `Excess Credit (${metrics.excessCount})` }]
                : []),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id as typeof viewFilter)}
                className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg font-bold transition-colors text-center ${
                  viewFilter === tab.id
                    ? tab.id === 'URGENT_RED'
                      ? 'bg-rose-600 text-white'
                      : 'bg-sky-700 text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile App Cards (< md) */}
        <div className="block md:hidden divide-y divide-slate-200">
          {filteredList.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              No customer payment records match your filter.
            </div>
          ) : (
            filteredList.map(({ invoice, finance }) => {
              const isRed = finance.deadlineInfo.isUrgentRed && finance.outstandingAmount > 0;
              return (
                <div
                  key={invoice.id}
                  className={`p-4 space-y-3 ${
                    isRed
                      ? 'bg-rose-50/70'
                      : finance.hasExcessCredit
                      ? 'bg-sky-50/40'
                      : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-sky-900 text-sm flex items-center gap-1.5 flex-wrap">
                        <Receipt className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>{invoice.invoiceNo}</span>
                        {finance.isUsdInvoice && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            USD
                          </span>
                        )}
                        {finance.hasExcessCredit && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-700 text-white text-[10px] font-bold">
                            +{formatInvoiceAmount(finance.excessAmount, finance.currency)} Credit
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                        {invoice.customerName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        BK: {invoice.bookingNo || '—'} · BL: {invoice.blNo || '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {invoice.portFrom} → {invoice.portTo}
                        {invoice.updatedByName ? ` · By ${invoice.updatedByName}` : ''}
                      </div>
                    </div>
                    <span
                      className={`inline-block px-2.5 py-1 text-[11px] font-bold rounded-md border shrink-0 ${statusBadgeClasses(
                        finance.displayStatus
                      )}`}
                    >
                      {finance.displayStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-slate-500">
                        Invoiced
                      </div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                        {formatInvoiceAmount(finance.totalAmount, finance.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">
                        Received
                      </div>
                      <div className="font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                        {formatInvoiceAmount(finance.receivedAmount, finance.currency)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">
                        {finance.hasExcessCredit ? 'Excess Credit' : 'Balance'}
                      </div>
                      <div
                        className={`font-mono font-extrabold tabular-nums mt-0.5 ${
                          finance.hasExcessCredit
                            ? 'text-sky-700'
                            : finance.outstandingAmount > 0
                            ? 'text-rose-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {finance.hasExcessCredit
                          ? `+${formatInvoiceAmount(finance.excessAmount, finance.currency)}`
                          : formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Payment Deadline
                      </label>
                      <input
                        type="date"
                        value={invoice.paymentDueDate || ''}
                        onChange={(e) => handleUpdateDueDateOnly(invoice, e.target.value)}
                        className={`w-full px-2.5 py-2 text-base sm:text-xs font-mono rounded-lg border min-h-[40px] ${
                          isRed
                            ? 'border-rose-500 bg-rose-100 text-rose-900 font-bold'
                            : 'border-slate-300 bg-white text-slate-800'
                        }`}
                      />
                    </div>
                    <div className="text-right pt-4 shrink-0">
                      <span
                        className={`inline-block text-[11px] font-bold px-2 py-1 rounded ${
                          isRed ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {finance.deadlineInfo.badgeLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openPaymentModal(invoice)}
                      className={`flex-1 min-h-[44px] px-3 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 ${
                        finance.outstandingAmount > 0
                          ? isRed
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-sky-700 hover:bg-sky-800 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>{finance.outstandingAmount > 0 ? 'Record Payment' : 'Add Receipt'}</span>
                    </button>
                    {finance.hasExcessCredit && (
                      <button
                        type="button"
                        onClick={() => openExcessModal(invoice)}
                        className="min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Apply Credit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setHistoryInvoice(invoice)}
                      className="min-h-[44px] min-w-[44px] px-3 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 flex items-center justify-center"
                      title="Payment History"
                      aria-label="Payment History"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewInvoiceDocument(invoice)}
                      className="min-h-[44px] px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
                    >
                      Invoice
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-3 font-bold">Invoice &amp; Shipment Refs</th>
                <th className="py-3 px-3 font-bold">Customer</th>
                <th className="py-3 px-3 font-bold text-right">Invoice Amount</th>
                <th className="py-3 px-3 font-bold text-right">Amount Received</th>
                <th className="py-3 px-3 font-bold text-right">Outstanding / Excess</th>
                <th className="py-3 px-3 font-bold">Payment Deadline</th>
                <th className="py-3 px-3 font-bold">Status</th>
                <th className="py-3 px-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No customer payment records match your filter.
                  </td>
                </tr>
              ) : (
                filteredList.map(({ invoice, finance }) => {
                  const isRed = finance.deadlineInfo.isUrgentRed && finance.outstandingAmount > 0;
                  return (
                    <tr
                      key={invoice.id}
                      className={`transition-colors ${
                        isRed
                          ? 'bg-rose-50/70 hover:bg-rose-100/70'
                          : finance.hasExcessCredit
                          ? 'bg-sky-50/40 hover:bg-sky-50/70'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-sky-900 flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5 text-sky-600" />
                          <span>{invoice.invoiceNo}</span>
                          {finance.isUsdInvoice && (
                            <span className="px-1 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                              USD
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-500 mt-0.5">
                          BK: {invoice.bookingNo || '—'} · BL: {invoice.blNo || '—'}
                        </div>
                        {invoice.shipmentNo && (
                          <div className="text-[10px] font-mono text-slate-500">
                            SHP: {invoice.shipmentNo}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{invoice.customerName}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {invoice.portFrom} → {invoice.portTo}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatInvoiceAmount(finance.totalAmount, finance.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {formatInvoiceAmount(finance.receivedAmount, finance.currency)}
                        {invoice.lastPaymentDate && (
                          <div className="text-[10px] font-normal text-slate-500">
                            Last: {invoice.lastPaymentDate}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold tabular-nums">
                        <span
                          className={
                            finance.outstandingAmount > 0 ? 'text-rose-700' : 'text-emerald-700'
                          }
                        >
                          {formatInvoiceAmount(finance.outstandingAmount, finance.currency)}
                        </span>
                        {finance.hasExcessCredit && (
                          <div className="mt-0.5">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-sky-700 text-white text-[10px] font-bold">
                              +{formatInvoiceAmount(finance.excessAmount, finance.currency)} Credit
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={invoice.paymentDueDate || ''}
                            onChange={(e) => handleUpdateDueDateOnly(invoice, e.target.value)}
                            className={`px-2 py-1 text-xs font-mono rounded border ${
                              isRed
                                ? 'border-rose-500 bg-rose-100 text-rose-900 font-bold'
                                : 'border-slate-300 bg-white text-slate-800'
                            }`}
                            title="Manually edit customer payment deadline"
                          />
                        </div>
                        <div
                          className={`text-[10.5px] mt-1 font-bold ${
                            isRed ? 'text-rose-700' : 'text-slate-500'
                          }`}
                        >
                          {finance.deadlineInfo.badgeLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2.5 py-1 text-[11px] font-bold rounded border ${statusBadgeClasses(
                            finance.displayStatus
                          )}`}
                        >
                          {finance.displayStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {finance.hasExcessCredit && (
                            <button
                              type="button"
                              onClick={() => openExcessModal(invoice)}
                              className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-sky-700 hover:bg-sky-800 text-white flex items-center gap-1 whitespace-nowrap"
                              title="Apply excess credit to another pending invoice or refund customer"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Apply / Refund</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openPaymentModal(invoice)}
                            className={`px-2.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 whitespace-nowrap ${
                              finance.outstandingAmount > 0
                                ? isRed
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                  : 'bg-sky-700 hover:bg-sky-800 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>
                              {finance.outstandingAmount > 0 ? 'Record Payment' : 'Add Receipt'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryInvoice(invoice)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200"
                            title="Payment History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewInvoiceDocument(invoice)}
                            className="px-2 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
                          >
                            Invoice
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {recordingInvoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRecordingInvoice(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="font-bold text-sm">Record Customer Payment</h3>
                <p className="text-[11px] text-slate-300 font-mono truncate">
                  {recordingInvoice.invoiceNo} · {recordingInvoice.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecordingInvoice(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg"
                aria-label="Close payment modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePayment}
              className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1"
            >
              {(() => {
                const fin = computeCustomerInvoiceFinance(recordingInvoice);
                const addVal = fin.isUsdInvoice
                  ? roundUsd(Math.max(0, Number(payAmount) || 0))
                  : Math.max(0, Math.round(Number(payAmount) || 0));
                const projectedReceived = fin.isUsdInvoice
                  ? roundUsd(fin.receivedAmount + addVal)
                  : fin.receivedAmount + addVal;
                const projectedBal = fin.isUsdInvoice
                  ? roundUsd(Math.max(0, fin.totalAmount - projectedReceived))
                  : Math.max(0, fin.totalAmount - projectedReceived);
                const projectedExcess = fin.isUsdInvoice
                  ? roundUsd(Math.max(0, projectedReceived - fin.totalAmount))
                  : Math.max(0, projectedReceived - fin.totalAmount);
                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Invoice Total</div>
                        <div className="font-mono font-bold text-slate-900">
                          {formatInvoiceAmount(fin.totalAmount, fin.currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Already Paid</div>
                        <div className="font-mono font-bold text-emerald-700">
                          {formatInvoiceAmount(fin.receivedAmount, fin.currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">
                          {projectedExcess > 0 ? 'Excess Credit' : 'After This Pay'}
                        </div>
                        <div
                          className={`font-mono font-extrabold ${
                            projectedExcess > 0
                              ? 'text-sky-700'
                              : projectedBal > 0
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {projectedExcess > 0
                            ? `+${formatInvoiceAmount(projectedExcess, fin.currency)}`
                            : formatInvoiceAmount(projectedBal, fin.currency)}
                        </div>
                      </div>
                    </div>

                    {projectedExcess > 0 && (
                      <div className="p-2.5 bg-sky-50 border border-sky-300 rounded-lg text-[11px] text-sky-900">
                        Customer paid{' '}
                        <strong className="font-mono">
                          +{formatInvoiceAmount(projectedExcess, fin.currency)}
                        </strong>{' '}
                        extra. This invoice will be marked <strong>Paid</strong> and the excess
                        credit will be saved so you can apply it to their next invoice or refund it.
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Amount Received Now ({isUsdOnlyInvoice(recordingInvoice) ? 'USD' : 'JPY'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={isUsdOnlyInvoice(recordingInvoice) ? '0.01' : '1'}
                    value={payAmount}
                    onChange={(e) =>
                      setPayAmount(
                        isUsdOnlyInvoice(recordingInvoice)
                          ? parseFloat(e.target.value) || 0
                          : parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-sky-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Receipt Date
                  </label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-rose-600" />
                  <span>Payment Due Date / Deadline</span>
                </label>
                <input
                  type="date"
                  value={manualDueDate}
                  onChange={(e) => setManualDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Bank / Slip Ref
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Optional ref #"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional payment note"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRecordingInvoice(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Save Payment &amp; Balance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Excess Credit Modal (Transfer to Customer Pending Invoice or Refund) */}
      {excessActionInvoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExcessActionInvoice(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-sky-900 text-white flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="font-bold text-sm">Manage Customer Excess / Advance Credit</h3>
                <p className="text-[11px] text-sky-200 font-mono truncate">
                  {excessActionInvoice.invoiceNo} · {excessActionInvoice.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExcessActionInvoice(null)}
                className="p-2 text-sky-200 hover:text-white rounded-lg"
                aria-label="Close excess modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveExcessResolution}
              className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1"
            >
              {(() => {
                const fin = computeCustomerInvoiceFinance(excessActionInvoice);
                return (
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-sky-900">
                        Available Excess Credit
                      </div>
                      <div className="text-lg font-mono font-extrabold text-sky-800">
                        +{formatInvoiceAmount(fin.excessAmount, fin.currency)}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-600 font-mono">
                      <div>Bill: {formatInvoiceAmount(fin.totalAmount, fin.currency)}</div>
                      <div>Paid: {formatInvoiceAmount(fin.receivedAmount, fin.currency)}</div>
                    </div>
                  </div>
                );
              })()}

              {/* Action Mode Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  disabled={eligibleTransferTargets.length === 0}
                  onClick={() => {
                    setExcessMode('TRANSFER');
                    if (eligibleTransferTargets.length > 0) {
                      const target = eligibleTransferTargets[0];
                      setTargetInvoiceId(target.invoice.id);
                      const srcFin = computeCustomerInvoiceFinance(excessActionInvoice);
                      setResolveAmount(
                        srcFin.isUsdInvoice
                          ? roundUsd(Math.min(srcFin.excessAmount, target.finance.outstandingAmount))
                          : Math.min(srcFin.excessAmount, target.finance.outstandingAmount)
                      );
                    }
                  }}
                  className={`min-h-[40px] sm:min-h-0 py-2 px-2.5 rounded-md font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 ${
                    excessMode === 'TRANSFER'
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Apply to Another Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExcessMode('REFUND');
                    const srcFin = computeCustomerInvoiceFinance(excessActionInvoice);
                    setResolveAmount(srcFin.excessAmount);
                  }}
                  className={`min-h-[40px] sm:min-h-0 py-2 px-2.5 rounded-md font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    excessMode === 'REFUND'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refund Customer</span>
                </button>
              </div>

              {excessMode === 'TRANSFER' && (
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Select Pending Invoice ({excessActionInvoice.customerName})
                  </label>
                  {eligibleTransferTargets.length === 0 ? (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                      No other pending {isUsdOnlyInvoice(excessActionInvoice) ? 'USD' : 'JPY'}{' '}
                      invoices exist for this customer right now. You can keep it as credit for
                      their next invoice or refund it.
                    </div>
                  ) : (
                    <select
                      value={targetInvoiceId}
                      onChange={(e) => {
                        setTargetInvoiceId(e.target.value);
                        const found = eligibleTransferTargets.find(
                          (x) => x.invoice.id === e.target.value
                        );
                        const srcFin = computeCustomerInvoiceFinance(excessActionInvoice);
                        if (found) {
                          setResolveAmount(
                            srcFin.isUsdInvoice
                              ? roundUsd(
                                  Math.min(srcFin.excessAmount, found.finance.outstandingAmount)
                                )
                              : Math.min(srcFin.excessAmount, found.finance.outstandingAmount)
                          );
                        }
                      }}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-medium"
                    >
                      {eligibleTransferTargets.map(({ invoice, finance }) => (
                        <option key={invoice.id} value={invoice.id}>
                          #{invoice.invoiceNo} · Due:{' '}
                          {formatInvoiceAmount(finance.outstandingAmount, finance.currency)} (BK:{' '}
                          {invoice.bookingNo || '—'})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    {excessMode === 'TRANSFER' ? 'Credit Amount' : 'Refund Amount'} (
                    {isUsdOnlyInvoice(excessActionInvoice) ? 'USD' : 'JPY'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={computeCustomerInvoiceFinance(excessActionInvoice).excessAmount}
                    step={isUsdOnlyInvoice(excessActionInvoice) ? '0.01' : '1'}
                    value={resolveAmount}
                    onChange={(e) =>
                      setResolveAmount(
                        isUsdOnlyInvoice(excessActionInvoice)
                          ? parseFloat(e.target.value) || 0
                          : parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-sky-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Date</label>
                  <input
                    type="date"
                    value={resolveDate}
                    onChange={(e) => setResolveDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {excessMode === 'REFUND' && (
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Refund Method
                  </label>
                  <input
                    type="text"
                    value={resolveMethod}
                    onChange={(e) => setResolveMethod(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Notes</label>
                <input
                  type="text"
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  placeholder="Optional explanation"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setExcessActionInvoice(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={excessMode === 'TRANSFER' && eligibleTransferTargets.length === 0}
                  className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white rounded-lg disabled:opacity-50 ${
                    excessMode === 'TRANSFER'
                      ? 'bg-sky-700 hover:bg-sky-800'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {excessMode === 'TRANSFER' ? 'Apply Credit Now' : 'Record Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment History Modal */}
      {historyInvoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryInvoice(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm">
                  Payment History · #{historyInvoice.invoiceNo}
                </h3>
                <p className="text-xs text-slate-500 truncate">{historyInvoice.customerName}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryInvoice(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 overflow-y-auto text-xs flex-1">
              {(historyInvoice.paymentHistory || []).length === 0 ? (
                <div className="text-slate-500 py-6 text-center">
                  No payments recorded yet for this invoice.
                </div>
              ) : (
                historyInvoice.paymentHistory?.map((tx) => {
                  const hasUsdTx =
                    typeof tx.amountUsd === 'number' && tx.amountUsd !== 0;
                  const rawVal = hasUsdTx ? tx.amountUsd || 0 : tx.amountJpy || 0;
                  const isNegative = rawVal < 0;
                  const formatted = hasUsdTx
                    ? formatInvoiceAmount(Math.abs(rawVal), 'USD')
                    : `¥${Math.abs(rawVal).toLocaleString()}`;
                  return (
                    <div key={tx.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between font-bold">
                        <span
                          className={`font-mono ${
                            isNegative ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {isNegative ? `-${formatted}` : `+${formatted}`}
                        </span>
                        <span className="font-mono text-slate-500">{tx.date}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        {tx.method} {tx.reference ? `· Ref: ${tx.reference}` : ''}
                      </div>
                      {tx.notes && <div className="text-[11px] text-slate-500 mt-0.5">{tx.notes}</div>}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
