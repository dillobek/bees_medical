# Bee's Medical

Production source for `bees.uz`, `web.bees.uz`, `my.bees.uz`, `sir.bees.uz`, and `admin.bees.uz`.

## Deployment

The VPS keeps secrets in `/opt/bees/.env` and production data in Docker volumes. They are not in this repository.

The `bees-autodeploy` systemd timer checks the `main` branch every minute. After a successful push to `main`, it resets only the disposable clone at `/opt/bees/repository`, rebuilds the affected Docker images, runs Prisma migrations through the API container, and waits for the API health endpoint.

To check a deployment on the VPS:

```bash
systemctl status bees-autodeploy.timer
journalctl -u bees-autodeploy.service -n 100 --no-pager
```
