// Starts the GradeTracker API.  npm start  (or  npm run dev  to restart on every save)
require('dotenv').config({ quiet: true });

const path = require('path');
const { createApp } = require('./app');
const { createJsonStore } = require('./store');

// Slide 45, step 1: the host (Render) tells us the port
const PORT = process.env.PORT || 3000;

// Slide 45, step 3: which websites may call the API. Comma-separated, set in .env or in Render's dashboard.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'data.json');

async function main() {
  const store = await createJsonStore(DATA_FILE);
  const app = createApp({ store, allowedOrigins });
  app.listen(PORT, () => {
    console.log(`GradeTracker API running at http://localhost:${PORT}`);
    console.log(`Storage: ${store.kind} (${DATA_FILE})`);
    console.log(`Allowed origins: ${allowedOrigins.join(', ')}`);
  });
}

main().catch((err) => {
  console.error('Could not start the server:', err.message);
  process.exit(1);
});
