module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@react-native-async-storage|@reduxjs/toolkit|react-redux|immer)/)',
  ],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/supabase/'],
};
