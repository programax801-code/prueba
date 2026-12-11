/**
 * email.js — Plantillas configurables, interpolación de variables y envío de correo
 * mediante EmailJS (directo), Gmail Web o cliente local (mailto:).
 */
(function (global) {
  function formatQuoteItemsText(quote, currency = "$") {
    if (!quote.items || !quote.items.length) return "(Sin artículos)";
    return quote.items
      .map((item, idx) => {
        const disc = item.discount > 0 ? ` (-${item.discount}%)` : "";
        return `${idx + 1}. ${item.name} — ${item.qty} ${item.unit || "pza"} x ${currency}${Number(item.price).toFixed(2)}${disc} = ${currency}${Number(item.lineTotal).toFixed(2)}`;
      })
      .join("\n");
  }

  function renderTemplate(template, quote, settings) {
    const cur = settings.currency || "$";
    const replacements = {
      "{{cliente}}": quote.clientName || "Cliente",
      "{{folio}}": quote.folio || "COT-0001",
      "{{fecha}}": quote.dateFormatted || "",
      "{{validez}}": quote.validUntilFormatted || "",
      "{{subtotal}}": `${cur}${Number(quote.subtotal || 0).toFixed(2)}`,
      "{{descuento}}": `${cur}${Number(quote.discountTotal || 0).toFixed(2)}`,
      "{{impuesto}}": `${cur}${Number(quote.taxTotal || 0).toFixed(2)}`,
      "{{total}}": `${cur}${Number(quote.grandTotal || 0).toFixed(2)}`,
      "{{detalle_items}}": formatQuoteItemsText(quote, cur),
      "{{notas}}": quote.notes || "Sin notas adicionales.",
      "{{empresa}}": settings.companyName || "Mi Empresa"
    };

    const applyVars = (text) => {
      let out = String(text || "");
      for (const [token, value] of Object.entries(replacements)) {
        out = out.split(token).join(value);
      }
      return out;
    };

    return {
      subject: applyVars(template.subject),
      body: applyVars(template.body)
    };
  }

  function openMailto(to, subject, body) {
    const url = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = url;
  }

  function openGmailCompose(to, subject, body) {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function sendViaEmailJS({ to, subject, body, settings, quote }) {
    const { emailjsServiceId, emailjsTemplateId, emailjsPublicKey, companyName, companyEmail } = settings;
    if (!emailjsServiceId || !emailjsTemplateId || !emailjsPublicKey) {
      throw new Error("Configura Service ID, Template ID y Public Key de EmailJS en 'Bluetooth y Ajustes', o usa 'Abrir app de correo' / 'Abrir en Gmail'.");
    }

    const payload = {
      service_id: emailjsServiceId,
      template_id: emailjsTemplateId,
      user_id: emailjsPublicKey,
      template_params: {
        to_email: to,
        to_name: quote?.clientName || "Cliente",
        from_name: companyName || "CotizaPro",
        reply_to: companyEmail || "",
        subject,
        message: body,
        folio: quote?.folio || ""
      }
    };

    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Error de EmailJS (${res.status}): ${errText}`);
    }
    return true;
  }

  global.EmailManager = {
    renderTemplate,
    openMailto,
    openGmailCompose,
    sendViaEmailJS
  };
})(window);
