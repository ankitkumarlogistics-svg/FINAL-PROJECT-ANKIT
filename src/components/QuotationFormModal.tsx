import React, { useState, useEffect, useCallback } from 'react';
import {
  Quotation,
  QuotationStatus,
  InvoiceItem,
} from '../types';
import {
  DEFAULT_QUOTATION_TERMS,
  formatTermsListToText,
  getQuotationTermsArray,
} from '../utils/interconnection';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import {
  X,
  Plus,
  Trash2,
  FileText,
  Sparkles,
  RotateCcw,
  Info,
} from 'lucide-react';

interface QuotationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (quotation: Quotation) => void;
  initialData?: Quotation | null;
}

const SELLING_CHARGE_TYPES = [
  'Freight',
  'Doc Fee',
  'THC',
  'Seal Fee',
  'Custom Clearance',
  'Drayage',
  'Inspection Fee',
  'Other Charges',
];

export const QuotationFormModal: React.FC<QuotationFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
}) => {
  const [formData, setFormData] = useState<Partial<Quotation>>({
    quotationNo: '',
    date: new Date().toISOString().slice(0, 10),
    validUntil: '',
    status: 'DRAFT',
    portFrom: '',
    portTo: '',
    shippingCompany: '',
    vesselVoyage: '',
    etd: '',
    eta: '',
    cyOpenDate: '',
    cyCutDate: '',
    shipmentMode: '',
    freightTerm: 'PREPAID',
    exchangeRate: 155,
    containerCount: 1,
    containerSize: "40' HC",
    remarks: '',
  });

  const [sellingItems, setSellingItems] = useState<InvoiceItem[]>([]);
  const [termsList, setTermsList] = useState<string[]>([...DEFAULT_QUOTATION_TERMS]);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const [validationError, setValidationError] = useState('');

  const computeLineJpy = (
    currency: 'USD' | 'JPY' | 'EURO',
    unitAmount: number,
    quantity: number | undefined | null,
    taxRate: number,
    rate: number
  ) => {
    const qty =
      quantity === undefined || quantity === null || isNaN(Number(quantity)) || Number(quantity) <= 0
        ? 1
        : Number(quantity);
    const base = (Number(unitAmount) || 0) * qty;
    const withTax = base * (1 + (Number(taxRate) || 0) / 100);
    if (currency === 'USD' || currency === 'EURO') {
      return Math.round(withTax * (Number(rate) || 1));
    }
    return Math.round(withTax);
  };

  useEffect(() => {
    if (!isOpen) {
      setShowUnsavedPrompt(false);
      setIsDirty(false);
      setValidationError('');
      return;
    }

    setValidationError('');
    setIsDirty(false);
    setShowUnsavedPrompt(false);

    if (initialData) {
      setFormData({
        ...initialData,
        cyOpenDate: initialData.cyOpenDate || '',
        cyCutDate: initialData.cyCutDate || '',
      });
      setSellingItems(initialData.sellingItems || []);
      setTermsList(getQuotationTermsArray(initialData));
    } else {
      const rnd = Math.floor(1000 + Math.random() * 9000);
      setFormData({
        quotationNo: `QT-2026-${rnd}`,
        date: new Date().toISOString().slice(0, 10),
        validUntil: '',
        status: 'DRAFT',
        portFrom: '',
        portTo: '',
        shippingCompany: '',
        vesselVoyage: '',
        etd: '',
        eta: '',
        cyOpenDate: '',
        cyCutDate: '',
        shipmentMode: '',
        freightTerm: 'PREPAID',
        exchangeRate: 155,
        containerCount: 1,
        containerSize: "40' HC",
        remarks: '',
      });
      setSellingItems([
        {
          id: `qs-${Date.now()}-1`,
          details: '',
          description: '',
          currency: 'USD',
          unitPrice: 0,
          quantity: null,
          taxRate: 0,
          lineTotalJpy: 0,
        },
      ]);
      setTermsList([...DEFAULT_QUOTATION_TERMS]);
    }
  }, [isOpen, initialData]);

  const forceClose = useCallback(() => {
    setShowUnsavedPrompt(false);
    setIsDirty(false);
    setValidationError('');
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
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showUnsavedPrompt) {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, showUnsavedPrompt, requestClose]);

  if (!isOpen) return null;

  const rate = Number(formData.exchangeRate) || 155;

  const computedSellingItems = sellingItems.map((item) => ({
    ...item,
    lineTotalJpy: computeLineJpy(
      item.currency,
      item.unitPrice,
      item.quantity,
      item.taxRate,
      rate
    ),
  }));

  const totalSellingJpy = computedSellingItems.reduce((s, i) => s + i.lineTotalJpy, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    const cleanTerms = termsList.map((t) => t.trim()).filter(Boolean);
    const finalTermsList = cleanTerms.length > 0 ? cleanTerms : [...DEFAULT_QUOTATION_TERMS];

    const now = new Date().toISOString();
    const nextStatus = (formData.status || 'DRAFT') as QuotationStatus;
    const prevHistory = initialData?.statusHistory || [];
    const statusChanged = !initialData || initialData.status !== nextStatus;
    const statusHistory = statusChanged
      ? [
          ...prevHistory,
          {
            id: `qh-${Date.now()}`,
            status: nextStatus,
            date: new Date().toISOString().slice(0, 10),
            note: initialData ? `Status updated to ${nextStatus}` : 'Standalone freight quotation created',
          },
        ]
      : prevHistory;

    const record: Quotation = {
      ...(formData as Quotation),
      id: initialData?.id || `quo-${Date.now()}`,
      quotationNo:
        formData.quotationNo?.trim() || `QT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      date: formData.date || now.slice(0, 10),
      validUntil: formData.validUntil || '',
      status: nextStatus,
      quotationMethod: 'REFERENCE',
      linkedBookingId: undefined,
      bookingNo: '',
      shipmentNo: '',
      blNo: '',
      customerName: '',
      customerAddress: '',
      customerEmail: '',
      portFrom: formData.portFrom || '',
      portTo: formData.portTo || '',
      shippingCompany: formData.shippingCompany || '',
      vesselVoyage: formData.vesselVoyage || '',
      etd: formData.etd || '',
      eta: formData.eta || '',
      cyOpenDate: formData.cyOpenDate || '',
      cyCutDate: formData.cyCutDate || '',
      shipmentMode: formData.shipmentMode || '',
      freightTerm: formData.freightTerm || 'PREPAID',
      exchangeRate: rate,
      containerCount: Number(formData.containerCount) || 1,
      containerSize: formData.containerSize || "40' HC",
      sellingItems: computedSellingItems,
      totalSellingJpy,
      costItems: [],
      totalCostJpy: 0,
      netProfitLossJpy: 0,
      profitMarginPct: 0,
      linkedInvoiceId: undefined,
      linkedInvoiceNo: undefined,
      linkedCostingId: undefined,
      linkedCostingNo: undefined,
      statusHistory,
      remarks: formData.remarks || '',
      termsList: finalTermsList,
      termsAndConditions: formatTermsListToText(finalTermsList),
      createdAt: initialData?.createdAt || now,
      updatedAt: now,
    };

    onSave(record);
    forceClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            requestClose();
          }
        }}
      >
        <div
          className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl my-auto overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[94vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 pr-2">
              <div className="p-2 bg-sky-100 text-sky-800 rounded-lg shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {initialData
                    ? `Edit Freight Quotation #${initialData.quotationNo}`
                    : 'Create Freight Quotation'}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Standalone spot rate quotation — separate from Bookings, Freight Invoices, and Profit &amp; Loss.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close modal"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/70 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              {validationError && (
                <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-lg font-semibold flex items-center justify-between gap-2">
                  <span>{validationError}</span>
                  <button
                    type="button"
                    onClick={() => setValidationError('')}
                    className="text-rose-500 hover:text-rose-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-start gap-2 text-sky-900">
                <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <span className="text-[11px] leading-relaxed">
                  <strong>Standalone Customer Quotation:</strong> Create &amp; share this PDF with multiple customers. Quotations are completely separate and do not link to Bookings, Invoices, Costing, or Profit &amp; Loss.
                </span>
              </div>

              {/* Section 1: Quotation Header */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700 uppercase">Quote No</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setFormData((p) => ({
                          ...p,
                          quotationNo: `QT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                        }));
                      }}
                      className="text-[10px] text-sky-700 hover:underline font-semibold flex items-center gap-0.5"
                    >
                      <Sparkles className="w-2.5 h-2.5" /> Auto
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={formData.quotationNo || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({
                        ...p,
                        quotationNo: e.target.value.toUpperCase(),
                      }));
                    }}
                    className="w-full px-2.5 py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Quote Date</label>
                  <input
                    type="date"
                    value={formData.date || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, date: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Valid Until</label>
                  <input
                    type="date"
                    value={formData.validUntil || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, validUntil: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Status</label>
                  <select
                    value={formData.status || 'DRAFT'}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, status: e.target.value as QuotationStatus }));
                    }}
                    className="w-full px-2.5 py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-bold bg-white"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="SENT">SENT</option>
                    <option value="ACCEPTED">ACCEPTED</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-bold text-sky-800 uppercase mb-1">FX Rate (¥/$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.exchangeRate || 155}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({
                        ...p,
                        exchangeRate: parseFloat(e.target.value) || 1,
                      }));
                    }}
                    className="w-full px-2.5 py-2 text-base sm:text-xs border border-sky-300 bg-sky-50/40 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">POL (From)</label>
                  <input
                    type="text"
                    value={formData.portFrom || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, portFrom: e.target.value.toUpperCase() }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">POD (To)</label>
                  <input
                    type="text"
                    value={formData.portTo || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, portTo: e.target.value.toUpperCase() }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Shipping Line
                  </label>
                  <input
                    type="text"
                    value={formData.shippingCompany || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, shippingCompany: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Vessel / Voyage
                  </label>
                  <input
                    type="text"
                    value={formData.vesselVoyage || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, vesselVoyage: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Container / Mode
                  </label>
                  <input
                    type="text"
                    value={formData.shipmentMode || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, shipmentMode: e.target.value }));
                    }}
                    placeholder="1 X 40' HC"
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-semibold"
                  />
                </div>
              </div>

              {/* Schedule Dates: CY OPEN, CY CUT, ETD, ETA */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-emerald-800 uppercase mb-1">
                    CY OPEN
                  </label>
                  <input
                    type="date"
                    value={formData.cyOpenDate || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, cyOpenDate: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-800 uppercase mb-1">
                    CY CUT DATE
                  </label>
                  <input
                    type="date"
                    value={formData.cyCutDate || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, cyCutDate: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-sky-900 uppercase mb-1">
                    ETD
                  </label>
                  <input
                    type="date"
                    value={formData.etd || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, etd: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-indigo-900 uppercase mb-1">
                    ETA
                  </label>
                  <input
                    type="date"
                    value={formData.eta || ''}
                    onChange={(e) => {
                      setIsDirty(true);
                      setFormData((p) => ({ ...p, eta: e.target.value }));
                    }}
                    className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Section 3: Quoted Customer Freight & Charges */}
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold uppercase tracking-wider text-sky-900">
                      Quoted Freight &amp; Service Charges (Customer Rate)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Shown on the Freight Quotation PDF. Total Quoted Amount:{' '}
                      <strong className="font-mono text-sky-900">
                        ¥{totalSellingJpy.toLocaleString()}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDirty(true);
                      setSellingItems((prev) => [
                        ...prev,
                        {
                          id: `qs-${Date.now()}`,
                          details: '',
                          description: '',
                          currency: 'JPY',
                          unitPrice: 0,
                          quantity: null,
                          taxRate: 0,
                          lineTotalJpy: 0,
                        },
                      ]);
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Charge Line
                  </button>
                </div>

                <div className="space-y-2">
                  {sellingItems.map((item, idx) => {
                    const totalJpy = computeLineJpy(
                      item.currency,
                      item.unitPrice,
                      item.quantity,
                      item.taxRate,
                      rate
                    );
                    return (
                      <div
                        key={item.id}
                        className="grid grid-cols-12 gap-2 items-center p-2.5 bg-sky-50/50 border border-sky-200 rounded-lg"
                      >
                        <div className="col-span-12 sm:col-span-2">
                          <input
                            type="text"
                            list={`qs-types-${idx}`}
                            value={item.details}
                            onChange={(e) => {
                              setIsDirty(true);
                              const next = [...sellingItems];
                              next[idx] = { ...next[idx], details: e.target.value };
                              setSellingItems(next);
                            }}
                            placeholder="Charge Type"
                            className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-bold"
                          />
                          <datalist id={`qs-types-${idx}`}>
                            {SELLING_CHARGE_TYPES.map((t) => (
                              <option key={t} value={t} />
                            ))}
                          </datalist>
                        </div>
                        <div className="col-span-12 sm:col-span-3">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => {
                              setIsDirty(true);
                              const next = [...sellingItems];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setSellingItems(next);
                            }}
                            placeholder="Description"
                            className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-1">
                          <select
                            value={item.currency}
                            onChange={(e) => {
                              setIsDirty(true);
                              const next = [...sellingItems];
                              next[idx] = {
                                ...next[idx],
                                currency: e.target.value as 'USD' | 'JPY' | 'EURO',
                              };
                              setSellingItems(next);
                            }}
                            className="w-full px-1.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-bold"
                          >
                            <option value="USD">USD</option>
                            <option value="JPY">JPY</option>
                            <option value="EURO">EUR</option>
                          </select>
                        </div>
                        <div className="col-span-5 sm:col-span-2">
                          <input
                            type="number"
                            step="any"
                            value={item.unitPrice}
                            onChange={(e) => {
                              setIsDirty(true);
                              const next = [...sellingItems];
                              next[idx] = {
                                ...next[idx],
                                unitPrice: parseFloat(e.target.value) || 0,
                              };
                              setSellingItems(next);
                            }}
                            placeholder="Rate"
                            className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono font-semibold"
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-1">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="Qty"
                            value={item.quantity ?? ''}
                            onChange={(e) => {
                              setIsDirty(true);
                              const val = e.target.value.trim();
                              const next = [...sellingItems];
                              next[idx] = {
                                ...next[idx],
                                quantity: val === '' ? null : parseFloat(val) || 1,
                              };
                              setSellingItems(next);
                            }}
                            className="w-full px-2 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono text-center"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-1">
                          <select
                            value={item.taxRate || 0}
                            onChange={(e) => {
                              setIsDirty(true);
                              const next = [...sellingItems];
                              next[idx] = {
                                ...next[idx],
                                taxRate: parseInt(e.target.value, 10) || 0,
                              };
                              setSellingItems(next);
                            }}
                            className="w-full px-1.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded bg-white font-mono"
                          >
                            <option value="0">0%</option>
                            <option value="10">10%</option>
                          </select>
                        </div>
                        <div className="col-span-5 sm:col-span-1 text-right font-mono font-bold text-sky-950 tabular-nums">
                          ¥{totalJpy.toLocaleString()}
                        </div>
                        <div className="col-span-3 sm:col-span-1 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setIsDirty(true);
                              setSellingItems((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="w-full sm:w-auto min-h-[38px] sm:min-h-0 p-2 sm:p-1 text-rose-500 hover:bg-rose-50 rounded flex items-center justify-center ml-auto"
                            title="Remove charge line"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 4: Remarks */}
              <div className="border-t border-slate-200 pt-3">
                <label className="block font-bold text-slate-700 uppercase mb-1">Remarks</label>
                <input
                  type="text"
                  value={formData.remarks || ''}
                  onChange={(e) => {
                    setIsDirty(true);
                    setFormData((p) => ({ ...p, remarks: e.target.value }));
                  }}
                  placeholder="Optional quotation notes or cargo commodity description..."
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {/* Section 5: Editable Terms & Conditions */}
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold uppercase tracking-wider text-slate-800">
                      Terms &amp; Conditions (Included in Quotation PDF)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Edit existing clauses, remove unused lines, or add custom terms before generating the PDF.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setTermsList([...DEFAULT_QUOTATION_TERMS]);
                      }}
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset 7 Terms
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setTermsList((prev) => [...prev, '']);
                      }}
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Term
                    </button>
                  </div>
                </div>

                <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  {termsList.map((term, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="w-6 pt-2 text-right font-mono font-bold text-slate-500 shrink-0">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={term.length > 90 ? 2 : 1}
                        value={term}
                        onChange={(e) => {
                          setIsDirty(true);
                          const next = [...termsList];
                          next[idx] = e.target.value;
                          setTermsList(next);
                        }}
                        placeholder="Enter term & condition..."
                        className="flex-1 px-2.5 py-2 sm:py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg bg-white leading-snug"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsDirty(true);
                          setTermsList((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        title="Remove term"
                        className="p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 flex items-center justify-center text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg shrink-0 mt-0.5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {termsList.length === 0 && (
                    <div className="text-center py-3 text-slate-500 text-xs">
                      No terms configured. Click <strong>Add Term</strong> or <strong>Reset 7 Terms</strong>.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-600">
                Total Quoted Rate:{' '}
                <strong className="font-mono text-sky-900 text-sm tabular-nums">
                  ¥{totalSellingJpy.toLocaleString()}
                </strong>
                <span className="ml-2 text-[11px] text-slate-400">
                  (Standalone Quotation — Not Linked)
                </span>
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={requestClose}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 sm:py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-xs"
                >
                  {initialData ? 'Save Quotation Changes' : 'Create Quotation'}
                </button>
              </div>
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
