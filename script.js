// TEMPEL URL WEB APP GOOGLE APPS SCRIPT ANDA DI SINI:
const APPS_SCRIPT_URL = 'PASTE_WEB_APP_URL_APPS_SCRIPT_ANDA_DI_SINI';

const STORAGE_KEY = 'kasir_publik_state_v3';
const ACCOUNT_KEY = 'kasir_publik_account_v3';

const defaultItems = [
  { id: 'PRD-1', name: 'Salad Salmon Teriyaki', category: 'Makanan', price: 35000, imageUrl: '', storeName: 'Menu Toko' },
  { id: 'PRD-2', name: 'Burger Beef Cheese', category: 'Makanan', price: 22000, imageUrl: '', storeName: 'Menu Toko' },
  { id: 'PRD-3', name: 'Nasi Goreng Spesial', category: 'Makanan', price: 20000, imageUrl: '', storeName: 'Menu Toko' },
  { id: 'PRD-4', name: 'Matcha Latte Dingin', category: 'Semua', price: 18000, imageUrl: '', storeName: 'Menu Toko' }
];

let state = loadState();
let currentUser = loadAccount();
let cart = [];
let activeKasirFilter = 'Semua';
let activeRekapMode = 'mingguan';
let selectedPayMethod = 'Tunai';
let croppedSquareBase64 = '';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { items: [...defaultItems], transactions: [] };
  } catch (e) {
    return { items: [...defaultItems], transactions: [] };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function loadAccount() {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveAccount(acc) {
  currentUser = acc;
  try {
    if (acc) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch (e) {}
  renderAccountUI();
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
  setTimeout(() => el.remove(), 2600);
}

// ==================== NAVIGASI & KERANJANG ====================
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
  } else if (tabName === 'akun') {
    renderAccountUI();
  }
}

// Keranjang tetap bisa dibuka/dipencet kapan saja meskipun belum ada barang yang di-plus
function toggleCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (!panel) return;
  panel.classList.toggle('open');
}

function goToKasirCategory(cat) {
  activeKasirFilter = cat;
  switchTab('kasir');
}

function handleKanalKosong(namaKanal) {
  showToast(`${namaKanal} belum diisi`);
}

function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove('open');
}

// ==================== SINKRONISASI GOOGLE SHEET ====================
async function syncProductsFromSheet() {
  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes('PASTE_WEB_APP')) {
    renderKasirProducts();
    return;
  }

  try {
    showToast('Memuat produk dari Google Sheet...');
    const res = await fetch(APPS_SCRIPT_URL);
    const data = await res.json();
    if (data.status === 'success' && Array.isArray(data.products)) {
      if (data.products.length > 0) {
        state.items = data.products;
        saveState();
      }
      renderKasirProducts();
      renderAccountUI();
      showToast('Data produk tersinkronisasi!');
    }
  } catch (err) {
    showToast('Gagal memuat dari Sheet (cek URL Apps Script)');
  }
}

// ==================== KASIR (2 KOTAK PER BARIS DI HP) ====================
function setKasirFilter(cat) {
  activeKasirFilter = cat;
  syncFilterButtons();
  renderKasirProducts();
}

function syncFilterButtons() {
  document.getElementById('filterBtnSemua')?.classList.toggle('active', activeKasirFilter === 'Semua');
  document.getElementById('filterBtnMakanan')?.classList.toggle('active', activeKasirFilter === 'Makanan');
}

