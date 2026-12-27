# Pharma Connect

**One Platform. Multiple Suppliers. Easy Ordering.**

🌐 **Live Website:** [Open Pharma Connect](https://pharma-connect-lhds.onrender.com)

Pharma Connect is a multilingual B2B procurement platform for Indian medical stores and verified medicine wholesalers. Retailers can send one medicine requirement to local suppliers, receive quotations, compare offers, approve supplier allocations, and track separate supplier orders.

## Product principles

- Simple enough for everyday medical retailers and wholesalers.
- Separate retailer, supplier, and administrator workspaces.
- 13 language options, including Hindi and Urdu right-to-left layout.
- SVG-based icons and visual elements.
- Responsive phone, tablet, laptop, and desktop layouts, including landscape orientation.
- Supplier-managed stock, invoicing, and delivery.
- The platform is a technology intermediary and does not purchase or hold medicine inventory.

## Current implementation

The initial MVP foundation includes:

- Express API and PostgreSQL schema.
- Password-hashed registration and login with secure HTTP-only session cookies.
- Retailer, supplier, and administrator role separation.
- Business verification gate before ordering or quoting.
- Medicine catalogue management for administrators.
- Retailer purchase requests and local supplier routing.
- Supplier quotations and price comparison.
- Retailer-approved supplier-specific order creation.
- Batch-level stock reservation during order creation.
- Supplier order status updates.
- Basic inventory updates and notifications.
- Multilingual interface and responsive layout.
- Automated test and production-build workflow.

This is an early MVP foundation, not yet a fully audited production medicine marketplace. Before real transactions, complete licence-review procedures, regulatory review, stock accuracy controls, invoice/record handling, returns, and end-to-end operational testing.

## Local development

Requirements: Node.js 22.12+ and PostgreSQL.

1. Copy .env.example to .env.
2. Set DATABASE_URL to a PostgreSQL connection string.
3. Set a random JWT_SECRET of at least 32 characters.
4. Install dependencies with npm install.
5. Apply the database schema with npm run db:migrate.
6. Create the first admin by setting ADMIN_EMAIL and ADMIN_PASSWORD, then running npm run admin:create.
7. Start the application with npm run dev.

The Vite development server runs on port 5173 and proxies API calls to the Express server on port 10000.

## Production

The repository includes a Render Blueprint at render.yaml. Configure database access and initial admin credentials as protected Render environment variables before enabling real business onboarding.

## Important operating boundaries

- Only appropriately licensed and verified businesses should transact.
- Each supplier remains responsible for its sale, invoice, stock confirmation, and agreed fulfilment obligations.
- The platform does not recommend therapeutic substitutes or provide clinical advice.
- Supplier recommendations are transparent cost and availability calculations, not AI guarantees.
- Sample stock must never be presented as live supplier inventory.
