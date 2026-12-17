// The only Vercel Function. Every /api/* request is rewritten here by vercel.json.
// Keep server code in server/ and shared/: each file in api/ becomes its own function.
import { handle } from "../server/routes.js";

export default {
  async fetch(request) {
    return handle(request);
  },
};
