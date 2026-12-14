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
- Cada tarjeta es corta: número, nombre, entrega, cuánto lleva, alertas de una línea
  y lo que pidieron. Dirección, teléfono, dinero, pago y notas van detrás de "Ver
  dirección, teléfono y pago". El pedido por confirmar y el que no quedó anotado se
  quedan arriba de su columna hasta resolverse; abajo dice "Hay N pedidos más abajo".
- Cada pedido tiene un solo botón grande abajo con el siguiente paso ("Ya lo vi",
  "Empezar a preparar", "Ya salió", "Ya está listo", "Ya se entregó"), con el número
  del pedido adentro. Lo demás va en "Más opciones".
- Después de un toque, los botones no responden durante 0,8 s (un doble toque no
  cambia el pedido de al lado) y la tarjeta se queda 3 s diciendo a dónde pasó.
- Abajo y a lo ancho sale "Deshacer" durante 15 segundos; se apilan hasta 3 cambios
  ("Deshacer el último"). Si otro equipo ya cambió el pedido, no se pisa: sale "Otro
  equipo ya cambió este pedido. Ya está actualizado."
- "Ya salió" de un domicilio pide primero el valor del domicilio si falta y pregunta
  si el cliente ya pagó. "Ya se entregó" de un domicilio sin pagar también pregunta.
  El entregado se queda 5 minutos en gris con "No se entregó todavía".
- "Buscar un pedido" (en la barra) busca por número, nombre o teléfono.
- El aviso grande dura 15 s y vuelve con cada repetición de la voz mientras el pedido
  siga sin ver. La voz agrupa los pedidos que llegan juntos en un solo anuncio y avisa
  cuando se va y vuelve el internet o cuando se cierra la sesión.
- La voz, el silencio, la pantalla completa, el historial, la venta del día y "Salir"
  están dentro de "Ajustes". "Salir" cierra solo ese equipo.
