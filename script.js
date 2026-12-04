const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyYcgeFTJgKjij0uLGUG2H6wZeR6fFD9NZE1kzgUmoaU_2ghShGP6rzragsTvb01MI/exec';
const GOOGLE_CLIENT_ID = '1003199511576-312hbpbq8qa16252cvdult9qfdncn11k.apps.googleusercontent.com';

const STORAGE_KEY = 'kasir_publik_state_v24';
const TRX_BACKUP_KEY = 'kasir_publik_trx_backup_v24';
const ACCOUNT_KEY = 'kasir_publik_account_v19';
const APPEARANCE_KEY = 'kasir_publik_appearance_v19';

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const PRODUCT_CATEGORIES = [
  { key: 'Makanan', label: 'Makanan', icon: 'fa-utensils' },
  { key: 'Jajan', label: 'Jajan', icon: 'fa-cookie-bite' },
  { key: 'Minuman', label: 'Minuman', icon: 'fa-mug-hot' },
  { key: 'Barang', label: 'Barang', icon: 'fa-box-open' },
  { key: 'Sembako', label: 'Sembako', icon: 'fa-wheat-awn' },
  { key: 'ATK', label: 'ATK', icon: 'fa-pen-ruler' },
  { key: 'Kesehatan', label: 'Kesehatan', icon: 'fa-kit-medical' },
  { key: 'Lainnya', label: 'Lainnya', icon: 'fa-layer-group' }
];

let state = loadState();
let currentUser = normalizeUserAccount(loadAccount());
let appearance = loadAppearance();
let activeTabName = 'home';
let cart = [];
let activeKasirFilter = 'Semua';

let activeTrxMode = 'harian';
let activeTrxMonth = new Date().getMonth();

let activeRekapMode = 'harian';
let activeRekapMonth = new Date().getMonth();

let selectedPayMethod = 'Tunai';
let activeCashPreset = 'pas';

let myCatalogSearchQuery = '';
let openCatalogCategories = {
  Makanan: false,
  Jajan: false,
  Minuman: false,
  Barang: false,
  Sembako: false,
  ATK: false,
  Kesehatan: false,
  Lainnya: false
};

let uploadSquareBase64 = '';
let editProfileSquareBase64 = '';
let editProductSquareBase64 = '';
let removeAvatarFlag = false;

let scannerTargetMode = 'kasir';
let scannerStream = null;
let scannerAnimId = null;
let scannerActive = false;

let pendingConfirmCallback = null;
let googleSignInInitialized = false;

// State tekan lama + geser glider tab bawah
let navLongPressTimer = null;
let navIsLongPressReady = false;
let navIsDraggingGlider = false;
let navPressStartX = 0;
let navPressStartY = 0;
let navHoveredTab = null;
let navSuppressNextClick = false;
let navClickLiftTimeout = null;

// ==================== BLOKIR SELECT TEKS SAJA & GLIDER TEMBUS PANDANG ====================
function injectTextSelectionGuardStyle() {
  if (document.getElementById('kasirmuTextGuardStyle')) return;
  const style = document.createElement('style');
  style.id = 'kasirmuTextGuardStyle';
  style.textContent = `
    body :not(input):not(textarea):not(select):not([contenteditable="true"]):not(#bottomNavInner):not(#bottomNavInner *):not(.bottom-nav):not(.bottom-nav *) {
      -webkit-user-select: none !important;
      -moz-user-select: none !important;
      -ms-user-select: none !important;
      user-select: none !important;
      -webkit-touch-callout: none !important;
    }
    input, textarea, select, [contenteditable="true"] {
      -webkit-user-select: text !important;
      user-select: text !important;
      -webkit-touch-callout: default !important;
    }
    #bottomNavInner, #bottomNavInner *, .bottom-nav, .bottom-nav * {
      -webkit-touch-callout: default !important;
    }
    #navActiveGlider {
      background: rgba(255, 255, 255, 0.28) !important;
      -webkit-backdrop-filter: blur(8px) saturate(140%) !important;
      backdrop-filter: blur(8px) saturate(140%) !important;
      border: 1px solid rgba(255, 255, 255, 0.45) !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1) !important;
      z-index: 1;
    }
    #navActiveGlider.is-lifted,
    #bottomNavInner.is-glider-dragging #navActiveGlider {
      background: rgba(255, 255, 255, 0.22) !important;
      -webkit-backdrop-filter: blur(10px) saturate(150%) !important;
      backdrop-filter: blur(10px) saturate(150%) !important;
      border: 1px solid rgba(255, 255, 255, 0.55) !important;
      box-shadow: 0 6px 14px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(255, 255, 255, 0.45) !important;
    }
    #bottomNavInner .nav-pill {
      position: relative;
      z-index: 2;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

function clearAnyActiveTextSelection() {
  try {
    const sel = window.getSelection ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      const anchor = sel.anchorNode;
      const anchorEl = anchor && anchor.nodeType === 1 ? anchor : anchor?.parentElement;
      if (anchorEl && anchorEl.closest && anchorEl.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      sel.removeAllRanges();
    }
  } catch (e) {}
}

function installLongPressAndImageGuard() {
  injectTextSelectionGuardStyle();

  document.addEventListener('selectstart', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('input, textarea, select, [contenteditable="true"], #bottomNavInner, .bottom-nav')) {
      return;
    }
    e.preventDefault();
    clearAnyActiveTextSelection();
  }, { capture: true });

  document.addEventListener('selectionchange', () => {
    const activeEl = document.activeElement;
    if (activeEl && activeEl.closest && activeEl.closest('input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    clearAnyActiveTextSelection();
  });

  document.addEventListener('contextmenu', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('input, textarea, select, [contenteditable="true"], #bottomNavInner, .bottom-nav')) {
      return;
    }
    e.preventDefault();
  }, { capture: true });

  document.addEventListener('dragstart', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('input, textarea, select, [contenteditable="true"], #bottomNavInner, .bottom-nav')) {
      return;
    }
    e.preventDefault();
  }, { capture: true });
}

// ==================== TEKAN LAMA LALU GESER & ANIMASI KLIK GLIDER TAB BAWAH ====================
function getClosestNavPillAtClientX(clientX) {
  const pills = Array.from(document.querySelectorAll('#bottomNavInner .nav-pill'));
  if (!pills.length) return null;

  const insidePill = pills.find(pill => {
    const rect = pill.getBoundingClientRect();
    return clientX >= rect.left && clientX <= rect.right;
  });
  if (insidePill) return insidePill;

  let closestPill = null;
  let minDist = Infinity;

  pills.forEach(pill => {
    const rect = pill.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const dist = Math.abs(clientX - centerX);
    if (dist < minDist) {
      minDist = dist;
      closestPill = pill;
    }
  });

  return closestPill;
}

function positionGliderAtClientX(clientX) {
  const inner = document.getElementById('bottomNavInner');
  const glider = document.getElementById('navActiveGlider');
  if (!inner || !glider) return null;

  if (navClickLiftTimeout) {
    clearTimeout(navClickLiftTimeout);
    navClickLiftTimeout = null;
  }

  const innerRect = inner.getBoundingClientRect();
  const gliderWidth = glider.offsetWidth || (document.querySelector('#bottomNavInner .nav-pill')?.offsetWidth || 64);
  const minX = 0;
  const maxX = Math.max(0, inner.clientWidth - gliderWidth);
  const rawLeft = clientX - innerRect.left - gliderWidth / 2;
  const clampedX = Math.max(minX, Math.min(maxX, rawLeft));

  const gliderCenterX = innerRect.left + clampedX + gliderWidth / 2;
  const targetPill = getClosestNavPillAtClientX(gliderCenterX);

  glider.classList.add('is-lifted');
  glider.style.transition = 'none';
  glider.style.width = `${gliderWidth}px`;
  glider.style.boxShadow = '0 6px 14px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(255, 255, 255, 0.45)';
  glider.style.transform = `translate3d(${clampedX}px, 0px, 0) scale(1.04)`;

  document.querySelectorAll('#bottomNavInner .nav-pill').forEach(p => {
    const isMatch = p === targetPill;
    p.classList.toggle('drag-hover', isMatch);
    p.style.transform = isMatch ? 'scale(1.02)' : 'scale(1)';
  });

  return targetPill ? (targetPill.dataset.tab || null) : null;
}

function animateGliderClickToPill(pill) {
  const glider = document.getElementById('navActiveGlider');
  if (!glider || !pill) return;

  if (navClickLiftTimeout) {
    clearTimeout(navClickLiftTimeout);
    navClickLiftTimeout = null;
  }

  const targetLeft = pill.offsetLeft;
  const targetWidth = pill.offsetWidth;

  glider.classList.add('is-lifted');
  glider.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease';
  glider.style.width = `${targetWidth}px`;
  glider.style.boxShadow = '0 6px 14px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(255, 255, 255, 0.45)';
  glider.style.transform = `translate3d(${targetLeft}px, 0px, 0) scale(1.04)`;

  navClickLiftTimeout = setTimeout(() => {
    if (navIsDraggingGlider) return;
    glider.classList.remove('is-lifted');
    glider.style.boxShadow = '';
    glider.style.transition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1), width 160ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease';
    glider.style.transform = `translate3d(${targetLeft}px, 0px, 0) scale(1)`;
  }, 150);
}

function clearNavLongPressTimer() {
  if (navLongPressTimer) {
    clearTimeout(navLongPressTimer);
    navLongPressTimer = null;
  }
}

function snapGliderToPill(pill) {
  const glider = document.getElementById('navActiveGlider');
  if (!glider || !pill) return;

  glider.classList.remove('is-lifted');
  glider.style.boxShadow = '';
  glider.style.transition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1), width 160ms cubic-bezier(0.22, 1, 0.36, 1)';
  glider.style.width = `${pill.offsetWidth}px`;
  glider.style.transform = `translate3d(${pill.offsetLeft}px, 0px, 0) scale(1)`;
}

function resetNavGliderDragState(restoreToActive = true, targetTabName = null) {
  clearNavLongPressTimer();
  const inner = document.getElementById('bottomNavInner');
  const glider = document.getElementById('navActiveGlider');

  if (inner) {
    inner.classList.remove('is-glider-dragging', 'is-glider-armed');
    inner.style.touchAction = '';
  }
  document.querySelectorAll('#bottomNavInner .nav-pill').forEach(p => {
    p.classList.remove('drag-hover');
    p.style.transform = '';
  });

  if (glider) {
    glider.classList.remove('is-lifted');
    glider.style.boxShadow = '';
  }

  navIsLongPressReady = false;
  navIsDraggingGlider = false;
  navHoveredTab = null;

  if (targetTabName) {
    const targetPill = document.querySelector(`#bottomNavInner .nav-pill[data-tab="${targetTabName}"]`);
    if (targetPill) {
      snapGliderToPill(targetPill);
      return;
    }
  }

  if (restoreToActive) {
    requestAnimationFrame(updateNavGlider);
  }
}

function applyTabSwitchImmediate(tabName) {
  if (!currentUser) {
    syncAuthScreenLock();
    switchAuthMode('login', true);
    return;
  }

  activeTabName = tabName;

  document.querySelectorAll('.tab-view').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));

  const sec = document.getElementById(`tab-${tabName}`);
  if (sec) sec.classList.add('active');

  const pill = document.querySelector(`.nav-pill[data-tab="${tabName}"]`);
  if (pill) {
    pill.classList.add('active');
    snapGliderToPill(pill);
  }

  closeCartDrawer();
  updateHeaderVisibility();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (tabName === 'kasir') {
    syncFilterButtons();
    renderKasirProducts();
  } else if (tabName === 'transaksi') {
    syncPeriodControlsUI();
    renderTransaksiCards();
    syncAllDataFromSheet(false);
  } else if (tabName === 'rekap') {
    syncPeriodControlsUI();
    renderRekap();
    syncAllDataFromSheet(false);
  } else if (tabName === 'akun') {
    renderAccountUI();
    applyAppearance();
  }
}

