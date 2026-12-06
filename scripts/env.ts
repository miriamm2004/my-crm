// Loads .env.local for the command-line scripts (Next.js does this by itself
// for the app, but plain scripts do not).
try {
  process.loadEnvFile(".env.local");
} catch {
  console.warn("No .env.local found: using the variables already in the environment.");
}
