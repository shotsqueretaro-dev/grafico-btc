# Gráfico BTC

Gráfico de BTC/USDT en vivo con zonas y líneas, y un diario de day trading con capturas. Los dibujos y las notas se guardan en el navegador y, si se conecta, en un repositorio privado `grafico-btc-datos` de la misma cuenta.

El código está en `src/`. Después de cambiarlo, ejecuta `python3 build.py` para regenerar `index.html`.

Gráficos con [TradingView Lightweight Charts](https://www.tradingview.com/) (Apache 2.0).

## Avisos con la app cerrada
`avisos/revisar.mjs` manda las notificaciones desde GitHub Actions. `avisos/google.gs` revisa el precio cada minuto en Google Apps Script y lo pone en marcha cuando se toca una zona. Las claves nunca se guardan en este repositorio.
