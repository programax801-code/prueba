/**
 * storage.js — Persistencia en localStorage y datos iniciales de CotizaPro.
 */
(function (global) {
  const KEYS = {
    INVENTORY: "cotizapro_inventory_v1",
    QUOTES: "cotizapro_quotes_v1",
    TEMPLATES: "cotizapro_email_templates_v1",
    SETTINGS: "cotizapro_settings_v1",
    FOLIO_SEQ: "cotizapro_folio_seq_v1"
  };

  const DEFAULT_SETTINGS = {
    companyName: "Mi Empresa Comercial",
    companyRfc: "XAXX010101000",
    companyPhone: "+52 55 1234 5678",
    companyEmail: "ventas@miempresa.com",
    companyAddress: "Av. Reforma 120, Col. Centro",
    currency: "$",
    taxRate: 16,
    printerWidth: 32,
    printerCut: true,
    btServiceUuid: "",
    btCharUuid: "",
    emailjsServiceId: "",
    emailjsTemplateId: "",
    emailjsPublicKey: ""
  };

  const DEFAULT_INVENTORY = [
    { id: "p1", sku: "IMP-58", name: "Impresora Térmica Bluetooth 58mm", category: "Hardware", unit: "pza", price: 890, stock: 12 },
    { id: "p2", sku: "ROL-58", name: "Rollo Papel Térmico 58mm (Paq. 10)", category: "Consumibles", unit: "paq", price: 145, stock: 35 },
    { id: "p3", sku: "LEC-QR", name: "Lector de Códigos USB/Inalámbrico", category: "Hardware", unit: "pza", price: 650, stock: 8 },
    { id: "p4", sku: "CAJ-DIN", name: "Cajón de Dinero Metálico 5 Billetes", category: "Hardware", unit: "pza", price: 1250, stock: 4 },
    { id: "p5", sku: "SOP-TAB", name: "Soporte Ajustable para Tablet/POS", category: "Accesorios", unit: "pza", price: 380, stock: 19 },
    { id: "p6", sku: "SER-INS", name: "Servicio de Instalación y Capacitación", category: "Servicios", unit: "srv", price: 500, stock: 999 }
  ];

  const DEFAULT_TEMPLATES = [
    {
      id: "tpl-formal",
      name: "Cotización Formal",
      subject: "Cotización {{folio}} - {{empresa}}",
      body:
`Estimado(a) {{cliente}},

Por medio de la presente le enviamos la cotización {{folio}} con fecha {{fecha}}, válida hasta el {{validez}}.

Resumen de partidas:
{{detalle_items}}

Subtotal: {{subtotal}}
Impuesto: {{impuesto}}
Total: {{total}}

Notas y condiciones:
{{notas}}

Quedamos a su disposición para cualquier duda o confirmación.

Atentamente,
{{empresa}}`
    },
    {
      id: "tpl-rapida",
      name: "Envío Rápido / WhatsApp-Correo",
      subject: "Tu cotización {{folio}} por {{total}}",
      body:
`Hola {{cliente}},

Te comparto el detalle de tu cotización ({{folio}}):

{{detalle_items}}

Total a pagar: {{total}}
Vigencia: {{validez}}

Avísame si deseas confirmar el pedido.
Saludos, {{empresa}}.`
    },
    {
      id: "tpl-seguimiento",
      name: "Seguimiento de Cotización",
      subject: "Seguimiento a cotización {{folio}} - {{empresa}}",
      body:
`Hola {{cliente}},

Damos seguimiento a la cotización {{folio}} por un total de {{total}}, enviada el {{fecha}}.

¿Tienes alguna duda sobre los productos o tiempos de entrega? Con gusto podemos ajustar cantidades o condiciones antes del {{validez}}.

Saludos cordiales,
{{empresa}}`
    }
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return structuredClone(fallback);
      return JSON.parse(raw);
    } catch {
      return structuredClone(fallback);
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getInventory() {
    return readJSON(KEYS.INVENTORY, DEFAULT_INVENTORY);
  }

  function saveInventory(items) {
    writeJSON(KEYS.INVENTORY, items);
  }

  function getQuotes() {
    return readJSON(KEYS.QUOTES, []);
  }

  function saveQuotes(quotes) {
    writeJSON(KEYS.QUOTES, quotes);
  }

  function getTemplates() {
    return readJSON(KEYS.TEMPLATES, DEFAULT_TEMPLATES);
  }

  function saveTemplates(templates) {
    writeJSON(KEYS.TEMPLATES, templates);
  }

  function getSettings() {
    const saved = readJSON(KEYS.SETTINGS, DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  function saveSettings(settings) {
    writeJSON(KEYS.SETTINGS, { ...DEFAULT_SETTINGS, ...settings });
  }

  function peekNextFolio() {
    const seq = Number(localStorage.getItem(KEYS.FOLIO_SEQ) || "1");
    return `COT-${String(seq).padStart(4, "0")}`;
  }

  function advanceFolioIfMatching(folio) {
    const expected = peekNextFolio();
    if (folio === expected) {
      const seq = Number(localStorage.getItem(KEYS.FOLIO_SEQ) || "1");
      localStorage.setItem(KEYS.FOLIO_SEQ, String(seq + 1));
    }
  }

  function resetDemoData() {
    saveInventory(DEFAULT_INVENTORY);
    saveTemplates(DEFAULT_TEMPLATES);
    saveSettings(DEFAULT_SETTINGS);
    saveQuotes([]);
    localStorage.setItem(KEYS.FOLIO_SEQ, "1");
  }

  global.AppStorage = {
    getInventory,
    saveInventory,
    getQuotes,
    saveQuotes,
    getTemplates,
    saveTemplates,
    getSettings,
    saveSettings,
    peekNextFolio,
    advanceFolioIfMatching,
    resetDemoData
  };
})(window);
