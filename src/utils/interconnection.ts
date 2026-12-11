import {
  BookingConfirmation,
  FreightInvoice,
  InvoiceStatus,
  Quotation,
  QuotationCostItem,
} from '../types';

export const DEFAULT_QUOTATION_TERMS: string[] = [
  'This is a provisional quotation based on the above-mentioned spot rates.',
  "USD-denominated ocean freight has been converted into JPY using an estimated exchange rate. The final exchange rate will be adjusted according to the exchange rate applied in the shipping line's invoice.",
  'Any additional or unforeseen charges, if applicable, will be charged separately.',
  'All rates are subject to reconfirmation at the time of booking.',
  'Cancellation and rollover charges will apply, wherever applicable.',
  'Payment must be made within 5 days from the ETD (Estimated Time of Departure).',
  'Late payment charges will apply if payment is not received within 5 days from the ETD.',
];

export function formatTermsListToText(terms: string[]): string {
  return terms
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => `${idx + 1}. ${line}`)
    .join('\n');
}

export function getQuotationTermsArray(
  quotation?: Pick<Quotation, 'termsList' | 'termsAndConditions'> | null
): string[] {
  if (quotation?.termsList && quotation.termsList.length > 0) {
    return quotation.termsList.map((t) => t.trim()).filter(Boolean);
  }
  if (quotation?.termsAndConditions && quotation.termsAndConditions.trim().length > 0) {
    const lines = quotation.termsAndConditions
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*\d+\.\s*/, '').trim())
      .filter(Boolean);
    if (lines.length > 0) return lines;
  }
  return [...DEFAULT_QUOTATION_TERMS];
}

