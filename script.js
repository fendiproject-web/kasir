const STORAGE_KEY = 'smartpos_data_v1';

const defaultData = {
  settings: {
    storeName: 'SmartPOS Fresh & Mart',
    storeAddress: 'Jl. Green Valley No. 28 • WA: 0812-3456-7890',
    taxRate: 11,
    branch: 'Cabang Pusat',
    printer: true,
    scanner: true,
    drawer: true
  },
  products: [
    { id: 1, name: 'Salad Salmon Teriyaki', barcode: '899001', category: 'Makanan', unit: 'porsi', cost: 22000, price: 35000, stock: 18, expiry: '2026-12-05', icon: 'fa-bowl-food' },
    { id: 2, name: 'Alpukat Mentega Organik', barcode: '899002', category: 'Produk Segar', unit: 'kg', cost: 18000, price: 28000, stock: 24, expiry: '2026-12-03', icon: 'fa-seedling' },
    { id: 3, name: 'Burger Beef Cheese', barcode: '899003', category: 'Makanan', unit: 'pcs', cost: 14000, price: 22000, stock: 15, expiry: '2026-12-02', icon: 'fa-burger' },
    { id: 4, name: 'Matcha Latte Dingin', barcode: '899004', category: 'Minuman', unit: 'pcs', cost: 9000, price: 18000, stock: 30, expiry: '2026-12-10', icon: 'fa-mug-hot' },
    { id: 5, name: 'Beras Premium 5kg', barcode: '899005', category: 'Sembako', unit: 'pcs', cost: 64000, price: 75000, stock: 4, expiry: '2027-06-01', icon: 'fa-wheat-awn' },
    { id: 6, name: 'Roti Gandum Artisan', barcode: '899006', category: 'Snack', unit: 'pcs', cost: 11000, price: 17500, stock: 12, expiry: '2026-12-01', icon: 'fa-bread-slice' }
  ],
  customers: [
    { id: 101, name: 'Budi Santoso', phone: '081298765432', points: 120, discount: 5, debt: 0, totalSpent: 450000 },
    { id: 102, name: 'Siti Aminah', phone: '085711223344', points: 85, discount: 5, debt: 35000, totalSpent: 280000 }
  ],
  staff: [
    { id: 1, name: 'Rina Melati', role: 'Kasir', shift: 'Shift Pagi (08:00 - 16:00)', present: true },
    { id: 2, name: 'Andi Pratama', role: 'Supervisor', shift: 'Shift Sore (15:00 - 23:00)', present: false }
  ],
  attendance: [
    { time: 'Hari ini, 07:55', name: 'Rina Melati', status: 'Absen Masuk & Buka Kas' }
  ],
  shift: {
    active: true,
    cashier: 'Rina Melati',
    startingCash: 500000
  },
  transactions: [],
  expenses: [
    { id: 1, title: 'Beli Kemasan & Kantong Paperbag', amount: 45000, date: new Date().toISOString() }
  ]
};

let appData = null;
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  appData = saved ? JSON.parse(saved) : structuredClone(defaultData);
} catch (err) {
  appData = structuredClone(defaultData);
}

let cart = [];
let selectedCategory = 'Semua';
let promoDiscountPercent = 0;
let selectedPaymentMethod = 'Tunai';
let lastReceiptData = null;

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
  } catch (e) {
    console.warn('Storage error:', e);
  }
}

function formatRp(num) {
  return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
}

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ==================== NAVIGASI TAB BAWAH ====================
function switchTab(tabName) {
  const targetSection = document.getElementById(`tab-${tabName}`);
  if (!targetSection) return;

  document.querySelectorAll('.tab-view').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(btn => btn.classList.remove('active'));

  targetSection.classList.add('active');
  const activeNav = document.querySelector(`.nav-pill[data-tab="${tabName}"]`);
  if (activeNav) activeNav.classList.add('active');

  // Tutup drawer keranjang bila pindah tab di HP
  const cartPanel = document.getElementById('cartPanel');
  if (cartPanel) cartPanel.classList.remove('open');

  // Scroll ke atas agar rapi di HP
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (tabName === 'pos') {
    renderCategories();
    renderProducts();
    updateDashboardBanners();
  } else if (tabName === 'products') {
    renderInventoryTable();
  } else if (tabName === 'reports') {
    renderReports('today');
  } else if (tabName === 'customers') {
    renderCustomers();
  } else if (tabName === 'staff') {
    renderStaff();
  } else if (tabName === 'settings') {
    loadSettingsForm();
  }
}

