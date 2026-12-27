// Package all source, fonts, icons, audio and Three.js into one offline HTML file.
// Run with Node 20 or later. No third-party Node modules are required.
const fs = require('node:fs');
process.chdir(__dirname);
const read = path => fs.readFileSync(path, 'utf8');
const base64 = bytes => Buffer.from(bytes).toString('base64');
const uri = (bytes, type = 'text/javascript') => 'data:' + type + ';base64,' + base64(bytes);
const rewrite = code => code.replaceAll('./three.core.min.js', 'three/core')
  .replace(/from\s*'\.\/(\w+)\.mjs'/g, "from 'av/$1'");
const imports = {
  'three/core': uri(read('vendor/three.core.min.js')),
  three: uri(rewrite(read('vendor/three.module.min.js')))
};
const source = name => rewrite(read('src/' + name + '.mjs'));
const audio = base64(fs.readFileSync('assets/road.pcm'));
const icons = JSON.stringify(JSON.parse(read('assets/icons.json')));
for (const name of ['sim','lab','scan','sound','vehicle','data','render','world','geometry']) {
  imports['av/' + name] = uri(source(name).replace('__ROAD__', () => audio));
}
const code = '<script type="importmap">' + JSON.stringify({imports}) + '</script>' +
  '<script type="module">' + source('app').replace('__ICONS__', () => icons) + '</script>';
let css = read('src/style.css') + read('src/lab.css');
for (const font of ['inter', 'space']) {
  css = css.replace('__' + font.toUpperCase() + '__', () =>
    uri(fs.readFileSync('assets/' + font + '.woff2'), 'font/woff2'));
}
const license = read('vendor/licenses.txt');
const output = read('src/ui.html')
  .replace('/*STYLES*/', () => css)
  .replace('<!--CODE-->', () => code + '\n<!-- Third-party licenses\n' + license + '\n-->');
fs.writeFileSync('Auvron.html', output);
console.log('Built Auvron.html');
