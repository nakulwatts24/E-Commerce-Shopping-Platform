// Cart, wishlist, filters, pages, checkout and orders
const COUP = {
  SAVE10: { t: 'p', v: 10, min: 0 },
  FLAT200: { t: 'f', v: 200, min: 1500 },
  WELCOME50: { t: 'f', v: 50, min: 300 },
};
const API_BASE = (window.SHOPNEST_CONFIG?.apiBase || '').replace(/\/$/, '');
const apiUrl = (path) => `${API_BASE}/api${path}`;
const ld = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) || d;
    } catch (e) {
      return d;
    }
  },
  sv = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  };
let cart = ld('sn_cart', {}),
  wl = ld('sn_wl', []),
  orders = ld('sn_orders', []),
  coupon = ld('sn_coupon', null),
  cur = '';
const savedStock = ld('sn_stock', {});
P.forEach((p) => {
  if (Object.prototype.hasOwnProperty.call(savedStock, p.id)) p.stock = savedStock[p.id];
});
const f0 = () => ({
  q: '',
  cat: '',
  brand: '',
  min: '',
  max: '',
  rate: 0,
  stock: false,
  sale: false,
  sort: 'rel',
  page: 1,
});
let f = f0();
let checkoutAttemptKey = '';

function toast(m) {
  const t = $('#t');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 2000);
}

function hdr() {
  $('#cc').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
  $('#wc').textContent = wl.length;
}

const pid = (id) => P.find((p) => p.id == id),
  stars = (r) => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));

function card(p) {
  return `<div class="pc"><button class="hb" onclick="tw(${p.id})" aria-label="Wishlist">${wl.includes(p.id) ? '♥' : '♡'}</button>${p.disc ? `<span class="tag">${p.disc}% OFF</span>` : ''}
<div class="im" style="${pv(p)}" onclick="location.hash='#/product/${p.id}'">${CT[p.cat][1]}</div><div class="pb"><small>${p.brand}</small><div class="pn" onclick="location.hash='#/product/${p.id}'">${p.name}</div>
<small><span class="rt">${p.rating} ★</span> (${p.rev})</small><div class="pr">${R(p.price)}${p.disc ? `<s>${R(p.orig)}</s><span class="off">${p.disc}% off</span>` : ''}</div>
<button class="btn s" ${p.stock ? '' : 'disabled'} onclick="ac(${p.id})">${p.stock ? 'Add to cart' : 'Out of stock'}</button></div></div>`;
}

function tw(id) {
  const added = !wl.includes(id);
  wl = added ? [...wl, id] : wl.filter((x) => x != id);
  sv('sn_wl', wl);
  toast(added ? 'Added to wishlist' : 'Removed from wishlist');
  if (added) routeToWishlist();
  else rf();
}

function ac(id, n = 1) {
  const p = pid(id);
  if (!p) return toast('This product is unavailable');
  const q = (cart[id] || 0) + n;
  if (q > p.stock) return toast('Only ' + p.stock + ' in stock');
  cart[id] = q;
  sv('sn_cart', cart);
  toast('Added to cart');
  routeToCart();
}

function sq(id, d) {
  const q = (cart[id] || 0) + d;
  if (q <= 0) delete cart[id];
  else if (q > pid(id).stock) return toast('Stock limit reached');
  else cart[id] = q;
  sv('sn_cart', cart);
  rf();
}

function rm(id) {
  delete cart[id];
  sv('sn_cart', cart);
  rf();
}

function rf() {
  hdr();
  cur == 'shop' ? upd() : route();
}

function tot() {
  const sub = Object.entries(cart).reduce((a, [i, q]) => a + pid(i).price * q, 0);
  let d = 0;
  if (coupon && COUP[coupon]) {
    const c = COUP[coupon];
    if (sub >= c.min) d = c.t == 'p' ? Math.round((sub * c.v) / 100) : Math.min(c.v, sub);
  }
  const net = sub - d,
    del = net == 0 || net >= 499 ? 0 : 49,
    tax = Math.round(net * 0.05);
  return { sub, d, del, tax, total: net + del + tax };
}

