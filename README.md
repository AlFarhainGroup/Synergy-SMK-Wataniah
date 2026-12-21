# SINERGY PIBG · SMKA Wataniah

A transparency portal for PIBG SMKA Wataniah, Machang. Parents can see fund collections and spending per project, send an aduan (anonymously if they choose), and follow announcements, tenders and the shop. AJK members manage everything from an admin panel with role-based access.

| Folder / file | What it is |
|---|---|
| [`web/`](web/README.md) | The web app (Vite + vanilla JS + Supabase). Runs in demo mode with sample data when no Supabase keys are set |
| [`supabase/`](supabase/README.md) | Database migrations, row-level security, server functions, the WhatsApp alert Edge Function and tests |
| [`supabase/WHATSAPP_ALERTS.md`](supabase/WHATSAPP_ALERTS.md) | Setup for urgent aduan alerts by WhatsApp |
| `PRD.docx`, `PRD_v2.docx` | Product requirements (v1 outline and the full v2) |
| `index.html`, `assets/`, `favicon.svg` | The original compiled v1 build, kept for reference |

## Quick start

```bash
cd web
npm install
npm run dev        # demo mode at http://localhost:5173
```

To connect to a real database, follow [`supabase/README.md`](supabase/README.md), then put the project URL and anon key in `web/.env.local`.

## Tests

```bash
cd supabase/tests
npm install
npm test           # database rules (PGlite) + alert function logic
```
