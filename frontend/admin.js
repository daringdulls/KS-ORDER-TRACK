// State
let orders = [];
let config = {};
let currentTab = 'orders';
let currentContentTab = 'fabrics';

// DOM Elements
const views = {
  orders: document.getElementById('view-orders'),
  content: document.getElementById('view-content')
};
const navItems = document.querySelectorAll('.nav-item');
const contentTabs = document.querySelectorAll('.tab-btn');
const ordersList = document.getElementById('ordersList');
const contentList = document.getElementById('contentList');
const contentTitle = document.getElementById('contentTitle');

// Modals
const orderModal = document.getElementById('orderModal');
const itemModal = document.getElementById('itemModal');
const orderDetailsContent = document.getElementById('orderDetailsContent');
const itemForm = document.getElementById('itemForm');
const itemNameInput = document.getElementById('itemName');
const itemImageInput = document.getElementById('itemImageFile');
const itemImagePreview = document.getElementById('itemImagePreview');
const itemModalTitle = document.getElementById('itemModalTitle');

// Init
async function init() {
  setupNavigation();
  setupOrders();
  setupContent();
  setupModals();

  // Initial load
  await loadOrders();
}

function setupNavigation() {
  navItems.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });
}

function switchTab(tab) {
  currentTab = tab;

  // Update Nav
  navItems.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));

  // Update Views
  Object.values(views).forEach(el => el.classList.remove('active'));
  views[tab].classList.add('active');

  if (tab === 'orders') loadOrders();
  if (tab === 'content') loadContent();
}

// --- Orders Logic ---

async function loadOrders() {
  try {
    const res = await fetch('/api/orders');
    const data = await res.json();
    orders = data.success ? data.orders : [];
    filterAndRenderOrders();
  } catch (err) {
    console.error(err);
    ordersList.innerHTML = '<tr><td colspan="7" class="text-center error">Failed to load orders</td></tr>';
  }
}

function filterAndRenderOrders() {
  const term = document.getElementById('orderSearch').value.toLowerCase();
  const statusFilter = document.getElementById('statusFilter').value;

  const filtered = orders.filter(o => {
    const matchesTerm = o.orderId.toLowerCase().includes(term) ||
      (o.summary?.teamName || '').toLowerCase().includes(term) ||
      (o.summary?.contactName || '').toLowerCase().includes(term);

    const matchesStatus = statusFilter ? o.status === statusFilter : true;

    return matchesTerm && matchesStatus;
  });

  renderOrders(filtered);
}

