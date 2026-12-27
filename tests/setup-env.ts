// Test-only Better Auth env. Must run before lib/auth.ts is imported.
// Uses a fixed local secret; never used outside tests.
process.env.BETTER_AUTH_SECRET ??= "test-only-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
