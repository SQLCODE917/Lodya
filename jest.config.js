/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  collectCoverage: false,
  coverageDirectory: "coverage/legacy",
  coverageThreshold: {
    global: {
      statements: 75,
      branches: 61,
      functions: 66,
      lines: 73,
    },
  },
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: ["**/*.test.ts"],
  modulePathIgnorePatterns: ["<rootDir>/build/", "<rootDir>/dist/"],
};
