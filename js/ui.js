import { auth } from './firebaseConfig.js';
import { requireStudent } from './routeGuard.js';
import { getAllLaptops } from './laptops.js';
import { createCheckout, getCurrentUserCheckout, getCheckoutTimingStatus, markCheckoutOverdue, updateOverdueCheckouts } from './checkout.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { LAPTOP_STATUS } from './constants.js';

let allLaptops = [];
let selectedLaptop = null;

const firstName = (name = '') => name.trim().split(' ')[0] || 'Student';

function laptopMatchesSearch(laptop, term) {
  const q = term.toLowerCase().trim();
  if (!q) return true;
  return [laptop.name, laptop.laptopId, laptop.brand, laptop.model]
    .some((v) => String(v || '').toLowerCase().includes(q));
}

function openBorrowModal(laptop) {
  selectedLaptop = laptop;
  document.getElementById('borrowLaptopName').textContent = `${laptop.name || 'Laptop'} (${laptop.laptopId || laptop.id})`;
  document.getElementById('borrowModal').classList.add('open');
}

function closeBorrowModal() {
  selectedLaptop = null;
  document.getElementById('borrowModal').classList.remove('open');
}

function cardTemplate(l) {
  const canBorrow = l.status === LAPTOP_STATUS.AVAILABLE;
  return `<article class="card laptop-card">
    <h3>${l.name || 'Unnamed Laptop'}</h3>
    <p><strong>ID:</strong> ${l.laptopId || l.id}</p>
    <p><strong>Brand:</strong> ${l.brand || '—'} | <strong>Model:</strong> ${l.model || '—'}</p>
    <p><strong>Location:</strong> ${l.location || '—'}</p>
    <p><strong>Condition:</strong> ${l.condition || '—'}</p>
    <p><strong>Status:</strong> <span class="badge ${l.status === 'available' ? 'success' : l.status === 'overdue' ? 'overdue' : 'pending'}">${l.status || 'unknown'}</span></p>
    <div class="flex gap-2 mt-4">
      ${canBorrow ? `<button class="button secondary borrow-btn" data-laptop-id="${l.id}" type="button">Borrow</button>` : ''}
      <a class="button" href="laptop-details.html?id=${encodeURIComponent(l.id)}">View Details</a>
    </div>
  </article>`;
}

function attachCardEvents() {
  document.querySelectorAll('.borrow-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const laptop = allLaptops.find((l) => l.id === btn.dataset.laptopId);
      if (laptop) openBorrowModal(laptop);
    });
  });
}

function renderLaptops() {
  const search = document.getElementById('laptopSearch')?.value || '';
  const statusFilter = document.getElementById('statusFilter')?.value || '';
  const grid = document.getElementById('laptopGrid');
  const empty = document.getElementById('laptopEmpty');

  const filtered = allLaptops.filter((l) => laptopMatchesSearch(l, search) && (!statusFilter || l.status === statusFilter));
  grid.innerHTML = filtered.map(cardTemplate).join('');
  empty.style.display = filtered.length ? 'none' : 'block';
  attachCardEvents();
}

async function refreshCurrentCheckout() {
  const currentCheckout = await getCurrentUserCheckout(auth.currentUser?.uid);
  const checkoutEl = document.getElementById('currentCheckout');
  if (currentCheckout) {
    const timing = await getCheckoutTimingStatus(currentCheckout);
    if (timing.isOverdue && currentCheckout.status === 'active') {
      await markCheckoutOverdue(currentCheckout.id);
      await updateOverdueCheckouts();
      return refreshCurrentCheckout();
    }
    const warn = timing.dueSoon ? '<div class="alert error mt-4">Warning: due within 30 minutes.</div>' : '';
    checkoutEl.innerHTML = `<div class="alert info"><strong>Current Borrowed Laptop:</strong> ${currentCheckout.laptopName || currentCheckout.laptopId || 'Laptop'} (${currentCheckout.status}) • Due ${formatDateTime(currentCheckout.dueTime)} • Time remaining: ${timing.label}${warn}<div class="mt-4"><button class="button return-btn" data-checkout-id="${currentCheckout.id}" type="button">Return Laptop</button></div></div>`;
  } else {
    checkoutEl.innerHTML = '<div class="empty-state">You do not have an active borrowing record.</div>';
  }
}

async function loadLaptops() {
  document.getElementById('laptopLoading').style.display = 'block';
  allLaptops = await getAllLaptops();
  document.getElementById('laptopLoading').style.display = 'none';
  renderLaptops();
}

function initBorrowModal() {
  document.getElementById('borrowCancelBtn')?.addEventListener('click', closeBorrowModal);
  document.getElementById('borrowModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'borrowModal') closeBorrowModal();
  });

  document.getElementById('borrowForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('borrowConfirmBtn');
    try {
      if (!selectedLaptop) throw new Error('No laptop selected.');
      btn.disabled = true;
      btn.textContent = 'Borrowing...';
      const duration = Number(document.getElementById('borrowDuration').value);
      const checkout = await createCheckout(selectedLaptop.id, duration);
      showPageMessage(`Success! Due time: ${formatDateTime(checkout.dueTime)}`, 'success');
      closeBorrowModal();
      await refreshCurrentCheckout();
      await loadLaptops();
    } catch (error) {
      showPageMessage(error.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirm Borrow';
    }
  });
}

async function initStudentDashboard() {
  if (!window.location.pathname.endsWith('dashboard.html')) return;
  try {
    const profile = await requireStudent();
    if (!profile) return;
    await updateOverdueCheckouts();

    document.getElementById('welcomeMessage').textContent = `Welcome, ${firstName(profile.fullName)}!`;
    await refreshCurrentCheckout();
    await loadLaptops();

    document.getElementById('laptopSearch')?.addEventListener('input', renderLaptops);
    document.getElementById('statusFilter')?.addEventListener('change', renderLaptops);
    initBorrowModal();

    setInterval(async () => {
      await updateOverdueCheckouts();
      await refreshCurrentCheckout();
      await loadLaptops();
    }, 60000);
  } catch (error) {
    showPageMessage(error.message, 'error');
    const loading = document.getElementById('laptopLoading');
    if (loading) loading.style.display = 'none';
  }
}

document.addEventListener('DOMContentLoaded', initStudentDashboard);
