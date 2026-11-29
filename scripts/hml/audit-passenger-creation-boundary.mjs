// Read-only inventory of generated Corridas TypeScript; not a deployment gate by itself.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join,relative,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.cwd()),'.work/corridas'));
const ts=createRequire(join(root,'package.json'))('typescript');
const source=join(root,'src');
const sha=s=>createHash('sha256').update(s).digest('hex');
const calls=[],references=[],dynamic=[];
function scan(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const file=join(dir,entry.name);
  if(entry.isDirectory()){scan(file);continue;}
  if(!entry.isFile()||!/\.[cm]?tsx?$/.test(file)||/\.d\.ts$/.test(file))continue;
  const raw=readFileSync(file,'utf8'),unit=ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true);
  const location=n=>({file:relative(root,file),line:unit.getLineAndCharacterOfPosition(n.getStart(unit)).line+1});
  const lit=n=>n&&(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))?n.text:null;
  function action(n){
   if(!n||!ts.isObjectLiteralExpression(n))return 'unresolved';
   const body=n.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(unit).replace(/['"]/g,'')==='body');
   if(!body||!ts.isObjectLiteralExpression(body.initializer))return 'payload-variable';
   const a=body.initializer.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(unit).replace(/['"]/g,'')==='action');
   return a?lit(a.initializer)??'dynamic-action':'unspecified';
  }
  function visit(n){
   if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&['invoke','rpc'].includes(n.expression.name.text)){
    const method=n.expression.name.text,name=lit(n.arguments[0]);
    if(method==='invoke'&&name==='request-ride')calls.push({...location(n),action:action(n.arguments[1]),sha256:sha(raw)});
    else if(name===null)dynamic.push({...location(n),method,callee:n.expression.getText(unit),argument:n.arguments[0]?.getText(unit).slice(0,160)??null});
    else if(method==='rpc'&&/ride.*(create|request)|(create|request).*ride/i.test(name))calls.push({...location(n),action:'rpc:'+name,sha256:sha(raw)});
   }
   if((ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))&&n.text==='request-ride')references.push(location(n));
   ts.forEachChild(n,visit);
  }
  visit(unit);
 }
}
scan(source);
assert.ok(calls.length>=1,'No request-ride call found in actual generated app');
assert.ok(references.length>=1,'No literal request-ride reference found');
const result={format:'APOIS-HML-PASSENGER-CREATION-INVENTORY-v1',source:'generated restored Corridas',commit:process.env.GITHUB_SHA??null,activation:false,production:false,coverageComplete:false,calls,references,dynamicCalls:dynamic,limitations:['Inventory only: variable payloads and dynamic invocations require inspection.','No creation interlock or pilot activation is claimed.']};
writeFileSync(resolve(process.argv[3]),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log('APOIS_PASSENGER_CREATION_INVENTORY',JSON.stringify({calls,references,dynamicCount:dynamic.length,dynamicCalls:dynamic,coverageComplete:false}));
