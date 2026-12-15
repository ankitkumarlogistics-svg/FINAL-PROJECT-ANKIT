import * as XLSX from 'xlsx';
import {
  BookingConfirmation,
  CustomSiRecord,
  DrayageRecord,
  FreightInvoice,
  KycRecord,
  Quotation,
  SalaryRecord,
} from '../types';
import {
  computeCustomerInvoiceFinance,
  computeInvoiceProfitLoss,
  computeOverallProfitLossSummary,
  formatInvoiceAmount,
  formatInvoiceCreatedDateTime,
  getLocalTodayYmd,
  isUsdOnlyInvoice,
} from './interconnection';

export const exportAllRecordsToExcel = (
  bookings: BookingConfirmation[],
  invoices: FreightInvoice[],
  quotations: Quotation[] = []
): void => {
  const wb = XLSX.utils.book_new();

  // 1. Booking Confirmations Sheet
  const bookingsData = bookings.map((b) => ({
    'Booking Number': b.bookingNumber,
    'Shipment No': b.shipmentNo || '',
    'B/L No': b.blNo || '',
    'Status': b.status,
    'Custom By': b.customBy === 'YOKOHAMA_TRADING' ? 'Yokohama Trading' : b.customBy === 'CUSTOMER' ? 'Customer' : 'Not Selected',
    'Date': b.date,
    'Customer Company': b.customerCompany,
    'Forwarder Company': b.forwarderCompany || '',
    'Shipper on B/L': b.shipperCompany,
    'Consignee on B/L': b.consigneeCompany,
    'Notify Party': b.notifyParty,
    'Shipping Line': b.shippingCompany,
    'Vessel': b.vessel,
    'Voyage': b.voyage,
    'CY Cut Open': b.cyCutOpen || b.cyOpenDate || '',
    'Doc CY Cut': b.docCyCut || '',
    'CY Cut Date (Cut-off)': b.cyCutDate,
    'ETD': b.etd,
    'ETA': b.eta,
    'Port of Receipt (POR)': b.por,
    'Port of Loading (POL)': b.pol,
    'Port of Discharge (POD)': b.pod,
    'Port of Delivery (PODY)': b.pody,
    'Cargo Volume & Size': b.cargoVolumeSize,
    'Commodity': b.commodity,
    'B/L Type': b.blType,
    'B/L Description': b.blDescription,
    'Freight Terms': b.freightTerm,
    'B/L Issue Place': b.blIssuePlace,
    'Remarks': b.remarks,
    'Special Instructions / Note': b.note,
    'Created At': b.createdAt,
  }));

  const wsBookings = XLSX.utils.json_to_sheet(bookingsData);
  wsBookings['!cols'] = [
    { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 22 }, { wch: 25 },
    { wch: 22 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 18 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 20 },
    { wch: 22 }, { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 16 },
    { wch: 35 }, { wch: 40 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBookings, 'Booking Confirmations');

  // 2. Standalone Freight Quotations Sheet (No Booking / Invoice linking)
  if (quotations.length > 0) {
    const quotesData = quotations.map((q) => ({
      'Quotation No': q.quotationNo,
      'Status': q.status,
      'Date': q.date,
      'Valid Until': q.validUntil,
      'Shipping Line': q.shippingCompany,
      'Route': `${q.portFrom} -> ${q.portTo}`,
      'Vessel / Voyage': q.vesselVoyage || '',
      'CY Open': q.cyOpenDate || '',
      'CY Cut Date': q.cyCutDate || '',
      'ETD': q.etd || '',
      'ETA': q.eta || '',
      'Equipment / Mode': q.shipmentMode || `${q.containerCount} x ${q.containerSize || "40' HC"}`,
      'Est. Exchange Rate (USD/JPY)': q.exchangeRate,
      'Quoted Amount (JPY)': q.totalSellingJpy,
      'Remarks': q.remarks || '',
    }));
    const wsQuotes = XLSX.utils.json_to_sheet(quotesData);
    XLSX.utils.book_append_sheet(wb, wsQuotes, 'Freight Quotations');
  }

  // 3. Internal Freight Invoice Selling, Actual Cost & Profit/Loss Sheet
  if (invoices.length > 0) {
    const plData = invoices.map((inv) => {
      const pl = computeInvoiceProfitLoss(inv);
      return {
        'Invoice No': inv.invoiceNo,
        'Booking No': inv.bookingNo || '',
        'Shipment No': inv.shipmentNo || '',
        'B/L No': inv.blNo || '',
        'Date': inv.date,
        'Created At': formatInvoiceCreatedDateTime(inv.createdAt) || inv.createdAt,
        'Customer': inv.customerName,
        'Shipping Line': inv.shippingCompany,
        'Route': `${inv.portFrom} -> ${inv.portTo}`,
        'Invoice Currency': pl.currency,
        'Cost Status': pl.hasCostEntered ? 'Entered' : 'Cost Pending',
        'Selling Price': pl.sellingAmount,
        'Actual Cost': pl.hasCostEntered ? pl.actualCostAmount : 0,
        'Net Profit / Loss': pl.hasCostEntered ? pl.netProfitLossAmount : 0,
        'Margin (%)': pl.hasCostEntered ? pl.marginPct : 0,
        'Unplanned / Penalty Entries': pl.extraOrPenaltyCount,
      };
    });
    const wsPl = XLSX.utils.json_to_sheet(plData);
    XLSX.utils.book_append_sheet(wb, wsPl, 'Internal Invoice P&L');
  }

  // 4. Freight Invoices & Customer Payments Sheet
  const invoicesData = invoices.map((inv) => {
    const fin = computeCustomerInvoiceFinance(inv);
    const isUsd = isUsdOnlyInvoice(inv);
    return {
      'Invoice Number': inv.invoiceNo,
      'Payment Status': fin.displayStatus,
      'Invoice Date': inv.date,
      'Payment Due Date': inv.paymentDueDate,
      'Deadline Alert': fin.deadlineInfo.badgeLabel,
      'Customer (M/S)': inv.customerName,
      'Customer Address': inv.customerAddress,
      'Port From': inv.portFrom,
      'Port To': inv.portTo,
      'Shipping Company': inv.shippingCompany,
      'Vessel & Voyage': inv.vesselVoyage,
      'ETD': inv.etd,
      'ETA': inv.eta,
      'B/L No': inv.blNo,
      'Booking No': inv.bookingNo,
      'Shipment No': inv.shipmentNo || '',
      'Shipment Mode': inv.shipmentMode,
      'Containers Count': inv.containerCount,
      'Freight Term': inv.freightTerm,
      'Currency': fin.currency,
      'Exchange Rate (USD/JPY)': isUsd ? 'Blank (USD Invoice)' : inv.exchangeRate,
      'Sub Total': isUsd ? inv.subTotalUsd ?? fin.totalAmount : inv.subTotalJpy,
      'Discount': isUsd ? inv.discountUsd ?? 0 : inv.discountJpy,
      'Grand Total': fin.totalAmount,
      'Amount Received': fin.receivedAmount,
      'Outstanding Balance': fin.outstandingAmount,
      'Excess / Advance Credit': fin.excessAmount,
      'Remarks': inv.remarks,
      'Created At': formatInvoiceCreatedDateTime(inv.createdAt) || inv.createdAt,
    };
  });

  const wsInvoices = XLSX.utils.json_to_sheet(invoicesData);
  wsInvoices['!cols'] = [
    { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 25 },
    { wch: 30 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 22 },
    { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 18 },
    { wch: 16 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 16 }, { wch: 14 },
    { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 35 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsInvoices, 'Freight Invoices');

  // 5. Itemized Invoice Items Sheet
  const itemsData: Array<{
    'Invoice Number': string;
    'Customer': string;
    'Item Type': string;
    'Description': string;
    'Currency': string;
    'Unit Price': number;
    'Quantity': number | string;
    'Tax Rate (%)': number;
    'Total JPY': number;
    'Total USD': number;
  }> = [];

  invoices.forEach((inv) => {
    inv.items.forEach((item) => {
      itemsData.push({
        'Invoice Number': inv.invoiceNo,
        'Customer': inv.customerName,
        'Item Type': item.details,
        'Description': item.description,
        'Currency': item.currency,
        'Unit Price': item.unitPrice,
        'Quantity': item.quantity ?? '',
        'Tax Rate (%)': item.taxRate,
        'Total JPY': item.lineTotalJpy,
        'Total USD': item.lineTotalUsd ?? 0,
      });
    });
  });

  const wsItems = XLSX.utils.json_to_sheet(itemsData);
  wsItems['!cols'] = [
    { wch: 18 }, { wch: 22 }, { wch: 16 }, { wch: 35 }, { wch: 10 },
    { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsItems, 'Invoice Line Items');

  // 6. Overall Financial Summary Sheet
  const pl = computeOverallProfitLossSummary(quotations, invoices);

  const summaryData = [
    { Metric: 'Total Booking Records', Value: bookings.length },
    { Metric: 'Total Standalone Quotations', Value: quotations.length },
    { Metric: 'Total Invoice Records', Value: invoices.length },
    { Metric: 'Invoices With Actual Cost', Value: pl.costEnteredCount },
    { Metric: 'Invoices Missing Actual Cost', Value: pl.missingCostCount },
    { Metric: 'Total Selling Amount (JPY - All Billed)', Value: `¥${pl.totalRevenueJpy.toLocaleString()}` },
    { Metric: 'Costed Shipments Selling (JPY)', Value: `¥${pl.costedRevenueJpy.toLocaleString()}` },
    { Metric: 'Total Actual Cost (JPY)', Value: `¥${pl.totalCostJpy.toLocaleString()}` },
    { Metric: 'Total Profit (JPY)', Value: `¥${pl.totalProfitJpy.toLocaleString()}` },
    { Metric: 'Total Loss (JPY)', Value: `¥${pl.totalLossJpy.toLocaleString()}` },
    { Metric: 'Overall Net Profit / Loss (JPY)', Value: `¥${pl.netProfitLossJpy.toLocaleString()}` },
    { Metric: 'Customer Collected (JPY)', Value: `¥${pl.collectedCustomerJpy.toLocaleString()}` },
    { Metric: 'Pending Customer Payments (JPY)', Value: `¥${pl.pendingCustomerJpy.toLocaleString()}` },
    { Metric: 'Customer Excess / Advance Credit (JPY)', Value: `¥${pl.excessCustomerJpy.toLocaleString()}` },
    ...(pl.usdInvoiceCount > 0
      ? [
          { Metric: 'USD-Only Invoices Count', Value: pl.usdInvoiceCount },
          { Metric: 'Total Selling Amount (USD - All Billed)', Value: formatInvoiceAmount(pl.totalRevenueUsd, 'USD') },
          { Metric: 'Costed Shipments Selling (USD)', Value: formatInvoiceAmount(pl.costedRevenueUsd, 'USD') },
          { Metric: 'Total Actual Cost (USD)', Value: formatInvoiceAmount(pl.totalCostUsd, 'USD') },
          { Metric: 'Overall Net Profit / Loss (USD)', Value: formatInvoiceAmount(pl.netProfitLossUsd, 'USD') },
          { Metric: 'Customer Collected (USD)', Value: formatInvoiceAmount(pl.collectedCustomerUsd, 'USD') },
          { Metric: 'Pending Customer Payments (USD)', Value: formatInvoiceAmount(pl.pendingCustomerUsd, 'USD') },
          { Metric: 'Customer Excess / Advance Credit (USD)', Value: formatInvoiceAmount(pl.excessCustomerUsd, 'USD') },
        ]
      : []),
    { Metric: 'Report Generated At', Value: new Date().toLocaleString() },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryData);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 25 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary Overview');

  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Freight_Logistics_Records_${dateStr}.xlsx`);
};

export const exportQuotationsToExcel = (quotations: Quotation[]): void => {
  const wb = XLSX.utils.book_new();
  const data = quotations.map((q) => ({
    'Quotation No': q.quotationNo,
    'Status': q.status,
    'Date': q.date,
    'Valid Until': q.validUntil,
    'Shipping Line': q.shippingCompany,
    'Vessel & Voy': q.vesselVoyage,
    'Port From (POL)': q.portFrom,
    'Port To (POD)': q.portTo,
    'CY Open': q.cyOpenDate || '',
    'CY Cut Date': q.cyCutDate || '',
    'ETD': q.etd || '',
    'ETA': q.eta || '',
    'Equipment / Mode': q.shipmentMode || `${q.containerCount} x ${q.containerSize || "40' HC"}`,
    'Est. Exchange Rate (USD/JPY)': q.exchangeRate,
    'Quoted Selling Price (JPY)': q.totalSellingJpy,
    'Remarks': q.remarks,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Freight Quotations');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Freight_Quotations_${dateStr}.xlsx`);
};

export const exportBookingsToExcel = (bookings: BookingConfirmation[]): void => {
  const wb = XLSX.utils.book_new();
  const bookingsData = bookings.map((b) => ({
    'Booking Number': b.bookingNumber,
    'Shipment No': b.shipmentNo || '',
    'B/L No': b.blNo || '',
    'Status': b.status,
    'Custom By': b.customBy === 'YOKOHAMA_TRADING' ? 'Yokohama Trading' : b.customBy === 'CUSTOMER' ? 'Customer' : 'Not Selected',
    'Date': b.date,
    'Customer Company': b.customerCompany,
    'Forwarder Company': b.forwarderCompany || '',
    'Shipper on B/L': b.shipperCompany,
    'Consignee on B/L': b.consigneeCompany,
    'Notify Party': b.notifyParty,
    'Shipping Line': b.shippingCompany,
    'Vessel': b.vessel,
    'Voyage': b.voyage,
    'CY Open Date': b.cyOpenDate,
    'CY Cut Date': b.cyCutDate,
    'ETD': b.etd,
    'ETA': b.eta,
    'Port of Receipt': b.por,
    'Port of Loading': b.pol,
    'Port of Discharge': b.pod,
    'Port of Delivery': b.pody,
    'Cargo Volume & Size': b.cargoVolumeSize,
    'Commodity': b.commodity,
    'B/L Type': b.blType,
    'B/L Description': b.blDescription,
    'Freight': b.freightTerm,
    'BL Issue Place': b.blIssuePlace,
    'Remarks': b.remarks,
    'Instructions': b.note,
  }));
  const ws = XLSX.utils.json_to_sheet(bookingsData);
  XLSX.utils.book_append_sheet(wb, ws, 'Bookings');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Bookings_${dateStr}.xlsx`);
};

export const exportInvoicesToExcel = (invoices: FreightInvoice[]): void => {
  const wb = XLSX.utils.book_new();
  const invoicesData = invoices.map((inv) => {
    const fin = computeCustomerInvoiceFinance(inv);
    const isUsd = isUsdOnlyInvoice(inv);
    return {
      'Invoice Number': inv.invoiceNo,
      'Status': fin.displayStatus,
      'Date': inv.date,
      'Created At': formatInvoiceCreatedDateTime(inv.createdAt) || inv.createdAt,
      'Due Date': inv.paymentDueDate,
      'Customer': inv.customerName,
      'Address': inv.customerAddress,
      'Port From': inv.portFrom,
      'Port To': inv.portTo,
      'Shipping Line': inv.shippingCompany,
      'Vessel & Voy': inv.vesselVoyage,
      'ETD': inv.etd,
      'ETA': inv.eta,
      'B/L No': inv.blNo,
      'Booking No': inv.bookingNo,
      'Shipment No': inv.shipmentNo || '',
      'Shipment Mode': inv.shipmentMode,
      'Containers': inv.containerCount,
      'Currency': fin.currency,
      'Exchange Rate': isUsd ? 'Blank (USD Invoice)' : inv.exchangeRate,
      'Grand Total': fin.totalAmount,
      'Amount Received': fin.receivedAmount,
      'Outstanding Balance': fin.outstandingAmount,
      'Excess / Advance Credit': fin.excessAmount,
      'Remarks': inv.remarks,
    };
  });
  const ws = XLSX.utils.json_to_sheet(invoicesData);
  XLSX.utils.book_append_sheet(wb, ws, 'Invoices');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Invoices_${dateStr}.xlsx`);
};

export const exportDedicatedKycRecordsToExcel = (kycRecords: KycRecord[]): void => {
  const wb = XLSX.utils.book_new();
  const kycData = kycRecords.map((k) => ({
    'KYC File No': k.kycNumber,
    'Status': k.status,
    'Date': k.documentDate,
    'Customer Company': k.customerCompany,
    'Value Type (Currency)': k.valueType,
    'Incoterm': k.incoterm,
    'POD (Port of Discharge)': k.pod,
    'FPOD (Final Port of Discharge)': k.fpod,
    'Shipper Name': k.shipper.name,
    'Shipper Address 1': k.shipper.addressLine1,
    'Shipper Address 2': k.shipper.addressLine2,
    'Shipper Tel': k.shipper.tel,
    'Shipper Fax': k.shipper.fax,
    'Shipper Mail ID': k.shipper.email,
    'Shipper Tax ID': k.shipper.taxId,
    'Shipper Remark': k.shipper.remark,
    'Consignee Name': k.consignee.name,
    'Consignee Address 1': k.consignee.addressLine1,
    'Consignee Address 2': k.consignee.addressLine2,
    'Consignee Tel': k.consignee.tel,
    'Consignee Fax': k.consignee.fax,
    'Consignee Mail ID': k.consignee.email,
    'Consignee Tax ID': k.consignee.taxId,
    'Consignee Remark': k.consignee.remark,
    'Notify Party Name': k.notifyParty.name,
    'Notify Address 1': k.notifyParty.addressLine1,
    'Notify Address 2': k.notifyParty.addressLine2,
    'Notify Tel': k.notifyParty.tel,
    'Notify Fax': k.notifyParty.fax,
    'Notify Mail ID': k.notifyParty.email,
    'Notify Tax ID': k.notifyParty.taxId,
    'Notify Remark': k.notifyParty.remark,
    'Has Also Notify': k.hasAlsoNotify ? 'YES' : 'NO',
    'Also Notify Name': k.alsoNotifyParty?.name || '',
    'Also Notify Address 1': k.alsoNotifyParty?.addressLine1 || '',
    'Also Notify Address 2': k.alsoNotifyParty?.addressLine2 || '',
    'Also Notify Tel': k.alsoNotifyParty?.tel || '',
    'Also Notify Fax': k.alsoNotifyParty?.fax || '',
    'Also Notify Mail ID': k.alsoNotifyParty?.email || '',
    'Also Notify Tax ID': k.alsoNotifyParty?.taxId || '',
    'Also Notify Remark': k.alsoNotifyParty?.remark || '',
    'General Remarks': k.remarks,
    'Created At': k.createdAt,
  }));
  const ws = XLSX.utils.json_to_sheet(kycData);
  XLSX.utils.book_append_sheet(wb, ws, 'KYC Registry');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Yokohama_KYC_Registry_${dateStr}.xlsx`);
};

export const exportKycToExcel = (bookings: BookingConfirmation[]): void => {
  const wb = XLSX.utils.book_new();
  const kycData = bookings.map((b) => ({
    'Customer / Account': b.customerCompany,
    'Booking Reference': b.bookingNumber,
    'Shipper on Record': b.shipperCompany,
    'Consignee (Receiver)': b.consigneeCompany,
    'Notify Party': b.notifyParty,
    'Also Notify Party': b.alsoNotifyParty || 'N/A',
    'Value Currency': b.valueType || 'USD',
    'Incoterm': b.incoterm || 'CIF',
    'Commodity': b.commodity,
    'Cargo Volume': b.cargoVolumeSize,
    'Issue Date': b.date,
    'Compliance Status': 'AUTHENTICATED KYC',
    'Remarks': b.remarks,
  }));
  const ws = XLSX.utils.json_to_sheet(kycData);
  ws['!cols'] = [
    { wch: 25 }, { wch: 18 }, { wch: 25 }, { wch: 25 }, { wch: 22 },
    { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 30 }, { wch: 18 },
    { wch: 14 }, { wch: 20 }, { wch: 35 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'KYC Verification Records');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Yokohama_KYC_Verification_${dateStr}.xlsx`);
};