function applyC() {
  const c = $('#cp').value.trim().toUpperCase(),
    k = COUP[c];
  if (!k) return toast('Invalid coupon');
  if (tot().sub < k.min) return toast('Minimum order ₹' + k.min + ' required');
  coupon = c;
  sv('sn_coupon', c);
  toast('Coupon applied');
  route();
}

function hs(e) {
  e.preventDefault();
  f = f0();
  f.q = $('#hq').value.trim();
  location.hash = '#/shop';
  if (cur == 'shop') route();
  return false;
}

function home() {
  const s = (a, k) =>
    `<h2>${a}</h2><div class="grid">${[...P].sort(k).slice(0, 4).map(card).join('')}</div>`;
  return `<div class="hero"><div><h1>Everything you need, delivered.</h1><p>120+ products across 12 categories. Great prices, easy returns and a smooth checkout.</p><br><a class="btn" href="#/shop">Shop now</a></div><div class="e">🛍️</div></div>
<h2>Shop by category</h2><div class="cats">${CT.map((c, i) => `<div class="cat" onclick="gc(${i})"><span>${c[1]}</span>${c[0]}</div>`).join('')}</div>
${s('Featured products', (a, b) => b.rating - a.rating)}${s('Best sellers', (a, b) => b.rev - a.rev)}${s('New arrivals', (a, b) => b.id - a.id)}${s('Special offers', (a, b) => b.disc - a.disc)}
<div class="hero" style="margin-top:30px"><div><h2 style="margin:0">Get 10% off your first order</h2><p>Use code SAVE10 at checkout.</p></div><div class="e">🎁</div></div>
<div class="box" style="margin-top:20px"><h3 style="margin-top:0">Newsletter</h3><form class="sr" onsubmit="event.preventDefault();toast('Subscribed!');this.reset()"><input type="email" required placeholder="you@example.com"><button class="btn">Subscribe</button></form></div>`;
}

function gc(i) {
  f = f0();
  f.cat = i;
  location.hash = '#/shop';
  if (cur == 'shop') route();
}

