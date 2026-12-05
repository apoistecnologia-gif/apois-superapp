import test from 'node:test';
import assert from 'node:assert/strict';
import {signupLegalMetadata} from './signup-legal-metadata.ts';
const versions={terms:'synthetic-terms-hml',privacy:'synthetic-privacy-hml'};
test('only explicit boolean consent and two independent versions',()=>{
 assert.deepEqual(signupLegalMetadata(true,versions),{terms_accepted:true,privacy_accepted:true,terms_version:versions.terms,privacy_version:versions.privacy,legal_acceptance_source:'passenger_signup'});
 for(const bad of [false,null,undefined,'true',1,{},[]])assert.throws(()=>signupLegalMetadata(bad,versions),/passenger_legal_acceptance_required/);
});
test('missing, malformed and ambiguous version configuration is fail-closed',()=>{
 for(const v of [null,undefined,[],{}, {terms:'x'}, {privacy:'y'}, {...versions,terms:123},{...versions,privacy:[]},{...versions,terms:''},{...versions,terms:'  '},{...versions,privacy:' x'},{...versions,terms:'x\nz'},{...versions,privacy:'a'.repeat(41)},{...versions,terms:null},{...versions,extra:true}])assert.throws(()=>signupLegalMetadata(true,v));
 assert.equal(signupLegalMetadata(true,{terms:'a'.repeat(40),privacy:'b'}).terms_version.length,40);
});
