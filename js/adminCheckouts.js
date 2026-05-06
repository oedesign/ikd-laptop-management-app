import { db } from './firebaseConfig.js';
import { CHECKOUTS, CHECKOUT_STATUS } from './constants.js';
import { requireAdmin } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { adminReturnLaptop } from './returns.js';

let checkouts = [];
const $ = (id) => document.getElementById(id);

function searchMatch(row, text) {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  return [row.laptopName, row.borrowerName, row.borrowerEmail, row.laptopId]
    .some((v) => String(v || '').toLowerCase().includes(q));
}

function filteredRows() {
  const status = $('checkoutStatusFilter').value;
  const search = $('checkoutSearch').value;
  return checkouts
    .filter((r) => (status === 'all' ? true : r.status === status))
    .filter((r) => searchMatch(r, search));
}

function renderTable() {
  const rows = filteredRows();
  $('checkoutsEmpty').style.display = rows.length ? 'none' : 'block';

  $('checkoutsTable').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Borrower</th><th>Email</th><th>Checkout</th><th>Due</th><th>Return</th><th>Duration</th><th>Status</th><th>Action</th></tr></thead><tbody>
  ${rows.map((r) => `<tr class="${r.status === CHECKOUT_STATUS.OVERDUE ? 'row-overdue' : ''}"><td>${r.laptopName || r.laptopId || 'Laptop'}<br /><small>${r.laptopId || '—'}</small></td><td>${r.borrowerName || '—'}</td><td>${r.borrowerEmail || '—'}</td><td>${formatDateTime(r.checkoutTime)}</td><td>${formatDateTime(r.dueTime)}</td><td>${formatDateTime(r.returnTime)}</td><td>${r.durationHours || '—'}h</td><td><span class="badge ${r.status === 'returned' ? 'success' : r.status === 'overdue' ? 'overdue' : 'pending'}">${r.status || 'unknown'}</span></td><td>${[CHECKOUT_STATUS.ACTIVE, CHECKOUT_STATUS.OVERDUE].includes(r.status) ? `<button class="button return-btn" data-id="${r.id}" type="button">Mark Returned</button>` : '-'}</td></tr>`).join('')}
  </tbody></table></div>` : '';
}

async function loadData() {
  $('checkoutsLoading').style.display = 'block';
  const snap = await getDocs(collection(db, CHECKOUTS));
  checkouts = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const aT = (a.checkoutTime?.toDate ? a.checkoutTime.toDate() : new Date(a.checkoutTime)).getTime();
      const bT = (b.checkoutTime?.toDate ? b.checkoutTime.toDate() : new Date(b.checkoutTime)).getTime();
      return bT - aT;
    });
  $('checkoutsLoading').style.display = 'none';
  renderTable();
}

function bindEvents() {
  $('checkoutSearch').addEventListener('input', renderTable);
  $('checkoutStatusFilter').addEventListener('change', renderTable);

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.return-btn');
    if (!btn) return;
    try {
      btn.disabled = true;
      await adminReturnLaptop(btn.dataset.id);
      showPageMessage('Checkout marked returned.', 'success');
      await loadData();
    } catch (error) {
      showPageMessage(error.message, 'error');
      btn.disabled = false;
    }
  });
}

async function initAdminCheckouts() {
  if (!window.location.pathname.endsWith('admin-checkouts.html')) return;
  try {
    await requireAdmin();
    bindEvents();
    await loadData();
  } catch (error) {
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initAdminCheckouts);
