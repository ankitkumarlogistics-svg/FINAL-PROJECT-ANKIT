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
  totalJpy: number;
  receivedJpy: number;
  outstandingJpy: number;
  displayStatus: CustomerPaymentDisplayStatus;
  invoiceStatus: InvoiceStatus;
  deadlineInfo: DeadlineInfo;
}

export function computeCustomerInvoiceFinance(inv: FreightInvoice): CustomerInvoiceFinance {
  const totalJpy = Math.max(0, Math.round(inv.grandTotalJpy || 0));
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
    totalJpy,
    receivedJpy,
    outstandingJpy,
    displayStatus,
    invoiceStatus,
    deadlineInfo,
  };
}

export interface InvoiceProfitLoss {
  sellingJpy: number;
  actualCostJpy: number;
  netProfitLossJpy: number;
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
  const sellingJpy = Math.max(0, Math.round(inv.grandTotalJpy || 0));
  const costItems = Array.isArray(inv.actualCostItems) ? inv.actualCostItems : [];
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
  const extraOrPenaltyCount = costItems.filter((ci) => Boolean(ci.isPenaltyOrExtra)).length;

  return {
    sellingJpy,
    actualCostJpy,
    netProfitLossJpy,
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
  let costEnteredCount = 0;

  let pendingCustomerJpy = 0;
  let collectedCustomerJpy = 0;
  let urgentCustomerCount = 0;

  invoices.forEach((inv) => {
    const pl = computeInvoiceProfitLoss(inv);
    totalRevenueJpy += pl.sellingJpy;
    totalCostJpy += pl.actualCostJpy;
    if (pl.hasCostEntered) {
      costEnteredCount += 1;
    }
    if (pl.netProfitLossJpy >= 0) {
      totalProfitJpy += pl.netProfitLossJpy;
    } else {
      totalLossJpy += Math.abs(pl.netProfitLossJpy);
    }

    const fin = computeCustomerInvoiceFinance(inv);
    pendingCustomerJpy += fin.outstandingJpy;
    collectedCustomerJpy += fin.receivedJpy;
    if (fin.deadlineInfo.isUrgentRed && fin.outstandingJpy > 0) {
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
