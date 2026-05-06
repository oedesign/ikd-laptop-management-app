import { auth, db } from './firebaseConfig.js';
import { CHECKOUTS, USER_ROLES, USER_STATUS } from './constants.js';
import { requireAdmin } from './routeGuard.js';
import { formatDateTime, showPageMessage } from './utils.js';
import { getAllUsers, updateUserRole, updateUserStatus } from './users.js';
import { logActivity } from './activityLogs.js';
import { collection, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

let users = [];
const $ = (id) => document.getElementById(id);

function selfLockoutAttempt(targetUid, action, value) {
  const me = auth.currentUser?.uid;
  if (!me || me !== targetUid) return false;
  if (action === 'role' && value !== USER_ROLES.ADMIN) return true;
  if (action === 'status' && [USER_STATUS.SUSPENDED, USER_STATUS.DELETED].includes(value)) return true;
  return false;
}

function filteredUsers() {
  const search = $('userSearch').value.trim().toLowerCase();
  const role = $('roleFilter').value;
  const status = $('statusFilter').value;

  return users.filter((u) => {
    const searchOk = !search || [u.fullName, u.email].some((v) => String(v || '').toLowerCase().includes(search));
    const roleOk = !role || u.role === role;
    const statusOk = !status || u.status === status;
    return searchOk && roleOk && statusOk;
  });
}

function renderUsers() {
  const rows = filteredUsers();
  $('usersEmpty').style.display = rows.length ? 'none' : 'block';

  $('usersTable').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>
  ${rows.map((u) => `<tr><td>${u.fullName || '—'}</td><td>${u.email || '—'}</td><td>
    <select class="role-select" data-uid="${u.id}">
      <option value="student" ${u.role === 'student' ? 'selected' : ''}>Student</option>
      <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
    </select>
  </td><td><span class="badge ${u.status === 'active' ? 'success' : u.status === 'suspended' || u.status === 'deleted' ? 'overdue' : 'pending'}">${u.status || 'unknown'}</span></td><td>${formatDateTime(u.createdAt)}</td><td>
    <button class="button secondary status-btn" data-uid="${u.id}" data-status="active" type="button">Reactivate</button>
    <button class="button secondary status-btn" data-uid="${u.id}" data-status="suspended" type="button">Suspend</button>
    <button class="button status-btn" data-uid="${u.id}" data-status="deleted" type="button">Mark Deleted</button>
    <button class="button view-history-btn" data-uid="${u.id}" type="button">History</button>
  </td></tr>`).join('')}
  </tbody></table></div>` : '';
}

async function loadUsers() {
  $('usersLoading').style.display = 'block';
  users = await getAllUsers();
  $('usersLoading').style.display = 'none';
  renderUsers();
}

async function showUserHistory(uid) {
  $('userHistoryModal').classList.add('open');
  $('userHistoryContent').textContent = 'Loading...';

  const q = query(collection(db, CHECKOUTS), where('borrowerId', '==', uid));
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (!rows.length) {
    $('userHistoryContent').innerHTML = '<div class="empty-state">No checkout history for this user.</div>';
    return;
  }

  $('userHistoryContent').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Laptop</th><th>Status</th><th>Checkout</th><th>Due</th><th>Return</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td>${r.laptopName || r.laptopId || 'Laptop'}</td><td>${r.status}</td><td>${formatDateTime(r.checkoutTime)}</td><td>${formatDateTime(r.dueTime)}</td><td>${formatDateTime(r.returnTime)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function bindEvents() {
  $('userSearch').addEventListener('input', renderUsers);
  $('roleFilter').addEventListener('change', renderUsers);
  $('statusFilter').addEventListener('change', renderUsers);

  $('historyCloseBtn').addEventListener('click', () => $('userHistoryModal').classList.remove('open'));
  $('userHistoryModal').addEventListener('click', (e) => { if (e.target.id === 'userHistoryModal') $('userHistoryModal').classList.remove('open'); });

  document.addEventListener('change', async (e) => {
    const roleSelect = e.target.closest('.role-select');
    if (!roleSelect) return;
    const uid = roleSelect.dataset.uid;
    const newRole = roleSelect.value;
    if (selfLockoutAttempt(uid, 'role', newRole)) {
      showPageMessage('You cannot remove your own admin role.', 'error');
      await loadUsers();
      return;
    }
    try {
      if (!window.confirm(`Change user role to ${newRole}?`)) { await loadUsers(); return; }
      await updateUserRole(uid, newRole);
      await logActivity({ action: 'user_role_changed', targetType: 'user', targetId: uid, message: `User role changed to ${newRole}` });
      showPageMessage('User role updated.', 'success');
      await loadUsers();
    } catch (error) { showPageMessage(error.message, 'error'); }
  });

  document.addEventListener('click', async (e) => {
    const statusBtn = e.target.closest('.status-btn');
    if (statusBtn) {
      const uid = statusBtn.dataset.uid;
      const status = statusBtn.dataset.status;
      if (selfLockoutAttempt(uid, 'status', status)) {
        showPageMessage('You cannot suspend/delete your own account.', 'error');
        return;
      }
      try {
        if (!window.confirm(`Set user status to ${status}?`)) return;
        await updateUserStatus(uid, status);
        await logActivity({ action: status === 'suspended' ? 'user_suspended' : status === 'active' ? 'user_reactivated' : 'user_deleted', targetType: 'user', targetId: uid, message: `User status set to ${status}` });
        showPageMessage(`User status set to ${status}.`, 'success');
        await loadUsers();
      } catch (error) { showPageMessage(error.message, 'error'); }
      return;
    }

    const historyBtn = e.target.closest('.view-history-btn');
    if (historyBtn) {
      try { await showUserHistory(historyBtn.dataset.uid); }
      catch (error) { showPageMessage(error.message, 'error'); }
    }
  });
}

async function initAdminUsers() {
  if (!window.location.pathname.endsWith('admin-users.html')) return;
  try {
    await requireAdmin();
    bindEvents();
    await loadUsers();
  } catch (error) {
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initAdminUsers);
