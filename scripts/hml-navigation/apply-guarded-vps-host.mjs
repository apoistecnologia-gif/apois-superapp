// Apply solely to a disposable, pinned laboratory checkout, not the official app.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]??'');
if(!root.endsWith('/pinned-navigation-lab/labs/apois-navigation/android'))throw Error('disposable lab required');
const pkg=resolve(root,'probe/src/main/java/br/com/apois/navigation/lab');
const replace=(s,a,b)=>{if(s.split(a).length!==2)throw Error('anchor drift: '+a);return s.replace(a,()=>b)};
const prep=resolve(pkg,'NativeConfirmedRoutePreparation.kt'),host=resolve(pkg,'NativeConfirmedHost.kt');
let p=readFileSync(prep,'utf8'),h=readFileSync(host,'utf8');
p=replace(p,'    localFactory:NativeLocalRouteFactory?=null\n):Boolean{','    localFactory:NativeLocalRouteFactory?=null,\n    guardedFactory:NativeGuardedRouteFactory?=null\n):Boolean{');
p=replace(p,'if(!nativeRoutingModeMatches(localFactory!=null,localFactory!=null,issuer!=null))return false','if(!navigationModeMatches(localFactory!=null,guardedFactory!=null,localFactory!=null,guardedFactory!=null,issuer!=null))return false');
p=replace(p,'    }else ValhallaRouteClient(routeEndpoint,routeHost,RouteCapabilityScope(target,::current,checkNotNull(issuer)))','    }else if(guardedFactory!=null){\n        if(routeEndpoint.isNotEmpty()||routeHost.isNotEmpty()||verifyEvidence==null)return false\n        guardedFactory.open(target,::current)?:return false\n    }else ValhallaRouteClient(routeEndpoint,routeHost,RouteCapabilityScope(target,::current,checkNotNull(issuer)))');
h=replace(h,'    val discard:()->Unit={}\n)','    val discard:()->Unit={},\n    val guardedFactory:NativeGuardedRouteFactory?=null\n)');
h=replace(h,'    val readyForOpening:()->Boolean={true}\n)','    val readyForOpening:()->Boolean={true},\n    val guardedVpsOnly:Boolean=false\n)');
h=replace(h,'            if(config.localRoutingOnly){require(config.routeEndpoint.isEmpty()&&config.routeHost.isEmpty())}','            require(!(config.localRoutingOnly&&config.guardedVpsOnly))\n            if(config.localRoutingOnly||config.guardedVpsOnly){require(config.routeEndpoint.isEmpty()&&config.routeHost.isEmpty())}');
h=replace(h,'if(!nativeRoutingModeMatches(config.localRoutingOnly,grant.localFactory!=null,grant.issuer!=null))return@launch','if(!navigationModeMatches(config.localRoutingOnly,config.guardedVpsOnly,grant.localFactory!=null,grant.guardedFactory!=null,grant.issuer!=null))return@launch');
h=replace(h,'grant.verifyEvidence,grant.localFactory)','grant.verifyEvidence,grant.localFactory,grant.guardedFactory)');
// New source explicitly allowed only in guarded host preparation. Legacy
// capability/ offline hosts cannot adopt a confirmed pin under old semantics.
p=replace(p,'source in setOf(RoutingTargetSource.INDEPENDENT_GPS,RoutingTargetSource.INDEPENDENT_OSM)','source in setOf(RoutingTargetSource.INDEPENDENT_GPS,RoutingTargetSource.INDEPENDENT_OSM,RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE)');
p=replace(p,'    if(!target.usable()||target.identity!=expected)return false','    if(!target.usable()||target.identity!=expected)return false\n    if(target.source==RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE&&guardedFactory==null)return false');
const initial=resolve(pkg,'InitialRoutePolicy.kt'),scope=resolve(pkg,'RouteCapabilityScope.kt');
let i=readFileSync(initial,'utf8'),c=readFileSync(scope,'utf8');
i=replace(i,'INDEPENDENT_GPS, INDEPENDENT_OSM, GOOGLE, UNKNOWN','INDEPENDENT_GPS, INDEPENDENT_OSM, GOOGLE, UNKNOWN, CONFIRMED_PIN_OSM_ROUTE');
i=replace(i,'source in setOf(RoutingTargetSource.INDEPENDENT_GPS,RoutingTargetSource.INDEPENDENT_OSM) &&','source in setOf(RoutingTargetSource.INDEPENDENT_GPS,RoutingTargetSource.INDEPENDENT_OSM,RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE) &&');
c=replace(c,'target.usable(region)&&region.contains(origin)','target.source!=RoutingTargetSource.CONFIRMED_PIN_OSM_ROUTE&&target.usable(region)&&region.contains(origin)');
writeFileSync(initial,i);writeFileSync(scope,c);
writeFileSync(prep,p);writeFileSync(host,h);
console.log('GUARDED_VPS_HOST_COMPOSITION_DISPOSABLE_ONLY');
