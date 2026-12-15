import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  FreightInvoice,
  InvoiceItem,
  InvoiceStatus,
  BookingConfirmation,
  QuotationCostItem,
  Customer,
  DrayageRecord,
} from '../types';
import {
  computeCostItemJpy,
  computeCostItemUsd,
  computeCustomerInvoiceFinance,
  formatInvoiceAmount,
  formatInvoiceCreatedDateTime,
  roundUsd,
} from '../utils/interconnection';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import {
  X,
  Plus,
  Trash2,
  Sparkles,
  Link2,
  TrendingUp,
  TrendingDown,
  Lock,
  Search,
  AlertTriangle,
} from 'lucide-react';

interface InvoiceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (invoice: FreightInvoice) => void;
  initialData?: FreightInvoice | null;
  availableBookings?: BookingConfirmation[];
  customers?: Customer[];
  prefillFromBooking?: BookingConfirmation | null;
  prefillFromDrayages?: DrayageRecord[] | null;
  initialFocusSection?: 'billing' | 'costing';
  canViewProfitLoss?: boolean;
  canEditCosting?: boolean;
}

const COMMON_ITEM_TYPES = [
  'Freight',
  'Doc Fee',
  'THC',
  'Seal Fee',
  'Other Charges',
  'Custom Clearance',
  'Storage',
  'Drayage',
  'Inspection Fee',
  'Courier / BL Fee',
];

const ACTUAL_COST_CATEGORIES = [
  'Shipping Line Ocean Freight',
  'Drayage / Inland Trucking',
  'Detention / Demurrage / Penalty',
  'THC & Port Charges',
  'Doc / B/L Fee',
  'Customs / Clearance',
  'Container Seal Fee',
  'Rollover / Amendment Fee',
  'Other Extra Cost',
];

const getLocalIsoDate = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addDaysToDate = (baseDateStr?: string, days = 5): string => {
  const raw = (baseDateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return getLocalIsoDate(dt);
  }
  if (raw) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      parsed.setDate(parsed.getDate() + days);
      return getLocalIsoDate(parsed);
    }
  }
  const fallback = new Date();
  fallback.setDate(fallback.getDate() + days);
  return getLocalIsoDate(fallback);
};

