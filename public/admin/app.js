const TOKEN_KEY = 'foody_admin_token';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  activeTab: 'overview',
  stats: null,
  data: null,
  productFilter: '',
  categoryFilter: '',
};

const el = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') {
  const node = document.createElement('div');
  node.className = `toast toast-${type}`;
  node.textContent = message;
  el('toast-container').appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`/api/admin${path}`, { ...options, headers });
  const json = await res.json().catch(() => ({}));

  if (res.status === 401 && path !== '/login') {
    logout(true);
    throw new Error('انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
  }
  if (!res.ok) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }
  return json;
}

async function loadAll() {
  const [statsRes, dataRes] = await Promise.all([api('/stats'), api('/data')]);
  state.stats = statsRes.data;
  state.data = dataRes.data;
  el('default-pw-banner').classList.toggle('hidden', !state.stats.using_default_password);
  renderCurrentTab();
}

function logout(silent = false) {
  state.token = '';
  localStorage.removeItem(TOKEN_KEY);
  el('app-view').classList.add('hidden');
  el('login-view').classList.remove('hidden');
  if (!silent) showToast('تم تسجيل الخروج');
}

function setLoggedIn(token) {
  state.token = token;
  localStorage.setItem(TOKEN_KEY, token);
  el('login-view').classList.add('hidden');
  el('app-view').classList.remove('hidden');
}

