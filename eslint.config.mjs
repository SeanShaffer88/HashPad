// ESLint flat config. The app is dependency-free classic scripts.
// Each app file is an IIFE that publishes one global. Cross-file globals
// are listed here so lint can check real references without a build step.
import js from '@eslint/js'

const browserGlobals = {
  window: 'readonly',
  document: 'readonly',
  navigator: 'readonly',
  location: 'readonly',
  history: 'readonly',
  localStorage: 'readonly',
  indexedDB: 'readonly',
  crypto: 'readonly',
  fetch: 'readonly',
  URL: 'readonly',
  Blob: 'readonly',
  File: 'readonly',
  FileReader: 'readonly',
  FormData: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  CompressionStream: 'readonly',
  DecompressionStream: 'readonly',
  BroadcastChannel: 'readonly',
  DOMParser: 'readonly',
  Image: 'readonly',
  createImageBitmap: 'readonly',
  requestAnimationFrame: 'readonly',
  cancelAnimationFrame: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  queueMicrotask: 'readonly',
  structuredClone: 'readonly',
  btoa: 'readonly',
  atob: 'readonly',
  confirm: 'readonly',
  prompt: 'readonly',
  alert: 'readonly',
  addEventListener: 'readonly',
  getComputedStyle: 'readonly',
  module: 'writable',
  Scratchpad: 'readonly',
  Workspace: 'readonly',
  HashVault: 'readonly',
  HashTools: 'readonly',
  HashDiff: 'readonly',
  HashCalc: 'readonly',
  HashBoard: 'readonly',
  HashExtras: 'readonly',
  HashViewer: 'readonly',
  HashSnapshots: 'readonly',
  HashAutoLock: 'readonly',
  HashWorkflow: 'readonly',
  HashClipper: 'readonly',
  HashStandalone: 'readonly',
  HashStandaloneExport: 'readonly',
  HashPadHost: 'readonly',
  ModulesUI: 'readonly',
  ToolkitUI: 'readonly',
  WorkflowUI: 'readonly',
  qrcodegen: 'readonly',
  jsQR: 'readonly'
}

const nodeGlobals = {
  require: 'readonly',
  module: 'writable',
  exports: 'writable',
  process: 'readonly',
  console: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
  Buffer: 'readonly',
  URL: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly'
}

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'vendor/**',
      'standalone-shell.js',
      'hashpad-clipper.user.js',
      'desktop/out/**'
    ]
  },
  {
    ...js.configs.recommended,
    files: ['*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: browserGlobals
    },
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' }
      ]
    }
  },
  {
    ...js.configs.recommended,
    files: ['scripts/**/*.cjs', 'tests/**/*.cjs', 'tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: nodeGlobals
    },
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' }
      ]
    }
  },
  {
    files: ['eslint.config.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module' }
  }
]
