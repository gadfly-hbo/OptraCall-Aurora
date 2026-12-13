import { parse } from '@babel/parser';
import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve, relative, dirname, sep, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

async function filesUnder(path) {
  const files = [];
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const child = resolve(path, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Source symlinks are outside the checked boundary.');
    if (entry.isDirectory()) files.push(...await filesUnder(child));
    else if (/\.[cm]?[jt]sx?$/.test(entry.name)) files.push(child);
  }
  return files;
}

export async function inspectBoundaries(root) {
  const sourceRoot = resolve(root, 'src');
  const problems = [];
  for (const file of await filesUnder(sourceRoot)) {
    const path = relative(sourceRoot, file).split(sep).join('/');
    const layer = path.split('/')[0];
    const tree = parse(await readFile(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'], createImportExpressions: true });
    const imports = [];
    const visit = (node) => {
      if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source) imports.push(node.source);
      if (node.type === 'TSExternalModuleReference') imports.push(node.expression);
      if (node.type === 'MemberExpression' && ['getBuiltinModule','createRequire'].includes(node.property?.name ?? node.property?.value)) {
        problems.push(`${path}: alternate module loading is outside the Host contract`);
      }
      if (node.type === 'ImportExpression' || node.type === 'TSImportType') {
        const source = node.source ?? node.argument;
        if (source?.type !== 'StringLiteral') problems.push(`${path}: computed module loading is not checked`);
        else imports.push(source);
      }
      if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'require') {
        if (node.arguments.length !== 1 || node.arguments[0]?.type !== 'StringLiteral') problems.push(`${path}: computed module loading is not checked`);
        else imports.push(node.arguments[0]);
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) { for (const child of value) if (child?.type) visit(child); }
        else if (value?.type) visit(value);
      }
    };
    visit(tree);
    for (const node of imports) {
      if (node.type !== 'StringLiteral') continue;
      const specifier = node.value;
      if (isAbsolute(specifier) || (/^[a-z][a-z0-9+.-]*:/i.test(specifier) && !specifier.startsWith('node:'))) {
        problems.push(`${path}: absolute or URL module imports are outside the checked source boundary: ${specifier}`);
        continue;
      }
      if (path === 'server/pi/sdk.ts' && specifier === '@earendil-works/pi-coding-agent') continue;
      if (/^@(mariozechner|earendil-works)\/pi-/i.test(specifier) || ['node:module','module','semantica'].includes(specifier)) {
        problems.push(`${path}: ${specifier} is outside the approved integration contract`);
        continue;
      }
      if (specifier.startsWith('.')) {
        const target = resolve(dirname(file), specifier);
        const targetPath = relative(sourceRoot, target).split(sep).join('/');
        const targetLayer = targetPath.split('/')[0];
        const privatePi = targetPath.startsWith('server/pi/') && targetPath !== 'server/pi/port.ts';
        const hostEntry = path === 'server/local-host.ts' && targetPath === 'server/pi/host.ts';
        if (privatePi && !hostEntry && !path.startsWith('server/pi/')) {
          problems.push(`${path}: only Host can bind Pi resources: ${specifier}`);
        } else if (targetPath.startsWith('../') || targetPath === '..' || !['client', 'server', 'shared'].includes(targetLayer) || (targetLayer !== layer && targetLayer !== 'shared')) {
          problems.push(`${path}: forbidden relative import ${specifier}`);
        } else {
          try { if (!(await stat(target)).isFile()) throw new Error(); }
          catch { problems.push(`${path}: unresolved import ${specifier}`); }
        }
      } else if (layer === 'shared' || (layer === 'client'
        && !['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'].includes(specifier)
        // I03B FE06: the reviewed lexer-to-React leaf alone owns these browser libraries.
        && !(path === 'client/markdown.tsx' && ['marked', 'marked-cjk-friendly'].includes(specifier)))) {
        problems.push(`${path}: forbidden platform/dependency import ${specifier}`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const problems = await inspectBoundaries(process.cwd());
  if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
  else console.log('Source layer and current SDK-import boundaries passed.');
}