function installDraggableNavGlider() {
  const inner = document.getElementById('bottomNavInner');
  if (!inner) return;

  inner.addEventListener('click', e => {
    if (navSuppressNextClick) {
      e.preventDefault();
      e.stopPropagation();
      navSuppressNextClick = false;
    }
  }, true);

  inner.addEventListener('touchstart', e => {
    if (!currentUser || !e.touches || e.touches.length !== 1) return;
    const pill = e.target.closest ? e.target.closest('.nav-pill') : null;
    if (!pill) return;

    const touch = e.touches[0];
    navPressStartX = touch.clientX;
    navPressStartY = touch.clientY;
    navIsLongPressReady = false;
    navIsDraggingGlider = false;
    navSuppressNextClick = false;
    navHoveredTab = pill.dataset.tab || null;

    clearNavLongPressTimer();
    navLongPressTimer = setTimeout(() => {
      navIsLongPressReady = true;
      navIsDraggingGlider = true;
      inner.classList.add('is-glider-armed', 'is-glider-dragging');
      inner.style.touchAction = 'none';
      if (navigator.vibrate) {
        try { navigator.vibrate(18); } catch (err) {}
      }
      const hovered = positionGliderAtClientX(navPressStartX);
      if (hovered) navHoveredTab = hovered;
    }, 200);
  }, { passive: true });

  inner.addEventListener('touchmove', e => {
    if (!e.touches || e.touches.length !== 1) return;
    const touch = e.touches[0];

    if (!navIsLongPressReady) {
      const dx = Math.abs(touch.clientX - navPressStartX);
      const dy = Math.abs(touch.clientY - navPressStartY);
      if (dx > 12 || dy > 12) {
        clearNavLongPressTimer();
      }
      return;
    }

    if (navIsDraggingGlider) {
      if (e.cancelable) e.preventDefault();
      const hovered = positionGliderAtClientX(touch.clientX);
      if (hovered) navHoveredTab = hovered;
    }
  }, { passive: false });

  const finishGliderTouch = e => {
    const wasDragging = navIsDraggingGlider;
    const targetTab = navHoveredTab || activeTabName;

    clearNavLongPressTimer();

    if (wasDragging) {
      navSuppressNextClick = true;
      if (e && e.cancelable) e.preventDefault();
      resetNavGliderDragState(false, targetTab);
      if (targetTab) {
        applyTabSwitchImmediate(targetTab);
      }
      setTimeout(() => {
        navSuppressNextClick = false;
      }, 150);
      return;
    }

    resetNavGliderDragState(true);
  };

  inner.addEventListener('touchend', finishGliderTouch, { passive: false });
  inner.addEventListener('touchcancel', finishGliderTouch, { passive: false });

  let mouseHoldTimer = null;
  let mouseDragging = false;

  inner.addEventListener('mousedown', e => {
    if (!currentUser || e.button !== 0) return;
    const pill = e.target.closest ? e.target.closest('.nav-pill') : null;
    if (!pill) return;

    navPressStartX = e.clientX;
    navHoveredTab = pill.dataset.tab || null;
    mouseDragging = false;
    navSuppressNextClick = false;

    clearTimeout(mouseHoldTimer);
    mouseHoldTimer = setTimeout(() => {
      mouseDragging = true;
      inner.classList.add('is-glider-armed', 'is-glider-dragging');
      const hovered = positionGliderAtClientX(navPressStartX);
      if (hovered) navHoveredTab = hovered;
    }, 220);
  });

  document.addEventListener('mousemove', e => {
    if (!mouseDragging) return;
    const hovered = positionGliderAtClientX(e.clientX);
    if (hovered) navHoveredTab = hovered;
  });

  document.addEventListener('mouseup', () => {
    clearTimeout(mouseHoldTimer);
    if (!mouseDragging) return;
    const targetTab = navHoveredTab || activeTabName;
    mouseDragging = false;
    navSuppressNextClick = true;
    resetNavGliderDragState(false, targetTab);
    if (targetTab) {
      applyTabSwitchImmediate(targetTab);
    }
    setTimeout(() => {
      navSuppressNextClick = false;
    }, 150);
  });
}

// ==================== PARSER STOK OPSIONAL ====================
function parseOptionalStock(rawVal) {
  if (rawVal === null || rawVal === undefined) return null;
  const str = String(rawVal).trim();
  if (str === '' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined' || str === '-') {
    return null;
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.floor(num);
}

function hasTrackedStock(item) {
  return item && item.stock !== null && item.stock !== undefined && Number.isFinite(Number(item.stock));
}

// ==================== FILTER DATA STRICT PER AKUN ====================
function getActiveUsername() {
  return String(currentUser?.username || '').trim().toLowerCase();
}

function belongsToCurrentAccount(recordUsername) {
  const activeUser = getActiveUsername();
  if (!activeUser) return false;
  const targetUser = String(recordUsername || '').trim().toLowerCase();
  return Boolean(targetUser) && targetUser === activeUser;
}

function getAccountProducts() {
  return (Array.isArray(state.items) ? state.items : [])
    .filter(item => belongsToCurrentAccount(item.username));
}

function getAccountTransactions() {
  return (Array.isArray(state.transactions) ? state.transactions : [])
    .filter(trx => belongsToCurrentAccount(trx.username));
}

// ==================== HIDE / UNHIDE PASSWORD & ANIMASI HALUS AUTH ====================
function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isNowVisible = input.type === 'password';
  input.type = isNowVisible ? 'text' : 'password';

  if (btnEl) {
    btnEl.classList.toggle('is-visible', isNowVisible);
    const icon = btnEl.querySelector('i');
    if (icon) {
      icon.className = isNowVisible ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
    }
  }
}

function triggerAuthSmoothEntrance(formId = null) {
  if (currentUser) return;
  const card = document.getElementById('authSection');
  if (card) {
    card.classList.remove('smooth-enter-active');
    void card.offsetWidth;
    card.classList.add('smooth-enter-active');
  }

  const activeFormId = formId || (
    !document.getElementById('loginForm')?.classList.contains('hidden')
      ? 'loginForm'
      : 'registerForm'
  );
  const formEl = document.getElementById(activeFormId);
  if (formEl && !formEl.classList.contains('hidden')) {
    formEl.classList.remove('form-smooth-active');
    void formEl.offsetWidth;
    formEl.classList.add('form-smooth-active');
  }
}

function syncAuthScreenLock() {
  const isLoggedIn = Boolean(currentUser);
  document.body.classList.toggle('is-auth-locked', !isLoggedIn);
  if (isLoggedIn) {
    requestAnimationFrame(updateNavGlider);
  }
}

// ==================== SIGN IN WITH GOOGLE (GOOGLE IDENTITY SERVICES) ====================
function parseGoogleJwt(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split('')
      .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
      .join('')
  );
  return JSON.parse(jsonPayload);
}

async function handleGoogleCredentialResponse(response) {
  if (!response || !response.credential) {
    showToast('Token Google tidak ditemukan');
    return;
  }

  try {
    const profile = parseGoogleJwt(response.credential);
    const email = String(profile.email || '').trim().toLowerCase();
    const fullName = String(profile.name || email.split('@')[0] || 'Penjual KASIRMU').trim();
    const picture = String(profile.picture || '').trim();
    const googleSub = String(profile.sub || '').trim();

    if (!email) {
      showToast('Email akun Google tidak terbaca');
      return;
    }

    showToast('Menghubungkan akun Google ke KASIRMU...');

    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'googleLogin',
        idToken: response.credential,
        googleId: googleSub,
        email,
        sellerName: fullName,
        storeName: `Toko ${fullName}`,
        avatarUrl: picture
      })
    });

    const data = await res.json();
    if (data.status === 'success' && data.account) {
      cart = [];
      renderCart();
      saveAccount({
        ...data.account,
        avatarUrl: data.account.avatarUrl || picture,
        _googleAuth: true
      });
      await syncAllDataFromSheet(false);
      switchTab('home');
      showToast(
        data.isNewAccount
          ? 'Akun KASIRMU berhasil dibuat lewat Google! Lengkapi nomor WA sebelum upload barang.'
          : `Selamat datang kembali, ${data.account.storeName || fullName}!`
      );
    } else {
      showToast(data.message || 'Login dengan Google gagal diproses server');
    }
  } catch (err) {
    showToast('Gagal menghubungkan akun Google ke server');
  }
}

function initGoogleSignIn(attempt = 0) {
  if (googleSignInInitialized) return;

  if (!window.google || !window.google.accounts || !window.google.accounts.id) {
    if (attempt < 25) {
      setTimeout(() => initGoogleSignIn(attempt + 1), 250);
    }
    return;
  }

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleCredentialResponse,
    auto_select: false,
    cancel_on_tap_outside: true
  });

  const signInContainer = document.getElementById('googleSignInBtn');
  if (signInContainer) {
    signInContainer.innerHTML = '';
    google.accounts.id.renderButton(signInContainer, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 280
    });
  }

  const signUpContainer = document.getElementById('googleSignUpBtn');
  if (signUpContainer) {
    signUpContainer.innerHTML = '';
    google.accounts.id.renderButton(signUpContainer, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signup_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 280
    });
  }

  googleSignInInitialized = true;
}

// ==================== MODAL KONFIRMASI KUSTOM ====================
function openConfirmDialog({ title, message, confirmLabel, iconClass, isNeutral, onConfirm }) {
  const titleEl = document.getElementById('confirmDialogTitle');
  const msgEl = document.getElementById('confirmDialogMessage');
  const btnEl = document.getElementById('btnConfirmProceed');
  const iconWrap = document.getElementById('confirmDialogIcon');

  if (titleEl) titleEl.textContent = title || 'Konfirmasi';
  if (msgEl) msgEl.textContent = message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?';
  if (iconWrap) {
    iconWrap.classList.toggle('is-neutral', Boolean(isNeutral));
    iconWrap.innerHTML = `<i class="fa-solid ${iconClass || 'fa-triangle-exclamation'}"></i>`;
  }
  if (btnEl) {
    const actionIcon = isNeutral ? 'fa-check' : 'fa-trash-can';
    btnEl.innerHTML = `<i class="fa-solid ${actionIcon}"></i> ${confirmLabel || 'Ya, Lanjutkan'}`;
    btnEl.onclick = async () => {
      const fn = pendingConfirmCallback;
      closeConfirmDialog();
      if (typeof fn === 'function') await fn();
    };
  }

  pendingConfirmCallback = onConfirm;
  openModal('confirmDialogModal');
}

function closeConfirmDialog() {
  pendingConfirmCallback = null;
  closeModal('confirmDialogModal');
}

// ==================== NORMALISASI NOMOR WA ====================
function normalizeWaLeadingZero(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) {
    digits = '0' + digits.slice(2);
  } else if (!digits.startsWith('0')) {
    digits = '0' + digits;
  }
  digits = digits.replace(/^0+/, '0');
  return digits.length >= 2 ? digits : '';
}

function hasValidWaNumber(rawPhone) {
  const normalized = normalizeWaLeadingZero(rawPhone);
  return normalized.length >= 8;
}

function formatDashedPhone(rawPhone) {
  const normalized = normalizeWaLeadingZero(rawPhone);
  if (!normalized) return '-';
  const chunks = normalized.match(/.{1,4}/g);
  return chunks ? chunks.join('-') : normalized;
}

function attachLeadingZeroWaInputs() {
  ['regWa', 'editProfWa'].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;

    const ensureZero = () => {
      const raw = String(input.value || '').trim();
      if (!raw) {
        input.value = '';
        return;
      }
      let digits = raw.replace(/[^0-9]/g, '');
      if (!digits) {
        input.value = '';
        return;
      }
      if (digits.startsWith('62')) {
        digits = '0' + digits.slice(2);
      } else if (!digits.startsWith('0')) {
        digits = '0' + digits;
      }
      digits = digits.replace(/^0+/, '0');
      input.value = digits;
    };

    input.addEventListener('input', ensureZero);
    input.addEventListener('blur', ensureZero);
  });
}

function normalizeUserAccount(acc) {
  if (!acc || typeof acc !== 'object') return null;
  return {
    ...acc,
    username: String(acc.username || '').trim().toLowerCase(),
    wa: normalizeWaLeadingZero(acc.wa)
  };
}

// ==================== PENYIMPANAN LOKAL PER AKUN ====================
function loadBackupTransactions() {
  try {
    const raw = localStorage.getItem(TRX_BACKUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveBackupTransactions(trxList) {
  try {
    localStorage.setItem(TRX_BACKUP_KEY, JSON.stringify(Array.isArray(trxList) ? trxList : []));
  } catch (e) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const items = Array.isArray(parsed.items)
      ? parsed.items.map(it => ({ ...it, stock: parseOptionalStock(it.stock) }))
      : [];
    const mainTrx = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const backupTrx = loadBackupTransactions();
    const trx = mainTrx.length > 0 ? mainTrx : backupTrx;

    return {
      items,
      transactions: trx.map((t, idx) => normalizeTransaction(t, idx)).filter(Boolean)
    };
  } catch (e) {
    return {
      items: [],
      transactions: loadBackupTransactions().map((t, idx) => normalizeTransaction(t, idx)).filter(Boolean)
    };
  }
}

function saveState() {
  const trx = Array.isArray(state.transactions) ? state.transactions : [];
  saveBackupTransactions(trx);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      items: Array.isArray(state.items) ? state.items : [],
      transactions: trx
    }));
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
  currentUser = normalizeUserAccount(acc);
  try {
    if (currentUser) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(currentUser));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch (e) {}
  syncAuthScreenLock();
  updateHeaderVisibility();
  renderAccountUI();
  updateNavGlider();
}

