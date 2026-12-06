import { ActiveTab, AppUser, UserPermissions } from '../types';

export const ADMIN_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewBookings: true,
  viewQuotations: true,
  viewInvoices: true,
  viewCustomerPayments: true,
  viewCustomers: true,
  viewKyc: true,
  viewMasters: true,
  viewProfitLoss: true,
  editInvoiceCosting: true,
  canExportExcel: true,
};

export const DEFAULT_STAFF_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewBookings: true,
  viewQuotations: true,
  viewInvoices: true,
  viewCustomerPayments: true,
  viewCustomers: true,
  viewKyc: true,
  viewMasters: true,
  viewProfitLoss: false,
  editInvoiceCosting: false,
  canExportExcel: false,
};

export function getEffectivePermissions(user?: AppUser | null): UserPermissions {
  if (!user) {
    return {
      viewDashboard: false,
      viewBookings: false,
      viewQuotations: false,
      viewInvoices: false,
      viewCustomerPayments: false,
      viewCustomers: false,
      viewKyc: false,
      viewMasters: false,
      viewProfitLoss: false,
      editInvoiceCosting: false,
      canExportExcel: false,
    };
  }
  if (user.role === 'ADMIN') {
    return { ...ADMIN_PERMISSIONS };
  }
  const p = user.permissions;
  return {
    viewDashboard: p?.viewDashboard ?? DEFAULT_STAFF_PERMISSIONS.viewDashboard,
    viewBookings: p?.viewBookings ?? DEFAULT_STAFF_PERMISSIONS.viewBookings,
    viewQuotations: p?.viewQuotations ?? DEFAULT_STAFF_PERMISSIONS.viewQuotations,
    viewInvoices: p?.viewInvoices ?? DEFAULT_STAFF_PERMISSIONS.viewInvoices,
    viewCustomerPayments: p?.viewCustomerPayments ?? DEFAULT_STAFF_PERMISSIONS.viewCustomerPayments,
    viewCustomers: p?.viewCustomers ?? DEFAULT_STAFF_PERMISSIONS.viewCustomers,
    viewKyc: p?.viewKyc ?? DEFAULT_STAFF_PERMISSIONS.viewKyc,
    viewMasters: p?.viewMasters ?? DEFAULT_STAFF_PERMISSIONS.viewMasters,
    viewProfitLoss: p?.viewProfitLoss ?? DEFAULT_STAFF_PERMISSIONS.viewProfitLoss,
    editInvoiceCosting: p?.editInvoiceCosting ?? DEFAULT_STAFF_PERMISSIONS.editInvoiceCosting,
    // Excel export strictly requires Admin or explicit Admin grant (defaults to false)
    canExportExcel: Boolean(p?.canExportExcel),
  };
}

export function canAccessTab(user: AppUser | null | undefined, tab: ActiveTab): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  const perms = getEffectivePermissions(user);
  switch (tab) {
    case 'dashboard':
      return perms.viewDashboard;
    case 'bookings':
      return perms.viewBookings;
    case 'quotations':
      return perms.viewQuotations;
    case 'invoices':
      return perms.viewInvoices;
    case 'customerPayments':
      return perms.viewCustomerPayments;
    case 'customers':
      return perms.viewCustomers;
    case 'kyc':
      return perms.viewKyc;
    case 'masters':
      return perms.viewMasters;
    case 'admin':
    case 'settings':
      return false;
    default:
      return false;
  }
}

export function getFirstAllowedTab(user: AppUser | null | undefined): ActiveTab {
  if (!user) return 'dashboard';
  if (user.role === 'ADMIN') return 'dashboard';
  const orderedTabs: ActiveTab[] = [
    'dashboard',
    'bookings',
    'quotations',
    'invoices',
    'customerPayments',
    'customers',
    'kyc',
    'masters',
  ];
  for (const tab of orderedTabs) {
    if (canAccessTab(user, tab)) return tab;
  }
  return 'dashboard';
}