function renderKasirProducts() {
  const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
  const grid = document.getElementById('kasirProductGrid');
  if (!grid) return;

  const list = state.items.filter(item => {
    const matchCat = activeKasirFilter === 'Semua' ? true : item.category === 'Makanan';
    const matchSearch = item.name.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p>Belum ada menu tersedia</p></div>`;
    return;
  }

  grid.innerHTML = list.map(item => {
    const imgUrl = item.driveId
      ? `https://lh3.googleusercontent.com/d/${item.driveId}`
      : (item.imageUrl || '');

    return `
      <div class="product-card">
        <div>
          <div class="prod-thumb">
            ${imgUrl
              ? `<img src="${imgUrl}" alt="${item.name}" loading="lazy" />`
              : `<i class="fa-solid fa-utensils"></i>`}
          </div>
          <div class="prod-title">${item.name}</div>
          <div class="prod-cat">${item.category}${item.storeName ? ' • ' + item.storeName : ''}</div>
        </div>
        <div class="prod-bottom">
          <span class="prod-price">${formatRp(item.price)}</span>
          <button type="button" class="btn-add-circle" onclick="addToCart('${item.id}')">
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function addToCart(id) {
  const prod = state.items.find(i => String(i.id) === String(id));
  if (!prod) return;
  const found = cart.find(c => String(c.id) === String(id));
  if (found) found.qty += 1;
  else cart.push({ ...prod, qty: 1 });
  renderCart();
  showToast(`+ ${prod.name}`);
}

function changeQty(id, delta) {
  const idx = cart.findIndex(c => String(c.id) === String(id));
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
  document.getElementById('mobileCartCount').textContent = count;

  const box = document.getElementById('cartItemsContainer');
  if (!cart.length) {
    box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-basket-shopping"></i><p>Keranjang masih kosong. Silakan pilih menu.</p></div>`;
  } else {
    box.innerHTML = cart.map(item => `
      <div class="cart-item-card">
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <span>${formatRp(item.price)} x ${item.qty} = ${formatRp(item.price * item.qty)}</span>
        </div>
        <div class="qty-controls">
          <button type="button" class="qty-btn" onclick="changeQty('${item.id}', -1)">-</button>
          <strong>${item.qty}</strong>
          <button type="button" class="qty-btn plus" onclick="changeQty('${item.id}', 1)">+</button>
        </div>
      </div>
    `).join('');
  }
  updateCartSummary();
}

// ==================== CHECKOUT & TRANSAKSI ====================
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

async function selesaikanTransaksi() {
  const { subtotal, diskonRp, pajakRp, total } = hitungRincian();
  const diterima = selectedPayMethod === 'Tunai'
    ? (Number(document.getElementById('uangDiterimaInput').value) || 0)
    : total;

  if (selectedPayMethod === 'Tunai' && diterima < total) {
    showToast('Uang tunai kurang');
    return;
  }

  const trx = {
    id: 'TRX-' + Date.now().toString().slice(-5),
    date: new Date().toISOString(),
    items: [...cart],
    subtotal,
    diskonRp,
    pajakRp,
    total,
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

  // Kirim transaksi ke Google Sheet jika URL sudah diisi
  if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('PASTE_WEB_APP')) {
    try {
      await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({ action: 'saveTransaction', transaction: trx })
      });
    } catch (e) {}
  }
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

function renderTransaksiTable() {
  const tbody = document.getElementById('transaksiTableBody');
  document.getElementById('trxCountBadge').textContent = `${state.transactions.length} Transaksi`;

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

// ==================== REKAP ====================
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
      return (now - d) / (1000 * 60 * 60 * 24) <= 7;
    }
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const omzet = list.reduce((s, t) => s + t.total, 0);
  const piutang = list.filter(t => t.status === 'Piutang').reduce((s, t) => s + t.total, 0);

  document.getElementById('rekapPeriodeLabel').textContent = activeRekapMode === 'mingguan' ? 'Mingguan' : 'Bulanan';
  document.getElementById('rekapOmzet').textContent = formatRp(omzet);
  document.getElementById('rekapLaba').textContent = formatRp(omzet);
  document.getElementById('rekapJumlahTrx').textContent = list.length;
  document.getElementById('rekapPiutang').textContent = formatRp(piutang);

  const metodeMap = {};
  list.forEach(t => {
    metodeMap[t.method] = (metodeMap[t.method] || 0) + t.total;
  });

  const entries = Object.entries(metodeMap);
  document.getElementById('rekapMetodeList').innerHTML = entries.length
    ? entries.map(([m, val]) => `<div class="stack-row"><span>${m}</span><strong>${formatRp(val)}</strong></div>`).join('')
    : `<div class="stack-row"><span>Belum ada data</span><strong>Rp 0</strong></div>`;
}

// ==================== AKUN PUBLIK & DROPDOWN UPLOAD BARANG (FOTO 1:1 -> GOOGLE DRIVE) ====================
function switchAuthMode(mode) {
  const isReg = mode === 'register';
  document.getElementById('btnShowRegister').classList.toggle('active', isReg);
  document.getElementById('btnShowLogin').classList.toggle('active', !isReg);
  document.getElementById('registerForm').classList.toggle('hidden', !isReg);
  document.getElementById('loginForm').classList.toggle('hidden', isReg);
}

