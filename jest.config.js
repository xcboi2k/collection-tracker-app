/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',

  testMatch: [
    '**/__tests__/**/*.test.[jt]s?(x)',
    '**/?(*.)+(spec|test).[jt]s?(x)',
  ],

  testPathIgnorePatterns: [
    '/node_modules/',
    '/android/',
    '/ios/',
  ],

  collectCoverageFrom: [
    'backend/database/**/*.{ts,tsx}',
    'backend/hooks/**/*.{ts,tsx}',
    '!backend/database/index.ts',
    '!**/*.d.ts',
  ],

  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'html', 'lcov'],

  reporters: [
    'default',
    '<rootDir>/jest-report-reporter.js',
  ],

  clearMocks: true,
  restoreMocks: true,
};