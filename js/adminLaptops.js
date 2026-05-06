import { addLaptop, getAllLaptops, updateLaptop, deleteLaptop, updateLaptopStatus } from './laptops.js';
import { requireAdmin } from './routeGuard.js';
import { showPageMessage } from './utils.js';
import { logActivity } from './activityLogs.js';

let laptops = [];
let editingId = null;
const $ = (id) => document.getElementById(id);

function isBorrowed(l) { return ['borrowed', 'overdue'].includes(l.status); }

function matchesSearch(l, term) {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  return [l.name, l.laptopId, l.brand, l.model, l.serialNumber].some((v) => String(v || '').toLowerCase().includes(q));
}

function renderTable() {
  const search = document.getElementById('laptopSearch').value || '';
  const status = document.getElementById('statusFilter').value || '';
  const rows = laptops.filter((l) => matchesSearch(l, search) && (!status || l.status === status));

  document.getElementById('laptopsEmpty').style.display = rows.length ? 'none' : 'block';
  document.getElementById('laptopsTable').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Brand/Model</th><th>Serial</th><th>Status</th><th>Actions</th></tr></thead><tbody>
  ${rows.map((l) => `<tr><td>${l.laptopId || l.id}</td><td>${l.name || 'Laptop'}</td><td>${l.brand || '—'} / ${l.model || '—'}</td><td>${l.serialNumber || '—'}</td><td>${l.status || 'unknown'}</td><td>
  <button class="button edit-btn" data-id="${l.id}" type="button">Edit</button>
  <button class="button secondary status-btn" data-id="${l.id}" data-status="maintenance" type="button">Maintenance</button>
  <button class="button secondary status-btn" data-id="${l.id}" data-status="retired" type="button">Retire</button>
  <button class="button secondary status-btn" data-id="${l.id}" data-status="available" type="button">Set Available</button>
  <button class="button delete-btn" data-id="${l.id}" type="button">Delete</button>
  </td></tr>`).join('')}
  </tbody></table></div>` : '';
}

async function reload() {
  document.getElementById('laptopsLoading').style.display = 'block';
  laptops = await getAllLaptops();
  document.getElementById('laptopsLoading').style.display = 'none';
  renderTable();
}

function openEditModal(laptop) {
  editingId = laptop.id;
  $('editName').value = laptop.name || '';
  $('editBrand').value = laptop.brand || '';
  $('editModel').value = laptop.model || '';
  $('editSerial').value = laptop.serialNumber || '';
  $('editCondition').value = laptop.condition || '';
  $('editLocation').value = laptop.location || '';
  $('editStatus').value = laptop.status || 'available';
  $('editLaptopModal').classList.add('open');
}

function bindEvents() {
  $('laptopSearch').addEventListener('input', renderTable);
  $('statusFilter').addEventListener('change', renderTable);

  $('addLaptopForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!$('addLaptopForm').reportValidity()) return;
    try {
      const submitBtn = e.submitter;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Adding...'; }
      await addLaptop({ laptopId: $('formLaptopId').value.trim(), name: $('formName').value.trim(), brand: $('formBrand').value.trim(), model: $('formModel').value.trim(), serialNumber: $('formSerial').value.trim(), condition: $('formCondition').value.trim(), location: $('formLocation').value.trim(), status: $('formStatus').value });
      await logActivity({ action: 'laptop_added', targetType: 'laptop', targetId: $('formLaptopId').value.trim(), message: `Laptop added: ${$('formName').value.trim()}` });
      showPageMessage('Laptop added successfully.', 'success');
      $('addLaptopForm').reset();
      await reload();
    } catch (error) { showPageMessage(error.message, 'error'); }
    finally { const submitBtn = e.submitter; if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Add Laptop'; } }
  });

  $('editCancelBtn').addEventListener('click', () => $('editLaptopModal').classList.remove('open'));

  $('editLaptopModal').addEventListener('click', (e) => { if (e.target.id === 'editLaptopModal') $('editLaptopModal').classList.remove('open'); });

  $('editLaptopForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!$('editLaptopForm').reportValidity()) return;
    try {
      await updateLaptop(editingId, { name: $('editName').value.trim(), brand: $('editBrand').value.trim(), model: $('editModel').value.trim(), serialNumber: $('editSerial').value.trim(), condition: $('editCondition').value.trim(), location: $('editLocation').value.trim(), status: $('editStatus').value });
      await logActivity({ action: 'laptop_edited', targetType: 'laptop', targetId: editingId, message: 'Laptop details updated' });
      showPageMessage('Laptop updated.', 'success');
      $('editLaptopModal').classList.remove('open');
      await reload();
    } catch (error) { showPageMessage(error.message, 'error'); }
    finally { const submitBtn = e.submitter; if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Add Laptop'; } }
  });

  document.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.edit-btn');
    if (editBtn) {
      const laptop = laptops.find((l) => l.id === editBtn.dataset.id);
      if (laptop) openEditModal(laptop);
      return;
    }

    const statusBtn = e.target.closest('.status-btn');
    if (statusBtn) {
      const laptop = laptops.find((l) => l.id === statusBtn.dataset.id);
      const status = statusBtn.dataset.status;
      if (status === 'available' && isBorrowed(laptop)) {
        showPageMessage('Cannot mark as available while actively borrowed/overdue.', 'error');
        return;
      }
      try {
        await updateLaptopStatus(statusBtn.dataset.id, status);
        showPageMessage(`Laptop marked ${status}.`, 'success');
        await reload();
      } catch (error) { showPageMessage(error.message, 'error'); }
      return;
    }

    const delBtn = e.target.closest('.delete-btn');
    if (delBtn) {
      const laptop = laptops.find((l) => l.id === delBtn.dataset.id);
      if (!laptop) return;
      if (isBorrowed(laptop)) {
        const sure = window.confirm('This laptop is currently borrowed/overdue. Deleting may break checkout history. Do you want to continue?');
        if (!sure) return;
      } else {
        const sure = window.confirm('Delete this laptop?');
        if (!sure) return;
      }
      try {
        await deleteLaptop(delBtn.dataset.id);
        await logActivity({ action: 'laptop_deleted', targetType: 'laptop', targetId: delBtn.dataset.id, message: 'Laptop deleted by admin' });
        showPageMessage('Laptop deleted.', 'success');
        await reload();
      } catch (error) { showPageMessage(error.message, 'error'); }
    }
  });
}

async function initAdminLaptops() {
  if (!window.location.pathname.endsWith('admin-laptops.html')) return;
  try {
    await requireAdmin();
    bindEvents();
    await reload();
  } catch (error) {
    showPageMessage(error.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', initAdminLaptops);
