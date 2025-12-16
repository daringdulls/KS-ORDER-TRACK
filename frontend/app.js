// Kingsports frontend app.js

const API_BASE = '/api';
let initialData = null;

const FABRIC_IMAGES = {};
const NECK_IMAGES = {};
const PRINT_CUT_IMAGES = {};

const sizeOptions = ['2XS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL'];

function el(id) { return document.getElementById(id) }

async function init() {
  // Wizard Navigation
  bindWizard();

  // Size Chart
  document.getElementById('viewSizeChart').addEventListener('click', () => {
    window.open('https://drive.google.com/file/d/1jpHnkVIHqyHII_62iL_2x_B-TK5xnMJM/view?usp=sharing', '_blank');
  });

  // fetch init data
  try {
    const res = await fetch(API_BASE + '/init');
    initialData = await res.json();
  } catch (err) {
    console.error('Failed to load init', err);
    showToast('Failed to load initial data', 'error');
    initialData = { jerseyTypes: [], sleeveTypes: [], shortsOptions: [], neckTypes: [], fabrics: [], printCuts: [], termsText: '' };
  }

  populateSelect('fabricSelect', initialData.fabrics);
  populateSelect('neckSelect', initialData.neckTypes);
  populateSelect('printCutSelect', initialData.printCuts);

  // Populate images maps
  if (initialData.images) {
    Object.assign(FABRIC_IMAGES, initialData.images.fabrics || {});
    Object.assign(NECK_IMAGES, initialData.images.neckTypes || {});
    Object.assign(PRINT_CUT_IMAGES, initialData.images.printCuts || {});
  }

  el('termsText').value = initialData.termsText || '';

  // add one default row per section
  const sections = ['Player', 'Officials', 'Corporate/Uniforms', 'Supporters', 'Extra Items'];
  sections.forEach(s => addRow(s));

  // attach add row buttons
  document.querySelectorAll('.add-row-btn').forEach(b => {
    b.addEventListener('click', (e) => { const s = b.getAttribute('data-section'); addRow(s); });
  });

  // attach submit
  el('submitOrderBtn').addEventListener('click', submitOrder);

  // multi-select change previews
  el('fabricSelect').addEventListener('change', () => {
    updatePreview('fabricSelect', 'fabricPreview', FABRIC_IMAGES);
    // Also update main fabric image preview
    const sel = el('fabricSelect');
    const imgPreview = el('fabricImagePreview');
    if (sel && imgPreview) {
      const val = sel.value;
      const url = FABRIC_IMAGES[val];
      if (url) {
        imgPreview.src = url;
        imgPreview.classList.remove('hidden');
      } else {
        imgPreview.classList.add('hidden');
        imgPreview.src = '';
      }
    }
  });
  el('neckSelect').addEventListener('change', () => updatePreview('neckSelect', 'neckPreview', NECK_IMAGES));
  el('printCutSelect').addEventListener('change', () => updatePreview('printCutSelect', 'printCutPreview', PRINT_CUT_IMAGES));

  // Real-time validation listeners
  const requiredFields = ['teamName', 'contactNumber', 'expectedDeliveryDate'];
  requiredFields.forEach(id => {
    const inp = el(id);
    if (inp) {
      inp.addEventListener('input', () => {
        if (inp.value.trim()) {
          inp.classList.remove('error');
        }
      });
    }
  });

  recalcSummary();
}

function bindWizard() {
  document.querySelectorAll('.next-step').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextStep = btn.getAttribute('data-next');
      if (validateStep(parseInt(nextStep) - 1)) {
        goToStep(nextStep);
      }
    });
  });

  document.querySelectorAll('.prev-step').forEach(btn => {
    btn.addEventListener('click', () => {
      const prevStep = btn.getAttribute('data-prev');
      goToStep(prevStep);
    });
  });
}

function goToStep(stepNum) {
  document.querySelectorAll('.wizard-step').forEach(s => s.classList.remove('active', 'hidden'));
  document.querySelectorAll('.wizard-step').forEach(s => s.classList.add('hidden'));

  const target = document.getElementById(`step-${stepNum}`);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
  }

  // Update indicator
  document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
  const ind = document.querySelector(`.step[data-step="${stepNum}"]`);
  if (ind) ind.classList.add('active');

  // If going to review step, recalc summary
  if (stepNum == 3) {
    recalcSummary();
  }
}

function validateStep(stepNum) {
  if (stepNum === 1) {
    const required = ['teamName', 'contactNumber', 'expectedDeliveryDate'];
    let valid = true;
    required.forEach(id => {
      const inp = el(id);
      if (!inp.value.trim()) {
        inp.classList.add('error');
        valid = false;
      } else {
        inp.classList.remove('error');
      }
    });
    if (!valid) showToast('Please fill in all required fields.', 'error');
    return valid;
  }
  return true;
}

