import '@testing-library/jest-dom'

// Polyfill TextEncoder/TextDecoder for Jest
const { TextEncoder, TextDecoder } = require('util');
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;

// Polyfill WebCrypto API for jest-environment-jsdom (which lacks crypto.subtle)
const { webcrypto } = require('crypto');
if (!global.crypto?.subtle) {
  Object.defineProperty(global, 'crypto', {
    value: webcrypto,
    writable: true,
    configurable: true,
  });
}

