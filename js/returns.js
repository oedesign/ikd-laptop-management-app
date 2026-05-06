import { auth, db } from './firebaseConfig.js';
import { CHECKOUTS, CHECKOUT_STATUS, LAPTOPS, LAPTOP_STATUS, USER_ROLES } from './constants.js';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getLoggedInUserProfile, requireAdmin, requireAuth } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { sendReturnConfirmation } from './email.js';
import { logActivity } from './activityLogs.js';

function normalizeError(error, context) { throw new Error(`${context}: ${error?.message || 'Unknown error'}`); }

export async function clearLaptopBorrowerFields(laptopId) {
  try {
    const ref = doc(db, LAPTOPS, laptopId);
    await updateDoc(ref, {
      status: LAPTOP_STATUS.AVAILABLE,
      borrowerId: null,
      borrowerName: null,
      borrowerEmail: null,
      checkoutId: null,
      checkoutTime: null,
      dueTime: null,
      returnTime: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) { normalizeError(error, 'Unable to clear laptop borrower fields'); }
}

async function completeReturn(checkoutId, actorProfile, allowAnyUser = false) {
  const checkoutRef = doc(db, CHECKOUTS, checkoutId);
  const checkoutSnap = await getDoc(checkoutRef);
  if (!checkoutSnap.exists()) throw new Error('Checkout record not found.');
  const checkout = checkoutSnap.data();

  if (![CHECKOUT_STATUS.ACTIVE, CHECKOUT_STATUS.OVERDUE].includes(checkout.status)) {
    throw new Error('Checkout is not active/overdue.');
  }

  if (!allowAnyUser && checkout.borrowerId !== actorProfile.uid) {
    throw new Error('You can only return your own borrowed laptop.');
  }

  await updateDoc(checkoutRef, {
    status: CHECKOUT_STATUS.RETURNED,
    returnTime: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await clearLaptopBorrowerFields(checkout.laptopDocId);
  await logActivity({ action: 'laptop_returned', actorId: actorProfile.uid, actorName: actorProfile.fullName || actorProfile.email, targetType: 'laptop', targetId: checkout.laptopDocId, message: `${checkout.borrowerName || checkout.borrowerEmail} returned ${checkout.laptopName || checkout.laptopId}` });

  await sendReturnConfirmation(checkout.borrowerEmail, {
    borrower_name: checkout.borrowerName,
    laptop_name: checkout.laptopName || checkout.laptopId,
    return_time: formatDateTime(new Date())
  });

  return true;
}

export async function returnLaptop(checkoutId) {
  try {
    const profile = await getLoggedInUserProfile();
    if (!profile) throw new Error('You must be logged in.');
    return await completeReturn(checkoutId, profile, false);
  } catch (error) { normalizeError(error, 'Unable to return laptop'); }
}

export async function adminReturnLaptop(checkoutId) {
  try {
    const profile = await getLoggedInUserProfile();
    if (!profile || profile.role !== USER_ROLES.ADMIN) throw new Error('Admin access required.');
    return await completeReturn(checkoutId, profile, true);
  } catch (error) { normalizeError(error, 'Unable to return laptop as admin'); }
}

function bindReturnButtons() {
  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('.return-btn');
    if (!btn) return;
    try {
      btn.disabled = true;
      const isAdmin = btn.dataset.admin === '1';
      if (isAdmin) await adminReturnLaptop(btn.dataset.checkoutId);
      else await returnLaptop(btn.dataset.checkoutId);
      showPageMessage('Laptop returned successfully.', 'success');
      window.location.reload();
    } catch (error) {
      showPageMessage(error.message, 'error');
      btn.disabled = false;
    }
  });
}

async function renderAdminTables() {
  const page = window.location.pathname.split('/').pop();
  if (!['admin-checkouts.html', 'admin-laptops.html'].includes(page)) return;
  await requireAdmin();

  const wrap = document.getElementById('adminReturnTable');
  if (!wrap) return;

  const q = query(collection(db, CHECKOUTS), where('status', 'in', [CHECKOUT_STATUS.ACTIVE, CHECKOUT_STATUS.OVERDUE]));
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (!rows.length) {
    wrap.innerHTML = '<div class="empty-state">No active borrowed laptops.</div>';
    return;
  }

  wrap.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Borrower</th><th>Laptop</th><th>Status</th><th>Due</th><th>Action</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td>${r.borrowerName || r.borrowerEmail}</td><td>${r.laptopName || r.laptopId}</td><td>${r.status}</td><td>${formatDateTime(r.dueTime)}</td><td><button class="button return-btn" data-admin="1" data-checkout-id="${r.id}">Mark Returned</button></td></tr>`).join('')}
  </tbody></table></div>`;
}

async function initReturnsUI() {
  const page = window.location.pathname.split('/').pop();
  if (page === 'dashboard.html') await requireAuth();
  if (page === 'laptop-details.html') await requireAuth();
  await renderAdminTables();
  bindReturnButtons();
}

document.addEventListener('DOMContentLoaded', () => {
  initReturnsUI().catch((e) => showPageMessage(e.message, 'error'));
});
