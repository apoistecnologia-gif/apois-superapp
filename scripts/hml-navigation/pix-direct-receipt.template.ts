export type ReceiptResult={ride_id:string;payment_method:"pix_direct";payment_status:"paid";confirmation:"driver_declared";amount:number;reused:boolean};
type Rpc=(name:string,args:{_ride_id:string})=>PromiseLike<{data:unknown;error:unknown}>;
export async function confirmDirectPixReceipt(id:string,rpc:Rpc):Promise<ReceiptResult>{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw new Error("invalid_ride_id");
 const {data,error}=await rpc("driver_confirm_pix_direct_payment",{_ride_id:id});
 if(error||!data||typeof data!=="object")throw new Error("receipt_unconfirmed");
 const x=data as Record<string,unknown>;
 if(x.ride_id!==id||x.payment_method!=="pix_direct"||x.payment_status!=="paid"||x.confirmation!=="driver_declared"||typeof x.amount!=="number"||!Number.isFinite(x.amount)||x.amount<=0||typeof x.reused!=="boolean")throw new Error("receipt_unconfirmed");
 return x as ReceiptResult;
}
