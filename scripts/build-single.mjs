// Baut die ganze App in eine einzige HTML-Datei: dist/schlafwelle.html
// (CSS, JavaScript und Icon eingebettet). Ohne Abhängigkeiten: node scripts/build-single.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IMPORT_RE = /^import\s*\{([\s\S]*?)\}\s*from\s*'(.+?)';/gm;
const key = (file) => relative(root, file);

// Module in Abhängigkeits-Reihenfolge sammeln.
const order = [];
const seen = new Set();
function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  for (const m of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) visit(resolve(dirname(file), m[2]));
  order.push(file);
}
visit(join(root, 'js/app.js'));

function wrap(file) {
  const exported = [];
  let src = readFileSync(file, 'utf8').replace(IMPORT_RE, (_, names, spec) => {
    const target = JSON.stringify(key(resolve(dirname(file), spec)));
    return `const {${names.replace(/\s+as\s+/g, ': ')}} = __mod[${target}];`;
  });
  src = src.replace(/^export\s+(async\s+function|function|class|const|let)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
    exported.push(name);
    return `${kind} ${name}`;
  });
  if (/^\s*(export|import)\s/m.test(src)) throw new Error(`Nicht unterstützte import/export-Form in ${key(file)}`);
  return `// ---- ${key(file)} ----\n__mod[${JSON.stringify(key(file))}] = (() => {\n${src}\nreturn { ${exported.join(', ')} };\n})();`;
}

const js = `(() => {\nconst __mod = {};\n${order.map(wrap).join('\n\n')}\n})();`.replace(/<\/script/gi, '<\\/script');
const css = readFileSync(join(root, 'css/style.css'), 'utf8');
const icon = `data:image/svg+xml;base64,${Buffer.from(readFileSync(join(root, 'icons/icon.svg'))).toString('base64')}`;

let html = readFileSync(join(root, 'index.html'), 'utf8');
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error(`Nicht gefunden in index.html: ${from}`);
  html = html.replace(from, () => to);
};
swap('  <link rel="manifest" href="manifest.webmanifest">\n', '');
swap('  <link rel="apple-touch-icon" href="icons/icon-180.png">\n', '');
swap('href="icons/icon.svg"', `href="${icon}"`);
swap('<link rel="stylesheet" href="css/style.css">', `<style>\n${css}</style>`);
swap('<script type="module" src="js/app.js"></script>', `<script>\n${js}\n</script>`);

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/schlafwelle.html'), html);
console.log(`dist/schlafwelle.html: ${order.length} Module, ${(html.length / 1024).toFixed(0)} KB`);
