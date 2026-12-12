import React, { useState, useMemo, useEffect } from 'react';
import { Quotation, QuotationStatus } from '../types';
import { QuotationFormModal } from './QuotationFormModal';
import {
  Plus,
  Search,
  Download,
  Eye,
  Edit3,
  Trash2,
  History,
  X,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { exportQuotationsToExcel } from '../utils/excelExport';

interface QuotationManagementProps {
  quotations: Quotation[];
  canExportExcel?: boolean;
  onSaveQuotation: (quotation: Quotation) => void;
  onDeleteQuotation: (id: string) => void;
  onViewQuotation: (quotation: Quotation) => void;
  onDownloadQuotationPdf: (quotation: Quotation) => void;
  isModalRequestedExternally?: boolean;
  externalEditingQuotation?: Quotation | null;
  onClearExternalModal?: () => void;
}

export const QuotationManagement: React.FC<QuotationManagementProps> = ({
  quotations,
  canExportExcel = false,
  onSaveQuotation,
  onDeleteQuotation,
  onViewQuotation,
  onDownloadQuotationPdf,
  isModalRequestedExternally,
  externalEditingQuotation,
  onClearExternalModal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [deletingQuotation, setDeletingQuotation] = useState<Quotation | null>(null);
  const [historyQuotation, setHistoryQuotation] = useState<Quotation | null>(null);

  useEffect(() => {
    if (externalEditingQuotation) {
      setEditingQuotation(externalEditingQuotation);
      setIsFormOpen(true);
    }
  }, [externalEditingQuotation]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (historyQuotation) {
        setHistoryQuotation(null);
      } else if (deletingQuotation) {
        setDeletingQuotation(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [historyQuotation, deletingQuotation]);

  const stats = useMemo(() => {
    const total = quotations.length;
    const active = quotations.filter(
      (q) => q.status === 'DRAFT' || q.status === 'SENT' || q.status === 'ACCEPTED'
    ).length;
    const rejectedOrExpired = quotations.filter(
      (q) => q.status === 'REJECTED' || q.status === 'EXPIRED'
    ).length;
    return { total, active, rejectedOrExpired };
  }, [quotations]);

  const filteredQuotations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return quotations.filter((q) => {
      if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
      if (!term) return true;
      return (
        q.quotationNo.toLowerCase().includes(term) ||
        (q.shippingCompany || '').toLowerCase().includes(term) ||
        (q.portFrom || '').toLowerCase().includes(term) ||
        (q.portTo || '').toLowerCase().includes(term) ||
        (q.vesselVoyage || '').toLowerCase().includes(term) ||
        (q.remarks || '').toLowerCase().includes(term)
      );
    });
  }, [quotations, searchTerm, statusFilter]);

  const effectiveModalOpen =
    isFormOpen || Boolean(isModalRequestedExternally) || Boolean(externalEditingQuotation);

  const handleCloseModal = () => {
    setIsFormOpen(false);
    setEditingQuotation(null);
    if (onClearExternalModal) onClearExternalModal();
  };

  const statusBadge = (status: QuotationStatus) => {
    switch (status) {
      case 'ACCEPTED':
      case 'CONVERTED':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'SENT':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'REJECTED':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'EXPIRED':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Freight Quotation Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Standalone spot-rate quotations ready to share with multiple customers. Completely separate from Bookings, Invoices, and Profit &amp; Loss.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          {canExportExcel && (
            <button
              type="button"
              onClick={() => exportQuotationsToExcel(filteredQuotations)}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Quotations (.xlsx)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingQuotation(null);
              setIsFormOpen(true);
            }}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Quotation</span>
          </button>
        </div>
      </div>

      {/* Standalone Quotation Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-500">
            <span>Total Quotations</span>
            <FileText className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Standalone Rate Sheets</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-emerald-700">
            <span>Active / Draft / Sent</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
            {stats.active}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">Never affects company P&amp;L</div>
        </div>

        <div className="bg-white border border-rose-200 rounded-xl p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase text-rose-700">
            Rejected / Expired
          </div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-rose-700 tabular-nums">
            {stats.rejectedOrExpired}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Archived spot quotes</div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Search & Filters */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search quotation #, shipping line, POL, POD, vessel, or remarks..."
              className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-auto text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-3 py-2.5 sm:py-2 font-semibold text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">DRAFT</option>
              <option value="SENT">SENT</option>
              <option value="ACCEPTED">ACCEPTED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
          </div>
        </div>

        {/* Records Table (Desktop) & Cards (Mobile) */}
        {filteredQuotations.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            No quotations match your filter. Click <strong>New Quotation</strong> to create one.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block md:hidden divide-y divide-slate-200">
              {filteredQuotations.map((q) => (
                <div key={q.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sky-900 text-sm">
                          {q.quotationNo}
                        </span>
                        <span className="text-[11px] text-slate-500">{q.date}</span>
                      </div>
                      {q.updatedByName && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          By: <span className="font-semibold text-slate-700">{q.updatedByName}</span>
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded border shrink-0 ${statusBadge(
                        q.status
                      )}`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900">
                    {q.shippingCompany || 'Multi-Customer Spot Quotation'}
                  </div>
                  <div className="text-xs text-slate-600 font-mono">
                    {q.portFrom || '—'} → {q.portTo || '—'} {q.shipmentMode ? `· ${q.shipmentMode}` : ''}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <div><span className="font-bold text-slate-500">CY OPEN:</span> {q.cyOpenDate || '—'}</div>
                    <div><span className="font-bold text-slate-500">CY CUT:</span> {q.cyCutDate || '—'}</div>
                    <div><span className="font-bold text-slate-500">ETD:</span> {q.etd || '—'}</div>
                    <div><span className="font-bold text-slate-500">ETA:</span> {q.eta || '—'}</div>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                    <span className="text-slate-500 font-semibold">Quoted Rate</span>
                    <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                      ¥{Math.round(q.totalSellingJpy).toLocaleString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onDownloadQuotationPdf(q)}
                      className="min-h-[44px] py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewQuotation(q)}
                      className="min-h-[44px] py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" /> View
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setHistoryQuotation(q)}
                      className="min-h-[40px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1"
                    >
                      <History className="w-3.5 h-3.5" /> History
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuotation(q);
                        setIsFormOpen(true);
                      }}
                      className="min-h-[40px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingQuotation(q)}
                      className="min-h-[40px] py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-3 font-bold">Quotation No</th>
                    <th className="py-3 px-3 font-bold">Route &amp; Shipping Line</th>
                    <th className="py-3 px-3 font-bold">CY Open / Cut · ETD / ETA</th>
                    <th className="py-3 px-3 font-bold">Vessel &amp; Mode</th>
                    <th className="py-3 px-3 font-bold text-right">Quoted Amount</th>
                    <th className="py-3 px-3 font-bold">Status</th>
                    <th className="py-3 px-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredQuotations.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-sky-900">{q.quotationNo}</div>
                        <div className="text-[10px] text-slate-500">
                          {q.date} · Valid: {q.validUntil || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {q.portFrom || '—'} → {q.portTo || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {q.shippingCompany || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[10.5px] text-slate-700 whitespace-nowrap">
                        <div>
                          <span className="font-bold text-emerald-800">CY OPEN:</span> {q.cyOpenDate || '—'}{' '}
                          <span className="text-slate-300">|</span>{' '}
                          <span className="font-bold text-amber-800">CY CUT:</span> {q.cyCutDate || '—'}
                        </div>
                        <div className="mt-0.5">
                          <span className="font-bold text-sky-800">ETD:</span> {q.etd || '—'}{' '}
                          <span className="text-slate-300">|</span>{' '}
                          <span className="font-bold text-indigo-800">ETA:</span> {q.eta || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-700">
                        <div className="font-semibold text-slate-900">{q.vesselVoyage || '—'}</div>
                        <div className="text-[10px] text-slate-500">
                          {q.shipmentMode || `${q.containerCount} x ${q.containerSize || "40' HC"}`}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        ¥{Math.round(q.totalSellingJpy).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border ${statusBadge(
                            q.status
                          )}`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onDownloadQuotationPdf(q)}
                            className="px-2 py-1 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded flex items-center gap-1"
                            title="Download Freight Quotation PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewQuotation(q)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="Preview Freight Quotation"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryQuotation(q)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="View Quotation History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuotation(q);
                              setIsFormOpen(true);
                            }}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                            title="Edit Quotation"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingQuotation(q)}
                            className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded"
                            title="Delete Quotation"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Standalone Quotation Form Modal */}
      <QuotationFormModal
        isOpen={effectiveModalOpen}
        onClose={handleCloseModal}
        onSave={onSaveQuotation}
        initialData={editingQuotation}
      />

      {/* Quotation History Modal */}
      {historyQuotation && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryQuotation(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Quotation History · #{historyQuotation.quotationNo}
                </h3>
                <p className="text-xs text-slate-500">
                  {historyQuotation.portFrom || '—'} → {historyQuotation.portTo || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryQuotation(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 overflow-y-auto text-xs flex-1">
              {(historyQuotation.statusHistory || []).length === 0 ? (
                <div className="text-slate-500 py-4 text-center">No status history entries yet.</div>
              ) : (
                historyQuotation.statusHistory?.map((h) => (
                  <div key={h.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>{h.status}</span>
                      <span className="font-mono text-[11px] text-slate-500">{h.date}</span>
                    </div>
                    {h.note && <div className="text-slate-600 mt-1">{h.note}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingQuotation && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingQuotation(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 bg-rose-50 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Delete Quotation?</h3>
                <p className="text-xs text-slate-500 font-mono">
                  #{deletingQuotation.quotationNo}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Remove quotation <strong>#{deletingQuotation.quotationNo}</strong> permanently?
            </p>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setDeletingQuotation(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteQuotation(deletingQuotation.id);
                  setDeletingQuotation(null);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
