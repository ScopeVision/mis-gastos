# Gastos

Una app sencilla para apuntar tus gastos desde el móvil y ver **las fugas**: cañas, cafés, comidas fuera y caprichos que no cuentas y que se comen el mes.

- Apuntas un gasto en 2 toques (importe + categoría), o dictándolo.
- Los gastos fijos (alquiler, seguro, suscripciones…) se marcan como pagados con un toque cada mes, incluidos los trimestrales.
- Ves lo que te queda del mes, cuánto llevas en fugas, a qué ritmo vas y cómo vas respecto al mes pasado.
- Vista "Por cosas": una tarjeta por categoría con su total, nº de veces y media, y detalle por semanas y últimos 6 meses.
- Método de pago en cada gasto (tarjeta, efectivo, Bizum… configurables).
- **Tus datos viven en una hoja de cálculo de tu Google Drive.** Nadie más los ve, ni siquiera quien aloja la app.
- Funciona sin cobertura: lo que apuntes se sube solo cuando vuelve la conexión.

## Cómo usarla con tu propia hoja (10 minutos, una vez)

1. Crea una hoja de cálculo nueva en Google Drive (llámala como quieras, p. ej. "Gastos").
2. En la hoja: **Extensiones → Apps Script**. Borra lo que haya y pega el contenido de [`apps-script.gs`](apps-script.gs).
3. En la línea `const TOKEN = '…'` cambia el texto por una contraseña larga inventada. Guárdala, la necesitarás en el móvil.
4. Guarda (icono del disquete). Arriba, en el desplegable de funciones, elige **setup** y dale a **Ejecutar**. Google te pedirá permisos: acéptalos (es tu propio script accediendo a tu propia hoja). Verás que se crean las pestañas *Movimientos*, *Fijos* y *Config*.
5. Edita la pestaña **Fijos** con tus gastos fijos reales (o hazlo luego desde la app).
6. **Implementar → Nueva implementación → tipo "Aplicación web"**. Ejecutar como: *Yo*. Quién tiene acceso: *Cualquier usuario*. Dale a Implementar y copia la **URL de la aplicación web** (acaba en `/exec`).
7. Abre la app en el móvil con Chrome, pega la URL y tu contraseña, y dale a Conectar.
8. Menú de Chrome (⋮) → **Instalar app** / **Añadir a pantalla de inicio**.

Para analizar tus datos con más calma, la hoja es tuya: filtra, suma, haz gráficos o pásasela a quien quieras.

## Técnico

Una sola página HTML sin dependencias ni build (`index.html`), un service worker para abrir sin conexión y un Apps Script que hace de API sobre la hoja. Se puede alojar en cualquier hosting estático (aquí, GitHub Pages).
