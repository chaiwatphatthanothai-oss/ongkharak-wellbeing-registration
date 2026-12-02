import {build, transform} from 'esbuild';
import {readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
const dir = 'build/apps-script'; mkdirSync(dir,{recursive:true});
let sql = readFileSync('node_modules/sql.js/dist/sql-asm.js','utf8');
// sql.js 1.13's asm factory is synchronous, but its Emscripten loader awaits it.
// Apps Script entry points must return synchronously: bypass only that async wrapper.
const needle = 'return a((await Za(b)).instance)';
if (sql.split(needle).length !== 2) throw Error('sql.js loader changed; review synchronous adapter');
sql = sql.replace(needle,'return a(new Ka(b))');
writeFileSync(dir+'/SqlEngine.js',(await transform(sql,{target:'es2019',legalComments:'inline',minify:true})).code);
const result = await build({entryPoints:['cloud/entry.mjs'],bundle:true,write:false,format:'iife',globalName:'CloudApp',platform:'neutral',target:'es2019',minify:false,
 plugins:[{name:'portable-service',setup(b){ b.onResolve({filter:/\.\/(db|security)\.mjs$/},args => {
 if (args.importer.endsWith('/server/service.mjs')) return {path:resolve('cloud',args.path)};
 }); }}]});
const polyfill = `if(typeof TextEncoder==='undefined'){globalThis.TextEncoder=class {encode(s){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0));}};}\n`;
writeFileSync(dir+'/Code.js',polyfill + result.outputFiles[0].text + '\nfunction doGet(e){return CloudApp.get(e);}\nfunction doPost(e){return CloudApp.post(e);}\n');
writeFileSync(dir+'/appsscript.json',JSON.stringify({timeZone:'Asia/Bangkok',exceptionLogging:'STACKDRIVER',runtimeVersion:'V8',dependencies:{enabledAdvancedServices:[{userSymbol:'Sheets',serviceId:'sheets',version:'v4'}]},oauthScopes:['https://www.googleapis.com/auth/spreadsheets'],webapp:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'}},null,2));
copyFileSync('node_modules/sql.js/LICENSE','cloud/SQLJS-LICENSE.txt');
console.log('Built Google Apps Script bundle');
