# Лола Спринт — ИИ-агент по Reels

MCP-сервер для Claude и ChatGPT. Участник Спринта добавляет коннектор по адресу `https://<домен>/mcp`, вводит свой код `LL-XXXX-XXXX-XXXX-XXXX` и работает с Лолой.

## Установка на сервер (один раз)

Нужен VPS с Ubuntu 22.04 или 24.04 и A-запись домена, которая указывает на IP сервера. Дальше одна команда от root:

```
curl -fsSL https://raw.githubusercontent.com/<ник>/lola-sprint/main/deploy/install.sh | bash -s -- app.lolakodirova.online <пароль-админки> <ник>/lola-sprint
```

Скрипт ставит Node.js 20 и Caddy (HTTPS получит сам), запускает Лолу как службу, каждую ночь делает резервную копию данных.

## Каждый день

- **Админка:** `https://<домен>/admin` — выдать коды, отключить код, посмотреть, кто заходил, поменять текст менторства, ссылку на бронь и время эфиров.
- **Обновить код** после изменений в GitHub: на сервере команда `lola-update`.
- **Лог:** `journalctl -u lola -n 100`.
- **Резервные копии:** `/var/backups/lola/` (14 дней).

## Что внутри

| Путь | Что это |
|---|---|
| `server.js` | сервер: вход по коду (OAuth), функции MCP, страницы |
| `content/SKILL.md`, `content/references/` | инструкция Лолы и разделы методики |
| `content/montage/MONTAGE.md`, `kit/lola-montage.zip` | монтаж рилсов и движок |
| `templates/dashboard.html` | дашборд участника |
| `config.json` | менторство и эфиры по умолчанию (правки из админки хранятся в `DATA_DIR/config.json`) |
| `lib/admin.js` | админка |
| `scripts/smoke-test.js` | проверка всего сервера: `BASE=https://<домен> ADMIN_PASSWORD=... npm test` (создаёт тестовый код) |

Функции MCP: `start_lola`, `get_section`, `get_profile`, `save_profile`, `get_dashboard`, `save_dashboard`, `show_dashboard`, `get_montage_kit`, `get_montage_kit_link`.

Переменные окружения: `PUBLIC_URL`, `DATA_DIR`, `PORT`, `ADMIN_PASSWORD`.
