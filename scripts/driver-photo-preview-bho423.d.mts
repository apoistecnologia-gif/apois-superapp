export function probeProfileImage(url:string,config:{makeImage:()=>HTMLImageElement;schedule:(fn:()=>void,ms:number)=>number;cancel:(id:number)=>void}):Promise<boolean>;