function bindBottomNavEvents() {
  document.querySelectorAll('.nav-pill').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const tab = btn.getAttribute('data-tab');
      if (tab) switchTab(tab);
    });
  });
}

function toggleCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (panel) panel.classList.toggle('open');
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('open');
  if (id === 'shiftModal') updateShiftModalUI();
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('open');
}

// ==================== POS: KATEGORI, PRODUK & KERANJANG ====================
function renderCategories() {
  const categories = [
    { name: 'Semua', icon: 'fa-border-all' },
    { name: 'Makanan', icon: 'fa-utensils' },
    { name: 'Minuman', icon: 'fa-mug-saucer' },
    { name: 'Produk Segar', icon: 'fa-leaf' },
    { name: 'Sembako', icon: 'fa-basket-shopping' },
    { name: 'Snack', icon: 'fa-cookie-bite' }
  ];

  const container = document.getElementById('categoryList');
  if (!container) return;

  container.innerHTML = categories.map(cat => `
    <button type="button" class="cat-chip ${selectedCategory === cat.name ? 'active' : ''}" onclick="selectCategory('${cat.name}')">
      <i class="fa-solid ${cat.icon}"></i>
      <span>${cat.name}</span>
    </button>
  `).join('');
}

function selectCategory(cat) {
  selectedCategory = cat;
  renderCategories();
  renderProducts();
}

function handleSearch() {
  const input = document.getElementById('searchInput');
  const q = input ? input.value.trim().toLowerCase() : '';
  const exactBarcode = appData.products.find(p => p.barcode.toLowerCase() === q && q.length >= 5);
  if (exactBarcode) {
    addToCart(exactBarcode.id);
    input.value = '';
    showToast(`Barcode terdeteksi: ${exactBarcode.name}`);
    renderProducts();
    return;
  }
  renderProducts();
}

function simulateBarcodeScan() {
  if (!appData.products.length) return;
  const randomProd = appData.products[Math.floor(Math.random() * appData.products.length)];
  addToCart(randomProd.id);
  showToast(`Scan Barcode (${randomProd.barcode}): +1 ${randomProd.name}`);
}