export const exportCustomSiToExcel = (
  rows: Array<{ booking: BookingConfirmation; record: CustomSiRecord }>
): void => {
  const wb = XLSX.utils.book_new();
  const data = rows.map(({ booking, record }) => ({
    'Booking No': booking.bookingNumber,
    'Customer Name': booking.customerCompany,
    'Vessel / Voyage': `${booking.vessel || ''} ${booking.voyage || ''}`.trim(),
    'Route': `${booking.pol || booking.por || ''} -> ${booking.pod || booking.fpod || ''}`,
    'CY Cut Date': booking.cyCutDate || '',
    'ETD': booking.etd || '',
    'DOC Received': record.docReceivedStatus,
    'Custom Status': record.customStatus || '',
    'B/L Status': record.blStatus || '',
    'Google Drive Link': record.googleDriveLink || '',
    'Remarks': record.remarks || '',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Custom & SI');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Yokohama_Custom_SI_${dateStr}.xlsx`);
};

export const exportDrayagesToExcel = (drayages: DrayageRecord[]): void => {
  const wb = XLSX.utils.book_new();
  const data = drayages.map((d) => {
    const cost = d.drayageCostJpy || 0;
    const sell = d.sellingRateJpy || 0;
    const pl = sell - cost;
    const marginPct = sell > 0 ? Math.round((pl / sell) * 1000) / 10 : cost > 0 ? -100 : 0;
    return {
      'Drayage No': d.drayageNo,
      'Date': d.date,
      'Booking No': d.bookingNo,
      'Customer': d.customerCompany,
      'Trucking Company': d.truckingCompany,
      'Container No': d.containerNo,
      'Size': d.containerSize,
      'Pickup Location': d.pickupLocation,
      'Delivery Location (CY)': d.deliveryLocation,
      'Pickup Date': d.pickupDate,
      'Delivery Date': d.deliveryDate,
      'CY Cut Date': d.cyCutDate,
      'Hauler Cost (JPY)': cost,
      'Customer Sell (JPY)': sell,
      'Profit / Loss (JPY)': pl,
      'Margin %': `${marginPct}%`,
      'Linked Invoice No': d.linkedInvoiceNo || '',
      'Status': d.status,
      'Driver Contact': d.driverContact || '',
      'Remarks': d.remarks || '',
    };
  });
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Drayage');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Yokohama_Drayage_${dateStr}.xlsx`);
};

export const exportSalariesToExcel = (salaries: SalaryRecord[]): void => {
  const wb = XLSX.utils.book_new();
  const data = salaries.map((s) => ({
    'Salary Month': s.salaryMonth,
    'Employee Code': s.employeeCode,
    'Employee Name': s.employeeName,
    'Department': s.department,
    'Designation': s.designation,
    'Basic Salary (JPY)': s.basicSalaryJpy,
    'Allowances (JPY)': s.allowancesJpy,
    'Overtime (JPY)': s.overtimeJpy,
    'Deductions (JPY)': s.deductionsJpy,
    'Net Salary (JPY)': s.netSalaryJpy,
    'Payment Method': s.paymentMethod,
    'Payment Date': s.paymentDate || '',
    'Status': s.status,
    'Remarks': s.remarks || '',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Salaries');
  const dateStr = getLocalTodayYmd();
  XLSX.writeFile(wb, `Yokohama_Salaries_${dateStr}.xlsx`);
};
