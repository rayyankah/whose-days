// Offline checks that need no Atlassian login (forge lint does):
//  1. full manifest validation with the Forge CLI's own validator
//  2. type-check of the Jira page against the UI Kit prop types (catches bad props/tokens)
// Run: node scripts/check-forge.cjs   (needs the global Forge CLI: npm install -g @forge/cli)
const path = require('path');
const fs = require('fs');

const cliModules = process.env.FORGE_CLI_MODULES ||
  path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@forge', 'cli', 'node_modules');
if (!fs.existsSync(cliModules)) {
  console.error(`Forge CLI modules not found at ${cliModules}. Set FORGE_CLI_MODULES.`);
  process.exit(2);
}
process.chdir(path.join(__dirname, '..'));

(async () => {
  let failed = false;
  const manifest = require(path.join(cliModules, '@forge', 'manifest'));
  const r = await manifest.validate(false, 'manifest.yml');
  for (const e of r.errors || []) console.log(`manifest ${e.level} ${e.line || ''}:${e.column || ''} ${e.message}`);
  console.log(`manifest: ${r.success ? 'valid' : 'INVALID'}`);
  if (!r.success) failed = true;

  const ts = require(path.join(cliModules, 'typescript'));
  const program = ts.createProgram(['src/frontend/index.jsx', 'src/frontend/panel.jsx', 'src/frontend/newOrderForm.jsx', 'src/frontend/pasteOrders.jsx', 'src/graph/records.js', 'src/graph/connector.js'], {
    allowJs: true, checkJs: true, noEmit: true, skipLibCheck: true,
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true, types: [],
  });
  const diags = ts.getPreEmitDiagnostics(program).filter((d) => d.file && (d.file.fileName.includes('src/frontend') || d.file.fileName.includes('src/graph')));
  for (const d of diags) {
    const p = d.file.getLineAndCharacterOfPosition(d.start);
    console.log(`page ${p.line + 1}:${p.character + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
  }
  console.log(`page: ${diags.length ? `${diags.length} problem(s)` : 'type-checks clean'}`);
  if (diags.length) failed = true;
  process.exit(failed ? 1 : 0);
})();