function shop() {
  const br = [
    ...new Set(P.filter((p) => f.cat === '' || p.cat == f.cat).map((p) => p.brand)),
  ].sort();
  return `<div class="shop"><aside class="fl" id="fl"><b>Filters</b>
<div><label>Category</label><select class="fi" onchange="sf('cat',this.value)"><option value="">All</option>${CT.map((c, i) => `<option value="${i}" ${f.cat === i || (f.cat == String(i) && f.cat !== '') ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></div>
<div><label>Brand</label><select id="brandFilter" class="fi" onchange="sf('brand',this.value)"><option value="">All</option>${br.map((b) => `<option ${f.brand == b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
<div><label>Price (₹)</label><div style="display:flex;gap:6px"><input type="number" class="fi" placeholder="Min" value="${f.min}" onchange="sf('min',this.value)"><input type="number" class="fi" placeholder="Max" value="${f.max}" onchange="sf('max',this.value)"></div></div>
<div><label>Min rating</label><select class="fi" onchange="sf('rate',+this.value)">${[0, 3, 4, 4.5].map((r) => `<option value="${r}" ${f.rate == r ? 'selected' : ''}>${r ? r + '★ & up' : 'Any'}</option>`).join('')}</select></div>
<label><input type="checkbox" ${f.stock ? 'checked' : ''} onchange="sf('stock',this.checked)"> In stock only</label><label><input type="checkbox" ${f.sale ? 'checked' : ''} onchange="sf('sale',this.checked)"> On sale</label>
<button class="btn o s" onclick="f=f0();$('#hq').value='';route()">Clear filters</button></aside>
<section><div class="tb"><b id="cnt"></b><div style="display:flex;gap:8px"><button class="btn o s fb" onclick="$('#fl').classList.toggle('open')">Filters</button>
<select class="fi" style="width:auto" onchange="sf('sort',this.value)">${[
    ['rel', 'Relevance'],
    ['pa', 'Price: low to high'],
    ['pd', 'Price: high to low'],
    ['rt', 'Top rated'],
    ['nw', 'Newest'],
    ['ds', 'Biggest discount'],
  ]
    .map((o) => `<option value="${o[0]}" ${f.sort == o[0] ? 'selected' : ''}>${o[1]}</option>`)
    .join('')}</select></div></div><div id="res"></div></section></div>`;
}

function sf(k, v) {
  f[k] = v;

  if (k === 'cat') {
    const br = [
      ...new Set(P.filter((p) => v === '' || String(p.cat) === String(v)).map((p) => p.brand)),
    ].sort();

    if (f.brand && !br.includes(f.brand)) {
      f.brand = '';
    }

    const bs = document.getElementById('brandFilter');

    if (bs) {
      bs.innerHTML =
        '<option value="">All</option>' +
        br
          .map((b) => `<option value="${b}" ${f.brand === b ? 'selected' : ''}>${b}</option>`)
          .join('');
    }
  }

  f.page = 1;
  upd();
}
function upd() {
  $('#hq').value = f.q;
  const q = f.q.toLowerCase();
  let r = P.filter(
    (p) =>
      (!q ||
        (p.name + ' ' + p.desc + ' ' + p.brand + ' ' + p.tags.join(' '))
          .toLowerCase()
          .includes(q)) &&
      (f.cat === '' || p.cat == f.cat) &&
      (!f.brand || p.brand == f.brand) &&
      (f.min === '' || p.price >= +f.min) &&
      (f.max === '' || p.price <= +f.max) &&
      p.rating >= f.rate &&
      (!f.stock || p.stock > 0) &&
      (!f.sale || p.disc > 0),
  );
  const S = {
    pa: (a, b) => a.price - b.price,
    pd: (a, b) => b.price - a.price,
    rt: (a, b) => b.rating - a.rating,
    nw: (a, b) => b.id - a.id,
    ds: (a, b) => b.disc - a.disc,
  };
  if (S[f.sort]) r.sort(S[f.sort]);
  const pages = Math.max(1, Math.ceil(r.length / 12));
  f.page = Math.min(f.page, pages);
  $('#cnt').textContent = r.length + ' product' + (r.length == 1 ? '' : 's') + ' found';
  $('#res').innerHTML = r.length
    ? `<div class="grid">${r
        .slice((f.page - 1) * 12, f.page * 12)
        .map(card)
        .join(
          '',
        )}</div><div class="pg">${Array.from({ length: pages }, (_, i) => `<button class="btn o s ${i + 1 == f.page ? 'on' : ''}" onclick="f.page=${i + 1};upd();scrollTo(0,0)">${i + 1}</button>`).join('')}</div>`
    : `<div class="em2">No products match your filters.</div>`;
}

function prod(id) {
  const p = pid(id);
  if (!p) return empty('Product not found');
  let rv = ld('sn_rv', []);
  rv = [id, ...rv.filter((x) => x != id)].slice(0, 6);
  sv('sn_rv', rv);
  window.qn = 1;
  return `<p class="mu"><a href="#/shop">Shop</a> / ${CT[p.cat][0]} / ${p.name}</p><div class="det"><div class="im" style="${pv(p)}">${CT[p.cat][1]}</div><div>
<small class="mu">${p.brand} · ${CT[p.cat][0]}</small><h1 style="margin:4px 0">${p.name}</h1><div>${stars(p.rating)} ${p.rating} · ${p.rev} reviews</div>
<h2 style="margin:12px 0">${R(p.price)} ${p.disc ? `<s class="mu" style="font-size:16px">${R(p.orig)}</s> <span class="off">${p.disc}% off</span>` : ''}</h2>
<p>${p.desc}</p><p class="${p.stock ? 'ok' : ''}"><b>${p.stock ? (p.stock < 10 ? 'Only ' + p.stock + ' left' : 'In stock') : 'Out of stock'}</b></p>
<div class="q"><button class="btn o s" onclick="qn=Math.max(1,qn-1);$('#qv').textContent=qn">−</button><b id="qv">1</b><button class="btn o s" onclick="qn=Math.min(${p.stock},qn+1);$('#qv').textContent=qn">+</button></div><br>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" ${p.stock ? '' : 'disabled'} onclick="ac(${p.id},qn)">Add to cart</button><button class="btn o" ${p.stock ? '' : 'disabled'} onclick="ac(${p.id},qn);location.hash='#/checkout'">Buy now</button><button class="btn o" onclick="tw(${p.id})">${wl.includes(p.id) ? '♥ Saved' : '♡ Wishlist'}</button></div>
<p class="mu">Delivery in 3–5 days · Free above ₹499 · 7-day returns</p><table>${Object.entries(
    p.specs,
  )
    .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
    .join('')}</table></div></div>
<h2>Related products</h2><div class="grid">${P.filter((x) => x.cat == p.cat && x.id != p.id)
    .slice(0, 4)
    .map(card)
    .join('')}</div>
${
  rv.length > 1
    ? `<h2>Recently viewed</h2><div class="grid">${rv
        .filter((x) => x != id)
        .slice(0, 4)
        .map((x) => card(pid(x)))
        .join('')}</div>`
    : ''
}`;
}

const empty = (m, l = '#/shop') =>
  `<div class="em2">${m}<br><br><a class="btn" href="${l}">Continue shopping</a></div>`;

function cartP() {
  const it = Object.keys(cart);
  if (!it.length) return empty('Your cart is empty');
  const t = tot();
  return `<h1>Shopping cart</h1><div class="two"><div>${it
    .map((i) => {
      const p = pid(i);
      return `<div class="row"><div class="em" style="${pv(p)}">${CT[p.cat][1]}</div><div class="g"><a href="#/product/${i}"><b>${p.name}</b></a><div class="mu">${R(p.price)} each</div></div>
<div class="q"><button class="btn o s" onclick="sq(${i},-1)">−</button>${cart[i]}<button class="btn o s" onclick="sq(${i},1)">+</button></div><b>${R(p.price * cart[i])}</b><button class="btn o s" onclick="rm(${i})">Remove</button></div>`;
    })
    .join('')}</div>
<div class="box">${sum(t)}<div style="display:flex;gap:6px;margin:10px 0"><input id="cp" class="fi" placeholder="Coupon code" value="${coupon || ''}"><button class="btn s" onclick="applyC()">Apply</button></div>
<small class="mu">Try SAVE10, FLAT200 (min ₹1500), WELCOME50 (min ₹300)</small><br><br><a class="btn" style="display:block;text-align:center" href="#/checkout">Checkout</a><br><a class="mu" href="#/shop">← Continue shopping</a></div></div>`;
}

const sum = (t) =>
  `<h3 style="margin-top:0">Order summary</h3><div class="sm"><span>Subtotal</span>${R(t.sub)}</div><div class="sm ok"><span>Discount ${coupon && t.d ? '(' + coupon + ')' : ''}</span>-${R(t.d)}</div><div class="sm"><span>Delivery</span>${t.del ? R(t.del) : 'Free'}</div><div class="sm"><span>Tax (5%)</span>${R(t.tax)}</div><div class="sm"><b>Total</b><b>${R(t.total)}</b></div>`;

function wish() {
  return `<h1>Wishlist</h1>${wl.length ? `<div class="grid">${wl.map((i) => card(pid(i))).join('')}</div>` : empty('Your wishlist is empty')}`;
}

function chk() {
  if (!Object.keys(cart).length) return empty('Your cart is empty');
  const t = tot();
  return `<h1>Checkout</h1><div class="two"><form class="f box" onsubmit="place(event)"><h3 style="margin:0">Delivery address</h3>
<input class="fi" name="name" required minlength="3" placeholder="Full name"><input class="fi" name="phone" required pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" placeholder="Mobile number">
<input class="fi" name="addr" required minlength="8" placeholder="Address"><input class="fi" name="city" required placeholder="City"><input class="fi" name="pin" required pattern="[0-9]{6}" title="6-digit PIN code" placeholder="PIN code">
<label><input type="radio" name="dm" checked> Standard (3–5 days)</label><div class="demo">Demo payment: no real money is charged. Payment is simulated.</div><button class="btn" id="pb">Place order · ${R(t.total)}</button></form><div class="box">${sum(t)}</div></div>`;
}

function accountPage() {
  const token = localStorage.getItem('sn_access'),
    user = ld('sn_user', {});
  if (token)
    return `<section class="account-welcome"><div class="account-mark">S</div><p class="eyebrow">YOUR SHOPNEST ACCOUNT</p><h1>Welcome${user.name ? `, ${user.name.split(' ')[0]}` : ' back'}</h1><p class="mu">Your account is ready. Your cart and orders are saved with your account.</p><div class="account-actions"><a class="btn" href="#/shop">Explore the shop</a><a class="btn o" href="#/orders">View your orders</a><button class="btn o" onclick="signOut()">Sign out</button></div></section>`;
  return `<section class="auth-page"><div class="auth-intro"><div class="auth-brand"><span class="auth-mark">S</span> ShopNest</div><p class="eyebrow">YOUR EVERYDAY, MADE EASIER</p><h1>Find something<br>you’ll love.</h1><p>Explore 240 thoughtful picks across electronics, fashion, home, beauty and more.</p><div class="auth-perks"><span>✦ Secure account</span><span>✦ Easy order tracking</span><span>✦ Great finds, every day</span></div><div class="auth-orbit orbit-one"></div><div class="auth-orbit orbit-two"></div></div><div class="auth-forms"><div class="auth-heading"><p class="eyebrow">WELCOME TO SHOPNEST</p><h2>Sign in or join us</h2><p class="mu">Create an account or sign in to start shopping.</p></div><form id="signIn" class="f auth-card" onsubmit="signIn(event)"><h3>Sign in</h3><label>Email address<input class="fi" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></label><label>Password<input class="fi" name="password" type="password" required autocomplete="current-password" placeholder="Your password"></label><button class="btn auth-submit">Sign in to your account <span>→</span></button></form><div class="auth-divider" id="googleDivider"><span>OR CONTINUE WITH GOOGLE</span></div><div id="googleSignInButton" class="google-signin"></div><p id="googleSetupNotice" class="auth-message" role="status"></p><div class="auth-divider"><span>NEW TO SHOPNEST?</span></div><form id="signUp" class="f auth-card auth-card-secondary" onsubmit="signUp(event)"><h3>Create your account</h3><label>Your name<input class="fi" name="name" required minlength="2" autocomplete="name" placeholder="Full name"></label><label>Email address<input class="fi" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></label><label>Create a password<input class="fi" name="password" type="password" required minlength="10" autocomplete="new-password" placeholder="At least 10 characters"></label><button class="btn o auth-submit">Create account <span>→</span></button></form><p id="authMsg" class="auth-message" role="status"></p><small class="auth-note">By continuing, you agree to ShopNest’s demo shopping experience.</small></div></section>`;
}
function initGoogleSignInButton() {
  const container = $('#googleSignInButton');
  const clientId = window.SHOPNEST_CONFIG?.googleClientId;
  const divider = $('#googleDivider'),
    notice = $('#googleSetupNotice');
  if (!container) return;
  if (!clientId) {
    container.hidden = true;
    if (divider) divider.hidden = true;
    if (notice)
      notice.textContent =
        'Google sign-in needs a Web client ID in public/config.js and GOOGLE_CLIENT_ID in server/.env.';
    return;
  }
  const render = () => {
    if (!window.google?.accounts?.id) return false;
    try {
      window.google.accounts.id.initialize({ client_id: clientId, callback: googleCredential });
      window.google.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        width: 320,
        text: 'continue_with',
      });
      if (!container.childElementCount) throw new Error('Google returned an empty sign-in button');
      container.dataset.googleRendered = 'true';
      if (notice) notice.textContent = '';
      return true;
    } catch (error) {
      if (notice)
        notice.textContent =
          'Google sign-in could not initialize. Check the Web client ID and authorized origin http://localhost:4000.';
      console.error('Google sign-in initialization failed:', error);
      return true;
    }
  };
  if (container.dataset.googleRendered === 'true') return;
  let attempts = 0;
  const waitForGoogle = () => {
    if (render()) return;
    if (++attempts < 40) {
      setTimeout(waitForGoogle, 250);
      return;
    }
    if (notice)
      notice.textContent =
        'Google sign-in did not load. Check your internet connection and allow accounts.google.com in your browser.';
  };
  waitForGoogle();
  // Render Free services can be asleep. Wake the API before offering Google
  // sign-in so the first credential callback does not race the cold start.
  const backendReady = fetch(`${API_BASE}/api/health`, {
    mode: 'no-cors',
    cache: 'no-store',
  }).catch(() => null);
  const waitForBackend = async () => {
    await backendReady;
    if (!container.isConnected) return;
    container.hidden = false;
    if (container.dataset.googleRendered === 'true' && notice) notice.textContent = '';
  };
  container.hidden = true;
  if (notice) notice.textContent = 'Connecting securely to ShopNest…';
  waitForBackend();
}
async function googleCredential(response) {
  try {
    const result = await api('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: response.credential }),
    });
    saveSession(result);
    toast('Signed in with Google');
    location.hash = '#/';
    try {
      await syncApiCart();
      hdr();
    } catch (error) {
      console.warn('Signed in, but cart sync could not finish:', error);
    }
  } catch (error) {
    const message = $('#authMsg');
    if (message) message.textContent = error.message;
  }
}
async function api(path, opts = {}) {
  let token = localStorage.getItem('sn_access'),
    headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  let res = await fetch(apiUrl(path), { ...opts, headers });
  if (res.status === 401 && localStorage.getItem('sn_refresh')) {
    const r = await fetch(apiUrl('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: localStorage.getItem('sn_refresh') }),
    });
    if (r.ok) {
      const x = await r.json();
      saveSession(x);
      headers.Authorization = 'Bearer ' + x.accessToken;
      res = await fetch(apiUrl(path), { ...opts, headers });
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
function saveSession(x) {
  localStorage.setItem('sn_access', x.accessToken);
  localStorage.setItem('sn_refresh', x.refreshToken);
  sv('sn_user', x.user || {});
}
async function signIn(e) {
  e.preventDefault();
  try {
    const x = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    saveSession(x);
    toast('Signed in');
    location.hash = '#/';
    try {
      await syncApiCart();
      hdr();
    } catch (error) {
      console.warn('Signed in, but cart sync could not finish:', error);
    }
  } catch (x) {
    $('#authMsg').textContent = x.message;
  }
}
async function signUp(e) {
  e.preventDefault();
  try {
    const x = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    saveSession(x);
    toast('Account created');
    location.hash = '#/';
    try {
      await syncApiCart();
      hdr();
    } catch (error) {
      console.warn('Account created, but cart sync could not finish:', error);
    }
  } catch (x) {
    $('#authMsg').textContent = x.message;
  }
}
async function signOut() {
  try {
    await api('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: localStorage.getItem('sn_refresh') }),
    });
  } catch {}
  localStorage.removeItem('sn_access');
  localStorage.removeItem('sn_refresh');
  localStorage.removeItem('sn_user');
  location.hash = '#/account';
  route();
}
async function syncApiCart() {
  const result = await api('/cart/merge', {
    method: 'POST',
    body: JSON.stringify({
      items: Object.entries(cart).map(([id, quantity]) => ({
        sku: `SN-${String(id).padStart(4, '0')}`,
        quantity,
      })),
    }),
  });
  cart = Object.fromEntries(
    result.cart.map((row) => [Number(row.sku.replace('SN-', '')), row.quantity]),
  );
  sv('sn_cart', cart);
}
async function placeApi(e, button, originalLabel) {
  const fd = new FormData(e.target);
  await syncApiCart();
  button.textContent = 'Creating Razorpay order…';
  const key = (checkoutAttemptKey ||= crypto.randomUUID());
  const result = await api('/checkout', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: JSON.stringify({
      coupon,
      address: {
        name: fd.get('name'),
        phone: fd.get('phone'),
        line1: fd.get('addr'),
        city: fd.get('city'),
        pin: fd.get('pin'),
        country: 'India',
      },
    }),
  });
  if (!result.providerOrder) {
    checkoutAttemptKey = '';
    $('#app').innerHTML =
      `<div class="em2"><h1>Order reserved</h1><p>Order ${result.order._id} is awaiting payment. Configure Razorpay test credentials and a public webhook URL to complete payment.</p><a class="btn" href="#/orders">View orders</a></div>`;
    cart = {};
    sv('sn_cart', cart);
    return;
  }
  if (!window.Razorpay) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  }
  const widget = new Razorpay({
    key: result.publicKey,
    order_id: result.providerOrder.id,
    amount: result.providerOrder.amount,
    currency: result.providerOrder.currency,
    name: 'ShopNest',
    description: 'Order payment',
    prefill: { name: fd.get('name'), contact: fd.get('phone') },
    modal: {
      ondismiss: () => {
        if (button?.isConnected) {
          button.disabled = false;
          button.textContent = originalLabel;
        }
      },
    },
    handler: async (response) => {
      try {
        await api('/payments/verify', {
          method: 'POST',
          body: JSON.stringify({
            orderId: result.order._id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          }),
        });
        cart = {};
        checkoutAttemptKey = '';
        sv('sn_cart', cart);
        coupon = null;
        sv('sn_coupon', null);
        location.hash = '#/orders';
        toast('Payment verified and order confirmed');
      } catch (err) {
        alert(
          'Payment was submitted. The verified gateway webhook will update the order: ' +
            err.message,
        );
      }
    },
  });
  button.textContent = 'Payment window opened';
  widget.open();
}

