// Candidate client contract only. Version approval belongs to the server;
// no default versions, no inference from Google, no terms published here.
export type LegalVersions={terms:string;privacy:string};
export function signupLegalMetadata(accepted:unknown,versions:unknown){
 if(accepted!==true||!versions||typeof versions!=='object'||Array.isArray(versions))throw Error("passenger_legal_acceptance_required");
 const v=versions as Record<string,unknown>;
 const valid=(s:unknown):s is string=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=40&&!/[\u0000-\u001f\u007f-\u009f]/.test(s);
 if(Object.keys(v).length!==2||!valid(v["terms"])||!valid(v["privacy"]))throw Error("passenger_legal_versions_unavailable");
 return {terms_accepted:true,privacy_accepted:true,terms_version:v["terms"],privacy_version:v["privacy"],legal_acceptance_source:"passenger_signup"} as const;
}
