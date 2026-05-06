import { auth, db } from './firebaseConfig.js';
import { CHECKOUTS, CHECKOUT_STATUS, LAPTOPS, LAPTOP_STATUS, USERS, USER_STATUS } from './constants.js';
import {
  collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, updateDoc, where
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { calculateDueTime, formatDateTime } from './utils.js';
import { sendCheckoutConfirmation } from './email.js';
import { logActivity } from './activityLogs.js';

const ALLOWED_DURATIONS = new Set([2, 3, 4]);

function normalizeError(error, context) {
  throw new Error(`${context}: ${error?.message || 'Unknown error'}`);
}

function toDate(v) {
  return v?.toDate ? v.toDate() : new Date(v);
}

function formatRemaining(ms) {
  if (ms <= 0) return 'Overdue';
  const mins = Math.floor(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

async function setLaptopOverdue(checkout) {
  if (!checkout?.laptopDocId) return;
  const lRef = doc(db, LAPTOPS, checkout.laptopDocId);
  await updateDoc(lRef, { status: LAPTOP_STATUS.OVERDUE, updatedAt: serverTimestamp() });
}

export async function getActiveCheckoutForUser(uid) {
  try {
    if (!uid) return null;
    const q = query(collection(db, CHECKOUTS), where('borrowerId', '==', uid));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return rows.find((r) => [CHECKOUT_STATUS.ACTIVE, CHECKOUT_STATUS.OVERDUE].includes(r.status)) || null;
  } catch (error) {
    normalizeError(error, 'Unable to fetch active user checkout');
  }
}

export async function getCurrentUserCheckout(uid = auth.currentUser?.uid) {
  return getActiveCheckoutForUser(uid);
}

export async function getActiveCheckouts() {
  try {
    const q = query(collection(db, CHECKOUTS), where('status', '==', CHECKOUT_STATUS.ACTIVE));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    normalizeError(error, 'Unable to fetch active checkouts');
  }
}

export async function getCheckoutById(checkoutId) {
  try {
    const ref = doc(db, CHECKOUTS, checkoutId);
    const snap = await getDoc(ref);
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    normalizeError(error, 'Unable to fetch checkout');
  }
}

export async function markCheckoutOverdue(checkoutId) {
  try {
    const ref = doc(db, CHECKOUTS, checkoutId);
    await updateDoc(ref, { status: CHECKOUT_STATUS.OVERDUE, updatedAt: serverTimestamp() });
    return true;
  } catch (error) {
    normalizeError(error, 'Unable to mark checkout overdue');
  }
}

export async function updateOverdueCheckouts() {
  try {
    const active = await getActiveCheckouts();
    const now = Date.now();
    const overdue = active.filter((c) => toDate(c.dueTime).getTime() < now);
    await Promise.all(overdue.map(async (c) => {
      await markCheckoutOverdue(c.id);
      await setLaptopOverdue(c);
    }));
    return overdue.length;
  } catch (error) {
    normalizeError(error, 'Unable to update overdue checkouts');
  }
}

export async function getCheckoutTimingStatus(checkout) {
  const due = toDate(checkout?.dueTime);
  const remainingMs = due.getTime() - Date.now();
  return {
    remainingMs,
    isOverdue: remainingMs <= 0,
    dueSoon: remainingMs > 0 && remainingMs <= 30 * 60 * 1000,
    label: formatRemaining(remainingMs)
  };
}

export async function createCheckout(laptopId, durationHours) {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('You must be logged in to borrow a laptop.');

    const duration = Number(durationHours);
    if (!ALLOWED_DURATIONS.has(duration)) throw new Error('Duration must be 2, 3, or 4 hours.');

    const userRef = doc(db, USERS, user.uid);
    const laptopRef = doc(db, LAPTOPS, laptopId);

    const checkoutResult = await runTransaction(db, async (tx) => {
      const [userSnap, laptopSnap] = await Promise.all([tx.get(userRef), tx.get(laptopRef)]);

      if (!userSnap.exists()) throw new Error('User profile not found.');
      const profile = userSnap.data();
      if (profile.status !== USER_STATUS.ACTIVE) throw new Error('Your account is not active for borrowing.');

      if (!laptopSnap.exists()) throw new Error('Laptop not found.');
      const laptop = laptopSnap.data();
      if (laptop.status !== LAPTOP_STATUS.AVAILABLE) throw new Error('This laptop is not currently available.');

      const userActive = await getActiveCheckoutForUser(user.uid);
      if (userActive) throw new Error('You already have a borrowed laptop. Return it before borrowing another.');

      const checkoutTime = new Date();
      const dueTime = calculateDueTime(duration);
      const checkoutPayload = {
        laptopDocId: laptopId,
        laptopId: laptop.laptopId || laptopId,
        laptopName: laptop.name || `${laptop.brand || ''} ${laptop.model || ''}`.trim() || 'Laptop',
        borrowerId: user.uid,
        borrowerName: profile.fullName || user.displayName || 'Student',
        borrowerEmail: user.email,
        durationHours: duration,
        checkoutTime,
        dueTime,
        status: CHECKOUT_STATUS.ACTIVE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const checkoutRef = doc(collection(db, CHECKOUTS));
      tx.set(checkoutRef, { ...checkoutPayload, checkoutId: checkoutRef.id });
      tx.update(laptopRef, {
        status: LAPTOP_STATUS.BORROWED,
        borrowerId: user.uid,
        borrowerName: checkoutPayload.borrowerName,
        borrowerEmail: user.email,
        checkoutId: checkoutRef.id,
        checkoutTime,
        dueTime,
        updatedAt: serverTimestamp()
      });

      return { id: checkoutRef.id, checkoutId: checkoutRef.id, ...checkoutPayload };
    });

    await logActivity({ action: 'laptop_borrowed', targetType: 'laptop', targetId: checkoutResult.laptopId, message: `${checkoutResult.borrowerName} borrowed ${checkoutResult.laptopName}` });

    // Optional EmailJS confirmation (non-blocking for core flow)
    await sendCheckoutConfirmation(user.email, {
      borrower_name: checkoutResult.borrowerName,
      laptop_name: checkoutResult.laptopName,
      laptop_id: checkoutResult.laptopId,
      due_time: formatDateTime(checkoutResult.dueTime),
      checkout_time: formatDateTime(checkoutResult.checkoutTime)
    });

    return checkoutResult;
  } catch (error) {
    normalizeError(error, 'Unable to create checkout');
  }
}
