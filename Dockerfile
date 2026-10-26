# Taklifnoma: statik sahifa (Caddy). musiqa.mp3 papkada bo'lsa, u ham qo'shiladi.
FROM caddy:2.10
COPY Caddyfile /etc/caddy/Caddyfile
COPY . /srv/
# Caddyfile sahifa sifatida ochilib qolmasin
RUN rm -f /srv/Caddyfile
