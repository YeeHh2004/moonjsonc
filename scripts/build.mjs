import {execFileSync} from 'node:child_process';
import {mkdirSync, copyFileSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
const versionText = execFileSync('moon', ['version','--all'], {cwd:root,encoding:'utf8'});
const compilerVersion = execFileSync('moonc',['-v'],{cwd:root,encoding:'utf8'}).trim();
const toolchain = /^(?:moonc )?v(\S+)/.exec(compilerVersion)?.[1];
if (!toolchain) throw new Error(`Cannot identify the active MoonBit compiler: ${compilerVersion}`);
const core = join(process.env.MOON_HOME || join(homedir(),'.moon'),'lib','core');
const coreVersion = /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(join(core,'moon.mod'),'utf8'))?.[1];
if (!coreVersion) throw new Error(`Cannot identify the active MoonBit core in ${core}`);
const readCore = name => readFileSync(join(core,name),'utf8').replaceAll('\r\n','\n');
const coreNotice = readCore('NOTICE'), coreLicense = readCore('LICENSE');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
console.log(versionText.trim());
// New toolchains are checked by real compilation, not rejected by version.
execFileSync('moon',['build','--target','js','--release','--deny-warn'],{cwd:root,stdio:'inherit'});
const web = new URL('../web/', import.meta.url);
mkdirSync(web,{recursive:true});
copyFileSync(new URL('../_build/js/release/build/bridge/bridge.js',import.meta.url),new URL('moonjsonc.mjs',web));
copyFileSync(new URL('../LICENSE',import.meta.url),new URL('LICENSE.txt',web));
writeFileSync(new URL('THIRD-PARTY-NOTICES.txt',web), coreNotice+'\n'+coreLicense);
let sourceCommit = null, dirty = null;
try {
  sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  dirty=!!execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'}).trim();
} catch {} // Source archives may not contain a .git directory.
writeFileSync(new URL('build-info.json',web),JSON.stringify({version,toolchain,compilerVersion,coreVersion,moonVersion:versionText.trim(),sourceCommit,dirty,coreNoticeSha256:sha256(coreNotice),coreLicenseSha256:sha256(coreLicense),engineSha256:sha256(readFileSync(new URL('moonjsonc.mjs',web)))},null,2)+'\n');
console.log('Built MoonBit JSONC engine and license notices.');
