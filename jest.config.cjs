/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  // Keep the glob independent of the absolute root path. Jest escapes the
  // parentheses in this Windows workspace path and otherwise finds no tests.
  testMatch: ["**/tests-jest/**/*.test.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
};
