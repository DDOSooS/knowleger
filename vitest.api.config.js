// `npm run test:api`: end-to-end API tests against a running server
// (`vercel dev`, or `npm run dev:local`). Set API_URL to test another address.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/api/**/*.test.js"],
    environment: "node",
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
