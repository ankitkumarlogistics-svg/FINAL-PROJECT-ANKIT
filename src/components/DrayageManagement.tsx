import React, { useMemo, useRef, useState } from 'react';
import {
  BookingConfirmation,
  CompanyProfile,
  Customer,
  DrayageChargeItem,
  DrayageRecord,
  DrayageStatus,
  FreightInvoice,
  TruckingCompany,
} from '../types';
import { exportDrayagesToExcel } from '../utils/excelExport';
import { downloadElementAsPdf } from '../utils/pdfExport';
import {
  compareCyCutDatesDesc,
  computeCustomerInvoiceFinance,
  getLocalTodayYmd,
} from '../utils/interconnection';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  CheckSquare,
  Container,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Search,
  Square,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';

interface DrayageManagementProps {
  drayages: DrayageRecord[];
  bookings: BookingConfirmation[];
  truckingCompanies: TruckingCompany[];
  customers?: Customer[];
  invoices?: FreightInvoice[];
  company: CompanyProfile;
  canExportExcel?: boolean;
  canViewProfitLoss?: boolean;
  onSaveDrayage: (record: DrayageRecord) => void;
  onDeleteDrayage: (id: string) => void;
  onCreateInvoiceFromDrayages?: (records: DrayageRecord[]) => void;
  onViewInvoice?: (invoice: FreightInvoice) => void;
}

const STATUS_BADGE: Record<DrayageStatus, string> = {
  SCHEDULED: 'bg-sky-50 text-sky-800 border-sky-200',
  DISPATCHED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  IN_CY: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-800 border-rose-200',
};

const ALL_STATUSES: DrayageStatus[] = [
  'SCHEDULED',
  'DISPATCHED',
  'IN_CY',
  'COMPLETED',
  'CANCELLED',
];

type BillingFilter = 'ALL' | 'UNBILLED' | 'INVOICED' | 'COST_MISSING' | 'PROFIT' | 'LOSS';

const SELL_PRESETS = [
  { label: 'Highway / ETC Toll', description: 'Highway / ETC Toll Reimbursement', taxRate: 10 },
  { label: 'Waiting / Standby', description: 'Container Waiting / Standby Charge', taxRate: 10 },
  { label: 'Chassis / Lift Fee', description: 'Chassis Rental / Container Lift Fee', taxRate: 10 },
  { label: 'Weekend / Holiday', description: 'Holiday / Weekend Dispatch Surcharge', taxRate: 10 },
];

const COST_PRESETS = [
  { label: 'Highway / ETC Toll', description: 'Highway / ETC Toll Cost', taxRate: 10, isExtra: false },
  { label: 'Detention / Waiting', description: 'Hauler Detention / Standby Charge', taxRate: 10, isExtra: true },
  { label: 'Chassis Rental', description: 'Hauler Chassis Usage Fee', taxRate: 10, isExtra: false },
  { label: 'Extra / Penalty', description: 'Extra / Rollover / Amendment Cost', taxRate: 10, isExtra: true },
];

const computeChargeLineTotal = (amountJpy: number, taxRate: number): number => {
  const amt = Math.max(0, Math.round(Number(amountJpy) || 0));
  const rate = Number(taxRate) === 10 ? 10 : 0;
  return Math.round(amt * (1 + rate / 100));
};