function renderOrders(list) {
  if (!list.length) {
    ordersList.innerHTML = '<tr><td colspan="7" class="text-center">No orders found</td></tr>';
    return;
  }

  // Sort by date desc
  list.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  ordersList.innerHTML = list.map(o => `
    <tr>
      <td>${o.orderId}</td>
      <td>${new Date(o.timestamp).toLocaleString()}</td>
      <td>${(o.summary && o.summary.teamName) || '-'}</td>
      <td>${(o.summary && o.summary.contactName) || '-'}</td>
      <td>${(o.items && o.items.length) || 0}</td>
      <td><span class="badge ${o.status.toLowerCase().replace(' ', '-')}">${o.status}</span></td>
      <td>
        <button class="btn sm secondary view-order-btn" data-id="${o.orderId}">View</button>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.view-order-btn').forEach(btn => {
    btn.addEventListener('click', () => openOrderModal(btn.dataset.id));
  });
}

function setupOrders() {
  document.getElementById('refreshOrdersBtn').addEventListener('click', loadOrders);
  document.getElementById('orderSearch').addEventListener('input', filterAndRenderOrders);
  document.getElementById('statusFilter').addEventListener('change', filterAndRenderOrders);
}

function openOrderModal(id) {
  const order = orders.find(o => o.orderId === id);
  if (!order) return;

  // Render Details
  let html = `
    <div class="order-summary">
      <div class="status-control">
        <label>Status:</label>
        <select id="orderStatusSelect" class="styled-select">
          <option value="Pending" ${order.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="In Progress" ${order.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
          <option value="Completed" ${order.status === 'Completed' ? 'selected' : ''}>Completed</option>
          <option value="Shipped" ${order.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
          <option value="Cancelled" ${order.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
        <button id="updateStatusBtn" class="btn sm primary">Update</button>
      </div>
      <hr>
      <p><strong>Order ID:</strong> ${order.orderId}</p>
      <p><strong>Date:</strong> ${new Date(order.timestamp).toLocaleString()}</p>
      <hr>
      <h4>Contact Info</h4>
      <p><strong>Team:</strong> ${order.summary?.teamName || '-'}</p>
      <p><strong>Name:</strong> ${order.summary?.contactName || '-'}</p>
      <p><strong>Phone:</strong> ${order.summary?.contactNumber || '-'}</p>
      <p><strong>Email:</strong> ${order.summary?.email || '-'}</p>
      <hr>
      <h4>Items (${order.items?.length || 0})</h4>
      <div class="order-items">
  `;

  (order.items || []).forEach((item, i) => {
    html += `
      <div class="order-item">
        <strong>#${i + 1} ${item.type}</strong>
        <ul>
          ${item.name ? `<li>Name: ${item.name}</li>` : ''}
          ${item.number ? `<li>Number: ${item.number}</li>` : ''}
          ${item.size ? `<li>Size: ${item.size}</li>` : ''}
          <li>Qty: ${item.quantity}</li>
          <li>Details: ${item.details}</li>
        </ul>
      </div>
    `;
  });

  html += '</div></div>';
  orderDetailsContent.innerHTML = html;

  // Setup Download Buttons
  document.getElementById('downloadPdfBtn').onclick = () => window.open(`/api/orders/${id}/pdf`, '_blank');
  document.getElementById('downloadExcelBtn').onclick = () => window.open(`/api/orders/${id}/excel`, '_blank');

  // Setup Status Update
  document.getElementById('updateStatusBtn').onclick = async () => {
    const newStatus = document.getElementById('orderStatusSelect').value;
    try {
      const res = await fetch(`/api/orders/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        alert('Status updated');
        order.status = newStatus; // update local
        loadOrders(); // refresh list
      } else {
        alert('Failed to update status');
      }
    } catch (err) {
      console.error(err);
      alert('Error updating status');
    }
  };

  orderModal.classList.remove('hidden');
}

// --- Content Logic ---

async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  if (data.success) config = data.config;
}

async function loadContent() {
  await loadConfig();
  renderContentList();
}

function renderContentList() {
  const items = config[currentContentTab] || [];
  const images = config.images?.[currentContentTab] || {};

  contentTitle.textContent = formatTitle(currentContentTab);

  contentList.innerHTML = items.map(name => {
    const imgUrl = images[name] || ''; // placeholder if needed
    return `
      <div class="grid-item">
        <img src="${imgUrl}" alt="${name}" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZWVlIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGRvbWluYW50LWJhc2VsaW5lPSJtaWRkbGUiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiM5OTkiPk5vIEltYWdlPC90ZXh0Pjwvc3ZnPg=='">
        <div class="info">
          <span>${name}</span>
          <div class="actions">
            <button class="btn sm secondary edit-btn" data-name="${name}">✎</button>
            <button class="btn sm danger delete-btn" data-name="${name}">×</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  document.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => openItemModal(btn.dataset.name));
  });
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteItem(btn.dataset.name));
  });
}

function setupContent() {
  contentTabs.forEach(btn => {
    btn.addEventListener('click', () => {
      contentTabs.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentContentTab = btn.dataset.contentTab;
      loadContent();
    });
  });

  document.getElementById('addItemBtn').addEventListener('click', () => openItemModal());

  itemImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        itemImagePreview.src = e.target.result;
        itemImagePreview.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    }
  });

  itemForm.addEventListener('submit', handleItemSave);
}

let editingItemName = null;

function openItemModal(name = null) {
  editingItemName = name;
  itemModalTitle.textContent = name ? 'Edit Item' : 'Add Item';
  itemNameInput.value = name || '';
  itemImageInput.value = ''; // clear file input
  itemImagePreview.classList.add('hidden');
  itemImagePreview.src = '';

  // If editing, show current image
  if (name) {
    const imgUrl = config.images?.[currentContentTab]?.[name];
    if (imgUrl) {
      itemImagePreview.src = imgUrl;
      itemImagePreview.classList.remove('hidden');
    }
  }

  itemModal.classList.remove('hidden');
}

async function handleItemSave(e) {
  e.preventDefault();
  const newName = itemNameInput.value.trim();
  if (!newName) return;

  const file = itemImageInput.files[0];
  let imageUrl = null;

  // 1. Upload Image if selected
  if (file) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('type', currentContentTab);
    fd.append('name', newName); // Use new name for file association

    try {
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) imageUrl = data.url;
    } catch (err) {
      alert('Failed to upload image');
      return;
    }
  }

  // 2. Update Config
  // If editing and name changed, remove old entry
  if (editingItemName && editingItemName !== newName) {
    const idx = config[currentContentTab].indexOf(editingItemName);
    if (idx > -1) config[currentContentTab].splice(idx, 1);

    // Move image ref if not replaced
    if (config.images?.[currentContentTab]?.[editingItemName] && !imageUrl) {
      if (!config.images[currentContentTab]) config.images[currentContentTab] = {};
      config.images[currentContentTab][newName] = config.images[currentContentTab][editingItemName];
      delete config.images[currentContentTab][editingItemName];
    }
  }

  // Add new name if not exists
  if (!config[currentContentTab]) config[currentContentTab] = [];
  if (!config[currentContentTab].includes(newName)) {
    config[currentContentTab].push(newName);
  }

  // Update image path if uploaded
  if (imageUrl) {
    if (!config.images) config.images = {};
    if (!config.images[currentContentTab]) config.images[currentContentTab] = {};
    config.images[currentContentTab][newName] = imageUrl;
  }

  // Save Config
  await saveConfig(config);
  itemModal.classList.add('hidden');
  loadContent();
}

async function deleteItem(name) {
  if (!confirm(`Delete "${name}"?`)) return;

  const idx = config[currentContentTab].indexOf(name);
  if (idx > -1) config[currentContentTab].splice(idx, 1);

  if (config.images?.[currentContentTab]?.[name]) {
    delete config.images[currentContentTab][name];
  }

  await saveConfig(config);
  loadContent();
}

async function saveConfig(newConfig) {
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig)
    });
    const data = await res.json();
    if (!data.success) throw new Error('Save failed');
  } catch (err) {
    alert('Failed to save changes');
    console.error(err);
  }
}

function formatTitle(str) {
  // Handle special cases or just generic camelCase to Title Case
  const result = str.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
  return result;
}

// --- Modals ---
function setupModals() {
  document.querySelectorAll('.close-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      orderModal.classList.add('hidden');
      itemModal.classList.add('hidden');
    });
  });
}

window.addEventListener('DOMContentLoaded', init);
