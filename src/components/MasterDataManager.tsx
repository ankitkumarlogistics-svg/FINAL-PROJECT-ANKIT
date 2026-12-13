import React, { useState, useRef, useEffect } from 'react';
import { MasterData } from '../types';
import {
  Database,
  Ship,
  MapPin,
  Car,
  Anchor,
  Palette,
  Plus,
  Trash2,
  Check,
  Search,
  Cloud,
  FileSpreadsheet,
  Download,
  Edit2,
  CheckCircle2,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { downloadElementAsPdf } from '../utils/pdfExport';
import { getLocalTodayYmd } from '../utils/interconnection';
import { readPersistedSubState, writePersistedSubState } from '../utils/tabPersistence';
import { JapaneseSeal } from './JapaneseSeal';

interface MasterDataManagerProps {
  masters: MasterData;
  canExportExcel?: boolean;
  onSaveMasters: (masters: MasterData) => void;
}

type MasterCategory =
  | 'shippingCompanies'
  | 'destinations'
  | 'makeModels'
  | 'finalDestinations'
  | 'portNames'
  | 'vehicleColors';

export const MasterDataManager: React.FC<MasterDataManagerProps> = ({
  masters,
  canExportExcel = false,
  onSaveMasters,
}) => {
  const [activeCategory, setActiveCategory] = useState<MasterCategory>(() =>
    readPersistedSubState(
      'ytl_masters_cat_v1',
      [
        'shippingCompanies',
        'destinations',
        'makeModels',
        'finalDestinations',
        'portNames',
        'vehicleColors',
      ] as const,
      'shippingCompanies'
    )
  );

  useEffect(() => {
    writePersistedSubState('ytl_masters_cat_v1', activeCategory);
  }, [activeCategory]);
  const [newItemValue, setNewItemValue] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Edit / Update State
  const [editingItem, setEditingItem] = useState<{ category: MasterCategory; value: string } | null>(null);
  const [editValue, setEditValue] = useState('');

  // Delete State
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ category: MasterCategory; value: string } | null>(null);

  // Cloud Sync Status State
  const [isSavingToCloud, setIsSavingToCloud] = useState(false);
  const [cloudSyncedNotice, setCloudSyncedNotice] = useState(false);

  // PDF Export State
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const masterCatalogPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!deleteConfirmItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDeleteConfirmItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteConfirmItem]);

  const categories: {
    id: MasterCategory;
    title: string;
    description: string;
    icon: React.ReactNode;
    placeholder: string;
  }[] = [
    {
      id: 'shippingCompanies',
      title: 'Shipping Lines',
      description: 'Ocean carrier lines used in Booking dropdowns (e.g. CMA-CGM, ONE, MAERSK, MSC)',
      icon: <Ship className="w-4 h-4 text-sky-600" />,
      placeholder: 'e.g. HAPAG-LLOYD',
    },
    {
      id: 'portNames',
      title: 'Ports of Loading (POL)',
      description: 'Japan loading ports & Ports of Receipt used in Booking POL/POR dropdowns (e.g. NAGOYA, YOKOHAMA, KOBE)',
      icon: <Anchor className="w-4 h-4 text-amber-600" />,
      placeholder: 'e.g. MOJI, JAPAN',
    },
    {
      id: 'destinations',
      title: 'Ports of Discharge (POD)',
      description: 'Overseas discharge ports used in Booking POD dropdowns (e.g. DUBLIN, KARACHI, MOMBASA)',
      icon: <MapPin className="w-4 h-4 text-emerald-600" />,
      placeholder: 'e.g. DAR ES SALAAM, TANZANIA',
    },
    {
      id: 'finalDestinations',
      title: 'Final Destinations (FPOD)',
      description: 'Final place of delivery / inland destination points used in Booking FPOD dropdowns',
      icon: <MapPin className="w-4 h-4 text-purple-600" />,
      placeholder: 'e.g. KAMPALA (UG via MBA)',
    },
    {
      id: 'makeModels',
      title: 'Make & Models',
      description: 'Vehicle makes, models, and chassis codes (e.g. TOYOTA PRIUS, LAND CRUISER)',
      icon: <Car className="w-4 h-4 text-indigo-600" />,
      placeholder: 'e.g. TOYOTA HARRIER (MXUA80)',
    },
    {
      id: 'vehicleColors',
      title: 'Vehicle Colors',
      description: 'Factory color designations & color codes (e.g. PEARL WHITE 070, BLACK 202)',
      icon: <Palette className="w-4 h-4 text-rose-600" />,
      placeholder: 'e.g. PEARL WHITE (070)',
    },
  ];

  const currentCategoryDef = categories.find((c) => c.id === activeCategory)!;
  const currentItems = masters[activeCategory] || [];

  const showErrorNotice = (msg: string) => {
    setErrorNotice(msg);
    window.setTimeout(() => setErrorNotice(null), 3500);
  };

  // Add Item
  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemValue.trim();
    if (!trimmed) return;

    if (currentItems.includes(trimmed)) {
      showErrorNotice('This entry already exists in the master list.');
      return;
    }

    const updatedList = [...currentItems, trimmed];
    const updatedMasters: MasterData = {
      ...masters,
      [activeCategory]: updatedList,
    };

    onSaveMasters(updatedMasters);
    setNewItemValue('');
    setErrorNotice(null);
    setSuccessNotice(`Added "${trimmed}" to ${currentCategoryDef.title}`);
    window.setTimeout(() => setSuccessNotice(null), 2500);
  };

  // Start Edit
  const handleStartEdit = (item: string) => {
    setEditingItem({ category: activeCategory, value: item });
    setEditValue(item);
    setErrorNotice(null);
  };

  // Save Edit / Update
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const trimmed = editValue.trim();
    if (!trimmed) {
      showErrorNotice('Value cannot be empty.');
      return;
    }

    const currentList = masters[editingItem.category] || [];
    // If name changed and already exists elsewhere in the same list
    if (trimmed !== editingItem.value && currentList.includes(trimmed)) {
      showErrorNotice('Another entry with this name already exists.');
      return;
    }

    const updatedList = currentList.map((i) => (i === editingItem.value ? trimmed : i));
    const updatedMasters: MasterData = {
      ...masters,
      [editingItem.category]: updatedList,
    };

    onSaveMasters(updatedMasters);
    setEditingItem(null);
    setEditValue('');
    setErrorNotice(null);
    setSuccessNotice(`Updated "${editingItem.value}" to "${trimmed}"`);
    window.setTimeout(() => setSuccessNotice(null), 2500);
  };

  // Remove Item
  const handleConfirmDelete = () => {
    if (!deleteConfirmItem) return;
    const currentList = masters[deleteConfirmItem.category] || [];
    const updatedList = currentList.filter((i) => i !== deleteConfirmItem.value);
    const updatedMasters: MasterData = {
      ...masters,
      [deleteConfirmItem.category]: updatedList,
    };
    onSaveMasters(updatedMasters);
    setDeleteConfirmItem(null);
    setSuccessNotice(`Deleted "${deleteConfirmItem.value}" from master list`);
    setTimeout(() => setSuccessNotice(null), 2500);
  };

  // Manual Trigger: Save All to Cloud
  const handleSaveAllToCloud = async () => {
    setIsSavingToCloud(true);
    try {
      await onSaveMasters(masters);
      setCloudSyncedNotice(true);
      setTimeout(() => setCloudSyncedNotice(false), 3500);
    } finally {
      setIsSavingToCloud(false);
    }
  };

  // Export Master Catalog to Excel
  const handleExportExcelCatalog = () => {
    if (!canExportExcel) return;
    const wb = XLSX.utils.book_new();

    categories.forEach((cat) => {
      const items = masters[cat.id] || [];
      const data = items.map((val, idx) => ({
        'No.': idx + 1,
        Category: cat.title,
        Value: val,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(wb, ws, cat.title.slice(0, 31));
    });

    XLSX.writeFile(wb, `Logistics_Master_Catalog_${getLocalTodayYmd()}.xlsx`);
  };

  // Download Master Catalog as PDF
  const handleDownloadPdfCatalog = async () => {
    setIsExportingPdf(true);
    await new Promise((r) => setTimeout(r, 80));
    if (masterCatalogPrintRef.current) {
      await downloadElementAsPdf({
        element: masterCatalogPrintRef.current,
        filename: `Master_Catalog_YokohamaLogistics_${getLocalTodayYmd()}.pdf`,
      });
    }
    setIsExportingPdf(false);
  };

  const filteredItems = currentItems.filter((i) =>
    i.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Executive Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Master Data Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Maintain dropdown master lists for Ports of Loading (POL), Ports of Discharge (POD), Shipping Lines, FPOD, Make &amp; Models, and Colors.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          {canExportExcel && (
            <button
              type="button"
              onClick={handleExportExcelCatalog}
              className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Export full catalog to Excel"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Export Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPdfCatalog}
            disabled={isExportingPdf}
            className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Download complete Master Catalog as PDF"
          >
            {isExportingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
            ) : (
              <Download className="w-4 h-4 text-sky-700" />
            )}
            <span>PDF Catalog</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllToCloud}
            disabled={isSavingToCloud}
            className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-2xs transition-colors whitespace-nowrap shrink-0"
            title="Save and synchronize all master data to Cloud Firestore"
          >
            {isSavingToCloud ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : cloudSyncedNotice ? (
              <CheckCircle2 className="w-4 h-4 text-white" />
            ) : (
              <Cloud className="w-4 h-4" />
            )}
            <span>{cloudSyncedNotice ? 'Cloud Synced' : 'Save to Cloud'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Shipping Lines
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {(masters.shippingCompanies || []).length}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-sky-50 text-sky-700 shrink-0">
            <Ship className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              POL Ports
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-amber-700 tabular-nums">
              {(masters.portNames || []).length}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-amber-50 text-amber-700 shrink-0">
            <Anchor className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              POD Destinations
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-emerald-700 tabular-nums">
              {(masters.destinations || []).length}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              FPOD / Vehicle Masters
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {(masters.finalDestinations || []).length +
                (masters.makeModels || []).length +
                (masters.vehicleColors || []).length}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 text-slate-700 shrink-0">
            <Database className="w-4 h-4" />
          </div>
        </div>
      </div>

      {cloudSyncedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>All master lists have been saved and synchronized to Cloud Firestore.</span>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setActiveCategory(cat.id);
              setSearchTerm('');
              setEditingItem(null);
            }}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === cat.id
                ? 'bg-sky-700 text-white border-sky-700 shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat.icon}
            <span>{cat.title}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] tabular-nums ${
                activeCategory === cat.id ? 'bg-sky-800 text-sky-100' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {(masters[cat.id] || []).length}
            </span>
          </button>
        ))}
      </div>

      {/* Active Category Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-6">
        <div>
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            {currentCategoryDef.icon}
            <span>Manage {currentCategoryDef.title}</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{currentCategoryDef.description}</p>
        </div>

        {/* Add Entry Input */}
        <form onSubmit={handleAddItem} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            value={newItemValue}
            onChange={(e) => setNewItemValue(e.target.value)}
            placeholder={currentCategoryDef.placeholder}
            className="flex-1 px-3.5 py-2.5 text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 font-semibold"
          />
          <button
            type="submit"
            className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Entry</span>
          </button>
        </form>

        {errorNotice && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorNotice}</span>
          </div>
        )}

        {successNotice && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* Search within Category */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Filter ${currentCategoryDef.title.toLowerCase()}...`}
            className="w-full pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {/* Items Grid with Inline Edit, Update, and Delete */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {filteredItems.length === 0 ? (
            <div className="col-span-full py-8 text-center text-slate-400 text-xs">
              No entries found.
            </div>
          ) : (
            filteredItems.map((item) => {
              const isBeingEdited = editingItem?.value === item;
              return (
                <div
                  key={item}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-50 text-xs text-slate-800 transition-colors"
                >
                  {isBeingEdited ? (
                    <form onSubmit={handleSaveEdit} className="flex items-center gap-1.5 w-full">
                      <input
                        type="text"
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 sm:py-1 text-base sm:text-xs bg-white border border-sky-500 rounded focus:outline-none font-semibold text-slate-900"
                      />
                      <button
                        type="submit"
                        className="p-2 sm:p-1 text-emerald-600 hover:bg-emerald-100 rounded"
                        title="Save edit"
                      >
                        <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingItem(null)}
                        className="p-2 sm:p-1 text-slate-400 hover:bg-slate-200 rounded"
                        title="Cancel edit"
                      >
                        <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="font-semibold truncate">{item}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Edit / Update Button */}
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="p-2 sm:p-1 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded transition-colors"
                          title="Edit / Rename entry"
                        >
                          <Edit2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                        {/* Delete Button */}
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmItem({ category: activeCategory, value: item })}
                          className="p-2 sm:p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Delete entry"
                        >
                          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteConfirmItem(null);
          }}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-sm w-full p-5 sm:p-6 space-y-4 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-base font-bold text-slate-900">Delete Master Entry</h4>
            <p className="text-xs text-slate-600">
              Are you sure you want to delete <strong className="text-slate-900">&quot;{deleteConfirmItem.value}&quot;</strong> from{' '}
              {categories.find((c) => c.id === deleteConfirmItem.category)?.title}?
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmItem(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 sm:py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Master Catalog PDF Template (Offscreen) */}
      <div style={{ position: 'fixed', left: '-9999px', top: '0', width: '800px' }}>
        <div
          ref={masterCatalogPrintRef}
          className="bg-white p-8 font-sans text-slate-900 border border-slate-300"
          style={{ width: '800px', backgroundColor: '#ffffff' }}
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-sky-800 pb-5 mb-5">
            <div>
              <div className="text-[11px] font-bold tracking-widest text-sky-800 uppercase">
                YOKOHAMA TRADING & LOGISTICS • SYSTEM MASTER DIRECTORY
              </div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                MASTER LOGISTICS CATALOG
              </h1>
              <div className="text-sm font-semibold text-slate-600 mt-0.5">
                業務基本マスタ台帳 (Carriers, Ports, Models, Colors)
              </div>
            </div>
            <div className="text-right flex flex-col items-end">
              <JapaneseSeal text="台帳証" size="md" />
              <span className="text-[10px] text-slate-500 font-mono mt-1">
                EXPORT DATE: {getLocalTodayYmd()}
              </span>
            </div>
          </div>

          {/* Master Categories Sections */}
          <div className="space-y-6">
            {categories.map((cat) => {
              const list = masters[cat.id] || [];
              return (
                <div key={cat.id} className="border border-slate-300 rounded-lg p-4 bg-slate-50/50">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 mb-3">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      {cat.title} ({list.length} Records)
                    </h3>
                    <span className="text-[10px] text-slate-500">{cat.description}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {list.length === 0 ? (
                      <div className="col-span-3 text-xs text-slate-400 italic">No entries configured</div>
                    ) : (
                      list.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded bg-white border border-slate-200 text-xs font-semibold text-slate-800 truncate"
                        >
                          <span className="text-[10px] text-slate-400 mr-1.5 font-mono">{idx + 1}.</span>
                          {item}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer Notice */}
          <div className="mt-8 pt-4 border-t border-slate-300 flex items-center justify-between text-xs text-slate-500">
            <span>Yokohama Logistics Cloud Database — Verified Master Configuration</span>
            <span className="font-mono">Security: Restricted Administrator Access</span>
          </div>
        </div>
      </div>
    </div>
  );
};
