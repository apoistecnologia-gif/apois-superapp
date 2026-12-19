// BHO982 / public compile-only QA. Do not forward log text, package names,
// paths, environment, exception strings, coordinates, URLs or untrusted codes.
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {dirname,basename,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Only fixed classifications are public. Unknown or mixed failures are final.
const blockers = [
  ['AUTH',/unauthori[sz]ed|forbidden|authentication failed|invalid credentials|proxy authentication required/i],
  ['MISSING',/could not find (?:[\w.-]+:|[\w.-]+\s*\(|any version)|artifact not found|resource missing|no cached version|offline mode/i],
  ['INTEGRITY',/dependency verification|checksum|signature verification|corrupt(?:ed)? (?:jar|archive)|zip END header/i],
  ['TLS',/PKIX|SSLHandshake|SSLPeerUnverified|certificate|TLS (?:handshake|protocol)|trust anchor/i],
  ['REPOSITORY',/no repositories are defined|insecure protocols|could not parse (?:POM|module)|repository [^\n]{0,160}disabled|metadata is invalid/i],
  ['CONFIG',/could not (?:compile|evaluate|create task|find method)|no matching variant|version conflict|inconsistent JVM|incompatible with|unsupported class file|SDK location not found|requires [^\n]{0,160}compileSdk|plugin [^\n]{0,256} was not found|build file [^\n]{1,256} line:/i],
  ['COMPILE',/compilation (?:failed|error)|cannot find symbol|\.java:\d+: error:|\.kt:\d+|incompatible types|(?:compile\w*(?:JavaWithJavac|Kotlin))['"]? FAILED/i],
  ['ANDROID',/manifest merger|resource linking failed|aar metadata issues|aapt2[^\n]{0,128}error|failed to process resources/i],
  ['TEST',/there were failing tests|tests completed, [1-9]\d* failed|test(?:Debug|Release)UnitTest FAILED/i],
  ['RUNNER',/daemon disappeared|daemon build cancelled|outofmemory|no space left|permission denied|could not lock|cannot lock|cache .* corrupt/i],
  ['MULTIPLE',/build completed with (?:[2-9]|\d\d+) failures|multiple build operations failed/i],
];
const hosts = [
  ['GOOGLE',/^(?:dl\.google\.com|maven\.google\.com|dl-ssl\.google\.com)$/i],
  ['CENTRAL',/^(?:repo\.maven\.apache\.org|repo1\.maven\.org)$/i],
  ['GRADLE',/^(?:plugins\.gradle\.org|plugins-artifacts\.gradle\.org|services\.gradle\.org|downloads\.gradle\.org|repo\.gradle\.org)$/i],
  ['JITPACK',/^jitpack\.io$/i],
];
const signal = [
  ['TIMEOUT',/sockettimeoutexception|connecttimeoutexception|connection timed out|read timed out|connect timed out/i],
  ['RESET',/connection reset(?: by peer)?|premature end of content-length delimited message|nohttpresponseexception/i],
  ['DNS_TEMP',/temporary failure in name resolution|EAI_AGAIN/i],
];
const temporary = new Set(['408','429','500','502','503','504']);
function classify(log){
  // Analyze the complete log, not a suffix that could hide a terminal error.
  const facts=new Set();
  const dependency=/could not (?:resolve|download|get resource|determine the dependencies)|cannot resolve external dependency|could not (?:GET|HEAD) ['"]https:\/\//i.test(log);
  if (dependency)facts.add('RESOLUTION');
  let block=false,network=false,publicGet=false,paired=false;
  const deny=tag=>{facts.add(tag);block=true;};
  for(const [name,pattern] of blockers)if(pattern.test(log))deny(name);
  for (const hit of log.matchAll(/(?:could not (?:GET|HEAD)|could not (?:get|download) resource|failed to (?:GET|HEAD))\s+['"]?(https?):\/\/([^\s/'"?#]+)/gi)){
    const host=hosts.find(([,pattern])=>pattern.test(hit[2]));
    if (!host || hit[1].toLowerCase()!=='https')deny('OTHER_REPOSITORY');
    else {
      publicGet=true;
      facts.add(host[0]);
      // Match a reason near the failed public fetch. Do not retry for a
      // timeout reported elsewhere, e.g. by a preceding test or task.
      const detail=log.slice(hit.index+hit[0].length,hit.index+hit[0].length+2048).split(/\n(?:> Task |\* What went wrong|Caused by: org\.gradle\.api\.)/,1)[0];
      const message=detail.replace(/^[^'"\s]*['"]?/, '');
      paired ||= signal.some(([,p])=>p.test(message)) || /(?:status code[: ]+|HTTP(?:\/\d(?:\.\d)?)?\s+)(408|429|500|502|503|504)\b/i.test(message);
    }
  }
  for(const hit of log.matchAll(/(?:status code[: ]+|HTTP(?:\/\d(?:\.\d)?)?\s+)([45]\d\d)\b/gi)){
    const code=hit[1];
    if(temporary.has(code)){facts.add('HTTP_'+code);network=true;}
    else deny(['400','401','403','404','407','410'].includes(code)?'HTTP_'+code:'HTTP_PERMANENT');
  }
  for(const [name,pattern] of signal)if(pattern.test(log)){facts.add(name);network=true;}
  if (/UnknownHostException|name or service not known/i.test(log)&&!facts.has('DNS_TEMP'))deny('DNS_UNCONFIRMED');
  if (/connection refused|network is unreachable/i.test(log))deny('UNREACHABLE');
  if(!facts.size)facts.add('UNCLASSIFIED');
  return {facts:[...facts],retry:dependency&&publicGet&&network&&paired&&!block};
}

function describe(result){
  return [...result.facts.map(tag=>'BHO982_GRADLE_DETAIL='+tag),
    'BHO982_GRADLE_DECISION='+(result.retry?'TRANSIENT':'STOP')].join('\n');
}
function selfTest(){
  const source="Could not resolve dependency. Could not GET 'https://repo.maven.apache.org/a/b?private=example'. ";
  const allowed=['Connection timed out','Read timed out','java.net.SocketTimeoutException','Connection reset by peer',
    'Temporary failure in name resolution','Received status code 408','Received status code 429 from server',
    'HTTP 500','HTTP/1.1 502','HTTP 503','HTTP 504'];
  const blocked=['HTTP 401','HTTP 403','HTTP 404','HTTP 407','HTTP 501','HTTP 599','Connection refused',
    'SSLHandshakeException','PKIX path building failed','checksum does not match','Could not find group:artifact:1',
    'No matching variant','Manifest merger failed','A.java:9: error:','There were failing tests','testReleaseUnitTest FAILED',
    'No space left on device','Gradle daemon disappeared','Build completed with 2 failures',
    'No repositories are defined','Unable to authenticate: Forbidden','Dependency verification failed',
    'Offline mode','UnknownHostException'];
  let count=0;
  const verify=(log,expected)=>{
    const result=classify(log);const message=describe(result);
    if(result.retry!==expected||!/^(BHO982_GRADLE_DETAIL=[A-Z0-9_]+\n)+BHO982_GRADLE_DECISION=(STOP|TRANSIENT)$/.test(message)||
      /private|example|\.java|https|[\/?@]/i.test(message))throw Error('unexpected decision');
    count++;
  };
  for(const kind of allowed)verify(source+kind,true);
  for(const kind of blocked)verify(source+'Read timed out. '+kind,false);
  for(const host of ['dl.google.com','plugins.gradle.org','jitpack.io'])verify(source.replace('repo.maven.apache.org',host)+'HTTP 502',true);
  for(const raw of ['','Could not resolve dependency',source,'Read timed out','Could not determine the dependencies: HTTP 502',
    source.replace('https:','http:')+'HTTP 503',source.replace('repo.maven.apache.org','example.invalid')+'Read timed out',
    source.replace('repo.maven.apache.org','repo.maven.apache.org.example.invalid')+'HTTP 429',
    source.replace('repo.maven.apache.org','example@repo.maven.apache.org')+'HTTP 502',
    source+"HTTP 429. Could not GET 'https://example.invalid/secret'",'Exception: unable to resolve private text',
    'Read timed out. '+source,source+'\n> Task :other FAILED\nConnection timed out',
    source.replace('a/b?private=example','a/b?text=SocketTimeoutException'),source+' '.repeat(2100)+'HTTP 503'])verify(raw,false);
  if(count!==53)throw Error('count');
  return count;
}
function main(){
  if(process.argv.length!==3)throw Error('arguments');
  const arg=process.argv[2];
  if(arg==='--self-test'){console.log('BHO982_DIAGNOSTIC_'+selfTest()+'_OK_NO_APK');return;}
  const tmp=realpathSync(process.env.RUNNER_TEMP),stat=lstatSync(arg);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||realpathSync(arg)!==arg||dirname(arg)!==tmp||
    !/^apois-native-gradle\.[0-9A-Za-z]{8}$/.test(basename(arg)))throw Error('log');
  const result=stat.size>16*1024*1024?{facts:['SIZE_LIMIT'],retry:false}:classify(readFileSync(arg,'utf8'));
  console.log(describe(result));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {main();}catch{console.error('BHO982_DIAGNOSTIC_FAILED');process.exitCode=1;}
}
