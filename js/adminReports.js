import { db } from './firebaseConfig.js';
import { CHECKOUTS, CHECKOUT_STATUS } from './constants.js';
import { requireAdmin } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

let allCheckouts = [];
const $ = (id) => document.getElementById(id);

function toDate(value) {
  if (!value) return null;
  return value?.toDate ? value.toDate() : new Date(value);
}

function applyDateRange(rows) {
  const from = $('fromDate').value ? new Date(`${$('fromDate').value}T00:00:00`) : null;
  const to = $('toDate').value ? new Date(`${$('toDate').value}T23:59:59`) : null;
  return rows.filter((r) => {
    const dt = toDate(r.checkoutTime);
    if (!dt || Number.isNaN(dt.getTime())) return false;
    if (from && dt < from) return false;
    if (to && dt > to) return false;
    return true;
  });
}

function countBy(rows, status) { return rows.filter((r) => r.status === status).length; }

function renderSummary(rows) {
  const laptopMap = new Map();
  const borrowerMap = new Map();
  rows.forEach((r) => {
    const lKey = r.laptopId || r.laptopName || 'Unknown Laptop';
    laptopMap.set(lKey, (laptopMap.get(lKey) || 0) + 1);

    const bKey = r.borrowerEmail || r.borrowerName || 'Unknown Borrower';
    borrowerMap.set(bKey, (borrowerMap.get(bKey) || 0) + 1);
  });

  const mostLaptop = [...laptopMap.entries()].sort((a, b) => b[1] - a[1])[0];
  const mostBorrower = [...borrowerMap.entries()].sort((a, b) => b[1] - a[1])[0];

  const cards = [
    ['Total checkouts', rows.length],
    ['Returned checkouts', countBy(rows, CHECKOUT_STATUS.RETURNED)],
    ['Active checkouts', countBy(rows, CHECKOUT_STATUS.ACTIVE)],
    ['Overdue checkouts', countBy(rows, CHECKOUT_STATUS.OVERDUE)],
    ['Most borrowed laptop', mostLaptop ? `${mostLaptop[0]} (${mostLaptop[1]})` : '—'],
    ['Most active borrower', mostBorrower ? `${mostBorrower[0]} (${mostBorrower[1]})` : '—']
  ];

  $('reportsSummary').innerHTML = cards.map(([label, value]) => `<article class="card summary-card"><h3>${label}</h3><p class="value">${value}</p></article>`).join('');
}

function tableOrEmpty(el, html, isEmpty, emptyText) {
  el.innerHTML = isEmpty ? `<div class="empty-state">${emptyText}</div>` : html;
}

function renderLaptopUsage(rows) {
  const map = new Map();
  rows.forEach((r) => {
    const key = r.laptopId || r.laptopName || 'Unknown';
    if (!map.has(key)) map.set(key, { laptop: key, total: 0, active: 0, returned: 0, overdue: 0 });
    const obj = map.get(key);
    obj.total += 1;
    if (r.status === CHECKOUT_STATUS.ACTIVE) obj.active += 1;
    if (r.status === CHECKOUT_STATUS.RETURNED) obj.returned += 1;
    if (r.status === CHECKOUT_STATUS.OVERDUE) obj.overdue += 1;
  });
  const list = [...map.values()].sort((a,b)=>b.total-a.total);
  tableOrEmpty(
    $('laptopUsageTable'),
    `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Total</th><th>Active</th><th>Returned</th><th>Overdue</th></tr></thead><tbody>${list.map((r)=>`<tr><td>${r.laptop}</td><td>${r.total}</td><td>${r.active}</td><td>${r.returned}</td><td>${r.overdue}</td></tr>`).join('')}</tbody></table></div>`,
    !list.length,
    'No laptop usage records in selected date range.'
  );
}

function renderUserBorrowing(rows) {
  const map = new Map();
  rows.forEach((r) => {
    const key = r.borrowerEmail || r.borrowerName || 'Unknown';
    if (!map.has(key)) map.set(key, { borrower: key, total: 0, active: 0, returned: 0, overdue: 0 });
    const obj = map.get(key);
    obj.total += 1;
    if (r.status === CHECKOUT_STATUS.ACTIVE) obj.active += 1;
    if (r.status === CHECKOUT_STATUS.RETURNED) obj.returned += 1;
    if (r.status === CHECKOUT_STATUS.OVERDUE) obj.overdue += 1;
  });
  const list = [...map.values()].sort((a,b)=>b.total-a.total);
  tableOrEmpty(
    $('userBorrowingTable'),
    `<div class="table-wrap"><table><thead><tr><th>Borrower</th><th>Total</th><th>Active</th><th>Returned</th><th>Overdue</th></tr></thead><tbody>${list.map((r)=>`<tr><td>${r.borrower}</td><td>${r.total}</td><td>${r.active}</td><td>${r.returned}</td><td>${r.overdue}</td></tr>`).join('')}</tbody></table></div>`,
    !list.length,
    'No user borrowing records in selected date range.'
  );
}

function renderOverdue(rows) {
  const list = rows.filter((r) => r.status === CHECKOUT_STATUS.OVERDUE)
    .sort((a, b) => toDate(b.dueTime) - toDate(a.dueTime));
  tableOrEmpty(
    $('overdueReportTable'),
    `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Borrower</th><th>Checkout</th><th>Due</th><th>Days Late</th></tr></thead><tbody>${list.map((r)=>`<tr class="row-overdue"><td>${r.laptopName || r.laptopId || 'Laptop'}</td><td>${r.borrowerName || r.borrowerEmail || '—'}</td><td>${formatDateTime(r.checkoutTime)}</td><td>${formatDateTime(r.dueTime)}</td><td>${Math.max(0, Math.floor((Date.now() - toDate(r.dueTime).getTime())/86400000))}</td></tr>`).join('')}</tbody></table></div>`,
    !list.length,
    'No overdue checkouts in selected date range.'
  );
}

function renderAll() {
  const filtered = applyDateRange(allCheckouts);
  renderSummary(filtered);
  renderLaptopUsage(filtered);
  renderUserBorrowing(filtered);
  renderOverdue(filtered);
}

async function initReports() {
  if (!window.location.pathname.endsWith('admin-reports.html')) return;
  try {
    await requireAdmin();
    const snap = await getDocs(collection(db, CHECKOUTS));
    allCheckouts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    $('fromDate').addEventListener('change', renderAll);
    $('toDate').addEventListener('change', renderAll);
    $('printReportBtn').addEventListener('click', () => window.print());

    renderAll();
  } catch (error) {
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initReports);
