import { auth, db } from './firebaseConfig.js';
import { logActivity } from './activityLogs.js';
import { USERS, USER_ROLES, USER_STATUS } from './constants.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const BLOCKED_STATUSES = [USER_STATUS.SUSPENDED, USER_STATUS.DELETED];

function getById(id) {
  return document.getElementById(id);
}

function showMessage(el, text, type = 'info') {
  if (!el) return;
  el.textContent = text;
  el.className = `alert ${type}`;
}

function setLoading(buttonEl, loading, idleLabel = 'Submit') {
  if (!buttonEl) return;
  buttonEl.disabled = loading;
  buttonEl.textContent = loading ? 'Please wait...' : idleLabel;
}

export async function createUserProfile(user, fullName) {
  const userRef = doc(db, USERS, user.uid);
  await setDoc(userRef, {
    uid: user.uid,
    fullName,
    email: user.email,
    role: USER_ROLES.STUDENT,
    status: USER_STATUS.ACTIVE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp()
  });
}

export async function getUserProfile(uid) {
  const userRef = doc(db, USERS, uid);
  const snapshot = await getDoc(userRef);
  return snapshot.exists() ? snapshot.data() : null;
}

export async function updateLastLogin(uid) {
  const userRef = doc(db, USERS, uid);
  await updateDoc(userRef, {
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function getCurrentUser() {
  return auth.currentUser;
}

export async function registerUser(fullName, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await createUserProfile(cred.user, fullName);
  window.location.href = 'dashboard.html';
}

export async function loginUser(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const profile = await getUserProfile(cred.user.uid);

  if (!profile) {
    await signOut(auth);
    throw new Error('No profile found for this account. Please contact an admin.');
  }

  if (BLOCKED_STATUSES.includes(profile.status)) {
    await signOut(auth);
    throw new Error('This account is blocked. Please contact your administrator.');
  }

  await updateLastLogin(cred.user.uid);

  await logActivity({ action: 'user_logged_in', targetType: 'user', targetId: cred.user.uid, message: `${profile.fullName || email} logged in` });

  if (profile.role === USER_ROLES.ADMIN) {
    window.location.href = 'admin.html';
    return;
  }

  window.location.href = 'dashboard.html';
}

export async function logoutUser() {
  await signOut(auth);
  window.location.href = 'login.html';
}

function parseAuthError(error) {
  const code = error?.code || '';
  if (code.includes('email-already-in-use')) return 'This email is already registered.';
  if (code.includes('invalid-email')) return 'Please enter a valid email address.';
  if (code.includes('weak-password')) return 'Password is too weak (minimum 6 characters).';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Invalid email or password.';
  return error?.message || 'Something went wrong. Please try again.';
}


function showQueryMessage() {
  const msgEl = getById('authMessage');
  if (!msgEl) return;
  const message = new URLSearchParams(window.location.search).get('message');
  if (message) showMessage(msgEl, message, 'info');
}

function initRegisterForm() {
  const form = getById('registerForm');
  if (!form) return;

  const msg = getById('authMessage');
  const submitBtn = getById('registerBtn');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(msg, '', 'info');

    const fullName = getById('fullName')?.value.trim();
    const email = getById('email')?.value.trim();
    const password = getById('password')?.value;

    if (!fullName || !email || !password) {
      showMessage(msg, 'Please fill in all fields.', 'error');
      return;
    }

    try {
      setLoading(submitBtn, true, 'Register');
      await registerUser(fullName, email, password);
    } catch (error) {
      showMessage(msg, parseAuthError(error), 'error');
    } finally {
      setLoading(submitBtn, false, 'Register');
    }
  });
}

function initLoginForm() {
  const form = getById('loginForm');
  if (!form) return;

  const msg = getById('authMessage');
  const submitBtn = getById('loginBtn');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(msg, '', 'info');

    const email = getById('email')?.value.trim();
    const password = getById('password')?.value;

    if (!email || !password) {
      showMessage(msg, 'Please enter your email and password.', 'error');
      return;
    }

    try {
      setLoading(submitBtn, true, 'Login');
      await loginUser(email, password);
    } catch (error) {
      showMessage(msg, parseAuthError(error), 'error');
    } finally {
      setLoading(submitBtn, false, 'Login');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initRegisterForm();
  initLoginForm();
  showQueryMessage();
});
