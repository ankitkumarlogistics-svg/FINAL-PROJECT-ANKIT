import React, { useMemo, useRef, useState } from 'react';
import {
  AppUser,
  CompanyProfile,
  SalaryRecord,
  SalaryStatus,
} from '../types';
import { exportSalariesToExcel } from '../utils/excelExport';
import { downloadElementAsPdf } from '../utils/pdfExport';
import { getLocalTodayYmd } from '../utils/interconnection';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface SalaryManagementProps {
  salaries: SalaryRecord[];
  users: AppUser[];
  company: CompanyProfile;
  canExportExcel?: boolean;
  onSaveSalary: (record: SalaryRecord) => void;
  onDeleteSalary: (id: string) => void;
}

export const SalaryManagement: React.FC<SalaryManagementProps> = ({
  salaries,
  users,
  company,
  canExportExcel = false,
  onSaveSalary,
  onDeleteSalary,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SalaryStatus>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSalary, setEditingSalary] = useState<SalaryRecord | null>(null);
  const [deletingSalary, setDeletingSalary] = useState<SalaryRecord | null>(null);
  const [slipRecord, setSlipRecord] = useState<SalaryRecord | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const slipPrintRef = useRef<HTMLDivElement>(null);

  // Form fields
  const [salaryMonth, setSalaryMonth] = useState(() => getLocalTodayYmd().slice(0, 7));
  const [employeeName, setEmployeeName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [basicSalaryJpy, setBasicSalaryJpy] = useState<string>('0');
  const [allowancesJpy, setAllowancesJpy] = useState<string>('0');
  const [overtimeJpy, setOvertimeJpy] = useState<string>('0');
  const [deductionsJpy, setDeductionsJpy] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer (SMBC)');
  const [paymentDate, setPaymentDate] = useState('');
  const [status, setStatus] = useState<SalaryStatus>('PENDING');
  const [remarks, setRemarks] = useState('');

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    salaries.forEach((s) => {
      if (s.salaryMonth) set.add(s.salaryMonth);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [salaries]);

  const filteredSalaries = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return salaries.filter((s) => {
      if (monthFilter !== 'ALL' && s.salaryMonth !== monthFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.employeeName.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q)
      );
    });
  }, [salaries, searchTerm, monthFilter, statusFilter]);

  const stats = useMemo(() => {
    const scoped = monthFilter === 'ALL'
      ? salaries
      : salaries.filter((s) => s.salaryMonth === monthFilter);
    const totalNet = scoped.reduce((sum, s) => sum + (s.netSalaryJpy || 0), 0);
    const paidOut = scoped
      .filter((s) => s.status === 'PAID')
      .reduce((sum, s) => sum + (s.netSalaryJpy || 0), 0);
    const pendingAmt = scoped
      .filter((s) => s.status !== 'PAID')
      .reduce((sum, s) => sum + (s.netSalaryJpy || 0), 0);
    return {
      count: scoped.length,
      totalNet,
      paidOut,
      pendingAmt,
    };
  }, [salaries, monthFilter]);

  const liveNetSalary = useMemo(() => {
    const basic = Number(basicSalaryJpy) || 0;
    const allow = Number(allowancesJpy) || 0;
    const ot = Number(overtimeJpy) || 0;
    const ded = Number(deductionsJpy) || 0;
    return Math.max(0, Math.round(basic + allow + ot - ded));
  }, [basicSalaryJpy, allowancesJpy, overtimeJpy, deductionsJpy]);

  const openCreateModal = () => {
    const currentMonth = getLocalTodayYmd().slice(0, 7);
    const nextCode = `EMP-${String(salaries.length + 1).padStart(3, '0')}`;
    setEditingSalary(null);
    setSalaryMonth(monthFilter !== 'ALL' ? monthFilter : currentMonth);
    setEmployeeName('');
    setEmployeeCode(nextCode);
    setDepartment('Operations');
    setDesignation('Logistics Coordinator');
    setBasicSalaryJpy('250000');
    setAllowancesJpy('20000');
    setOvertimeJpy('0');
    setDeductionsJpy('0');
    setPaymentMethod('Bank Transfer (SMBC)');
    setPaymentDate('');
    setStatus('PENDING');
    setRemarks('');
    setIsModalOpen(true);
  };

  const openEditModal = (rec: SalaryRecord) => {
    setEditingSalary(rec);
    setSalaryMonth(rec.salaryMonth);
    setEmployeeName(rec.employeeName);
    setEmployeeCode(rec.employeeCode);
    setDepartment(rec.department);
    setDesignation(rec.designation);
    setBasicSalaryJpy(String(rec.basicSalaryJpy ?? 0));
    setAllowancesJpy(String(rec.allowancesJpy ?? 0));
    setOvertimeJpy(String(rec.overtimeJpy ?? 0));
    setDeductionsJpy(String(rec.deductionsJpy ?? 0));
    setPaymentMethod(rec.paymentMethod || 'Bank Transfer (SMBC)');
    setPaymentDate(rec.paymentDate || '');
    setStatus(rec.status);
    setRemarks(rec.remarks || '');
    setIsModalOpen(true);
  };

  const handleStaffPrefill = (userId: string) => {
    const u = users.find((usr) => usr.id === userId);
    if (!u) return;
    setEmployeeName(u.name);
    setDepartment(u.department || 'Operations');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const basic = Math.max(0, Math.round(Number(basicSalaryJpy) || 0));
    const allowances = Math.max(0, Math.round(Number(allowancesJpy) || 0));
    const overtime = Math.max(0, Math.round(Number(overtimeJpy) || 0));
    const deductions = Math.max(0, Math.round(Number(deductionsJpy) || 0));
    const netSalaryJpy = Math.max(0, basic + allowances + overtime - deductions);

    const record: SalaryRecord = {
      id: editingSalary?.id || `sal-${Date.now()}`,
      salaryMonth: salaryMonth || getLocalTodayYmd().slice(0, 7),
      employeeName: employeeName.trim(),
      employeeCode: employeeCode.trim().toUpperCase(),
      department: department.trim() || 'Operations',
      designation: designation.trim() || 'Staff',
      basicSalaryJpy: basic,
      allowancesJpy: allowances,
      overtimeJpy: overtime,
      deductionsJpy: deductions,
      netSalaryJpy,
      paymentMethod: paymentMethod.trim() || 'Bank Transfer',
      paymentDate: status === 'PAID' ? paymentDate || getLocalTodayYmd() : paymentDate,
      status,
      remarks: remarks.trim(),
      createdAt: editingSalary?.createdAt || now,
      updatedAt: now,
    };

    onSaveSalary(record);
    setIsModalOpen(false);
    setEditingSalary(null);
  };

  const handleQuickMarkPaid = (rec: SalaryRecord) => {
    const markPaid = rec.status !== 'PAID';
    onSaveSalary({
      ...rec,
      status: markPaid ? 'PAID' : 'PENDING',
      paymentDate: markPaid ? rec.paymentDate || getLocalTodayYmd() : '',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDownloadPayslipPdf = async (rec: SalaryRecord) => {
    setSlipRecord(rec);
    setIsExportingPdf(true);
    await new Promise((r) => setTimeout(r, 80));
    if (slipPrintRef.current) {
      await downloadElementAsPdf({
        element: slipPrintRef.current,
        filename: `Salary_Slip_${rec.employeeCode}_${rec.salaryMonth}.pdf`,
      });
    }
    setIsExportingPdf(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Staff Salary &amp; Monthly Payroll
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage monthly employee salaries, overtime, allowances, deductions, payment settlement status, and printable A4 payslips.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          {canExportExcel && (
            <button
              type="button"
              onClick={() => exportSalariesToExcel(filteredSalaries)}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Export Payroll (.xlsx)</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Salary Entry</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Payroll Entries</span>
            <Users className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.count}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {monthFilter === 'ALL' ? 'All months' : `Month ${monthFilter}`}
          </div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">
            <span>Paid Out</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-emerald-800 tabular-nums">
            ¥{stats.paidOut.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Disbursed salaries</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 uppercase tracking-wider">
            <span>Pending Payroll</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-amber-800 tabular-nums">
            ¥{stats.pendingAmt.toLocaleString()}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">Awaiting payout</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Total Net Payroll</span>
            <Banknote className="w-4 h-4 text-sky-700" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            ¥{stats.totalNet.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Net payable total</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by employee name, code, department, or designation..."
            className="w-full pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 sm:py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full sm:w-auto text-base sm:text-xs font-semibold text-slate-800 bg-transparent focus:outline-none"
            >
              <option value="ALL">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
            {(['ALL', 'PENDING', 'PAID'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-sky-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table & Mobile Cards */}
      {filteredSalaries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Banknote className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-800">No Salary Records Found</div>
          <p className="text-xs text-slate-500 mt-1">
            Add a monthly staff salary record to calculate net payroll and generate payslips.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-bold">Month</th>
                  <th className="py-3 px-4 font-bold">Employee</th>
                  <th className="py-3 px-4 font-bold">Department &amp; Role</th>
                  <th className="py-3 px-4 font-bold text-right">Basic</th>
                  <th className="py-3 px-4 font-bold text-right">Allow. + OT</th>
                  <th className="py-3 px-4 font-bold text-right">Deductions</th>
                  <th className="py-3 px-4 font-bold text-right">Net Salary</th>
                  <th className="py-3 px-4 font-bold">Status &amp; Date</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSalaries.map((rec) => {
                  const extraPay = (rec.allowancesJpy || 0) + (rec.overtimeJpy || 0);
                  const isPaid = rec.status === 'PAID';
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top font-mono font-bold text-slate-800 tabular-nums">
                        {rec.salaryMonth}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900">{rec.employeeName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{rec.employeeCode}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-800">{rec.department}</div>
                        <div className="text-[11px] text-slate-500">{rec.designation}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-slate-800">
                        ¥{(rec.basicSalaryJpy || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-emerald-700">
                        +¥{extraPay.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-rose-700">
                        -¥{(rec.deductionsJpy || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono font-bold tabular-nums text-slate-900">
                        ¥{(rec.netSalaryJpy || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => handleQuickMarkPaid(rec)}
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded border transition-colors ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          }`}
                          title="Click to toggle Paid / Pending"
                        >
                          {rec.status}
                        </button>
                        <div className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
                          {rec.paymentDate ? `Paid: ${rec.paymentDate}` : rec.paymentMethod}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleDownloadPayslipPdf(rec)}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded flex items-center gap-1 whitespace-nowrap"
                            title="Download Salary Slip PDF"
                          >
                            {isExportingPdf && slipRecord?.id === rec.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>Slip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="p-1.5 text-slate-600 hover:text-sky-800 hover:bg-sky-50 rounded border border-slate-200"
                            title="Edit salary"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSalary(rec)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded border border-slate-200"
                            title="Delete salary"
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
            {filteredSalaries.map((rec) => {
              const isPaid = rec.status === 'PAID';
              const extraPay = (rec.allowancesJpy || 0) + (rec.overtimeJpy || 0);
              return (
                <div key={rec.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{rec.employeeName}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono">{rec.employeeCode}</span> · {rec.department} · {rec.salaryMonth}
                      </div>
                      {rec.updatedByName && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          By: <span className="font-semibold text-slate-700">{rec.updatedByName}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickMarkPaid(rec)}
                      className={`min-h-[34px] px-2.5 py-1 text-[11px] font-bold rounded border shrink-0 ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {rec.status}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-[10px] font-sans uppercase text-slate-500 block">Basic</span>
                      <span className="font-semibold text-slate-800">¥{(rec.basicSalaryJpy || 0).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans uppercase text-slate-500 block">Allow. + OT</span>
                      <span className="font-semibold text-emerald-700">+¥{extraPay.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans uppercase text-slate-500 block">Deductions</span>
                      <span className="font-semibold text-rose-700">-¥{(rec.deductionsJpy || 0).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans uppercase text-slate-500 block">Net Salary</span>
                      <span className="font-bold text-slate-900">¥{(rec.netSalaryJpy || 0).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {rec.paymentDate ? `Paid Date: ${rec.paymentDate}` : rec.paymentMethod}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPayslipPdf(rec)}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg flex items-center justify-center gap-1.5"
                    >
                      {isExportingPdf && slipRecord?.id === rec.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>Payslip PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(rec)}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingSalary(rec)}
                      className="min-h-[44px] min-w-[44px] p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg flex items-center justify-center"
                      aria-label="Delete salary record"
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
            className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl sm:my-auto overflow-hidden max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingSalary ? `Edit Salary — ${editingSalary.employeeName}` : 'New Staff Salary Entry'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payroll Month *
                  </label>
                  <input
                    type="month"
                    required
                    value={salaryMonth}
                    onChange={(e) => setSalaryMonth(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quick Pick Team Account (Optional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => handleStaffPrefill(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">-- Fill from Team Roster --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.userId})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Employee Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={employeeName}
                    onChange={(e) => setEmployeeName(e.target.value)}
                    placeholder="e.g. Kenji Sato"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Employee Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="e.g. EMP-001"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Export Operations"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Designation / Position
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Documentation Officer"
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Basic (JPY)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={basicSalaryJpy}
                      onChange={(e) => setBasicSalaryJpy(e.target.value)}
                      className="w-full px-2.5 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Allowances (JPY)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={allowancesJpy}
                      onChange={(e) => setAllowancesJpy(e.target.value)}
                      className="w-full px-2.5 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Overtime (JPY)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={overtimeJpy}
                      onChange={(e) => setOvertimeJpy(e.target.value)}
                      className="w-full px-2.5 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-rose-700 mb-1">
                      Deductions (JPY)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={deductionsJpy}
                      onChange={(e) => setDeductionsJpy(e.target.value)}
                      className="w-full px-2.5 py-2.5 sm:py-2 text-base sm:text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-xs font-bold text-slate-700">Net Payable Salary</span>
                  <span className="text-base font-extrabold font-mono text-sky-900 tabular-nums">
                    ¥{liveNetSalary.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as SalaryStatus)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-bold"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 sm:bg-transparent hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-2xs"
                >
                  Save Salary Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingSalary && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingSalary(null);
          }}
        >
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 w-full max-w-sm p-5 sm:p-6 text-center">
            <h3 className="text-base font-bold text-slate-900">Delete Salary Record?</h3>
            <p className="text-xs text-slate-600 mt-1 mb-5">
              Delete {deletingSalary.salaryMonth} salary entry for{' '}
              <strong>{deletingSalary.employeeName}</strong>?
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setDeletingSalary(null)}
                className="flex-1 min-h-[44px] sm:min-h-0 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSalary(deletingSalary.id);
                  setDeletingSalary(null);
                }}
                className="flex-1 min-h-[44px] sm:min-h-0 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen A4 Printable Salary Payslip */}
      <div style={{ position: 'fixed', left: '-9999px', top: '0', width: '794px' }}>
        {slipRecord && (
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
                  MONTHLY SALARY PAYSLIP
                </h1>
                <div className="text-xs text-slate-500 mt-0.5">{company.addressEn}</div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="font-bold text-slate-900 text-sm">Month: {slipRecord.salaryMonth}</div>
                <div className="text-slate-600 mt-0.5">Code: {slipRecord.employeeCode}</div>
                <div className="mt-1 font-bold text-sky-800">{slipRecord.status}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-5 text-xs">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">Employee</div>
                <div className="font-bold text-sm mt-1">{slipRecord.employeeName}</div>
                <div className="text-slate-600 mt-0.5">
                  {slipRecord.department} · {slipRecord.designation}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">Settlement</div>
                <div className="font-semibold mt-1">{slipRecord.paymentMethod}</div>
                <div className="text-slate-600 mt-0.5 font-mono">
                  Payment Date: {slipRecord.paymentDate || 'Pending'}
                </div>
              </div>
            </div>

            <table className="w-full text-xs border border-slate-300 border-collapse mb-5">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300">
                  <th className="p-2.5 text-left font-bold">Earnings &amp; Deductions</th>
                  <th className="p-2.5 text-right font-bold">Amount (JPY)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Basic Salary</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">
                    ¥{(slipRecord.basicSalaryJpy || 0).toLocaleString()}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Allowances</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-emerald-700">
                    +¥{(slipRecord.allowancesJpy || 0).toLocaleString()}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Overtime Pay</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-emerald-700">
                    +¥{(slipRecord.overtimeJpy || 0).toLocaleString()}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Tax / Social Deductions</td>
                  <td className="p-2.5 text-right font-mono tabular-nums text-rose-700">
                    -¥{(slipRecord.deductionsJpy || 0).toLocaleString()}
                  </td>
                </tr>
                <tr className="bg-sky-50 font-bold">
                  <td className="p-3 text-sm">NET SALARY PAYABLE</td>
                  <td className="p-3 text-right font-mono text-base tabular-nums text-sky-900">
                    ¥{(slipRecord.netSalaryJpy || 0).toLocaleString()}
                  </td>
                </tr>
              </tbody>
            </table>

            {slipRecord.remarks && (
              <div className="text-xs text-slate-600 border border-slate-200 rounded p-3">
                <strong>Remarks:</strong> {slipRecord.remarks}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