const makeChargeItem = (
  description: string,
  amountJpy = 0,
  taxRate = 0,
  supplierName = '',
  isExtra = false
): DrayageChargeItem => ({
  id: `drg-item-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
  description,
  amountJpy: Math.max(0, Math.round(amountJpy || 0)),
  taxRate: Number(taxRate) === 10 ? 10 : 0,
  lineTotalJpy: computeChargeLineTotal(amountJpy, taxRate),
  supplierName: supplierName || undefined,
  isExtra: isExtra || undefined,
});

const INVOICE_STATUS_STYLES: Record<string, string> = {
  PAID: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  PARTIAL: 'text-amber-700 bg-amber-50 border-amber-200',
  OVERDUE: 'text-rose-700 bg-rose-50 border-rose-200',
  UNPAID: 'text-sky-800 bg-sky-50 border-sky-200',
  PENDING: 'text-sky-800 bg-sky-50 border-sky-200',
};

export const DrayageManagement: React.FC<DrayageManagementProps> = ({
  drayages,
  bookings,
  truckingCompanies,
  customers = [],
  invoices = [],
  company,
  canExportExcel = false,
  canViewProfitLoss = true,
  onSaveDrayage,
  onDeleteDrayage,
  onCreateInvoiceFromDrayages,
  onViewInvoice,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DrayageStatus>('ALL');
  const [billingFilter, setBillingFilter] = useState<BillingFilter>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DrayageRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<DrayageRecord | null>(null);
  const [previewSlip, setPreviewSlip] = useState<DrayageRecord | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const slipPrintRef = useRef<HTMLDivElement>(null);
  const sellCostSectionRef = useRef<HTMLDivElement>(null);

  // Form State
  const [drayageNo, setDrayageNo] = useState('');
  const [date, setDate] = useState('');
  const [linkedBookingId, setLinkedBookingId] = useState('');
  const [bookingNo, setBookingNo] = useState('');
  const [linkedCustomerId, setLinkedCustomerId] = useState('');
  const [customerCompany, setCustomerCompany] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [truckingCompany, setTruckingCompany] = useState('');
  const [containerNo, setContainerNo] = useState('');
  const [containerSize, setContainerSize] = useState("40' HC");
  const [pickupLocation, setPickupLocation] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [cyCutDate, setCyCutDate] = useState('');
  const [sellItems, setSellItems] = useState<DrayageChargeItem[]>([]);
  const [costItems, setCostItems] = useState<DrayageChargeItem[]>([]);
  const [status, setStatus] = useState<DrayageStatus>('SCHEDULED');
  const [driverContact, setDriverContact] = useState('');
  const [remarks, setRemarks] = useState('');

  // Map each drayage record ID -> linked FreightInvoice (from either linkedInvoiceId or invoice.linkedDrayageIds)
  const linkedInvoiceMap = useMemo(() => {
    const map = new Map<string, FreightInvoice>();
    const byId = new Map<string, FreightInvoice>();
    invoices.forEach((inv) => {
      byId.set(inv.id, inv);
      if (inv.linkedDrayageIds && inv.linkedDrayageIds.length > 0) {
        inv.linkedDrayageIds.forEach((drgId) => {
          if (!map.has(drgId)) map.set(drgId, inv);
        });
      }
    });
    drayages.forEach((d) => {
      if (d.linkedInvoiceId && !map.has(d.id)) {
        const found = byId.get(d.linkedInvoiceId);
        if (found) map.set(d.id, found);
      }
    });
    return map;
  }, [drayages, invoices]);

  const stats = useMemo(() => {
    const nonCancelled = drayages.filter((d) => d.status !== 'CANCELLED');
    const total = drayages.length;
    const active = drayages.filter(
      (d) => d.status === 'SCHEDULED' || d.status === 'DISPATCHED' || d.status === 'IN_CY'
    ).length;
    const completed = drayages.filter((d) => d.status === 'COMPLETED').length;

    let totalSellJpy = 0;
    let totalCostJpy = 0;
    let invoicedSellJpy = 0;
    let unbilledSellJpy = 0;
    let unbilledCount = 0;
    let invoicedCount = 0;
    let missingCostCount = 0;
    let lossCount = 0;

    nonCancelled.forEach((d) => {
      const sell = d.sellingRateJpy || 0;
      const cost = d.drayageCostJpy || 0;
      const hasInv = linkedInvoiceMap.has(d.id) || Boolean(d.linkedInvoiceId);

      totalSellJpy += sell;
      totalCostJpy += cost;
      if (hasInv) {
        invoicedCount += 1;
        invoicedSellJpy += sell;
      } else {
        unbilledCount += 1;
        unbilledSellJpy += sell;
      }
      if (cost <= 0) {
        missingCostCount += 1;
      }
      if (cost > 0 && sell - cost < 0) {
        lossCount += 1;
      }
    });

    const netProfitJpy = totalSellJpy - totalCostJpy;
    const marginPct =
      totalSellJpy > 0
        ? Math.round((netProfitJpy / totalSellJpy) * 1000) / 10
        : totalCostJpy > 0
        ? -100
        : 0;

    return {
      total,
      active,
      completed,
      totalSellJpy,
      totalCostJpy,
      netProfitJpy,
      marginPct,
      invoicedSellJpy,
      unbilledSellJpy,
      unbilledCount,
      invoicedCount,
      missingCostCount,
      lossCount,
    };
  }, [drayages, linkedInvoiceMap]);

  const filteredDrayages = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return drayages
      .filter((d) => {
        if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;

        const linkedInv = linkedInvoiceMap.get(d.id);
        const isInvoiced = Boolean(linkedInv || d.linkedInvoiceId);
        const sell = d.sellingRateJpy || 0;
        const cost = d.drayageCostJpy || 0;
        const margin = sell - cost;

        if (billingFilter === 'UNBILLED' && (isInvoiced || d.status === 'CANCELLED')) return false;
        if (billingFilter === 'INVOICED' && !isInvoiced) return false;
        if (billingFilter === 'COST_MISSING' && (cost > 0 || d.status === 'CANCELLED')) return false;
        if (billingFilter === 'PROFIT' && !(margin > 0 && d.status !== 'CANCELLED')) return false;
        if (billingFilter === 'LOSS' && !(cost > 0 && margin < 0 && d.status !== 'CANCELLED')) {
          return false;
        }

        if (!q) return true;
        return (
          d.drayageNo.toLowerCase().includes(q) ||
          d.bookingNo.toLowerCase().includes(q) ||
          d.customerCompany.toLowerCase().includes(q) ||
          d.truckingCompany.toLowerCase().includes(q) ||
          d.containerNo.toLowerCase().includes(q) ||
          d.pickupLocation.toLowerCase().includes(q) ||
          d.deliveryLocation.toLowerCase().includes(q) ||
          (linkedInv?.invoiceNo || d.linkedInvoiceNo || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.pickupDate || a.date, b.pickupDate || b.date)
      );
  }, [drayages, searchTerm, statusFilter, billingFilter, linkedInvoiceMap]);

  const selectableFiltered = useMemo(
    () =>
      filteredDrayages.filter(
        (d) => d.status !== 'CANCELLED' && !linkedInvoiceMap.has(d.id) && !d.linkedInvoiceId
      ),
    [filteredDrayages, linkedInvoiceMap]
  );

  const selectedRecords = useMemo(
    () => drayages.filter((d) => selectedIds.includes(d.id)),
    [drayages, selectedIds]
  );

  const selectedSummary = useMemo(() => {
    const customersSet = new Set(
      selectedRecords.map((r) => r.customerCompany.trim().toUpperCase()).filter(Boolean)
    );
    const totalSell = selectedRecords.reduce((s, r) => s + (r.sellingRateJpy || 0), 0);
    const totalCost = selectedRecords.reduce((s, r) => s + (r.drayageCostJpy || 0), 0);
    return {
      count: selectedRecords.length,
      distinctCustomers: Array.from(customersSet),
      hasMixedCustomers: customersSet.size > 1,
      totalSell,
      totalCost,
    };
  }, [selectedRecords]);

  const toggleSelectRow = (id: string) => {
    setSelectionNotice(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllUnbilled = () => {
    setSelectionNotice(null);
    const ids = selectableFiltered.map((d) => d.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleBatchCreateInvoice = () => {
    if (!onCreateInvoiceFromDrayages || selectedRecords.length === 0) return;
    if (selectedSummary.hasMixedCustomers) {
      setSelectionNotice(
        `Combined invoice requires one customer per invoice. You selected jobs for multiple customers (${selectedSummary.distinctCustomers.join(', ')}). Select jobs for a single customer or invoice them individually.`
      );
      return;
    }
    setSelectionNotice(null);
    onCreateInvoiceFromDrayages(selectedRecords);
    setSelectedIds([]);
  };

  const resolveCustomerAddress = (companyName: string): { id: string; address: string } => {
    const match = customers.find(
      (c) => c.name.trim().toLowerCase() === companyName.trim().toLowerCase()
    );
    if (!match) return { id: '', address: '' };
    return {
      id: match.id,
      address: [match.addressLine1, match.addressLine2].filter(Boolean).join(', '),
    };
  };

  const openCreateModal = () => {
    const today = getLocalTodayYmd();
    const nextNum = String(drayages.length + 1).padStart(3, '0');
    const defaultHauler = truckingCompanies[0]?.companyNameEn || '';
    setEditingRecord(null);
    setDrayageNo(`DRG-${today.slice(0, 4)}-${nextNum}`);
    setDate(today);
    setLinkedBookingId('');
    setBookingNo('');
    setLinkedCustomerId('');
    setCustomerCompany('');
    setCustomerAddress('');
    setTruckingCompany(defaultHauler);
    setContainerNo('');
    setContainerSize("40' HC");
    setPickupLocation('');
    setDeliveryLocation('');
    setPickupDate(today);
    setDeliveryDate(today);
    setCyCutDate('');
    setSellItems([makeChargeItem('Container Drayage Haulage', 0, 10)]);
    setCostItems([makeChargeItem('Base Hauler Drayage Rate', 0, 10, defaultHauler)]);
    setStatus('SCHEDULED');
    setDriverContact('');
    setRemarks('');
    setIsModalOpen(true);
  };

  const openEditModal = (rec: DrayageRecord, focusSellCost = false) => {
    const resolvedCust = resolveCustomerAddress(rec.customerCompany);
    setEditingRecord(rec);
    setDrayageNo(rec.drayageNo);
    setDate(rec.date);
    setLinkedBookingId(rec.linkedBookingId || '');
    setBookingNo(rec.bookingNo);
    setLinkedCustomerId(rec.linkedCustomerId || resolvedCust.id);
    setCustomerCompany(rec.customerCompany);
    setCustomerAddress(rec.customerAddress || resolvedCust.address);
    setTruckingCompany(rec.truckingCompany);
    setContainerNo(rec.containerNo);
    setContainerSize(rec.containerSize || "40' HC");
    setPickupLocation(rec.pickupLocation);
    setDeliveryLocation(rec.deliveryLocation);
    setPickupDate(rec.pickupDate);
    setDeliveryDate(rec.deliveryDate);
    setCyCutDate(rec.cyCutDate);

    if (rec.sellItems && rec.sellItems.length > 0) {
      setSellItems(
        rec.sellItems.map((it) => ({
          ...it,
          lineTotalJpy: computeChargeLineTotal(it.amountJpy, it.taxRate),
        }))
      );
    } else {
      setSellItems([
        makeChargeItem('Container Drayage Haulage', rec.sellingRateJpy || 0, 0),
      ]);
    }

    if (rec.costItems && rec.costItems.length > 0) {
      setCostItems(
        rec.costItems.map((it) => ({
          ...it,
          supplierName: it.supplierName || rec.truckingCompany || '',
          lineTotalJpy: computeChargeLineTotal(it.amountJpy, it.taxRate),
        }))
      );
    } else {
      setCostItems([
        makeChargeItem('Base Hauler Drayage Rate', rec.drayageCostJpy || 0, 0, rec.truckingCompany || ''),
      ]);
    }

    setStatus(rec.status);
    setDriverContact(rec.driverContact || '');
    setRemarks(rec.remarks || '');
    setIsModalOpen(true);

    if (focusSellCost) {
      window.setTimeout(() => {
        sellCostSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  };

  const handleBookingPick = (bookingId: string) => {
    setLinkedBookingId(bookingId);
    const found = bookings.find((b) => b.id === bookingId);
    if (!found) return;
    setBookingNo(found.bookingNumber);
    setCustomerCompany(found.customerCompany);
    const cust = resolveCustomerAddress(found.customerCompany);
    setLinkedCustomerId(cust.id);
    setCustomerAddress(cust.address);
    setContainerNo((found.containerNumbers || '').split(',')[0].trim());
    setContainerSize(found.containerSize || "40' HC");
    setCyCutDate(found.cyCutDate || '');
    if (!deliveryLocation && found.pol) {
      setDeliveryLocation(`${found.pol} CY`);
    }
  };

  const handleCustomerChange = (val: string) => {
    setCustomerCompany(val);
    const cust = resolveCustomerAddress(val);
    setLinkedCustomerId(cust.id);
    if (cust.address) {
      setCustomerAddress(cust.address);
    }
  };

  // Sell & Cost Line Handlers
  const updateSellItem = (
    idx: number,
    field: 'description' | 'amountJpy' | 'taxRate',
    value: string | number
  ) => {
    setSellItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const amountJpy =
          field === 'amountJpy' ? Math.max(0, Math.round(Number(value) || 0)) : it.amountJpy;
        const taxRate =
          field === 'taxRate' ? (Number(value) === 10 ? 10 : 0) : it.taxRate;
        const description = field === 'description' ? String(value) : it.description;
        return {
          ...it,
          description,
          amountJpy,
          taxRate,
          lineTotalJpy: computeChargeLineTotal(amountJpy, taxRate),
        };
      })
    );
  };

  const updateCostItem = (
    idx: number,
    field: 'description' | 'amountJpy' | 'taxRate' | 'supplierName' | 'isExtra',
    value: string | number | boolean
  ) => {
    setCostItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const amountJpy =
          field === 'amountJpy' ? Math.max(0, Math.round(Number(value) || 0)) : it.amountJpy;
        const taxRate =
          field === 'taxRate' ? (Number(value) === 10 ? 10 : 0) : it.taxRate;
        const description = field === 'description' ? String(value) : it.description;
        const supplierName = field === 'supplierName' ? String(value) : it.supplierName;
        const isExtra = field === 'isExtra' ? Boolean(value) : it.isExtra;
        return {
          ...it,
          description,
          supplierName,
          isExtra,
          amountJpy,
          taxRate,
          lineTotalJpy: computeChargeLineTotal(amountJpy, taxRate),
        };
      })
    );
  };

  const liveSellSummary = useMemo(() => {
    const subTotal = sellItems.reduce((s, it) => s + (Number(it.amountJpy) || 0), 0);
    const total = sellItems.reduce((s, it) => s + computeChargeLineTotal(it.amountJpy, it.taxRate), 0);
    return { subTotal, tax: total - subTotal, total };
  }, [sellItems]);

  const liveCostSummary = useMemo(() => {
    const subTotal = costItems.reduce((s, it) => s + (Number(it.amountJpy) || 0), 0);
    const total = costItems.reduce((s, it) => s + computeChargeLineTotal(it.amountJpy, it.taxRate), 0);
    return { subTotal, tax: total - subTotal, total };
  }, [costItems]);

  const liveMargin = liveSellSummary.total - liveCostSummary.total;
  const liveMarginPct =
    liveSellSummary.total > 0
      ? Math.round((liveMargin / liveSellSummary.total) * 1000) / 10
      : liveCostSummary.total > 0
      ? -100
      : 0;

  const applyQuickMarkup = (mode: 'FLAT_10K' | 'FLAT_15K' | 'FLAT_20K' | 'PCT_15' | 'PCT_20') => {
    const costBase = liveCostSummary.total;
    if (costBase <= 0) return;
    const targetTotalSell =
      mode === 'FLAT_10K'
        ? costBase + 10000
        : mode === 'FLAT_15K'
        ? costBase + 15000
        : mode === 'FLAT_20K'
        ? costBase + 20000
        : mode === 'PCT_15'
        ? Math.round(costBase * 1.15)
        : Math.round(costBase * 1.2);

    const otherSellTotal = sellItems
      .slice(1)
      .reduce((s, it) => s + computeChargeLineTotal(it.amountJpy, it.taxRate), 0);
    const neededFirstInclTax = Math.max(0, targetTotalSell - otherSellTotal);

    setSellItems((prev) => {
      const first = prev[0] || makeChargeItem('Container Drayage Haulage', 0, 10);
      const divisor = first.taxRate === 10 ? 1.1 : 1;
      const preTax = Math.round(neededFirstInclTax / divisor);
      const updatedFirst: DrayageChargeItem = {
        ...first,
        amountJpy: preTax,
        lineTotalJpy: computeChargeLineTotal(preTax, first.taxRate),
      };
      return prev.length > 0 ? [updatedFirst, ...prev.slice(1)] : [updatedFirst];
    });
  };

  const buildRecordFromForm = (): DrayageRecord => {
    const now = new Date().toISOString();
    const cleanedSellItems = sellItems
      .filter((it) => it.amountJpy > 0 || it.description.trim() !== '')
      .map((it) => ({
        ...it,
        description: it.description.trim() || 'Container Drayage Charge',
        lineTotalJpy: computeChargeLineTotal(it.amountJpy, it.taxRate),
      }));
    const cleanedCostItems = costItems
      .filter((it) => it.amountJpy > 0 || it.description.trim() !== '')
      .map((it) => ({
        ...it,
        description: it.description.trim() || 'Hauler Drayage Cost',
        supplierName: (it.supplierName || truckingCompany).trim() || undefined,
        lineTotalJpy: computeChargeLineTotal(it.amountJpy, it.taxRate),
      }));

    const sellSubtotalJpy = cleanedSellItems.reduce((s, it) => s + it.amountJpy, 0);
    const sellingRateJpy = cleanedSellItems.reduce((s, it) => s + it.lineTotalJpy, 0);
    const sellTaxJpy = sellingRateJpy - sellSubtotalJpy;

    const costSubtotalJpy = cleanedCostItems.reduce((s, it) => s + it.amountJpy, 0);
    const drayageCostJpy = cleanedCostItems.reduce((s, it) => s + it.lineTotalJpy, 0);
    const costTaxJpy = drayageCostJpy - costSubtotalJpy;

    const existingLinkedInv = editingRecord ? linkedInvoiceMap.get(editingRecord.id) : undefined;

    return {
      ...editingRecord,
      id: editingRecord?.id || `drg-${Date.now()}`,
      drayageNo: drayageNo.trim() || `DRG-${Date.now().toString().slice(-6)}`,
      date: date || now.slice(0, 10),
      linkedBookingId: linkedBookingId || undefined,
      bookingNo: bookingNo.trim(),
      linkedCustomerId: linkedCustomerId || undefined,
      customerCompany: customerCompany.trim(),
      customerAddress: customerAddress.trim() || undefined,
      truckingCompany: truckingCompany.trim(),
      containerNo: containerNo.trim().toUpperCase(),
      containerSize: containerSize.trim() || "40' HC",
      pickupLocation: pickupLocation.trim(),
      deliveryLocation: deliveryLocation.trim(),
      pickupDate: pickupDate || date || now.slice(0, 10),
      deliveryDate: deliveryDate || pickupDate || date || now.slice(0, 10),
      cyCutDate: cyCutDate || '',
      drayageCostJpy,
      sellingRateJpy,
      sellItems: cleanedSellItems,
      costItems: cleanedCostItems,
      sellSubtotalJpy,
      sellTaxJpy,
      costSubtotalJpy,
      costTaxJpy,
      linkedInvoiceId: editingRecord?.linkedInvoiceId || existingLinkedInv?.id,
      linkedInvoiceNo: editingRecord?.linkedInvoiceNo || existingLinkedInv?.invoiceNo,
      status,
      driverContact: driverContact.trim(),
      remarks: remarks.trim(),
      createdAt: editingRecord?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleSaveOnly = (e: React.FormEvent) => {
    e.preventDefault();
    const record = buildRecordFromForm();
    onSaveDrayage(record);
    setIsModalOpen(false);
    setEditingRecord(null);
  };

  const handleSaveAndInvoice = () => {
    const formEl = document.getElementById('drayage-order-form') as HTMLFormElement | null;
    if (formEl && !formEl.reportValidity()) return;
    const record = buildRecordFromForm();
    onSaveDrayage(record);
    setIsModalOpen(false);
    setEditingRecord(null);
    if (onCreateInvoiceFromDrayages) {
      onCreateInvoiceFromDrayages([record]);
    }
  };

  const handleDownloadSlipPdf = async (rec: DrayageRecord) => {
    setPreviewSlip(rec);
    setIsExportingPdf(true);
    await new Promise((r) => setTimeout(r, 80));
    if (slipPrintRef.current) {
      await downloadElementAsPdf({
        element: slipPrintRef.current,
        filename: `Drayage_Order_${rec.drayageNo}.pdf`,
      });
    }
    setIsExportingPdf(false);
  };

  const allUnbilledSelected =
    selectableFiltered.length > 0 &&
    selectableFiltered.every((d) => selectedIds.includes(d.id));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Container Drayage, Costing &amp; Customer Billing
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Save customer sell charges &amp; hauler costs, track net Profit/Loss per container, and create customer invoices in one click.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
          {canExportExcel && (
            <button
              type="button"
              onClick={() => exportDrayagesToExcel(filteredDrayages)}
              className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Export Excel</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Drayage Order</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Dispatches &amp; Billing</span>
            <Truck className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
            {stats.active} active · {stats.unbilledCount} needs invoice
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Total Customer Sell</span>
            <Receipt className="w-4 h-4 text-sky-700" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            ¥{stats.totalSellJpy.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 truncate">
            Invoiced: ¥{stats.invoicedSellJpy.toLocaleString()} · Unbilled: ¥{stats.unbilledSellJpy.toLocaleString()}
          </div>
        </div>

        {canViewProfitLoss ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span>Total Hauler Cost</span>
              <Calculator className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
              ¥{stats.totalCostJpy.toLocaleString()}
            </div>
            <div
              className={`text-[11px] mt-0.5 truncate ${
                stats.missingCostCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'
              }`}
            >
              {stats.missingCostCount > 0
                ? `${stats.missingCostCount} active job(s) missing cost`
                : 'All active jobs have cost saved'}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span>Active / In Progress</span>
              <Container className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono text-amber-800 tabular-nums">
              {stats.active}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Scheduled, dispatched or CY</div>
          </div>
        )}

        {canViewProfitLoss ? (
          <div
            className={`bg-white border rounded-xl p-4 shadow-2xs ${
              stats.netProfitJpy >= 0 ? 'border-emerald-200' : 'border-rose-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span>Net Profit / Loss</span>
              {stats.netProfitJpy >= 0 ? (
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-600" />
              )}
            </div>
            <div
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                stats.netProfitJpy >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {stats.netProfitJpy < 0
                ? `-¥${Math.abs(stats.netProfitJpy).toLocaleString()}`
                : `+¥${stats.netProfitJpy.toLocaleString()}`}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 truncate">
              Margin: {stats.marginPct}% · {stats.lossCount} loss job(s)
            </div>
          </div>
        ) : (
          <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">
              <span>Completed Gate-In</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono text-emerald-800 tabular-nums">
              {stats.completed}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">Delivered to port CY</div>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Drayage No, Booking No, Customer, Container No, Hauler, or Invoice No..."
              className="w-full pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {(['ALL', ...ALL_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Billing & P&L Quick Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {(
              [
                { id: 'ALL', label: `All Orders (${drayages.length})` },
                { id: 'UNBILLED', label: `Needs Invoice (${stats.unbilledCount})` },
                { id: 'INVOICED', label: `Invoiced (${stats.invoicedCount})` },
                ...(canViewProfitLoss
                  ? [
                      { id: 'COST_MISSING', label: `Missing Cost (${stats.missingCostCount})` },
                      { id: 'PROFIT', label: 'Profit Jobs' },
                      { id: 'LOSS', label: `Loss Alert (${stats.lossCount})` },
                    ]
                  : []),
              ] as { id: BillingFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBillingFilter(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  billingFilter === tab.id
                    ? tab.id === 'LOSS' || tab.id === 'COST_MISSING'
                      ? 'bg-amber-700 text-white border-amber-700'
                      : 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onCreateInvoiceFromDrayages && selectableFiltered.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllUnbilled}
              className="text-[11px] font-semibold text-sky-800 hover:text-sky-950 flex items-center gap-1 px-2 py-1 rounded hover:bg-sky-50 whitespace-nowrap shrink-0"
            >
              {allUnbilledSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-sky-700" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {allUnbilledSelected
                  ? 'Clear Unbilled Selection'
                  : `Select Unbilled (${selectableFiltered.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Batch Invoice Action Bar */}
      {onCreateInvoiceFromDrayages && selectedSummary.count > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-sky-950">
              {selectedSummary.count} Drayage Job{selectedSummary.count > 1 ? 's' : ''} Selected
              {selectedSummary.distinctCustomers.length === 1
                ? ` · ${selectedRecords[0]?.customerCompany}`
                : ` · ${selectedSummary.distinctCustomers.length} different customers`}
            </div>
            <div className="text-[11px] font-mono text-sky-800 tabular-nums">
              Combined Sell: ¥{selectedSummary.totalSell.toLocaleString()}
              {canViewProfitLoss && (
                <>
                  {' '}
                  · Combined Cost: ¥{selectedSummary.totalCost.toLocaleString()} · Net:{' '}
                  {selectedSummary.totalSell - selectedSummary.totalCost < 0
                    ? `-¥${Math.abs(selectedSummary.totalSell - selectedSummary.totalCost).toLocaleString()}`
                    : `+¥${(selectedSummary.totalSell - selectedSummary.totalCost).toLocaleString()}`}
                </>
              )}
            </div>
            {selectionNotice && (
              <div className="mt-1.5 text-[11px] font-semibold text-rose-700 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{selectionNotice}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setSelectionNotice(null);
              }}
              className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleBatchCreateInvoice}
              className="min-h-[40px] sm:min-h-0 px-4 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>
                {selectedSummary.count > 1
                  ? `Create Combined Invoice (${selectedSummary.count})`
                  : 'Create Customer Invoice'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Table & Mobile Cards */}
      {filteredDrayages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Truck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-800">No Drayage Orders Found</div>
          <p className="text-xs text-slate-500 mt-1">
            Create a drayage dispatch order, enter hauler cost &amp; customer sell rate, and generate customer invoices.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider">
                  {onCreateInvoiceFromDrayages && (
                    <th className="py-3 pl-4 pr-2 w-9">
                      <button
                        type="button"
                        onClick={toggleSelectAllUnbilled}
                        aria-label="Select all unbilled drayages"
                        className="text-slate-500 hover:text-sky-700 flex items-center"
                      >
                        {allUnbilledSelected ? (
                          <CheckSquare className="w-4 h-4 text-sky-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="py-3 px-3 font-semibold">Drayage / Date</th>
                  <th className="py-3 px-3 font-semibold">Booking &amp; Customer</th>
                  <th className="py-3 px-3 font-semibold">Container &amp; Route</th>
                  <th className="py-3 px-3 font-semibold">Hauler</th>
                  <th className="py-3 px-3 font-semibold text-right">Customer Sell</th>
                  {canViewProfitLoss && (
                    <>
                      <th className="py-3 px-3 font-semibold text-right">Hauler Cost</th>
                      <th className="py-3 px-3 font-semibold text-right">Profit / Loss</th>
                    </>
                  )}
                  <th className="py-3 px-3 font-semibold">Invoice</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDrayages.map((rec) => {
                  const sell = rec.sellingRateJpy || 0;
                  const cost = rec.drayageCostJpy || 0;
                  const margin = sell - cost;
                  const marginPct =
                    sell > 0 ? Math.round((margin / sell) * 1000) / 10 : cost > 0 ? -100 : 0;
                  const linkedInv = linkedInvoiceMap.get(rec.id);
                  const invFin = linkedInv ? computeCustomerInvoiceFinance(linkedInv) : null;
                  const isInvoiced = Boolean(linkedInv || rec.linkedInvoiceId);
                  const canSelect = onCreateInvoiceFromDrayages && rec.status !== 'CANCELLED' && !isInvoiced;
                  const isSelected = selectedIds.includes(rec.id);

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {onCreateInvoiceFromDrayages && (
                        <td className="py-3.5 pl-4 pr-2 align-top">
                          {canSelect ? (
                            <button
                              type="button"
                              onClick={() => toggleSelectRow(rec.id)}
                              aria-label={`Select ${rec.drayageNo}`}
                              className="mt-0.5 text-slate-500 hover:text-sky-700"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-sky-700" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          ) : (
                            <span className="inline-block w-4 h-4" />
                          )}
                        </td>
                      )}

                      <td className="py-3.5 px-3 align-top">
                        <div className="font-mono font-bold text-sky-900 whitespace-nowrap">
                          {rec.drayageNo}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                          {rec.date}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="font-mono font-semibold text-slate-900">
                          {rec.bookingNo || '-'}
                        </div>
                        <div className="text-[11px] text-slate-700 font-medium max-w-[155px] truncate mt-0.5">
                          {rec.customerCompany}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="font-mono font-bold text-slate-900">
                          {rec.containerNo || 'TBA'}{' '}
                          <span className="font-sans font-normal text-slate-500">
                            · {rec.containerSize}
                          </span>
                        </div>
                        <div className="flex items-start gap-1 text-[11px] text-slate-700 max-w-[190px] mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                          <span className="truncate">
                            {rec.pickupLocation || '-'} &rarr; {rec.deliveryLocation || '-'}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 font-mono tabular-nums mt-0.5">
                          Pickup: {rec.pickupDate || '-'}{rec.cyCutDate ? ` · Cut: ${rec.cyCutDate}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="font-semibold text-slate-800 max-w-[140px] truncate">
                          {rec.truckingCompany || '-'}
                        </div>
                        {rec.driverContact && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[140px] mt-0.5">
                            {rec.driverContact}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums">
                        {sell > 0 ? (
                          <>
                            <div className="font-bold text-slate-900">
                              ¥{sell.toLocaleString()}
                            </div>
                            {rec.sellItems && rec.sellItems.length > 1 && (
                              <div className="text-[10.5px] text-slate-500">
                                {rec.sellItems.length} line items
                              </div>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(rec, true)}
                            className="text-[11px] font-sans font-semibold text-amber-700 hover:text-amber-900 underline"
                          >
                            + Set Sell
                          </button>
                        )}
                      </td>

                      {canViewProfitLoss && (
                        <>
                          <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums">
                            {cost > 0 ? (
                              <>
                                <div className="font-semibold text-slate-700">
                                  ¥{cost.toLocaleString()}
                                </div>
                                {rec.costItems && rec.costItems.length > 1 && (
                                  <div className="text-[10.5px] text-slate-500">
                                    {rec.costItems.length} cost items
                                  </div>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditModal(rec, true)}
                                className="text-[11px] font-sans font-semibold text-amber-700 hover:text-amber-900 underline"
                              >
                                + Save Cost
                              </button>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums">
                            {sell === 0 && cost === 0 ? (
                              <span className="text-slate-400 font-normal">-</span>
                            ) : (
                              <div>
                                <div
                                  className={`font-bold ${
                                    margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  {margin < 0
                                    ? `-¥${Math.abs(margin).toLocaleString()}`
                                    : `+¥${margin.toLocaleString()}`}
                                </div>
                                <div
                                  className={`text-[10.5px] font-semibold ${
                                    margin >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {margin >= 0 ? 'PROFIT' : 'LOSS'} · {marginPct}%
                                </div>
                              </div>
                            )}
                          </td>
                        </>
                      )}

                      <td className="py-3.5 px-3 align-top">
                        {linkedInv && invFin ? (
                          <button
                            type="button"
                            onClick={() => onViewInvoice?.(linkedInv)}
                            className="text-left group"
                            title="View linked Freight Invoice"
                          >
                            <div className="font-mono font-bold text-sky-800 group-hover:underline flex items-center gap-1 whitespace-nowrap">
                              <FileText className="w-3 h-3 shrink-0" />
                              <span>{linkedInv.invoiceNo}</span>
                            </div>
                            <span
                              className={`inline-block mt-1 px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                                INVOICE_STATUS_STYLES[invFin.displayStatus] ||
                                INVOICE_STATUS_STYLES.PENDING
                              }`}
                            >
                              {invFin.displayStatus}
                            </span>
                          </button>
                        ) : rec.linkedInvoiceNo ? (
                          <span className="font-mono text-[11px] font-semibold text-slate-700">
                            {rec.linkedInvoiceNo}
                          </span>
                        ) : rec.status === 'CANCELLED' ? (
                          <span className="text-[11px] text-slate-400">Cancelled</span>
                        ) : onCreateInvoiceFromDrayages ? (
                          <button
                            type="button"
                            onClick={() => onCreateInvoiceFromDrayages([rec])}
                            className="px-2.5 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md flex items-center gap-1 whitespace-nowrap transition-colors"
                          >
                            <FilePlus2 className="w-3 h-3 text-emerald-700" />
                            <span>Create Invoice</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Unbilled</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <select
                          value={rec.status}
                          onChange={(e) =>
                            onSaveDrayage({
                              ...rec,
                              status: e.target.value as DrayageStatus,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          aria-label={`Status for ${rec.drayageNo}`}
                          className={`px-2 py-1 text-[11px] font-bold rounded-md border cursor-pointer focus:outline-none ${STATUS_BADGE[rec.status]}`}
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(rec, true)}
                            className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                            title="Save / Update Sell & Cost"
                          >
                            <Calculator className="w-3 h-3 text-amber-700" />
                            <span>Sell &amp; Cost</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSlipPdf(rec)}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                            title="Download Dispatch Order PDF"
                          >
                            {isExportingPdf && previewSlip?.id === rec.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>Slip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="p-1.5 text-slate-600 hover:text-sky-800 hover:bg-sky-50 rounded border border-slate-200 shrink-0"
                            title="Edit drayage"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecord(rec)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded border border-slate-200 shrink-0"
                            title="Delete drayage"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="block lg:hidden divide-y divide-slate-200">
            {filteredDrayages.map((rec) => {
              const sell = rec.sellingRateJpy || 0;
              const cost = rec.drayageCostJpy || 0;
              const margin = sell - cost;
              const marginPct =
                sell > 0 ? Math.round((margin / sell) * 1000) / 10 : cost > 0 ? -100 : 0;
              const linkedInv = linkedInvoiceMap.get(rec.id);
              const invFin = linkedInv ? computeCustomerInvoiceFinance(linkedInv) : null;
              const isInvoiced = Boolean(linkedInv || rec.linkedInvoiceId);
              const canSelect = onCreateInvoiceFromDrayages && rec.status !== 'CANCELLED' && !isInvoiced;
              const isSelected = selectedIds.includes(rec.id);

              return (
                <div
                  key={rec.id}
                  className={`p-4 space-y-3 ${isSelected ? 'bg-sky-50/70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canSelect && (
                        <button
                          type="button"
                          onClick={() => toggleSelectRow(rec.id)}
                          aria-label={`Select ${rec.drayageNo}`}
                          className="mt-0.5 text-slate-500 hover:text-sky-700 shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-sky-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-sm text-sky-900 truncate">
                          {rec.drayageNo}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {rec.customerCompany} · {rec.bookingNo || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {rec.truckingCompany || 'No hauler assigned'}
                          {rec.updatedByName ? ` · By ${rec.updatedByName}` : ''}
                        </div>
                      </div>
                    </div>
                    <select
                      value={rec.status}
                      onChange={(e) =>
                        onSaveDrayage({
                          ...rec,
                          status: e.target.value as DrayageStatus,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      aria-label={`Status for ${rec.drayageNo}`}
                      className={`px-2 py-1 text-[11px] font-bold rounded-md border shrink-0 ${STATUS_BADGE[rec.status]}`}
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="font-semibold">Container:</span>{' '}
                        <span className="font-mono font-bold">{rec.containerNo || 'TBA'}</span> ({rec.containerSize})
                      </span>
                      {rec.cyCutDate && (
                        <span className="font-mono text-[11px] font-bold text-rose-700">
                          CY Cut: {rec.cyCutDate}
                        </span>
                      )}
                    </div>
                    <div className="truncate">
                      <span className="font-semibold">Route:</span> {rec.pickupLocation || '-'} &rarr;{' '}
                      {rec.deliveryLocation || '-'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      Pickup: {rec.pickupDate || '-'} · Delivery: {rec.deliveryDate || '-'}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums pt-2 border-t border-slate-200">
                      <span>
                        Sell: <strong className="text-slate-900">¥{sell.toLocaleString()}</strong>
                      </span>
                      {canViewProfitLoss && (
                        <>
                          <span>
                            Cost: <strong className="text-slate-800">¥{cost.toLocaleString()}</strong>
                          </span>
                          <span
                            className={`font-bold ${
                              margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {margin < 0
                              ? `-¥${Math.abs(margin).toLocaleString()}`
                              : `+¥${margin.toLocaleString()}`}{' '}
                            ({marginPct}%)
                          </span>
                        </>
                      )}
                    </div>

                    {linkedInv && invFin && (
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-[11px]">
                        <span className="text-slate-500">Customer Invoice:</span>
                        <button
                          type="button"
                          onClick={() => onViewInvoice?.(linkedInv)}
                          className="font-mono font-bold text-sky-800 underline flex items-center gap-1"
                        >
                          <span>{linkedInv.invoiceNo}</span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded border ${
                              INVOICE_STATUS_STYLES[invFin.displayStatus] ||
                              INVOICE_STATUS_STYLES.PENDING
                            }`}
                          >
                            {invFin.displayStatus}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {!isInvoiced && rec.status !== 'CANCELLED' && onCreateInvoiceFromDrayages ? (
                      <button
                        type="button"
                        onClick={() => onCreateInvoiceFromDrayages([rec])}
                        className="min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>Create Invoice</span>
                      </button>
                    ) : linkedInv && onViewInvoice ? (
                      <button
                        type="button"
                        onClick={() => onViewInvoice(linkedInv)}
                        className="min-h-[44px] px-3 py-2 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View Invoice</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDownloadSlipPdf(rec)}
                        className="min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Dispatch PDF</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(rec, true)}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>Save Sell &amp; Cost</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadSlipPdf(rec)}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5"
                    >
                      {isExportingPdf && previewSlip?.id === rec.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Order PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(rec)}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingRecord(rec)}
                      className="min-h-[44px] min-w-[44px] p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg flex items-center justify-center"
                      aria-label="Delete Drayage"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Drayage + Sell & Cost Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl my-0 sm:my-auto max-h-[94dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Truck className="w-4 h-4 text-sky-700 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {editingRecord
                    ? `Drayage Order · ${editingRecord.drayageNo}`
                    : 'New Container Drayage Order'}
                </h3>
                {editingRecord?.linkedInvoiceNo && (
                  <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-sky-100 text-sky-900 rounded border border-sky-200 shrink-0">
                    Invoice: {editingRecord.linkedInvoiceNo}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="drayage-order-form"
              onSubmit={handleSaveOnly}
              className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1"
            >
              {/* Core Order & Booking Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Drayage Order No *
                  </label>
                  <input
                    type="text"
                    required
                    value={drayageNo}
                    onChange={(e) => setDrayageNo(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Order Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DrayageStatus)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-semibold"
                  >
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-sky-900 mb-1">
                      Link From Booking (Auto-fill)
                    </label>
                    <select
                      value={linkedBookingId}
                      onChange={(e) => handleBookingPick(e.target.value)}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-sky-300 rounded-lg font-semibold"
                    >
                      <option value="">-- Select Booking (Optional) --</option>
                      {bookings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bookingNumber} — {b.customerCompany} ({b.pol || 'JP'} &rarr; {b.pod})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Booking No *
                    </label>
                    <input
                      type="text"
                      required
                      value={bookingNo}
                      onChange={(e) => setBookingNo(e.target.value)}
                      placeholder="e.g. TYO0799646"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Customer Company *
                    </label>
                    <input
                      type="text"
                      required
                      list="drayage-customers-list"
                      value={customerCompany}
                      onChange={(e) => handleCustomerChange(e.target.value)}
                      placeholder="Select or type customer name"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <datalist id="drayage-customers-list">
                      {customers.map((c) => (
                        <option key={c.id} value={c.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Trucking / Drayage Hauler *
                    </label>
                    <input
                      type="text"
                      required
                      list="trucking-companies-list"
                      value={truckingCompany}
                      onChange={(e) => setTruckingCompany(e.target.value)}
                      placeholder="Select or type carrier name"
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <datalist id="trucking-companies-list">
                      {truckingCompanies.map((tc) => (
                        <option key={tc.id} value={tc.companyNameEn} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Container No
                  </label>
                  <input
                    type="text"
                    value={containerNo}
                    onChange={(e) => setContainerNo(e.target.value)}
                    placeholder="e.g. CMAU4489120"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Container Size
                  </label>
                  <select
                    value={containerSize}
                    onChange={(e) => setContainerSize(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="20' GP">20&apos; GP</option>
                    <option value="40' GP">40&apos; GP</option>
                    <option value="40' HC">40&apos; HC</option>
                    <option value="45' HC">45&apos; HC</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    CY Cut Date
                  </label>
                  <input
                    type="date"
                    value={cyCutDate}
                    onChange={(e) => setCyCutDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pickup / Vanning Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder="e.g. Bando Yard (Ibaraki)"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Delivery Port / CY *
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    placeholder="e.g. Yokohama Daikoku CY"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pickup Date
                  </label>
                  <input
                    type="date"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    CY Delivery Date
                  </label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Driver / Contact
                  </label>
                  <input
                    type="text"
                    value={driverContact}
                    onChange={(e) => setDriverContact(e.target.value)}
                    placeholder="Name & phone"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* SELL & COST PROFIT/LOSS CALCULATOR */}
              <div
                ref={sellCostSectionRef}
                className="border border-slate-200 rounded-xl bg-slate-50/70 p-4 space-y-4"
              >
                {/* Live Profit/Loss Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-sky-700" />
                      <span>Sell vs Hauler Cost · Live Profit / Loss</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Add base drayage plus highway tolls, waiting time, or chassis fees. Totals carry directly into the Customer Invoice.
                    </p>
                  </div>

                  {canViewProfitLoss ? (
                    <div
                      className={`px-3.5 py-2 rounded-lg border font-mono text-right shrink-0 ${
                        liveMargin >= 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="text-[10px] font-sans font-bold uppercase tracking-wider opacity-75">
                        {liveMargin >= 0 ? 'Net Profit' : 'Net Loss'} ({liveMarginPct}%)
                      </div>
                      <div className="text-lg font-extrabold tabular-nums">
                        {liveMargin < 0
                          ? `-¥${Math.abs(liveMargin).toLocaleString()}`
                          : `+¥${liveMargin.toLocaleString()}`}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3.5 py-2 rounded-lg border bg-white border-slate-200 font-mono text-right shrink-0">
                      <div className="text-[10px] font-sans font-bold uppercase text-slate-500">
                        Customer Sell Total
                      </div>
                      <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                        ¥{liveSellSummary.total.toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>

                {/* Two-Column Sell vs Cost Editors */}
                <div className={`grid grid-cols-1 ${canViewProfitLoss ? 'lg:grid-cols-2' : ''} gap-4`}>
                  {/* SELL SIDE */}
                  <div className="bg-white border border-sky-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-sky-950">
                          Customer Sell (Invoice Billing)
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Sub: ¥{liveSellSummary.subTotal.toLocaleString()} · Tax: ¥{liveSellSummary.tax.toLocaleString()} ·{' '}
                          <strong className="text-sky-900">
                            Total: ¥{liveSellSummary.total.toLocaleString()}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSellItems((prev) => [
                            ...prev,
                            makeChargeItem('Additional Drayage Charge', 0, 10),
                          ])
                        }
                        className="px-2.5 py-1 text-[11px] font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Line</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {sellItems.map((it, idx) => (
                        <div
                          key={it.id}
                          className="grid grid-cols-12 gap-1.5 items-center bg-slate-50/70 p-2 rounded-lg border border-slate-200"
                        >
                          <div className="col-span-12 sm:col-span-5">
                            <input
                              type="text"
                              value={it.description}
                              onChange={(e) => updateSellItem(idx, 'description', e.target.value)}
                              placeholder="Charge description"
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div className="col-span-5 sm:col-span-3">
                            <input
                              type="number"
                              min="0"
                              value={it.amountJpy}
                              onChange={(e) => updateSellItem(idx, 'amountJpy', e.target.value)}
                              placeholder="JPY"
                              aria-label={`Sell amount row ${idx + 1}`}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono text-right tabular-nums"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-2">
                            <select
                              value={it.taxRate}
                              onChange={(e) => updateSellItem(idx, 'taxRate', e.target.value)}
                              aria-label={`Sell tax row ${idx + 1}`}
                              className="w-full px-1.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded font-mono"
                            >
                              <option value={0}>0%</option>
                              <option value={10}>10%</option>
                            </select>
                          </div>
                          <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1">
                            <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">
                              ¥{computeChargeLineTotal(it.amountJpy, it.taxRate).toLocaleString()}
                            </span>
                            {sellItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSellItems((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-rose-500 hover:text-rose-700"
                                title="Remove sell line"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 1-Click Sell Charge Presets */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {SELL_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setSellItems((prev) => [
                              ...prev,
                              makeChargeItem(preset.description, 0, preset.taxRate),
                            ])
                          }
                          className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 rounded transition-colors"
                        >
                          + {preset.label}
                        </button>
                      ))}
                    </div>

                    {/* Smart Markup Helper from Hauler Cost */}
                    {canViewProfitLoss && liveCostSummary.total > 0 && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-slate-500">
                          Quick Margin:
                        </span>
                        {(
                          [
                            { id: 'FLAT_10K', label: 'Cost + ¥10k' },
                            { id: 'FLAT_15K', label: 'Cost + ¥15k' },
                            { id: 'FLAT_20K', label: 'Cost + ¥20k' },
                            { id: 'PCT_15', label: '+15%' },
                            { id: 'PCT_20', label: '+20%' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => applyQuickMarkup(m.id)}
                            className="px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors"
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* COST SIDE */}
                  {canViewProfitLoss && (
                    <div className="bg-white border border-amber-200 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-amber-950">
                            Hauler Cost (Internal Expense)
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Sub: ¥{liveCostSummary.subTotal.toLocaleString()} · Tax: ¥{liveCostSummary.tax.toLocaleString()} ·{' '}
                            <strong className="text-amber-900">
                              Total: ¥{liveCostSummary.total.toLocaleString()}
                            </strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCostItems((prev) => [
                              ...prev,
                              makeChargeItem('Additional Hauler Cost', 0, 10, truckingCompany),
                            ])
                          }
                          className="px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Cost</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {costItems.map((it, idx) => (
                          <div
                            key={it.id}
                            className="grid grid-cols-12 gap-1.5 items-center bg-slate-50/70 p-2 rounded-lg border border-slate-200"
                          >
                            <div className="col-span-12 sm:col-span-5">
                              <input
                                type="text"
                                value={it.description}
                                onChange={(e) => updateCostItem(idx, 'description', e.target.value)}
                                placeholder="Cost description"
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                              />
                            </div>
                            <div className="col-span-5 sm:col-span-3">
                              <input
                                type="number"
                                min="0"
                                value={it.amountJpy}
                                onChange={(e) => updateCostItem(idx, 'amountJpy', e.target.value)}
                                placeholder="JPY"
                                aria-label={`Cost amount row ${idx + 1}`}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono text-right tabular-nums"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-2">
                              <select
                                value={it.taxRate}
                                onChange={(e) => updateCostItem(idx, 'taxRate', e.target.value)}
                                aria-label={`Cost tax row ${idx + 1}`}
                                className="w-full px-1.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded font-mono"
                              >
                                <option value={0}>0%</option>
                                <option value={10}>10%</option>
                              </select>
                            </div>
                            <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1">
                              <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">
                                ¥{computeChargeLineTotal(it.amountJpy, it.taxRate).toLocaleString()}
                              </span>
                              {costItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCostItems((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="p-1 text-rose-500 hover:text-rose-700"
                                  title="Remove cost line"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 1-Click Hauler Cost Presets */}
                      <div className="flex flex-wrap gap-1 pt-1">
                        {COST_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setCostItems((prev) => [
                                ...prev,
                                makeChargeItem(
                                  preset.description,
                                  0,
                                  preset.taxRate,
                                  truckingCompany,
                                  preset.isExtra
                                ),
                              ])
                            }
                            className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 bg-slate-100 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 rounded transition-colors"
                          >
                            + {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dispatch Remarks
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-2xs"
                >
                  Save Drayage Order
                </button>
                {onCreateInvoiceFromDrayages &&
                  !editingRecord?.linkedInvoiceId &&
                  status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={handleSaveAndInvoice}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-2xs flex items-center justify-center gap-1.5"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Save &amp; Create Customer Invoice</span>
                    </button>
                  )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingRecord(null);
          }}
        >
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 text-center">
            <h3 className="text-base font-bold text-slate-900">Delete Drayage Order?</h3>
            <p className="text-xs text-slate-600 mt-1 mb-5">
              Remove <strong className="font-mono">{deletingRecord.drayageNo}</strong> for{' '}
              {deletingRecord.customerCompany}?
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-0 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDrayage(deletingRecord.id);
                  setDeletingRecord(null);
                }}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-0 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen A4 Printable Drayage Dispatch Slip (Never shows internal Hauler Cost or Margin) */}
      <div style={{ position: 'fixed', left: '-9999px', top: '0', width: '794px' }}>
        {previewSlip && (
          <div
            ref={slipPrintRef}
            className="bg-white p-8 font-sans text-slate-900 border border-slate-300"
            style={{ width: '794px', backgroundColor: '#ffffff' }}
          >
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-sky-700">
                  {company.companyNameEn || 'YOKOHAMA TRADING & LOGISTICS CO., LTD.'}
                </div>
                <h1 className="text-2xl font-black tracking-tight mt-0.5">
                  CONTAINER DRAYAGE DISPATCH ORDER
                </h1>
                <div className="text-xs text-slate-500 mt-0.5">
                  {company.addressEn} · Tel: {company.phone}
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="font-bold text-slate-900 text-sm">{previewSlip.drayageNo}</div>
                <div className="text-slate-500">Order Date: {previewSlip.date}</div>
                <div className="mt-1 font-bold text-sky-800">{previewSlip.status.replace('_', ' ')}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-5 text-xs">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">Booking &amp; Customer</div>
                <div className="font-mono font-bold text-sm mt-1">{previewSlip.bookingNo}</div>
                <div className="font-semibold text-slate-800 mt-0.5">{previewSlip.customerCompany}</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">Trucking Carrier</div>
                <div className="font-bold text-sm mt-1">{previewSlip.truckingCompany}</div>
                <div className="text-slate-600 mt-0.5">Driver: {previewSlip.driverContact || 'TBA'}</div>
              </div>
            </div>

            <table className="w-full text-xs border border-slate-300 border-collapse mb-5">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5 bg-slate-50 font-bold w-1/3 border-r border-slate-200">Container No / Size</td>
                  <td className="p-2.5 font-mono font-bold">{previewSlip.containerNo || 'TBA'} ({previewSlip.containerSize})</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5 bg-slate-50 font-bold border-r border-slate-200">Pickup / Vanning Yard</td>
                  <td className="p-2.5">{previewSlip.pickupLocation} (Date: {previewSlip.pickupDate})</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5 bg-slate-50 font-bold border-r border-slate-200">Delivery Port CY</td>
                  <td className="p-2.5">{previewSlip.deliveryLocation} (Date: {previewSlip.deliveryDate})</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5 bg-slate-50 font-bold border-r border-slate-200">CY Cut Date</td>
                  <td className="p-2.5 font-mono font-bold text-rose-700">{previewSlip.cyCutDate || '-'}</td>
                </tr>
                <tr>
                  <td className="p-2.5 bg-slate-50 font-bold border-r border-slate-200">Instructions / Remarks</td>
                  <td className="p-2.5">{previewSlip.remarks || '-'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
