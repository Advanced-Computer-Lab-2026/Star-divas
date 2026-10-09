import Module, { createRequire } from "node:module";

// Test processes run server code outside Next's bundler. Resolve only its
// server-only marker to the same empty module Next uses for server imports.
// No authentication, environment or application modules are replaced.
const require = createRequire(import.meta.url);
const marker = require.resolve("next/dist/compiled/server-only/empty.js");
const original = Module._resolveFilename;
Module._resolveFilename = function (specifier, parent, ...options) {
  return specifier === "server-only" ? marker : original.call(this, specifier, parent, ...options);
};