function loadAppearance() {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    return raw ? JSON.parse(raw) : { color: 'hijau-tua', ui: 'default' };
  } catch (e) {
    return { color: 'hijau-tua', ui: 'default' };
  }
}

function saveAppearance() {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
  } catch (e) {}
}

function switchColorToneGroup(tone) {
  const isMuda = tone === 'muda';
  document.getElementById('toneBtnTua')?.classList.toggle('active', !isMuda);
  document.getElementById('toneBtnMuda')?.classList.toggle('active', isMuda);
  document.getElementById('colorGroupTua')?.classList.toggle('hidden', isMuda);
  document.getElementById('colorGroupMuda')?.classList.toggle('hidden', !isMuda);
}

function applyAppearance() {
  const color = appearance.color || 'hijau-tua';
  const ui = appearance.ui || 'default';

  document.body.setAttribute('data-theme', color);
  document.body.setAttribute('data-ui', ui);

  if (color.endsWith('-muda') || color === 'putih') {
    switchColorToneGroup('muda');
  } else {
    switchColorToneGroup('tua');
  }

  document.querySelectorAll('.swatch-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.color === color);
  });

  document.querySelectorAll('.ui-style-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.ui === ui);
  });

  requestAnimationFrame(updateNavGlider);
}

function setColorTheme(colorName) {
  appearance.color = colorName;
  saveAppearance();
  applyAppearance();
  showToast(`Tema warna: ${colorName}`);
}

function setUiStyle(uiName) {
  appearance.ui = uiName;
  saveAppearance();
  applyAppearance();
  showToast(`Gaya UI: ${uiName}`);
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

function getAvatarHtml(user) {
  const avatarUrl = user.avatarId
    ? `https://lh3.googleusercontent.com/d/${user.avatarId}`
    : (user.avatarUrl || '');
  if (avatarUrl) {
    return `<img src="${avatarUrl}" alt="Foto Profil" draggable="false" />`;
  }
  return (user.storeName || 'AK').slice(0, 2).toUpperCase();
}

function updateHeaderVisibility() {
  const header = document.getElementById('mainAppHeader');
  if (!header) return;

  if (activeTabName === 'akun') {
    header.classList.add('header-hidden-for-auth');
  } else {
    header.classList.remove('header-hidden-for-auth');
  }

  if (currentUser) {
    document.getElementById('headerAvatar').innerHTML = getAvatarHtml(currentUser);
    document.getElementById('headerTitle').textContent = currentUser.storeName;
    document.getElementById('headerSubtitle').textContent = currentUser.sellerName || '';
  } else {
    document.getElementById('headerAvatar').innerHTML = '<i class="fa-regular fa-user"></i>';
    document.getElementById('headerTitle').textContent = 'KASIRMU';
    document.getElementById('headerSubtitle').textContent = 'Nama Penjual';
  }
}

function updateNavGlider() {
  if (navIsDraggingGlider) return;
  const inner = document.getElementById('bottomNavInner');
  const glider = document.getElementById('navActiveGlider');
  const activePill = document.querySelector('.nav-pill.active');
  if (!inner || !glider || !activePill) return;

  glider.classList.remove('is-lifted');
  glider.style.boxShadow = '';
  glider.style.width = `${activePill.offsetWidth}px`;
  glider.style.transform = `translate3d(${activePill.offsetLeft}px, 0px, 0) scale(1)`;
}

function switchTab(tabName) {
  if (navSuppressNextClick) {
    navSuppressNextClick = false;
    return;
  }

  if (!currentUser) {
    syncAuthScreenLock();
    switchAuthMode('login', true);
    return;
  }

  activeTabName = tabName;

  document.querySelectorAll('.tab-view').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));

  const sec = document.getElementById(`tab-${tabName}`);
  if (sec) sec.classList.add('active');

  const pill = document.querySelector(`.nav-pill[data-tab="${tabName}"]`);
  if (pill) {
    pill.classList.add('active');
    animateGliderClickToPill(pill);
  }

  closeCartDrawer();

  updateHeaderVisibility();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (tabName === 'kasir') {
    syncFilterButtons();
    renderKasirProducts();
  } else if (tabName === 'transaksi') {
    syncPeriodControlsUI();
    renderTransaksiCards();
    syncAllDataFromSheet(false);
  } else if (tabName === 'rekap') {
    syncPeriodControlsUI();
    renderRekap();
    syncAllDataFromSheet(false);
  } else if (tabName === 'akun') {
    renderAccountUI();
    applyAppearance();
  }
}

function openCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (!panel) return;
  renderCart();
  panel.classList.add('open');
}

function closeCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (!panel) return;
  panel.classList.remove('open');
}

function toggleCartDrawer() {
  const panel = document.getElementById('cartPanel');
  if (!panel) return;
  if (panel.classList.contains('open')) {
    closeCartDrawer();
  } else {
    openCartDrawer();
  }
}

function goToKasirCategory(cat) {
  activeKasirFilter = cat;
  switchTab('kasir');
}

function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove('open');
}

// ==================== BARCODE SCANNER ====================
async function openBarcodeScanner(targetMode) {
  scannerTargetMode = targetMode;
  const titleEl = document.getElementById('scannerModalTitle');
  const statusEl = document.getElementById('scannerStatusText');
  const manualInput = document.getElementById('manualBarcodeInput');

  if (manualInput) manualInput.value = '';
  if (titleEl) {
    titleEl.textContent = targetMode === 'kasir'
      ? 'Scan Barcode Kasir'
      : 'Scan Barcode Barang';
  }
  if (statusEl) {
    statusEl.textContent = 'Menyiapkan kamera...';
  }

  openModal('barcodeScannerModal');
  await startCameraBarcodeDetection();
}

async function startCameraBarcodeDetection() {
  stopCameraBarcodeDetection();
  scannerActive = true;

  const videoEl = document.getElementById('barcodeVideo');
  const statusEl = document.getElementById('scannerStatusText');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (statusEl) statusEl.textContent = 'Kamera tidak tersedia di perangkat ini. Masukkan kode barcode secara manual.';
    return;
  }

  try {
    scannerStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    if (videoEl) {
      videoEl.srcObject = scannerStream;
      await videoEl.play();
    }

    if ('BarcodeDetector' in window) {
      const detector = new BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code']
      });
      if (statusEl) statusEl.textContent = 'Arahkan barcode ke bingkai...';

      const scanFrame = async () => {
        if (!scannerActive || !videoEl || videoEl.readyState < 2) {
          if (scannerActive) scannerAnimId = requestAnimationFrame(scanFrame);
          return;
        }
        try {
          const codes = await detector.detect(videoEl);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const rawCode = String(codes[0].rawValue).trim();
            handleDetectedBarcode(rawCode);
            return;
          }
        } catch (e) {}
        if (scannerActive) scannerAnimId = requestAnimationFrame(scanFrame);
      };

      scannerAnimId = requestAnimationFrame(scanFrame);
    } else {
      if (statusEl) {
        statusEl.textContent = 'Scanner otomatis tidak didukung browser ini. Ketik atau scan kode barcode di kolom bawah.';
      }
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = 'Izin kamera ditolak/tidak aktif. Kamu tetap bisa isi atau scan barcode manual di bawah.';
    }
  }
}

function stopCameraBarcodeDetection() {
  scannerActive = false;
  if (scannerAnimId) {
    cancelAnimationFrame(scannerAnimId);
    scannerAnimId = null;
  }
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
  const videoEl = document.getElementById('barcodeVideo');
  if (videoEl) videoEl.srcObject = null;
}

function closeBarcodeScannerModal() {
  stopCameraBarcodeDetection();
  closeModal('barcodeScannerModal');
  if (activeTabName === 'akun' && currentUser) {
    requestAnimationFrame(() => {
      renderAccountUI();
      updateNavGlider();
    });
  }
}

function submitManualBarcode() {
  const val = String(document.getElementById('manualBarcodeInput')?.value || '').trim();
  if (!val) {
    showToast('Masukkan nomor barcode dulu');
    return;
  }
  handleDetectedBarcode(val);
}

function handleDetectedBarcode(code) {
  closeBarcodeScannerModal();

  if (scannerTargetMode === 'kasir') {
    const accountItems = getAccountProducts();
    const matched = accountItems.find(
      item => String(item.barcode || '').trim().toLowerCase() === code.toLowerCase()
    );
    if (matched) {
      addToCart(matched.id);
    } else {
      showToast(`Barcode ${code} tidak ditemukan di akun ini`);
    }
  } else if (scannerTargetMode === 'upload') {
    const upInput = document.getElementById('upProdBarcode');
    if (upInput) upInput.value = code;
    showToast(`Barcode terisi: ${code}`);
  } else if (scannerTargetMode === 'editProduct') {
    const editInput = document.getElementById('editProdBarcode');
    if (editInput) editInput.value = code;
    showToast(`Barcode terisi: ${code}`);
  }

  if (activeTabName === 'akun' && currentUser) {
    requestAnimationFrame(() => {
      renderAccountUI();
      updateNavGlider();
    });
  }
}

// ==================== PARSER TANGGAL & SINKRONISASI GOOGLE SHEET PER AKUN ====================
function parseNumberFlexible(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const str = String(val || '0').trim();
  const noCurrency = str.replace(/rp/gi, '').trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(noCurrency)) {
    return Number(noCurrency.replace(/\./g, '').replace(',', '.')) || 0;
  }
  const cleaned = noCurrency.replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDateFlexible(rawDate) {
  if (!rawDate && rawDate !== 0) return new Date();
  if (rawDate instanceof Date && !isNaN(rawDate.getTime())) return rawDate;

  if (typeof rawDate === 'number' || /^\d+(\.\d+)?$/.test(String(rawDate).trim())) {
    const num = Number(rawDate);
    if (num > 30000 && num < 100000) {
      return new Date(Math.round((num - 25569) * 86400 * 1000));
    }
    if (num >= 1e9 && num < 1e11) {
      return new Date(num * 1000);
    }
    if (num >= 1e11) {
      return new Date(num);
    }
  }

  const str = String(rawDate).trim();

  const idMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[,\sT]+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/
  );
  if (idMatch) {
    let day = Number(idMatch[1]);
    let month = Number(idMatch[2]) - 1;
    const year = Number(idMatch[3]);
    const hour = Number(idMatch[4] || 0);
    const min = Number(idMatch[5] || 0);
    const sec = Number(idMatch[6] || 0);

    if (month > 11 && day <= 12) {
      const tmp = day;
      day = month + 1;
      month = tmp - 1;
    }
    const d = new Date(year, month, day, hour, min, sec);
    if (!isNaN(d.getTime())) return d;
  }

  const monthMap = {
    jan: 0, januari: 0, january: 0,
    feb: 1, februari: 1, february: 1,
    mar: 2, maret: 2, march: 2,
    apr: 3, april: 3,
    mei: 4, may: 4,
    jun: 5, juni: 5, june: 5,
    jul: 6, juli: 6, july: 6,
    agu: 7, ags: 7, agustus: 7, aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    okt: 9, oktober: 9, oct: 9, october: 9,
    nov: 10, november: 10,
    des: 11, desember: 11, dec: 11, december: 11
  };
  const textMonthMatch = str.match(
    /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})(?:[,\s]+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/
  );
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const mKey = textMonthMatch[2].toLowerCase();
    const year = Number(textMonthMatch[3]);
    const hour = Number(textMonthMatch[4] || 0);
    const min = Number(textMonthMatch[5] || 0);
    const sec = Number(textMonthMatch[6] || 0);
    if (mKey in monthMap) {
      const d = new Date(year, monthMap[mKey], day, hour, min, sec);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const isoOrStandard = new Date(str);
  if (!isNaN(isoOrStandard.getTime())) return isoOrStandard;

  return new Date();
}

