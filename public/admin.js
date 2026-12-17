const API_BASE = (window.SHOPNEST_CONFIG?.apiBase || '').replace(/\/$/, '');
const API = (path) => `${API_BASE}/api${path}`;
let token = localStorage.getItem('sn_admin_token') || '',
  refreshToken = localStorage.getItem('sn_admin_refresh') || '';
const $ = (s) => document.querySelector(s),
  msg = (m) => ($('#message').textContent = m);
async function call(path, opts = {}) {
  const send = () =>
    fetch(API(path), {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
    });
  let r = await send();
  if (r.status === 401 && refreshToken && path !== '/auth/refresh') {
    const rr = await fetch(API('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (rr.ok) {
      const x = await rr.json();
      token = x.accessToken;
      refreshToken = x.refreshToken;
      localStorage.setItem('sn_admin_token', token);
      localStorage.setItem('sn_admin_refresh', refreshToken);
      r = await send();
    }
  }
  let d = {};
  try {
    d = await r.json();
  } catch {}
  if (!r.ok) throw Error(d.error || `Request failed (${r.status})`);
  return d;
}
function show() {
  const ok = !!token;
  $('#login').hidden = ok;
  $('#dashboard').hidden = !ok;
  $('#logout').hidden = !ok;
  if (ok) load().catch((e) => msg(e.message));
}
$('#loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const x = await call('/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    if (x.user.role !== 'admin') throw Error('This account does not have administrator access.');
    token = x.accessToken;
    refreshToken = x.refreshToken;
    localStorage.setItem('sn_admin_token', token);
    localStorage.setItem('sn_admin_refresh', refreshToken);
    show();
  } catch (x) {
    msg(x.message);
  }
};
$('#logout').onclick = async () => {
  try {
    await call('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
  } catch {}
  token = '';
  refreshToken = '';
  localStorage.removeItem('sn_admin_token');
  localStorage.removeItem('sn_admin_refresh');
  show();
};
async function load() {
  const [report, products, orders] = await Promise.all([
    call('/admin/reports/sales'),
    call('/products?limit=60&sort=newest'),
    call('/admin/orders'),
  ]);
  $('#report').innerHTML =
    `<div class="box"><b>Paid orders</b><div>${report.summary.orders}</div></div><div class="box"><b>Revenue</b><div>₹${report.summary.revenue || 0}</div></div><div class="box"><b>Units sold</b><div>${report.summary.units || 0}</div></div>`;
  $('#products').innerHTML = products.items
    .map(
      (p) =>
        `<div class="row box"><b>${p.name}</b><span>${p.sku} · ${p.category}</span><label>₹ <input class="fi" type="number" id="price-${p._id}" value="${p.price}"></label><label>Stock <input class="fi" type="number" id="stock-${p._id}" value="${p.stock}"></label><button class="btn s" onclick="saveProduct('${p._id}')">Save</button><button class="btn o s" onclick="archiveProduct('${p._id}')">Archive</button></div>`,
    )
    .join('');
  $('#orders').innerHTML =
    orders
      .map(
        (o) =>
          `<div class="box" style="margin:8px 0"><b>${o._id}</b> · ${o.status} · ${o.paymentStatus} · ₹${o.total}<div>${o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</div>${o.paymentStatus === 'paid' ? `<div style="display:flex;gap:8px;margin-top:8px"><select class="fi" id="st-${o._id}"><option>packed</option><option>shipped</option><option>delivered</option></select><button class="btn s" onclick="setStatus('${o._id}')">Update status</button><button class="btn o s" onclick="refund('${o._id}')">Refund via gateway</button></div>` : ''}</div>`,
      )
      .join('') || '<p>No orders yet.</p>';
}
window.saveProduct = async (id) => {
  try {
    await call('/admin/products/' + id, {
      method: 'PATCH',
      body: JSON.stringify({ price: +$('#price-' + id).value, stock: +$('#stock-' + id).value }),
    });
    await load();
  } catch (e) {
    alert(e.message);
  }
};
window.archiveProduct = async (id) => {
  if (!confirm('Archive this product?')) return;
  try {
    await call('/admin/products/' + id, { method: 'DELETE' });
    await load();
  } catch (e) {
    alert(e.message);
  }
};
window.setStatus = async (id) => {
  try {
    await call('/admin/orders/' + id + '/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: $('#st-' + id).value }),
    });
    await load();
  } catch (e) {
    alert(e.message);
  }
};
window.refund = async (id) => {
  if (!confirm('Request a full refund from Razorpay?')) return;
  try {
    await call('/admin/orders/' + id + '/refund', { method: 'POST', body: '{}' });
    alert('Refund requested. It will be confirmed by the gateway webhook.');
    await load();
  } catch (e) {
    alert(e.message);
  }
};
$('#newProduct').onclick = async () => {
  const name = prompt('Product name');
  if (!name) return;
  const category = prompt('Category (e.g. Electronics)');
  if (!category) return;
  const brand = prompt('Brand');
  const price = Number(prompt('Price in ₹'));
  const stock = Number(prompt('Stock quantity'));
  if (!Number.isFinite(price) || !Number.isInteger(stock))
    return alert('Price and stock must be valid numbers.');
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  try {
    await call('/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name,
        slug,
        description: name,
        brand,
        category,
        price,
        mrp: price,
        stock,
        sku: 'SKU-' + Date.now(),
        active: true,
      }),
    });
    await load();
  } catch (e) {
    alert(e.message);
  }
};
show();