function renderProducts() {
  const input = document.getElementById('searchInput');
  const q = input ? input.value.trim().toLowerCase() : '';
  const filtered = appData.products.filter(p => {
    const matchCat = selectedCategory === 'Semua' || p.category === selectedCategory;
    const matchQuery = p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  const countLabel = document.getElementById('productCountLabel');
  if (countLabel) countLabel.textContent = `${filtered.length} Item`;

  const grid = document.getElementById('productGrid');
  if (!grid) return;

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column: 1/-1"><i class="fa-solid fa-box-open"></i><p>Produk tidak ditemukan</p></div>`;
    return;
  }

  grid.innerHTML = filtered.map(p => `
    <div class="product-card">
      <div>
        <div class="prod-thumb">
          <span class="stock-pill ${p.stock <= 5 ? 'low' : ''}">Stok: ${p.stock} ${p.unit}</span>
          <i class="fa-solid ${p.icon || 'fa-box'}"></i>
        </div>
        <div class="prod-title">${p.name}</div>
        <div class="prod-meta">${p.category} • #${p.barcode}</div>
      </div>
      <div class="prod-footer">
        <span class="prod-price">${formatRp(p.price)}</span>
        <button type="button" class="btn-add-circle" onclick="addToCart(${p.id})" ${p.stock <= 0 ? 'disabled' : ''}>
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
    </div>
  `).join('');
}

function addToCart(productId) {
  if (!appData.shift.active) {
    showToast('Shift sedang tutup! Buka shift terlebih dahulu.');
    openModal('shiftModal');
    return;
  }

  const product = appData.products.find(p => p.id === productId);
  if (!product || product.stock <= 0) {
    showToast('Stok produk habis!');
    return;
  }

  const existing = cart.find(item => item.id === productId);
  if (existing) {
    if (existing.qty >= product.stock) {
      showToast('Melebihi stok tersedia!');
      return;
    }
    existing.qty += 1;
  } else {
    cart.push({ ...product, qty: 1 });
  }

  renderCart();
  showToast(`+${product.name} masuk keranjang`);
}

function updateCartQty(productId, delta) {
  const index = cart.findIndex(item => item.id === productId);
  if (index === -1) return;

  const product = appData.products.find(p => p.id === productId);
  const newQty = cart[index].qty + delta;

  if (newQty <= 0) {
    cart.splice(index, 1);
  } else if (product && newQty > product.stock) {
    showToast('Stok maksimal tercapai');
    return;
  } else {
    cart[index].qty = newQty;
  }

  renderCart();
}

function clearCart() {
  cart = [];
  promoDiscountPercent = 0;
  const promoInput = document.getElementById('promoCodeInput');
  if (promoInput) promoInput.value = '';
  renderCart();
}

function applyPromoCode() {
  const code = document.getElementById('promoCodeInput').value.trim().toUpperCase();
  if (code === 'HEMAT10' || code === 'WELCOME10') {
    promoDiscountPercent = 10;
    showToast('Kode promo diskon 10% diterapkan!');
  } else if (code === 'DISKON20') {
    promoDiscountPercent = 20;
    showToast('Kode promo diskon 20% diterapkan!');
  } else {
    promoDiscountPercent = 0;
    showToast('Kode promo tidak valid (Coba: HEMAT10)');
  }
  updateCartTotals();
}

function calculateCartNumbers() {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const custSelect = document.getElementById('cartCustomerSelect');
  const custId = custSelect ? custSelect.value : '';
  const customer = appData.customers.find(c => c.id == custId);

  const memberDiscPercent = customer ? customer.discount : 0;
  const totalDiscPercent = Math.min(promoDiscountPercent + memberDiscPercent, 80);
  const discountAmount = Math.round(subtotal * (totalDiscPercent / 100));

  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const taxRate = Number(appData.settings.taxRate) || 0;
  const taxAmount = Math.round(afterDiscount * (taxRate / 100));
  const grandTotal = afterDiscount + taxAmount;

  return { subtotal, discountAmount, taxAmount, grandTotal, customer };
}

function updateCartTotals() {
  const { subtotal, discountAmount, taxAmount, grandTotal } = calculateCartNumbers();
  document.getElementById('taxRateLabel').textContent = appData.settings.taxRate;
  document.getElementById('summarySubtotal').textContent = formatRp(subtotal);
  document.getElementById('summaryTax').textContent = formatRp(taxAmount);
  document.getElementById('summaryDiscount').textContent = `- ${formatRp(discountAmount)}`;
  document.getElementById('summaryTotal').textContent = formatRp(grandTotal);
  document.getElementById('payBtnAmount').textContent = formatRp(grandTotal);
}

function renderCart() {
  const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);
  const badge = document.getElementById('mobileCartCount');
  if (badge) badge.textContent = totalItems;

  const container = document.getElementById('cartItemsContainer');
  if (!container) return;

  if (!cart.length) {
    container.innerHTML = `<div class="empty-state"><i class="fa-solid fa-basket-shopping"></i><p>Belum ada produk dipilih</p></div>`;
  } else {
    container.innerHTML = cart.map(item => `
      <div class="cart-item-card">
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <span>${formatRp(item.price)} x ${item.qty} = ${formatRp(item.price * item.qty)}</span>
        </div>
        <div class="qty-controls">
          <button type="button" class="qty-btn" onclick="updateCartQty(${item.id}, -1)">-</button>
          <strong>${item.qty}</strong>
          <button type="button" class="qty-btn plus" onclick="updateCartQty(${item.id}, 1)">+</button>
        </div>
      </div>
    `).join('');
  }

  updateCartTotals();
}

// ==================== CHECKOUT & PEMBAYARAN ====================
function openCheckoutModal() {
  if (!cart.length) {
    showToast('Pilih minimal 1 produk terlebih dahulu!');
    return;
  }
  const { grandTotal } = calculateCartNumbers();
  document.getElementById('modalTotalPay').textContent = formatRp(grandTotal);
  document.getElementById('cashReceivedInput').value = grandTotal;
  calculateChange();
  selectPaymentMethod('Tunai', document.querySelector('.pay-method[data-method="Tunai"]'));
  openModal('checkoutModal');
}

