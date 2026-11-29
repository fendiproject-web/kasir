const STORAGE_KEY = 'kasir_toko_v2';

const defaultState = {
  items: [
    { id: 1, name: 'Salad Salmon Teriyaki', category: 'Makanan', cost: 22000, price: 35000, icon: 'fa-bowl-food' },
    { id: 2, name: 'Burger Beef Cheese', category: 'Makanan', cost: 14000, price: 22000, icon: 'fa-burger' },
    { id: 3, name: 'Nasi Goreng Spesial', category: 'Makanan', cost: 12000, price: 20000, icon: 'fa-plate-wheat' },
    { id: 4, name: 'Roti Gandum Artisan', category: 'Makanan', cost: 11000, price: 17500, icon: 'fa-bread-slice' },
    { id: 5, name: 'Alpukat Mentega 1kg', category: 'Semua', cost: 18000, price: 28000, icon: 'fa-seedling' },
    { id: 6, name: 'Matcha Latte Dingin', category: 'Semua', cost: 9000, price: 18000, icon: 'fa-mug-hot' }
  ],
  transactions: []
};

let state = loadState();
let cart = [];
let activeKasirFilter = 'Semua';
let activeRekapMode = 'mingguan';
let selectedPayMethod = 'Tunai';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(defaultState));
  } catch (e) {
    return JSON.parse(JSON.stringify(defaultState));
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function formatRp(num) {
  return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
}

function showToast(msg) {
  const wrap = document.getElementById('toastContainer');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

// ==================== NAVIGASI TAB ====================
function switchTab(tabName) {
  document.querySelectorAll('.tab-view').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));

  const sec = document.getElementById(`tab-${tabName}`);
  if (sec) sec.classList.add('active');

  const pill = document.querySelector(`.nav-pill[data-tab="${tabName}"]`);
  if (pill) pill.classList.add('active');

  const cartPanel = document.getElementById('cartPanel');
  if (cartPanel) cartPanel.classList.remove('open');

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (tabName === 'kasir') {
    syncFilterButtons();
    renderKasirProducts();
  } else if (tabName === 'transaksi') {
    renderTransaksiTable();
  } else if (tabName === 'rekap') {
    renderRekap();
  }
}

function goToKasirCategory(cat) {
  activeKasirFilter = cat;
  switchTab('kasir');
}

function handleKanalKosong(namaKanal) {
  showToast(`${namaKanal} belum diisi (disiapkan belakangan)`);
}

function toggleCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (panel) panel.classList.toggle('open');
}

function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove('open');
}

// ==================== KASIR: SEMUA & MAKANAN ====================
function setKasirFilter(cat) {
  activeKasirFilter = cat;
  syncFilterButtons();
  renderKasirProducts();
}

function syncFilterButtons() {
  const btnSemua = document.getElementById('filterBtnSemua');
  const btnMakanan = document.getElementById('filterBtnMakanan');
  if (btnSemua) btnSemua.classList.toggle('active', activeKasirFilter === 'Semua');
  if (btnMakanan) btnMakanan.classList.toggle('active', activeKasirFilter === 'Makanan');
}