function populateSelect(id, items) {
  const s = el(id);
  if (!s) return;
  s.innerHTML = '';
  items.forEach(it => {
    const o = document.createElement('option');
    o.value = it;
    o.textContent = it;
    s.appendChild(o);
  });
}

function updatePreview(selectId, previewId, imagesMap) {
  const sel = el(selectId);
  const prv = el(previewId);
  if (!sel || !prv) return;
  const vals = Array.from(sel.selectedOptions).map(o => o.value);
  prv.innerHTML = '';
  if (vals.length === 0) {
    prv.innerHTML = '<span class="text-muted">Preview</span>';
    return;
  }
  const first = vals[0];
  const imgUrl = imagesMap[first] || '';
  if (imgUrl) {
    const img = document.createElement('img'); img.src = imgUrl; prv.appendChild(img);
  } else {
    prv.innerHTML = '<span class="text-muted">No image</span>';
  }
}

function addRow(section) {
  const table = document.querySelector(`table.items-table[data-section="${section}"] tbody`);
  if (!table) return;
  const row = document.createElement('tr');
  const idx = table.querySelectorAll('tr').length + 1;

  if (section === 'Extra Items') {
    row.innerHTML = `
      <td class="sl-cell">${idx}</td>
      <td>${createSelectHTML('extra-item-select', initialData.extraItems || [])}</td>
      <td><input type="number" class="qty-input" value="1" min="1" style="width: 60px"/></td>
      <td>${createSelectHTML('size-select', sizeOptions)}</td>
      <td><input class="remarks-input"/></td>
      <td class="center"><button class="remove-row-btn">×</button></td>
    `;
  } else {
    row.innerHTML = `
      <td class="sl-cell">${idx}</td>
      <td><input class="name-input"/></td>
      <td><input class="no-input"/></td>
      <td>${createSelectHTML('size-select', sizeOptions)}</td>
      <td>${createSelectHTML('type-select', initialData.jerseyTypes || [])}</td>
      <td>${createSelectHTML('sleeve-select', initialData.sleeveTypes || [])}</td>
      <td>${createSelectHTML('shorts-select', initialData.shortsOptions || [])}</td>
      <td>${createSelectHTML('neck-select', initialData.neckTypes || [])}</td>
      <td>${createSelectHTML('gk-select', ['Yes', 'No'])}</td>
      <td><input class="remarks-input"/></td>
      <td class="center"><button class="remove-row-btn">×</button></td>
    `;
  }

  table.appendChild(row);

  // attach events
  row.querySelectorAll('input, select').forEach(inp => inp.addEventListener('change', recalcSummary));
  row.querySelector('.remove-row-btn').addEventListener('click', () => { row.remove(); refreshSL(table); recalcSummary(); });

  recalcSummary();
}

// collapse toggles
document.addEventListener('click', function (e) {
  if (e.target && e.target.closest('.collapsible-header')) {
    const header = e.target.closest('.collapsible-header');
    const collapsible = header.parentElement;
    const btn = header.querySelector('.toggle-btn');

    collapsible.classList.toggle('collapsed');
    // update button text
    if (btn) btn.textContent = collapsible.classList.contains('collapsed') ? '+' : '−';
  }
});

function createSelectHTML(cls, items) {
  let html = `<select class="${cls}">`;
  html += `<option value="">-</option>`;
  items.forEach(it => { html += `<option value="${it}">${it}</option>` });
  html += `</select>`;
  return html;
}

function refreshSL(tbody) {
  tbody.querySelectorAll('tr').forEach((r, i) => { const sl = r.querySelector('.sl-cell'); if (sl) sl.textContent = i + 1; });
}

function collectRows() {
  const sections = ['Player', 'Officials', 'Corporate/Uniforms', 'Supporters', 'Extra Items'];
  const items = [];
  sections.forEach(section => {
    const rows = document.querySelectorAll(`table.items-table[data-section="${section}"] tbody tr`);
    rows.forEach((r, i) => {
      if (section === 'Extra Items') {
        const itemType = r.querySelector('.extra-item-select').value;
        const qty = r.querySelector('.qty-input').value;
        const size = r.querySelector('.size-select').value;
        const remarks = r.querySelector('.remarks-input').value.trim();

        if (!itemType) return;

        items.push({
          section,
          slNo: i + 1,
          type: 'Extra Item',
          name: itemType,
          quantity: qty,
          size: size,
          details: remarks
        });
      } else {
        const name = r.querySelector('.name-input').value.trim();
        const no = r.querySelector('.no-input').value.trim();
        const size = r.querySelector('.size-select').value;
        const type = r.querySelector('.type-select').value;
        const sleeve = r.querySelector('.sleeve-select').value;
        const shorts = r.querySelector('.shorts-select').value;
        const neck = r.querySelector('.neck-select').value;
        const gk = r.querySelector('.gk-select').value;
        const remarks = r.querySelector('.remarks-input').value.trim();

        if (name === '' && no === '' && size === '') return; // skip empty

        items.push({
          section,
          slNo: i + 1,
          jerseyName: name,
          jerseyNo: no,
          jerseySize: size,
          jerseyType: type,
          sleeveType: sleeve,
          shorts,
          neckType: neck,
          goalkeeper: gk === 'Yes' ? 'Yes' : 'No',
          remarks
        });
      }
    });
  });
  return items;
}

