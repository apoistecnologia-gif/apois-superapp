// Read-only history labels: duration_min is the route forecast, not telemetry.
export function forecastMinutes(value:unknown):number|null {
  if(typeof value!=="number" && typeof value!=="string") return null;
  if(typeof value==="string" && !value.trim()) return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>=0?n:null;
}
export function formatForecast(value:unknown):string {
  const n=forecastMinutes(value);
  return n===null?"—":Math.round(n)+" min";
}
export function recordedInterval(status:unknown,start:unknown,end:unknown):number|null {
  if(status!=="finalizada"&&status!=="completed") return null;
  if(typeof start!=="string"||typeof end!=="string"||!start.trim()||!end.trim()) return null;
  const a=Date.parse(start), b=Date.parse(end);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return null;
  return (b-a)/1000;
}
export function formatRecordedInterval(seconds:number|null):string {
  if(seconds===null||!Number.isFinite(seconds)||seconds<0)return "—";
  const total=Math.floor(seconds);
  if(total<60)return total+" s";
  const mins=Math.floor(total/60), remainder=total%60;
  return mins+" min"+(remainder?" "+remainder+" s":"");
}
export function intervalNeedsCaution(seconds:number|null,forecast:unknown):boolean {
  const n=forecastMinutes(forecast);
  if(seconds===null)return true;
  if(seconds<60)return true;
  if(n===null)return true;
  const predicted=n*60, high=Math.max(seconds,predicted), low=Math.min(seconds,predicted);
  return high-low>=600 && high>=2*low;
}
