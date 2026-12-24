import { rolldown } from '../../../../node_modules/rolldown/dist/index.mjs';
const b = await rolldown({ input: new URL('../src/main.js', import.meta.url).pathname, resolve: { alias: { three: new URL('../../../../node_modules/three/build/three.module.js', import.meta.url).pathname } }, platform: 'browser', plugins: [{ name: 't', resolveId(id) { if (id.startsWith('three/examples')) return new URL('../../../../node_modules/' + id, import.meta.url).pathname; } }] });
await b.write({ file: new URL('../game.js', import.meta.url).pathname, format: 'iife', minify: true }); console.log('built');
