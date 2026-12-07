#!/usr/bin/env bash
# tv.bees.uz — televizor ekranlari (frontend ilovasi, 127.0.0.1:4602) uchun nginx + SSL.
# Serverda root sifatida bir marta ishga tushiriladi:  bash deploy/add-tv-subdomain.sh
# Oldin: DNS da tv.bees.uz -> shu server IP (A yozuv) bo'lishi kerak.
set -euo pipefail

DOMAIN=tv.bees.uz
CONF=/etc/nginx/sites-available/$DOMAIN

echo "1/4 DNS tekshiruvi..."
SERVER_IP=$(curl -fsS --max-time 5 https://api.ipify.org || true)
DNS_IP=$(getent hosts "$DOMAIN" | awk '{print $1}' | head -1 || true)
echo "    server: ${SERVER_IP:-?}   $DOMAIN: ${DNS_IP:-topilmadi}"
if [ -z "$DNS_IP" ]; then
  echo "XATO: $DOMAIN DNS da topilmadi. Avval A yozuvni server IP ga yo'naltiring."; exit 1
fi

echo "2/4 nginx sozlamasi: $CONF"
cat > "$CONF" <<'NGINX'
# tv.bees.uz — televizor ekranlari (frontend ilovasi). Real vaqt (SSE) uchun buferlash o'chirilgan.
server {
    listen 80;
    listen [::]:80;
    server_name tv.bees.uz;
    server_tokens off;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        proxy_pass http://127.0.0.1:4602;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
        gzip off;
    }
}
NGINX
ln -sf "$CONF" /etc/nginx/sites-enabled/$DOMAIN
nginx -t
systemctl reload nginx

echo "3/4 SSL sertifikat (Let's Encrypt)..."
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect -m "admin@bees.uz" || {
  echo "OGOHLANTIRISH: certbot muvaffaqiyatsiz. Keyinroq qo'lda:  certbot --nginx -d $DOMAIN"; }

echo "4/4 Tekshiruv..."
sleep 1
curl -fsS -o /dev/null -w "    https://$DOMAIN -> HTTP %{http_code}\n" "https://$DOMAIN/" || curl -fsS -o /dev/null -w "    http://$DOMAIN -> HTTP %{http_code}\n" "http://$DOMAIN/"
echo "Tayyor. Televizorda $DOMAIN ni oching."
