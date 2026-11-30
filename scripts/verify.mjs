import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readdirSync} from 'node:fs';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(command,args)=>execFileSync(command,args,{cwd:root,stdio:'inherit'});
run('moon',['version','--all']);
run('moon',['fmt','--check']);
run('moon',['info']);
run('git',['diff','--exit-code','--','*.mbti']);
for(const target of ['js','wasm-gc']) {
  for(const command of ['check','build','test'])run('moon',[command,'--target',target,'--deny-warn']);
  for(const example of ['basic','editor','transaction','standards'])run('moon',['run',`examples/${example}`,'--target',target]);
}
run(process.execPath,['scripts/build.mjs']);
const tests=readdirSync(new URL('../tests/',import.meta.url)).filter(name=>name.endsWith('.test.mjs')).sort().map(name=>'tests/'+name);
run(process.execPath,['--test',...tests]);
run(process.execPath,['scripts/check-consumer.mjs']);
run(process.env.PYTHON??'python',['scripts/check-mooncake.py']);
if(process.argv.includes('--browser'))run(process.execPath,['tests/browser.mjs']);
console.log('MoonJSONC verification completed.');
