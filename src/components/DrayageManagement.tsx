import React, { useMemo, useRef, useState } from 'react';
import {
  BookingConfirmation,
  CompanyProfile,
  DrayageRecord,
  DrayageStatus,
  TruckingCompany,
} from '../types';
import { exportDrayagesToExcel } from '../utils/excelExport';
import { downloadElementAsPdf } from '../utils/pdfExport';
import { compareCyCutDatesDesc } from '../utils/interconnection';
import {
  CheckCircle2,
  Container,
  Download,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';

interface DrayageManagementProps {
  drayages: DrayageRecord[];
  bookings: BookingConfirmation[];
  truckingCompanies: TruckingCompany[];
  company: CompanyProfile;
  canExportExcel?: boolean;
  onSaveDrayage: (record: DrayageRecord) => void;
  onDeleteDrayage: (id: string) => void;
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

export const DrayageManagement: React.FC<DrayageManagementProps> = ({
  drayages,
  bookings,
  truckingCompanies,
  company,
  canExportExcel = false,
  onSaveDrayage,
  onDeleteDrayage,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DrayageStatus>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DrayageRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<DrayageRecord | null>(null);
  const [previewSlip, setPreviewSlip] = useState<DrayageRecord | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const slipPrintRef = useRef<HTMLDivElement>(null);

  // Form State
  const [drayageNo, setDrayageNo] = useState('');
  const [date, setDate] = useState('');
  const [linkedBookingId, setLinkedBookingId] = useState('');
  const [bookingNo, setBookingNo] = useState('');
  const [customerCompany, setCustomerCompany] = useState('');
  const [truckingCompany, setTruckingCompany] = useState('');
  const [containerNo, setContainerNo] = useState('');
  const [containerSize, setContainerSize] = useState("40' HC");
  const [pickupLocation, setPickupLocation] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [cyCutDate, setCyCutDate] = useState('');
  const [drayageCostJpy, setDrayageCostJpy] = useState<string>('0');
  const [sellingRateJpy, setSellingRateJpy] = useState<string>('0');
  const [status, setStatus] = useState<DrayageStatus>('SCHEDULED');
  const [driverContact, setDriverContact] = useState('');
  const [remarks, setRemarks] = useState('');

  const stats = useMemo(() => {
    const total = drayages.length;
    const active = drayages.filter(
      (d) => d.status === 'SCHEDULED' || d.status === 'DISPATCHED' || d.status === 'IN_CY'
    ).length;
    const completed = drayages.filter((d) => d.status === 'COMPLETED').length;
    const netMarginJpy = drayages
      .filter((d) => d.status !== 'CANCELLED')
      .reduce((sum, d) => sum + ((d.sellingRateJpy || 0) - (d.drayageCostJpy || 0)), 0);
    return { total, active, completed, netMarginJpy };
  }, [drayages]);

  const filteredDrayages = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return drayages
      .filter((d) => {
        if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
        if (!q) return true;
        return (
          d.drayageNo.toLowerCase().includes(q) ||
          d.bookingNo.toLowerCase().includes(q) ||
          d.customerCompany.toLowerCase().includes(q) ||
          d.truckingCompany.toLowerCase().includes(q) ||
          d.containerNo.toLowerCase().includes(q) ||
          d.pickupLocation.toLowerCase().includes(q) ||
          d.deliveryLocation.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        compareCyCutDatesDesc(a.cyCutDate, b.cyCutDate, a.pickupDate || a.date, b.pickupDate || b.date)
      );
  }, [drayages, searchTerm, statusFilter]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextNum = String(drayages.length + 1).padStart(3, '0');
    setEditingRecord(null);
    setDrayageNo(`DRG-${today.slice(0, 4)}-${nextNum}`);
    setDate(today);
    setLinkedBookingId('');
    setBookingNo('');
    setCustomerCompany('');
    setTruckingCompany(truckingCompanies[0]?.companyNameEn || '');
    setContainerNo('');
    setContainerSize("40' HC");
    setPickupLocation('');
    setDeliveryLocation('');
    setPickupDate(today);
    setDeliveryDate(today);
    setCyCutDate('');
    setDrayageCostJpy('0');
    setSellingRateJpy('0');
    setStatus('SCHEDULED');
    setDriverContact('');
    setRemarks('');
    setIsModalOpen(true);
  };

  const openEditModal = (rec: DrayageRecord) => {
    setEditingRecord(rec);
    setDrayageNo(rec.drayageNo);
    setDate(rec.date);
    setLinkedBookingId(rec.linkedBookingId || '');
    setBookingNo(rec.bookingNo);
    setCustomerCompany(rec.customerCompany);
    setTruckingCompany(rec.truckingCompany);
    setContainerNo(rec.containerNo);
    setContainerSize(rec.containerSize || "40' HC");
    setPickupLocation(rec.pickupLocation);
    setDeliveryLocation(rec.deliveryLocation);
    setPickupDate(rec.pickupDate);
    setDeliveryDate(rec.deliveryDate);
    setCyCutDate(rec.cyCutDate);
    setDrayageCostJpy(String(rec.drayageCostJpy ?? 0));
    setSellingRateJpy(String(rec.sellingRateJpy ?? 0));
    setStatus(rec.status);
    setDriverContact(rec.driverContact || '');
    setRemarks(rec.remarks || '');
    setIsModalOpen(true);
  };

  const handleBookingPick = (bookingId: string) => {
    setLinkedBookingId(bookingId);
    const found = bookings.find((b) => b.id === bookingId);
    if (!found) return;
    setBookingNo(found.bookingNumber);
    setCustomerCompany(found.customerCompany);
    setContainerNo((found.containerNumbers || '').split(',')[0].trim());
    setContainerSize(found.containerSize || "40' HC");
    setCyCutDate(found.cyCutDate || '');
    if (!deliveryLocation && found.pol) {
      setDeliveryLocation(`${found.pol} CY`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const cost = Math.max(0, Math.round(Number(drayageCostJpy) || 0));
    const selling = Math.max(0, Math.round(Number(sellingRateJpy) || 0));

    const record: DrayageRecord = {
      id: editingRecord?.id || `drg-${Date.now()}`,
      drayageNo: drayageNo.trim() || `DRG-${Date.now().toString().slice(-6)}`,
      date: date || now.slice(0, 10),
      linkedBookingId: linkedBookingId || undefined,
      bookingNo: bookingNo.trim(),
      customerCompany: customerCompany.trim(),
      truckingCompany: truckingCompany.trim(),
      containerNo: containerNo.trim().toUpperCase(),
      containerSize: containerSize.trim() || "40' HC",
      pickupLocation: pickupLocation.trim(),
      deliveryLocation: deliveryLocation.trim(),
      pickupDate: pickupDate || date || now.slice(0, 10),
      deliveryDate: deliveryDate || pickupDate || date || now.slice(0, 10),
      cyCutDate: cyCutDate || '',
      drayageCostJpy: cost,
      sellingRateJpy: selling,
      status,
      driverContact: driverContact.trim(),
      remarks: remarks.trim(),
      createdAt: editingRecord?.createdAt || now,
      updatedAt: now,
    };

    onSaveDrayage(record);
    setIsModalOpen(false);
    setEditingRecord(null);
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

  const liveCost = Number(drayageCostJpy) || 0;
  const liveSelling = Number(sellingRateJpy) || 0;
  const liveMargin = liveSelling - liveCost;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Container Drayage &amp; Haulage
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track container chassis pulls, vanning yard pickups, CY gate-in dates, carrier rates, and customer drayage margins.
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
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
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
            <span>Total Dispatches</span>
            <Truck className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Container drayage jobs</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 uppercase tracking-wider">
            <span>Active / In Progress</span>
            <Container className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-amber-800 tabular-nums">
            {stats.active}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">Scheduled, dispatched or CY</div>
        </div>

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

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Net Drayage Margin</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              stats.netMarginJpy >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {stats.netMarginJpy < 0
              ? `-¥${Math.abs(stats.netMarginJpy).toLocaleString()}`
              : `¥${stats.netMarginJpy.toLocaleString()}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Selling minus carrier cost</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Drayage No, Booking No, Customer, Container No, or Hauler..."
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
              {st === 'ALL' ? 'All' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Table & Mobile Cards */}
      {filteredDrayages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Truck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-800">No Drayage Orders Found</div>
          <p className="text-xs text-slate-500 mt-1">
            Create a new drayage dispatch order to track container haulage and CY gate-in.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Drayage No / Date</th>
                  <th className="py-3 px-4 font-semibold">Booking &amp; Customer</th>
                  <th className="py-3 px-4 font-semibold">Container</th>
                  <th className="py-3 px-4 font-semibold">Route &amp; CY Cut</th>
                  <th className="py-3 px-4 font-semibold">Trucking Company</th>
                  <th className="py-3 px-4 font-semibold text-right">Cost / Selling</th>
                  <th className="py-3 px-4 font-semibold text-right">Margin</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDrayages.map((rec) => {
                  const margin = (rec.sellingRateJpy || 0) - (rec.drayageCostJpy || 0);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-bold text-sky-900">{rec.drayageNo}</div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                          {rec.date}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-semibold text-slate-900">
                          {rec.bookingNo || '-'}
                        </div>
                        <div className="text-[11px] text-slate-600 max-w-[170px] truncate mt-0.5">
                          {rec.customerCompany}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-bold text-slate-900">
                          {rec.containerNo || 'TBA'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {rec.containerSize}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-1 text-slate-800 max-w-[200px]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="truncate">
                            {rec.pickupLocation || '-'} &rarr; {rec.deliveryLocation || '-'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          Pickup: {rec.pickupDate || '-'} {rec.cyCutDate ? `· Cut: ${rec.cyCutDate}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-800 max-w-[170px] truncate">
                          {rec.truckingCompany || '-'}
                        </div>
                        {rec.driverContact && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[170px] mt-0.5">
                            {rec.driverContact}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums">
                        <div className="text-slate-600">
                          Cost: ¥{(rec.drayageCostJpy || 0).toLocaleString()}
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          Sell: ¥{(rec.sellingRateJpy || 0).toLocaleString()}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono font-bold tabular-nums">
                        <span className={margin >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {margin < 0
                            ? `-¥${Math.abs(margin).toLocaleString()}`
                            : `+¥${margin.toLocaleString()}`}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top">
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
                            onClick={() => handleDownloadSlipPdf(rec)}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded flex items-center gap-1 whitespace-nowrap"
                            title="Download Drayage Order PDF"
                          >
                            {isExportingPdf && previewSlip?.id === rec.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="p-1.5 text-slate-600 hover:text-sky-800 hover:bg-sky-50 rounded border border-slate-200"
                            title="Edit drayage"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecord(rec)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded border border-slate-200"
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
              const margin = (rec.sellingRateJpy || 0) - (rec.drayageCostJpy || 0);
              return (
                <div key={rec.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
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

                  <div className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-1.5">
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
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums pt-1.5 border-t border-slate-200">
                      <span>Cost: ¥{(rec.drayageCostJpy || 0).toLocaleString()}</span>
                      <span>Sell: ¥{(rec.sellingRateJpy || 0).toLocaleString()}</span>
                      <span className={margin >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                        {margin < 0 ? `-¥${Math.abs(margin).toLocaleString()}` : `+¥${margin.toLocaleString()}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDownloadSlipPdf(rec)}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5"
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

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl my-0 sm:my-auto max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Truck className="w-4 h-4 text-sky-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {editingRecord ? `Edit Drayage Order (${editingRecord.drayageNo})` : 'New Container Drayage Order'}
                </h3>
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

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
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

              <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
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
                      value={customerCompany}
                      onChange={(e) => setCustomerCompany(e.target.value)}
                      className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg"
                    />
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Hauler Cost (JPY)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={drayageCostJpy}
                    onChange={(e) => setDrayageCostJpy(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Customer Selling (JPY)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={sellingRateJpy}
                    onChange={(e) => setSellingRateJpy(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Net Margin (JPY)
                  </label>
                  <div
                    className={`px-3 py-2.5 sm:py-2 text-xs rounded-lg border font-mono font-bold tabular-nums ${
                      liveMargin >= 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    {liveMargin < 0
                      ? `-¥${Math.abs(liveMargin).toLocaleString()}`
                      : `+¥${liveMargin.toLocaleString()}`}
                  </div>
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

      {/* Offscreen A4 Printable Drayage Dispatch Slip */}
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
