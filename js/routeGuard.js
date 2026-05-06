import { auth } from './firebaseConfig.js';
import { USERS, USER_ROLES, USER_STATUS } from './constants.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { db } from './firebaseConfig.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const BLOCKED = [USER_STATUS.SUSPENDED, USER_STATUS.DELETED];
const ADMIN_PAGES = new Set(['admin.html', 'admin-users.html', 'admin-laptops.html', 'admin-checkouts.html', 'admin-reports.html']);
const STUDENT_PAGES = new Set(['dashboard.html', 'history.html', 'profile.html', 'laptop-details.html']);
const AUTH_PAGES = new Set(['login.html', 'register.html']);

function pageName() {
  return window.location.pathname.split('/').pop() || 'index.html';
}

function redirect(path, message = '') {
  const url = new URL(path, window.location.origin + window.location.pathname);
  if (message) url.searchParams.set('message', message);
  window.location.replace(url.toString());
}

function clearPendingState() {
  document.documentElement.classList.remove('auth-pending');
}

function authStateOnce() {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

export async function getLoggedInUserProfile() {
  const user = auth.currentUser || await authStateOnce();
  if (!user) return null;

  const ref = doc(db, USERS, user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { ...snap.data(), uid: user.uid };
}

async function blockIfSuspendedOrDeleted(profile) {
  if (profile && BLOCKED.includes(profile.status)) {
    await signOut(auth);
    redirect('login.html', 'Your account is blocked. Please contact an administrator.');
    return true;
  }
  return false;
}

export async function requireAuth() {
  const user = auth.currentUser || await authStateOnce();
  if (!user) {
    redirect('login.html', 'Please log in to continue.');
    return null;
  }

  const profile = await getLoggedInUserProfile();
  if (!profile) {
    await signOut(auth);
    redirect('login.html', 'User profile not found. Please sign in again.');
    return null;
  }

  if (await blockIfSuspendedOrDeleted(profile)) return null;
  clearPendingState();
  return profile;
}

export async function requireStudent() {
  const profile = await requireAuth();
  if (!profile) return null;

  if (profile.role === USER_ROLES.ADMIN) {
    redirect('admin.html');
    return null;
  }

  clearPendingState();
  return profile;
}

export async function requireAdmin() {
  const profile = await requireAuth();
  if (!profile) return null;

  if (profile.role !== USER_ROLES.ADMIN) {
    redirect('dashboard.html', 'You are not authorized to access admin pages.');
    return null;
  }

  clearPendingState();
  return profile;
}

export async function redirectIfLoggedIn() {
  const user = auth.currentUser || await authStateOnce();
  if (!user) {
    clearPendingState();
    return;
  }

  const profile = await getLoggedInUserProfile();
  if (!profile || await blockIfSuspendedOrDeleted(profile)) return;

  if (profile.role === USER_ROLES.ADMIN) {
    redirect('admin.html');
    return;
  }

  redirect('dashboard.html');
}

async function runGuards() {
  const current = pageName();
  if (current === 'index.html') {
    const user = auth.currentUser || await authStateOnce();
    if (!user) {
      clearPendingState();
      return;
    }
    const profile = await getLoggedInUserProfile();
    if (!profile || await blockIfSuspendedOrDeleted(profile)) return;
    redirect(profile.role === USER_ROLES.ADMIN ? 'admin.html' : 'dashboard.html');
    return;
  }

  if (AUTH_PAGES.has(current)) return redirectIfLoggedIn();
  if (ADMIN_PAGES.has(current)) return requireAdmin();
  if (STUDENT_PAGES.has(current)) return requireStudent();
  clearPendingState();
}

runGuards().catch(() => {
  redirect('login.html', 'Authentication check failed. Please log in again.');
});
