/**
 * app.js — Controlador principal de CotizaPro.
 */
(function () {
  const state = {
    inventory: AppStorage.getInventory(),
    quotes: AppStorage.getQuotes(),
    templates: AppStorage.getTemplates(),
    settings: AppStorage.getSettings(),
    currentQuote: null,
    selectedTemplateId: null
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, type = "info") {
    const container = $("#toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function money(val) {
    const cur = state.settings.currency || "$";
    return `${cur}${Number(val || 0).toFixed(2)}`;
  }

  function createEmptyQuote() {
    const now = new Date();
    const validDays = 15;
    const validDate = new Date(now.getTime() + validDays * 86400000);
    return {
      id: `q_${Date.now()}`,
      folio: AppStorage.peekNextFolio(),
      createdAt: now.toISOString(),
      dateFormatted: now.toLocaleDateString("es-MX"),
      validDays,
      validUntilFormatted: validDate.toLocaleDateString("es-MX"),
      clientName: "",
      clientEmail: "",
      clientPhone: "",
      notes: "",
      status: "Borrador",
      applyTax: true,
      taxRate: Number(state.settings.taxRate ?? 16),
      stockDeducted: false,
      items: [],
      subtotal: 0,
      discountTotal: 0,
      taxTotal: 0,
      grandTotal: 0
    };
  }

  function recalculateQuote(q) {
    let subtotal = 0;
    let discountTotal = 0;

    q.items.forEach((item) => {
      const qty = Math.max(0, Number(item.qty) || 0);
      const price = Math.max(0, Number(item.price) || 0);
      const discPct = Math.min(100, Math.max(0, Number(item.discount) || 0));
      const gross = qty * price;
      const discAmount = gross * (discPct / 100);
      item.qty = qty;
      item.price = price;
      item.discount = discPct;
      item.lineTotal = Math.max(0, gross - discAmount);
      subtotal += gross;
      discountTotal += discAmount;
    });

    const net = Math.max(0, subtotal - discountTotal);
    const taxRate = Number(state.settings.taxRate ?? 16);
    q.taxRate = taxRate;
    const taxTotal = q.applyTax ? net * (taxRate / 100) : 0;

    q.subtotal = subtotal;
    q.discountTotal = discountTotal;
    q.taxTotal = taxTotal;
    q.grandTotal = net + taxTotal;
  }

  /* ================== NAVEGACIÓN ================== */
  const TAB_TITLES = {
    quotes: "Nueva Cotización",
    inventory: "Inventario Excel",
    history: "Historial de Cotizaciones",
    "email-templates": "Plantillas de Correo",
    settings: "Bluetooth y Ajustes"
  };

  function switchTab(tabId) {
    const activeNavTab = tabId === "history" ? "inventory" : tabId;
    $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeNavTab));
    $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabId}`));
    $("#page-title").textContent = TAB_TITLES[tabId] || "CotizaPro";
    $(".sidebar").classList.remove("open");
  }

  /* ================== RENDER GLOBAL ================== */
  function refreshHeaderPills() {
    $("#inventory-pill").textContent = `${state.inventory.length} productos`;
    $("#company-pill").textContent = state.settings.companyName || "Mi Empresa";
    $("#history-count-badge").textContent = String(state.quotes.length);
    $("#tax-rate-label").textContent = String(state.settings.taxRate ?? 16);
    const catalogSummary = $("#dock-catalog-summary");
    if (catalogSummary) {
      catalogSummary.textContent = `${state.inventory.length} disponibles`;
    }
  }

  function refreshClientDockSummary() {
    const el = $("#dock-client-summary");
    if (!el || !state.currentQuote) return;
    el.textContent = state.currentQuote.clientName || "Sin cliente";
  }

  function setPanelOpen(panelId, shouldOpen) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    panel.hidden = !shouldOpen;
    $$(`[data-toggle-panel="${panelId}"]`).forEach((btn) => {
      btn.classList.toggle("is-open", shouldOpen);
      btn.setAttribute("aria-expanded", String(shouldOpen));
    });
    if (shouldOpen) {
      const firstInput = panel.querySelector("input, textarea, select");
      if (firstInput) setTimeout(() => firstInput.focus(), 30);
    }
  }

  /* ================== COTIZACIONES ================== */
  function syncQuoteFormToState() {
    const q = state.currentQuote;
    q.clientName = $("#client-name").value.trim();
    q.clientEmail = $("#client-email").value.trim();
    q.clientPhone = $("#client-phone").value.trim();
    q.validDays = Math.max(1, Number($("#quote-valid-days").value) || 15);
    const baseDate = new Date(q.createdAt || Date.now());
    q.dateFormatted = baseDate.toLocaleDateString("es-MX");
    q.validUntilFormatted = new Date(baseDate.getTime() + q.validDays * 86400000).toLocaleDateString("es-MX");
    q.notes = $("#quote-notes").value;
    q.status = $("#quote-status-select").value;
    q.applyTax = $("#quote-apply-tax").checked;
    recalculateQuote(q);
    refreshClientDockSummary();
  }

  function renderQuoteFormFields() {
    const q = state.currentQuote;
    $("#quote-folio-display").textContent = q.folio;
    $("#client-name").value = q.clientName;
    $("#client-email").value = q.clientEmail;
    $("#client-phone").value = q.clientPhone;
    $("#quote-valid-days").value = q.validDays;
    $("#quote-notes").value = q.notes;
    $("#quote-status-select").value = q.status;
    $("#quote-apply-tax").checked = q.applyTax;
    refreshClientDockSummary();
  }

  function renderQuickProducts() {
    const term = ($("#quote-product-search").value || "").trim().toLowerCase();
    const list = $("#quick-products-list");
    const filtered = state.inventory.filter((p) => {
      if (!term) return true;
      return (
        p.sku.toLowerCase().includes(term) ||
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term)
      );
    });

    if (!filtered.length) {
      list.innerHTML = `<div class="muted">No se encontraron productos en el inventario.</div>`;
      return;
    }

    list.innerHTML = filtered
      .slice(0, 30)
      .map((p) => {
        const stockClass = p.stock <= 0 ? "stock-out" : p.stock <= 5 ? "stock-low" : "stock-ok";
        return `
          <button type="button" class="quick-product-item" data-add-prod="${escapeHtml(p.id)}">
            <div class="qp-top">
              <span>${escapeHtml(p.sku)}</span>
              <span>${escapeHtml(p.category)}</span>
            </div>
            <div class="qp-name">${escapeHtml(p.name)}</div>
            <div class="qp-bottom">
              <span class="qp-price">${money(p.price)} / ${escapeHtml(p.unit)}</span>
              <span class="stock-badge ${stockClass}">Stock: ${p.stock}</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function renderQuoteItemsAndTotals() {
    const q = state.currentQuote;
    recalculateQuote(q);
    const tbody = $("#quote-items-tbody");
    $("#quote-items-count").textContent = `${q.items.length} ítem(s)`;

    if (!q.items.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="6">Agrega productos desde el inventario o usa "+ Ítem manual".</td></tr>`;
    } else {
      tbody.innerHTML = q.items
        .map((item, idx) => `
          <tr data-item-idx="${idx}">
            <td>
              <input type="text" class="table-input-wide js-item-name" value="${escapeHtml(item.name)}" />
            </td>
            <td class="num">
              <input type="number" class="table-input js-item-price" min="0" step="0.01" value="${item.price}" />
            </td>
            <td class="num">
              <input type="number" class="table-input js-item-qty" min="1" step="1" value="${item.qty}" />
            </td>
            <td class="num">
              <input type="number" class="table-input js-item-disc" min="0" max="100" step="0.5" value="${item.discount}" />
            </td>
            <td class="num"><strong>${money(item.lineTotal)}</strong></td>
            <td>
              <button type="button" class="btn btn-ghost btn-sm js-remove-item" title="Quitar">✕</button>
            </td>
          </tr>
        `)
        .join("");
    }

    $("#quote-subtotal").textContent = money(q.subtotal);
    $("#quote-discount-total").textContent = `-${money(q.discountTotal)}`;
    $("#quote-tax-total").textContent = money(q.taxTotal);
    $("#quote-tax-row").style.display = q.applyTax ? "flex" : "none";
    $("#quote-grand-total").textContent = money(q.grandTotal);

    $("#ticket-ascii-preview").textContent = BluetoothPrinter.buildTicketText(q, state.settings);
  }

  function addInventoryProductToQuote(productId) {
    const prod = state.inventory.find((p) => p.id === productId);
    if (!prod) return;
    if (prod.stock <= 0) {
      showToast(`Aviso: "${prod.name}" tiene stock en 0.`, "warning");
    }

    const existing = state.currentQuote.items.find((i) => i.productId === prod.id);
    if (existing) {
      existing.qty += 1;
    } else {
      state.currentQuote.items.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        unit: prod.unit || "pza",
        price: Number(prod.price),
        qty: 1,
        discount: 0,
        lineTotal: Number(prod.price)
      });
    }
    renderQuoteItemsAndTotals();
  }

  function addCustomItemToQuote() {
    state.currentQuote.items.push({
      productId: null,
      sku: "MANUAL",
      name: "Concepto personalizado",
      unit: "pza",
      price: 0,
      qty: 1,
      discount: 0,
      lineTotal: 0
    });
    renderQuoteItemsAndTotals();
  }

  function saveCurrentQuote() {
    syncQuoteFormToState();
    const q = state.currentQuote;

    if (!q.clientName) {
      setPanelOpen("panel-client", true);
      showToast("Ingresa el nombre del cliente antes de guardar.", "warning");
      $("#client-name").focus();
      return false;
    }
    if (!q.items.length) {
      showToast("Agrega al menos un producto a la cotización.", "warning");
      return false;
    }

    const deductRequested = $("#quote-deduct-stock").checked;
    if (deductRequested && !q.stockDeducted) {
      let deductedCount = 0;
      q.items.forEach((item) => {
        if (!item.productId) return;
        const inv = state.inventory.find((p) => p.id === item.productId);
        if (inv) {
          inv.stock = Math.max(0, inv.stock - item.qty);
          deductedCount++;
        }
      });
      if (deductedCount > 0) {
        q.stockDeducted = true;
        AppStorage.saveInventory(state.inventory);
        renderInventoryTable();
        renderQuickProducts();
        showToast("Stock actualizado en el inventario.", "success");
      }
    }

    const snapshot = structuredClone(q);
    const existingIdx = state.quotes.findIndex((x) => x.id === snapshot.id);
    if (existingIdx >= 0) {
      state.quotes[existingIdx] = snapshot;
    } else {
      state.quotes.unshift(snapshot);
      AppStorage.advanceFolioIfMatching(snapshot.folio);
    }

    AppStorage.saveQuotes(state.quotes);
    refreshHeaderPills();
    renderHistoryTable();
    showToast(`Cotización ${snapshot.folio} guardada correctamente.`, "success");
    return true;
  }

  /* ================== IMPRESIÓN OS (CARTA / TICKET) ================== */
  function printViaOS(mode) {
    syncQuoteFormToState();
    const q = state.currentQuote;
    const s = state.settings;
    const container = $("#printable-area");

    document.body.classList.remove("print-width-80");
    if (mode === "ticket") {
      if (Number(s.printerWidth) >= 48) {
        document.body.classList.add("print-width-80");
      }
      const txt = BluetoothPrinter.buildTicketText(q, s);
      container.innerHTML = `<pre class="print-ticket-os">${escapeHtml(txt)}</pre>`;
    } else {
      const rowsHtml = q.items
        .map(
          (item) => `
          <tr>
            <td>${escapeHtml(item.sku || "-")}</td>
            <td>${escapeHtml(item.name)}</td>
            <td class="num">${item.qty} ${escapeHtml(item.unit || "pza")}</td>
            <td class="num">${money(item.price)}</td>
            <td class="num">${item.discount}%</td>
            <td class="num">${money(item.lineTotal)}</td>
          </tr>`
        )
        .join("");

      container.innerHTML = `
        <div class="print-a4">
          <div class="print-a4-header">
            <div>
              <h1 style="margin:0 0 4px;">${escapeHtml(s.companyName)}</h1>
              <div>${escapeHtml(s.companyAddress)}</div>
              <div>Tel: ${escapeHtml(s.companyPhone)} | ${escapeHtml(s.companyEmail)}</div>
              ${s.companyRfc ? `<div>RFC/ID: ${escapeHtml(s.companyRfc)}</div>` : ""}
            </div>
            <div style="text-align:right;">
              <h2 style="margin:0 0 4px;">COTIZACIÓN</h2>
              <div><strong>Folio:</strong> ${escapeHtml(q.folio)}</div>
              <div><strong>Fecha:</strong> ${escapeHtml(q.dateFormatted)}</div>
              <div><strong>Válida hasta:</strong> ${escapeHtml(q.validUntilFormatted)}</div>
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <strong>Cliente:</strong> ${escapeHtml(q.clientName || "Público en general")}<br/>
            ${q.clientEmail ? `<strong>Correo:</strong> ${escapeHtml(q.clientEmail)} ` : ""}
            ${q.clientPhone ? `<strong>Tel:</strong> ${escapeHtml(q.clientPhone)}` : ""}
          </div>

          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Descripción</th>
                <th class="num">Cantidad</th>
                <th class="num">Precio Unit.</th>
                <th class="num">Desc.</th>
                <th class="num">Importe</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="6">Sin artículos</td></tr>'}
            </tbody>
          </table>

          <div class="print-a4-totals">
            <div><span>Subtotal:</span><span>${money(q.subtotal)}</span></div>
            ${q.discountTotal > 0 ? `<div><span>Descuento:</span><span>-${money(q.discountTotal)}</span></div>` : ""}
            ${q.applyTax ? `<div><span>Impuesto (${q.taxRate}%):</span><span>${money(q.taxTotal)}</span></div>` : ""}
            <div class="grand"><span>TOTAL:</span><span>${money(q.grandTotal)}</span></div>
          </div>

          ${q.notes ? `<div style="margin-top:18px;font-size:12px;"><strong>Notas y condiciones:</strong><br/>${escapeHtml(q.notes).replace(/\n/g, "<br/>")}</div>` : ""}
        </div>
      `;
    }

    window.print();
  }

  /* ================== INVENTARIO EXCEL ================== */
  function renderCategoryFilter() {
    const select = $("#inventory-category-filter");
    const currentVal = select.value;
    const cats = [...new Set(state.inventory.map((p) => p.category || "General"))].sort();
    select.innerHTML = `<option value="">Todas las categorías</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    select.value = currentVal;
  }

  function renderInventoryTable() {
    renderCategoryFilter();
    const term = ($("#inventory-search").value || "").trim().toLowerCase();
    const cat = $("#inventory-category-filter").value;

    const filtered = state.inventory.filter((p) => {
      const matchCat = !cat || p.category === cat;
      const matchTerm =
        !term ||
        p.sku.toLowerCase().includes(term) ||
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term);
      return matchCat && matchTerm;
    });

    $("#inventory-summary-text").textContent = `${filtered.length} de ${state.inventory.length} productos`;
    const tbody = $("#inventory-tbody");

    if (!filtered.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="7">No hay productos que coincidan con el filtro.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((p) => {
        const stockClass = p.stock <= 0 ? "stock-out" : p.stock <= 5 ? "stock-low" : "stock-ok";
        return `
          <tr>
            <td><code>${escapeHtml(p.sku)}</code></td>
            <td><strong>${escapeHtml(p.name)}</strong></td>
            <td>${escapeHtml(p.category)}</td>
            <td>${escapeHtml(p.unit)}</td>
            <td class="num">${money(p.price)}</td>
            <td class="num"><span class="stock-badge ${stockClass}">${p.stock}</span></td>
            <td>
              <button type="button" class="btn btn-ghost btn-sm js-edit-prod" data-id="${escapeHtml(p.id)}">Editar</button>
              <button type="button" class="btn btn-ghost btn-sm js-del-prod" data-id="${escapeHtml(p.id)}">Eliminar</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function openProductModal(prodId = null) {
    const prod = prodId ? state.inventory.find((p) => p.id === prodId) : null;
    $("#product-modal-title").textContent = prod ? "Editar Producto" : "Nuevo Producto";
    $("#prod-id").value = prod?.id || "";
    $("#prod-sku").value = prod?.sku || "";
    $("#prod-name").value = prod?.name || "";
    $("#prod-category").value = prod?.category || "General";
    $("#prod-unit").value = prod?.unit || "pza";
    $("#prod-price").value = prod ? prod.price : "";
    $("#prod-stock").value = prod ? prod.stock : 0;
    $("#product-modal").hidden = false;
  }

  /* ================== HISTORIAL ================== */
  function renderHistoryTable() {
    const term = ($("#history-search").value || "").trim().toLowerCase();
    const tbody = $("#history-tbody");

    const filtered = state.quotes.filter((q) => {
      if (!term) return true;
      return q.folio.toLowerCase().includes(term) || q.clientName.toLowerCase().includes(term);
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Aún no hay cotizaciones guardadas.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((q) => `
        <tr>
          <td><strong>${escapeHtml(q.folio)}</strong></td>
          <td>${escapeHtml(q.dateFormatted)}</td>
          <td>${escapeHtml(q.clientName)}</td>
          <td><span class="status-pill status-${escapeHtml(q.status)}">${escapeHtml(q.status)}</span></td>
          <td class="num">${q.items.length}</td>
          <td class="num"><strong>${money(q.grandTotal)}</strong></td>
          <td>
            <button type="button" class="btn btn-ghost btn-sm js-load-quote" data-id="${escapeHtml(q.id)}">Abrir</button>
            <button type="button" class="btn btn-ghost btn-sm js-email-quote" data-id="${escapeHtml(q.id)}">Correo</button>
            <button type="button" class="btn btn-ghost btn-sm js-del-quote" data-id="${escapeHtml(q.id)}">Eliminar</button>
          </td>
        </tr>
      `)
      .join("");
  }

  /* ================== PLANTILLAS Y MODAL DE CORREO ================== */
  function renderTemplatesList() {
    const container = $("#email-template-list");
    if (!state.templates.length) {
      container.innerHTML = `<div class="muted">No hay plantillas. Crea una nueva.</div>`;
      return;
    }
    if (!state.selectedTemplateId || !state.templates.some((t) => t.id === state.selectedTemplateId)) {
      state.selectedTemplateId = state.templates[0].id;
    }

    container.innerHTML = state.templates
      .map((t) => `
        <button type="button" class="template-item ${t.id === state.selectedTemplateId ? "active" : ""}" data-tpl-id="${escapeHtml(t.id)}">
          <div class="template-item-title">${escapeHtml(t.name)}</div>
          <div class="template-item-sub">${escapeHtml(t.subject)}</div>
        </button>
      `)
      .join("");

    loadTemplateIntoEditor(state.selectedTemplateId);
  }

  function loadTemplateIntoEditor(id) {
    const tpl = state.templates.find((t) => t.id === id);
    if (!tpl) return;
    $("#tpl-id").value = tpl.id;
    $("#tpl-name").value = tpl.name;
    $("#tpl-subject").value = tpl.subject;
    $("#tpl-body").value = tpl.body;
  }

  function openEmailComposer(quoteObj) {
    syncQuoteFormToState();
    const targetQuote = quoteObj || state.currentQuote;
    const picker = $("#email-template-picker");
    picker.innerHTML = state.templates
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
      .join("");

    const firstTpl = state.templates[0] || { subject: "Cotización {{folio}}", body: "{{detalle_items}}" };
    const rendered = EmailManager.renderTemplate(firstTpl, targetQuote, state.settings);

    $("#email-to").value = targetQuote.clientEmail || "";
    $("#email-subject").value = rendered.subject;
    $("#email-body").value = rendered.body;
    $("#email-modal").dataset.quoteId = targetQuote.id;
    $("#email-modal").hidden = false;

    picker.onchange = () => {
      const chosen = state.templates.find((t) => t.id === picker.value);
      if (!chosen) return;
      const r = EmailManager.renderTemplate(chosen, targetQuote, state.settings);
      $("#email-subject").value = r.subject;
      $("#email-body").value = r.body;
    };
  }

  /* ================== AJUSTES Y BLUETOOTH ================== */
  function loadSettingsToForm() {
    const s = state.settings;
    $("#cfg-company-name").value = s.companyName;
    $("#cfg-company-rfc").value = s.companyRfc;
    $("#cfg-company-phone").value = s.companyPhone;
    $("#cfg-company-email").value = s.companyEmail;
    $("#cfg-company-address").value = s.companyAddress;
    $("#cfg-currency").value = s.currency;
    $("#cfg-tax-rate").value = s.taxRate;
    $("#cfg-printer-width").value = String(s.printerWidth || 32);
    $("#cfg-printer-cut").value = String(s.printerCut !== false);
    $("#cfg-bt-service").value = s.btServiceUuid || "";
    $("#cfg-bt-char").value = s.btCharUuid || "";
    $("#cfg-emailjs-service").value = s.emailjsServiceId || "";
    $("#cfg-emailjs-template").value = s.emailjsTemplateId || "";
    $("#cfg-emailjs-public").value = s.emailjsPublicKey || "";

    const badge = $("#bt-compat-badge");
    if (BluetoothPrinter.isSupported()) {
      badge.textContent = "Web Bluetooth disponible";
    } else {
      badge.textContent = "Requiere Chrome/Edge en localhost o HTTPS";
    }
  }

  function bindBluetoothEvents() {
    BluetoothPrinter.setStatusCallback(({ connected, deviceName, message }) => {
      const dot = $("#bt-status-dot");
      dot.className = `dot ${connected ? "dot-online" : "dot-offline"}`;
      $("#bt-status-text").textContent = connected ? `Conectada: ${deviceName}` : "Impresora desconectada";
      $("#bt-log-box").textContent = `Estado: ${message}`;
    });

    const handleConnect = async () => {
      try {
        const name = await BluetoothPrinter.connect(state.settings);
        showToast(`Impresora conectada: ${name}`, "success");
      } catch (err) {
        showToast(err.message, "error");
        $("#bt-log-box").textContent = `Error: ${err.message}`;
      }
    };

    $("#btn-bt-connect").addEventListener("click", handleConnect);
    $("#btn-bt-disconnect").addEventListener("click", () => BluetoothPrinter.disconnect());
    $("#btn-bt-test").addEventListener("click", async () => {
      try {
        await BluetoothPrinter.printTest(state.settings);
        showToast("Ticket de prueba enviado a la impresora Bluetooth.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  /* ================== EVENTOS ================== */
  function bindEvents() {
    // Navegación
    $$(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    $("#mobile-menu-btn").addEventListener("click", () => {
      $(".sidebar").classList.toggle("open");
    });

    // Cerrar modales
    $$("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.closeModal).hidden = true;
      });
    });

    // Botones minimizados (mostrar / ocultar paneles)
    $$("[data-toggle-panel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panelId = btn.dataset.togglePanel;
        const panel = document.getElementById(panelId);
        if (!panel) return;
        setPanelOpen(panelId, panel.hidden);
      });
    });

    $$("[data-close-panel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setPanelOpen(btn.dataset.closePanel, false);
      });
    });

    // Cotización: inputs de cabecera
    ["#client-name", "#client-email", "#client-phone", "#quote-valid-days", "#quote-notes", "#quote-status-select", "#quote-apply-tax"].forEach((sel) => {
      $(sel).addEventListener("input", () => {
        syncQuoteFormToState();
        renderQuoteItemsAndTotals();
      });
      $(sel).addEventListener("change", () => {
        syncQuoteFormToState();
        renderQuoteItemsAndTotals();
      });
    });

    $("#quote-product-search").addEventListener("input", renderQuickProducts);
    $("#quick-products-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-add-prod]");
      if (btn) addInventoryProductToQuote(btn.dataset.addProd);
    });

    $("#btn-add-custom-item").addEventListener("click", addCustomItemToQuote);
    $("#btn-new-quote").addEventListener("click", () => {
      state.currentQuote = createEmptyQuote();
      renderQuoteFormFields();
      renderQuoteItemsAndTotals();
      showToast("Formulario listo para nueva cotización.", "info");
    });

    $("#quote-items-tbody").addEventListener("input", (e) => {
      const row = e.target.closest("tr[data-item-idx]");
      if (!row) return;
      const idx = Number(row.dataset.itemIdx);
      const item = state.currentQuote.items[idx];
      if (!item) return;

      if (e.target.classList.contains("js-item-name")) item.name = e.target.value;
      if (e.target.classList.contains("js-item-price")) item.price = Number(e.target.value) || 0;
      if (e.target.classList.contains("js-item-qty")) item.qty = Number(e.target.value) || 0;
      if (e.target.classList.contains("js-item-disc")) item.discount = Number(e.target.value) || 0;

      recalculateQuote(state.currentQuote);
      row.querySelector("td:nth-child(5) strong").textContent = money(item.lineTotal);
      $("#quote-subtotal").textContent = money(state.currentQuote.subtotal);
      $("#quote-discount-total").textContent = `-${money(state.currentQuote.discountTotal)}`;
      $("#quote-tax-total").textContent = money(state.currentQuote.taxTotal);
      $("#quote-grand-total").textContent = money(state.currentQuote.grandTotal);
      $("#ticket-ascii-preview").textContent = BluetoothPrinter.buildTicketText(state.currentQuote, state.settings);
    });

    $("#quote-items-tbody").addEventListener("click", (e) => {
      const btn = e.target.closest(".js-remove-item");
      if (!btn) return;
      const idx = Number(btn.closest("tr").dataset.itemIdx);
      state.currentQuote.items.splice(idx, 1);
      renderQuoteItemsAndTotals();
    });

    $("#btn-save-quote").addEventListener("click", saveCurrentQuote);
    $("#btn-open-email-modal").addEventListener("click", () => openEmailComposer(state.currentQuote));
    $("#btn-print-a4").addEventListener("click", () => printViaOS("a4"));
    $("#btn-print-ticket-os").addEventListener("click", () => printViaOS("ticket"));
    $("#btn-print-bt").addEventListener("click", async () => {
      try {
        syncQuoteFormToState();
        await BluetoothPrinter.printQuote(state.currentQuote, state.settings);
        showToast("Cotización impresa en impresora Bluetooth.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Inventario Excel
    // Desplegable "Acciones" en Inventario
    const invDropdown = $("#inventory-actions-dropdown");
    const invActionsBtn = $("#btn-inventory-actions");
    const invActionsMenu = $("#inventory-actions-menu");

    const setInvMenuOpen = (open) => {
      if (!invActionsMenu || !invActionsBtn) return;
      invActionsMenu.hidden = !open;
      invActionsBtn.classList.toggle("is-open", open);
      invActionsBtn.setAttribute("aria-expanded", String(open));
    };

    invActionsBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      setInvMenuOpen(invActionsMenu.hidden);
    });

    document.addEventListener("click", (e) => {
      if (invDropdown && !invDropdown.contains(e.target)) {
        setInvMenuOpen(false);
      }
    });

    $("#excel-file-input").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setInvMenuOpen(false);
      try {
        const imported = await ExcelInventory.importFile(file);
        if (!imported.length) {
          showToast("El archivo no contiene filas válidas (verifica columnas Codigo, Producto, Precio, Stock).", "warning");
          return;
        }
        state.inventory = imported;
        AppStorage.saveInventory(state.inventory);
        refreshHeaderPills();
        renderInventoryTable();
        renderQuickProducts();
        showToast(`Se importaron ${imported.length} productos desde "${file.name}".`, "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        e.target.value = "";
      }
    });

    $("#btn-export-excel").addEventListener("click", () => {
      setInvMenuOpen(false);
      const fmt = ExcelInventory.exportInventory(state.inventory);
      showToast(`Inventario exportado en formato .${fmt}.`, "success");
    });

    $("#btn-add-product").addEventListener("click", () => openProductModal(null));
    $("#btn-open-history")?.addEventListener("click", () => switchTab("history"));
    $("#btn-back-to-inventory")?.addEventListener("click", () => switchTab("inventory"));
    $("#inventory-search").addEventListener("input", renderInventoryTable);
    $("#inventory-category-filter").addEventListener("change", renderInventoryTable);

    $("#inventory-tbody").addEventListener("click", (e) => {
      const editBtn = e.target.closest(".js-edit-prod");
      const delBtn = e.target.closest(".js-del-prod");
      if (editBtn) openProductModal(editBtn.dataset.id);
      if (delBtn) {
        const id = delBtn.dataset.id;
        state.inventory = state.inventory.filter((p) => p.id !== id);
        AppStorage.saveInventory(state.inventory);
        refreshHeaderPills();
        renderInventoryTable();
        renderQuickProducts();
        showToast("Producto eliminado del inventario.", "info");
      }
    });

    $("#product-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#prod-id").value;
      const item = {
        id: id || `p_${Date.now()}`,
        sku: $("#prod-sku").value.trim(),
        name: $("#prod-name").value.trim(),
        category: $("#prod-category").value.trim() || "General",
        unit: $("#prod-unit").value.trim() || "pza",
        price: Math.max(0, Number($("#prod-price").value) || 0),
        stock: Math.max(0, Math.round(Number($("#prod-stock").value) || 0))
      };

      const idx = state.inventory.findIndex((p) => p.id === item.id);
      if (idx >= 0) state.inventory[idx] = item;
      else state.inventory.unshift(item);

      AppStorage.saveInventory(state.inventory);
      $("#product-modal").hidden = true;
      refreshHeaderPills();
      renderInventoryTable();
      renderQuickProducts();
      showToast("Producto guardado en inventario.", "success");
    });

    // Historial
    $("#history-search").addEventListener("input", renderHistoryTable);
    $("#history-tbody").addEventListener("click", (e) => {
      const loadBtn = e.target.closest(".js-load-quote");
      const emailBtn = e.target.closest(".js-email-quote");
      const delBtn = e.target.closest(".js-del-quote");

      if (loadBtn) {
        const found = state.quotes.find((q) => q.id === loadBtn.dataset.id);
        if (found) {
          state.currentQuote = structuredClone(found);
          renderQuoteFormFields();
          renderQuoteItemsAndTotals();
          switchTab("quotes");
          showToast(`Cotización ${found.folio} cargada.`, "info");
        }
      }
      if (emailBtn) {
        const found = state.quotes.find((q) => q.id === emailBtn.dataset.id);
        if (found) openEmailComposer(found);
      }
      if (delBtn) {
        const id = delBtn.dataset.id;
        state.quotes = state.quotes.filter((q) => q.id !== id);
        AppStorage.saveQuotes(state.quotes);
        refreshHeaderPills();
        renderHistoryTable();
        showToast("Cotización eliminada del historial.", "info");
      }
    });

    // Plantillas de correo
    $("#email-template-list").addEventListener("click", (e) => {
      const item = e.target.closest("[data-tpl-id]");
      if (!item) return;
      state.selectedTemplateId = item.dataset.tplId;
      renderTemplatesList();
    });

    $("#btn-new-template").addEventListener("click", () => {
      const newTpl = {
        id: `tpl_${Date.now()}`,
        name: "Nueva Plantilla",
        subject: "Cotización {{folio}} - {{empresa}}",
        body: "Hola {{cliente}},\n\nAdjuntamos la cotización {{folio}} por {{total}}.\n\n{{detalle_items}}\n\nSaludos,\n{{empresa}}"
      };
      state.templates.push(newTpl);
      state.selectedTemplateId = newTpl.id;
      AppStorage.saveTemplates(state.templates);
      renderTemplatesList();
      showToast("Plantilla creada. Edítala y guarda los cambios.", "info");
    });

    $("#btn-delete-template").addEventListener("click", () => {
      if (state.templates.length <= 1) {
        showToast("Debe existir al menos una plantilla.", "warning");
        return;
      }
      const id = $("#tpl-id").value;
      state.templates = state.templates.filter((t) => t.id !== id);
      state.selectedTemplateId = state.templates[0].id;
      AppStorage.saveTemplates(state.templates);
      renderTemplatesList();
      showToast("Plantilla eliminada.", "info");
    });

    $("#tpl-var-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-var]");
      if (!chip) return;
      const textarea = $("#tpl-body");
      const token = chip.dataset.var;
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      textarea.value = textarea.value.slice(0, start) + token + textarea.value.slice(end);
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    });

    $("#template-editor-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#tpl-id").value;
      const idx = state.templates.findIndex((t) => t.id === id);
      if (idx < 0) return;
      state.templates[idx] = {
        id,
        name: $("#tpl-name").value.trim(),
        subject: $("#tpl-subject").value.trim(),
        body: $("#tpl-body").value
      };
      AppStorage.saveTemplates(state.templates);
      renderTemplatesList();
      showToast("Plantilla de correo guardada.", "success");
    });

    // Modal de envío de correo
    $("#btn-copy-email").addEventListener("click", async () => {
      const text = `Asunto: ${$("#email-subject").value}\n\n${$("#email-body").value}`;
      await navigator.clipboard.writeText(text);
      showToast("Correo copiado al portapapeles.", "success");
    });

    $("#btn-send-mailto").addEventListener("click", () => {
      EmailManager.openMailto($("#email-to").value.trim(), $("#email-subject").value, $("#email-body").value);
    });

    $("#btn-send-gmail").addEventListener("click", () => {
      EmailManager.openGmailCompose($("#email-to").value.trim(), $("#email-subject").value, $("#email-body").value);
    });

    $("#btn-send-emailjs").addEventListener("click", async () => {
      const to = $("#email-to").value.trim();
      if (!to) {
        showToast("Ingresa el correo del destinatario.", "warning");
        return;
      }
      try {
        const modalQuoteId = $("#email-modal").dataset.quoteId;
        const targetQuote =
          state.quotes.find((q) => q.id === modalQuoteId) || state.currentQuote;
        await EmailManager.sendViaEmailJS({
          to,
          subject: $("#email-subject").value,
          body: $("#email-body").value,
          settings: state.settings,
          quote: targetQuote
        });
        showToast(`Correo enviado directamente a ${to}.`, "success");
        $("#email-modal").hidden = true;
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Ajustes
    $("#settings-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.settings = {
        ...state.settings,
        companyName: $("#cfg-company-name").value.trim(),
        companyRfc: $("#cfg-company-rfc").value.trim(),
        companyPhone: $("#cfg-company-phone").value.trim(),
        companyEmail: $("#cfg-company-email").value.trim(),
        companyAddress: $("#cfg-company-address").value.trim(),
        currency: $("#cfg-currency").value.trim() || "$",
        taxRate: Math.max(0, Number($("#cfg-tax-rate").value) || 0),
        printerWidth: Number($("#cfg-printer-width").value) || 32,
        printerCut: $("#cfg-printer-cut").value === "true",
        btServiceUuid: $("#cfg-bt-service").value.trim(),
        btCharUuid: $("#cfg-bt-char").value.trim(),
        emailjsServiceId: $("#cfg-emailjs-service").value.trim(),
        emailjsTemplateId: $("#cfg-emailjs-template").value.trim(),
        emailjsPublicKey: $("#cfg-emailjs-public").value.trim()
      };
      AppStorage.saveSettings(state.settings);
      refreshHeaderPills();
      renderQuoteItemsAndTotals();
      renderInventoryTable();
      renderQuickProducts();
      showToast("Ajustes guardados.", "success");
    });

    $("#btn-reset-demo").addEventListener("click", () => {
      if (!confirm("¿Restaurar inventario, plantillas y ajustes de demostración?")) return;
      AppStorage.resetDemoData();
      state.inventory = AppStorage.getInventory();
      state.quotes = AppStorage.getQuotes();
      state.templates = AppStorage.getTemplates();
      state.settings = AppStorage.getSettings();
      state.currentQuote = createEmptyQuote();
      initUI();
      showToast("Datos de demostración restaurados.", "info");
    });
  }

  function initUI() {
    if (!state.currentQuote) {
      state.currentQuote = createEmptyQuote();
    }
    refreshHeaderPills();
    renderQuoteFormFields();
    renderQuickProducts();
    renderQuoteItemsAndTotals();
    renderInventoryTable();
    renderHistoryTable();
    renderTemplatesList();
    loadSettingsToForm();
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindBluetoothEvents();
    bindEvents();
    initUI();
  });
})();