async function handleRegister(e) {
  e.preventDefault();
  const storeName = document.getElementById('regStoreName').value.trim();
  const sellerName = document.getElementById('regSellerName').value.trim();
  const username = document.getElementById('regUsername').value.trim().toLowerCase();
  const wa = document.getElementById('regWa').value.trim();
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirmPassword').value;

  if (password !== confirmPassword) {
    showToast('Password dan konfirmasi password tidak cocok!');
    return;
  }

  const btn = document.getElementById('btnRegisterSubmit');
  btn.disabled = true;
  btn.textContent = 'Menyimpan Akun...';

  if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('PASTE_WEB_APP')) {
    try {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'register',
          storeName,
          sellerName,
          username,
          wa,
          email,
          password
        })
      });
      const data = await res.json();
      btn.disabled = false;
      btn.textContent = 'Buat Akun Sekarang';

      if (data.status === 'success') {
        saveAccount(data.account);
        showToast('Akun berhasil dibuat!');
      } else {
        showToast(data.message || 'Gagal membuat akun');
      }
      return;
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Buat Akun Sekarang';
      showToast('Koneksi Apps Script gagal');
      return;
    }
  }

  // Fallback lokal bila URL Apps Script belum ditempel
  btn.disabled = false;
  btn.textContent = 'Buat Akun Sekarang';
  saveAccount({ id: 'USR-' + Date.now(), storeName, sellerName, username, wa, email });
  showToast('Akun dibuat (Mode Lokal)');
}

async function handleLogin(e) {
  e.preventDefault();
  const loginId = document.getElementById('loginIdentifier').value.trim();
  const password = document.getElementById('loginPassword').value;

  const btn = document.getElementById('btnLoginSubmit');
  btn.disabled = true;
  btn.textContent = 'Memproses...';

  if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('PASTE_WEB_APP')) {
    try {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({ action: 'login', loginId, password })
      });
      const data = await res.json();
      btn.disabled = false;
      btn.textContent = 'Masuk ke Akun';

      if (data.status === 'success') {
        saveAccount(data.account);
        showToast('Berhasil masuk!');
      } else {
        showToast(data.message || 'Login gagal');
      }
      return;
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Masuk ke Akun';
      showToast('Koneksi Apps Script gagal');
      return;
    }
  }

  btn.disabled = false;
  btn.textContent = 'Masuk ke Akun';
  showToast('Tempel URL Apps Script terlebih dahulu untuk login dari Sheet');
}

function handleLogout() {
  saveAccount(null);
  showToast('Anda telah keluar dari akun');
}

function renderAccountUI() {
  const authSec = document.getElementById('authSection');
  const profSec = document.getElementById('profileSection');
  if (!authSec || !profSec) return;

  if (!currentUser) {
    authSec.classList.remove('hidden');
    profSec.classList.add('hidden');
    document.getElementById('headerAvatar').textContent = 'KP';
    document.getElementById('headerTitle').textContent = 'Halo, Kasir & Toko';
    document.getElementById('headerSubtitle').textContent = 'Mode Kasir • Siap Melayani';
    return;
  }

  authSec.classList.add('hidden');
  profSec.classList.remove('hidden');

  const initials = (currentUser.storeName || 'TK').slice(0, 2).toUpperCase();
  document.getElementById('headerAvatar').textContent = initials;
  document.getElementById('headerTitle').textContent = currentUser.storeName;
  document.getElementById('headerSubtitle').textContent = `@${currentUser.username} • ${currentUser.sellerName}`;

  document.getElementById('profAvatar').textContent = initials;
  document.getElementById('profSellerName').textContent = currentUser.sellerName;
  document.getElementById('profStoreName').textContent = currentUser.storeName;
  document.getElementById('profUsername').textContent = `@${currentUser.username} • WA: ${currentUser.wa}`;

  const myItems = state.items.filter(i => i.username === currentUser.username);
  const myListBox = document.getElementById('myUploadedList');
  if (!myItems.length) {
    myListBox.innerHTML = `<div class="stack-row"><span>Belum ada barang yang Anda upload</span></div>`;
  } else {
    myListBox.innerHTML = myItems.map(item => {
      const imgUrl = item.driveId ? `https://lh3.googleusercontent.com/d/${item.driveId}` : item.imageUrl;
      return `
        <div class="stack-row">
          <div style="display:flex;align-items:center;gap:10px;">
            ${imgUrl ? `<img src="${imgUrl}" class="my-prod-thumb" alt="${item.name}" />` : ''}
            <div>
              <strong>${item.name}</strong>
              <div style="font-size:11px;color:var(--text-muted);">${formatRp(item.price)}</div>
            </div>
          </div>
          <span class="badge-pill">${item.category}</span>
        </div>
      `;
    }).join('');
  }
}

