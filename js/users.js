import { db } from './firebaseConfig.js';
import { CHECKOUTS, USERS } from './constants.js';
import {
  collection, doc, getDoc, getDocs, query, updateDoc, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

function normalizeError(error, context) {
  const message = error?.message || 'Unknown error';
  throw new Error(`${context}: ${message}`);
}

export async function getUserById(uid) {
  try {
    const ref = doc(db, USERS, uid);
    const snap = await getDoc(ref);
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    normalizeError(error, 'Unable to fetch user');
  }
}

export async function getAllUsers() {
  try {
    const snap = await getDocs(collection(db, USERS));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    normalizeError(error, 'Unable to fetch users');
  }
}

export async function updateUserRole(uid, newRole) {
  try {
    const ref = doc(db, USERS, uid);
    await updateDoc(ref, { role: newRole, updatedAt: serverTimestamp() });
    return true;
  } catch (error) {
    normalizeError(error, 'Unable to update user role');
  }
}

export async function updateUserStatus(uid, newStatus) {
  try {
    const ref = doc(db, USERS, uid);
    await updateDoc(ref, { status: newStatus, updatedAt: serverTimestamp() });
    return true;
  } catch (error) {
    normalizeError(error, 'Unable to update user status');
  }
}

export async function searchUsers(searchTerm = '', filter = {}) {
  try {
    const users = await getAllUsers();
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch = !q || [u.fullName, u.email, u.uid].some((v) => String(v || '').toLowerCase().includes(q));
      const matchesRole = !filter.role || u.role === filter.role;
      const matchesStatus = !filter.status || u.status === filter.status;
      return matchesSearch && matchesRole && matchesStatus;
    });
  } catch (error) {
    normalizeError(error, 'Unable to search users');
  }
}

export async function getUserCheckoutStats(uid) {
  try {
    const checkoutsQ = query(collection(db, CHECKOUTS), where('uid', '==', uid));
    const snap = await getDocs(checkoutsQ);
    const rows = snap.docs.map((d) => d.data());
    const active = rows.filter((r) => r.status === 'active').length;
    const returned = rows.filter((r) => r.status === 'returned').length;
    const overdue = rows.filter((r) => r.status === 'overdue').length;
    return { total: rows.length, active, returned, overdue };
  } catch (error) {
    normalizeError(error, 'Unable to fetch checkout stats');
  }
}
