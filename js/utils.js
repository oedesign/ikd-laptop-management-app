export function formatDateTime(timestamp) {
  if (!timestamp) return '—';
  const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit'
  }).format(date);
}

export function calculateDueTime(hours) {
  const due = new Date();
  due.setHours(due.getHours() + Number(hours || 0));
  return due;
}

export function isOverdue(dueTime) {
  if (!dueTime) return false;
  const date = dueTime?.toDate ? dueTime.toDate() : new Date(dueTime);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() < Date.now();
}

export function generateLaptopId() {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString().slice(-5);
  return `LT-${stamp}-${rand}`;
}

export function getQueryParam(name, fallback = '') {
  const value = new URLSearchParams(window.location.search).get(name);
  return value ?? fallback;
}

export function showPageMessage(message, type = 'info', targetId = 'pageMessage') {
  const el = document.getElementById(targetId);
  if (!el) return;
  el.textContent = message || '';
  el.className = `alert ${type}`;
}
