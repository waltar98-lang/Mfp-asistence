# Recordatorios push (v1.4.0)

Requiere que Netlify construya el sitio desde GitHub (así instala `web-push` y `@netlify/blobs`).

Estructura que debe quedar en el repositorio (con carpetas):
  index.html, sw.js, manifest.webmanifest, netlify.toml, package.json, iconos *.png
  netlify/functions/push-config.mjs
  netlify/functions/push-subscribe.mjs
  netlify/functions/push-cron.mjs
  netlify/lib/push-core.mjs

Pasos:
1. Sube todo a GitHub conservando las carpetas `netlify/functions` y `netlify/lib`
   (en github.com: Add file → Upload files, arrastrando la carpeta `netlify` completa).
2. Netlify desplegará solo. No hay que configurar claves: el servidor genera y guarda
   su par de claves VAPID la primera vez que alguien activa los avisos.
3. En la app: ☰ → Recordatorios → activar → Guardar (acepta el permiso).
4. Comprueba en Netlify → Logs → Functions que `push-cron` aparece ejecutándose cada minuto.
Notas: la función programada solo corre en el deploy de producción; el plan gratuito
incluye 125.000 invocaciones/mes (el cron usa ~43.200/mes).