async function place(e) {
  e.preventDefault();
  const b = $('#pb');
  if (b.disabled) return;
  const originalLabel = b.textContent;
  if (localStorage.getItem('sn_access')) {
    b.disabled = true;
    b.textContent = 'Preparing secure payment…';
    try {
      await placeApi(e, b, originalLabel);
    } catch (x) {
      b.disabled = false;
      b.textContent = originalLabel;
      toast(x.message);
    }
    return;
  }
  const unavailable = Object.entries(cart).find(([i, q]) => !pid(i) || pid(i).stock < q);
  if (unavailable) {
    toast('Stock changed. Please review your cart.');
    routeToCart();
    return;
  }
  b.disabled = true;
  b.textContent = 'Preparing order…';
  const t = tot(),
    fd = new FormData(e.target);
  const o = {
    id: 'SN' + Date.now().toString().slice(-8),
    date: new Date().toLocaleString('en-IN'),
    items: Object.entries(cart).map(([i, q]) => ({ n: pid(i).name, q, p: pid(i).price })),
    total: t.total,
    status: 'Placed',
    pay: 'Demo – simulated',
    to: fd.get('name') + ', ' + fd.get('addr') + ', ' + fd.get('city') + ' ' + fd.get('pin'),
  };
  Object.entries(cart).forEach(([i, q]) => (pid(i).stock -= q));
  sv('sn_stock', Object.fromEntries(P.map((p) => [p.id, p.stock])));
  orders.unshift(o);
  sv('sn_orders', orders);
  cart = {};
  coupon = null;
  sv('sn_cart', cart);
  sv('sn_coupon', null);
  hdr();
  $('#app').innerHTML =
    `<div class="em2"><h1>Order placed!</h1>Order ID: <b>${o.id}</b><br>Total ${R(o.total)} (demo payment)<br><br><a class="btn" href="#/orders">View orders</a></div>`;
}

