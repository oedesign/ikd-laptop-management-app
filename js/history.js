import { auth, db } from './firebaseConfig.js';
import { CHECKOUTS } from './constants.js';
import { requireStudent } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { collection, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

let allRecords = [];

function matchesSearch(record, text) {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  return [record.laptopName, record.laptopId].some((v) => String(v || '').toLowerCase().includes(q));
}

function renderTable(records) {
  const wrap = document.getElementById('historyTableWrap');
  const empty = document.getElementById('historyEmpty');
  if (!records.length) {
    wrap.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  wrap.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Checkout</th><th>Due</th><th>Return</th><th>Duration</th><th>Status</th></tr></thead><tbody>
  ${records.map((r) => `<tr><td>${r.laptopName || r.laptopId || 'Laptop'}<br /><small>${r.laptopId || '—'}</small></td><td>${formatDateTime(r.checkoutTime)}</td><td>${formatDateTime(r.dueTime)}</td><td>${formatDateTime(r.returnTime)}</td><td>${r.durationHours || '—'}h</td><td><span class="badge ${r.status === 'returned' ? 'success' : r.status === 'overdue' ? 'overdue' : 'pending'}">${r.status || 'unknown'}</span></td></tr>`).join('')}
  </tbody></table></div>`;
}

function applyFilters() {
  const status = document.getElementById('historyStatusFilter').value;
  const search = document.getElementById('historySearch').value;

  const filtered = allRecords
    .filter((r) => (status === 'all' ? true : r.status === status))
    .filter((r) => matchesSearch(r, search));

  renderTable(filtered);
}

async function loadHistory() {
  const loading = document.getElementById('historyLoading');
  loading.style.display = 'block';

  const q = query(collection(db, CHECKOUTS), where('borrowerId', '==', auth.currentUser.uid));
  const snap = await getDocs(q);
  allRecords = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const aTime = (a.checkoutTime?.toDate ? a.checkoutTime.toDate() : new Date(a.checkoutTime)).getTime();
      const bTime = (b.checkoutTime?.toDate ? b.checkoutTime.toDate() : new Date(b.checkoutTime)).getTime();
      return bTime - aTime;
    });

  loading.style.display = 'none';
  applyFilters();
}

async function initHistoryPage() {
  if (!window.location.pathname.endsWith('history.html')) return;
  try {
    await requireStudent();
    await loadHistory();
    document.getElementById('historySearch').addEventListener('input', applyFilters);
    document.getElementById('historyStatusFilter').addEventListener('change', applyFilters);
  } catch (error) {
    document.getElementById('historyLoading').style.display = 'none';
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initHistoryPage);
