/* Browser-local cart. The shop confirms reservations through its existing order workflow. */
(function () {
 'use strict';

 const storageKey = 'clicko-cart-v1';
 const itemLimit = 20;
 const dialog = document.getElementById('clicko-cart');
 const list = document.getElementById('cart-items');
 const feedback = document.getElementById('cart-feedback');
 const prepare = document.getElementById('cart-prepare');
 const messageBlock = document.getElementById('cart-message-block');
 const message = document.getElementById('cart-message');
 const copy = document.getElementById('cart-copy');
 const copyLabel = document.getElementById('cart-copy-label');
 const copyFeedback = document.getElementById('cart-copy-feedback');
 const chat = document.getElementById('cart-chat');
 const formatter = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 });
 const money = value => formatter.format(value);
 const validPrice = value => Number.isFinite(value) && value >= 0;
 const shopping = new Map();
 let rows = null;
 let stockCheck = null;

 try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  for (const item of Array.isArray(saved) ? saved.slice(0, itemLimit) : []) {
   if (typeof item?.sku === 'string' && item.sku && typeof item.name === 'string' && validPrice(item.price)) {
    shopping.set(item.sku, item);
   }
  }
 } catch (_) {}

 window.clickoCartHas = sku => shopping.has(sku);

 function updateButton(button) {
  const item = products.find(product => String(product.id) === button.dataset.cartSku);
  const inCart = shopping.has(button.dataset.cartSku);
  button.textContent = inCart ? 'อยู่ในตะกร้า ✓' : 'เพิ่มลงตะกร้า';
  button.setAttribute('aria-label', (inCart ? 'ดูตะกร้า · ' : 'เพิ่มลงตะกร้า · ') + (item?.name || button.dataset.cartSku));
 }

 function updateCartControls() {
  document.querySelectorAll('[data-open-cart]').forEach(button => {
   const count = button.querySelector('.clicko-cart-count');
   count.textContent = shopping.size;
   count.hidden = shopping.size === 0;
   button.setAttribute('aria-label', 'ตะกร้าสินค้า' + (shopping.size ? ' ' + shopping.size + ' รายการ' : ''));
  });
  document.querySelectorAll('[data-cart-sku]').forEach(updateButton);
 }

 function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify([...shopping.values()])); } catch (_) {}
  updateCartControls();
 }

 function cartLines() {
  return [...shopping.values()].map(item => {
   if (!rows) return { ...item, state: 'unchecked' };
   const row = rows.get(item.sku);
   if (!row || row.is_hidden) return { ...item, state: 'missing' };
   if (row.sold || row.stock_status === 'sold') return { ...item, state: 'sold' };
   if (row.stock_status === 'reserved') return { ...item, state: 'reserved' };
   if (clickoStockStatus(row) !== 'available' || !validPrice(row.price)) return { ...item, state: 'unavailable' };
   return { ...item, name: row.name, currentPrice: row.price, state: 'available' };
  });
 }

 function totalOf(lines) {
  return lines.reduce((sum, item) => sum + Math.round((item.currentPrice ?? item.price) * 100), 0) / 100;
 }

 function render() {
  const lines = cartLines();
  const available = lines.filter(item => item.state === 'available');
  const unavailableLabels = {
   missing: 'ไม่พร้อมขาย',
   sold: 'ขายแล้ว',
   reserved: 'มีผู้จองแล้ว',
   unavailable: 'สอบถามสต็อกหรือราคากับร้าน'
  };
  document.getElementById('cart-empty').hidden = lines.length > 0;
  document.getElementById('cart-summary').hidden = lines.length === 0;
  document.getElementById('cart-total-label').textContent = rows ? 'ยอดรวมสินค้าที่พร้อมขาย' : 'ยอดรวมก่อนตรวจราคา';
  document.getElementById('cart-total').textContent = rows && !available.length ? '—' : money(totalOf(rows ? available : lines));
  list.replaceChildren(...lines.map(item => {
   const li = document.createElement('li');
   const info = document.createElement('div');
   const name = document.createElement('strong');
   name.textContent = item.name;
   const sku = document.createElement('small');
   sku.textContent = item.sku;
   const status = document.createElement('span');
   if (item.state === 'available' && item.currentPrice !== item.price) {
    status.textContent = 'ราคาอัปเดต ' + money(item.currentPrice) + ' (เดิม ' + money(item.price) + ')';
   } else {
    status.textContent = unavailableLabels[item.state] || money(item.currentPrice ?? item.price);
   }
   if (unavailableLabels[item.state]) status.className = 'clicko-cart-unavailable';
   const remove = document.createElement('button');
   remove.type = 'button';
   remove.textContent = 'เอาออก';
   remove.dataset.removeCart = item.sku;
   remove.disabled = Boolean(stockCheck);
   remove.setAttribute('aria-label', 'เอา ' + item.name + ' ออกจากตะกร้า');
   info.append(name, sku, status);
   li.append(info, remove);
   return li;
  }));
  prepare.disabled = Boolean(stockCheck);
  prepare.textContent = 'เตรียมข้อความขอจอง';
  if (stockCheck) prepare.textContent = 'กำลังตรวจสต็อก…';
  else if (rows && !available.length) prepare.textContent = 'ตรวจสต็อกอีกครั้ง';
 }

 function clearMessage() {
  messageBlock.hidden = true;
  message.value = '';
  copyLabel.textContent = 'คัดลอกข้อความขอจอง';
  copyFeedback.textContent = '';
  delete messageBlock.dataset.copied;
 }

 function showMessage(items) {
  message.value = [
   'สวัสดีครับ ขอจองสินค้าจาก CLICKO',
   '',
   ...items.map(item => '• ' + item.name + ' (' + item.sku + ') — ' + money(item.currentPrice)),
   '',
   'รวมค่าสินค้า ' + money(totalOf(items)) + ' (ยังไม่รวมค่าส่ง)',
   'รบกวนยืนยันสต็อกและแจ้งยอดชำระหรือรายละเอียดนัดรับให้ด้วยครับ'
  ].join('\n');
  messageBlock.hidden = false;
  copy.focus();
 }

 async function checkStock(wantsMessage) {
  if (stockCheck || !shopping.size) return;
  const before = rows ? JSON.stringify(cartLines()) : null;
  const controller = new AbortController();
  stockCheck = controller;
  clearMessage();
  feedback.textContent = 'กำลังตรวจสต็อกและราคาล่าสุด…';
  render();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
   const cfg = window.CLICKO_SUPABASE || {};
   if (!cfg.url || !cfg.anonKey || !window.supabase) throw Error('Inventory configuration unavailable');
   const db = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'clicko-cart-stock' },
    global: { fetch: (url, options) => fetch(url, { ...options, cache: 'no-store' }) }
   });
   const { data, error } = await db.from('clicko_products')
    .select('sku,name,price,sold,is_hidden,stock_status')
    .in('sku', [...shopping.keys()])
    .abortSignal(controller.signal);
   if (stockCheck !== controller || !dialog.open) return;
   if (error || !Array.isArray(data)) throw error || Error('Invalid inventory response');
   rows = new Map(data.map(row => [row.sku, row]));
   const lines = cartLines();
   const available = lines.filter(item => item.state === 'available');
   if (!available.length) {
    feedback.textContent = 'สินค้าทั้งหมดในตะกร้ายังไม่พร้อมให้ขอจองครับ';
   } else if (wantsMessage && before === JSON.stringify(lines)) {
    feedback.textContent = available.length < lines.length ? 'ข้อความรวมเฉพาะ ' + available.length + ' รายการที่พร้อมขายครับ' : '';
    showMessage(available);
   } else if (wantsMessage) {
    feedback.textContent = 'ตรวจสอบรายการและยอดล่าสุด แล้วกดเตรียมข้อความขอจองอีกครั้งครับ';
   } else {
    feedback.textContent = available.length < lines.length ? 'ส่งคำขอได้เฉพาะรายการที่พร้อมขายครับ' : '';
   }
  } catch (_) {
   if (stockCheck !== controller || !dialog.open) return;
   rows = null;
   feedback.textContent = 'ตรวจสต็อกล่าสุดไม่ได้ กรุณาลองอีกครั้งครับ';
  } finally {
   clearTimeout(timeout);
   if (stockCheck === controller) {
    stockCheck = null;
    if (dialog.open) render();
   }
  }
 }

 function openCart() {
  if (dialog.open) return;
  stockCheck?.abort();
  stockCheck = null;
  rows = null;
  feedback.textContent = '';
  clearMessage();
  document.getElementById('cart-body').scrollTop = 0;
  dialog.showModal();
  render();
  checkStock(false);
 }

 document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-open-cart]');
  if (trigger) {
   openCart();
   return;
  }
  const add = event.target.closest('[data-cart-sku]');
  if (!add) return;
  const sku = add.dataset.cartSku;
  if (shopping.has(sku) || shopping.size >= itemLimit) {
   openCart();
   if (!shopping.has(sku)) document.getElementById('cart-announcement').textContent = 'ตะกร้าเต็ม เพิ่มได้สูงสุด ' + itemLimit + ' รายการ';
   return;
  }
  const product = products.find(item => String(item.id) === sku);
  if (!product || !clickoCanOrder(product) || product.sold || !validPrice(product.price)) return;
  shopping.set(sku, { sku, name: product.name, price: product.price });
  persist();
  document.getElementById('cart-announcement').textContent = 'เพิ่ม ' + product.name + ' ลงตะกร้าแล้ว';
 });

 list.addEventListener('click', event => {
  const remove = event.target.closest('[data-remove-cart]');
  if (!remove || stockCheck) return;
  const index = [...shopping.keys()].indexOf(remove.dataset.removeCart);
  shopping.delete(remove.dataset.removeCart);
  persist();
  clearMessage();
  feedback.textContent = '';
  render();
  const remaining = list.querySelectorAll('button');
  (remaining[Math.min(index, remaining.length - 1)] || document.getElementById('cart-close')).focus();
 });

 prepare.addEventListener('click', () => checkStock(true));
 copy.addEventListener('click', async () => {
  const text = message.value;
  const activeMessage = () => dialog.open && !messageBlock.hidden && message.value === text;
  let copied = false;
  try {
   await navigator.clipboard.writeText(text);
   copied = true;
  } catch (_) {
   if (!activeMessage()) return;
   message.focus();
   message.select();
   try { copied = document.execCommand('copy'); } catch (_) {}
  }
  if (!activeMessage()) return;
  if (copied) {
   copyLabel.textContent = 'คัดลอกแล้ว ✓';
   messageBlock.dataset.copied = 'true';
   copyFeedback.textContent = 'คัดลอกแล้วครับ เปิด Messenger แล้ววางข้อความเพื่อส่งให้ร้าน';
   chat.focus();
  } else {
   copyFeedback.textContent = 'คัดลอกข้อความที่เลือกไว้ด้วยตัวเอง แล้วเปิด Messenger ครับ';
  }
 });
 document.getElementById('cart-close').addEventListener('click', () => dialog.close());
 dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
 });
 dialog.addEventListener('close', () => {
  if (!dialog.open) {
   stockCheck?.abort();
   stockCheck = null;
  }
 });

 updateCartControls();
})();