function recalcSummary() {
  const items = collectRows();
  el('totalItems').textContent = items.length;
  el('totalShorts').textContent = items.filter(it => it.shorts === 'Yes').length;
  el('totalGK').textContent = items.filter(it => it.goalkeeper === 'Yes').length;

  const sizeMap = {};
  items.forEach(it => { if (it.jerseySize) { sizeMap[it.jerseySize] = (sizeMap[it.jerseySize] || 0) + 1; } });
  const breakdown = Object.keys(sizeMap).sort((a, b) => sizeOptions.indexOf(a) - sizeOptions.indexOf(b)).map(k => `${k}: ${sizeMap[k]}`).join(' | ');
  el('sizeBreakdown').textContent = breakdown || '-';
}

async function submitOrder() {
  const items = collectRows();
  if (items.length === 0) { showToast('Please add at least one item', 'error'); return; }
  if (!el('agreeTerms').checked) { showToast('You must agree to the terms and conditions', 'error'); return; }

  const btn = el('submitOrderBtn');
  const originalText = btn.textContent;

  el('submitStatus').textContent = 'Submitting...';
  btn.disabled = true;
  btn.textContent = 'Submitting...';

  const payload = {
    summary: {
      teamName: el('teamName').value.trim(),
      contactNumber: el('contactNumber').value.trim(),
      island: el('island').value.trim(),
      tournamentType: el('tournamentType').value.trim(),
      tournamentName: el('tournamentName').value.trim(),
      tournamentStartDate: el('tournamentStartDate').value,
      expectedDeliveryDate: el('expectedDeliveryDate').value
    },
    options: {
      fabric: Array.from(el('fabricSelect').selectedOptions).map(o => o.value).join(','),
      neckType: Array.from(el('neckSelect').selectedOptions).map(o => o.value).join(','),
      printCut: Array.from(el('printCutSelect').selectedOptions).map(o => o.value).join(',')
    },
    items,
    termsAccepted: el('agreeTerms').checked
  };

  try {
    const res = await fetch(API_BASE + '/save-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });

    let data = null;
    try {
      data = await res.json();
    } catch (jsonErr) {
      const txt = await res.text();
      console.error('Non-JSON response from server:', txt);
      if (!res.ok) {
        throw new Error(txt || res.statusText || 'Server error');
      }
    }

    if (!res.ok) {
      const msg = (data && data.message) ? data.message : (res.statusText || 'Server error');
      throw new Error(msg);
    }

    if (!data || !data.success) {
      throw new Error((data && data.message ? data.message : 'Unknown error'));
    }

    el('submitStatus').textContent = '';
    el('submitResult').innerHTML = `Order saved. ID: ${data.orderId} | Items: ${data.totalItems}` + (data.pdfUrl ? ` <a href="${data.pdfUrl}" target="_blank">Open order PDF</a>` : '');
    el('submitResult').className = 'submit-result success';

    showToast('Order submitted successfully! Order ID: ' + data.orderId, 'success');

    // Reset form or redirect? For now just leave it.

  } catch (err) {
    console.error(err);
    el('submitStatus').textContent = '';
    btn.disabled = false;
    btn.textContent = originalText;
    el('submitResult').textContent = 'Failed: ' + err.message;
    el('submitResult').className = 'submit-result error';
    showToast('Submission failed: ' + err.message, 'error');
  }
}

// Toast Notification System
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  let icon = 'ℹ️';
  if (type === 'success') icon = '✅';
  if (type === 'error') icon = '⚠️';

  toast.innerHTML = `
    <span class="toast-icon">${icon}</span>
    <span class="toast-message">${message}</span>
    <button class="toast-close">×</button>
  `;

  container.appendChild(toast);

  // Close button
  toast.querySelector('.toast-close').addEventListener('click', () => {
    toast.style.animation = 'fadeOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  });

  // Auto dismiss
  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.animation = 'fadeOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }
  }, 5000);
}

window.addEventListener('DOMContentLoaded', init);