function parseItemsTextFlexible(rawItems) {
  if (Array.isArray(rawItems)) return rawItems;
  if (typeof rawItems !== 'string' || !rawItems.trim()) return [];

  const trimmed = rawItems.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch (e) {}
  }

  return trimmed.split(/[,;\n]+/).map(part => {
    const clean = part.trim();
    if (!clean) return null;
    const matchQty = clean.match(/^(.*?)\s*[x×]\s*(\d+)$/i);
    if (matchQty) {
      return {
        name: matchQty[1].trim() || 'Barang',
        qty: Math.max(1, Number(matchQty[2]) || 1),
        price: 0,
        costPrice: 0
      };
    }
    return { name: clean, qty: 1, price: 0, costPrice: 0 };
  }).filter(Boolean);
}

function rowsArrayToObjects(rows) {
  if (!Array.isArray(rows) || rows.length < 2 || !Array.isArray(rows[0])) return rows;
  const headers = rows[0].map(h => String(h || '').trim());
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = row[i];
    });
    return obj;
  });
}

function getFieldCaseInsensitive(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  const objKeys = Object.keys(obj);
  for (const target of keys) {
    if (obj[target] !== undefined && obj[target] !== '') return obj[target];
    const found = objKeys.find(k => k.toLowerCase().replace(/[\s_]/g, '') === target.toLowerCase().replace(/[\s_]/g, ''));
    if (found && obj[found] !== undefined && obj[found] !== '') return obj[found];
  }
  return undefined;
}

function normalizeTransaction(raw, indexFallback = 0) {
  if (!raw || typeof raw !== 'object') return null;

  const rawItemsVal = getFieldCaseInsensitive(raw, ['items', 'detailItems', 'barang', 'item', 'produk', 'detail']);
  const parsedItems = parseItemsTextFlexible(rawItemsVal);
  const normalizedItems = parsedItems.map(it => ({
    id: getFieldCaseInsensitive(it, ['id', 'productId']) || '',
    name: getFieldCaseInsensitive(it, ['name', 'nama', 'productName', 'namaBarang']) || 'Barang',
    costPrice: parseNumberFlexible(getFieldCaseInsensitive(it, ['costPrice', 'hargaAwal', 'modal'])),
    price: parseNumberFlexible(getFieldCaseInsensitive(it, ['price', 'hargaJual', 'harga'])),
    qty: Math.max(1, parseNumberFlexible(getFieldCaseInsensitive(it, ['qty', 'jumlah'])) || 1)
  }));

  const rawDateVal = getFieldCaseInsensitive(raw, [
    'date', 'createdAt', 'tanggal', 'tgl', 'timestamp', 'waktu', 'datetime'
  ]) ?? new Date().toISOString();
  const dateObj = parseDateFlexible(rawDateVal);

  const subtotal =
    parseNumberFlexible(getFieldCaseInsensitive(raw, ['subtotal', 'sub_total'])) ||
    normalizedItems.reduce((s, it) => s + it.price * it.qty, 0);
  const diskonRp = parseNumberFlexible(getFieldCaseInsensitive(raw, ['diskonRp', 'diskon', 'discount']));
  const pajakRp = parseNumberFlexible(getFieldCaseInsensitive(raw, ['pajakRp', 'pajak', 'tax']));
  const total =
    parseNumberFlexible(getFieldCaseInsensitive(raw, ['total', 'totalBayar', 'nominal', 'grandTotal', 'jumlahBayar'])) ||
    Math.max(0, subtotal - diskonRp + pajakRp);

  const method = String(
    getFieldCaseInsensitive(raw, ['method', 'metode', 'paymentMethod', 'pembayaran', 'metodeBayar']) || 'Tunai'
  ).trim() || 'Tunai';

  const status = String(
    getFieldCaseInsensitive(raw, ['status', 'keterangan']) || (method === 'Piutang' ? 'Piutang' : 'Lunas')
  ).trim() || 'Lunas';

  const id = String(
    getFieldCaseInsensitive(raw, ['id', 'trxId', 'kode', 'noTransaksi', 'kodeTransaksi']) || `TRX-${indexFallback + 1}`
  ).trim();

  const ownerUsername = String(
    getFieldCaseInsensitive(raw, ['username', 'user', 'akun', 'owner']) || ''
  ).trim().toLowerCase();

  return {
    id,
    username: ownerUsername,
    date: dateObj.toISOString(),
    items: normalizedItems,
    subtotal: subtotal || total,
    diskonRp,
    pajakRp,
    total,
    paidAmount: parseNumberFlexible(getFieldCaseInsensitive(raw, ['paidAmount', 'uangDiterima', 'bayar', 'tunai']) ?? total),
    changeAmount: parseNumberFlexible(getFieldCaseInsensitive(raw, ['changeAmount', 'kembalian', 'kembali'])),
    method,
    status
  };
}

function extractTransactionsFromPayload(payload) {
  if (!payload) return null;
  if (Array.isArray(payload)) return rowsArrayToObjects(payload);

  const candidateKeys = [
    'transactions', 'transaksi', 'trx', 'riwayat', 'orders', 'sales',
    'penjualan', 'rows', 'records', 'result', 'list'
  ];

  const objKeys = Object.keys(payload);
  for (const target of candidateKeys) {
    const matchedKey = objKeys.find(k => k.toLowerCase() === target.toLowerCase());
    if (matchedKey && Array.isArray(payload[matchedKey])) {
      return rowsArrayToObjects(payload[matchedKey]);
    }
  }

  if (payload.data) {
    if (Array.isArray(payload.data)) return rowsArrayToObjects(payload.data);
    if (typeof payload.data === 'object') {
      const dataKeys = Object.keys(payload.data);
      for (const target of candidateKeys) {
        const matchedKey = dataKeys.find(k => k.toLowerCase() === target.toLowerCase());
        if (matchedKey && Array.isArray(payload.data[matchedKey])) {
          return rowsArrayToObjects(payload.data[matchedKey]);
        }
      }
    }
  }

  return null;
}

async function fetchJsonSafe(url, options = { mode: 'cors', cache: 'no-store' }) {
  try {
    const res = await fetch(url, options);
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

async function syncAllDataFromSheet(showFeedback = false) {
  const activeUser = getActiveUsername();
  if (!activeUser) {
    renderKasirProducts();
    renderTransaksiCards();
    renderRekap();
    return;
  }

  try {
    const stamp = Date.now();
    const userParam = `&username=${encodeURIComponent(activeUser)}`;

    const requests = [
      () => fetchJsonSafe(`${APPS_SCRIPT_URL}?action=getAll${userParam}&t=${stamp}`),
      () => fetchJsonSafe(`${APPS_SCRIPT_URL}?action=getTransactions${userParam}&t=${stamp}`),
      () => fetchJsonSafe(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'getAll',
          username: activeUser
        })
      }),
      () => fetchJsonSafe(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'getTransactions',
          username: activeUser
        })
      })
    ];

    let foundSheetTransactions = null;
    let foundSheetProducts = null;

    for (const runReq of requests) {
      const payload = await runReq();
      if (!payload) continue;

      if (!foundSheetProducts) {
        const rawProds = payload.products || payload.data?.products;
        if (Array.isArray(rawProds)) {
          foundSheetProducts = rowsArrayToObjects(rawProds);
        }
      }

      if (!foundSheetTransactions) {
        const extractedTrx = extractTransactionsFromPayload(payload);
        if (Array.isArray(extractedTrx)) {
          foundSheetTransactions = extractedTrx;
        }
      }

      if (foundSheetProducts !== null && foundSheetTransactions !== null) break;
    }

    if (Array.isArray(foundSheetProducts)) {
      const otherAccountProducts = (Array.isArray(state.items) ? state.items : [])
        .filter(p => !belongsToCurrentAccount(p.username));

      const currentAccountProducts = foundSheetProducts
        .filter(p => belongsToCurrentAccount(p.username))
        .map(p => ({
          ...p,
          username: String(p.username || '').trim().toLowerCase(),
          costPrice: parseNumberFlexible(p.costPrice ?? p.hargaAwal),
          price: parseNumberFlexible(p.price ?? p.hargaJual),
          stock: parseOptionalStock(p.stock ?? p.stok)
        }));

      state.items = [...currentAccountProducts, ...otherAccountProducts];
    }

    if (Array.isArray(foundSheetTransactions)) {
      const otherAccountTrx = (Array.isArray(state.transactions) ? state.transactions : [])
        .filter(t => !belongsToCurrentAccount(t.username));

      const sheetMap = new Map();
      foundSheetTransactions.forEach((row, idx) => {
        const norm = normalizeTransaction(row, idx);
        if (!norm) return;
        const owner = norm.username || activeUser;
        if (owner === activeUser) {
          sheetMap.set(norm.id, { ...norm, username: owner });
        }
      });

      const currentAccountTrx = Array.from(sheetMap.values())
        .sort((a, b) => new Date(b.date) - new Date(a.date));

      state.transactions = [...currentAccountTrx, ...otherAccountTrx];
    }

    saveState();
    renderKasirProducts();
    renderTransaksiCards();
    renderRekap();
    renderAccountUI();

    if (showFeedback) {
      const countUserTrx = getAccountTransactions().length;
      showToast(`Sinkron akun @${activeUser}: ${countUserTrx} transaksi`);
    }
  } catch (err) {
    if (showFeedback) showToast('Gagal sinkron ke Google Sheet');
  }
}

async function refreshCurrentSession() {
  if (!currentUser || !currentUser.id) return;
  try {
    const payload = currentUser._googleAuth
      ? {
          action: 'googleLogin',
          googleId: currentUser.googleId || '',
          email: currentUser.email || '',
          sellerName: currentUser.sellerName || '',
          storeName: currentUser.storeName || '',
          avatarUrl: currentUser.avatarUrl || ''
        }
      : {
          action: 'login',
          loginId: currentUser.username || currentUser.email,
          password: currentUser._password || ''
        };

    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.status === 'success' && data.account) {
      saveAccount({
        ...data.account,
        _password: currentUser._password || '',
        _googleAuth: Boolean(currentUser._googleAuth)
      });
    }
  } catch (e) {}
}

// ==================== KASIR & MANAJEMEN STOK ====================
function setKasirFilter(cat) {
  activeKasirFilter = cat;
  syncFilterButtons();
  renderKasirProducts();
}

function syncFilterButtons() {
  document.querySelectorAll('#categoryFilterScroll .filter-chip').forEach(btn => {
    const cat = btn.dataset.cat || btn.textContent.trim();
    btn.classList.toggle('active', cat === activeKasirFilter);
  });
}

