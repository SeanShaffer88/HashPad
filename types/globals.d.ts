// Cross-file globals for the classic-script app.
// Each app file is an IIFE that publishes one global with this name.
// The shapes stay loose on purpose. The wire modules validate at run time.
export {}

declare global {
  var Scratchpad: any
  var Workspace: any
}
