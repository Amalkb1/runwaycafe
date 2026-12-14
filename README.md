# Runway Cafe - Local Shared Menu

Runway Cafe uses the project [menu.json](menu.json) file as the initial menu seed and browser localStorage as the shared menu storage.

## Run locally

```sh
npm install
npm run dev
```

## Menu behavior

- On first load, the app copies `menu.json` into localStorage under `runway-cafe-menu`.
- Admin edits update that localStorage menu.
- Customer and admin pages in the same browser share the latest menu.
- Changes are synchronized across tabs through browser storage events.
- Changes are browser-specific and do not automatically synchronize to another phone or device.

The WhatsApp checkout rechecks the current local menu availability and prices before opening WhatsApp.

## Admin login

The admin login remains server-side. Configure:

```text
ADMIN_PASSWORD=<strong admin password>
SESSION_SECRET=<random string of at least 32 characters>
```

For Vercel, add these variables in Project Settings -> Environment Variables. The login API files are in `api/admin/`.

## Build

```sh
npm run build
```