function selectPaymentMethod(method, btnEl) {
  selectedPaymentMethod = method;
  document.querySelectorAll('.pay-method').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const cashSec = document.getElementById('cashPaymentSection');
  const digSec = document.getElementById('digitalPaymentSection');
  const note = document.getElementById('digitalPaymentNote');

  if (method === 'Tunai') {
    cashSec.classList.remove('hidden');
    digSec.classList.add('hidden');
  } else {
    cashSec.classList.add('hidden');
    digSec.classList.remove('hidden');
    note.textContent = method === 'Piutang / Kasbon'
      ? 'Transaksi akan dicatat sebagai piutang pelanggan. Pastikan nama member sudah dipilih.'
      : `Silakan proses pembayaran via ${method} sebelum mencetak struk.`;
  }
}

function setExactCash() {
  const { grandTotal } = calculateCartNumbers();
  document.getElementById('cashReceivedInput').value = grandTotal;
  calculateChange();
}

function addCashNominal(amount) {
  const current = Number(document.getElementById('cashReceivedInput').value) || 0;
  document.getElementById('cashReceivedInput').value = current + amount;
  calculateChange();
}

function calculateChange() {
  const { grandTotal } = calculateCartNumbers();
  const received = Number(document.getElementById('cashReceivedInput').value) || 0;
  const change = received - grandTotal;
  const display = document.getElementById('cashChangeDisplay');
  display.textContent = change >= 0 ? formatRp(change) : `Kurang ${formatRp(Math.abs(change))}`;
  display.style.color = change >= 0 ? 'var(--green-dark)' : 'var(--danger)';
}

function processTransaction() {
  const { subtotal, discountAmount, taxAmount, grandTotal, customer } = calculateCartNumbers();
  const received = selectedPaymentMethod === 'Tunai'
    ? (Number(document.getElementById('cashReceivedInput').value) || 0)
    : grandTotal;

  if (selectedPaymentMethod === 'Tunai' && received < grandTotal) {
    showToast('Nominal uang tunai masih kurang!');
    return;
  }

  if (selectedPaymentMethod === 'Piutang / Kasbon' && !customer) {
    showToast('Pilih pelanggan member terlebih dahulu untuk mencatat piutang!');
    return;
  }

  let totalCost = 0;
  cart.forEach(item => {
    const prod = appData.products.find(p => p.id === item.id);
    if (prod) {
      prod.stock = Math.max(0, prod.stock - item.qty);
      totalCost += (prod.cost || 0) * item.qty;
    }
  });

  if (customer) {
    customer.totalSpent += grandTotal;
    customer.points += Math.floor(grandTotal / 10000);
    if (selectedPaymentMethod === 'Piutang / Kasbon') {
      customer.debt += grandTotal;
    }
  }

  const trx = {
    id: 'INV-' + Date.now().toString().slice(-6),
    date: new Date().toISOString(),
    cashier: appData.shift.cashier,
    customerName: customer ? customer.name : 'Pelanggan Umum',
    items: [...cart],
    subtotal,
    discount: discountAmount,
    tax: taxAmount,
    total: grandTotal,
    cost: totalCost,
    method: selectedPaymentMethod,
    paid: received,
    change: selectedPaymentMethod === 'Tunai' ? received - grandTotal : 0,
    status: selectedPaymentMethod === 'Piutang / Kasbon' ? 'Belum Lunas' : 'Lunas'
  };

  appData.transactions.unshift(trx);
  saveData();

  closeModal('checkoutModal');
  document.getElementById('cartPanel').classList.remove('open');
  clearCart();
  renderProducts();
  updateDashboardBanners();
  showReceipt(trx);
}

function showReceipt(trx) {
  lastReceiptData = trx;
  const dateStr = new Date(trx.date).toLocaleString('id-ID');
  const itemsHtml = trx.items.map(i => `
    <div>${i.name}</div>
    <div style="display:flex;justify-content:space-between;">
      <span>${i.qty} x ${i.price.toLocaleString('id-ID')}</span>
      <span>${(i.qty * i.price).toLocaleString('id-ID')}</span>
    </div>
  `).join('');

  document.getElementById('receiptContent').innerHTML = `
    <div style="text-align:center;margin-bottom:8px;">
      <strong>${appData.settings.storeName}</strong><br/>
      <small>${appData.settings.storeAddress}</small>
    </div>
    <hr style="border:none;border-top:1px dashed #999;margin:6px 0;"/>
    <div>No: ${trx.id}</div>
    <div>Tgl: ${dateStr}</div>
    <div>Kasir: ${trx.cashier}</div>
    <div>Plg: ${trx.customerName}</div>
    <hr style="border:none;border-top:1px dashed #999;margin:6px 0;"/>
    ${itemsHtml}
    <hr style="border:none;border-top:1px dashed #999;margin:6px 0;"/>
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${formatRp(trx.subtotal)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Diskon</span><span>-${formatRp(trx.discount)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Pajak</span><span>${formatRp(trx.tax)}</span></div>
    <div style="display:flex;justify-content:space-between;font-weight:bold;margin-top:4px;"><span>TOTAL</span><span>${formatRp(trx.total)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Bayar (${trx.method})</span><span>${formatRp(trx.paid)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Kembali</span><span>${formatRp(trx.change)}</span></div>
    <hr style="border:none;border-top:1px dashed #999;margin:8px 0;"/>
    <div style="text-align:center;">Terima kasih telah berbelanja!</div>
  `;
  openModal('receiptModal');
}