// Modal helpers
function openModal(title, fieldsHtml, onSubmit) {
  el('modal-title').textContent = title;
  const form = el('modal-form');
  form.innerHTML = `
    ${fieldsHtml}
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" id="modal-cancel">إلغاء</button>
      <button type="submit" class="btn btn-primary">حفظ</button>
    </div>
  `;
  el('modal-cancel').onclick = closeModal;
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await onSubmit(new FormData(form), form);
      closeModal();
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Wire image file uploaders if present
  form.querySelectorAll('[data-upload-target]').forEach((fileInput) => {
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('image', file);
      try {
        const res = await api('/upload', { method: 'POST', body: fd });
        const target = form.querySelector(`[name="${fileInput.dataset.uploadTarget}"]`);
        if (target) target.value = res.data.url;
        showToast('تم رفع الصورة');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  el('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  el('modal-backdrop').classList.add('hidden');
  el('modal-form').innerHTML = '';
}

function imageFieldHtml(value = '') {
  return `
    <div class="form-group">
      <label>رابط الصورة أو رفع ملف</label>
      <input name="image" type="text" value="${esc(value || '')}" placeholder="https://... أو ارفع صورة" />
      <div class="upload-row">
        <input type="file" accept="image/*" data-upload-target="image" />
      </div>
    </div>
  `;
}

// Tab renderers
function renderOverview() {
  const s = state.stats;
  el('page-title').textContent = 'نظرة عامة';
  el('topbar-actions').innerHTML = '';
  el('tab-content').innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">المستخدمون</div><div class="stat-value">${s.users_count}</div></div>
      <div class="stat-card"><div class="stat-label">التصنيفات</div><div class="stat-value">${s.categories_count}</div></div>
      <div class="stat-card"><div class="stat-label">المنتجات</div><div class="stat-value">${s.products_count}</div></div>
      <div class="stat-card"><div class="stat-label">الطلبات</div><div class="stat-value">${s.orders_count}</div></div>
      <div class="stat-card"><div class="stat-label">إجمالي المبيعات</div><div class="stat-value">${esc(s.total_revenue)}</div></div>
      <div class="stat-card"><div class="stat-label">الجلسات النشطة</div><div class="stat-value">${s.active_tokens_count}</div></div>
    </div>
    <div class="panel">
      <div class="panel-header"><h3>روابط الـ API ومسار التخزين</h3></div>
      <p class="muted">الرابط الأساسي على هذا السيرفر: <code dir="ltr">${esc(window.location.origin)}/api</code></p>
      <p class="muted" style="margin-top:6px;">مجلد البيانات: <code dir="ltr">${esc(s.storage?.data_dir || '')}</code> | مجلد الصور: <code dir="ltr">${esc(s.storage?.uploads_dir || '')}</code></p>
      ${s.storage?.railway_volume ? `<p class="muted" style="margin-top:6px;">Railway Volume متصل: <code dir="ltr">${esc(s.storage.railway_volume)}</code></p>` : ''}
    </div>
  `;
}

function renderProducts() {
  const { products, categories } = state.data;
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  el('page-title').textContent = 'إدارة المنتجات';
  el('topbar-actions').innerHTML = `
    <input class="toolbar-input" id="prod-search" type="search" placeholder="بحث بالاسم..." value="${esc(state.productFilter)}" />
    <select class="toolbar-input" id="prod-cat-filter">
      <option value="">كل التصنيفات</option>
      ${categories.map((c) => `<option value="${c.id}" ${String(c.id) === state.categoryFilter ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
    </select>
    <button class="btn btn-primary" id="add-product-btn">+ منتج جديد</button>
  `;

  const filtered = products.filter((p) => {
    const matchName = !state.productFilter || p.name.toLowerCase().includes(state.productFilter.toLowerCase());
    const matchCat = !state.categoryFilter || String(p.category_id) === state.categoryFilter;
    return matchName && matchCat;
  });

  el('tab-content').innerHTML = `
    <div class="panel table-wrap">
      <table>
        <thead>
          <tr><th>#</th><th>الصورة</th><th>الاسم</th><th>التصنيف</th><th>السعر</th><th>التقييم</th><th>إجراءات</th></tr>
        </thead>
        <tbody>
          ${filtered.map((p) => `
            <tr>
              <td>${p.id}</td>
              <td>${p.image ? `<img class="thumb" src="${esc(p.image)}" alt="" />` : '-'}</td>
              <td><strong>${esc(p.name)}</strong><div class="muted">${esc(p.description)}</div></td>
              <td><span class="badge">${esc(catMap.get(p.category_id) || p.category_id)}</span></td>
              <td>${esc(p.price)}</td>
              <td>${esc(p.rating)}</td>
              <td class="actions-cell">
                <button class="btn btn-secondary btn-sm" data-edit-product="${p.id}">تعديل</button>
                <button class="btn btn-danger-outline btn-sm" data-del-product="${p.id}">حذف</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="7" class="muted">لا توجد منتجات مطابقة</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  el('prod-search').oninput = (e) => { state.productFilter = e.target.value; renderProducts(); };
  el('prod-cat-filter').onchange = (e) => { state.categoryFilter = e.target.value; renderProducts(); };
  el('add-product-btn').onclick = () => openProductModal();
  el('tab-content').querySelectorAll('[data-edit-product]').forEach((btn) => {
    btn.onclick = () => openProductModal(products.find((p) => p.id === Number(btn.dataset.editProduct)));
  });
  el('tab-content').querySelectorAll('[data-del-product]').forEach((btn) => {
    btn.onclick = () => confirmDelete(`/products/${btn.dataset.delProduct}`, 'حذف هذا المنتج؟');
  });
}

function openProductModal(product = null) {
  const { categories } = state.data;
  openModal(
    product ? `تعديل منتج #${product.id}` : 'إضافة منتج جديد',
    `
      <div class="form-group"><label>الاسم</label><input name="name" required value="${esc(product?.name || '')}" /></div>
      <div class="form-group"><label>الوصف</label><textarea name="description" rows="2">${esc(product?.description || '')}</textarea></div>
      <div class="grid-2">
        <div class="form-group"><label>السعر</label><input name="price" type="number" step="0.01" required value="${esc(product?.price || '0.00')}" /></div>
        <div class="form-group"><label>التقييم</label><input name="rating" type="number" step="0.1" min="0" max="5" value="${esc(product?.rating || '4.5')}" /></div>
      </div>
      <div class="form-group">
        <label>التصنيف</label>
        <select name="category_id" required>
          ${categories.map((c) => `<option value="${c.id}" ${c.id === product?.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        </select>
      </div>
      ${imageFieldHtml(product?.image)}
    `,
    async (fd) => {
      const payload = Object.fromEntries(fd.entries());
      await api(product ? `/products/${product.id}` : '/products', {
        method: product ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast(product ? 'تم تحديث المنتج' : 'تمت إضافة المنتج');
    }
  );
}

function renderCategories() {
  const { categories } = state.data;
  el('page-title').textContent = 'إدارة التصنيفات';
  el('topbar-actions').innerHTML = `<button class="btn btn-primary" id="add-cat-btn">+ تصنيف جديد</button>`;
  el('tab-content').innerHTML = `
    <div class="panel table-wrap">
      <table>
        <thead><tr><th>#</th><th>الصورة</th><th>الاسم</th><th>إجراءات</th></tr></thead>
        <tbody>
          ${categories.map((c) => `
            <tr>
              <td>${c.id}</td>
              <td>${c.image ? `<img class="thumb" src="${esc(c.image)}" alt="" />` : '-'}</td>
              <td><strong>${esc(c.name)}</strong></td>
              <td class="actions-cell">
                <button class="btn btn-secondary btn-sm" data-edit-cat="${c.id}">تعديل</button>
                <button class="btn btn-danger-outline btn-sm" data-del-cat="${c.id}">حذف</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  el('add-cat-btn').onclick = () => openCategoryModal();
  el('tab-content').querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.onclick = () => openCategoryModal(categories.find((c) => c.id === Number(btn.dataset.editCat)));
  });
  el('tab-content').querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.onclick = () => confirmDelete(`/categories/${btn.dataset.delCat}`, 'حذف هذا التصنيف؟');
  });
}

function openCategoryModal(cat = null) {
  openModal(
    cat ? `تعديل تصنيف #${cat.id}` : 'تصنيف جديد',
    `
      <div class="form-group"><label>اسم التصنيف</label><input name="name" required value="${esc(cat?.name || '')}" /></div>
      ${imageFieldHtml(cat?.image)}
    `,
    async (fd) => {
      const payload = Object.fromEntries(fd.entries());
      await api(cat ? `/categories/${cat.id}` : '/categories', {
        method: cat ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast(cat ? 'تم تحديث التصنيف' : 'تمت إضافة التصنيف');
    }
  );
}

function renderOptions() {
  const { toppings, side_options } = state.data;
  el('page-title').textContent = 'الإضافات والخيارات الجانبية';
  el('topbar-actions').innerHTML = `
    <button class="btn btn-primary" id="add-topping-btn">+ إضافة (Topping)</button>
    <button class="btn btn-secondary" id="add-side-btn">+ خيار جانبي (Side)</button>
  `;

  const renderSection = (title, items, kind) => `
    <div class="panel">
      <div class="panel-header"><h3>${title}</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>#</th><th>الصورة</th><th>الاسم</th><th>السعر</th><th>إجراءات</th></tr></thead>
          <tbody>
            ${items.map((item) => `
              <tr>
                <td>${item.id}</td>
                <td>${item.image ? `<img class="thumb" src="${esc(item.image)}" alt="" />` : '-'}</td>
                <td>${esc(item.name)}</td>
                <td>${esc(item.price)}</td>
                <td class="actions-cell">
                  <button class="btn btn-secondary btn-sm" data-edit-opt="${kind}:${item.id}">تعديل</button>
                  <button class="btn btn-danger-outline btn-sm" data-del-opt="${kind}:${item.id}">حذف</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el('tab-content').innerHTML = `
    <div class="grid-2">
      ${renderSection('Toppings (الإضافات)', toppings, 'toppings')}
      ${renderSection('Side Options (الخيارات الجانبية)', side_options, 'side-options')}
    </div>
  `;

  el('add-topping-btn').onclick = () => openOptionModal('toppings', null);
  el('add-side-btn').onclick = () => openOptionModal('side-options', null);
  el('tab-content').querySelectorAll('[data-edit-opt]').forEach((btn) => {
    const [kind, id] = btn.dataset.editOpt.split(':');
    const list = kind === 'toppings' ? toppings : side_options;
    btn.onclick = () => openOptionModal(kind, list.find((i) => i.id === Number(id)));
  });
  el('tab-content').querySelectorAll('[data-del-opt]').forEach((btn) => {
    const [kind, id] = btn.dataset.delOpt.split(':');
    btn.onclick = () => confirmDelete(`/${kind}/${id}`, 'حذف هذا العنصر؟');
  });
}

function openOptionModal(kind, item = null) {
  const label = kind === 'toppings' ? 'إضافة' : 'خيار جانبي';
  openModal(
    item ? `تعديل ${label} #${item.id}` : `إضافة ${label}`,
    `
      <div class="form-group"><label>الاسم</label><input name="name" required value="${esc(item?.name || '')}" /></div>
      <div class="form-group"><label>السعر</label><input name="price" type="number" step="0.01" required value="${esc(item?.price || '0.00')}" /></div>
      ${imageFieldHtml(item?.image)}
    `,
    async (fd) => {
      const payload = Object.fromEntries(fd.entries());
      await api(item ? `/${kind}/${item.id}` : `/${kind}`, {
        method: item ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast('تم الحفظ');
    }
  );
}

function renderOrders() {
  const { orders, order_statuses } = state.data;
  el('page-title').textContent = 'إدارة الطلبات';
  el('topbar-actions').innerHTML = '';
  el('tab-content').innerHTML = `
    <div class="panel table-wrap">
      <table>
        <thead><tr><th>#</th><th>العميل</th><th>العناصر</th><th>الإجمالي</th><th>الحالة</th><th>إجراءات</th></tr></thead>
        <tbody>
          ${orders.map((o) => `
            <tr>
              <td>#${o.id}</td>
              <td>${o.user ? `<strong>${esc(o.user.name)}</strong><div class="muted">${esc(o.user.email)}</div>` : `User #${o.user_id}`}</td>
              <td>
                ${o.items.map((i) => `<div>${esc(i.name)} × ${i.quantity}</div>`).join('')}
              </td>
              <td><strong>${esc(o.total_price)}</strong></td>
              <td>
                <select data-order-status="${o.id}">
                  ${order_statuses.map((st) => `<option value="${st}" ${st === o.status ? 'selected' : ''}>${st}</option>`).join('')}
                </select>
              </td>
              <td class="actions-cell">
                <button class="btn btn-danger-outline btn-sm" data-del-order="${o.id}">حذف</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="6" class="muted">لا توجد طلبات</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  el('tab-content').querySelectorAll('[data-order-status]').forEach((sel) => {
    sel.onchange = async () => {
      try {
        await api(`/orders/${sel.dataset.orderStatus}`, {
          method: 'PUT',
          body: JSON.stringify({ status: sel.value }),
        });
        showToast('تم تحديث حالة الطلب');
        await loadAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  });

  el('tab-content').querySelectorAll('[data-del-order]').forEach((btn) => {
    btn.onclick = () => confirmDelete(`/orders/${btn.dataset.delOrder}`, 'حذف هذا الطلب؟');
  });
}

function renderUsers() {
  const { users } = state.data;
  el('page-title').textContent = 'إدارة المستخدمين';
  el('topbar-actions').innerHTML = `<button class="btn btn-primary" id="add-user-btn">+ مستخدم جديد</button>`;
  el('tab-content').innerHTML = `
    <div class="panel table-wrap">
      <table>
        <thead><tr><th>#</th><th>الاسم</th><th>البريد</th><th>الهاتف</th><th>العنوان</th><th>Visa</th><th>الجلسات</th><th>إجراءات</th></tr></thead>
        <tbody>
          ${users.map((u) => `
            <tr>
              <td>${u.id}</td>
              <td><strong>${esc(u.name)}</strong></td>
              <td>${esc(u.email)}</td>
              <td>${esc(u.phone || '-')}</td>
              <td>${esc(u.address || '-')}</td>
              <td><code>${esc(u.visa || '-')}</code></td>
              <td>${u.active_tokens}</td>
              <td class="actions-cell">
                <button class="btn btn-secondary btn-sm" data-edit-user="${u.id}">تعديل</button>
                <button class="btn btn-ghost btn-sm" data-revoke-user="${u.id}">إلغاء التوكن</button>
                <button class="btn btn-danger-outline btn-sm" data-del-user="${u.id}">حذف</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  el('add-user-btn').onclick = () => openUserModal();
  el('tab-content').querySelectorAll('[data-edit-user]').forEach((btn) => {
    btn.onclick = () => openUserModal(users.find((u) => u.id === Number(btn.dataset.editUser)));
  });
  el('tab-content').querySelectorAll('[data-revoke-user]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/users/${btn.dataset.revokeUser}/tokens`, { method: 'DELETE' });
        showToast('تم إلغاء جلسات المستخدم');
        await loadAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  });
  el('tab-content').querySelectorAll('[data-del-user]').forEach((btn) => {
    btn.onclick = () => confirmDelete(`/users/${btn.dataset.delUser}`, 'حذف هذا المستخدم؟');
  });
}

function openUserModal(user = null) {
  openModal(
    user ? `تعديل مستخدم #${user.id}` : 'إضافة مستخدم جديد',
    `
      <div class="grid-2">
        <div class="form-group"><label>الاسم</label><input name="name" required value="${esc(user?.name || '')}" /></div>
        <div class="form-group"><label>البريد الإلكتروني</label><input name="email" type="email" required value="${esc(user?.email || '')}" /></div>
      </div>
      <div class="grid-2">
        <div class="form-group"><label>الهاتف</label><input name="phone" value="${esc(user?.phone || '')}" /></div>
        <div class="form-group"><label>Visa</label><input name="visa" value="${esc(user?.visa || '')}" placeholder="4242123412341234" /></div>
      </div>
      <div class="form-group"><label>العنوان</label><input name="address" value="${esc(user?.address || '')}" /></div>
      <div class="form-group"><label>${user ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور'}</label><input name="password" type="password" ${user ? '' : 'required'} minlength="6" /></div>
      ${imageFieldHtml(user?.image)}
    `,
    async (fd) => {
      const payload = Object.fromEntries(fd.entries());
      if (user && !payload.password) delete payload.password;
      await api(user ? `/users/${user.id}` : '/users', {
        method: user ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast(user ? 'تم تحديث المستخدم' : 'تمت إضافة المستخدم');
    }
  );
}

function renderBackup() {
  el('page-title').textContent = 'النسخ الاحتياطي والنظام';
  el('topbar-actions').innerHTML = '';
  el('tab-content').innerHTML = `
    <div class="panel">
      <div class="panel-header"><h3>تصدير واستيراد قاعدة البيانات (db.json)</h3></div>
      <p class="muted" style="margin-bottom: 14px;">مفيد جداً على Railway لحفظ نسخة احتياطية قبل أي إعادة نشر (Redeploy) أو استعادتها لاحقاً.</p>
      <div class="actions-cell">
        <button class="btn btn-primary" id="export-btn">تنزيل نسخة احتياطية JSON</button>
        <label class="btn btn-secondary" style="cursor:pointer;">
          استيراد ملف JSON
          <input id="import-input" type="file" accept="application/json" class="hidden" />
        </label>
        <button class="btn btn-danger" id="reset-db-btn">إعادة ضبط البيانات التجريبية</button>
      </div>
    </div>
  `;

  el('export-btn').onclick = async () => {
    try {
      const res = await fetch('/api/admin/export', {
        headers: { Authorization: `Bearer ${state.token}` },
      });
      if (!res.ok) throw new Error('فشل التصدير');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'foody_db_backup.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  el('import-input').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await api('/import', { method: 'POST', body: text });
      showToast('تم استيراد النسخة بنجاح');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  el('reset-db-btn').onclick = async () => {
    if (!confirm('سيتم مسح التعديلات وإرجاع البيانات الافتراضية. هل أنت متأكد؟')) return;
    try {
      await api('/reset', { method: 'POST' });
      showToast('تمت إعادة ضبط قاعدة البيانات');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function confirmDelete(path, message) {
  if (!confirm(message)) return;
  try {
    await api(path, { method: 'DELETE' });
    showToast('تم الحذف بنجاح');
    await loadAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderCurrentTab() {
  if (!state.data || !state.stats) return;
  const renderers = {
    overview: renderOverview,
    products: renderProducts,
    categories: renderCategories,
    options: renderOptions,
    orders: renderOrders,
    users: renderUsers,
    backup: renderBackup,
  };
  (renderers[state.activeTab] || renderOverview)();
}

// Event wiring
el('login-form').onsubmit = async (e) => {
  e.preventDefault();
  el('login-error').classList.add('hidden');
  try {
    const res = await api('/login', {
      method: 'POST',
      body: JSON.stringify({
        username: el('login-username').value.trim(),
        password: el('login-password').value,
      }),
    });
    setLoggedIn(res.data.token);
    await loadAll();
  } catch (err) {
    el('login-error').textContent = err.message;
    el('login-error').classList.remove('hidden');
  }
};

el('nav-list').querySelectorAll('.nav-item').forEach((btn) => {
  btn.onclick = () => {
    el('nav-list').querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeTab = btn.dataset.tab;
    renderCurrentTab();
  };
});

el('refresh-btn').onclick = () => loadAll().then(() => showToast('تم التحديث')).catch((e) => showToast(e.message, 'error'));
el('logout-btn').onclick = () => logout(false);
el('modal-close').onclick = closeModal;

if (state.token) {
  setLoggedIn(state.token);
  loadAll().catch(() => {});
}
