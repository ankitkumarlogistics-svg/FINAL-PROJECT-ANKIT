import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  BookingConfirmation,
  BookingStatus,
  CustomByOption,
  Customer,
  Shipper,
  Consignee,
  NotifyParty,
  MasterData,
} from '../types';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { getLocalTodayYmd } from '../utils/interconnection';
import { X, Sparkles, Building2, Ship, Package, ShieldCheck, AlertCircle } from 'lucide-react';

interface BookingFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (booking: BookingConfirmation) => void;
  initialData?: BookingConfirmation | null;
  existingBookings?: BookingConfirmation[];
  customers?: Customer[];
  shippers?: Shipper[];
  consignees?: Consignee[];
  notifyParties?: NotifyParty[];
  masters?: MasterData;
}

export const BookingFormModal: React.FC<BookingFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  existingBookings = [],
  customers = [],
  shippers = [],
  consignees = [],
  notifyParties = [],
  masters,
}) => {
  const [formData, setFormData] = useState<Partial<BookingConfirmation>>({
    bookingNumber: '',
    shipmentNo: '',
    blNo: '',
    status: 'CONFIRMED',
    customBy: undefined,
    date: getLocalTodayYmd(),
    customerCompany: '',
    forwarderCompany: '',
    shipperCompany: '',
    consigneeCompany: '',
    notifyParty: '',
    alsoNotifyParty: '',
    hasAlsoNotify: false,
    por: '',
    pol: '',
    fpod: '',
    pod: '',
    shippingCompany: '',
    vessel: '',
    voyage: '',
    cyCutOpen: '',
    docCyCut: '',
    cyCutDate: '',
    etd: '',
    eta: '',
    cargoVolumeSize: '',
    containerCount: 1,
    containerSize: "40' HC",
    containerNumbers: '',
    commodity: '',
    blType: 'ORIGINAL',
    freightTerm: 'PREPAID',
    blIssuePlace: '',
    showFullPartyDetails: false,
    shipperAddress: '',
    shipperTel: '',
    shipperTaxId: '',
    consigneeAddress: '',
    consigneeTel: '',
    consigneeTaxId: '',
    notifyAddress: '',
    notifyTel: '',
    notifyTaxId: '',
    remarks: '',
  });

  const [showAlsoNotify, setShowAlsoNotify] = useState(false);
  const [showFullPartyDetails, setShowFullPartyDetails] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const formBodyRef = useRef<HTMLDivElement | null>(null);

  const sortedCustomerNames = useMemo(() => {
    const names = Array.from(
      new Set(customers.map((c) => (c.name || '').trim()).filter(Boolean))
    );
    return names.sort((a, b) => a.localeCompare(b));
  }, [customers]);

  const polOptions = useMemo(
    () => Array.from(new Set((masters?.portNames || []).map((v) => v.trim()).filter(Boolean))),
    [masters?.portNames]
  );

  const podOptions = useMemo(
    () => Array.from(new Set((masters?.destinations || []).map((v) => v.trim()).filter(Boolean))),
    [masters?.destinations]
  );

  const fpodOptions = useMemo(
    () =>
      Array.from(new Set((masters?.finalDestinations || []).map((v) => v.trim()).filter(Boolean))),
    [masters?.finalDestinations]
  );

  const carrierOptions = useMemo(
    () =>
      Array.from(new Set((masters?.shippingCompanies || []).map((v) => v.trim()).filter(Boolean))),
    [masters?.shippingCompanies]
  );

  useEffect(() => {
    if (!isOpen) {
      setIsDirty(false);
      setShowUnsavedPrompt(false);
      setValidationErrors({});
      return;
    }
    setIsDirty(false);
    setShowUnsavedPrompt(false);
    setValidationErrors({});
    if (initialData) {
      setFormData(initialData);
      setShowAlsoNotify(!!initialData.alsoNotifyParty || !!initialData.hasAlsoNotify);
      setShowFullPartyDetails(!!initialData.showFullPartyDetails || !!initialData.shipperAddress || !!initialData.consigneeAddress);
    } else {
      const randomNum = Math.floor(100000 + Math.random() * 900000);
      setFormData({
        bookingNumber: `TYO${randomNum}`,
        shipmentNo: `SHP-${new Date().getFullYear()}-${String(randomNum).slice(0, 4)}`,
        blNo: '',
        status: 'CONFIRMED',
        customBy: undefined,
        date: getLocalTodayYmd(),
        customerCompany: '',
        forwarderCompany: '',
        shipperCompany: '',
        consigneeCompany: '',
        notifyParty: '',
        alsoNotifyParty: '',
        hasAlsoNotify: false,
        por: '',
        pol: '',
        fpod: '',
        pod: '',
        shippingCompany: '',
        vessel: '',
        voyage: '',
        cyCutOpen: '',
        docCyCut: '',
        cyCutDate: '',
        etd: '',
        eta: '',
        cargoVolumeSize: '',
        containerCount: 1,
        containerSize: "40' HC",
        containerNumbers: '',
        commodity: '',
        blType: 'ORIGINAL',
        freightTerm: 'PREPAID',
        blIssuePlace: '',
        showFullPartyDetails: false,
        shipperAddress: '',
        shipperTel: '',
        shipperTaxId: '',
        consigneeAddress: '',
        consigneeTel: '',
        consigneeTaxId: '',
        notifyAddress: '',
        notifyTel: '',
        notifyTaxId: '',
        remarks: '',
      });
      setShowAlsoNotify(false);
      setShowFullPartyDetails(false);
    }
  }, [initialData, isOpen]);

  const forceClose = useCallback(() => {
    setShowUnsavedPrompt(false);
    setIsDirty(false);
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

  const handleChange = (field: keyof BookingConfirmation, value: any) => {
    setIsDirty(true);
    setValidationErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleShipperSelect = (name: string) => {
    handleChange('shipperCompany', name);
    const found = shippers.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (found) {
      const fullAddr = [found.addressLine1, found.addressLine2].filter(Boolean).join(', ');
      handleChange('shipperAddress', fullAddr);
      handleChange('shipperTel', found.tel || found.email || '');
      handleChange('shipperTaxId', found.taxId || '');
    }
  };

  const handleConsigneeSelect = (name: string) => {
    handleChange('consigneeCompany', name);
    const found = consignees.find((c) => c.name.toLowerCase() === name.toLowerCase()) ||
                  customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (found) {
      const fullAddr = [found.addressLine1, found.addressLine2].filter(Boolean).join(', ');
      handleChange('consigneeAddress', fullAddr);
      handleChange('consigneeTel', found.tel || found.email || '');
      handleChange('consigneeTaxId', found.taxId || '');
    }
  };

  const handleNotifySelect = (name: string) => {
    handleChange('notifyParty', name);
    if (name === 'SAME AS CONSIGNEE') {
      handleChange('notifyAddress', 'SAME AS CONSIGNEE');
      handleChange('notifyTel', '');
      handleChange('notifyTaxId', '');
      return;
    }
    const found = notifyParties.find((n) => n.name.toLowerCase() === name.toLowerCase());
    if (found) {
      const fullAddr = [found.addressLine1, found.addressLine2].filter(Boolean).join(', ');
      handleChange('notifyAddress', fullAddr);
      handleChange('notifyTel', found.tel || found.email || '');
      handleChange('notifyTaxId', found.taxId || '');
    }
  };

  const handleContainerCountChange = (cnt: number) => {
    const count = Math.max(1, cnt);
    const size = formData.containerSize || "40' HC";
    handleChange('containerCount', count);
    handleChange('cargoVolumeSize', `${count} X ${size}`);
  };

  const handleContainerSizeChange = (size: string) => {
    const count = formData.containerCount || 1;
    handleChange('containerSize', size);
    handleChange('cargoVolumeSize', `${count} X ${size}`);
  };

  const handleQuickNumber = () => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    handleChange('bookingNumber', `TYO${randomNum}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, string> = {};
    const cleanBookingNo = (formData.bookingNumber || '').trim().toUpperCase();
    const cleanShipmentNo = (formData.shipmentNo || '').trim().toUpperCase();
    const cleanBlNo = (formData.blNo || '').trim().toUpperCase();
    const cleanContainers = (formData.containerNumbers || '').trim().toUpperCase();
    const cleanHsCode = (formData.hsCode || '').trim().toUpperCase();
    const cleanCustomer = (formData.customerCompany || '').trim();
    const cleanCarrier = (formData.shippingCompany || '').trim();
    const cleanPol = (formData.pol || '').trim();
    const cleanPod = (formData.pod || '').trim();
    const cleanCyCutOpen = (formData.cyCutOpen || formData.cyOpenDate || '').trim();
    const cleanDocCyCut = (formData.docCyCut || '').trim();
    const cleanCyCutDate = (formData.cyCutDate || '').trim();
    const cleanEtd = (formData.etd || '').trim();
    const cleanEta = (formData.eta || '').trim();

    if (!cleanBookingNo) {
      errors.bookingNumber = 'Booking Number is required.';
    } else {
      const duplicate = existingBookings.find(
        (b) =>
          b.id !== initialData?.id &&
          (b.bookingNumber || '').trim().toUpperCase() === cleanBookingNo
      );
      if (duplicate) {
        errors.bookingNumber = `Booking # "${cleanBookingNo}" already exists (${duplicate.customerCompany}).`;
      }
    }

    if (!cleanCustomer) {
      errors.customerCompany = 'Please select a Customer from the Customers list.';
    }
    if (formData.customBy !== 'CUSTOMER' && formData.customBy !== 'YOKOHAMA_TRADING') {
      errors.customBy = 'Please select either Customer or Yokohama Trading.';
    }
    if (!cleanCarrier) {
      errors.shippingCompany = 'Please select a Shipping Line from Master Data.';
    }
    if (!cleanPol) {
      errors.pol = 'Please select Port of Loading (POL) from Master Data.';
    }
    if (!cleanPod) {
      errors.pod = 'Please select Port of Discharge (POD) from Master Data.';
    }
    if (!cleanCyCutDate) {
      errors.cyCutDate = 'CY Cut Off Date is required for scheduling & 1-day custom alerts.';
    }
    if (!cleanEtd) {
      errors.etd = 'ETD (Estimated Departure Date) is required.';
    }

    if (cleanCyCutOpen && cleanCyCutDate && cleanCyCutDate < cleanCyCutOpen) {
      errors.cyCutDate = 'CY Cut Off Date cannot be earlier than CY Cut Open Date.';
    }
    if (cleanDocCyCut && cleanCyCutDate && cleanDocCyCut > cleanCyCutDate) {
      errors.docCyCut = 'DOC CY Cut Date cannot be after CY Cut Off Date.';
    }
    if (cleanCyCutDate && cleanEtd && cleanEtd < cleanCyCutDate) {
      errors.etd = 'ETD cannot be earlier than CY Cut Off Date.';
    }
    if (cleanEtd && cleanEta && cleanEta < cleanEtd) {
      errors.eta = 'ETA cannot be earlier than ETD.';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      if (formBodyRef.current) {
        formBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    setValidationErrors({});
    const containerCount = Math.max(1, Number(formData.containerCount) || 1);
    const containerSize = formData.containerSize || "40' HC";

    const now = new Date().toISOString();
    const finalRecord: BookingConfirmation = {
      ...(formData as BookingConfirmation),
      id: initialData?.id || `bkg-${Date.now()}`,
      bookingNumber: cleanBookingNo,
      shipmentNo: cleanShipmentNo,
      blNo: cleanBlNo,
      containerCount,
      containerSize,
      cargoVolumeSize: (formData.cargoVolumeSize || '').trim() || `${containerCount} X ${containerSize}`,
      containerNumbers: cleanContainers,
      hsCode: cleanHsCode,
      customerCompany: cleanCustomer,
      shippingCompany: cleanCarrier,
      cyCutOpen: cleanCyCutOpen,
      docCyCut: cleanDocCyCut,
      cyOpenDate: cleanCyCutOpen,
      cyCutDate: cleanCyCutDate,
      etd: cleanEtd,
      eta: cleanEta,
      por: (formData.por || '').trim(),
      pol: cleanPol,
      fpod: (formData.fpod || '').trim(),
      pod: cleanPod,
      blType: formData.blType || 'ORIGINAL',
      freightTerm: formData.freightTerm || 'PREPAID',
      blIssuePlace: formData.blIssuePlace || 'TOKYO, JAPAN',
      alsoNotifyParty: showAlsoNotify ? formData.alsoNotifyParty || '' : '',
      hasAlsoNotify: showAlsoNotify && !!formData.alsoNotifyParty,
      createdAt: initialData?.createdAt || now,
      updatedAt: now,
    };

    onSave(finalRecord);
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
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {initialData ? 'Edit Booking Confirmation' : 'Create New Booking Confirmation'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Configure customs clearance responsibility, logistics parties, routing, and cut-off schedule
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

          {/* Form Body */}
          <form onSubmit={handleSubmit} noValidate onChange={() => setIsDirty(true)} className="flex flex-col flex-1 overflow-hidden">
          <div ref={formBodyRef} className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 text-xs">
            {Object.keys(validationErrors).length > 0 && (
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 space-y-1">
                <div className="font-bold text-xs flex items-center gap-1.5 text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Please correct the highlighted entries before saving:</span>
                </div>
                <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-rose-800">
                  {Object.values(validationErrors).map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Top row: Booking No, Date, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Booking No *
                  </label>
                  <button
                    type="button"
                    onClick={handleQuickNumber}
                    className="text-[11px] text-sky-700 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> Auto
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.bookingNumber || ''}
                  onChange={(e) => handleChange('bookingNumber', e.target.value.toUpperCase())}
                  placeholder="e.g. TYO0799646"
                  className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-mono font-bold ${
                    validationErrors.bookingNumber
                      ? 'border-rose-500 ring-2 ring-rose-200 focus:ring-rose-500'
                      : 'border-slate-300 focus:ring-sky-500'
                  }`}
                />
                {validationErrors.bookingNumber && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {validationErrors.bookingNumber}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Booking Date
                </label>
                <input
                  type="date"
                  value={formData.date || ''}
                  onChange={(e) => handleChange('date', e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Booking Status
                </label>
                <select
                  value={formData.status || 'CONFIRMED'}
                  onChange={(e) => handleChange('status', e.target.value as BookingStatus)}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold bg-white"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="SHIPPED">SHIPPED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>

            {/* Linked Reference Row: Shipment No & B/L No */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Shipment No (Linked Reference)
                </label>
                <input
                  type="text"
                  value={formData.shipmentNo || ''}
                  onChange={(e) => handleChange('shipmentNo', e.target.value.toUpperCase())}
                  placeholder="e.g. SHP-2026-001"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  B/L Number (Optional / Auto-synced)
                </label>
                <input
                  type="text"
                  value={formData.blNo || ''}
                  onChange={(e) => handleChange('blNo', e.target.value.toUpperCase())}
                  placeholder="e.g. CMAU0799646"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono font-semibold"
                />
              </div>
            </div>

            {/* Customer Entity & Mandatory Custom By Selector */}
            <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Customer Name / Account *
                </label>
                <select
                  value={formData.customerCompany || ''}
                  onChange={(e) => handleChange('customerCompany', e.target.value)}
                  className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-semibold bg-white ${
                    validationErrors.customerCompany
                      ? 'border-rose-500 ring-2 ring-rose-200 text-rose-900 focus:ring-rose-500'
                      : 'border-slate-300 focus:ring-sky-500 text-slate-900'
                  }`}
                >
                  <option value="">-- Select Customer Account * --</option>
                  {sortedCustomerNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  {formData.customerCompany &&
                    !sortedCustomerNames.some(
                      (n) => n.toLowerCase() === (formData.customerCompany || '').trim().toLowerCase()
                    ) && (
                      <option value={formData.customerCompany}>
                        {formData.customerCompany} (Existing)
                      </option>
                    )}
                </select>
                {validationErrors.customerCompany ? (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {validationErrors.customerCompany}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Fetched strictly from Customers list to prevent spelling errors.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-700" />
                  <span>Custom By (Mandatory) *</span>
                </label>
                <select
                  value={formData.customBy || ''}
                  onChange={(e) => {
                    const val = e.target.value as CustomByOption | '';
                    handleChange('customBy', val || undefined);
                  }}
                  className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-semibold bg-white ${
                    validationErrors.customBy
                      ? 'border-rose-500 ring-2 ring-rose-200 text-rose-900 focus:ring-rose-500'
                      : 'border-slate-300 focus:ring-sky-500 text-slate-900'
                  }`}
                >
                  <option value="">Select Option (Mandatory)</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="YOKOHAMA_TRADING">Yokohama Trading</option>
                </select>
                {validationErrors.customBy && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {validationErrors.customBy}
                  </p>
                )}
                {formData.customBy === 'YOKOHAMA_TRADING' && !validationErrors.customBy && (
                  <p className="mt-1 text-[11px] font-medium text-sky-700">
                    Automatically synced to Custom &amp; SI with 1-day CY Cut alert monitoring.
                  </p>
                )}
              </div>
            </div>

            {/* Shipper & Consignee */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <h4 className="font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-sky-600" />
                <span>Logistics Parties (Shipper, Consignee &amp; Notify)</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    SHIPPER
                  </label>
                  <input
                    type="text"
                    list="bkg-shipper-list"
                    value={formData.shipperCompany || ''}
                    onChange={(e) => handleShipperSelect(e.target.value)}
                    placeholder="Enter or select Shipper"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                  <datalist id="bkg-shipper-list">
                    {shippers.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    CONSIGNEE
                  </label>
                  <input
                    type="text"
                    list="bkg-consignee-list"
                    value={formData.consigneeCompany || ''}
                    onChange={(e) => handleConsigneeSelect(e.target.value)}
                    placeholder="Enter or select Consignee"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                  <datalist id="bkg-consignee-list">
                    {consignees.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Notify Party */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 uppercase">
                    NOTIFY (Also Notify)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleNotifySelect('SAME AS CONSIGNEE')}
                    className="text-[11px] text-sky-700 hover:underline font-semibold py-1"
                  >
                    Set &quot;SAME AS CONSIGNEE&quot;
                  </button>
                </div>
                <input
                  type="text"
                  list="bkg-notify-list"
                  value={formData.notifyParty || ''}
                  onChange={(e) => handleNotifySelect(e.target.value)}
                  placeholder="SAME AS CONSIGNEE or specific Notify Party"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
                <datalist id="bkg-notify-list">
                  {notifyParties.map((n) => (
                    <option key={n.id} value={n.name} />
                  ))}
                </datalist>
              </div>

              {/* Full Party Details Toggle: For Customer Booking Confirmation */}
              <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={showFullPartyDetails}
                      onChange={(e) => {
                        setShowFullPartyDetails(e.target.checked);
                        handleChange('showFullPartyDetails', e.target.checked);
                      }}
                      className="w-4 h-4 text-sky-600 rounded border-slate-300 shrink-0"
                    />
                    <span className="font-bold text-sky-950 text-xs sm:text-sm">
                      Include Full Shipper, Consignee &amp; Notify Details on Customer Confirmation
                    </span>
                  </label>
                  <span className="text-[10px] text-sky-700 bg-sky-100 font-semibold px-2 py-0.5 rounded-md">
                    Customer Copy
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  When enabled, full address lines, telephone numbers, and Tax IDs are printed on the official Booking Confirmation.
                </p>

                {showFullPartyDetails && (
                  <div className="space-y-3 pt-2 border-t border-sky-200">
                    {/* Shipper Full Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 bg-white border border-slate-200 rounded-lg">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Shipper Full Address</label>
                        <input
                          type="text"
                          value={formData.shipperAddress || ''}
                          onChange={(e) => handleChange('shipperAddress', e.target.value)}
                          placeholder="2833-165 SAKASAI, BANDO-SHI, IBARAKI-KEN, JAPAN"
                          className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Shipper TEL / Tax ID</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={formData.shipperTel || ''}
                            onChange={(e) => handleChange('shipperTel', e.target.value)}
                            placeholder="TEL"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={formData.shipperTaxId || ''}
                            onChange={(e) => handleChange('shipperTaxId', e.target.value)}
                            placeholder="Tax ID"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Consignee Full Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 bg-white border border-slate-200 rounded-lg">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Consignee Full Address</label>
                        <input
                          type="text"
                          value={formData.consigneeAddress || ''}
                          onChange={(e) => handleChange('consigneeAddress', e.target.value)}
                          placeholder="Consignee complete street address, city, country..."
                          className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Consignee TEL / Tax ID</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={formData.consigneeTel || ''}
                            onChange={(e) => handleChange('consigneeTel', e.target.value)}
                            placeholder="TEL"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={formData.consigneeTaxId || ''}
                            onChange={(e) => handleChange('consigneeTaxId', e.target.value)}
                            placeholder="Tax ID"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Notify Full Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 bg-white border border-slate-200 rounded-lg">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Notify Full Address</label>
                        <input
                          type="text"
                          value={formData.notifyAddress || ''}
                          onChange={(e) => handleChange('notifyAddress', e.target.value)}
                          placeholder="SAME AS CONSIGNEE or specific Notify address..."
                          className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Notify TEL / Tax ID</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={formData.notifyTel || ''}
                            onChange={(e) => handleChange('notifyTel', e.target.value)}
                            placeholder="TEL"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={formData.notifyTaxId || ''}
                            onChange={(e) => handleChange('notifyTaxId', e.target.value)}
                            placeholder="Tax ID"
                            className="w-full px-2.5 py-2 sm:py-1 text-base sm:text-xs border border-slate-300 rounded font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SOME TIME ALSO NOTIFY */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={showAlsoNotify}
                      onChange={(e) => setShowAlsoNotify(e.target.checked)}
                      className="w-4 h-4 text-sky-600 rounded border-slate-300 shrink-0"
                    />
                    <span className="font-bold text-slate-800">
                      Include &quot;Also Notify&quot; (Rare / Conditional)
                    </span>
                  </label>
                  <span className="text-[10px] text-slate-500 italic">
                    (Used 1 in 1000 times — click to toggle)
                  </span>
                </div>

                {showAlsoNotify && (
                  <div className="pt-2 border-t border-slate-200">
                    <label className="block font-bold text-slate-700 uppercase mb-1">
                      Secondary Also Notify Party Details
                    </label>
                    <input
                      type="text"
                      value={formData.alsoNotifyParty || ''}
                      onChange={(e) => handleChange('alsoNotifyParty', e.target.value)}
                      placeholder="Enter second Also Notify company name, contact, address..."
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Ports & Routing: POR, POL, POD, FPOD (Strict Master Data Dropdowns) */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold uppercase tracking-wider text-slate-600">
                  Ports &amp; Routing (Master Data Dropdowns)
                </h4>
                <span className="text-[11px] text-slate-500">
                  Managed in Master Data Management to prevent entry typos
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    POR (Port of Receipt)
                  </label>
                  <select
                    value={formData.por || ''}
                    onChange={(e) => handleChange('por', e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold bg-white"
                  >
                    <option value="">-- Select POR (Optional) --</option>
                    {polOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    {formData.por && !polOptions.includes(formData.por) && (
                      <option value={formData.por}>{formData.por} (Existing)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    POL (Port of Loading) *
                  </label>
                  <select
                    value={formData.pol || ''}
                    onChange={(e) => handleChange('pol', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-semibold bg-white ${
                      validationErrors.pol
                        ? 'border-rose-500 ring-2 ring-rose-200 text-rose-900 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500 text-slate-900'
                    }`}
                  >
                    <option value="">-- Select POL * --</option>
                    {polOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    {formData.pol && !polOptions.includes(formData.pol) && (
                      <option value={formData.pol}>{formData.pol} (Existing)</option>
                    )}
                  </select>
                  {validationErrors.pol && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.pol}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    POD (Port of Discharge) *
                  </label>
                  <select
                    value={formData.pod || ''}
                    onChange={(e) => handleChange('pod', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-semibold bg-white ${
                      validationErrors.pod
                        ? 'border-rose-500 ring-2 ring-rose-200 text-rose-900 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500 text-slate-900'
                    }`}
                  >
                    <option value="">-- Select POD * --</option>
                    {podOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                    {formData.pod && !podOptions.includes(formData.pod) && (
                      <option value={formData.pod}>{formData.pod} (Existing)</option>
                    )}
                  </select>
                  {validationErrors.pod && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.pod}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    FPOD (Final Port)
                  </label>
                  <select
                    value={formData.fpod || ''}
                    onChange={(e) => handleChange('fpod', e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold bg-white"
                  >
                    <option value="">-- Select FPOD (Optional) --</option>
                    {fpodOptions.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                    {formData.fpod && !fpodOptions.includes(formData.fpod) && (
                      <option value={formData.fpod}>{formData.fpod} (Existing)</option>
                    )}
                  </select>
                </div>
              </div>
            </div>

            {/* Schedule & Vessel Details */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <h4 className="font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Ship className="w-4 h-4 text-sky-600" />
                <span>Vessel / Voyage Schedule &amp; Cut-off Dates</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Shipping Line *
                  </label>
                  <select
                    value={formData.shippingCompany || ''}
                    onChange={(e) => handleChange('shippingCompany', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-semibold bg-white ${
                      validationErrors.shippingCompany
                        ? 'border-rose-500 ring-2 ring-rose-200 text-rose-900 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500 text-slate-900'
                    }`}
                  >
                    <option value="">-- Select Shipping Line * --</option>
                    {carrierOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    {formData.shippingCompany && !carrierOptions.includes(formData.shippingCompany) && (
                      <option value={formData.shippingCompany}>
                        {formData.shippingCompany} (Existing)
                      </option>
                    )}
                  </select>
                  {validationErrors.shippingCompany && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.shippingCompany}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Vessel Name
                  </label>
                  <input
                    type="text"
                    value={formData.vessel || ''}
                    onChange={(e) => handleChange('vessel', e.target.value)}
                    placeholder="e.g. CMA CGM ELBE"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Voyage (VOY)
                  </label>
                  <input
                    type="text"
                    value={formData.voyage || ''}
                    onChange={(e) => handleChange('voyage', e.target.value)}
                    placeholder="e.g. 0R11MW1MA"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-mono"
                  />
                </div>
              </div>

              {/* Cut-off Dates: CY CUT OPEN, DOC CY CUT, CY CUT OFF */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1 text-emerald-800">
                    CY CUT OPEN
                  </label>
                  <input
                    type="date"
                    value={formData.cyCutOpen || formData.cyOpenDate || ''}
                    onChange={(e) => {
                      handleChange('cyCutOpen', e.target.value);
                      handleChange('cyOpenDate', e.target.value);
                    }}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1 text-amber-800">
                    DOC CY CUT
                  </label>
                  <input
                    type="date"
                    value={formData.docCyCut || ''}
                    onChange={(e) => handleChange('docCyCut', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 bg-white font-mono tabular-nums ${
                      validationErrors.docCyCut
                        ? 'border-rose-500 ring-2 ring-rose-200 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500'
                    }`}
                  />
                  {validationErrors.docCyCut && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.docCyCut}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1 text-rose-700">
                    CY CUT OFF (Cut Date) *
                  </label>
                  <input
                    type="date"
                    value={formData.cyCutDate || ''}
                    onChange={(e) => handleChange('cyCutDate', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 bg-white font-mono tabular-nums ${
                      validationErrors.cyCutDate
                        ? 'border-rose-500 ring-2 ring-rose-200 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500'
                    }`}
                  />
                  {validationErrors.cyCutDate && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.cyCutDate}
                    </p>
                  )}
                </div>
              </div>

              {/* Transit Schedule: ETD, ETA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    ETD (Estimated Departure) *
                  </label>
                  <input
                    type="date"
                    value={formData.etd || ''}
                    onChange={(e) => handleChange('etd', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-mono tabular-nums ${
                      validationErrors.etd
                        ? 'border-rose-500 ring-2 ring-rose-200 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500'
                    }`}
                  />
                  {validationErrors.etd && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.etd}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    ETA (Estimated Arrival)
                  </label>
                  <input
                    type="date"
                    value={formData.eta || ''}
                    onChange={(e) => handleChange('eta', e.target.value)}
                    className={`w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border rounded-lg focus:ring-2 font-mono tabular-nums ${
                      validationErrors.eta
                        ? 'border-rose-500 ring-2 ring-rose-200 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-sky-500'
                    }`}
                  />
                  {validationErrors.eta && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {validationErrors.eta}
                    </p>
                  )}
                </div>
              </div>

              {/* Container Quantity, Size & Container Numbers */}
              <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-sky-700" />
                    <span>Container Details &amp; Quantity</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 font-semibold mr-1">Quick Select:</span>
                    {[1, 2, 3, 4].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => handleContainerCountChange(cnt)}
                        className={`px-2.5 py-1.5 sm:py-0.5 text-xs font-bold rounded border transition-colors ${
                          (formData.containerCount || 1) === cnt
                            ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-100'
                        }`}
                      >
                        {cnt} CONT
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Container Qty (Count)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={formData.containerCount || 1}
                      onChange={(e) => handleContainerCountChange(parseInt(e.target.value) || 1)}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-bold text-slate-800 bg-white border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Container Size / Type
                    </label>
                    <select
                      value={formData.containerSize || "40' HC"}
                      onChange={(e) => handleContainerSizeChange(e.target.value)}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-semibold text-slate-800 bg-white border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="40' HC">40' HC (High Cube)</option>
                      <option value="20' GP">20' GP (Standard)</option>
                      <option value="40' GP">40' GP (General)</option>
                      <option value="45' HC">45' HC (High Cube)</option>
                      <option value="40' REEFER">40' REEFER</option>
                      <option value="20' REEFER">20' REEFER</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Cargo Volume (Display)
                    </label>
                    <input
                      type="text"
                      value={formData.cargoVolumeSize || ''}
                      onChange={(e) => handleChange('cargoVolumeSize', e.target.value)}
                      placeholder="e.g. 3 X 40' HC"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Container Numbers (Separated by commas)
                    </label>
                    <input
                      type="text"
                      value={formData.containerNumbers || ''}
                      onChange={(e) => handleChange('containerNumbers', e.target.value)}
                      placeholder="e.g. MSCU1234567, TGHU7654321, TEMU9876543"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Commodity
                    </label>
                    <input
                      type="text"
                      value={formData.commodity || ''}
                      onChange={(e) => handleChange('commodity', e.target.value)}
                      placeholder="e.g. USED MOTOR VEHICLES"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm font-semibold border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>
                </div>

                {/* Additional Shipping Specifications: Seal Numbers, Gross Weight, Volume (CBM), HS Code */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-sky-200/60">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
                      Seal Number(s)
                    </label>
                    <input
                      type="text"
                      value={formData.sealNumbers || ''}
                      onChange={(e) => handleChange('sealNumbers', e.target.value)}
                      placeholder="e.g. ML-JP048291"
                      className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
                      Gross Weight (KG)
                    </label>
                    <input
                      type="text"
                      value={formData.grossWeightKg || ''}
                      onChange={(e) => handleChange('grossWeightKg', e.target.value)}
                      placeholder="e.g. 14,250 KG"
                      className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
                      Volume (M3 / CBM)
                    </label>
                    <input
                      type="text"
                      value={formData.measurementCbm || ''}
                      onChange={(e) => handleChange('measurementCbm', e.target.value)}
                      placeholder="e.g. 68.4 CBM"
                      className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
                      HS / Tariff Code
                    </label>
                    <input
                      type="text"
                      value={formData.hsCode || ''}
                      onChange={(e) => handleChange('hsCode', e.target.value)}
                      placeholder="e.g. 8703.23"
                      className="w-full px-2.5 py-2 sm:py-1.5 text-base sm:text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* B/L Documentation & Freight Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    BL/TYPE (Bill of Lading)
                  </label>
                  <input
                    type="text"
                    list="bkg-bltype-list"
                    value={formData.blType || ''}
                    onChange={(e) => handleChange('blType', e.target.value)}
                    placeholder="e.g. ORIGINAL, WAYBILL"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                  <datalist id="bkg-bltype-list">
                    <option value="ORIGINAL" />
                    <option value="WAYBILL (EXPRESS)" />
                    <option value="SURRENDERED" />
                    <option value="SEAWAY BILL" />
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    FREIGHT (Terms)
                  </label>
                  <input
                    type="text"
                    list="bkg-freight-list"
                    value={formData.freightTerm || ''}
                    onChange={(e) => handleChange('freightTerm', e.target.value)}
                    placeholder="e.g. PREPAID, COLLECT"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                  <datalist id="bkg-freight-list">
                    <option value="PREPAID" />
                    <option value="COLLECT" />
                    <option value="PAYABLE AT DESTINATION" />
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    BL PLACE OF ISSUE
                  </label>
                  <input
                    type="text"
                    value={formData.blIssuePlace || ''}
                    onChange={(e) => handleChange('blIssuePlace', e.target.value)}
                    placeholder="e.g. TOKYO, JAPAN"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Remarks / D/R Note
                </label>
                <textarea
                  rows={2}
                  value={formData.remarks || ''}
                  onChange={(e) => handleChange('remarks', e.target.value)}
                  placeholder="Operational notes, customs info, cut date notice"
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 p-4 border-t border-slate-200 bg-slate-50 shrink-0">
            <button
              type="button"
              onClick={requestClose}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 sm:py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-xs"
            >
              {initialData ? 'Update Booking' : 'Save Booking & Shipping'}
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
