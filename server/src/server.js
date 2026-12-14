// Starts the GradeTracker API.  npm start  (or  npm run dev  to restart on every save)
const path = require('path');

// Settings come from server/.env and from the repo's .env.local (where `neon init`
// put DATABASE_URL). On Render they are set in the dashboard instead; values
// already set are never overwritten.
require('dotenv').config({
  quiet: true,
  path: [path.join(__dirname, '..', '.env'), path.join(__dirname, '..', '..', '.env.local')],
});

const { createApp } = require('./app');
const { createJsonStore } = require('./store');
const { createPgStore } = require('./store-pg');

// Slide 45, step 1: the host (Render) tells us the port
const PORT = process.env.PORT || 3000;

// Slide 45, step 3: which websites may call the API. Comma-separated, set in .env or in Render's dashboard.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'data.json');

// With DATABASE_URL the data lives in Neon Postgres; without it, in a local JSON file
const DATABASE_URL = process.env.DATABASE_URL;

async function main() {
  const store = DATABASE_URL
    ? await createPgStore({ connectionString: DATABASE_URL })
    : await createJsonStore(DATA_FILE);
  const app = createApp({ store, allowedOrigins });
  app.listen(PORT, () => {
    console.log(`GradeTracker API running at http://localhost:${PORT}`);
    console.log(`Storage: ${store.kind}${DATABASE_URL ? ` (${new URL(DATABASE_URL).hostname})` : ` (${DATA_FILE})`}`);
    console.log(`Allowed origins: ${allowedOrigins.join(', ')}`);
  });
}

main().catch((err) => {
  console.error('Could not start the server:', err.message);
  process.exit(1);
});