function renderKasirProducts() {
  const grid = document.getElementById('kasirProductGrid');
  if (!grid) return;

  const accountItems = getAccountProducts();
  const list = accountItems.filter(item => {
    if (activeKasirFilter === 'Semua') return true;
    return item.category === activeKasirFilter;
  });

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-solid fa-box-open"></i>
        <p>Belum ada barang di kategori ${activeKasirFilter} untuk akun ini.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map(item => {
    const imgUrl = item.driveId
      ? `https://lh3.googleusercontent.com/d/${item.driveId}`
      : (item.imageUrl || '');

    const tracked = hasTrackedStock(item);
    const stockVal = tracked ? Number(item.stock) : null;
    const isOutOfStock = tracked && stockVal <= 0;
    const isLowStock = tracked && stockVal > 0 && stockVal <= 3;

    const stockBadgeHtml = tracked
      ? `<span class="prod-stock-pill ${isOutOfStock ? 'is-empty' : (isLowStock ? 'is-low' : '')}">
           ${isOutOfStock ? 'Habis' : `Stok: ${stockVal}`}
         </span>`
      : '';

    return `
      <div class="product-card ${isOutOfStock ? 'is-out-of-stock' : ''}">
        <div>
          <div class="prod-thumb">
            <span class="prod-cat-floating">${item.category}</span>
            ${stockBadgeHtml}
            ${imgUrl
              ? `<img src="${imgUrl}" alt="${item.name}" loading="lazy" draggable="false" />`
              : `<i class="fa-solid fa-image"></i>`}
          </div>
          <div class="prod-barcode-row">
            ${item.barcode
              ? `<span class="prod-barcode-tag"><i class="fa-solid fa-barcode"></i> ${item.barcode}</span>`
              : `<span class="prod-barcode-tag"><i class="fa-solid fa-tag"></i> ${item.category}</span>`}
          </div>
          <div class="prod-title">${item.name}</div>
        </div>
        <div class="prod-bottom">
          <span class="prod-price">${formatRp(item.price)}</span>
          <button
            type="button"
            class="btn-add-circle"
            onclick="addToCart('${item.id}')"
            ${isOutOfStock ? 'disabled title="Stok habis"' : 'title="Tambah ke Keranjang"'}
          >
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function addToCart(id) {
  const accountItems = getAccountProducts();
  const prod = accountItems.find(i => String(i.id) === String(id));
  if (!prod) return;

  const tracked = hasTrackedStock(prod);
  const availableStock = tracked ? Math.max(0, Number(prod.stock)) : Infinity;

  if (tracked && availableStock <= 0) {
    showToast(`Stok ${prod.name} sudah habis!`);
    return;
  }

  const found = cart.find(c => String(c.id) === String(id));
  if (found) {
    if (tracked && found.qty + 1 > availableStock) {
      showToast(`Stok ${prod.name} tersisa ${availableStock}`);
      return;
    }
    found.qty += 1;
    found.stock = tracked ? availableStock : null;
  } else {
    cart.push({
      ...prod,
      costPrice: Number(prod.costPrice) || 0,
      price: Number(prod.price) || 0,
      stock: tracked ? availableStock : null,
      qty: 1
    });
  }
  renderCart();
  showToast(`+ ${prod.name}`);
}

function changeQty(id, delta) {
  const idx = cart.findIndex(c => String(c.id) === String(id));
  if (idx === -1) return;

  if (delta > 0) {
    const latestProd = getAccountProducts().find(i => String(i.id) === String(id));
    const stockLimit = latestProd && hasTrackedStock(latestProd)
      ? Math.max(0, Number(latestProd.stock))
      : (hasTrackedStock(cart[idx]) ? Number(cart[idx].stock) : Infinity);

    if (cart[idx].qty + delta > stockLimit) {
      showToast(`Stok ${cart[idx].name} tersisa ${stockLimit}`);
      return;
    }
  }

  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  renderCart();
}

function confirmClearCart() {
  if (!cart.length) {
    showToast('Keranjang sudah kosong');
    return;
  }
  openConfirmDialog({
    title: 'Kosongkan Keranjang?',
    message: 'Semua barang yang ada di keranjang belanja akan dihapus.',
    confirmLabel: 'Ya, Kosongkan',
    iconClass: 'fa-basket-shopping',
    onConfirm: () => {
      clearCart();
      showToast('Keranjang dikosongkan');
    }
  });
}

function clearCart() {
  cart = [];
  renderCart();
}

function hitungRincian() {
  const subtotal = cart.reduce((sum, i) => sum + (Number(i.price) || 0) * i.qty, 0);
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
  const drawerBadge = document.getElementById('cartDrawerItemCount');
  if (drawerBadge) drawerBadge.textContent = `${count} Item`;

  const box = document.getElementById('cartItemsContainer');
  if (!box) return;

  if (!cart.length) {
    box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-basket-shopping"></i><p>Keranjang masih kosong.</p></div>`;
  } else {
    box.innerHTML = cart.map(item => `
      <div class="cart-item-card">
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <div class="cart-item-meta">
            <span class="cart-unit-price">${formatRp(item.price)} / pcs</span>
            <span class="cart-line-subtotal">
              <i class="fa-solid fa-bag-shopping qty-inline-icon"></i>
              ${formatRp(item.price * item.qty)}
            </span>
          </div>
        </div>
        <div class="qty-controls">
          <button type="button" class="qty-btn" onclick="changeQty('${item.id}', -1)" title="Kurangi jumlah">
            <i class="fa-solid fa-minus"></i>
          </button>
          <strong class="qty-count-num">${item.qty}</strong>
          <button type="button" class="qty-btn plus" onclick="changeQty('${item.id}', 1)" title="Tambah jumlah">
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>
    `).join('');
  }
  updateCartSummary();
}

// ==================== CHECKOUT, POTONG STOK OTOMATIS & STRUK TERMAL 58MM ====================
function openCheckoutModal() {
  if (!cart.length) {
    showToast('Keranjang masih kosong');
    return;
  }
  const { total } = hitungRincian();
  document.getElementById('modalPayTotal').textContent = formatRp(total);

  const firstPresetBtn = document.querySelector('.cash-preset-btn[data-preset="pas"]');
  applyCashPreset('pas', firstPresetBtn, false);

  openModal('checkoutModal');
}

function selectPay(method, el) {
  selectedPayMethod = method;
  document.querySelectorAll('.pay-method').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  const isCash = method === 'Tunai';
  document.getElementById('tunaiBox').style.display = isCash ? 'block' : 'none';
  if (isCash) {
    hitungKembalian();
  }
}

function applyCashPreset(preset, btnEl, shouldFocusCustom = true) {
  activeCashPreset = preset;
  document.querySelectorAll('.cash-preset-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const customWrap = document.getElementById('customCashInputWrap');
  const cashInput = document.getElementById('uangDiterimaInput');
  const { total } = hitungRincian();

  if (preset === 'lainnya') {
    if (customWrap) customWrap.classList.remove('hidden');
    if (cashInput) {
      cashInput.value = '';
      if (shouldFocusCustom) {
        setTimeout(() => cashInput.focus(), 40);
      }
    }
  } else {
    if (customWrap) customWrap.classList.add('hidden');
    if (cashInput) {
      cashInput.value = preset === 'pas' ? total : Number(preset);
    }
  }

  hitungKembalian();
}

function hitungKembalian() {
  const { total } = hitungRincian();
  const rawVal = document.getElementById('uangDiterimaInput')?.value;
  const diterima = activeCashPreset === 'pas'
    ? total
    : (rawVal === '' || rawVal === undefined ? 0 : (Number(rawVal) || 0));
  const selisih = diterima - total;
  document.getElementById('kembalianText').textContent = selisih >= 0
    ? formatRp(selisih)
    : `Kurang ${formatRp(Math.abs(selisih))}`;
}

async function selesaikanTransaksi() {
  const activeUser = getActiveUsername();
  if (!activeUser) {
    showToast('Silakan masuk akun terlebih dahulu');
    return;
  }

  for (const cartItem of cart) {
    const prod = state.items.find(
      p => String(p.id) === String(cartItem.id) && belongsToCurrentAccount(p.username)
    );
    if (prod && hasTrackedStock(prod)) {
      const currentStock = Math.max(0, Number(prod.stock));
      if (cartItem.qty > currentStock) {
        showToast(`Stok ${prod.name} tidak cukup (tersisa ${currentStock})`);
        return;
      }
    }
  }

  const { subtotal, diskonRp, pajakRp, total } = hitungRincian();
  const rawCashVal = document.getElementById('uangDiterimaInput')?.value;
  const diterima = selectedPayMethod === 'Tunai'
    ? (activeCashPreset === 'pas'
        ? total
        : (rawCashVal === '' || rawCashVal === undefined ? 0 : (Number(rawCashVal) || 0)))
    : total;

  if (selectedPayMethod === 'Tunai' && diterima < total) {
    showToast('Uang tunai kurang');
    return;
  }

  const kembalian = selectedPayMethod === 'Tunai' ? Math.max(0, diterima - total) : 0;

  cart.forEach(cartItem => {
    const prodIdx = state.items.findIndex(
      p => String(p.id) === String(cartItem.id) && belongsToCurrentAccount(p.username)
    );
    if (prodIdx !== -1 && hasTrackedStock(state.items[prodIdx])) {
      const prevStock = Math.max(0, Number(state.items[prodIdx].stock));
      state.items[prodIdx].stock = Math.max(0, prevStock - (Number(cartItem.qty) || 1));
    }
  });

  const trx = {
    id: 'TRX-' + Date.now().toString().slice(-5),
    date: new Date().toISOString(),
    username: activeUser,
    storeName: currentUser?.storeName || '',
    items: cart.map(c => ({
      id: c.id,
      name: c.name,
      costPrice: Number(c.costPrice) || 0,
      price: Number(c.price) || 0,
      qty: Number(c.qty) || 1
    })),
    subtotal,
    diskonRp,
    pajakRp,
    total,
    paidAmount: diterima,
    changeAmount: kembalian,
    method: selectedPayMethod,
    status: selectedPayMethod === 'Piutang' ? 'Piutang' : 'Lunas'
  };

  state.transactions.unshift(trx);
  saveState();

  closeModal('checkoutModal');
  closeCartDrawer();
  clearCart();
  renderKasirProducts();
  renderTransaksiCards();
  renderRekap();
  renderAccountUI();
  bukaStruk(trx.id);

  try {
    await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'saveTransaction',
        ...trx,
        itemsText: trx.items.map(i => `${i.name} (${i.qty})`).join(', '),
        transaction: trx
      })
    });
    await syncAllDataFromSheet(false);
  } catch (e) {}
}

function bukaStruk(trxId) {
  const trx = getAccountTransactions().find(t => t.id === trxId);
  if (!trx) return;

  const storeName = currentUser?.storeName || 'KASIRMU';
  const formattedPhone = formatDashedPhone(currentUser?.wa || '');

  const rows = (Array.isArray(trx.items) && trx.items.length > 0)
    ? trx.items.map(i => `
        <div class="mp-item-title">${i.name}</div>
        <div class="mp-row">
          <span>(${i.qty}) &times; ${formatRp(i.price)}</span>
          <strong>${formatRp(i.price * i.qty)}</strong>
        </div>
      `).join('')
    : `<div class="mp-item-title">Item Transaksi</div>`;

  const cashLines = trx.method === 'Tunai' ? `
    <div class="mp-row">
      <span>Bayar</span>
      <span>${formatRp(trx.paidAmount ?? trx.total)}</span>
    </div>
    <div class="mp-row">
      <span>Kembali</span>
      <span>${formatRp(trx.changeAmount ?? 0)}</span>
    </div>
  ` : '';

  document.getElementById('receiptContent').innerHTML = `
    <div class="mp-center">
      <div class="mp-title">${storeName}</div>
    </div>
    <div class="mp-line"></div>
    <div class="mp-row">
      <span>${trx.id}</span>
      <span>${trx.status}</span>
    </div>
    <div class="mp-row">
      <span>${parseDateFlexible(trx.date).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span>
      <span>${trx.method}</span>
    </div>
    <div class="mp-line"></div>
    ${rows}
    <div class="mp-line"></div>
    <div class="mp-row">
      <span>Subtotal</span>
      <span>${formatRp(trx.subtotal)}</span>
    </div>
    ${trx.diskonRp > 0 ? `
      <div class="mp-row">
        <span>Diskon</span>
        <span>-${formatRp(trx.diskonRp)}</span>
      </div>
    ` : ''}
    ${trx.pajakRp > 0 ? `
      <div class="mp-row">
        <span>Pajak</span>
        <span>${formatRp(trx.pajakRp)}</span>
      </div>
    ` : ''}
    <div class="mp-total-row">
      <span>TOTAL</span>
      <span>${formatRp(trx.total)}</span>
    </div>
    ${cashLines}
    <div class="mp-line"></div>
    <div class="mp-foot">Terima kasih udah membeli di ${storeName}, dan kapan saja saya siap melayani.</div>
    <div class="mp-phone">No Tlp : ${formattedPhone}</div>
  `;
  openModal('receiptModal');
}

