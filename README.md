# Amoredio Events

Amoredio Events is an internal website for organizing events, tracking expenses, emailing registrants, and sharing member birthday lists. Organizers sign in with Google. The app stores event details and budgets in Drive, reads registrations and birthdays from Google Sheets, and sends through the signed-in account's Gmail.

## Documentation

| Guide | Start here for |
| --- | --- |
| [Website guide](docs/website-guide.md) | Creating events, editing details and budgets, connecting a response sheet, sending email, and copying birthday lists |
| [Setup and deployment](docs/setup-and-deployment.md) | Running locally, configuring Google OAuth and environment variables, deploying to Vercel, and troubleshooting |
| [Repository reference](docs/repository-reference.md) | Source layout, routes, data formats, integration behavior, and planned work |
| [Roadmap](docs/roadmap.md) | Prioritized reliability, organizer workflow, and platform work |
| [Event index and receipts design](docs/event-index-and-receipts.md) | Faster event reads with Postgres and a Drive upload workflow for invoices and receipts |

## Run locally

Use Node.js 20.9 or later and npm. These commands install the dependencies and copy the environment template on a fresh checkout.

```bash
npm ci
cp .env.example .env.local
```

Follow [Google Cloud setup](docs/setup-and-deployment.md#google-cloud-setup), then fill in the values described in [Environment variables](docs/setup-and-deployment.md#environment-variables).

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The stack is Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Auth.js, TinyMCE, and Nodemailer. Dependencies and scripts are listed in [package.json](package.json).