// DROPDOWN UPLOAD BARANG KE BAWAH
function toggleUploadDropdown() {
  const content = document.getElementById('uploadDropdownContent');
  const arrow = document.getElementById('uploadDropdownArrow');
  content.classList.toggle('open');
  arrow.classList.toggle('open');
}

// VALIDASI & AUTO-CROP FOTO KE RASIO 1:1 (KOTAK)
function previewAndValidateSquareImage(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const size = Math.min(img.width, img.height);
      const targetSize = Math.min(size, 800); // resolusi tajam tapi ringan diupload
      const canvas = document.createElement('canvas');
      canvas.width = targetSize;
      canvas.height = targetSize;

      const ctx = canvas.getContext('2d');
      const offsetX = (img.width - size) / 2;
      const offsetY = (img.height - size) / 2;

      ctx.drawImage(img, offsetX, offsetY, size, size, 0, 0, targetSize, targetSize);
      croppedSquareBase64 = canvas.toDataURL('image/jpeg', 0.85);

      const previewWrap = document.getElementById('squarePreviewWrap');
      const previewImg = document.getElementById('squarePreviewImg');
      previewImg.src = croppedSquareBase64;
      previewWrap.classList.remove('hidden');

      if (img.width !== img.height) {
        showToast('Foto otomatis dipotong presisi ke rasio 1:1');
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function handleUploadProduct(e) {
  e.preventDefault();
  if (!currentUser) {
    showToast('Silakan buat akun atau masuk terlebih dahulu');
    return;
  }
  if (!croppedSquareBase64) {
    showToast('Pilih foto barang rasio 1:1 terlebih dahulu!');
    return;
  }

  const name = document.getElementById('upProdName').value.trim();
  const price = Number(document.getElementById('upProdPrice').value) || 0;
  const category = document.getElementById('upProdCategory').value;

  const btn = document.getElementById('btnUploadSubmit');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengupload ke Google Drive...';

  if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('PASTE_WEB_APP')) {
    try {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'uploadProduct',
          username: currentUser.username,
          storeName: currentUser.storeName,
          name,
          price,
          category,
          mimeType: 'image/jpeg',
          imageBase64: croppedSquareBase64
        })
      });
      const data = await res.json();
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-upload"></i> Upload ke Google Drive &amp; Sheet';

      if (data.status === 'success') {
        state.items.unshift(data.product);
        saveState();
        document.getElementById('uploadProductForm').reset();
        document.getElementById('squarePreviewWrap').classList.add('hidden');
        croppedSquareBase64 = '';
        renderKasirProducts();
        renderAccountUI();
        showToast('Berhasil! Foto tersimpan di Drive & ID masuk ke Sheet');
      } else {
        showToast(data.message || 'Gagal upload produk');
      }
      return;
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-upload"></i> Upload ke Google Drive &amp; Sheet';
      showToast('Gagal terhubung ke Apps Script');
      return;
    }
  }

  // Fallback lokal
  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-upload"></i> Upload ke Google Drive &amp; Sheet';
  state.items.unshift({
    id: 'PRD-' + Date.now(),
    username: currentUser.username,
    storeName: currentUser.storeName,
    name,
    price,
    category,
    imageUrl: croppedSquareBase64
  });
  saveState();
  document.getElementById('uploadProductForm').reset();
  document.getElementById('squarePreviewWrap').classList.add('hidden');
  croppedSquareBase64 = '';
  renderKasirProducts();
  renderAccountUI();
  showToast('Produk tersimpan (Mode Lokal)');
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
  renderKasirProducts();
  renderCart();
  renderTransaksiTable();
  renderRekap();
  renderAccountUI();
  syncProductsFromSheet();
});
