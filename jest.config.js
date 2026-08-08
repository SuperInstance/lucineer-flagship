module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  moduleNameMapper: {
    '^(\\.{1,2}/.+)\\.ts$': '$1'
  },
  transform: {
    '\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }]
  }
};
