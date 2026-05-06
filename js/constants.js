export const USERS = 'users';
export const LAPTOPS = 'laptops';
export const CHECKOUTS = 'checkouts';
export const NOTIFICATIONS = 'notifications';
export const ACTIVITY_LOGS = 'activityLogs';

export const USER_STATUS = {
  ACTIVE: 'active',
  PENDING: 'pending',
  SUSPENDED: 'suspended',
  DELETED: 'deleted'
};

export const USER_ROLES = {
  STUDENT: 'student',
  ADMIN: 'admin'
};

export const LAPTOP_STATUS = {
  AVAILABLE: 'available',
  BORROWED: 'borrowed',
  OVERDUE: 'overdue',
  MAINTENANCE: 'maintenance',
  RETIRED: 'retired'
};

export const CHECKOUT_STATUS = {
  ACTIVE: 'active',
  RETURNED: 'returned',
  OVERDUE: 'overdue',
  CANCELLED: 'cancelled'
};