function renderKasirProducts() {
  const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
  const grid = document.getElementById('kasirProductGrid');
  if (!grid) return;

  const list = state.items.filter(item => {
    const matchCat = activeKasirFilter === 'Semua'
      ? true
      : item.category === 'Makanan';
    const matchSearch = item.name.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p>Tidak ada menu</p></div>`;
    return;
  }

  grid.innerHTML = list.map(item => `
    <div class="product-card">
      <div>
        <div class="prod-thumb">
          <i class="fa-solid ${item.icon || 'fa-utensils'}"></i>
        </div>
        <div class="prod-title">${item.name}</div>
        <div class="prod-cat">${item.category}</div>
      </div>
      <div class="prod-bottom">
        <span class="prod-price">${formatRp(item.price)}</span>
        <button type="button" class="btn-add-circle" onclick="addToCart(${item.id})">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
    </div>
  `).join('');
}

function simpanMenuBaru() {
  const name = document.getElementById('newItemName').value.trim();
  const category = document.getElementById('newItemCategory').value;
  const cost = Number(document.getElementById('newItemCost').value) || 0;
  const price = Number(document.getElementById('newItemPrice').value) || 0;

  if (!name || price <= 0) {
    showToast('Isi nama dan harga jual');
    return;
  }

  state.items.push({
    id: Date.now(),
    name,
    category,
    cost,
    price,
    icon: category === 'Makanan' ? 'fa-utensils' : 'fa-box-open'
  });

  saveState();
  closeModal('addItemModal');
  document.getElementById('newItemName').value = '';
  renderKasirProducts();
  showToast('Menu ditambahkan');
}

// ==================== KERANJANG & PEMBAYARAN ====================
function addToCart(id) {
  const prod = state.items.find(i => i.id === id);
  if (!prod) return;
  const found = cart.find(c => c.id === id);
  if (found) {
    found.qty += 1;
  } else {
    cart.push({ ...prod, qty: 1 });
  }
  renderCart();
  showToast(`+ ${prod.name}`);
}

function changeQty(id, delta) {
  const idx = cart.findIndex(c => c.id === id);
  if (idx === -1) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  renderCart();
}

function clearCart() {
  cart = [];
  renderCart();
}

function hitungRincian() {
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const diskonPct = Math.min(Math.max(Number(document.getElementById('diskonInput')?.value) || 0, 0), 100);
  const pajakPct = Math.min(Math.max(Number(document.getElementById('pajakInput')?.value) || 0, 0), 100);

  const diskonRp = Math.round(subtotal * (diskonPct / 100));
  const setelahDiskon = Math.max(0, subtotal - diskonRp);
  const pajakRp = Math.round(setelahDiskon * (pajakPct / 100));
  const total = setelahDiskon + pajakRp;

  return { subtotal, diskonRp, pajakRp, total };
}

function updateCartSummary() {
  const { subtotal, diskonRp, pajakRp, total } = hitungRincian();
  document.getElementById('sumSubtotal').textContent = formatRp(subtotal);
  document.getElementById('sumDiskon').textContent = `- ${formatRp(diskonRp)}`;
  document.getElementById('sumPajak').textContent = formatRp(pajakRp);
  document.getElementById('sumTotal').textContent = formatRp(total);
  document.getElementById('sumBtnTotal').textContent = formatRp(total);
  document.getElementById('headerCartTotalText').textContent = `Keranjang: ${formatRp(total)}`;
}

function renderCart() {
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const badge = document.getElementById('mobileCartCount');
  if (badge) badge.textContent = count;

  const box = document.getElementById('cartItemsContainer');
  if (!box) return;

  if (!cart.length) {
    box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-basket-shopping"></i><p>Belum ada pesanan dipilih</p></div>`;
  } else {
    box.innerHTML = cart.map(item => `
      <div class="cart-item-card">
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <span>${formatRp(item.price)} x ${item.qty} = ${formatRp(item.price * item.qty)}</span>
        </div>
        <div class="qty-controls">
          <button type="button" class="qty-btn" onclick="changeQty(${item.id}, -1)">-</button>
          <strong>${item.qty}</strong>
          <button type="button" class="qty-btn plus" onclick="changeQty(${item.id}, 1)">+</button>
        </div>
      </div>
    `).join('');
  }

  updateCartSummary();
}

function openCheckoutModal() {
  if (!cart.length) {
    showToast('Keranjang masih kosong');
    return;
  }
  const { total } = hitungRincian();
  document.getElementById('modalPayTotal').textContent = formatRp(total);
  document.getElementById('uangDiterimaInput').value = total;
  hitungKembalian();
  openModal('checkoutModal');
}

function selectPay(method, el) {
  selectedPayMethod = method;
  document.querySelectorAll('.pay-method').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  document.getElementById('tunaiBox').style.display = method === 'Tunai' ? 'block' : 'none';
}

function hitungKembalian() {
  const { total } = hitungRincian();
  const diterima = Number(document.getElementById('uangDiterimaInput').value) || 0;
  const selisih = diterima - total;
  document.getElementById('kembalianText').textContent = selisih >= 0
    ? formatRp(selisih)
    : `Kurang ${formatRp(Math.abs(selisih))}`;
}

function selesaikanTransaksi() {
  const { subtotal, diskonRp, pajakRp, total } = hitungRincian();
  const diterima = selectedPayMethod === 'Tunai'
    ? (Number(document.getElementById('uangDiterimaInput').value) || 0)
    : total;

  if (selectedPayMethod === 'Tunai' && diterima < total) {
    showToast('Uang tunai kurang');
    return;
  }

  const totalCost = cart.reduce((s, i) => s + (i.cost || 0) * i.qty, 0);

  const trx = {
    id: 'TRX-' + Date.now().toString().slice(-5),
    date: new Date().toISOString(),
    items: [...cart],
    subtotal,
    diskonRp,
    pajakRp,
    total,
    cost: totalCost,
    method: selectedPayMethod,
    status: selectedPayMethod === 'Piutang' ? 'Piutang' : 'Lunas'
  };

  state.transactions.unshift(trx);
  saveState();

  closeModal('checkoutModal');
  document.getElementById('cartPanel').classList.remove('open');
  clearCart();
  renderTransaksiTable();
  renderRekap();
  bukaStruk(trx.id);
}

function bukaStruk(trxId) {
  const trx = state.transactions.find(t => t.id === trxId);
  if (!trx) return;

  const rows = trx.items.map(i => `
    <div style="display:flex;justify-content:space-between;">
      <span>${i.name} x${i.qty}</span>
      <span>${formatRp(i.price * i.qty)}</span>
    </div>
  `).join('');

  document.getElementById('receiptContent').innerHTML = `
    <div style="text-align:center;font-weight:bold;">STRUK KASIR</div>
    <div>ID: ${trx.id}</div>
    <div>Waktu: ${new Date(trx.date).toLocaleString('id-ID')}</div>
    <hr style="margin:6px 0;border:none;border-top:1px dashed #999;"/>
    ${rows}
    <hr style="margin:6px 0;border:none;border-top:1px dashed #999;"/>
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${formatRp(trx.subtotal)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Diskon</span><span>-${formatRp(trx.diskonRp)}</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Pajak</span><span>${formatRp(trx.pajakRp)}</span></div>
    <div style="display:flex;justify-content:space-between;font-weight:bold;margin-top:4px;"><span>TOTAL</span><span>${formatRp(trx.total)}</span></div>
    <div>Metode: ${trx.method} (${trx.status})</div>
  `;
  openModal('receiptModal');
}

// ==================== TRANSAKSI & REKAP ====================
function renderTransaksiTable() {
  const tbody = document.getElementById('transaksiTableBody');
  const badge = document.getElementById('trxCountBadge');
  if (badge) badge.textContent = `${state.transactions.length} Transaksi`;
  if (!tbody) return;

  if (!state.transactions.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">Belum ada transaksi</td></tr>`;
    return;
  }

  tbody.innerHTML = state.transactions.map(t => `
    <tr>
      <td><strong>${t.id}</strong></td>
      <td>${new Date(t.date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</td>
      <td>${t.method}</td>
      <td><strong>${formatRp(t.total)}</strong></td>
      <td>${t.status}</td>
      <td><button type="button" class="btn-mini" onclick="bukaStruk('${t.id}')">Struk</button></td>
    </tr>
  `).join('');
}

function setRekapMode(mode) {
  activeRekapMode = mode;
  document.getElementById('rekapBtnMingguan').classList.toggle('active', mode === 'mingguan');
  document.getElementById('rekapBtnBulanan').classList.toggle('active', mode === 'bulanan');
  renderRekap();
}

function renderRekap() {
  const now = new Date();
  const list = state.transactions.filter(t => {
    const d = new Date(t.date);
    if (activeRekapMode === 'mingguan') {
      const diffDays = (now - d) / (1000 * 60 * 60 * 24);
      return diffDays <= 7;
    }
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const omzet = list.reduce((s, t) => s + t.total, 0);
  const modalBarang = list.reduce((s, t) => s + (t.cost || 0), 0);
  const laba = omzet - modalBarang;
  const piutang = list.filter(t => t.status === 'Piutang').reduce((s, t) => s + t.total, 0);

  document.getElementById('rekapPeriodeLabel').textContent = activeRekapMode === 'mingguan' ? 'Mingguan' : 'Bulanan';
  document.getElementById('rekapOmzet').textContent = formatRp(omzet);
  document.getElementById('rekapLaba').textContent = formatRp(laba);
  document.getElementById('rekapJumlahTrx').textContent = list.length;
  document.getElementById('rekapPiutang').textContent = formatRp(piutang);

  const metodeMap = {};
  list.forEach(t => {
    metodeMap[t.method] = (metodeMap[t.method] || 0) + t.total;
  });

  const metodeContainer = document.getElementById('rekapMetodeList');
  const entries = Object.entries(metodeMap);
  metodeContainer.innerHTML = entries.length
    ? entries.map(([m, val]) => `<div class="stack-row"><span>${m}</span><strong>${formatRp(val)}</strong></div>`).join('')
    : `<div class="stack-row"><span>Belum ada data</span><strong>Rp 0</strong></div>`;
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
  renderKasirProducts();
  renderCart();
  renderTransaksiTable();
  renderRekap();
});
