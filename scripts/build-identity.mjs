import {execFileSync} from 'node:child_process';
import {version} from 'esbuild';
import {developmentVersions} from './dev-version.mjs';
import {buildKey,fileHash,validIdentity} from '../src/server/build-identity.ts';

export function buildIdentity(product){
 const {commit,dirty,sequence,products}=developmentVersions();
 const tree=execFileSync('git',['--no-replace-objects','rev-parse','--verify','HEAD^{tree}'],{encoding:'utf8'}).trim();
 const fields={format:1,product,...products[product],commit,tree,dirty,sequence,
  source:sequence===null?'development':'main-first-parent',lockSha256:fileHash('package-lock.json'),
  node:process.version,esbuild:version,platform:process.platform,arch:process.arch};
 const identity={...fields,buildId:buildKey(fields)};
 if(!validIdentity(identity,product))throw Error('Incomplete '+product+' build identity');
 return identity;
}

export function checkInputs(identity){
 if(buildIdentity(identity.product).buildId!==identity.buildId)throw Error('Build inputs changed');
}
