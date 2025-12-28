# SECURITY_HARDENING - Producción

## Firewall (UFW)
- Permitir: 22/tcp, 80/tcp, 443/tcp.
- Denegar entrante por defecto, salida permitida.
- Comandos aplicados:
  - `ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp`
  - `ufw default deny incoming && ufw default allow outgoing`
  - `ufw --force enable`
- Verificación: `ufw status`.

## SSH Hardening
- `/etc/ssh/sshd_config`:
  - `PermitRootLogin prohibit-password`
  - `PasswordAuthentication no`
- Recarga: `systemctl reload sshd`.
- Mantener acceso por claves existentes.

## Fail2ban
- Paquete instalado: `fail2ban`.
- Config: `/etc/fail2ban/jail.local`
  - Jail `sshd` habilitado, `maxretry=5`, `findtime=10m`, `bantime=15m`, acción `ufw`.
- Servicio: `systemctl enable --now fail2ban`.
- Verificación: `systemctl status fail2ban`, `fail2ban-client status sshd`.

## Logrotate
- Archivo: `/etc/logrotate.d/adl-suite`
- Rota `/opt/adl-suite/logs/service-logs/*.log` diariamente, 14 rotaciones, `compress`, `copytruncate`, `maxsize 100M`.
- Verificación manual: `logrotate -d /etc/logrotate.d/adl-suite`.

## Exposición de servicios
- Sólo puertos 80/443 deben estar públicos (Caddy). Puertos internos de contenedores sin exponer directamente.
- Revisar `docker-compose.yml` para evitar binds públicos en servicios internos.

## Notas operativas
- Mantener claves SSH actualizadas y revocar accesos inactivos.
- Considerar agregar 2FA/SSO en bastión si aplica.
- Monitorear `/var/log/auth.log` y jails fail2ban para intentos de acceso.

