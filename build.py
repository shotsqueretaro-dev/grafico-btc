import sys,pathlib
r=pathlib.Path(__file__).parent
lib=(r/'src/lightweight-charts.js').read_text(encoding='utf-8'); app=(r/'src/app.js').read_text(encoding='utf-8')
assert '</script' not in (lib+app).lower()
(r/'btc.html').write_text((r/'src/index.html').read_text(encoding='utf-8').replace('/*LIB*/',lib).replace('/*APP*/',app),encoding='utf-8')

# Versión web instalable
import json
w=r
h=(r/'btc.html').read_text(encoding='utf-8').replace('<!--WEB-->','<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="btc-180.png"><link rel="icon" href="btc-180.png">',1)
# versión: cambia solo cuando cambia el contenido; la app la compara para actualizarse sola
import hashlib,datetime
v=hashlib.sha256(h.encode()).hexdigest()[:12]; f=w/'version.json'
old=json.loads(f.read_text()) if f.exists() else {}
if old.get('v')!=v: old={'v':v,'t':int(datetime.datetime.now().timestamp()*1000)}; f.write_text(json.dumps(old))
assert h.count('__VERSION__')==1 and h.count('__FECHA__')==1
h=h.replace('__VERSION__',v).replace('__FECHA__',str(old['t']))
(w/'index.html').write_text(h,encoding='utf-8')
(w/'manifest.webmanifest').write_text(json.dumps({"name":"Mi gráfico BTC","short_name":"BTC","id":"./","lang":"es","start_url":"./","scope":"./","display":"standalone","background_color":"#16191c","theme_color":"#16191c","icons":[{"src":"btc-192.png","sizes":"192x192","type":"image/png"},{"src":"btc-512.png","sizes":"512x512","type":"image/png"},{"src":"btc-maskable.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},ensure_ascii=False),encoding='utf-8')