function printMiniReceipt() {
  const slipEl = document.getElementById('receiptContent');
  if (!slipEl) return;

  const printWin = window.open('', '_blank', 'width=260,height=520');
  if (!printWin) {
    window.print();
    return;
  }

  printWin.document.open();
  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <title>Struk Termal 58mm</title>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
      <style>
        @page { size: 58mm auto; margin: 0; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 58mm;
          background: #ffffff;
          color: #0f172a;
          font-family: 'Plus Jakarta Sans', sans-serif;
          font-size: 10px;
          line-height: 1.4;
          padding: 3.5mm 4mm;
        }
        .mp-center { text-align: center; }
        .mp-title { font-size: 12px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; }
        .mp-line { border-top: 1px dashed #94a3b8; margin: 6px 0; }
        .mp-row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin: 2.5px 0; font-size: 9.5px; }
        .mp-row span:last-child, .mp-total-row span:last-child { font-family: 'JetBrains Mono', monospace; }
        .mp-item-title { font-weight: 700; font-size: 10px; margin-top: 3.5px; word-break: break-word; }
        .mp-total-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 11.5px; font-weight: 800; margin: 4px 0; }
        .mp-foot { text-align: center; font-size: 9px; font-weight: 500; color: #334155; margin-top: 5px; line-height: 1.42; }
        .mp-phone { text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 9.5px; font-weight: 700; color: #0f172a; margin-top: 3px; letter-spacing: 0.2px; }
      </style>
    </head>
    <body>
      ${slipEl.innerHTML}
      <script>
        window.onload = function() {
          window.focus();
          window.print();
          setTimeout(function() { window.close(); }, 250);
        };
      <\/script>
    </body>
    </html>
  `);
  printWin.document.close();
}

// ==================== FILTER PERIODE, EDIT, HAPUS & PRODUK TERJUAL PER AKUN ====================
function filterTransactionsByPeriod(transactions, mode, monthIndex) {
  const now = new Date();
  const targetMonth = Number(monthIndex);

  return (Array.isArray(transactions) ? transactions : []).filter(t => {
    const d = parseDateFlexible(t.date);
    if (mode === 'harian') {
      return (
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    }
    if (mode === 'mingguan') {
      const diffDays = (now - d) / (1000 * 60 * 60 * 24);
      return diffDays >= -1 && diffDays <= 7;
    }
    return d.getMonth() === targetMonth && d.getFullYear() === now.getFullYear();
  });
}

function syncPeriodControlsUI() {
  document.getElementById('trxBtnHarian')?.classList.toggle('active', activeTrxMode === 'harian');
  document.getElementById('trxBtnMingguan')?.classList.toggle('active', activeTrxMode === 'mingguan');
  document.getElementById('trxBtnBulanan')?.classList.toggle('active', activeTrxMode === 'bulanan');
  document.getElementById('trxMonthPickerWrap')?.classList.toggle('hidden', activeTrxMode !== 'bulanan');
  const trxSel = document.getElementById('trxMonthSelect');
  if (trxSel) trxSel.value = String(activeTrxMonth);

  document.getElementById('rekapBtnHarian')?.classList.toggle('active', activeRekapMode === 'harian');
  document.getElementById('rekapBtnMingguan')?.classList.toggle('active', activeRekapMode === 'mingguan');
  document.getElementById('rekapBtnBulanan')?.classList.toggle('active', activeRekapMode === 'bulanan');
  document.getElementById('rekapMonthPickerWrap')?.classList.toggle('hidden', activeRekapMode !== 'bulanan');
  const rekapSel = document.getElementById('rekapMonthSelect');
  if (rekapSel) rekapSel.value = String(activeRekapMonth);
}

function setTrxMode(mode) {
  activeTrxMode = mode;
  syncPeriodControlsUI();
  renderTransaksiCards();
}

function setTrxMonth(monthVal) {
  activeTrxMonth = Number(monthVal);
  renderTransaksiCards();
}

function renderSoldProductsTable(filteredTransactions) {
  const tbody = document.getElementById('soldItemsTableBody');
  const badge = document.getElementById('soldSummaryBadge');
  if (!tbody) return;

  const accountProducts = getAccountProducts();
  const prodById = new Map(accountProducts.map(p => [String(p.id).trim(), p]));
  const prodByName = new Map(
    accountProducts.map(p => [String(p.name || '').trim().toLowerCase(), p])
  );

  const recapMap = new Map();

  (Array.isArray(filteredTransactions) ? filteredTransactions : []).forEach(trx => {
    const items = Array.isArray(trx.items) ? trx.items : [];
    items.forEach(it => {
      const rawId = String(it.id || '').trim();
      const rawName = String(it.name || 'Barang').trim();
      const keyName = rawName.toLowerCase();
      const qty = Math.max(1, Number(it.qty) || 1);

      const matchedProd = (rawId && prodById.get(rawId)) || prodByName.get(keyName) || null;

      const hargaAwal = Number(it.costPrice) > 0
        ? Number(it.costPrice)
        : (matchedProd ? (Number(matchedProd.costPrice) || 0) : 0);

      const hargaJual = Number(it.price) > 0
        ? Number(it.price)
        : (matchedProd ? (Number(matchedProd.price) || 0) : 0);

      const labaPerUnit = Math.max(0, hargaJual - hargaAwal);
      const totalLabaItem = labaPerUnit * qty;

      const mapKey = matchedProd ? `id:${matchedProd.id}` : (rawId ? `id:${rawId}` : `name:${keyName}`);
      const displayName = matchedProd ? matchedProd.name : rawName;

      if (!recapMap.has(mapKey)) {
        recapMap.set(mapKey, {
          name: displayName,
          qty: 0,
          price: hargaJual,
          profit: 0
        });
      }

      const entry = recapMap.get(mapKey);
      entry.qty += qty;
      if (hargaJual > 0) entry.price = hargaJual;
      entry.profit += totalLabaItem;
    });
  });

  const rows = Array.from(recapMap.values()).sort((a, b) => b.qty - a.qty);
  if (badge) badge.textContent = `${rows.length} Jenis`;

  if (!rows.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="sold-empty-cell">Belum ada produk terjual pada periode ini.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = rows.map(r => `
    <tr>
      <td><span class="sold-prod-name">${r.name}</span></td>
      <td class="col-center">${r.qty}</td>
      <td class="col-right">${formatRp(r.price)}</td>
      <td class="col-right"><span class="sold-profit-val">${formatRp(r.profit)}</span></td>
    </tr>
  `).join('');
}

function openEditTransactionModal(trxId) {
  const trx = getAccountTransactions().find(t => String(t.id) === String(trxId));
  if (!trx) return;

  document.getElementById('editTrxId').value = trx.id;
  document.getElementById('editTrxCodeDisplay').value = trx.id;
  document.getElementById('editTrxMethod').value = trx.method || 'Tunai';
  document.getElementById('editTrxStatus').value = trx.status || 'Lunas';
  document.getElementById('editTrxTotal').value = Number(trx.total) || 0;

  openModal('editTrxModal');
}

function syncEditTrxStatusByMethod() {
  const methodVal = document.getElementById('editTrxMethod')?.value;
  const statusEl = document.getElementById('editTrxStatus');
  if (!statusEl) return;
  statusEl.value = methodVal === 'Piutang' ? 'Piutang' : 'Lunas';
}

async function handleSaveEditedTransaction(e) {
  e.preventDefault();
  const activeUser = getActiveUsername();
  const trxId = document.getElementById('editTrxId').value;
  const idx = state.transactions.findIndex(
    t => String(t.id) === String(trxId) && belongsToCurrentAccount(t.username)
  );
  if (idx === -1) return;

  const method = document.getElementById('editTrxMethod').value;
  const status = document.getElementById('editTrxStatus').value;
  const total = Math.max(0, Number(document.getElementById('editTrxTotal').value) || 0);

  const btn = document.getElementById('btnSaveEditedTrx');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  const updatedTrx = {
    ...state.transactions[idx],
    username: activeUser,
    method,
    status,
    total,
    subtotal: total,
    paidAmount: status === 'Piutang' ? 0 : total,
    changeAmount: 0
  };

  state.transactions[idx] = updatedTrx;
  saveState();
  closeModal('editTrxModal');
  renderTransaksiCards();
  renderRekap();
  renderAccountUI();

  try {
    await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'updateTransaction',
        id: updatedTrx.id,
        trxId: updatedTrx.id,
        username: activeUser,
        method: updatedTrx.method,
        status: updatedTrx.status,
        total: updatedTrx.total,
        subtotal: updatedTrx.subtotal,
        transaction: updatedTrx
      })
    });
    showToast('Transaksi diperbarui di akun ini');
  } catch (err) {
    showToast('Tersimpan lokal, gagal sinkron edit ke server');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan';
  }
}

function deleteLocalTransaction(trxId) {
  const activeUser = getActiveUsername();
  openConfirmDialog({
    title: 'Hapus Transaksi?',
    message: `Transaksi ${trxId} akan dihapus permanen dari akun ini dan database.`,
    confirmLabel: 'Ya, Hapus',
    iconClass: 'fa-receipt',
    onConfirm: async () => {
      state.transactions = state.transactions.filter(
        t => !(String(t.id) === String(trxId) && belongsToCurrentAccount(t.username))
      );
      saveState();
      renderTransaksiCards();
      renderRekap();
      renderAccountUI();
      showToast(`Menghapus ${trxId} dari database...`);

      try {
        await fetch(APPS_SCRIPT_URL, {
          method: 'POST',
          body: JSON.stringify({
            action: 'deleteTransaction',
            id: trxId,
            trxId,
            username: activeUser
          })
        });
        showToast('Transaksi terhapus');
      } catch (err) {
        showToast('Terhapus lokal, gagal menghubungi database');
      }
    }
  });
}

function renderTransaksiCards() {
  const listEl = document.getElementById('transaksiCardsList');
  if (!listEl) return;

  syncPeriodControlsUI();

  const accountTrx = getAccountTransactions();
  const filtered = filterTransactionsByPeriod(accountTrx, activeTrxMode, activeTrxMonth);
  const monthName = MONTH_NAMES_ID[activeTrxMonth] || 'Bulan Ini';
  const periodText = activeTrxMode === 'bulanan'
    ? monthName
    : (activeTrxMode === 'mingguan' ? 'Mingguan' : 'Harian');

  const totalMasuk = filtered
    .filter(t => t.status !== 'Piutang')
    .reduce((sum, t) => sum + (Number(t.total) || 0), 0);
  const totalPiutang = filtered
    .filter(t => t.status === 'Piutang')
    .reduce((sum, t) => sum + (Number(t.total) || 0), 0);

  document.getElementById('trxPeriodeLabel').textContent = periodText;
  document.getElementById('trxCountBadge').textContent = `${filtered.length} Trx`;
  document.getElementById('trxTotalMasuk').textContent = formatRp(totalMasuk);
  document.getElementById('trxTotalPiutang').textContent = formatRp(totalPiutang);

  renderSoldProductsTable(filtered);

  if (!filtered.length) {
    const infoSemua = accountTrx.length > 0
      ? ` (Total ${accountTrx.length} transaksi di akun ini pada periode lain)`
      : '';
    listEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-solid fa-receipt"></i>
        <p>Belum ada transaksi pada periode ${periodText}${infoSemua}.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(t => {
    const isDebt = t.status === 'Piutang';
    const dObj = parseDateFlexible(t.date);
    const jamStr = dObj.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const itemCount = Array.isArray(t.items)
      ? t.items.reduce((s, it) => s + (Number(it.qty) || 1), 0)
      : 0;
    const itemSummary = Array.isArray(t.items) && t.items.length > 0
      ? t.items.map(it => `${it.name} (${it.qty})`).join(' · ')
      : '';

    return `
      <div class="trx-item-card ${isDebt ? 'is-debt-card' : ''}">
        <div class="trx-item-top">
          <div class="trx-id-group">
            <span class="trx-icon-box"><i class="fa-solid ${getMethodIconClass(t.method)}"></i></span>
            <div class="trx-id-meta">
              <strong class="trx-id-code">${t.id}</strong>
              <span class="trx-meta-sub"><i class="fa-regular fa-clock"></i> ${jamStr}${itemCount > 0 ? ` · ${itemCount} item` : ''}</span>
            </div>
          </div>
          <div class="trx-badges-right">
            <span class="trx-method-chip">${t.method}</span>
            <span class="trx-status-pill ${isDebt ? 'is-debt' : ''}">${t.status}</span>
          </div>
        </div>
        ${itemSummary
          ? `<div class="trx-items-preview"><i class="fa-solid fa-bag-shopping"></i><span>${itemSummary}</span></div>`
          : ''}
        <div class="trx-item-bottom">
          <div class="trx-total-wrap">
            <span class="trx-total-caption">Nominal Transaksi</span>
            <strong class="trx-total-amount">${formatRp(t.total)}</strong>
          </div>
          <div class="trx-card-actions">
            <button type="button" class="btn-trx-receipt" onclick="bukaStruk('${t.id}')" title="Lihat Struk">
              <i class="fa-solid fa-receipt"></i> Struk
            </button>
            <button type="button" class="btn-trx-edit" onclick="openEditTransactionModal('${t.id}')" title="Edit Transaksi">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button type="button" class="btn-trx-del" onclick="deleteLocalTransaction('${t.id}')" title="Hapus Transaksi">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ==================== REKAP PER AKUN ====================
function setRekapMode(mode) {
  activeRekapMode = mode;
  syncPeriodControlsUI();
  renderRekap();
}

function setRekapMonth(monthVal) {
  activeRekapMonth = Number(monthVal);
  renderRekap();
}

function hitungLabaTransaksi(trx) {
  const items = Array.isArray(trx.items) ? trx.items : [];
  const grossProfit = items.reduce((sum, item) => {
    const hargaJual = Number(item.price) || 0;
    const hargaAwal = Number(item.costPrice) || 0;
    const qty = Number(item.qty) || 1;
    return sum + (hargaJual - hargaAwal) * qty;
  }, 0);
  const diskon = Number(trx.diskonRp) || 0;
  return Math.max(0, grossProfit - diskon);
}

function getMethodIconClass(method) {
  const map = {
    Tunai: 'fa-money-bill-wave',
    QRIS: 'fa-qrcode',
    Transfer: 'fa-building-columns',
    'E-Wallet': 'fa-mobile-screen-button',
    Piutang: 'fa-file-invoice-dollar'
  };
  return map[method] || 'fa-wallet';
}

function renderRekap() {
  syncPeriodControlsUI();

  const accountTrx = getAccountTransactions();
  const list = filterTransactionsByPeriod(accountTrx, activeRekapMode, activeRekapMonth);
  const monthName = MONTH_NAMES_ID[activeRekapMonth] || 'Bulan Ini';

  const omzet = list.reduce((s, t) => s + (Number(t.total) || 0), 0);
  const laba = list.reduce((s, t) => s + hitungLabaTransaksi(t), 0);
  const piutang = list.filter(t => t.status === 'Piutang').reduce((s, t) => s + (Number(t.total) || 0), 0);
  const rataTrx = list.length > 0 ? Math.round(omzet / list.length) : 0;

  const labelMap = {
    harian: 'Harian',
    mingguan: 'Mingguan',
    bulanan: `Bulanan (${monthName})`
  };
  const chipMap = {
    harian: 'Hari Ini',
    mingguan: '7 Hari Terakhir',
    bulanan: monthName
  };

  document.getElementById('rekapPeriodeLabel').textContent = labelMap[activeRekapMode] || 'Harian';
  document.getElementById('rekapPeriodeChip').textContent = chipMap[activeRekapMode] || 'Hari Ini';
  document.getElementById('rekapOmzet').textContent = formatRp(omzet);
  document.getElementById('rekapLaba').textContent = formatRp(laba);
  document.getElementById('rekapJumlahTrx').textContent = list.length;
  document.getElementById('rekapRataTrx').textContent = formatRp(rataTrx);
  document.getElementById('rekapPiutang').textContent = formatRp(piutang);

  const metodeMap = {};
  list.forEach(t => {
    metodeMap[t.method] = (metodeMap[t.method] || 0) + (Number(t.total) || 0);
  });

  const entries = Object.entries(metodeMap).sort((a, b) => b[1] - a[1]);
  document.getElementById('rekapMetodeCount').textContent = `${entries.length} Metode`;

  document.getElementById('rekapMetodeList').innerHTML = entries.length
    ? entries.map(([m, val]) => {
        const pct = omzet > 0 ? Math.min(100, Math.round((val / omzet) * 100)) : 0;
        return `
          <div class="rekap-method-row">
            <div class="rekap-method-head">
              <span class="rekap-method-name">
                <i class="fa-solid ${getMethodIconClass(m)}"></i>
                <span>${m}</span>
              </span>
              <strong>${formatRp(val)}</strong>
            </div>
            <div class="rekap-method-bar-bg">
              <div class="rekap-method-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join('')
    : `<div class="stack-row"><span>Belum ada transaksi pada periode ini</span><strong>Rp 0</strong></div>`;
}

// ==================== AKUN, SESI, EDIT PROFIL & KELOLA BARANG ====================
function switchAuthMode(mode, shouldAnimate = true) {
  const isReg = mode === 'register';
  document.getElementById('btnShowRegister')?.classList.toggle('active', isReg);
  document.getElementById('btnShowLogin')?.classList.toggle('active', !isReg);
  document.getElementById('registerForm')?.classList.toggle('hidden', !isReg);
  document.getElementById('loginForm')?.classList.toggle('hidden', isReg);

  const headingEl = document.getElementById('authCardHeading');
  const subtitleEl = document.getElementById('authCardSubtitle');
  if (headingEl) headingEl.textContent = 'KASIRMU';
  if (subtitleEl) {
    subtitleEl.textContent = 'Masuk & Daftarkan Ke Kasirmu, Raih Mimpimu Dengan Kasirmu';
  }

  if (isReg) {
    const regWa = document.getElementById('regWa');
    if (regWa && !String(regWa.value || '').trim()) regWa.value = '';
  }

  initGoogleSignIn();

  if (shouldAnimate) {
    requestAnimationFrame(() => triggerAuthSmoothEntrance(isReg ? 'registerForm' : 'loginForm'));
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const storeName = document.getElementById('regStoreName').value.trim();
  const sellerName = document.getElementById('regSellerName').value.trim();
  const username = document.getElementById('regUsername').value.trim().toLowerCase();
  const wa = normalizeWaLeadingZero(document.getElementById('regWa').value);
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirmPassword').value;

  document.getElementById('regWa').value = wa;

  if (password !== confirmPassword) {
    showToast('Password dan konfirmasi password tidak cocok!');
    return;
  }

  const btn = document.getElementById('btnRegisterSubmit');
  btn.disabled = true;
  btn.textContent = 'Membuat Akun KASIRMU...';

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
    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Buat Akun KASIRMU';

    if (data.status === 'success') {
      cart = [];
      renderCart();
      saveAccount({ ...data.account, wa, _password: password });
      await syncAllDataFromSheet(false);
      switchTab('home');
      showToast(`Selamat datang di KASIRMU, ${storeName}!`);
    } else {
      showToast(data.message || 'Username sudah digunakan!');
    }
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Buat Akun KASIRMU';
    showToast('Gagal terhubung ke server');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const loginId = document.getElementById('loginIdentifier').value.trim();
  const password = document.getElementById('loginPassword').value;

  const btn = document.getElementById('btnLoginSubmit');
  btn.disabled = true;
  btn.textContent = 'Memproses...';

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'login', loginId, password })
    });
    const data = await res.json();
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Masuk ke KASIRMU';

    if (data.status === 'success') {
      cart = [];
      renderCart();
      saveAccount({ ...data.account, _password: password });
      await syncAllDataFromSheet(false);
      switchTab('home');
      showToast('Berhasil masuk ke KASIRMU!');
    } else {
      showToast(data.message || 'Login gagal');
    }
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Masuk ke KASIRMU';
    showToast('Gagal terhubung ke server');
  }
}

function handleLogout() {
  openConfirmDialog({
    title: 'Keluar dari KASIRMU?',
    message: 'Kamu akan kembali ke layar login KASIRMU.',
    confirmLabel: 'Ya, Keluar',
    iconClass: 'fa-arrow-right-from-bracket',
    onConfirm: () => {
      if (window.google?.accounts?.id) {
        google.accounts.id.disableAutoSelect();
      }
      cart = [];
      renderCart();
      closeCartDrawer();
      saveAccount(null);
      activeTabName = 'home';
      switchAuthMode('login', false);
      renderKasirProducts();
      renderTransaksiCards();
      renderRekap();
      requestAnimationFrame(() => triggerAuthSmoothEntrance('loginForm'));
      showToast('Sesi berakhir, keluar dari akun');
    }
  });
}

function handleMyCatalogSearch(val) {
  myCatalogSearchQuery = String(val || '');
  const clearBtn = document.getElementById('btnClearCatalogSearch');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', myCatalogSearchQuery.trim().length === 0);
  }
  renderAccountUI();
}

function clearMyCatalogSearch() {
  myCatalogSearchQuery = '';
  const input = document.getElementById('myCatalogSearchInput');
  if (input) input.value = '';
  const clearBtn = document.getElementById('btnClearCatalogSearch');
  if (clearBtn) clearBtn.classList.add('hidden');
  renderAccountUI();
}

function toggleCatalogCategoryDropdown(catKey) {
  openCatalogCategories[catKey] = !openCatalogCategories[catKey];
  renderAccountUI();
}

function renderCatalogItemRow(item) {
  const imgUrl = item.driveId ? `https://lh3.googleusercontent.com/d/${item.driveId}` : item.imageUrl;
  const hargaAwal = Number(item.costPrice) || 0;
  const hargaJual = Number(item.price) || 0;
  const tracked = hasTrackedStock(item);
  const stockVal = tracked ? Number(item.stock) : null;
  const stockBadge = tracked
    ? `<span class="stock-badge-mini ${stockVal <= 0 ? 'is-empty' : (stockVal <= 3 ? 'is-low' : '')}">
         <i class="fa-solid fa-cubes"></i> ${stockVal <= 0 ? 'Habis' : `Stok: ${stockVal}`}
       </span>`
    : '';

  return `
    <div class="stack-row">
      <div class="my-prod-left">
        ${imgUrl ? `<img src="${imgUrl}" class="my-prod-thumb" alt="${item.name}" draggable="false" />` : ''}
        <div class="my-prod-meta">
          <strong class="my-prod-name">${item.name}</strong>
          <div class="my-prod-prices">
            <span class="price-badge-awal">Awal: ${formatRp(hargaAwal)}</span>
            <span class="price-badge-jual">Jual: ${formatRp(hargaJual)}</span>
            ${stockBadge}
            ${item.barcode ? `<span class="barcode-badge-mini"><i class="fa-solid fa-barcode"></i> ${item.barcode}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="item-action-group">
        <button type="button" class="btn-icon-edit" onclick="openEditProductModal('${item.id}')" title="Edit Barang">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button type="button" class="btn-icon-del" onclick="deleteProductItem('${item.id}')" title="Hapus Barang">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    </div>
  `;
}

function renderAccountUI() {
  if (!currentUser) return;

  const displayWa = normalizeWaLeadingZero(currentUser.wa) || 'Belum diisi';
  document.getElementById('profAvatar').innerHTML = getAvatarHtml(currentUser);
  document.getElementById('profSellerName').textContent = currentUser.sellerName;
  document.getElementById('profStoreName').textContent = currentUser.storeName;
  document.getElementById('profUsername').textContent = `@${currentUser.username} · WA: ${displayWa}`;

  const myItems = getAccountProducts();
  const myTrx = getAccountTransactions();

  const totalProdEl = document.getElementById('profTotalProducts');
  const totalTrxEl = document.getElementById('profTotalTrx');
  const folderEl = document.getElementById('profFolderName');
  const countBadgeEl = document.getElementById('myProdCountBadge');

  if (totalProdEl) totalProdEl.textContent = myItems.length;
  if (totalTrxEl) totalTrxEl.textContent = myTrx.length;
  if (folderEl) folderEl.textContent = currentUser.username;
  if (countBadgeEl) countBadgeEl.textContent = `${myItems.length} Barang`;

  const myListBox = document.getElementById('myUploadedList');
  if (!myListBox) return;

  const query = myCatalogSearchQuery.trim().toLowerCase();
  const filteredItems = query
    ? myItems.filter(item => {
        const namaMatch = String(item.name || '').toLowerCase().includes(query);
        const barcodeMatch = String(item.barcode || '').toLowerCase().includes(query);
        const catMatch = String(item.category || '').toLowerCase().includes(query);
        return namaMatch || barcodeMatch || catMatch;
      })
    : myItems;

  if (!myItems.length) {
    myListBox.innerHTML = `<div class="stack-row"><span>Belum ada barang yang ditambahkan</span></div>`;
    return;
  }

  if (!filteredItems.length) {
    myListBox.innerHTML = `<div class="stack-row"><span>Barang "${myCatalogSearchQuery}" tidak ditemukan</span></div>`;
    return;
  }

  const groups = PRODUCT_CATEGORIES.map(c => ({ ...c, items: [] }));
  const groupByKey = new Map(groups.map(g => [g.key, g]));
  const fallbackGroup = groupByKey.get('Lainnya');

  filteredItems.forEach(item => {
    const cat = String(item.category || '').trim();
    const targetGroup = groupByKey.get(cat) || fallbackGroup;
    targetGroup.items.push(item);
  });

  const alwaysVisibleKeys = new Set(['Makanan', 'Jajan', 'Minuman', 'Barang']);
  const visibleGroups = groups.filter(g => alwaysVisibleKeys.has(g.key) || g.items.length > 0);

  myListBox.innerHTML = visibleGroups.map(grp => {
    const isOpen = query ? grp.items.length > 0 : Boolean(openCatalogCategories[grp.key]);
    const rowsHtml = grp.items.length
      ? grp.items.map(renderCatalogItemRow).join('')
      : `<div class="stack-row"><span>Belum ada barang di kategori ${grp.label}</span></div>`;

    return `
      <div class="cat-dropdown-card">
        <button type="button" class="cat-dropdown-btn" onclick="toggleCatalogCategoryDropdown('${grp.key}')">
          <div class="cat-dropdown-left">
            <span class="cat-dropdown-icon"><i class="fa-solid ${grp.icon}"></i></span>
            <span class="cat-dropdown-title">${grp.label}</span>
          </div>
          <div class="cat-dropdown-right">
            <span class="cat-count-chip">${grp.items.length}</span>
            <i class="fa-solid fa-chevron-down cat-chevron ${isOpen ? 'open' : ''}"></i>
          </div>
        </button>
        <div class="cat-dropdown-body ${isOpen ? 'open' : ''}">
          ${rowsHtml}
        </div>
      </div>
    `;
  }).join('');
}

// ==================== EDIT PROFIL + UPLOAD & HAPUS FOTO PROFIL ====================
function openEditProfileModal(focusWa = false) {
  if (!currentUser) return;
  editProfileSquareBase64 = '';
  removeAvatarFlag = false;

  document.getElementById('editProfPhoto').value = '';
  const profLabel = document.getElementById('editProfFileName');
  if (profLabel) profLabel.textContent = 'Pilih Foto Profil Baru';

  document.getElementById('editProfStoreName').value = currentUser.storeName || '';
  document.getElementById('editProfSellerName').value = currentUser.sellerName || '';
  document.getElementById('editProfUsername').value = currentUser.username || '';
  document.getElementById('editProfWa').value = normalizeWaLeadingZero(currentUser.wa);

  const wrap = document.getElementById('editProfPreviewWrap');
  const img = document.getElementById('editProfPreviewImg');
  const btnRemove = document.getElementById('btnRemoveAvatar');
  const existingUrl = currentUser.avatarId
    ? `https://lh3.googleusercontent.com/d/${currentUser.avatarId}`
    : (currentUser.avatarUrl || '');

  if (existingUrl) {
    img.src = existingUrl;
    wrap.classList.remove('hidden');
    btnRemove.classList.remove('hidden');
  } else {
    wrap.classList.add('hidden');
    btnRemove.classList.add('hidden');
  }

  openModal('editProfileModal');

  if (focusWa) {
    setTimeout(() => {
      const waInput = document.getElementById('editProfWa');
      if (waInput) {
        waInput.focus();
        waInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  }
}

function markRemoveAvatar() {
  removeAvatarFlag = true;
  editProfileSquareBase64 = '';
  document.getElementById('editProfPhoto').value = '';
  const profLabel = document.getElementById('editProfFileName');
  if (profLabel) profLabel.textContent = 'Pilih Foto Profil Baru';
  document.getElementById('editProfPreviewWrap').classList.add('hidden');
  document.getElementById('btnRemoveAvatar').classList.add('hidden');
  showToast('Foto profil akan dihapus saat disimpan');
}

async function handleSaveProfile(e) {
  e.preventDefault();
  if (!currentUser) return;

  const storeName = document.getElementById('editProfStoreName').value.trim();
  const sellerName = document.getElementById('editProfSellerName').value.trim();
  const username = document.getElementById('editProfUsername').value.trim().toLowerCase();
  const wa = normalizeWaLeadingZero(document.getElementById('editProfWa').value);

  document.getElementById('editProfWa').value = wa;

  const btn = document.getElementById('btnSaveProfile');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'updateProfile',
        id: currentUser.id,
        storeName,
        sellerName,
        username,
        wa,
        avatarBase64: editProfileSquareBase64,
        removeAvatar: removeAvatarFlag
      })
    });
    const data = await res.json();
    btn.disabled = false;
    btn.textContent = 'Simpan Profil';

    if (data.status === 'success') {
      saveAccount({
        ...data.account,
        wa,
        _password: currentUser._password || '',
        _googleAuth: Boolean(currentUser._googleAuth)
      });
      await syncAllDataFromSheet(false);
      closeModal('editProfileModal');
      showToast('Profil berhasil diperbarui');
    } else {
      showToast(data.message || 'Username sudah digunakan!');
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Simpan Profil';
    showToast('Gagal menyimpan profil');
  }
}

// ==================== DROPDOWN UPLOAD, EDIT & HAPUS BARANG ====================
function toggleUploadDropdown() {
  document.getElementById('uploadDropdownContent').classList.toggle('open');
  document.getElementById('uploadDropdownArrow').classList.toggle('open');
}

function previewSquareImage(event, wrapId, imgId, targetType) {
  const file = event.target.files[0];
  if (!file) return;

  if (targetType === 'upload') {
    const labelEl = document.getElementById('upProdFileName');
    const dzEl = document.getElementById('upProdDropzone');
    if (labelEl) labelEl.textContent = file.name;
    if (dzEl) dzEl.classList.add('has-file');
  } else if (targetType === 'profile') {
    const profLabel = document.getElementById('editProfFileName');
    if (profLabel) profLabel.textContent = file.name;
  } else if (targetType === 'editProduct') {
    const editLabel = document.getElementById('editProdFileName');
    if (editLabel) editLabel.textContent = file.name;
  }

  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height);
      const sx = (img.width - size) / 2;
      const sy = (img.height - size) / 2;

      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, size, size, 0, 0, 600, 600);

      const squareDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      if (targetType === 'upload') {
        uploadSquareBase64 = squareDataUrl;
      } else if (targetType === 'profile') {
        editProfileSquareBase64 = squareDataUrl;
        removeAvatarFlag = false;
        document.getElementById('btnRemoveAvatar')?.classList.remove('hidden');
      } else if (targetType === 'editProduct') {
        editProductSquareBase64 = squareDataUrl;
      }

      document.getElementById(imgId).src = squareDataUrl;
      document.getElementById(wrapId).classList.remove('hidden');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function handleUploadProduct(e) {
  e.preventDefault();
  if (!currentUser) return;

  if (!hasValidWaNumber(currentUser.wa)) {
    showToast('Wajib isi nomor WA dulu sebelum upload barang!');
    openEditProfileModal(true);
    return;
  }

  if (!uploadSquareBase64) {
    showToast('Pilih foto barang terlebih dahulu');
    return;
  }

  const name = document.getElementById('upProdName').value.trim();
  const costPrice = Number(document.getElementById('upProdCostPrice').value) || 0;
  const price = Number(document.getElementById('upProdPrice').value);
  const category = document.getElementById('upProdCategory').value;
  const stock = parseOptionalStock(document.getElementById('upProdStock')?.value);
  const barcode = document.getElementById('upProdBarcode').value.trim();

  const btn = document.getElementById('btnUploadSubmit');
  btn.disabled = true;
  btn.textContent = 'Mengupload ke Drive...';

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'uploadProduct',
        username: currentUser.username,
        storeName: currentUser.storeName,
        name,
        costPrice,
        price,
        category,
        stock: stock === null ? '' : stock,
        barcode,
        imageBase64: uploadSquareBase64
      })
    });
    const data = await res.json();
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Simpan Barang';

    if (data.status === 'success' && data.product) {
      const serverStock = parseOptionalStock(data.product.stock);
      state.items.unshift({
        ...data.product,
        username: currentUser.username,
        costPrice: Number(data.product.costPrice ?? costPrice) || 0,
        price: Number(data.product.price ?? price) || 0,
        stock: serverStock !== null ? serverStock : stock,
        barcode: data.product.barcode ?? barcode
      });
      saveState();

      document.getElementById('uploadProductForm').reset();
      uploadSquareBase64 = '';
      document.getElementById('squarePreviewWrap').classList.add('hidden');
      const upLabel = document.getElementById('upProdFileName');
      const upDz = document.getElementById('upProdDropzone');
      if (upLabel) upLabel.textContent = 'Pilih Foto Barang';
      if (upDz) upDz.classList.remove('has-file');

      openCatalogCategories[category] = true;

      renderKasirProducts();
      renderAccountUI();
      await syncAllDataFromSheet(false);
      showToast('Barang tersimpan di folder Drive & Sheet!');
    } else {
      showToast(data.message || 'Gagal upload barang');
    }
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Simpan Barang';
    showToast('Gagal upload ke server');
  }
}

