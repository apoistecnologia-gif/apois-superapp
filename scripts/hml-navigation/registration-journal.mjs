// Pending registration journal: no CPF, password, document contents or paths.
const prefix="apois.driver.registration.pending.v1:";
const validId=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const validAttempt=value=>typeof value==="string"&&/^[0-9a-f]{32}$/i.test(value);
export const pendingMessage="Existe um envio de cadastro sem confirmação. Acesse seu perfil para conferir o status ou procure o suporte APOIS antes de reenviar.";
export const storageMessage="Não foi possível guardar a confirmação deste cadastro neste aparelho. Nenhum novo envio foi iniciado. Confira o acesso ao armazenamento do aplicativo.";
export function registrationJournal(storage,accountId){
 if(!validId(accountId))throw Error(storageMessage);
 const key=prefix+accountId.toLowerCase();
 const read=()=>{try{return storage.getItem(key)}catch{throw Error(storageMessage)}};
 const assertClear=()=>{if(read()!==null)throw Error(pendingMessage)};
 const begin=attempt=>{
  if(!validAttempt(attempt))throw Error(storageMessage);
  assertClear();
  try{storage.setItem(key,attempt)}catch{throw Error(storageMessage)}
  if(read()!==attempt)throw Error(storageMessage);
 };
 const assertOwned=attempt=>{
  if(!validAttempt(attempt)||read()!==attempt)throw Error(pendingMessage);
 };
 const finish=attempt=>{
  if(!validAttempt(attempt))throw Error(storageMessage);
  const current=read();
  if(current!==attempt)return false;
  try{storage.removeItem(key)}catch{throw Error(storageMessage)}
  return read()===null;
 };
 return {assertClear,begin,assertOwned,finish};
}