async function loadApiOrders() {
  try {
    const list = await api('/orders');
    const esc = (s) =>
      String(s || '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      );
    $('#app').innerHTML =
      `<h1>My orders</h1>${list.length ? list.map((o) => `<div class="box" style="margin-bottom:12px"><div class="sm"><b>${esc(o._id)}</b><span class="mu">${new Date(o.createdAt).toLocaleString()}</span></div><div class="sm"><span class="status">${esc(o.status)} · ${esc(o.paymentStatus)}</span><b>${R(o.total)}</b></div><div class="mu">${o.items.map((i) => `${esc(i.name)} ×${i.quantity}`).join(', ')}</div><div class="mu">Ship to: ${esc(o.address.name)}, ${esc(o.address.line1)}, ${esc(o.address.city)} ${esc(o.address.pin)}</div><div class="mu">${o.timeline.map((t) => `${esc(t.status)} · ${new Date(t.at).toLocaleString()}`).join(' → ')}</div><br>${o.status === 'created' ? `<button class="btn o s" onclick="cancelApiOrder('${o._id}')">Cancel order</button>` : ''}${o.paymentStatus === 'paid' ? ` <button class="btn o s" onclick="invoiceApiOrder('${o._id}')">Download invoice</button>` : ''}</div>`).join('') : `<div class="em2">No server orders yet.</div>`}`;
  } catch (e) {
    toast(e.message);
  }
}
async function cancelApiOrder(id) {
  try {
    await api(`/orders/${id}/cancel`, { method: 'PATCH', body: '{}' });
    loadApiOrders();
  } catch (e) {
    toast(e.message);
  }
}
async function invoiceApiOrder(id) {
  try {
    const token = localStorage.getItem('sn_access'),
      r = await fetch(apiUrl(`/orders/${id}/invoice`), {
        headers: { Authorization: `Bearer ${token}` },
      });
    if (!r.ok) throw Error('Invoice unavailable');
    const url = URL.createObjectURL(await r.blob()),
      a = document.createElement('a');
    a.href = url;
    a.download = `ShopNest-${id}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast(e.message);
  }
}

function ord() {
  if (!orders.length) return empty('No orders yet');
  const S = ['Placed', 'Packed', 'Shipped', 'Delivered'];
  return `<h1>My orders</h1>${orders
    .map(
      (
        o,
      ) => `<div class="box" style="margin-bottom:12px"><div class="sm"><b>${o.id}</b><span class="mu">${o.date}</span></div>
<div class="sm"><span>${o.status == 'Cancelled' ? 'Cancelled' : S.map((s) => (S.indexOf(s) <= S.indexOf(o.status) ? '<b class=ok>' + s + '</b>' : '<span class=mu>' + s + '</span>')).join(' → ')}</span><b>${R(o.total)}</b></div>
<div class="mu">${o.items.map((i) => i.n + ' ×' + i.q).join(', ')}</div><div class="mu">Ship to: ${o.to}</div>${o.status == 'Placed' ? `<br><button class="btn o s" onclick="cx('${o.id}')">Cancel order</button>` : ''}</div>`,
    )
    .join('')}`;
}

function cx(id) {
  const o = orders.find((x) => x.id == id);
  if (!o || o.status === 'Cancelled') return;
  o.status = 'Cancelled';
  o.items.forEach((i) => {
    const p = P.find((x) => x.name == i.n);
    if (p) p.stock += i.q;
  });
  sv('sn_stock', Object.fromEntries(P.map((p) => [p.id, p.stock])));
  sv('sn_orders', orders);
  toast('Order cancelled');
  route();
}

function routeToCart() {
  location.hash = '#/cart';
  if (cur === 'cart') route();
}

function routeToWishlist() {
  location.hash = '#/wishlist';
  if (cur === 'wishlist') route();
}

function route() {
  const [h, a] = (location.hash.slice(2) || '').split('/');
  if (!localStorage.getItem('sn_access') && h !== 'account') {
    location.hash = '#/account';
    return;
  }
  cur = h || 'home';
  const A = $('#app');
  const v =
    {
      '': home,
      home,
      shop,
      product: () => prod(a),
      cart: cartP,
      wishlist: wish,
      checkout: chk,
      orders: ord,
      account: accountPage,
    }[h] || (() => empty('Page not found', '#/'));
  A.innerHTML = v();
  if (cur === 'account' && !localStorage.getItem('sn_access')) initGoogleSignInButton();
  if (cur == 'shop') upd();
  if (cur === 'checkout') {
    fetch(`${API_BASE}/api/health`, { mode: 'no-cors', cache: 'no-store' }).catch(() => null);
  }
  if (cur === 'orders' && localStorage.getItem('sn_access')) loadApiOrders();
  hdr();
  scrollTo(0, 0);
}

addEventListener('hashchange', route);
route();