function shareReceiptWA() {
  if (!lastReceiptData) return;
  const text = `*Struk ${appData.settings.storeName}*%0ANo: ${lastReceiptData.id}%0ATotal: ${formatRp(lastReceiptData.total)}%0AMetode: ${lastReceiptData.method}%0AStatus: ${lastReceiptData.status}`;
  window.open(`https://wa.me/?text=${text}`, '_blank');
}

// ==================== PRODUK & STOK ====================
function renderInventoryTable() {
  const today = new Date();
  let lowStockCount = 0;
  let expiringCount = 0;

  const tbody = document.getElementById('inventoryTableBody');
  tbody.innerHTML = appData.products.map(p => {
    if (p.stock <= 5) lowStockCount++;
    const expDate = p.expiry ? new Date(p.expiry) : null;
    const daysToExp = expDate ? Math.ceil((expDate - today) / (1000 * 60 * 60 * 24)) : 999;
    if (daysToExp <= 7) expiringCount++;

    return `
      <tr>
        <td><strong>${p.name}</strong><br/><small class="text-muted">SKU: ${p.barcode}</small></td>
        <td>${p.category} (${p.unit})</td>
        <td>${formatRp(p.cost)}</td>
        <td><strong>${formatRp(p.price)}</strong></td>
        <td><span class="badge ${p.stock <= 5 ? 'badge-danger' : 'badge-success'}">${p.stock} ${p.unit}</span></td>
        <td><span class="badge ${daysToExp <= 7 ? 'badge-warning' : 'badge-success'}">${p.expiry || '-'}</span></td>
        <td>
          <button type="button" class="btn-outline-sm" onclick="openProductFormModal(${p.id})"><i class="fa-solid fa-pen"></i></button>
          <button type="button" class="btn-outline-sm" style="color:var(--danger)" onclick="deleteProduct(${p.id})"><i class="fa-solid fa-trash"></i></button>
        </td>
      </tr>
    `;
  }).join('');

  document.getElementById('statTotalSku').textContent = appData.products.length;
  document.getElementById('statLowStock').textContent = lowStockCount;
  document.getElementById('statExpiring').textContent = expiringCount;
}

function openProductFormModal(id = null) {
  if (id) {
    const p = appData.products.find(item => item.id === id);
    document.getElementById('productModalTitle').textContent = 'Edit Produk';
    document.getElementById('prodId').value = p.id;
    document.getElementById('prodName').value = p.name;
    document.getElementById('prodBarcode').value = p.barcode;
    document.getElementById('prodCategory').value = p.category;
    document.getElementById('prodUnit').value = p.unit;
    document.getElementById('prodCost').value = p.cost;
    document.getElementById('prodPrice').value = p.price;
    document.getElementById('prodStock').value = p.stock;
    document.getElementById('prodExpiry').value = p.expiry;
  } else {
    document.getElementById('productModalTitle').textContent = 'Tambah Produk Baru';
    document.getElementById('prodId').value = '';
    document.getElementById('prodName').value = '';
    document.getElementById('prodBarcode').value = '899' + Math.floor(100 + Math.random() * 900);
    document.getElementById('prodCost').value = '';
    document.getElementById('prodPrice').value = '';
    document.getElementById('prodStock').value = '20';
    document.getElementById('prodExpiry').value = '';
  }
  openModal('productModal');
}

