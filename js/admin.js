import { db } from './firebaseConfig.js';
import { CHECKOUTS, CHECKOUT_STATUS, LAPTOPS, LAPTOP_STATUS, USERS, USER_STATUS } from './constants.js';
import { requireAdmin } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { updateOverdueCheckouts } from './checkout.js';
import { getRecentActivityLogs } from './activityLogs.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

async function fetchAll() {
  const [laptopsSnap, usersSnap, checkoutsSnap] = await Promise.all([
    getDocs(collection(db, LAPTOPS)),
    getDocs(collection(db, USERS)),
    getDocs(collection(db, CHECKOUTS))
  ]);

  return {
    laptops: laptopsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    users: usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    checkouts: checkoutsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  };
}

function countBy(arr, key, value) { return arr.filter((r) => r[key] === value).length; }

function renderSummary(data) {
  const { laptops, users, checkouts } = data;
  const items = [
    ['Total laptops', laptops.length],
    ['Available laptops', countBy(laptops, 'status', LAPTOP_STATUS.AVAILABLE)],
    ['Borrowed laptops', countBy(laptops, 'status', LAPTOP_STATUS.BORROWED)],
    ['Overdue laptops', countBy(laptops, 'status', LAPTOP_STATUS.OVERDUE)],
    ['Maintenance laptops', countBy(laptops, 'status', LAPTOP_STATUS.MAINTENANCE)],
    ['Total users', users.length],
    ['Active users', countBy(users, 'status', USER_STATUS.ACTIVE)],
    ['Suspended users', countBy(users, 'status', USER_STATUS.SUSPENDED)],
    ['Active checkouts', checkouts.filter((c) => [CHECKOUT_STATUS.ACTIVE, CHECKOUT_STATUS.OVERDUE].includes(c.status)).length]
  ];

  document.getElementById('adminSummary').innerHTML = items
    .map(([label, value]) => `<article class="card summary-card"><h3>${label}</h3><p class="value">${value}</p></article>`)
    .join('');
}

function renderRecentCheckouts(checkouts) {
  const sorted = [...checkouts].sort((a, b) => {
    const aT = (a.checkoutTime?.toDate ? a.checkoutTime.toDate() : new Date(a.checkoutTime)).getTime();
    const bT = (b.checkoutTime?.toDate ? b.checkoutTime.toDate() : new Date(b.checkoutTime)).getTime();
    return bT - aT;
  }).slice(0, 8);

  const el = document.getElementById('recentCheckouts');
  if (!sorted.length) {
    el.innerHTML = '<div class="empty-state">No recent checkout activity.</div>';
    return;
  }

  el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Borrower</th><th>Laptop</th><th>Status</th><th>Checkout Time</th><th>Due Time</th></tr></thead><tbody>
  ${sorted.map((c) => `<tr><td>${c.borrowerName || c.borrowerEmail || '—'}</td><td>${c.laptopName || c.laptopId || 'Laptop'}</td><td>${c.status}</td><td>${formatDateTime(c.checkoutTime)}</td><td>${formatDateTime(c.dueTime)}</td></tr>`).join('')}
  </tbody></table></div>`;
}



async function renderRecentLogs() {
  const logs = await getRecentActivityLogs(10);
  const el = document.getElementById('recentActivityLogs');
  if (!logs.length) {
    el.innerHTML = '<div class="empty-state">No recent activity logs yet.</div>';
    return;
  }
  el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Message</th><th>Time</th></tr></thead><tbody>
  ${logs.map((l) => `<tr><td>${l.action}</td><td>${l.actorName || l.actorId || 'System'}</td><td>${l.targetType || '—'} ${l.targetId || ''}</td><td>${l.message || '—'}</td><td>${formatDateTime(l.createdAt)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function renderOverdueLaptops(laptops) {
  const overdue = laptops.filter((l) => l.status === LAPTOP_STATUS.OVERDUE);
  const el = document.getElementById('overdueLaptops');
  if (!overdue.length) {
    el.innerHTML = '<div class="empty-state">No overdue laptops right now.</div>';
    return;
  }

  el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Borrower</th><th>Due Time</th><th>Location</th></tr></thead><tbody>
  ${overdue.map((l) => `<tr><td>${l.name || l.laptopId || 'Laptop'}</td><td>${l.borrowerName || l.borrowerEmail || '—'}</td><td>${formatDateTime(l.dueTime)}</td><td>${l.location || '—'}</td></tr>`).join('')}
  </tbody></table></div>`;
}

async function loadDashboard() {
  const data = await fetchAll();
  renderSummary(data);
  renderRecentCheckouts(data.checkouts);
  renderOverdueLaptops(data.laptops);
  await renderRecentLogs();
}

async function initAdminDashboard() {
  if (!window.location.pathname.endsWith('admin.html')) return;
  try {
    await requireAdmin();
    await loadDashboard();

    document.getElementById('refreshOverdueBtn').addEventListener('click', async () => {
      try {
        const updatedCount = await updateOverdueCheckouts();
        showPageMessage(`Overdue refresh complete. Updated ${updatedCount} checkout(s).`, 'success');
        await loadDashboard();
      } catch (error) {
        showPageMessage(error.message, 'error');
      }
    });

    setInterval(async () => {
      await updateOverdueCheckouts();
      await loadDashboard();
    }, 60000);
  } catch (error) {
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initAdminDashboard);