const parseValidIsoDate = (dateStr?: string): string | null => {
  const raw = (dateStr || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (isNaN(parsed.getTime())) return null;
  return getLocalIsoDate(parsed);
};

export const InvoiceFormModal: React.FC<InvoiceFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  availableBookings = [],
  customers = [],
  prefillFromBooking,
  prefillFromDrayages,
  initialFocusSection = 'billing',
  canViewProfitLoss = true,
  canEditCosting = true,
}) => {
  const [formData, setFormData] = useState<Partial<FreightInvoice>>(() => {
    const today = getLocalIsoDate();
    return {
      invoiceNo: '',
      date: today,
      paymentDueDate: addDaysToDate(today, 5),
      status: 'PENDING',
    customerName: '',
    customerAddress: '',
    portFrom: '',
    portTo: '',
    shippingCompany: '',
    vesselVoyage: '',
    etd: '',
    eta: '',
    blNo: '',
    bookingNo: '',
    shipmentNo: '',
    shipmentMode: '',
    freightTerm: 'PREPAID',
    exchangeRate: 155.0,
    containerCount: 1,
    containerSize: "40' HC",
    containerNumbers: '',
    subTotalJpy: 0,
    discountJpy: 0,
    remarks: '',
    grandTotalJpy: 0,
    amountReceivedJpy: 0,
    outstandingBalanceJpy: 0,
    quotationNo: '',
    linkedQuotationId: '',
    actualShippingCostJpy: 0,
    };
  });

  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [exchangeRateInput, setExchangeRateInput] = useState<string>('155');
  const [actualCostItems, setActualCostItems] = useState<QuotationCostItem[]>([]);
  const [directActualCostJpy, setDirectActualCostJpy] = useState<number>(0);
  const [directActualCostUsd, setDirectActualCostUsd] = useState<number>(0);
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');
  const [isBookingDropdownOpen, setIsBookingDropdownOpen] = useState(false);
  const [isDueDateManual, setIsDueDateManual] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const costingSectionRef = useRef<HTMLDivElement | null>(null);
  const bookingSearchRef = useRef<HTMLDivElement | null>(null);

  const isUsdMode = !(Number(formData.exchangeRate) > 0);

  // Calculate row total JPY
  const calculateLineTotal = (
    currency: 'USD' | 'JPY' | 'EURO',
    unitPrice: number,
    quantity: number | undefined | null,
    taxRate: number,
    rate: number
  ) => {
    const effectiveQty =
      quantity === undefined ||
      quantity === null ||
      isNaN(Number(quantity)) ||
      Number(quantity) <= 0
        ? 1
        : Number(quantity);
    const base = unitPrice * effectiveQty;
    const withTax = base * (1 + (taxRate || 0) / 100);
    if (currency === 'USD' || currency === 'EURO') {
      if (!(rate > 0)) return 0;
      return Math.round(withTax * rate);
    }
    return Math.round(withTax);
  };

  // Calculate row total USD (used when Exchange Rate is blank / USD Invoice Mode)
  const calculateLineTotalUsd = (
    currency: 'USD' | 'JPY' | 'EURO',
    unitPrice: number,
    quantity: number | undefined | null,
    taxRate: number
  ) => {
    if (currency === 'JPY') return 0;
    const effectiveQty =
      quantity === undefined ||
      quantity === null ||
      isNaN(Number(quantity)) ||
      Number(quantity) <= 0
        ? 1
        : Number(quantity);
    const base = unitPrice * effectiveQty;
    const withTax = base * (1 + (taxRate || 0) / 100);
    return roundUsd(withTax);
  };

  // Recompute overall totals whenever items, exchange rate, or discount change
  useEffect(() => {
    if (!isOpen) return;
    const rawRate = Number(formData.exchangeRate) || 0;
    const usdOnly = !(rawRate > 0);

    if (usdOnly) {
      const updatedItems = items.map((item) => ({
        ...item,
        lineTotalUsd: calculateLineTotalUsd(
          item.currency,
          item.unitPrice,
          item.quantity,
          item.taxRate
        ),
        lineTotalJpy: 0,
      }));
      const subTotalUsd = roundUsd(
        updatedItems.reduce((acc, cur) => acc + (cur.lineTotalUsd || 0), 0)
      );
      const discountUsd = roundUsd(Number(formData.discountUsd) || 0);
      const grandTotalUsd = roundUsd(Math.max(0, subTotalUsd - discountUsd));

      setFormData((prev) => ({
        ...prev,
        invoiceCurrency: 'USD',
        subTotalUsd,
        grandTotalUsd,
        subTotalJpy: 0,
        grandTotalJpy: 0,
      }));
      return;
    }

    const updatedItems = items.map((item) => ({
      ...item,
      lineTotalJpy: calculateLineTotal(
        item.currency,
        item.unitPrice,
        item.quantity,
        item.taxRate,
        rawRate
      ),
    }));

    const subTotal = updatedItems.reduce((acc, cur) => acc + cur.lineTotalJpy, 0);
    const discount = formData.discountJpy || 0;
    const grandTotal = Math.max(0, subTotal - discount);

    setFormData((prev) => ({
      ...prev,
      invoiceCurrency: 'JPY',
      subTotalJpy: subTotal,
      grandTotalJpy: grandTotal,
      subTotalUsd: 0,
      grandTotalUsd: 0,
    }));
  }, [isOpen, items, formData.exchangeRate, formData.discountJpy, formData.discountUsd]);

  const forceClose = useCallback(() => {
    setShowUnsavedPrompt(false);
    setIsDirty(false);
    setExchangeRateInput('155');
    setItems([]);
    onClose();
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setShowUnsavedPrompt(true);
    } else {
      forceClose();
    }
  }, [isDirty, forceClose]);

  useEffect(() => {
    if (!isBookingDropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (bookingSearchRef.current && !bookingSearchRef.current.contains(e.target as Node)) {
        setIsBookingDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isBookingDropdownOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showUnsavedPrompt) {
        e.preventDefault();
        e.stopPropagation();
        if (isBookingDropdownOpen) {
          setIsBookingDropdownOpen(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, showUnsavedPrompt, isBookingDropdownOpen, requestClose]);

  useEffect(() => {
    if (!isOpen) {
      setIsDirty(false);
      setShowUnsavedPrompt(false);
      setBookingSearchQuery('');
      setIsBookingDropdownOpen(false);
      return;
    }
    setIsDirty(false);
    setShowUnsavedPrompt(false);
    setBookingSearchQuery('');
    setIsBookingDropdownOpen(false);
    setIsDueDateManual(Boolean(initialData));
    if (initialData) {
      const hasRate = Number(initialData.exchangeRate) > 0;
      setFormData({
        ...initialData,
        invoiceCurrency: hasRate ? 'JPY' : 'USD',
      });
      setExchangeRateInput(hasRate ? String(initialData.exchangeRate) : '');
      setItems(initialData.items || []);
      const existingCostItems = initialData.actualCostItems || [];
      setActualCostItems(existingCostItems);
      setDirectActualCostJpy(
        existingCostItems.length === 0 ? Math.max(0, Math.round(initialData.actualShippingCostJpy || 0)) : 0
      );
      setDirectActualCostUsd(
        existingCostItems.length === 0 ? roundUsd(Math.max(0, initialData.actualShippingCostUsd || 0)) : 0
      );
    } else if (prefillFromDrayages && prefillFromDrayages.length > 0) {
      applyDrayagesData(prefillFromDrayages);
    } else if (prefillFromBooking) {
      applyBookingData(prefillFromBooking, true);
      setActualCostItems([]);
      setDirectActualCostJpy(0);
      setDirectActualCostUsd(0);
    } else {
      const randomNum = Math.floor(100000 + Math.random() * 900000);
      const today = getLocalIsoDate();
      setExchangeRateInput('155');
      setFormData({
        invoiceNo: `YTL-FI-${randomNum}`,
        date: today,
        paymentDueDate: addDaysToDate(today, 5),
        status: 'UNPAID',
        customerName: '',
        customerAddress: '',
        portFrom: '',
        portTo: '',
        shippingCompany: '',
        vesselVoyage: '',
        etd: '',
        eta: '',
        blNo: '',
        bookingNo: '',
        shipmentNo: '',
        shipmentMode: '',
        freightTerm: 'PREPAID',
        exchangeRate: 155.0,
        invoiceCurrency: 'JPY',
        containerCount: 1,
        containerSize: "40' HC",
        containerNumbers: '',
        subTotalJpy: 0,
        discountJpy: 0,
        remarks: '',
        grandTotalJpy: 0,
        amountReceivedJpy: 0,
        outstandingBalanceJpy: 0,
        subTotalUsd: 0,
        discountUsd: 0,
        grandTotalUsd: 0,
        amountReceivedUsd: 0,
        outstandingBalanceUsd: 0,
        actualShippingCostJpy: 0,
        actualShippingCostUsd: 0,
      });
      setItems([
        {
          id: `item-${Date.now()}-1`,
          details: '',
          description: '',
          currency: 'USD',
          unitPrice: 0,
          quantity: null,
          taxRate: 0,
          lineTotalJpy: 0,
          lineTotalUsd: 0,
        },
      ]);
      setActualCostItems([]);
      setDirectActualCostJpy(0);
      setDirectActualCostUsd(0);
    }
  }, [initialData, prefillFromBooking, prefillFromDrayages, isOpen]);

  useEffect(() => {
    if (!isOpen || initialFocusSection !== 'costing') return;
    const timer = window.setTimeout(() => {
      costingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialFocusSection]);

  const computedActualCostItems = useMemo(() => {
    const fallbackRate = formData.exchangeRate && formData.exchangeRate > 0 ? formData.exchangeRate : 155;
    return actualCostItems.map((ci) => ({
      ...ci,
      lineCostJpy: computeCostItemJpy(ci, fallbackRate),
      lineCostUsd: computeCostItemUsd(ci),
    }));
  }, [actualCostItems, formData.exchangeRate]);

  const resolvedActualCostJpy = useMemo(() => {
    if (computedActualCostItems.length > 0) {
      return computedActualCostItems.reduce((sum, ci) => sum + ci.lineCostJpy, 0);
    }
    return Math.max(0, Math.round(directActualCostJpy || 0));
  }, [computedActualCostItems, directActualCostJpy]);

  const resolvedActualCostUsd = useMemo(() => {
    if (computedActualCostItems.length > 0) {
      return roundUsd(computedActualCostItems.reduce((sum, ci) => sum + ci.lineCostUsd, 0));
    }
    return roundUsd(Math.max(0, directActualCostUsd || 0));
  }, [computedActualCostItems, directActualCostUsd]);

  const liveSellingJpy = Math.max(0, Math.round(formData.grandTotalJpy || 0));
  const liveSellingUsd = roundUsd(Math.max(0, formData.grandTotalUsd || 0));
  const liveHasCostEntered =
    actualCostItems.length > 0 ||
    (isUsdMode ? resolvedActualCostUsd > 0 : resolvedActualCostJpy > 0);
  const liveNetProfitLossJpy = liveHasCostEntered ? liveSellingJpy - resolvedActualCostJpy : 0;
  const liveNetProfitLossUsd = liveHasCostEntered
    ? roundUsd(liveSellingUsd - resolvedActualCostUsd)
    : 0;
  const liveProfitMarginPct = !liveHasCostEntered
    ? 0
    : isUsdMode
    ? liveSellingUsd > 0
      ? Math.round((liveNetProfitLossUsd / liveSellingUsd) * 1000) / 10
      : resolvedActualCostUsd > 0
      ? -100
      : 0
    : liveSellingJpy > 0
    ? Math.round((liveNetProfitLossJpy / liveSellingJpy) * 1000) / 10
    : resolvedActualCostJpy > 0
    ? -100
    : 0;

  // Filter From Booking STRICTLY by Booking Number only
  const bookingFilteredResults = useMemo(() => {
    const q = bookingSearchQuery.trim().toLowerCase();
    if (!q) return availableBookings;
    return availableBookings.filter((b) =>
      (b.bookingNumber || '').toLowerCase().includes(q)
    );
  }, [availableBookings, bookingSearchQuery]);

  if (!isOpen) return null;

  const applyBookingData = (booking: BookingConfirmation, forceReplaceItems = false) => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const today = getLocalIsoDate();
    setIsDueDateManual(false);
    // Parse container count from booking.containerCount or from cargoVolumeSize (e.g. "3 X 40' Dry High")
    const matchCount = booking.cargoVolumeSize?.match(/(\d+)\s*X/i);
    const parsedCount = booking.containerCount || (matchCount ? parseInt(matchCount[1]) : 1);
    const parsedSize = booking.containerSize || (booking.cargoVolumeSize?.includes('20') ? "20' GP" : "40' HC");
    const parsedNumbers = booking.containerNumbers || '';

    const matchedCustomer = customers.find(
      (c) => c.name.toLowerCase() === booking.customerCompany.toLowerCase()
    );

    const existingRate = Number(formData.exchangeRate);
    const nextRate = forceReplaceItems ? 155.0 : existingRate > 0 ? existingRate : 155.0;
    setExchangeRateInput(String(nextRate));

    setFormData((prev) => ({
      ...prev,
      invoiceNo: forceReplaceItems ? `YTL-FI-${randomNum}` : prev.invoiceNo || `YTL-FI-${randomNum}`,
      date: today,
      paymentDueDate: addDaysToDate(today, 5),
      status: 'PENDING',
      customerName: booking.customerCompany,
      customerAddress:
        matchedCustomer
          ? [matchedCustomer.addressLine1, matchedCustomer.addressLine2].filter(Boolean).join(', ')
          : booking.customerCompany.includes('HBI')
          ? 'YATOMI-SHI, TOKAI, JAPAN'
          : 'TOKYO, JAPAN',
      portFrom: booking.pol || booking.por || 'NAGOYA',
      portTo: booking.pod || booking.pody || 'DUBLIN',
      shippingCompany: booking.shippingCompany,
      vesselVoyage: `${booking.vessel} ${booking.voyage}`.trim(),
      etd: booking.etd,
      eta: booking.eta,
      bookingNo: booking.bookingNumber,
      shipmentNo: booking.shipmentNo || '',
      blNo: booking.blNo || `BL-${booking.bookingNumber}`,
      shipmentMode: `${parsedCount} X ${parsedSize}`,
      freightTerm: (booking.freightTerm || '').includes('COLLECT') ? 'COLLECT' : 'PREPAID',
      exchangeRate: nextRate,
      invoiceCurrency: 'JPY',
      discountJpy: 0,
      discountUsd: 0,
      subTotalUsd: 0,
      grandTotalUsd: 0,
      amountReceivedJpy: 0,
      amountReceivedUsd: 0,
      outstandingBalanceUsd: 0,
      containerCount: parsedCount,
      containerSize: parsedSize,
      containerNumbers: parsedNumbers,
      linkedBookingId: booking.id,
      remarks: `SHIPPER: ${booking.shipperCompany || 'AS ACTUAL'} · COMMODITY: ${booking.commodity}`,
    }));

    const hasOnlyBlankPlaceholder =
      items.length === 0 ||
      items.every(
        (it) => !it.details?.trim() && !it.description?.trim() && !(Number(it.unitPrice) > 0)
      );

    if (forceReplaceItems || hasOnlyBlankPlaceholder) {
      setItems([
        {
          id: `item-${Date.now()}-1`,
          details: 'Freight',
          description: `OCEAN FREIGHT TO ${booking.pod || 'DESTINATION'} - $ 1,800 X ${parsedCount} CONT. (${parsedSize})`,
          currency: 'USD',
          unitPrice: 1800,
          quantity: parsedCount,
          taxRate: 0,
          lineTotalJpy: Math.round(1800 * parsedCount * nextRate),
        },
        {
          id: `item-${Date.now()}-2`,
          details: 'Doc Fee',
          description: 'DOCUMENTATION FEE (PER B/L)',
          currency: 'JPY',
          unitPrice: 6600,
          quantity: 1,
          taxRate: 10,
          lineTotalJpy: 7260,
        },
        {
          id: `item-${Date.now()}-3`,
          details: 'THC',
          description: `TERMINAL HANDLING CHARGE (THC) - ${parsedCount} CONT.`,
          currency: 'JPY',
          unitPrice: 35000,
          quantity: parsedCount,
          taxRate: 10,
          lineTotalJpy: Math.round(35000 * parsedCount * 1.1),
        },
        {
          id: `item-${Date.now()}-4`,
          details: 'Seal Fee',
          description: `CONTAINER SEAL FEE - ${parsedCount} CONT.`,
          currency: 'JPY',
          unitPrice: 1500,
          quantity: parsedCount,
          taxRate: 10,
          lineTotalJpy: Math.round(1500 * parsedCount * 1.1),
        },
      ]);
    }
  };

  const applyDrayagesData = (drayageRecords: DrayageRecord[]) => {
    if (!drayageRecords || drayageRecords.length === 0) return;
    const first = drayageRecords[0];
    const today = getLocalIsoDate();
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    setIsDueDateManual(false);

    const matchedCustomer =
      customers.find((c) => first.linkedCustomerId && c.id === first.linkedCustomerId) ||
      customers.find(
        (c) => c.name.trim().toLowerCase() === first.customerCompany.trim().toLowerCase()
      );

    const matchedBooking =
      availableBookings.find((b) => first.linkedBookingId && b.id === first.linkedBookingId) ||
      availableBookings.find(
        (b) =>
          first.bookingNo &&
          b.bookingNumber.trim().toUpperCase() === first.bookingNo.trim().toUpperCase()
      );

    const containerNumbers = Array.from(
      new Set(drayageRecords.map((r) => (r.containerNo || '').trim()).filter(Boolean))
    ).join(', ');
    const bookingNos = Array.from(
      new Set(drayageRecords.map((r) => (r.bookingNo || '').trim()).filter(Boolean))
    ).join(', ');

    const nextRate = 155.0;
    setExchangeRateInput('155');

    setFormData((prev) => ({
      ...prev,
      invoiceNo: `YTL-FI-${randomNum}`,
      date: today,
      paymentDueDate: addDaysToDate(today, 5),
      status: 'UNPAID',
      customerName: matchedCustomer?.name || first.customerCompany,
      customerAddress:
        first.customerAddress ||
        (matchedCustomer
          ? [matchedCustomer.addressLine1, matchedCustomer.addressLine2].filter(Boolean).join(', ')
          : ''),
      portFrom: first.pickupLocation || matchedBooking?.pol || '',
      portTo: first.deliveryLocation || matchedBooking?.pod || '',
      shippingCompany: matchedBooking?.shippingCompany || first.truckingCompany || '',
      vesselVoyage: matchedBooking
        ? `${matchedBooking.vessel} ${matchedBooking.voyage}`.trim()
        : '',
      etd: matchedBooking?.etd || first.pickupDate || '',
      eta: matchedBooking?.eta || first.deliveryDate || '',
      bookingNo: bookingNos || first.bookingNo || '',
      shipmentNo: matchedBooking?.shipmentNo || '',
      blNo: matchedBooking?.blNo || '',
      shipmentMode: `${drayageRecords.length} X ${first.containerSize || "40' HC"} (DRAYAGE)`,
      freightTerm: matchedBooking?.freightTerm?.includes('COLLECT') ? 'COLLECT' : 'PREPAID',
      exchangeRate: nextRate,
      invoiceCurrency: 'JPY',
      discountJpy: 0,
      discountUsd: 0,
      subTotalUsd: 0,
      grandTotalUsd: 0,
      amountReceivedJpy: 0,
      amountReceivedUsd: 0,
      outstandingBalanceUsd: 0,
      containerCount: drayageRecords.length,
      containerSize: first.containerSize || "40' HC",
      containerNumbers,
      linkedBookingId: matchedBooking?.id || first.linkedBookingId,
      linkedDrayageIds: drayageRecords.map((r) => r.id),
      linkedDrayageNos: drayageRecords.map((r) => r.drayageNo),
      remarks:
        drayageRecords.length === 1
          ? `DRAYAGE ORDER: ${first.drayageNo} · HAULER: ${first.truckingCompany || '-'}${first.pickupLocation ? ` · ROUTE: ${first.pickupLocation} -> ${first.deliveryLocation}` : ''}`
          : `COMBINED DRAYAGE ORDERS: ${drayageRecords.map((r) => r.drayageNo).join(', ')}`,
    }));

    const nextItems: InvoiceItem[] = [];
    const nextCosts: QuotationCostItem[] = [];

    drayageRecords.forEach((rec, recIdx) => {
      const routeTag =
        rec.pickupLocation || rec.deliveryLocation
          ? `${rec.pickupLocation || '-'} -> ${rec.deliveryLocation || '-'}`
          : '';
      const refTag = [rec.drayageNo, rec.containerNo].filter(Boolean).join(' / ');

      if (rec.sellItems && rec.sellItems.length > 0) {
        rec.sellItems.forEach((si, sIdx) => {
          const taxRate = si.taxRate === 10 ? 10 : 0;
          const unitPrice = Math.max(0, Math.round(si.amountJpy || 0));
          const lineTotalJpy = Math.round(unitPrice * (1 + taxRate / 100));
          nextItems.push({
            id: `item-${Date.now()}-${recIdx}-${sIdx}`,
            details: 'Drayage',
            description: `${si.description}${refTag ? ` [${refTag}]` : ''}${sIdx === 0 && routeTag ? ` · ${routeTag}` : ''}`,
            currency: 'JPY',
            unitPrice,
            quantity: 1,
            taxRate,
            lineTotalJpy,
            lineTotalUsd: 0,
          });
        });
      } else {
        const unitPrice = Math.max(0, Math.round(rec.sellingRateJpy || 0));
        nextItems.push({
          id: `item-${Date.now()}-${recIdx}-0`,
          details: 'Drayage',
          description: `CONTAINER DRAYAGE${refTag ? ` [${refTag}]` : ''}${routeTag ? ` · ${routeTag}` : ''}`,
          currency: 'JPY',
          unitPrice,
          quantity: 1,
          taxRate: 0,
          lineTotalJpy: unitPrice,
          lineTotalUsd: 0,
        });
      }

      if (rec.costItems && rec.costItems.length > 0) {
        rec.costItems.forEach((ci, cIdx) => {
          const taxRate = ci.taxRate === 10 ? 10 : 0;
          const unitCost = Math.max(0, Math.round(ci.amountJpy || 0));
          if (unitCost <= 0) return;
          nextCosts.push({
            id: `aci-${Date.now()}-${recIdx}-${cIdx}`,
            category: ci.isExtra ? 'Other Extra Cost' : 'Drayage / Inland Trucking',
            description: `${ci.description}${refTag ? ` [${refTag}]` : ''}`,
            supplierName: ci.supplierName || rec.truckingCompany || '',
            currency: 'JPY',
            exchangeRate: 1,
            unitCost,
            quantity: 1,
            taxRate,
            lineCostJpy: Math.round(unitCost * (1 + taxRate / 100)),
            isPenaltyOrExtra: Boolean(ci.isExtra),
            costDate: rec.pickupDate || rec.date || today,
          });
        });
      } else if ((rec.drayageCostJpy || 0) > 0) {
        const unitCost = Math.max(0, Math.round(rec.drayageCostJpy || 0));
        nextCosts.push({
          id: `aci-${Date.now()}-${recIdx}-0`,
          category: 'Drayage / Inland Trucking',
          description: `Hauler Drayage Cost${refTag ? ` [${refTag}]` : ''}`,
          supplierName: rec.truckingCompany || '',
          currency: 'JPY',
          exchangeRate: 1,
          unitCost,
          quantity: 1,
          taxRate: 0,
          lineCostJpy: unitCost,
          isPenaltyOrExtra: false,
          costDate: rec.pickupDate || rec.date || today,
        });
      }
    });

    setItems(
      nextItems.length > 0
        ? nextItems
        : [
            {
              id: `item-${Date.now()}-1`,
              details: 'Drayage',
              description: 'CONTAINER DRAYAGE CHARGE',
              currency: 'JPY',
              unitPrice: 0,
              quantity: 1,
              taxRate: 10,
              lineTotalJpy: 0,
              lineTotalUsd: 0,
            },
          ]
    );
    setActualCostItems(nextCosts);
    setDirectActualCostJpy(0);
    setDirectActualCostUsd(0);
  };

  const handleSyncContainerCharges = (targetCount?: number, targetSize?: string) => {
    const count = targetCount !== undefined ? targetCount : (formData.containerCount || 1);
    const size = targetSize !== undefined ? targetSize : (formData.containerSize || "40' HC");

    setItems((prevItems) =>
      prevItems.map((item) => {
        const isContainerCharge =
          item.details === 'Freight' ||
          item.details === 'THC' ||
          item.details === 'Seal Fee' ||
          item.details === 'Drayage' ||
          item.details === 'Inspection Fee' ||
          /CONT|CONTAINER|FREIGHT/i.test(item.details) ||
          /CONT|CONTAINER/i.test(item.description);

        if (isContainerCharge) {
          let updatedDesc = item.description;
          if (item.details === 'Freight') {
            const sym = item.currency === 'USD' ? '$' : item.currency === 'EURO' ? '€' : '¥';
            updatedDesc = `OCEAN FREIGHT - ${sym} ${item.unitPrice.toLocaleString()} X ${count} CONT. (${size}) TAX FREE`;
          } else if (item.details === 'THC') {
            updatedDesc = `TERMINAL HANDLING CHARGE (THC) - ${count} CONT.`;
          } else if (item.details === 'Seal Fee') {
            updatedDesc = `CONTAINER SEAL FEE - ${count} CONT.`;
          }

          return {
            ...item,
            quantity: count,
            description: updatedDesc,
          };
        }
        return item;
      })
    );
  };

  const handleContainerCountInput = (newCount: number) => {
    const count = Math.max(1, newCount);
    setFormData((prev) => ({
      ...prev,
      containerCount: count,
      shipmentMode: `${count} X ${prev.containerSize || "40' HC"}`,
    }));
    handleSyncContainerCharges(count, formData.containerSize);
  };

  const handleFieldChange = (field: keyof FreightInvoice, value: any) => {
    setIsDirty(true);
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleAddItem = (detailsType = 'Other Charges') => {
    setIsDirty(true);
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}`,
      details: detailsType,
      description: `${detailsType.toUpperCase()} CHARGE`,
      currency: isUsdMode ? 'USD' : 'JPY',
      unitPrice: isUsdMode ? 100 : 5000,
      quantity: 1,
      taxRate: 0,
      lineTotalJpy: isUsdMode ? 0 : 5000,
      lineTotalUsd: isUsdMode ? 100 : 0,
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleConvertAllItemsToUsd = () => {
    setIsDirty(true);
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        currency: 'USD',
      }))
    );
  };

  const handleItemChange = (
    index: number,
    field: keyof InvoiceItem,
    value: any
  ) => {
    setIsDirty(true);
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleRemoveItem = (index: number) => {
    setIsDirty(true);
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAutoNumber = () => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    setFormData((prev) => ({ ...prev, invoiceNo: `YTL-FI-${randomNum}` }));
  };

  const handleAddCostItem = (
    category = 'Shipping Line Ocean Freight',
    isPenaltyOrExtra = false,
    currency: 'USD' | 'JPY' | 'EURO' = 'JPY'
  ) => {
    setIsDirty(true);
    const seedAmount =
      actualCostItems.length === 0 && !isUsdMode && directActualCostJpy > 0 && currency === 'JPY'
        ? directActualCostJpy
        : actualCostItems.length === 0 && isUsdMode && directActualCostUsd > 0 && currency === 'USD'
        ? directActualCostUsd
        : 0;
    const fallbackFx = formData.exchangeRate && formData.exchangeRate > 0 ? formData.exchangeRate : 155;
    const fxRate = currency === 'JPY' ? (isUsdMode ? 155 : 1) : fallbackFx;
    const newItem: QuotationCostItem = {
      id: `aci-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category,
      description: '',
      supplierName: formData.shippingCompany || '',
      currency,
      exchangeRate: fxRate,
      unitCost: seedAmount,
      quantity: 1,
      taxRate: 0,
      lineCostJpy: currency === 'JPY' ? seedAmount : Math.round(seedAmount * fxRate),
      isPenaltyOrExtra,
      costDate: getLocalIsoDate(),
    };
    setActualCostItems((prev) => [...prev, newItem]);
    if (actualCostItems.length === 0 && (directActualCostJpy > 0 || directActualCostUsd > 0)) {
      setDirectActualCostJpy(0);
      setDirectActualCostUsd(0);
    }
  };

  const handleCostItemChange = (
    index: number,
    field: keyof QuotationCostItem,
    value: any
  ) => {
    setIsDirty(true);
    setActualCostItems((prev) => {
      const updated = [...prev];
      const next = { ...updated[index], [field]: value };
      const fallbackFx = formData.exchangeRate && formData.exchangeRate > 0 ? formData.exchangeRate : 155;
      if (field === 'currency') {
        if (value === 'JPY') {
          next.exchangeRate = isUsdMode ? 155 : 1;
        } else if (!next.exchangeRate || next.exchangeRate <= 1) {
          next.exchangeRate = fallbackFx;
        }
      }
      updated[index] = next;
      return updated;
    });
  };

  const handleRemoveCostItem = (index: number) => {
    setIsDirty(true);
    setActualCostItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedInputRate = parseFloat(exchangeRateInput.trim());
    const rawRate =
      exchangeRateInput.trim() !== '' && Number.isFinite(parsedInputRate) && parsedInputRate > 0
        ? parsedInputRate
        : Number(formData.exchangeRate) || 0;
    const usdOnly = !(rawRate > 0);
    const now = new Date().toISOString();

    const finalItems: InvoiceItem[] = items.map((item) => {
      const lineTotalUsd = calculateLineTotalUsd(
        item.currency,
        item.unitPrice,
        item.quantity,
        item.taxRate
      );
      const lineTotalJpy = usdOnly
        ? 0
        : calculateLineTotal(
            item.currency,
            item.unitPrice,
            item.quantity,
            item.taxRate,
            rawRate
          );
      return {
        ...item,
        lineTotalJpy,
        lineTotalUsd,
      };
    });

    const subTotalUsd = usdOnly
      ? roundUsd(finalItems.reduce((acc, cur) => acc + (cur.lineTotalUsd || 0), 0))
      : 0;
    const discountUsd = usdOnly ? roundUsd(Number(formData.discountUsd) || 0) : 0;
    const grandTotalUsd = usdOnly ? roundUsd(Math.max(0, subTotalUsd - discountUsd)) : 0;

    const subTotalJpy = usdOnly
      ? 0
      : finalItems.reduce((acc, cur) => acc + cur.lineTotalJpy, 0);
    const discountJpy = usdOnly ? 0 : Number(formData.discountJpy) || 0;
    const grandTotalJpy = usdOnly ? 0 : Math.max(0, subTotalJpy - discountJpy);

    const costFallbackRate = usdOnly ? 155 : rawRate;
    const finalCostItems = canEditCosting
      ? actualCostItems.map((ci) => ({
          ...ci,
          lineCostJpy: computeCostItemJpy(ci, costFallbackRate),
        }))
      : initialData?.actualCostItems || [];

    const finalActualCostJpy = usdOnly
      ? 0
      : canEditCosting
      ? finalCostItems.length > 0
        ? finalCostItems.reduce((acc, ci) => acc + ci.lineCostJpy, 0)
        : Math.max(0, Math.round(directActualCostJpy || 0))
      : Math.max(0, Math.round(initialData?.actualShippingCostJpy || 0));

    const finalActualCostUsd = usdOnly
      ? canEditCosting
        ? finalCostItems.length > 0
          ? roundUsd(finalCostItems.reduce((acc, ci) => acc + computeCostItemUsd(ci), 0))
          : roundUsd(Math.max(0, directActualCostUsd || 0))
        : roundUsd(Math.max(0, initialData?.actualShippingCostUsd || 0))
      : 0;

    const hasCostInfo =
      finalCostItems.length > 0 || finalActualCostJpy > 0 || finalActualCostUsd > 0;
    const finalNetPLJpy = usdOnly || !hasCostInfo ? 0 : grandTotalJpy - finalActualCostJpy;
    const finalNetPLUsd =
      usdOnly && hasCostInfo ? roundUsd(grandTotalUsd - finalActualCostUsd) : 0;
    const finalMarginPct = !hasCostInfo
      ? 0
      : usdOnly
      ? grandTotalUsd > 0
        ? Math.round((finalNetPLUsd / grandTotalUsd) * 1000) / 10
        : finalActualCostUsd > 0
        ? -100
        : 0
      : grandTotalJpy > 0
      ? Math.round((finalNetPLJpy / grandTotalJpy) * 1000) / 10
      : finalActualCostJpy > 0
      ? -100
      : 0;

    const receivedJpy = usdOnly
      ? 0
      : Math.max(0, Math.round(Number(formData.amountReceivedJpy) || 0));
    const receivedUsd = usdOnly
      ? roundUsd(Math.max(0, Number(formData.amountReceivedUsd) || 0))
      : 0;
    const fallbackInvoiceNo = `YTL-FI-${Math.floor(100000 + Math.random() * 900000)}`;
    const resolvedInvoiceNo = (formData.invoiceNo || '').trim() || fallbackInvoiceNo;
    const resolvedCostUpdatedAt = canEditCosting
      ? hasCostInfo
        ? now
        : ''
      : initialData?.actualCostUpdatedAt || '';

    const draftInvoice: FreightInvoice = {
      ...(formData as FreightInvoice),
      id: initialData?.id || `inv-${Date.now()}`,
      invoiceNo: resolvedInvoiceNo,
      date: formData.date || getLocalIsoDate(),
      paymentDueDate: formData.paymentDueDate || '',
      customerName: (formData.customerName || '').trim(),
      customerAddress: (formData.customerAddress || '').trim(),
      portFrom: (formData.portFrom || '').trim(),
      portTo: (formData.portTo || '').trim(),
      shippingCompany: (formData.shippingCompany || '').trim(),
      vesselVoyage: (formData.vesselVoyage || '').trim(),
      etd: (formData.etd || '').trim(),
      eta: (formData.eta || '').trim(),
      blNo: (formData.blNo || '').trim(),
      bookingNo: (formData.bookingNo || '').trim(),
      shipmentNo: (formData.shipmentNo || '').trim(),
      shipmentMode: (formData.shipmentMode || '').trim(),
      freightTerm: formData.freightTerm || 'PREPAID',
      exchangeRate: usdOnly ? 0 : rawRate,
      invoiceCurrency: usdOnly ? 'USD' : 'JPY',
      containerCount: Number(formData.containerCount) || 1,
      containerSize: formData.containerSize || "40' HC",
      containerNumbers: formData.containerNumbers || '',
      remarks: formData.remarks || '',
      items: finalItems,
      subTotalJpy,
      discountJpy,
      grandTotalJpy,
      subTotalUsd,
      discountUsd,
      grandTotalUsd,
      amountReceivedJpy: receivedJpy,
      outstandingBalanceJpy: usdOnly ? 0 : Math.max(0, grandTotalJpy - receivedJpy),
      amountReceivedUsd: receivedUsd,
      outstandingBalanceUsd: usdOnly ? roundUsd(Math.max(0, grandTotalUsd - receivedUsd)) : 0,
      actualCostItems: finalCostItems,
      actualShippingCostJpy: finalActualCostJpy,
      actualShippingCostUsd: finalActualCostUsd,
      netProfitLossJpy: finalNetPLJpy,
      netProfitLossUsd: finalNetPLUsd,
      profitMarginPct: finalMarginPct,
      actualCostUpdatedAt: resolvedCostUpdatedAt,
      createdAt: initialData?.createdAt || now,
      updatedAt: now,
    };

    const computedFinance = computeCustomerInvoiceFinance(draftInvoice);
    draftInvoice.status = computedFinance.invoiceStatus;
    if (usdOnly) {
      draftInvoice.outstandingBalanceUsd = computedFinance.outstandingUsd;
    } else {
      draftInvoice.outstandingBalanceJpy = computedFinance.outstandingJpy;
    }

    onSave(draftInvoice);
    forceClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <div
          className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl my-auto overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 shrink-0">
            <div className="min-w-0 pr-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {initialData ? 'Edit Freight Invoice' : 'Create New Freight Invoice'}
                </h3>
                {initialData?.createdAt && (
                  <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10.5px] font-semibold">
                    Created: {formatInvoiceCreatedDateTime(initialData.createdAt)}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Leave Exchange Rate blank for a USD-only invoice, or enter a rate for JPY conversion · Auto-captures creation date &amp; time on save
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close modal"
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

        {/* Autofill from Booking by Booking Number ONLY (Optional — leave blank for manual invoice) */}
        {availableBookings.length > 0 && !initialData && (
          <div className="px-4 sm:px-6 py-2.5 bg-sky-50 border-b border-sky-100 space-y-1.5 text-xs shrink-0">
            <div ref={bookingSearchRef} className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-2 max-w-xl">
              <span className="font-semibold text-sky-900 flex items-center gap-1.5 shrink-0">
                <Link2 className="w-4 h-4 text-sky-600" />
                From Booking (Booking No):
              </span>
              <div className="relative flex-1 w-full">
                <Search className="w-3.5 h-3.5 text-sky-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={bookingSearchQuery}
                  onFocus={() => setIsBookingDropdownOpen(true)}
                  onChange={(e) => {
                    setBookingSearchQuery(e.target.value.toUpperCase());
                    setIsBookingDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (bookingFilteredResults.length > 0) {
                        const exact =
                          bookingFilteredResults.find(
                            (b) =>
                              b.bookingNumber.toUpperCase() === bookingSearchQuery.trim().toUpperCase()
                          ) || bookingFilteredResults[0];
                        applyBookingData(exact);
                        setBookingSearchQuery(exact.bookingNumber);
                        setIsBookingDropdownOpen(false);
                        setIsDirty(true);
                      }
                    }
                  }}
                  placeholder="Search Booking No only..."
                  className="w-full pl-8 pr-7 py-2 sm:py-1.5 text-base sm:text-xs bg-white border border-sky-300 rounded text-slate-900 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                {bookingSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setBookingSearchQuery('');
                      setIsBookingDropdownOpen(true);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title="Clear booking search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {isBookingDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-sky-300 rounded-lg shadow-xl z-40 max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {bookingFilteredResults.length === 0 ? (
                      <div className="px-3 py-2.5 text-[11px] text-slate-500 italic">
                        No booking found matching Booking No &ldquo;{bookingSearchQuery}&rdquo;. You can still enter a manual invoice below.
                      </div>
                    ) : (
                      bookingFilteredResults.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            applyBookingData(b);
                            setBookingSearchQuery(b.bookingNumber);
                            setIsBookingDropdownOpen(false);
                            setIsDirty(true);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-sky-50 transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="font-mono font-bold text-sky-900 text-xs">
                            {b.bookingNumber}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate">
                            {b.customerCompany} · {b.pod || b.pody}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="text-[10.5px] text-sky-800/80 font-medium">
              Optional quick import by Booking No — or fill fields manually below for a standalone Freight Invoice.
            </div>
          </div>
        )}

        {formData.linkedDrayageNos && formData.linkedDrayageNos.length > 0 && (
          <div className="px-4 sm:px-6 py-2 bg-emerald-50 border-b border-emerald-200 text-[11px] text-emerald-900 font-semibold flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>
              Linked to Drayage: <span className="font-mono font-bold">{formData.linkedDrayageNos.join(', ')}</span> — Customer billing &amp; hauler cost items carried over automatically.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div ref={scrollContainerRef} className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {/* Section 1: Invoice Header Info */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 sm:gap-4">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invoice No
                </label>
                <button
                  type="button"
                  onClick={handleAutoNumber}
                  className="text-[11px] text-sky-700 hover:underline flex items-center gap-1 font-medium"
                >
                  <Sparkles className="w-3 h-3" /> Auto
                </button>
              </div>
              <input
                type="text"
                
                value={formData.invoiceNo || ''}
                onChange={(e) => handleFieldChange('invoiceNo', e.target.value.toUpperCase())}
                placeholder="YTL-FI-133916"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={formData.date || ''}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setIsDirty(true);
                  setFormData((prev) => ({
                    ...prev,
                    date: nextDate,
                    ...(!isDueDateManual && nextDate
                      ? { paymentDueDate: addDaysToDate(nextDate, 5) }
                      : {}),
                  }));
                }}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-xs font-semibold text-rose-700">
                  Payment Due Date *
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDueDateManual(false);
                      handleFieldChange('paymentDueDate', addDaysToDate(formData.date, 5));
                    }}
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 hover:bg-rose-200 border border-rose-200 transition-colors"
                    title="Set Due Date to 5 days from Invoice Date"
                  >
                    +5 Days
                  </button>
                  {parseValidIsoDate(formData.etd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDueDateManual(true);
                        handleFieldChange('paymentDueDate', addDaysToDate(formData.etd, 5));
                      }}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 hover:bg-sky-200 border border-sky-200 transition-colors"
                      title="Set Due Date to 5 days from ETD"
                    >
                      ETD +5d
                    </button>
                  )}
                </div>
              </div>
              <input
                type="date"
                value={formData.paymentDueDate || ''}
                onChange={(e) => {
                  setIsDueDateManual(true);
                  handleFieldChange('paymentDueDate', e.target.value);
                }}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-rose-300 bg-rose-50/40 rounded-lg focus:ring-2 focus:ring-rose-500 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Status
              </label>
              <select
                value={formData.status || 'PENDING'}
                onChange={(e) => handleFieldChange('status', e.target.value as InvoiceStatus)}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-medium"
              >
                <option value="PENDING">PENDING</option>
                <option value="UNPAID">UNPAID</option>
                <option value="PAID">PAID</option>
                <option value="PARTIAL">PARTIAL</option>
                <option value="OVERDUE">OVERDUE</option>
              </select>
            </div>
          </div>

          {/* Section 2: Customer M/S & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                M / S (Customer Name) *
              </label>
              <input
                type="text"
                list="inv-customer-list"
                value={formData.customerName || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  handleFieldChange('customerName', val);
                  const found = customers.find((c) => c.name.toLowerCase() === val.toLowerCase());
                  if (found) {
                    const addr = [found.addressLine1, found.addressLine2].filter(Boolean).join(', ');
                    if (addr) handleFieldChange('customerAddress', addr);
                  }
                }}
                placeholder="e.g. HBI CO., LTD"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
              />
              <datalist id="inv-customer-list">
                {customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Customer Address
              </label>
              <input
                type="text"
                value={formData.customerAddress || ''}
                onChange={(e) => handleFieldChange('customerAddress', e.target.value)}
                placeholder="e.g. YATOMI-SHI, TOKAI, AICHI"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {/* Section 3: Vessel, Voyage, Ports, Reference */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Shipment & Logistics Parameters
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Port from
                </label>
                <input
                  type="text"
                  value={formData.portFrom || ''}
                  onChange={(e) => handleFieldChange('portFrom', e.target.value.toUpperCase())}
                  placeholder="NAGOYA"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Port to
                </label>
                <input
                  type="text"
                  value={formData.portTo || ''}
                  onChange={(e) => handleFieldChange('portTo', e.target.value.toUpperCase())}
                  placeholder="KARACHI"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shipping Line
                </label>
                <input
                  type="text"
                  value={formData.shippingCompany || ''}
                  onChange={(e) => handleFieldChange('shippingCompany', e.target.value)}
                  placeholder="TS LINES"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vessel & Voy
                </label>
                <input
                  type="text"
                  value={formData.vesselVoyage || ''}
                  onChange={(e) => handleFieldChange('vesselVoyage', e.target.value)}
                  placeholder="OKEE AURELIA 167W"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ETD
                </label>
                <input
                  type="text"
                  value={formData.etd || ''}
                  onChange={(e) => handleFieldChange('etd', e.target.value)}
                  placeholder="30-Aug-2026"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ETA
                </label>
                <input
                  type="text"
                  value={formData.eta || ''}
                  onChange={(e) => handleFieldChange('eta', e.target.value)}
                  placeholder="20-Sep-2026"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  B/L No.
                </label>
                <input
                  type="text"
                  value={formData.blNo || ''}
                  onChange={(e) => handleFieldChange('blNo', e.target.value)}
                  placeholder="120610087601"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Booking No
                </label>
                <input
                  type="text"
                  value={formData.bookingNo || ''}
                  onChange={(e) => handleFieldChange('bookingNo', e.target.value.toUpperCase())}
                  placeholder="120BK6009764"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shipment No (Linked)
                </label>
                <input
                  type="text"
                  value={formData.shipmentNo || ''}
                  onChange={(e) => handleFieldChange('shipmentNo', e.target.value.toUpperCase())}
                  placeholder="SHP-2026-001"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shipment Mode
                </label>
                <input
                  type="text"
                  value={formData.shipmentMode || ''}
                  onChange={(e) => handleFieldChange('shipmentMode', e.target.value)}
                  placeholder="Container"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Freight Term
                </label>
                <select
                  value={formData.freightTerm || 'PREPAID'}
                  onChange={(e) => handleFieldChange('freightTerm', e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                >
                  <option value="PREPAID">PREPAID</option>
                  <option value="COLLECT">COLLECT</option>
                </select>
              </div>

              <div className="col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between gap-1 mb-1 flex-wrap">
                  <label className="block text-xs font-semibold text-sky-800">
                    Exchange Rate
                  </label>
                  <div className="flex items-center gap-1 text-[10px] flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setExchangeRateInput('');
                        setFormData((prev) => ({
                          ...prev,
                          exchangeRate: 0,
                          invoiceCurrency: 'USD',
                        }));
                      }}
                      className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border font-bold transition-colors ${
                        isUsdMode
                          ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                          : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                      }`}
                      title="Leave Exchange Rate blank to generate invoice in USD only"
                    >
                      Blank (USD)
                    </button>
                    {[150, 152, 155, 158].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setIsDirty(true);
                          setExchangeRateInput(String(r));
                          setFormData((prev) => ({
                            ...prev,
                            exchangeRate: r,
                            invoiceCurrency: 'JPY',
                          }));
                        }}
                        className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border font-mono font-bold transition-colors ${
                          formData.exchangeRate === r
                            ? 'bg-sky-700 text-white border-sky-800 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        ¥{r}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Blank = USD Invoice"
                  value={exchangeRateInput}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
                    setIsDirty(true);
                    setExchangeRateInput(raw);
                    if (raw === '') {
                      setFormData((prev) => ({
                        ...prev,
                        exchangeRate: 0,
                        invoiceCurrency: 'USD',
                      }));
                    } else {
                      const num = parseFloat(raw);
                      if (!isNaN(num) && num > 0) {
                        setFormData((prev) => ({
                          ...prev,
                          exchangeRate: num,
                          invoiceCurrency: 'JPY',
                        }));
                      }
                    }
                  }}
                  onBlur={() => {
                    const raw = exchangeRateInput.trim();
                    const num = parseFloat(raw);
                    if (raw === '' || isNaN(num) || num <= 0) {
                      setExchangeRateInput('');
                      setFormData((prev) => ({
                        ...prev,
                        exchangeRate: 0,
                        invoiceCurrency: 'USD',
                      }));
                    } else {
                      setExchangeRateInput(String(num));
                      setFormData((prev) => ({
                        ...prev,
                        exchangeRate: num,
                        invoiceCurrency: 'JPY',
                      }));
                    }
                  }}
                  className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-mono font-bold ${
                    isUsdMode
                      ? 'border-emerald-400 bg-emerald-50/50 text-emerald-950 focus:ring-emerald-500 placeholder:text-emerald-700 placeholder:font-sans placeholder:font-semibold placeholder:text-xs'
                      : 'border-sky-300 bg-sky-50/40 text-slate-900 focus:ring-sky-500'
                  }`}
                />
                {isUsdMode && (
                  <div className="text-[10px] font-bold text-emerald-800 mt-0.5">
                    USD Invoice Mode Active (No JPY conversion)
                  </div>
                )}
              </div>

              <div className="col-span-2 sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  No. of Containers
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={formData.containerCount || 1}
                    onChange={(e) => handleContainerCountInput(parseInt(e.target.value) || 1)}
                    className="w-20 px-3 py-2 text-base sm:text-sm border-2 border-sky-400 bg-sky-50/50 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono font-bold text-sky-950"
                  />
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => handleContainerCountInput(cnt)}
                        className={`px-2.5 py-2 sm:px-2 sm:py-1.5 text-xs font-bold rounded border transition-colors ${
                          formData.containerCount === cnt
                            ? 'bg-sky-700 text-white border-sky-800 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {cnt}C
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Container Type & Container Numbers Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-3 p-3 bg-sky-50/60 border border-sky-200 rounded-xl">
              <div>
                <label className="block text-xs font-bold text-sky-900 mb-1">
                  Container Size / Type
                </label>
                <select
                  value={formData.containerSize || "40' HC"}
                  onChange={(e) => {
                    const newSize = e.target.value;
                    handleFieldChange('containerSize', newSize);
                    handleFieldChange('shipmentMode', `${formData.containerCount || 1} X ${newSize}`);
                    handleSyncContainerCharges(formData.containerCount, newSize);
                  }}
                  className="w-full px-3 py-2 text-base sm:text-xs border border-sky-300 rounded-lg bg-white font-semibold text-slate-900"
                >
                  <option value="40' HC">40' High Cube (40' HC)</option>
                  <option value="20' GP">20' General Purpose (20' GP)</option>
                  <option value="40' GP">40' General Purpose (40' GP)</option>
                  <option value="45' HC">45' High Cube (45' HC)</option>
                  <option value="40' RF">40' Reefer Container (40' RF)</option>
                  <option value="40' FR">40' Flat Rack (40' FR)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                  <label className="text-xs font-bold text-sky-900">
                    Container Numbers (コンテナ番号)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSyncContainerCharges()}
                    className="text-[11px] font-bold text-sky-700 hover:text-sky-900 underline flex items-center gap-1"
                    title="Recalculate line items for current container count"
                  >
                    <span>⚡ Re-Multiply {formData.containerCount || 1} Containers</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.containerNumbers || ''}
                  onChange={(e) => handleFieldChange('containerNumbers', e.target.value.toUpperCase())}
                  placeholder="e.g. MSCU1234567, TGHU7654321, TEMU9876543"
                  className="w-full px-3 py-2 text-base sm:text-xs border border-sky-300 rounded-lg bg-white font-mono font-semibold"
                />
              </div>

              {/* Seal Numbers, Gross Weight, Volume (CBM) */}
              <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-sky-200/60">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-0.5">
                    Seal Number(s)
                  </label>
                  <input
                    type="text"
                    value={formData.sealNumbers || ''}
                    onChange={(e) => handleFieldChange('sealNumbers', e.target.value)}
                    placeholder="e.g. ML-JP048291"
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-0.5">
                    Gross Weight
                  </label>
                  <input
                    type="text"
                    value={formData.grossWeightKg || ''}
                    onChange={(e) => handleFieldChange('grossWeightKg', e.target.value)}
                    placeholder="e.g. 14,500 KG"
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-0.5">
                    Measurement / Volume
                  </label>
                  <input
                    type="text"
                    value={formData.measurementCbm || ''}
                    onChange={(e) => handleFieldChange('measurementCbm', e.target.value)}
                    placeholder="e.g. 68.4 CBM"
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Line Items Table */}
          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Line Items &amp; Charges Breakdown
                </h4>
                <p className="text-[11px] text-slate-500">
                  {isUsdMode
                    ? 'Exchange Rate is blank — invoice will be generated entirely in USD ($) with no JPY conversion.'
                    : `Select USD or JPY; USD items automatically convert to JPY at rate ${formData.exchangeRate}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isUsdMode && items.some((i) => i.currency === 'JPY') && (
                  <button
                    type="button"
                    onClick={handleConvertAllItemsToUsd}
                    className="px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg border border-amber-300 transition-colors"
                  >
                    Switch All Rows to USD ($)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAddItem('Other Charges')}
                  className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg border border-sky-200 flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Charge Item
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, index) => {
                const calculatedJpy = calculateLineTotal(
                  item.currency,
                  item.unitPrice,
                  item.quantity,
                  item.taxRate,
                  formData.exchangeRate || 0
                );
                const calculatedUsd = calculateLineTotalUsd(
                  item.currency,
                  item.unitPrice,
                  item.quantity,
                  item.taxRate
                );

                return (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-50 border border-slate-300 rounded-xl space-y-2 shadow-2xs"
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      {/* Item Details Type */}
                      <div className="col-span-12 sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          Charge Type
                        </label>
                        <input
                          type="text"
                          list={`item-types-${index}`}
                          value={item.details}
                          onChange={(e) => handleItemChange(index, 'details', e.target.value)}
                          placeholder="Freight / THC"
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-bold text-slate-800"
                        />
                        <datalist id={`item-types-${index}`}>
                          {COMMON_ITEM_TYPES.map((t) => (
                            <option key={t} value={t} />
                          ))}
                        </datalist>
                      </div>

                      {/* Description */}
                      <div className="col-span-12 sm:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          Description
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                          placeholder="e.g. OCEAN FREIGHT (40' HC)"
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-medium"
                        />
                      </div>

                      {/* Currency */}
                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          Currency
                        </label>
                        <select
                          value={item.currency}
                          onChange={(e) =>
                            handleItemChange(index, 'currency', e.target.value as 'USD' | 'JPY')
                          }
                          className="w-full px-1.5 py-2 sm:py-1.5 text-base sm:text-xs border border-sky-300 rounded bg-white font-mono font-bold text-sky-950"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="JPY">JPY (¥)</option>
                        </select>
                      </div>

                      {/* Unit Price */}
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          Unit Price {item.currency === 'USD' ? '($)' : '(¥)'}
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={item.unitPrice}
                          onChange={(e) =>
                            handleItemChange(index, 'unitPrice', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-semibold"
                        />
                      </div>

                      {/* Container Quantity */}
                      <div className="col-span-4 sm:col-span-1">
                        <div className="flex items-center justify-between mb-0.5">
                          <label className="block text-[10px] font-bold text-slate-700 uppercase">
                            Qty
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const isBlank =
                                item.quantity === undefined ||
                                item.quantity === null ||
                                item.quantity === 0;
                              handleItemChange(index, 'quantity', isBlank ? 1 : null);
                            }}
                            className="text-[9.5px] text-sky-700 hover:text-sky-900 underline font-semibold cursor-pointer"
                            title="Toggle between Blank and 1"
                          >
                            {item.quantity === undefined ||
                            item.quantity === null ||
                            item.quantity === 0
                              ? 'Set 1'
                              : 'Blank'}
                          </button>
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Blank"
                          value={
                            item.quantity === undefined ||
                            item.quantity === null ||
                            item.quantity === 0
                              ? ''
                              : item.quantity
                          }
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            if (val === '') {
                              handleItemChange(index, 'quantity', null);
                            } else {
                              const num = parseFloat(val);
                              handleItemChange(
                                index,
                                'quantity',
                                isNaN(num) || num <= 0 ? null : num
                              );
                            }
                          }}
                          className={`w-full px-2 py-2 sm:py-1.5 text-base sm:text-xs border rounded font-mono text-center font-bold transition-colors ${
                            item.quantity !== undefined &&
                            item.quantity !== null &&
                            item.quantity > 0
                              ? 'border-sky-400 bg-sky-50/50 text-sky-950'
                              : 'border-slate-300 bg-slate-50 text-slate-400 placeholder:italic'
                          }`}
                        />
                      </div>

                      {/* Tax Rate */}
                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          Tax %
                        </label>
                        <select
                          value={item.taxRate || 0}
                          onChange={(e) =>
                            handleItemChange(index, 'taxRate', parseInt(e.target.value) || 0)
                          }
                          className="w-full px-1.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-semibold"
                        >
                          <option value="0">0%</option>
                          <option value="10">10%</option>
                        </select>
                      </div>

                      {/* Calculated Line Total */}
                      <div className="col-span-6 sm:col-span-1 text-right">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-0.5">
                          {isUsdMode ? 'USD Total' : 'JPY Total'}
                        </label>
                        <span className="font-mono text-xs font-extrabold text-sky-950 block py-2 sm:py-1 bg-white px-2 rounded border border-slate-200 tabular-nums">
                          {isUsdMode
                            ? formatInvoiceAmount(calculatedUsd, 'USD')
                            : `¥${calculatedJpy.toLocaleString()}`}
                        </span>
                      </div>

                      {/* Delete button */}
                      <div className="col-span-2 sm:col-span-1 text-center">
                        <label className="block text-[10px] text-transparent mb-0.5">X</label>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(index)}
                          className="w-full sm:w-auto min-h-[38px] sm:min-h-0 p-2 sm:p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded flex items-center justify-center mx-auto"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Live Formula Display for this Row */}
                    <div className="text-[10.5px] px-2 py-1 bg-white rounded border border-slate-200 font-mono text-slate-700 flex flex-wrap items-center justify-between gap-1">
                      <div>
                        <span className="font-bold text-slate-900 font-sans">Formula: </span>
                        {isUsdMode ? (
                          item.currency === 'JPY' ? (
                            <span className="text-amber-800 font-sans font-semibold">
                              Row is set to JPY while Exchange Rate is blank — switch row currency to USD ($) to include in USD total.
                            </span>
                          ) : (
                            <span>
                              ${item.unitPrice.toLocaleString()}{' '}
                              {item.quantity && Number(item.quantity) > 0
                                ? `× ${item.quantity} QTY`
                                : '(Blank Qty)'}{' '}
                              ={' '}
                              <strong className="text-emerald-900">
                                {formatInvoiceAmount(calculatedUsd, 'USD')} USD
                              </strong>{' '}
                              <span className="text-slate-600 font-sans">
                                (Direct USD · No JPY Conversion)
                              </span>
                              <span className="text-slate-600 font-semibold font-sans ml-1.5">
                                [Tax: {item.taxRate || 0}%]
                              </span>
                            </span>
                          )
                        ) : item.currency === 'USD' ? (
                          <span>
                            ${item.unitPrice.toLocaleString()}{' '}
                            {item.quantity && Number(item.quantity) > 0
                              ? `× ${item.quantity} QTY`
                              : '(Blank Qty)'}{' '}
                            ={' '}
                            <strong className="text-sky-900">
                              ${(item.unitPrice * (item.quantity || 1)).toLocaleString()} USD
                            </strong>{' '}
                            → Converted @ ¥{formData.exchangeRate || 155}/$ ={' '}
                            <strong className="text-emerald-900">
                              ¥{calculatedJpy.toLocaleString()} JPY
                            </strong>
                            <span className="text-slate-600 font-semibold font-sans ml-1.5">
                              [Tax: {item.taxRate || 0}%]
                            </span>
                          </span>
                        ) : (
                          <span>
                            ¥{item.unitPrice.toLocaleString()}{' '}
                            {item.quantity && Number(item.quantity) > 0
                              ? `× ${item.quantity} QTY`
                              : '(Blank Qty)'}{' '}
                            = ¥{(item.unitPrice * (item.quantity || 1)).toLocaleString()} JPY
                            <span className="text-slate-600 font-semibold font-sans ml-1.5">
                              [Tax: {item.taxRate || 0}%]
                            </span>
                            {item.taxRate > 0 &&
                              ` (+10% Tax = ¥${calculatedJpy.toLocaleString()} JPY)`}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans">Row #{index + 1}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 5: Totals, Discount & Transparent Currency Breakdown */}
          <div className="border-t border-slate-200 pt-4 space-y-4">
            {/* Currency & Tax Summary Card */}
            {isUsdMode ? (
              <div className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-1.5">
                  <span className="font-extrabold uppercase tracking-wide text-emerald-950">
                    USD Invoice Summary (No JPY Conversion)
                  </span>
                  <span className="font-mono text-emerald-900 font-bold bg-white px-2 py-0.5 rounded border border-emerald-300">
                    Exchange Rate: Blank (USD Direct)
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700 pt-0.5">
                  <span>All line charges are billed directly in US Dollars (USD).</span>
                  <span className="font-mono font-extrabold text-emerald-900 text-sm">
                    Grand Total: {formatInvoiceAmount(formData.grandTotalUsd || 0, 'USD')} USD
                  </span>
                </div>
              </div>
            ) : (() => {
              const rate = formData.exchangeRate || 155;
              const fxItems = items.filter((i) => i.currency === 'USD' || i.currency === 'EURO');
              const jpyItems = items.filter((i) => i.currency === 'JPY');
              const totalUsdOriginal = fxItems.reduce(
                (acc, i) => acc + i.unitPrice * (i.quantity || 1),
                0
              );
              const totalUsdInJpy = fxItems.reduce(
                (acc, i) =>
                  acc +
                  calculateLineTotal(
                    i.currency,
                    i.unitPrice,
                    i.quantity,
                    i.taxRate,
                    rate
                  ),
                0
              );

              const jpySubtotalNet = jpyItems.reduce(
                (acc, i) => acc + i.unitPrice * (i.quantity || 1),
                0
              );
              const jpyTaxAmount = jpyItems.reduce((acc, i) => {
                const base = i.unitPrice * (i.quantity || 1);
                return acc + Math.round(base * ((i.taxRate || 0) / 100));
              }, 0);
              const jpyTotalWithTax = jpySubtotalNet + jpyTaxAmount;

              return (
                <div className="bg-sky-50/70 border border-sky-300 rounded-xl p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between border-b border-sky-200 pb-1.5">
                    <span className="font-extrabold uppercase tracking-wide text-sky-950 flex items-center gap-1.5">
                      <span>📊 Currency &amp; Tax Breakdown (Customer Invoice Summary)</span>
                    </span>
                    <span className="font-mono text-sky-800 font-bold bg-white px-2 py-0.5 rounded border border-sky-200">
                      1 USD = ¥{rate.toFixed(2)} JPY
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white p-2.5 rounded-lg border border-sky-200 space-y-1">
                      <div className="flex justify-between font-bold text-sky-900">
                        <span>Ocean Freight (USD):</span>
                        <span className="font-mono text-sm">${totalUsdOriginal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 text-[11px]">
                        <span>Conversion to JPY:</span>
                        <span className="font-mono">${totalUsdOriginal.toLocaleString()} × ¥{rate}</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1">
                        <span>Freight in JPY (0% Tax):</span>
                        <span className="font-mono text-sky-950 font-extrabold">¥{totalUsdInJpy.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>Domestic Port Charges (JPY):</span>
                        <span className="font-mono">¥{jpySubtotalNet.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-amber-800 text-[11px]">
                        <span>Consumption Tax (10%):</span>
                        <span className="font-mono font-semibold">+¥{jpyTaxAmount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1">
                        <span>Total Domestic Fees:</span>
                        <span className="font-mono font-extrabold">¥{jpyTotalWithTax.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Remarks (e.g. Shipper / Reference)
                </label>
                <textarea
                  rows={3}
                  value={formData.remarks || ''}
                  onChange={(e) => handleFieldChange('remarks', e.target.value)}
                  placeholder="SHIPPER - CARCADE INTERNATIONAL LTD."
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {isUsdMode ? (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Sub Total (USD):</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatInvoiceAmount(formData.subTotalUsd || 0, 'USD')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Discount (USD):</span>
                    <div className="w-32">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formData.discountUsd || 0}
                        onChange={(e) =>
                          handleFieldChange('discountUsd', roundUsd(parseFloat(e.target.value) || 0))
                        }
                        className="w-full px-2.5 py-1.5 sm:py-1 text-base sm:text-xs border border-slate-300 rounded text-right font-mono"
                      />
                    </div>
                  </div>

                  <div className="border-t border-slate-300 pt-2 flex justify-between items-center bg-emerald-50 p-2.5 rounded">
                    <span className="font-bold text-slate-900 text-sm">Grand Total (USD):</span>
                    <span className="font-mono font-extrabold text-lg text-emerald-800 tabular-nums">
                      {formatInvoiceAmount(formData.grandTotalUsd || 0, 'USD')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-700 pt-1">
                    <span className="font-semibold">Amount Received (USD):</span>
                    <div className="w-36">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formData.amountReceivedUsd ?? 0}
                        onChange={(e) =>
                          handleFieldChange(
                            'amountReceivedUsd',
                            roundUsd(parseFloat(e.target.value) || 0)
                          )
                        }
                        className="w-full px-2.5 py-1.5 sm:py-1 text-base sm:text-xs border border-sky-300 bg-white rounded text-right font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs font-bold pt-1 border-t border-slate-200">
                    <span className="text-slate-700">Auto Outstanding Balance:</span>
                    <span
                      className={`font-mono ${
                        roundUsd(
                          Math.max(
                            0,
                            (formData.grandTotalUsd || 0) - (formData.amountReceivedUsd || 0)
                          )
                        ) > 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatInvoiceAmount(
                        Math.max(
                          0,
                          (formData.grandTotalUsd || 0) - (formData.amountReceivedUsd || 0)
                        ),
                        'USD'
                      )}
                    </span>
                  </div>
                  {roundUsd((formData.amountReceivedUsd || 0) - (formData.grandTotalUsd || 0)) > 0 && (
                    <div className="flex justify-between items-center text-xs font-bold pt-1 text-emerald-800 bg-emerald-100/70 px-2.5 py-1.5 rounded">
                      <span>Excess / Advance Credit:</span>
                      <span className="font-mono">
                        +{formatInvoiceAmount(
                          roundUsd((formData.amountReceivedUsd || 0) - (formData.grandTotalUsd || 0)),
                          'USD'
                        )}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Sub Total (JPY):</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      ¥{(formData.subTotalJpy || 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Discount (JPY):</span>
                    <div className="w-32">
                      <input
                        type="number"
                        min="0"
                        value={formData.discountJpy || 0}
                        onChange={(e) =>
                          handleFieldChange('discountJpy', parseInt(e.target.value) || 0)
                        }
                        className="w-full px-2.5 py-1.5 sm:py-1 text-base sm:text-xs border border-slate-300 rounded text-right font-mono"
                      />
                    </div>
                  </div>

                  <div className="border-t border-slate-300 pt-2 flex justify-between items-center bg-emerald-50 p-2.5 rounded">
                    <span className="font-bold text-slate-900 text-sm">Grand Total (JPY):</span>
                    <span className="font-mono font-extrabold text-lg text-emerald-800 tabular-nums">
                      ¥{(formData.grandTotalJpy || 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-700 pt-1">
                    <span className="font-semibold">Amount Received (JPY):</span>
                    <div className="w-36">
                      <input
                        type="number"
                        min="0"
                        value={formData.amountReceivedJpy ?? 0}
                        onChange={(e) =>
                          handleFieldChange('amountReceivedJpy', parseInt(e.target.value) || 0)
                        }
                        className="w-full px-2.5 py-1.5 sm:py-1 text-base sm:text-xs border border-sky-300 bg-white rounded text-right font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs font-bold pt-1 border-t border-slate-200">
                    <span className="text-slate-700">Auto Outstanding Balance:</span>
                    <span
                      className={`font-mono ${
                        Math.max(0, (formData.grandTotalJpy || 0) - (formData.amountReceivedJpy || 0)) > 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      ¥
                      {Math.max(
                        0,
                        (formData.grandTotalJpy || 0) - (formData.amountReceivedJpy || 0)
                      ).toLocaleString()}
                    </span>
                  </div>
                  {(formData.amountReceivedJpy || 0) > (formData.grandTotalJpy || 0) && (
                    <div className="flex justify-between items-center text-xs font-bold pt-1 text-emerald-800 bg-emerald-100/70 px-2.5 py-1.5 rounded">
                      <span>Excess / Advance Credit:</span>
                      <span className="font-mono">
                        +¥{((formData.amountReceivedJpy || 0) - (formData.grandTotalJpy || 0)).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Section 6: INTERNAL ONLY — Actual Shipment Cost (USD/JPY + FX + Unplanned Penalties) & Profit/Loss */}
          {(canViewProfitLoss || canEditCosting) && (
          <div
            id="internal-costing-section"
            ref={costingSectionRef}
            className="border-2 border-amber-300 bg-amber-50/40 rounded-xl p-4 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-amber-200">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    <Lock className="w-3 h-3" /> Internal Only · Hidden From Customer PDF
                  </span>
                  {formData.bookingNo && (
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono text-[10px] font-bold border border-sky-200">
                      Linked Booking: {formData.bookingNo}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 mt-1.5">
                  Actual Cost Entry (Ocean Freight, Drayage, Penalties) &amp; Profit / Loss
                </h4>
                <p className="text-[11px] text-slate-600">
                  Add or update actual costs anytime — describe any cost head manually, pick USD or JPY with its own Exchange Rate, and add future unplanned costs like drayage or penalties.
                </p>
              </div>
              {canEditCosting && (
                <button
                  type="button"
                  onClick={() => handleAddCostItem('Shipping Line Ocean Freight', false, 'USD')}
                  className="px-3 py-1.5 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300 rounded-lg border border-amber-400 flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Cost Line
                </button>
              )}
            </div>

            {/* 1-Click Quick-Add Buttons for Common & Unplanned Future Costs */}
            {canEditCosting && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-bold uppercase text-slate-600 mr-1">
                  Quick Add:
                </span>
                <button
                  type="button"
                  onClick={() => handleAddCostItem('Shipping Line Ocean Freight', false, 'USD')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 rounded-lg"
                >
                  + Ocean Freight (USD)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCostItem('Drayage / Inland Trucking', false, 'JPY')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg"
                >
                  + Drayage
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCostItem('Detention / Demurrage / Penalty', true, 'JPY')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 rounded-lg flex items-center gap-1"
                >
                  <AlertTriangle className="w-3 h-3" /> + Detention / Penalty
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCostItem('THC & Port Charges', false, 'JPY')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg"
                >
                  + THC / Local
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCostItem('', false, 'JPY')}
                  className="px-2.5 py-1 text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg"
                >
                  + Custom Cost Head
                </button>
              </div>
            )}

            {/* Quick Single-Amount Entry (when no itemized cost rows added) */}
            {actualCostItems.length === 0 ? (
              <div className="bg-white border border-amber-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    {isUsdMode ? 'Quick Total Actual Cost (USD)' : 'Quick Total Actual Cost (JPY)'}
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Enter a flat {isUsdMode ? 'USD' : 'JPY'} total here, or use the <strong>Quick Add</strong> buttons above for USD/JPY itemized costs, exchange rates, drayage &amp; penalties.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-bold text-slate-600">
                    {isUsdMode ? '$' : '¥'}
                  </span>
                  {isUsdMode ? (
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!canEditCosting}
                      value={directActualCostUsd || ''}
                      onChange={(e) => {
                        setIsDirty(true);
                        setDirectActualCostUsd(roundUsd(Math.max(0, parseFloat(e.target.value) || 0)));
                      }}
                      placeholder="0.00"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-amber-300 bg-amber-50/40 rounded-lg font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                    />
                  ) : (
                    <input
                      type="number"
                      min="0"
                      disabled={!canEditCosting}
                      value={directActualCostJpy || ''}
                      onChange={(e) => {
                        setIsDirty(true);
                        setDirectActualCostJpy(Math.max(0, parseInt(e.target.value, 10) || 0));
                      }}
                      placeholder="0"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-amber-300 bg-amber-50/40 rounded-lg font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {computedActualCostItems.map((ci, idx) => (
                  <div
                    key={ci.id}
                    className={`border rounded-xl p-3 space-y-2 text-xs ${
                      ci.isPenaltyOrExtra
                        ? 'bg-rose-50/50 border-rose-300'
                        : 'bg-white border-amber-200'
                    }`}
                  >
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-12 sm:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          Cost Head (Manual Describe) *
                        </label>
                        <input
                          type="text"
                          list={`aci-cat-${idx}`}
                          disabled={!canEditCosting}
                          value={ci.category}
                          onChange={(e) => handleCostItemChange(idx, 'category', e.target.value)}
                          placeholder="e.g. Drayage / Detention / Ocean Freight"
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-semibold disabled:opacity-60"
                        />
                        <datalist id={`aci-cat-${idx}`}>
                          {ACTUAL_COST_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat} />
                          ))}
                        </datalist>
                      </div>

                      <div className="col-span-12 sm:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          Notes / Bill Ref / Reason
                        </label>
                        <input
                          type="text"
                          disabled={!canEditCosting}
                          value={ci.description}
                          onChange={(e) => handleCostItemChange(idx, 'description', e.target.value)}
                          placeholder="e.g. Extra port storage / carrier bill #"
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white disabled:opacity-60"
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          Curr
                        </label>
                        <select
                          disabled={!canEditCosting}
                          value={ci.currency}
                          onChange={(e) =>
                            handleCostItemChange(idx, 'currency', e.target.value as 'USD' | 'JPY' | 'EURO')
                          }
                          className="w-full px-1.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-bold disabled:opacity-60"
                        >
                          <option value="USD">USD</option>
                          <option value="JPY">JPY</option>
                          <option value="EURO">EUR</option>
                        </select>
                      </div>

                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-sky-800 uppercase mb-0.5">
                          FX Rate
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={!canEditCosting || (ci.currency === 'JPY' && !isUsdMode)}
                          value={
                            ci.currency === 'JPY'
                              ? isUsdMode
                                ? ci.exchangeRate || 155
                                : 1
                              : (ci.exchangeRate ?? (formData.exchangeRate && formData.exchangeRate > 0 ? formData.exchangeRate : 155))
                          }
                          onChange={(e) =>
                            handleCostItemChange(
                              idx,
                              'exchangeRate',
                              parseFloat(e.target.value) || 0
                            )
                          }
                          title="Actual Exchange Rate for this cost item"
                          className={`w-full px-2 py-2 sm:py-1.5 text-base sm:text-xs border rounded font-mono font-bold ${
                            ci.currency === 'JPY' && !isUsdMode
                              ? 'border-slate-200 bg-slate-100 text-slate-400'
                              : 'border-sky-300 bg-sky-50/50 text-sky-950'
                          }`}
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          Amount ({ci.currency})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          disabled={!canEditCosting}
                          value={ci.unitCost}
                          onChange={(e) =>
                            handleCostItemChange(idx, 'unitCost', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-semibold disabled:opacity-60"
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          Qty
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="1"
                          disabled={!canEditCosting}
                          value={ci.quantity ?? 1}
                          onChange={(e) =>
                            handleCostItemChange(idx, 'quantity', parseFloat(e.target.value) || 1)
                          }
                          className="w-full px-2 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono text-center disabled:opacity-60"
                        />
                      </div>

                      <div className="col-span-8 sm:col-span-1 text-right">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                          {isUsdMode ? 'USD Cost' : 'JPY Cost'}
                        </label>
                        <div className="font-mono font-extrabold text-slate-900 py-2 sm:py-1.5 bg-slate-50 px-1.5 rounded border border-slate-200 tabular-nums">
                          {isUsdMode
                            ? formatInvoiceAmount(ci.lineCostUsd, 'USD')
                            : `¥${ci.lineCostJpy.toLocaleString()}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-[11px]">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Tax:</span>
                          <select
                            disabled={!canEditCosting}
                            value={ci.taxRate || 0}
                            onChange={(e) =>
                              handleCostItemChange(idx, 'taxRate', parseInt(e.target.value, 10) || 0)
                            }
                            className="px-1.5 py-1 sm:py-0.5 border border-slate-300 rounded bg-white font-mono text-sm sm:text-[11px]"
                          >
                            <option value="0">0%</option>
                            <option value="10">10%</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Date:</span>
                          <input
                            type="date"
                            disabled={!canEditCosting}
                            value={ci.costDate || ''}
                            onChange={(e) => handleCostItemChange(idx, 'costDate', e.target.value)}
                            className="px-1.5 py-1 sm:py-0.5 border border-slate-300 rounded bg-white font-mono text-sm sm:text-[11px]"
                          />
                        </div>

                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-rose-800">
                          <input
                            type="checkbox"
                            disabled={!canEditCosting}
                            checked={Boolean(ci.isPenaltyOrExtra)}
                            onChange={(e) =>
                              handleCostItemChange(idx, 'isPenaltyOrExtra', e.target.checked)
                            }
                            className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                          />
                          <span>Unplanned / Penalty / Extra Cost</span>
                        </label>
                      </div>

                      {canEditCosting && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCostItem(idx)}
                          className="text-[11px] text-rose-600 hover:text-rose-800 flex items-center gap-1 font-semibold py-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Live Selling vs Actual Cost vs Net Profit / Loss Cards */}
            {canViewProfitLoss ? (() => {
              const displaySelling = isUsdMode
                ? formatInvoiceAmount(liveSellingUsd, 'USD')
                : `¥${liveSellingJpy.toLocaleString()}`;
              const displayCost = isUsdMode
                ? formatInvoiceAmount(resolvedActualCostUsd, 'USD')
                : `¥${resolvedActualCostJpy.toLocaleString()}`;
              const netVal = isUsdMode ? liveNetProfitLossUsd : liveNetProfitLossJpy;
              const activeCostCount = isUsdMode ? resolvedActualCostUsd : resolvedActualCostJpy;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="bg-white border border-sky-200 rounded-lg p-3">
                    <div className="text-[10px] font-bold uppercase text-sky-800">
                      A. Selling Price (Customer)
                    </div>
                    <div className="text-lg font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      {displaySelling}
                    </div>
                    <div className="text-[10px] text-slate-500">Synced automatically from Grand Total</div>
                  </div>

                  <div className="bg-white border border-amber-300 rounded-lg p-3">
                    <div className="text-[10px] font-bold uppercase text-amber-800">
                      B. Total Actual Cost
                    </div>
                    <div className="text-lg font-mono font-extrabold text-amber-950 mt-0.5 tabular-nums">
                      {displayCost}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {actualCostItems.length > 0
                        ? `${actualCostItems.length} cost item(s)`
                        : activeCostCount > 0
                        ? 'Direct flat cost amount'
                        : 'Not entered yet'}
                    </div>
                  </div>

                  <div
                    className={`border-2 rounded-lg p-3 ${
                      !liveHasCostEntered
                        ? 'bg-slate-50 border-slate-300'
                        : netVal >= 0
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-rose-50 border-rose-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-extrabold uppercase ${
                          !liveHasCostEntered
                            ? 'text-slate-600'
                            : netVal >= 0
                            ? 'text-emerald-800'
                            : 'text-rose-800'
                        }`}
                      >
                        {!liveHasCostEntered
                          ? 'C. Net Profit / Loss'
                          : netVal >= 0
                          ? 'C. Net Profit'
                          : 'C. Net Loss'}
                      </span>
                      {liveHasCostEntered &&
                        (netVal >= 0 ? (
                          <TrendingUp className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-rose-700" />
                        ))}
                    </div>
                    <div
                      className={`text-lg font-mono font-extrabold mt-0.5 tabular-nums ${
                        !liveHasCostEntered
                          ? 'text-slate-500'
                          : netVal >= 0
                          ? 'text-emerald-800'
                          : 'text-rose-700'
                      }`}
                    >
                      {!liveHasCostEntered ? (
                        'Cost Pending'
                      ) : (
                        <>
                          {netVal >= 0 ? '+' : '-'}
                          {isUsdMode
                            ? formatInvoiceAmount(Math.abs(netVal), 'USD')
                            : `¥${Math.abs(netVal).toLocaleString()}`}
                        </>
                      )}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      {!liveHasCostEntered
                        ? 'Enter actual cost above to compute Net P&L'
                        : `Margin: ${liveProfitMarginPct}% · Selling − Actual Cost`}
                    </div>
                  </div>
                </div>
              );
            })() : (
              <div className="bg-white border border-amber-300 rounded-lg p-3 flex items-center justify-between text-xs">
                <span className="font-bold text-amber-900">
                  Total Actual Cost Entered:
                </span>
                <span className="font-mono font-extrabold text-base text-amber-950">
                  {isUsdMode
                    ? formatInvoiceAmount(resolvedActualCostUsd, 'USD')
                    : `¥${resolvedActualCostJpy.toLocaleString()}`}
                </span>
              </div>
            )}
          </div>
          )}
          </div>

          {/* Actions Sticky Footer */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 shrink-0">
            <button
              type="button"
              onClick={requestClose}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-6 py-2.5 text-xs sm:text-sm font-bold text-white bg-sky-700 rounded-lg hover:bg-sky-800 shadow-sm transition-colors"
            >
              {initialData ? 'Update Freight Invoice' : 'Save & Generate Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>

    <UnsavedChangesDialog
      isOpen={showUnsavedPrompt}
      onKeepEditing={() => setShowUnsavedPrompt(false)}
      onDiscardAndClose={forceClose}
    />
    </>
  );
};