function saveProduct() {
  const id = document.getElementById('prodId').value;
  const name = document.getElementById('prodName').value.trim();
  const barcode = document.getElementById('prodBarcode').value.trim();
  const category = document.getElementById('prodCategory').value;
  const unit = document.getElementById('prodUnit').value;
  const cost = Number(document.getElementById('prodCost').value) || 0;
  const price = Number(document.getElementById('prodPrice').value) || 0;
  const stock = Number(document.getElementById('prodStock').value) || 0;
  const expiry = document.getElementById('prodExpiry').value;

  if (!name || price <= 0) {
    showToast('Nama produk dan harga jual wajib diisi!');
    return;
  }

  if (id) {
    const idx = appData.products.findIndex(p => p.id == id);
    if (idx !== -1) {
      appData.products[idx] = { ...appData.products[idx], name, barcode, category, unit, cost, price, stock, expiry };
    }
  } else {
    appData.products.push({
      id: Date.now(),
      name, barcode, category, unit, cost, price, stock, expiry,
      icon: 'fa-box-open'
    });
  }

  saveData();
  closeModal('productModal');
  renderProducts();
  renderInventoryTable();
  showToast('Data produk berhasil disimpan!');
}

function deleteProduct(id) {
  appData.products = appData.products.filter(p => p.id !== id);
  saveData();
  renderProducts();
  renderInventoryTable();
  showToast('Produk dihapus');
}

// ==================== LAPORAN ====================
function filterReports(period, btnEl) {
  if (btnEl) {
    document.querySelectorAll('.filter-pills .pill').forEach(p => p.classList.remove('active'));
    btnEl.classList.add('active');
  }
  renderReports(period);
}