function openEditProductModal(productId) {
  const item = getAccountProducts().find(p => String(p.id) === String(productId));
  if (!item) return;

  editProductSquareBase64 = '';
  document.getElementById('editProdPhoto').value = '';
  const editLabel = document.getElementById('editProdFileName');
  if (editLabel) editLabel.textContent = 'Ganti Foto Barang';

  document.getElementById('editProdId').value = item.id;
  document.getElementById('editProdName').value = item.name;
  document.getElementById('editProdCostPrice').value = Number(item.costPrice) || 0;
  document.getElementById('editProdPrice').value = Number(item.price) || 0;
  document.getElementById('editProdCategory').value = item.category;
  const editStockInput = document.getElementById('editProdStock');
  if (editStockInput) {
    editStockInput.value = hasTrackedStock(item) ? Number(item.stock) : '';
  }
  document.getElementById('editProdBarcode').value = item.barcode || '';

  const wrap = document.getElementById('editProdPreviewWrap');
  const img = document.getElementById('editProdPreviewImg');
  const existingUrl = item.driveId ? `https://lh3.googleusercontent.com/d/${item.driveId}` : item.imageUrl;
  if (existingUrl) {
    img.src = existingUrl;
    wrap.classList.remove('hidden');
  } else {
    wrap.classList.add('hidden');
  }

  openModal('editProductModal');
}

