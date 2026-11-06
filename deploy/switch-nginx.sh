#!/usr/bin/env bash
# Bee's Medical: nginx'ni yangi ilovalarga o'tkazish (serverda root sifatida ishlaydi).
#   bees.uz                      -> frontend 127.0.0.1:4602
#   web.bees.uz                  -> webapp   127.0.0.1:4601
#   admin, sir, my .bees.uz      -> admin    127.0.0.1:4603
# Avval yangi versiya deploy bo'lishini kutadi, keyin nginx'ni almashtiradi.
# nginx -t xato bersa — eski sozlama avtomatik qaytariladi.
set -euo pipefail

CONF=/etc/nginx/sites-available/bees.uz
BACKUP=/root/bees.uz.nginx.$(date +%Y%m%d-%H%M%S).bak

new_version_up() {
  curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4600/api/health &&
    curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4602/ &&
    curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4601/user &&
    curl -fsS --max-time 5 -o /dev/null -H 'Host: admin.bees.uz' http://127.0.0.1:4603/
}

echo "1/3 Yangi versiya deploy bo'lishini kutyapman (25 daqiqagacha, odatda 5-10 daqiqa)..."
for i in $(seq 1 150); do
  if new_version_up 2>/dev/null; then
    echo "    Yangi konteynerlar ishlayapti."
    break
  fi
  if [ "$i" -eq 150 ]; then
    echo "XATO: deploy 25 daqiqada tugamadi. nginx O'ZGARTIRILMADI."
    journalctl -u bees-autodeploy.service -n 60 --no-pager || true
    docker ps --format '{{.Names}} {{.Status}} {{.Ports}}' | grep -i bees || true
    exit 1
  fi
  [ $((i % 6)) -eq 0 ] && echo "    ...kutyapman ($((i / 6)) daqiqa)"
  sleep 10
done

echo "2/3 Eski nginx sozlamasi zaxiralandi: $BACKUP"
cp "$CONF" "$BACKUP"

cat > "$CONF" <<'NGINX'
# Bee's Medical — har bir domen o'z ilovasiga.
# /api/ so'rovlari ham ilovaga boradi (ilova API kalitini qo'shib API'ga uzatadi).

server {
    listen 80;
    listen [::]:80;
    server_name bees.uz www.bees.uz;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        return 301 https://bees.uz$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name www.bees.uz;

    ssl_certificate /etc/letsencrypt/live/bees.uz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bees.uz/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    return 301 https://bees.uz$request_uri;
}

# bees.uz — frontend (landing + lead-formalar)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name bees.uz;

    ssl_certificate /etc/letsencrypt/live/bees.uz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bees.uz/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:4602;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name web.bees.uz my.bees.uz sir.bees.uz admin.bees.uz;
    return 301 https://$host$request_uri;
}

# web.bees.uz — webapp (Telegram Mini App)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name web.bees.uz;

    ssl_certificate /etc/letsencrypt/live/my.bees.uz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/my.bees.uz/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:4601;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}

# admin.bees.uz, sir.bees.uz, my.bees.uz — admin (xodimlar panellari)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name my.bees.uz sir.bees.uz admin.bees.uz;

    ssl_certificate /etc/letsencrypt/live/my.bees.uz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/my.bees.uz/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:4603;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
NGINX

if nginx -t; then
  systemctl reload nginx
  echo "3/3 nginx yangilandi."
else
  echo "XATO: yangi nginx sozlamasi noto'g'ri — eski sozlama qaytarilmoqda."
  cp "$BACKUP" "$CONF"
  nginx -t && systemctl reload nginx
  exit 1
fi

echo
echo "=== Tekshiruv (HTTP kodlar: 200/307 = yaxshi) ==="
for u in https://bees.uz/ https://web.bees.uz/user https://admin.bees.uz/ https://my.bees.uz/ https://sir.bees.uz/; do
  printf '%s  %s\n' "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$u")" "$u"
done
echo
docker ps --format '{{.Names}}  {{.Status}}' | grep -i bees
echo
echo "Tayyor. Eski nginx sozlamasi: $BACKUP"
echo "Qaytarish kerak bo'lsa: cp $BACKUP $CONF && nginx -t && systemctl reload nginx"