function renderReports(period = 'today') {
  const now = new Date();
  const filteredTrx = appData.transactions.filter(t => {
    const d = new Date(t.date);
    if (period === 'today') return d.toDateString() === now.toDateString();
    if (period === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    return true;
  });

  const omzet = filteredTrx.reduce((s, t) => s + t.total, 0);
  const cogs = filteredTrx.reduce((s, t) => s + (t.cost || 0), 0);
  const totalExpense = appData.expenses.reduce((s, e) => s + e.amount, 0);
  const totalReceivable = appData.customers.reduce((s, c) => s + (c.debt || 0), 0);

  document.getElementById('repOmzet').textContent = formatRp(omzet);
  document.getElementById('repProfit').textContent = formatRp(omzet - cogs);
  document.getElementById('repExpense').textContent = formatRp(totalExpense);
  document.getElementById('repReceivable').textContent = formatRp(totalReceivable);

  const productSalesMap = {};
  filteredTrx.forEach(t => {
    t.items.forEach(i => {
      productSalesMap[i.name] = (productSalesMap[i.name] || 0) + i.qty;
    });
  });

  const topProducts = Object.entries(productSalesMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById('topProductsList').innerHTML = topProducts.length
    ? topProducts.map(([name, qty]) => `<div class="list-item-row"><strong>${name}</strong><span class="badge badge-success">${qty} terjual</span></div>`).join('')
    : '<p class="text-muted">Belum ada data penjualan pada periode ini.</p>';

  document.getElementById('expenseList').innerHTML = appData.expenses.map(e => `
    <div class="list-item-row">
      <span>${e.title}</span>
      <strong class="text-orange">-${formatRp(e.amount)}</strong>
    </div>
  `).join('');

  const tbody = document.getElementById('transactionHistoryBody');
  tbody.innerHTML = filteredTrx.length
    ? filteredTrx.map(t => `
      <tr>
        <td><strong>${t.id}</strong></td>
        <td>${new Date(t.date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</td>
        <td>${t.customerName}</td>
        <td>${t.method}</td>
        <td><strong>${formatRp(t.total)}</strong></td>
        <td><span class="badge ${t.status === 'Lunas' ? 'badge-success' : 'badge-danger'}">${t.status}</span></td>
        <td><button type="button" class="btn-outline-sm" onclick="openReceiptById('${t.id}')">Struk</button></td>
      </tr>
    `).join('')
    : `<tr><td colspan="7" class="text-center text-muted">Belum ada transaksi</td></tr>`;
}

function openReceiptById(trxId) {
  const trx = appData.transactions.find(t => t.id === trxId);
  if (trx) showReceipt(trx);
}

function saveExpense() {
  const title = document.getElementById('expTitle').value.trim();
  const amount = Number(document.getElementById('expAmount').value) || 0;
  if (!title || amount <= 0) return;

  appData.expenses.unshift({ id: Date.now(), title, amount, date: new Date().toISOString() });
  saveData();
  closeModal('expenseModal');
  document.getElementById('expTitle').value = '';
  document.getElementById('expAmount').value = '';
  renderReports('today');
  showToast('Pengeluaran berhasil dicatat');
}

// ==================== PELANGGAN (CRM) ====================
function renderCustomers() {
  const select = document.getElementById('cartCustomerSelect');
  if (select) {
    select.innerHTML = `<option value="">Pelanggan Umum (Walk-in)</option>` +
      appData.customers.map(c => `<option value="${c.id}">${c.name} (Disc ${c.discount}% • Poin ${c.points})</option>`).join('');
  }

  const grid = document.getElementById('customerGrid');
  if (!grid) return;

  grid.innerHTML = appData.customers.map(c => `
    <div class="cust-card">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h4>${c.name}</h4>
        <span class="badge badge-success">Disc ${c.discount}%</span>
      </div>
      <p class="text-muted" style="margin:4px 0 10px;"><i class="fa-solid fa-phone"></i> ${c.phone}</p>
      <div class="list-item-row" style="margin-bottom:6px;">
        <span>Poin Member</span><strong>${c.points} Poin</strong>
      </div>
      <div class="list-item-row" style="margin-bottom:6px;">
        <span>Total Belanja</span><strong>${formatRp(c.totalSpent)}</strong>
      </div>
      <div class="list-item-row">
        <span>Catatan Piutang</span>
        <strong class="${c.debt > 0 ? 'text-red' : 'text-green'}">${formatRp(c.debt)}</strong>
      </div>
      ${c.debt > 0 ? `<button type="button" class="btn-outline-sm w-100 mt-12" onclick="settleCustomerDebt(${c.id})">Lunasi Piutang</button>` : ''}
    </div>
  `).join('');
}

function saveCustomer() {
  const name = document.getElementById('custName').value.trim();
  const phone = document.getElementById('custPhone').value.trim();
  const discount = Number(document.getElementById('custDiscount').value) || 0;
  if (!name) return;

  appData.customers.push({ id: Date.now(), name, phone, points: 0, discount, debt: 0, totalSpent: 0 });
  saveData();
  closeModal('customerModal');
  document.getElementById('custName').value = '';
  document.getElementById('custPhone').value = '';
  renderCustomers();
  showToast('Pelanggan baru ditambahkan!');
}

function settleCustomerDebt(custId) {
  const c = appData.customers.find(item => item.id === custId);
  if (!c) return;
  c.debt = 0;
  saveData();
  renderCustomers();
  showToast(`Piutang ${c.name} telah dilunasi!`);
}

// ==================== KARYAWAN & SHIFT ====================
function renderStaff() {
  const staffContainer = document.getElementById('staffList');
  staffContainer.innerHTML = appData.staff.map(s => `
    <div class="list-item-row">
      <div>
        <strong>${s.name}</strong> <span class="badge badge-success">${s.role}</span>
        <div class="text-muted">${s.shift}</div>
      </div>
      <span class="badge ${s.present ? 'badge-success' : 'badge-warning'}">${s.present ? 'Hadir' : 'Off'}</span>
    </div>
  `).join('');

  const attContainer = document.getElementById('attendanceList');
  attContainer.innerHTML = appData.attendance.map(a => `
    <div class="list-item-row">
      <div><strong>${a.name}</strong><div class="text-muted">${a.status}</div></div>
      <small>${a.time}</small>
    </div>
  `).join('');

  const cashierSelect = document.getElementById('activeCashierSelect');
  cashierSelect.innerHTML = appData.staff.map(s => `<option value="${s.name}" ${s.name === appData.shift.cashier ? 'selected' : ''}>${s.name} (${s.role})</option>`).join('');
}

function saveStaff() {
  const name = document.getElementById('staffName').value.trim();
  const role = document.getElementById('staffRole').value;
  const shift = document.getElementById('staffShift').value;
  if (!name) return;

  appData.staff.push({ id: Date.now(), name, role, shift, present: true });
  saveData();
  closeModal('staffModal');
  document.getElementById('staffName').value = '';
  renderStaff();
  showToast('Karyawan berhasil ditambahkan');
}

function updateShiftModalUI() {
  renderStaff();
  const cashSales = appData.transactions
    .filter(t => t.method === 'Tunai')
    .reduce((s, t) => s + t.total, 0);

  document.getElementById('shiftStartingCash').value = appData.shift.startingCash;
  document.getElementById('shiftStatusLabel').textContent = appData.shift.active ? 'Aktif (Buka)' : 'Tutup';
  document.getElementById('shiftCashSales').textContent = formatRp(cashSales);
  document.getElementById('shiftExpectedCash').textContent = formatRp(appData.shift.startingCash + cashSales);
  document.getElementById('btnToggleShift').textContent = appData.shift.active ? 'Tutup Shift Kas' : 'Buka Shift Kas';
}

function toggleShiftState() {
  appData.shift.cashier = document.getElementById('activeCashierSelect').value;
  appData.shift.startingCash = Number(document.getElementById('shiftStartingCash').value) || 0;
  appData.shift.active = !appData.shift.active;

  appData.attendance.unshift({
    time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    name: appData.shift.cashier,
    status: appData.shift.active ? 'Buka Shift & Laci Kas' : 'Tutup Shift & Rekap Kas'
  });

  saveData();
  updateDashboardBanners();
  updateShiftModalUI();
  showToast(appData.shift.active ? 'Shift kasir dibuka!' : 'Shift kasir ditutup!');
}

function clockInOutStaff() {
  const name = document.getElementById('activeCashierSelect').value;
  appData.attendance.unshift({
    time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    name,
    status: 'Log Absensi Karyawan'
  });
  saveData();
  renderStaff();
  showToast(`Absensi ${name} tercatat!`);
}

// ==================== PENGATURAN TOKO & PERANGKAT ====================
function loadSettingsForm() {
  document.getElementById('setStoreName').value = appData.settings.storeName;
  document.getElementById('setStoreAddress').value = appData.settings.storeAddress;
  document.getElementById('setTaxRate').value = appData.settings.taxRate;
  document.getElementById('setBranch').value = appData.settings.branch;
  document.getElementById('devPrinter').checked = appData.settings.printer;
  document.getElementById('devScanner').checked = appData.settings.scanner;
  document.getElementById('devDrawer').checked = appData.settings.drawer;
}

function saveStoreSettings() {
  appData.settings.storeName = document.getElementById('setStoreName').value;
  appData.settings.storeAddress = document.getElementById('setStoreAddress').value;
  appData.settings.taxRate = Number(document.getElementById('setTaxRate').value) || 0;
  appData.settings.branch = document.getElementById('setBranch').value;
  saveData();
  updateCartTotals();
  updateDashboardBanners();
  showToast('Pengaturan toko disimpan!');
}

function toggleDeviceStatus(deviceName, isActive) {
  if (deviceName === 'Printer Thermal') appData.settings.printer = isActive;
  if (deviceName === 'Barcode Scanner') appData.settings.scanner = isActive;
  if (deviceName === 'Cash Drawer') appData.settings.drawer = isActive;
  saveData();
  showToast(`${deviceName}: ${isActive ? 'Terhubung' : 'Dinonaktifkan'}`);
}

function syncBranches() {
  const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('lastSyncText').textContent = `Terakhir sinkron: Pukul ${now}`;
  showToast('Data produk, stok, dan laporan berhasil disinkronkan antar-cabang!');
}

function updateDashboardBanners() {
  const todayStr = new Date().toDateString();
  const todayTrx = appData.transactions.filter(t => new Date(t.date).toDateString() === todayStr);
  const omzetToday = todayTrx.reduce((s, t) => s + t.total, 0);

  document.getElementById('headerGreeting').textContent = `Halo, ${appData.shift.cashier}`;
  document.getElementById('headerShiftInfo').textContent = `${appData.settings.branch} • ${appData.shift.active ? 'Shift Aktif' : 'Shift Tutup'}`;
  document.getElementById('storeStatusText').textContent = appData.shift.active ? 'Buka' : 'Tutup';
  document.getElementById('bannerModalKas').textContent = formatRp(appData.shift.startingCash);
  document.getElementById('bannerOmzetHariIni').textContent = formatRp(omzetToday);
  document.getElementById('bannerTotalTrx').textContent = `${todayTrx.length} Transaksi`;
}

// ==================== INISIALISASI ====================
document.addEventListener('DOMContentLoaded', () => {
  bindBottomNavEvents();
  renderCategories();
  renderProducts();
  renderCustomers();
  renderCart();
  updateDashboardBanners();
});
