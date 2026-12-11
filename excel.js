/**
 * excel.js — Importación y exportación de inventario en Excel (.xlsx, .xls, .csv)
 * Usa SheetJS (XLSX) cuando está disponible e incluye respaldo CSV nativo sin dependencias.
 */
(function (global) {
  function normalizeHeader(header) {
    return String(header || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function pickField(row, aliases, fallback = "") {
    const keys = Object.keys(row);
    for (const k of keys) {
      const norm = normalizeHeader(k);
      if (aliases.some((alias) => norm === alias || norm.includes(alias))) {
        return row[k];
      }
    }
    return fallback;
  }

  function parseNumber(val, fallback = 0) {
    if (typeof val === "number" && Number.isFinite(val)) return val;
    const cleaned = String(val ?? "")
      .replace(/[^0-9.,-]/g, "")
      .replace(/,(?=\d{3}(\D|$))/g, "")
      .replace(",", ".");
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : fallback;
  }

  function rowsToProducts(rows) {
    const products = [];
    rows.forEach((row, index) => {
      const skuRaw = pickField(row, ["codigo", "sku", "clave", "code", "id"]);
      const nameRaw = pickField(row, ["producto", "nombre", "descripcion", "description", "name", "articulo"]);
      const catRaw = pickField(row, ["categoria", "category", "grupo", "linea"], "General");
      const unitRaw = pickField(row, ["unidad", "unit", "medida", "u.m."], "pza");
      const priceRaw = pickField(row, ["precio", "price", "p.u.", "unitario", "valor"], 0);
      const stockRaw = pickField(row, ["stock", "existencia", "cantidad", "qty", "inventario"], 0);

      const name = String(nameRaw || "").trim();
      const sku = String(skuRaw || "").trim() || `SKU-${String(index + 1).padStart(3, "0")}`;
      if (!name && !skuRaw) return;

      products.push({
        id: `imp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
        sku,
        name: name || sku,
        category: String(catRaw || "General").trim() || "General",
        unit: String(unitRaw || "pza").trim() || "pza",
        price: Math.max(0, parseNumber(priceRaw, 0)),
        stock: Math.max(0, Math.round(parseNumber(stockRaw, 0)))
      });
    });
    return products;
  }

  function parseCSVFallback(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
    const splitRow = (line) => {
      const out = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === sep && !inQuotes) {
          out.push(cur);
          cur = "";
        } else {
          cur += ch;
        }
      }
      out.push(cur);
      return out;
    };

    const headers = splitRow(lines[0]).map((h) => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = splitRow(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx] ?? "";
      });
      rows.push(obj);
    }
    return rows;
  }

  async function importFile(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (typeof global.XLSX !== "undefined") {
      const buffer = await file.arrayBuffer();
      const workbook = global.XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[firstSheetName];
      const rows = global.XLSX.utils.sheet_to_json(sheet, { defval: "" });
      return rowsToProducts(rows);
    }

    if (ext === "csv") {
      const text = await file.text();
      return rowsToProducts(parseCSVFallback(text));
    }

    throw new Error("No se cargó la librería SheetJS (sin conexión). Para usar .xlsx offline, usa formato .csv o conéctate a internet.");
  }

  function exportInventory(products, filename = "inventario_cotizapro.xlsx") {
    const data = products.map((p) => ({
      Codigo: p.sku,
      Producto: p.name,
      Categoria: p.category,
      Unidad: p.unit,
      Precio: Number(p.price),
      Stock: Number(p.stock)
    }));

    if (typeof global.XLSX !== "undefined") {
      const ws = global.XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [
        { wch: 14 },
        { wch: 36 },
        { wch: 16 },
        { wch: 10 },
        { wch: 12 },
        { wch: 10 }
      ];
      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, ws, "Inventario");
      global.XLSX.writeFile(wb, filename);
      return "xlsx";
    }

    // Respaldo CSV si no hay SheetJS
    const headers = ["Codigo", "Producto", "Categoria", "Unidad", "Precio", "Stock"];
    const csvLines = [
      headers.join(","),
      ...data.map((r) =>
        headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")
      )
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.replace(/\.xlsx$/i, ".csv");
    a.click();
    URL.revokeObjectURL(url);
    return "csv";
  }

  function downloadTemplate() {
    const sample = [
      { sku: "PROD-001", name: "Producto Ejemplo A", category: "General", unit: "pza", price: 250, stock: 20 },
      { sku: "PROD-002", name: "Servicio Ejemplo B", category: "Servicios", unit: "srv", price: 600, stock: 50 }
    ];
    return exportInventory(sample, "plantilla_inventario.xlsx");
  }

  global.ExcelInventory = {
    importFile,
    exportInventory,
    downloadTemplate
  };
})(window);