export function roundUsd(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Returns true when a Freight Invoice is configured in USD-only mode
 * (Exchange Rate left blank / <= 0). Whenever Exchange Rate > 0, the invoice
 * converts to JPY just like standard Freight Invoices.
 */
export function isUsdOnlyInvoice(
  inv?: Pick<FreightInvoice, 'invoiceCurrency' | 'exchangeRate'> | null
): boolean {
  if (!inv) return false;
  const rate = Number(inv.exchangeRate);
  if (Number.isFinite(rate) && rate > 0) return false;
  return true;
}

export function computeInvoiceJpyTotalsFromItems(
  inv: Pick<FreightInvoice, 'items' | 'exchangeRate' | 'discountJpy'>
): { subTotalJpy: number; grandTotalJpy: number } {
  const rate = Number(inv.exchangeRate) || 155;
  const subTotalJpy = (inv.items || []).reduce((sum, item) => {
    const qty = !item.quantity || Number(item.quantity) <= 0 ? 1 : Number(item.quantity);
    const baseWithTax =
      Number(item.unitPrice || 0) * qty * (1 + (Number(item.taxRate) || 0) / 100);
    if (item.currency === 'USD' || item.currency === 'EURO') {
      return sum + Math.round(baseWithTax * rate);
    }
    return sum + Math.round(baseWithTax);
  }, 0);
  const discount = Math.round(Number(inv.discountJpy) || 0);
  return {
    subTotalJpy,
    grandTotalJpy: Math.max(0, subTotalJpy - discount),
  };
}

export function formatInvoiceAmount(
  amount: number,
  currency: 'JPY' | 'USD' = 'JPY'
): string {
  const safe = Number(amount) || 0;
  if (currency === 'USD') {
    return `$${safe.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `¥${Math.round(safe).toLocaleString()}`;
}

export function formatInvoiceCreatedDateTime(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  const hr = String(d.getHours()).padStart(2, '0');
  const mn = String(d.getMinutes()).padStart(2, '0');
  return `${yr}-${mo}-${dy} ${hr}:${mn}`;
}

/**
 * Calculates JPY cost for a single Freight Invoice Actual Cost line item,
 * using the cost item's own exchangeRate when USD/EURO (or falling back to invoice exchangeRate).
 */
export function computeCostItemJpy(
  item: Pick<QuotationCostItem, 'currency' | 'exchangeRate' | 'unitCost' | 'quantity' | 'taxRate'>,
  fallbackRate: number
): number {
  const qty = item.quantity === undefined || item.quantity === null || item.quantity === 0 ? 1 : item.quantity;
  const base = Number(item.unitCost || 0) * qty;
  const taxMultiplier = 1 + (Number(item.taxRate || 0) / 100);
  if (item.currency === 'JPY') {
    return Math.round(base * taxMultiplier);
  }
  const fx = item.exchangeRate && item.exchangeRate > 0 ? item.exchangeRate : (fallbackRate > 0 ? fallbackRate : 155);
  return Math.round(base * fx * taxMultiplier);
}

/**
 * Calculates USD cost for a single Freight Invoice Actual Cost line item when the invoice is USD-only.
 */
export function computeCostItemUsd(
  item: Pick<QuotationCostItem, 'currency' | 'exchangeRate' | 'unitCost' | 'quantity' | 'taxRate'>
): number {
  const qty = item.quantity === undefined || item.quantity === null || item.quantity === 0 ? 1 : item.quantity;
  const base = Number(item.unitCost || 0) * qty;
  const taxMultiplier = 1 + (Number(item.taxRate || 0) / 100);
  if (item.currency === 'JPY') {
    const fx = item.exchangeRate && item.exchangeRate > 1 ? item.exchangeRate : 155;
    return roundUsd((base * taxMultiplier) / fx);
  }
  return roundUsd(base * taxMultiplier);
}

export interface DeadlineInfo {
  diffDays: number | null;
  isOverdue: boolean;
  isApproaching: boolean; // due within 0..5 days
  isUrgentRed: boolean; // overdue or approaching (and not fully paid)
  badgeLabel: string;
}

/**
 * Computes how many calendar days remain until a YYYY-MM-DD deadline.
 * Overdue (< 0 days) or Approaching (0..5 days) when unpaid => RED indicator.
 */
export function getDeadlineInfo(dueDate?: string, isPaid?: boolean): DeadlineInfo {
  if (!dueDate) {
    return {
      diffDays: null,
      isOverdue: false,
      isApproaching: false,
      isUrgentRed: false,
      badgeLabel: 'No Deadline',
    };
  }
  const parts = dueDate.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some(isNaN)) {
    return {
      diffDays: null,
      isOverdue: false,
      isApproaching: false,
      isUrgentRed: false,
      badgeLabel: dueDate,
    };
  }
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (isPaid) {
    return {
      diffDays,
      isOverdue: false,
      isApproaching: false,
      isUrgentRed: false,
      badgeLabel: 'Settled',
    };
  }

  const isOverdue = diffDays < 0;
  const isApproaching = diffDays >= 0 && diffDays <= 5;
  const isUrgentRed = isOverdue || isApproaching;

  let badgeLabel = `${diffDays}d remaining`;
  if (isOverdue) {
    badgeLabel = `Overdue by ${Math.abs(diffDays)}d`;
  } else if (diffDays === 0) {
    badgeLabel = 'Due Today';
  } else if (diffDays === 1) {
    badgeLabel = 'Due Tomorrow';
  } else if (isApproaching) {
    badgeLabel = `Due in ${diffDays}d`;
  }

  return {
    diffDays,
    isOverdue,
    isApproaching,
    isUrgentRed,
    badgeLabel,
  };
}

export type CustomerPaymentDisplayStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue';

export interface CustomerInvoiceFinance {
  currency: 'USD' | 'JPY';
  isUsdInvoice: boolean;
  totalAmount: number;
  receivedAmount: number;
  outstandingAmount: number;
  totalJpy: number;
  receivedJpy: number;
  outstandingJpy: number;
  totalUsd: number;
  receivedUsd: number;
  outstandingUsd: number;
  displayStatus: CustomerPaymentDisplayStatus;
  invoiceStatus: InvoiceStatus;
  deadlineInfo: DeadlineInfo;
}

export function computeCustomerInvoiceFinance(inv: FreightInvoice): CustomerInvoiceFinance {
  const isUsdInvoice = isUsdOnlyInvoice(inv);
  const currency: 'USD' | 'JPY' = isUsdInvoice ? 'USD' : 'JPY';

  if (isUsdInvoice) {
    const rawTotalUsd =
      typeof inv.grandTotalUsd === 'number'
        ? inv.grandTotalUsd
        : inv.items.reduce((sum, item) => {
            if (item.currency === 'JPY') return sum;
            const qty = !item.quantity || Number(item.quantity) <= 0 ? 1 : Number(item.quantity);
            return sum + roundUsd(item.unitPrice * qty * (1 + (item.taxRate || 0) / 100));
          }, 0) - (inv.discountUsd || 0);
    const totalAmount = roundUsd(Math.max(0, rawTotalUsd));
    let receivedAmount =
      typeof inv.amountReceivedUsd === 'number'
        ? roundUsd(Math.max(0, inv.amountReceivedUsd))
        : inv.status === 'PAID'
        ? totalAmount
        : 0;

    if (receivedAmount > totalAmount && totalAmount > 0) {
      receivedAmount = totalAmount;
    }

    const outstandingAmount = roundUsd(Math.max(0, totalAmount - receivedAmount));
    const isPaid =
      (totalAmount > 0 && outstandingAmount <= 0.005) ||
      (inv.status === 'PAID' && receivedAmount >= totalAmount);
    const deadlineInfo = getDeadlineInfo(inv.paymentDueDate, isPaid);

    let displayStatus: CustomerPaymentDisplayStatus = 'Pending';
    let invoiceStatus: InvoiceStatus = 'UNPAID';

    if (isPaid) {
      displayStatus = 'Paid';
      invoiceStatus = 'PAID';
    } else if (deadlineInfo.isOverdue || inv.status === 'OVERDUE') {
      displayStatus = 'Overdue';
      invoiceStatus = 'OVERDUE';
    } else if (receivedAmount > 0) {
      displayStatus = 'Partially Paid';
      invoiceStatus = 'PARTIAL';
    } else {
      displayStatus = 'Pending';
      invoiceStatus = 'UNPAID';
    }

    return {
      currency,
      isUsdInvoice: true,
      totalAmount,
      receivedAmount,
      outstandingAmount,
      totalJpy: 0,
      receivedJpy: 0,
      outstandingJpy: 0,
      totalUsd: totalAmount,
      receivedUsd: receivedAmount,
      outstandingUsd: outstandingAmount,
      displayStatus,
      invoiceStatus,
      deadlineInfo,
    };
  }

  const fallbackJpy = computeInvoiceJpyTotalsFromItems(inv);
  const totalJpy =
    typeof inv.grandTotalJpy === 'number' &&
    (inv.grandTotalJpy > 0 || fallbackJpy.grandTotalJpy === 0)
      ? Math.max(0, Math.round(inv.grandTotalJpy))
      : fallbackJpy.grandTotalJpy;
  let receivedJpy =
    typeof inv.amountReceivedJpy === 'number'
      ? Math.max(0, Math.round(inv.amountReceivedJpy))
      : inv.status === 'PAID'
      ? totalJpy
      : 0;

  if (receivedJpy > totalJpy && totalJpy > 0) {
    receivedJpy = totalJpy;
  }

  const outstandingJpy = Math.max(0, totalJpy - receivedJpy);
  const isPaid =
    (totalJpy > 0 && outstandingJpy === 0) || (inv.status === 'PAID' && receivedJpy >= totalJpy);
  const deadlineInfo = getDeadlineInfo(inv.paymentDueDate, isPaid);

  let displayStatus: CustomerPaymentDisplayStatus = 'Pending';
  let invoiceStatus: InvoiceStatus = 'UNPAID';

  if (isPaid) {
    displayStatus = 'Paid';
    invoiceStatus = 'PAID';
  } else if (deadlineInfo.isOverdue || inv.status === 'OVERDUE') {
    displayStatus = 'Overdue';
    invoiceStatus = 'OVERDUE';
  } else if (receivedJpy > 0) {
    displayStatus = 'Partially Paid';
    invoiceStatus = 'PARTIAL';
  } else {
    displayStatus = 'Pending';
    invoiceStatus = 'UNPAID';
  }

  return {
    currency: 'JPY',
    isUsdInvoice: false,
    totalAmount: totalJpy,
    receivedAmount: receivedJpy,
    outstandingAmount: outstandingJpy,
    totalJpy,
    receivedJpy,
    outstandingJpy,
    totalUsd: 0,
    receivedUsd: 0,
    outstandingUsd: 0,
    displayStatus,
    invoiceStatus,
    deadlineInfo,
  };
}

export interface InvoiceProfitLoss {
  currency: 'USD' | 'JPY';
  isUsdInvoice: boolean;
  sellingAmount: number;
  actualCostAmount: number;
  netProfitLossAmount: number;
  sellingJpy: number;
  actualCostJpy: number;
  netProfitLossJpy: number;
  sellingUsd: number;
  actualCostUsd: number;
  netProfitLossUsd: number;
  marginPct: number;
  isProfit: boolean;
  isLoss: boolean;
  hasCostEntered: boolean;
  costSource: 'INVOICE_COST' | 'NONE';
  extraOrPenaltyCount: number;
}

/**
 * Calculates Selling Price, Actual Shipping Line & Shipment Cost, and Profit/Loss
 * directly inside the Freight Invoice record (single source of truth).
 * Quotations are completely standalone and never linked to costing or P&L.
 */
export function computeInvoiceProfitLoss(inv: FreightInvoice): InvoiceProfitLoss {
  const isUsdInvoice = isUsdOnlyInvoice(inv);
  const costItems = Array.isArray(inv.actualCostItems) ? inv.actualCostItems : [];
  const extraOrPenaltyCount = costItems.filter((ci) => Boolean(ci.isPenaltyOrExtra)).length;

  if (isUsdInvoice) {
    const fin = computeCustomerInvoiceFinance(inv);
    const sellingUsd = fin.totalUsd;
    const itemsTotalUsd = costItems.reduce(
      (sum, item) => sum + Math.max(0, computeCostItemUsd(item)),
      0
    );
    const hasExplicitInvoiceCost =
      Boolean(inv.actualCostUpdatedAt) ||
      costItems.length > 0 ||
      (typeof inv.actualShippingCostUsd === 'number' && inv.actualShippingCostUsd > 0);

    let actualCostUsd = 0;
    let costSource: InvoiceProfitLoss['costSource'] = 'NONE';
    if (costItems.length > 0) {
      actualCostUsd = roundUsd(itemsTotalUsd);
      costSource = 'INVOICE_COST';
    } else if (hasExplicitInvoiceCost) {
      actualCostUsd = roundUsd(Math.max(0, inv.actualShippingCostUsd || 0));
      costSource = 'INVOICE_COST';
    }

    const netProfitLossUsd = roundUsd(sellingUsd - actualCostUsd);
    const marginPct =
      sellingUsd > 0 ? Math.round((netProfitLossUsd / sellingUsd) * 1000) / 10 : 0;

    return {
      currency: 'USD',
      isUsdInvoice: true,
      sellingAmount: sellingUsd,
      actualCostAmount: actualCostUsd,
      netProfitLossAmount: netProfitLossUsd,
      sellingJpy: 0,
      actualCostJpy: 0,
      netProfitLossJpy: 0,
      sellingUsd,
      actualCostUsd,
      netProfitLossUsd,
      marginPct,
      isProfit: netProfitLossUsd >= 0,
      isLoss: netProfitLossUsd < 0,
      hasCostEntered: hasExplicitInvoiceCost,
      costSource,
      extraOrPenaltyCount,
    };
  }

  const fallbackJpy = computeInvoiceJpyTotalsFromItems(inv);
  const sellingJpy =
    typeof inv.grandTotalJpy === 'number' &&
    (inv.grandTotalJpy > 0 || fallbackJpy.grandTotalJpy === 0)
      ? Math.max(0, Math.round(inv.grandTotalJpy))
      : fallbackJpy.grandTotalJpy;
  const itemsTotalJpy = costItems.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.lineCostJpy || 0)),
    0
  );

  const hasExplicitInvoiceCost =
    Boolean(inv.actualCostUpdatedAt) ||
    costItems.length > 0 ||
    (typeof inv.actualShippingCostJpy === 'number' && inv.actualShippingCostJpy > 0);

  let actualCostJpy = 0;
  let costSource: InvoiceProfitLoss['costSource'] = 'NONE';

  if (costItems.length > 0) {
    actualCostJpy = itemsTotalJpy;
    costSource = 'INVOICE_COST';
  } else if (hasExplicitInvoiceCost) {
    actualCostJpy = Math.max(0, Math.round(inv.actualShippingCostJpy || 0));
    costSource = 'INVOICE_COST';
  }

  const netProfitLossJpy = sellingJpy - actualCostJpy;
  const marginPct =
    sellingJpy > 0 ? Math.round((netProfitLossJpy / sellingJpy) * 1000) / 10 : 0;

  return {
    currency: 'JPY',
    isUsdInvoice: false,
    sellingAmount: sellingJpy,
    actualCostAmount: actualCostJpy,
    netProfitLossAmount: netProfitLossJpy,
    sellingJpy,
    actualCostJpy,
    netProfitLossJpy,
    sellingUsd: 0,
    actualCostUsd: 0,
    netProfitLossUsd: 0,
    marginPct,
    isProfit: netProfitLossJpy >= 0,
    isLoss: netProfitLossJpy < 0,
    hasCostEntered: hasExplicitInvoiceCost,
    costSource,
    extraOrPenaltyCount,
  };
}

export interface OverallProfitLossSummary {
  totalRevenueJpy: number;
  totalCostJpy: number;
  totalProfitJpy: number;
  totalLossJpy: number;
  netProfitLossJpy: number;
  overallMarginPct: number;
  usdInvoiceCount: number;
  totalRevenueUsd: number;
  totalCostUsd: number;
  totalProfitUsd: number;
  totalLossUsd: number;
  netProfitLossUsd: number;
  pendingCustomerUsd: number;
  collectedCustomerUsd: number;
  confirmedShipmentsCount: number;
  costEnteredCount: number;
  missingCostCount: number;
  standaloneQuotesCount: number;
  pendingCustomerJpy: number;
  collectedCustomerJpy: number;
  urgentCustomerCount: number;
}

/**
 * Calculates company-wide Selling Amount, Actual Cost, and Net Profit/Loss
 * exclusively from Freight Invoices & their entered actual costs.
 * Quotations remain 100% separate and never feed P&L or revenue.
 */
export function computeOverallProfitLossSummary(
  quotations: Quotation[],
  invoices: FreightInvoice[]
): OverallProfitLossSummary {
  let totalRevenueJpy = 0;
  let totalCostJpy = 0;
  let totalProfitJpy = 0;
  let totalLossJpy = 0;
  let usdInvoiceCount = 0;
  let totalRevenueUsd = 0;
  let totalCostUsd = 0;
  let totalProfitUsd = 0;
  let totalLossUsd = 0;
  let costEnteredCount = 0;

  let pendingCustomerJpy = 0;
  let collectedCustomerJpy = 0;
  let pendingCustomerUsd = 0;
  let collectedCustomerUsd = 0;
  let urgentCustomerCount = 0;

  invoices.forEach((inv) => {
    const pl = computeInvoiceProfitLoss(inv);
    if (pl.isUsdInvoice) {
      usdInvoiceCount += 1;
      totalRevenueUsd += pl.sellingUsd;
      totalCostUsd += pl.actualCostUsd;
      if (pl.netProfitLossUsd >= 0) {
        totalProfitUsd += pl.netProfitLossUsd;
      } else {
        totalLossUsd += Math.abs(pl.netProfitLossUsd);
      }
    } else {
      totalRevenueJpy += pl.sellingJpy;
      totalCostJpy += pl.actualCostJpy;
      if (pl.netProfitLossJpy >= 0) {
        totalProfitJpy += pl.netProfitLossJpy;
      } else {
        totalLossJpy += Math.abs(pl.netProfitLossJpy);
      }
    }
    if (pl.hasCostEntered) {
      costEnteredCount += 1;
    }

    const fin = computeCustomerInvoiceFinance(inv);
    if (fin.isUsdInvoice) {
      pendingCustomerUsd += fin.outstandingUsd;
      collectedCustomerUsd += fin.receivedUsd;
    } else {
      pendingCustomerJpy += fin.outstandingJpy;
      collectedCustomerJpy += fin.receivedJpy;
    }
    if (fin.deadlineInfo.isUrgentRed && fin.outstandingAmount > 0) {
      urgentCustomerCount += 1;
    }
  });

  const netProfitLossJpy = totalRevenueJpy - totalCostJpy;
  const overallMarginPct =
    totalRevenueJpy > 0 ? Math.round((netProfitLossJpy / totalRevenueJpy) * 1000) / 10 : 0;

  return {
    totalRevenueJpy,
    totalCostJpy,
    totalProfitJpy,
    totalLossJpy,
    netProfitLossJpy,
    overallMarginPct,
    usdInvoiceCount,
    totalRevenueUsd: roundUsd(totalRevenueUsd),
    totalCostUsd: roundUsd(totalCostUsd),
    totalProfitUsd: roundUsd(totalProfitUsd),
    totalLossUsd: roundUsd(totalLossUsd),
    netProfitLossUsd: roundUsd(totalRevenueUsd - totalCostUsd),
    pendingCustomerUsd: roundUsd(pendingCustomerUsd),
    collectedCustomerUsd: roundUsd(collectedCustomerUsd),
    confirmedShipmentsCount: invoices.length,
    costEnteredCount,
    missingCostCount: Math.max(0, invoices.length - costEnteredCount),
    standaloneQuotesCount: quotations.length,
    pendingCustomerJpy,
    collectedCustomerJpy,
    urgentCustomerCount,
  };
}

/**
 * Helper to find matching records between Booking and Freight Invoice
 */
export function matchByShipmentKeys(
  recordKeys: { id?: string; bookingId?: string; bookingNo?: string; shipmentNo?: string; blNo?: string },
  targetKeys: { id?: string; bookingId?: string; bookingNo?: string; shipmentNo?: string; blNo?: string }
): boolean {
  if (recordKeys.bookingId && targetKeys.id && recordKeys.bookingId === targetKeys.id) return true;
  if (recordKeys.id && targetKeys.bookingId && recordKeys.id === targetKeys.bookingId) return true;
  const rBk = (recordKeys.bookingNo || '').trim().toUpperCase();
  const tBk = (targetKeys.bookingNo || '').trim().toUpperCase();
  if (rBk && tBk && rBk === tBk) return true;
  const rSh = (recordKeys.shipmentNo || '').trim().toUpperCase();
  const tSh = (targetKeys.shipmentNo || '').trim().toUpperCase();
  if (rSh && tSh && rSh === tSh) return true;
  const rBl = (recordKeys.blNo || '').trim().toUpperCase();
  const tBl = (targetKeys.blNo || '').trim().toUpperCase();
  if (rBl && tBl && rBl === tBl) return true;
  return false;
}

export function formatContainerSummary(booking: BookingConfirmation): string {
  const count = booking.containerCount || 1;
  const size = booking.containerSize || booking.cargoVolumeSize || "40' HC";
  const nums = booking.containerNumbers ? ` [${booking.containerNumbers}]` : '';
  return `${count} x ${size}${nums}`;
}
