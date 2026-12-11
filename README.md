# CotizaPro — App Web de Cotizaciones, Inventario Excel, Correo y Bluetooth

Aplicación web construida en **HTML, CSS y JavaScript puro** (sin compilación ni servidor backend obligatorio) para gestionar:

1. **Cotizaciones**: Selección rápida de productos desde el inventario, ítems manuales, descuentos por partida, impuestos configurables, historial guardado en el navegador y descuento automático de stock opcional.
2. **Inventario desde Excel (`.xlsx`, `.xls`, `.csv`)**: Importación de hojas de cálculo con detección automática de columnas (`Codigo/SKU`, `Producto/Nombre`, `Categoria`, `Unidad`, `Precio`, `Stock`), edición en línea, exportación a `.xlsx` actualizado y descarga de plantilla Excel.
3. **Correos electrónicos configurables**: Editor de plantillas con variables dinámicas (`{{cliente}}`, `{{folio}}`, `{{total}}`, `{{detalle_items}}`, etc.) + ventana de redacción libre antes de cada envío. Soporta:
   - **Envío directo** mediante [EmailJS](https://www.emailjs.com/) (configurando Service ID, Template ID y Public Key en *Bluetooth y Ajustes*).
   - **Gmail Web** y **app de correo local (`mailto:`)** sin necesidad de credenciales.
4. **Impresión Bluetooth y Carta/Ticket**:
   - **Bluetooth directo (Web Bluetooth + ESC/POS)**: Para impresoras térmicas BLE de 58 mm o 80 mm desde Google Chrome o Microsoft Edge (requiere abrir la app en `http://localhost` o `https://`).
   - **Impresión vía sistema operativo (`window.print`)**: Para impresoras Bluetooth clásicas ya emparejadas en Windows/Android o exportación a PDF en tamaño Carta/A4.

## Cómo ejecutarla

- Para probar cotizaciones, Excel, plantillas y correo local, puedes abrir directamente `index.html` en tu navegador.
- Para usar **Web Bluetooth** (conexión directa a impresora térmica BLE), Chrome/Edge exigen un origen seguro (`localhost` o `HTTPS`). Puedes servir la carpeta localmente con cualquier servidor estático, por ejemplo:
  - `npx serve .` o `python -m http.server 8080` y abrir `http://localhost:8080`.
