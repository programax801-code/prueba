/**
 * bluetooth.js — Impresión térmica ESC/POS mediante Web Bluetooth API (BLE)
 * y generador de tickets de texto para vista previa / impresión OS.
 */
(function (global) {
  const KNOWN_SERVICES = [
    "000018f0-0000-1000-8000-00805f9b34fb", // Estándar común impresoras BLE térmicas
    "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC / Microchip BLE
    "e7810a71-73ae-499d-8c15-faa9aef0c3f2", // Star / POS BLE
    "0000ffe0-0000-1000-8000-00805f9b34fb", // HM-10 / Serial BLE
    "0000ff00-0000-1000-8000-00805f9b34fb"  // Genérico 0xFF00
  ];

  let device = null;
  let writableChar = null;
  let statusCallback = null;

  function isSupported() {
    return typeof navigator !== "undefined" && Boolean(navigator.bluetooth);
  }

  function setStatusCallback(cb) {
    statusCallback = cb;
  }

  function notify(state, message) {
    if (typeof statusCallback === "function") {
      statusCallback({ connected: Boolean(writableChar && device?.gatt?.connected), deviceName: device?.name || "", state, message });
    }
  }

  function normalizeAscii(str) {
    return String(str || "")
      .replace(/[áàäâ]/g, "a")
      .replace(/[ÁÀÄÂ]/g, "A")
      .replace(/[éèëê]/g, "e")
      .replace(/[ÉÈËÊ]/g, "E")
      .replace(/[íìïî]/g, "i")
      .replace(/[ÍÌÏÎ]/g, "I")
      .replace(/[óòöô]/g, "o")
      .replace(/[ÓÒÖÔ]/g, "O")
      .replace(/[úùüû]/g, "u")
      .replace(/[ÚÙÜÛ]/g, "U")
      .replace(/ñ/g, "n")
      .replace(/Ñ/g, "N")
      .replace(/[^\x20-\x7E\n]/g, " ");
  }

  function padLine(left, right, width) {
    const l = String(left);
    const r = String(right);
    const space = Math.max(1, width - l.length - r.length);
    if (l.length + r.length + 1 > width) {
      const cutLeft = l.slice(0, Math.max(1, width - r.length - 1));
      return `${cutLeft} ${r}`;
    }
    return `${l}${" ".repeat(space)}${r}`;
  }

  function centerText(text, width) {
    const t = String(text).slice(0, width);
    const pad = Math.max(0, Math.floor((width - t.length) / 2));
    return " ".repeat(pad) + t;
  }

  function buildTicketLines(quote, settings) {
    const width = Number(settings.printerWidth) || 32;
    const cur = settings.currency || "$";
    const sep = "-".repeat(width);
    const dSep = "=".repeat(width);
    const lines = [];

    lines.push(centerText(normalizeAscii(settings.companyName || "MI EMPRESA"), width));
    if (settings.companyRfc) lines.push(centerText(normalizeAscii(`RFC/ID: ${settings.companyRfc}`), width));
    if (settings.companyPhone) lines.push(centerText(normalizeAscii(`Tel: ${settings.companyPhone}`), width));
    if (settings.companyAddress) lines.push(centerText(normalizeAscii(settings.companyAddress), width));
    lines.push(dSep);
    lines.push(centerText(`COTIZACION ${quote.folio}`, width));
    lines.push(padLine("Fecha:", quote.dateFormatted, width));
    lines.push(padLine("Validez:", quote.validUntilFormatted, width));
    if (quote.clientName) {
      lines.push(normalizeAscii(`Cliente: ${quote.clientName}`).slice(0, width));
    }
    if (quote.clientPhone) {
      lines.push(normalizeAscii(`Tel: ${quote.clientPhone}`).slice(0, width));
    }
    lines.push(sep);

    if (!quote.items.length) {
      lines.push("(Sin productos en cotizacion)");
    } else {
      quote.items.forEach((item) => {
        const title = normalizeAscii(item.name);
        lines.push(title.slice(0, width));
        if (title.length > width) {
          lines.push(title.slice(width, width * 2));
        }
        const qtyPrice = `${item.qty} x ${cur}${Number(item.price).toFixed(2)}${item.discount > 0 ? ` (-${item.discount}%)` : ""}`;
        const lineTotal = `${cur}${Number(item.lineTotal).toFixed(2)}`;
        lines.push(padLine(qtyPrice, lineTotal, width));
      });
    }

    lines.push(sep);
    lines.push(padLine("Subtotal:", `${cur}${quote.subtotal.toFixed(2)}`, width));
    if (quote.discountTotal > 0) {
      lines.push(padLine("Descuento:", `-${cur}${quote.discountTotal.toFixed(2)}`, width));
    }
    if (quote.applyTax) {
      lines.push(padLine(`Impuesto (${quote.taxRate}%):`, `${cur}${quote.taxTotal.toFixed(2)}`, width));
    }
    lines.push(dSep);
    lines.push(padLine("TOTAL:", `${cur}${quote.grandTotal.toFixed(2)}`, width));
    lines.push(dSep);

    if (quote.notes) {
      lines.push(normalizeAscii(`Notas: ${quote.notes}`));
      lines.push(sep);
    }
    lines.push(centerText("Gracias por su preferencia", width));
    return lines;
  }

  function buildEscPosBytes(quote, settings) {
    const encoder = new TextEncoder();
    const chunks = [];
    const push = (...bytes) => chunks.push(new Uint8Array(bytes));
    const pushText = (txt) => chunks.push(encoder.encode(txt + "\n"));

    const lines = buildTicketLines(quote, settings);

    // ESC @ (Inicializar impresora)
    push(0x1b, 0x40);
    // ESC a 0 (Alineación izquierda; ya centramos con espacios para compatibilidad universal)
    push(0x1b, 0x61, 0x00);

    lines.forEach((line, idx) => {
      if (idx === 0 || line.startsWith("TOTAL:") || line.trim().startsWith("COTIZACION ")) {
        push(0x1b, 0x45, 0x01); // Bold ON
        pushText(line);
        push(0x1b, 0x45, 0x00); // Bold OFF
      } else {
        pushText(line);
      }
    });

    // Avance de papel
    push(0x0a, 0x0a, 0x0a);

    // Corte parcial si está habilitado
    if (settings.printerCut !== false) {
      push(0x1d, 0x56, 0x42, 0x00);
    }

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  }

  async function connect(settings = {}) {
    if (!isSupported()) {
      throw new Error("Tu navegador no soporta Web Bluetooth. Usa Google Chrome o Microsoft Edge en localhost o HTTPS.");
    }

    const customService = (settings.btServiceUuid || "").trim().toLowerCase();
    const customChar = (settings.btCharUuid || "").trim().toLowerCase();
    const optionalServices = customService ? [customService, ...KNOWN_SERVICES] : KNOWN_SERVICES;

    notify("connecting", "Seleccionando dispositivo Bluetooth...");

    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices
    });

    device.addEventListener("gattserverdisconnected", () => {
      writableChar = null;
      notify("disconnected", `Desconectada de ${device?.name || "impresora"}.`);
    });

    notify("connecting", `Conectando GATT con ${device.name || "dispositivo"}...`);
    const server = await device.gatt.connect();

    const services = await server.getPrimaryServices();
    writableChar = null;

    // Buscar característica específica o cualquier característica de escritura
    for (const service of services) {
      if (customService && service.uuid.toLowerCase() !== customService) continue;
      const chars = await service.getCharacteristics();
      for (const ch of chars) {
        if (customChar && ch.uuid.toLowerCase() !== customChar) continue;
        if (ch.properties.writeWithoutResponse || ch.properties.write) {
          writableChar = ch;
          break;
        }
      }
      if (writableChar) break;
    }

    if (!writableChar) {
      // Segundo intento sin filtro por si el usuario puso un servicio incorrecto
      for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties.writeWithoutResponse || ch.properties.write) {
            writableChar = ch;
            break;
          }
        }
        if (writableChar) break;
      }
    }

    if (!writableChar) {
      throw new Error(
        "Se conectó al dispositivo, pero no se encontró una característica BLE de escritura. " +
        "Nota: Si tu impresora usa Bluetooth Clásico (SPP) en lugar de BLE, emparéjala en Windows/Android y usa 'Imprimir Ticket OS'."
      );
    }

    notify("connected", `Conectada a ${device.name || "Impresora BLE"} (servicio ${writableChar.service.uuid}).`);
    return device.name || "Impresora BLE";
  }

  async function disconnect() {
    if (device && device.gatt && device.gatt.connected) {
      device.gatt.disconnect();
    }
    writableChar = null;
    notify("disconnected", "Impresora desconectada.");
  }

  async function writeBytes(bytes) {
    if (!writableChar || !device?.gatt?.connected) {
      throw new Error("No hay impresora Bluetooth conectada.");
    }

    const CHUNK_SIZE = 20; // Seguro para MTU mínimo BLE (20 bytes)
    for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
      const slice = bytes.slice(i, i + CHUNK_SIZE);
      if (writableChar.properties.writeWithoutResponse) {
        await writableChar.writeValueWithoutResponse(slice);
      } else {
        await writableChar.writeValue(slice);
      }
      await new Promise((r) => setTimeout(r, 15));
    }
  }

  async function printQuote(quote, settings) {
    if (!writableChar || !device?.gatt?.connected) {
      await connect(settings);
    }
    const bytes = buildEscPosBytes(quote, settings);
    await writeBytes(bytes);
  }

  async function printTest(settings) {
    const sampleQuote = {
      folio: "PRUEBA-01",
      dateFormatted: new Date().toLocaleDateString("es-MX"),
      validUntilFormatted: new Date().toLocaleDateString("es-MX"),
      clientName: "Cliente de Prueba",
      clientPhone: "",
      items: [
        { name: "Producto de Prueba BLE", qty: 2, price: 100, discount: 0, lineTotal: 200 }
      ],
      subtotal: 200,
      discountTotal: 0,
      applyTax: true,
      taxRate: settings.taxRate ?? 16,
      taxTotal: 32,
      grandTotal: 232,
      notes: "Impresion BLE ESC/POS exitosa."
    };
    await printQuote(sampleQuote, settings);
  }

  global.BluetoothPrinter = {
    isSupported,
    setStatusCallback,
    connect,
    disconnect,
    printQuote,
    printTest,
    buildTicketText: (quote, settings) => buildTicketLines(quote, settings).join("\n")
  };
})(window);
