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
const calls=[],references=[],dynamic=[],pinReads=[],otherCalls=[],indirect=[],tableWrites=[];
function scan(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const file=join(dir,entry.name);
  if(entry.isDirectory()){scan(file);continue;}
  if(!entry.isFile()||!/\.[cm]?tsx?$/.test(file)||/\.d\.ts$/.test(file))continue;
  const raw=readFileSync(file,'utf8'),unit=ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true);
  const location=n=>({file:relative(root,file),line:unit.getLineAndCharacterOfPosition(n.getStart(unit)).line+1});
  const unwrap=n=>{while(n&&(ts.isAsExpression(n)||ts.isTypeAssertionExpression(n)||ts.isParenthesizedExpression(n)||ts.isNonNullExpression(n)||ts.isSatisfiesExpression(n)))n=n.expression;return n;};
  const lit=n=>{n=unwrap(n);return n&&(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))?n.text:null;};
  const property=n=>ts.isPropertyAccessExpression(n)?n.name.text:ts.isElementAccessExpression(n)?lit(n.argumentExpression):null;
  function action(n){
   if(!n||!ts.isObjectLiteralExpression(n))return 'unresolved';
   const body=n.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(unit).replace(/['"]/g,'')==='body');
   if(!body||!ts.isObjectLiteralExpression(body.initializer))return 'payload-variable';
   const a=body.initializer.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(unit).replace(/['"]/g,'')==='action');
   return a?lit(a.initializer)??'dynamic-action':'unspecified';
  }
  function visit(n){
   if(ts.isCallExpression(n)&&['invoke','rpc'].includes(property(n.expression))){
    const method=property(n.expression),name=lit(n.arguments[0]);
    if(method==='invoke'&&name==='request-ride')calls.push({...location(n),action:action(n.arguments[1]),sha256:sha(raw)});
    else if(name===null)dynamic.push({...location(n),method,callee:n.expression.getText(unit),argument:n.arguments[0]?.getText(unit).slice(0,160)??null});
    else if(method==='rpc'&&/ride.*(create|request)|(create|request).*ride/i.test(name))calls.push({...location(n),action:'rpc:'+name,sha256:sha(raw)});
    else if(method==='rpc'&&name==='get_passenger_ride_security_code'&&relative(root,file)==='src/routes/_authenticated.corrida.$rideId.tsx')pinReads.push({...location(n),name,sha256:sha(raw)});
    else otherCalls.push({...location(n),method,name});
   }
   if(['invoke','rpc'].includes(property(n))&&!(ts.isCallExpression(n.parent)&&n.parent.expression===n))indirect.push({...location(n),method:property(n)});
   if(ts.isCallExpression(n)&&['insert','upsert','update','delete'].includes(property(n.expression))){
    let expr=n.expression.expression;
    while(expr&&(ts.isCallExpression(expr)||ts.isPropertyAccessExpression(expr)||ts.isElementAccessExpression(expr))){
     if(ts.isCallExpression(expr)&&property(expr.expression)==='from'){
      const table=lit(expr.arguments[0]);
      if(table===null||table==='rides')tableWrites.push({...location(n),method:property(n.expression),table});
      break;
     }
     expr=expr.expression;
    }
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
// Classify the observed exact call sites by their client-side contract, not
// by a substring of an RPC name. This is evidence of intent, not proof of
// deployed server semantics or exhaustive alias/HTTP transport coverage.
const reviewed=new Map([
 ['src/components/ApoisCaseCenter.tsx|rpc|apois_case_register_evidence','support-evidence'],
 ['src/components/ApoisCaseCenter.tsx|rpc|apois_open_ride_case','support-case'],
 ['src/components/ApoisCaseCenter.tsx|rpc|apois_case_reply','support-reply'],
 ['src/components/map/PassengerDemandSharing.tsx|rpc|apois_passenger_presence_stop','presence-stop'],
 ['src/components/map/PassengerDemandSharing.tsx|rpc|apois_passenger_presence_ping','presence-ping'],
 ['src/components/profile/PassengerAccountDeletion.tsx|rpc|request_own_account_deletion','account-deletion'],
 ['src/components/rides/active/PassengerDriverRating.tsx|rpc|rate_passenger_ride','rating'],
 ['src/hooks/maps/use-nearby-passenger-drivers.ts|rpc|apois_nearby_driver_presence','driver-presence-read'],
 ['src/hooks/rides/use-passenger-arrival-estimate.ts|invoke|passenger-routes-compute','arrival-estimate'],
 ['src/hooks/rides/use-ride-request.tsx|invoke|cancel-ride','cancel-existing'],
 ['src/hooks/use-pickup-address.tsx|invoke|google-maps-address','address-lookup'],
 ['src/services/geocoding/geocoding-service.ts|invoke|google-maps-address','address-lookup'],
 ['src/services/places/places-service.ts|invoke|google-maps-address','address-lookup'],
 ['src/services/pricing/pricing-service.ts|invoke|passenger-pricing-estimate','price-estimate'],
 ['src/services/push/push-service.ts|rpc|register_notification_token','push-register'],
 ['src/services/push/push-service.ts|rpc|deactivate_notification_token','push-deactivate'],
 ['src/services/rides/ride-request-service.ts|invoke|cancel-ride','cancel-existing'],
 ['src/services/routes/route-service.ts|invoke|passenger-routes-compute','route-compute']
]);
const classified=otherCalls.map(c=>({...c,clientPurpose:reviewed.get([c.file,c.method,c.name].join('|'))??'unreviewed'}));
const unexpectedOtherCalls=classified.filter(c=>c.clientPurpose==='unreviewed');
const observedKeys=new Set(otherCalls.map(c=>[c.file,c.method,c.name].join('|')));
const missingReviewedCalls=[...reviewed.keys()].filter(k=>!observedKeys.has(k));
const result={format:'APOIS-HML-PASSENGER-CREATION-INVENTORY-v3',source:'generated restored Corridas',commit:process.env.GITHUB_SHA??null,activation:false,production:false,coverageComplete:false,calls,references,dynamicCalls:dynamic,pinReads,otherCalls:classified,unexpectedOtherCalls,missingReviewedCalls,indirectReferences:indirect,potentialRideWrites:tableWrites,limitations:['Inventory only: variable payloads, other RPCs, aliases, external transports and direct table writes require inspection.','PIN classification is based on the versioned SQL contract, not deployed RPC verification.','No complete creation coverage or pilot activation is claimed.']};
writeFileSync(resolve(process.argv[3]),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log('APOIS_PASSENGER_CREATION_INVENTORY',JSON.stringify({calls,references,dynamicCount:dynamic.length,dynamicCalls:dynamic,pinReads,otherCallCount:otherCalls.length,otherCalls:classified,unexpectedOtherCalls,missingReviewedCalls,indirectReferences:indirect,potentialRideWrites:tableWrites,coverageComplete:false}));
