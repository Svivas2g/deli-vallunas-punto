# Deli Vallunas: pantalla de pedidos del punto

Pantalla para el punto físico. Recibe en tiempo real los pedidos que toma el bot de
WhatsApp (tabla `pedidos` en Supabase), los anuncia en voz alta y deja moverlos por
estados.

Publicada en: https://svivas2g.github.io/deli-vallunas-punto/

## Correr en local

```bash
npm install
npm run dev        # http://localhost:5180/deli-vallunas-punto/
npm run build      # genera dist/
npm run preview    # sirve dist/ en http://localhost:4180/deli-vallunas-punto/
```

## Publicar

El flujo `.github/workflows/deploy.yml` construye y publica en GitHub Pages en cada
push a `main`. En el repositorio: Settings > Pages > Source = "GitHub Actions".

## Seguridad

- `src/config.ts` solo tiene la URL y la llave publicable de Supabase (públicas por
  diseño). La seguridad está en las políticas RLS de la tabla.
- La clave del punto no está en el código: se escribe una vez por equipo en la
  pantalla de ingreso y la sesión queda guardada en ese navegador.

## Uso en el punto

1. Abrir la página en Chrome o Edge (TV, computador, tableta o celular).
2. Escribir la clave del punto (una sola vez por equipo).
3. Tocar "Toca aquí para empezar": prende el sonido y la pantalla completa. Los
   navegadores exigen ese toque cada vez que se abre la página.
4. Opcional: instalarla como aplicación (menú del navegador > Instalar).

## Cómo está pensada

La usan personas de unos 60 años, así que todo se resuelve con un toque y con texto:

- Tres columnas: "Por atender", "Preparando" y "Listos y en camino" (en celular,
  tres pestañas).
- Cada pedido tiene un solo botón grande abajo con el siguiente paso ("Ya lo vi",
  "Empezar a preparar", "Ya salió", "Ya está listo", "Ya se entregó"). Lo demás va en
  "Más opciones".
- Después de cada toque sale un aviso con "Deshacer" durante 8 segundos. Solo piden
  confirmación "No se puede", cancelar y despachar un domicilio sin pagar.
- La voz, el silencio, la pantalla completa, el historial, la venta del día y "Salir"
  están dentro de "Ajustes".