async function handleSaveEditedProduct(e) {
  e.preventDefault();
  const id = document.getElementById('editProdId').value;
  const name = document.getElementById('editProdName').value.trim();
  const costPrice = Number(document.getElementById('editProdCostPrice').value) || 0;
  const price = Number(document.getElementById('editProdPrice').value);
  const category = document.getElementById('editProdCategory').value;
  const stock = parseOptionalStock(document.getElementById('editProdStock')?.value);
  const barcode = document.getElementById('editProdBarcode').value.trim();

  const btn = document.getElementById('btnSaveEditedProd');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        action: 'updateProduct',
        id,
        name,
        costPrice,
        price,
        category,
        stock: stock === null ? '' : stock,
        barcode,
        imageBase64: editProductSquareBase64
      })
    });
    const data = await res.json();
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';

    if (data.status === 'success' && data.product) {
      const idx = state.items.findIndex(
        p => String(p.id) === String(id) && belongsToCurrentAccount(p.username)
      );
      if (idx !== -1) {
        state.items[idx] = {
          ...state.items[idx],
          ...data.product,
          costPrice: Number(data.product.costPrice ?? costPrice) || 0,
          price: Number(data.product.price ?? price) || 0,
          stock,
          barcode: data.product.barcode ?? barcode
        };
      }
      saveState();
      renderKasirProducts();
      renderAccountUI();
      closeModal('editProductModal');
      showToast('Barang berhasil diperbarui');
    } else {
      showToast(data.message || 'Gagal mengedit barang');
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';
    showToast('Gagal menyimpan perubahan');
  }
}

function deleteProductItem(productId) {
  const target = getAccountProducts().find(p => String(p.id) === String(productId));
  openConfirmDialog({
    title: 'Hapus Barang?',
    message: target
      ? `"${target.name}" akan dihapus permanen dari katalog, Google Sheet, dan Google Drive.`
      : 'Barang ini akan dihapus permanen dari katalog, Google Sheet, dan Google Drive.',
    confirmLabel: 'Ya, Hapus',
    iconClass: 'fa-trash-can',
    onConfirm: async () => {
      try {
        const res = await fetch(APPS_SCRIPT_URL, {
          method: 'POST',
          body: JSON.stringify({ action: 'deleteProduct', id: productId })
        });
        const data = await res.json();
        if (data.status === 'success') {
          state.items = state.items.filter(
            p => !(String(p.id) === String(productId) && belongsToCurrentAccount(p.username))
          );
          saveState();
          renderKasirProducts();
          renderAccountUI();
          showToast('Barang terhapus');
        } else {
          showToast(data.message || 'Gagal menghapus barang');
        }
      } catch (err) {
        showToast('Gagal menghapus barang');
      }
    }
  });
}

// ==================== INIT ====================
(function init() {
  installLongPressAndImageGuard();
  installDraggableNavGlider();

  const nowMonth = new Date().getMonth();
  activeTrxMonth = nowMonth;
  activeRekapMonth = nowMonth;

  syncAuthScreenLock();
  attachLeadingZeroWaInputs();
  applyAppearance();
  updateHeaderVisibility();

  const regWaInput = document.getElementById('regWa');
  if (regWaInput && !String(regWaInput.value || '').trim()) {
    regWaInput.value = '';
  }

  renderKasirProducts();
  renderCart();
  renderTransaksiCards();
  renderRekap();

  initGoogleSignIn();

  if (currentUser) {
    renderAccountUI();
    refreshCurrentSession();
    syncAllDataFromSheet(false);
    requestAnimationFrame(updateNavGlider);
  } else {
    switchAuthMode('login', false);
    requestAnimationFrame(() => triggerAuthSmoothEntrance('loginForm'));
  }

  window.addEventListener('resize', () => {
    requestAnimationFrame(updateNavGlider);
  });
})();
