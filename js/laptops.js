import { auth, db } from './firebaseConfig.js';
import { LAPTOPS, USER_ROLES, LAPTOP_STATUS } from './constants.js';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, updateDoc, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { generateLaptopId, formatDateTime, getQueryParam, showPageMessage } from './utils.js';
import { getLoggedInUserProfile, requireAuth } from './routeGuard.js';
import { createCheckout } from './checkout.js';
import { adminReturnLaptop, returnLaptop } from './returns.js';

function normalizeError(error, context) { throw new Error(`${context}: ${error?.message || 'Unknown error'}`); }

export async function getAllLaptops() {
  try {
    const snap = await getDocs(collection(db, LAPTOPS));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) { normalizeError(error, 'Unable to fetch laptops'); }
}

export async function getLaptopById(laptopId) {
  try {
    const ref = doc(db, LAPTOPS, laptopId);
    const snap = await getDoc(ref);
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) { normalizeError(error, 'Unable to fetch laptop'); }
}

async function getLaptopByIdentifier(identifier) {
  const byDocId = await getLaptopById(identifier);
  if (byDocId) return byDocId;
  const q = query(collection(db, LAPTOPS), where('laptopId', '==', identifier));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

export async function addLaptop(laptopData) {
  try {
    const payload = { laptopId: laptopData.laptopId || generateLaptopId(), status: laptopData.status || 'available', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...laptopData };
    const ref = await addDoc(collection(db, LAPTOPS), payload);
    return { id: ref.id, ...payload };
  } catch (error) { normalizeError(error, 'Unable to add laptop'); }
}

export async function updateLaptop(laptopId, laptopData) {
  try { await updateDoc(doc(db, LAPTOPS, laptopId), { ...laptopData, updatedAt: serverTimestamp() }); return true; }
  catch (error) { normalizeError(error, 'Unable to update laptop'); }
}

export async function deleteLaptop(laptopId) {
  try { await deleteDoc(doc(db, LAPTOPS, laptopId)); return true; }
  catch (error) { normalizeError(error, 'Unable to delete laptop'); }
}

export async function searchAndFilterLaptops(searchTerm = '', statusFilter = '') {
  try {
    const laptops = statusFilter ? (await getDocs(query(collection(db, LAPTOPS), where('status', '==', statusFilter)))).docs.map((d) => ({ id: d.id, ...d.data() })) : await getAllLaptops();
    const qLower = searchTerm.trim().toLowerCase();
    return laptops.filter((l) => !qLower || [l.laptopId, l.brand, l.model, l.serialNumber, l.name].some((v) => String(v || '').toLowerCase().includes(qLower)));
  } catch (error) { normalizeError(error, 'Unable to search/filter laptops'); }
}

export async function updateLaptopStatus(laptopId, status) {
  try { return await updateLaptop(laptopId, { status }); }
  catch (error) { normalizeError(error, 'Unable to update laptop status'); }
}

function renderLaptopDetails(laptop, profile) {
  const details = document.getElementById('laptopDetailsCard');
  const borrowed = [LAPTOP_STATUS.BORROWED, LAPTOP_STATUS.OVERDUE].includes(laptop.status);
  const isStudent = profile?.role === USER_ROLES.STUDENT;
  const isAdmin = profile?.role === USER_ROLES.ADMIN;
  const isBorrower = auth.currentUser?.uid && laptop.borrowerId === auth.currentUser.uid;

  details.innerHTML = `
    <h1>${laptop.name || 'Laptop'} <span class="badge ${laptop.status === 'available' ? 'success' : laptop.status === 'overdue' ? 'overdue' : 'pending'}">${laptop.status || 'unknown'}</span></h1>
    <p><strong>ID:</strong> ${laptop.laptopId || laptop.id}</p>
    <p><strong>Brand:</strong> ${laptop.brand || '—'}</p>
    <p><strong>Model:</strong> ${laptop.model || '—'}</p>
    <p><strong>Serial Number:</strong> ${laptop.serialNumber || '—'}</p>
    <p><strong>Condition:</strong> ${laptop.condition || '—'}</p>
    <p><strong>Location:</strong> ${laptop.location || '—'}</p>
    ${borrowed ? `<hr /><h3>Borrowing Info</h3><p><strong>Borrower:</strong> ${laptop.borrowerName || laptop.borrowerEmail || '—'}</p><p><strong>Checkout Time:</strong> ${formatDateTime(laptop.checkoutTime)}</p><p><strong>Due Time:</strong> ${formatDateTime(laptop.dueTime)}</p>` : ''}
    <div class="flex gap-2 mt-4">
      ${isStudent && laptop.status === LAPTOP_STATUS.AVAILABLE ? '<button id="borrowFromDetailsBtn" class="button secondary" type="button">Borrow (2h)</button>' : ''}
      ${isBorrower ? '<button id="returnFromDetailsBtn" class="button" type="button">Return Laptop</button>' : ''}
      ${isAdmin && borrowed ? '<button id="adminReturnFromDetailsBtn" class="button" type="button">Admin Return</button>' : ''}
      <a class="button" href="dashboard.html">Back</a>
    </div>`;
}

async function bindDetailActions(laptop) {
  document.getElementById('borrowFromDetailsBtn')?.addEventListener('click', async () => {
    try {
      const checkout = await createCheckout(laptop.id, 2);
      showPageMessage(`Borrowed successfully. Due ${formatDateTime(checkout.dueTime)}`, 'success');
      window.location.reload();
    } catch (error) { showPageMessage(error.message, 'error'); }
  });

  document.getElementById('returnFromDetailsBtn')?.addEventListener('click', async () => {
    try {
      await returnLaptop(laptop.checkoutId);
      showPageMessage('Returned successfully.', 'success');
      window.location.reload();
    } catch (error) { showPageMessage(error.message, 'error'); }
  });

  document.getElementById('adminReturnFromDetailsBtn')?.addEventListener('click', async () => {
    try {
      await adminReturnLaptop(laptop.checkoutId);
      showPageMessage('Admin return completed.', 'success');
      window.location.reload();
    } catch (error) { showPageMessage(error.message, 'error'); }
  });
}

async function initLaptopDetailsPage() {
  if (!window.location.pathname.endsWith('laptop-details.html')) return;
  const loading = document.getElementById('laptopDetailsLoading');
  const empty = document.getElementById('laptopDetailsEmpty');
  const card = document.getElementById('laptopDetailsCard');
  try {
    await requireAuth();
    const identifier = getQueryParam('id');
    if (!identifier) throw new Error('Missing laptop id in URL query string.');
    const profile = await getLoggedInUserProfile();

    loading.style.display = 'block';
    const laptop = await getLaptopByIdentifier(identifier);
    loading.style.display = 'none';

    if (!laptop) {
      empty.style.display = 'block';
      card.style.display = 'none';
      return;
    }

    empty.style.display = 'none';
    card.style.display = 'block';
    renderLaptopDetails(laptop, profile);
    await bindDetailActions(laptop);
  } catch (error) {
    loading.style.display = 'none';
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initLaptopDetailsPage);
