import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";import assert from "node:assert/strict";
const root=process.argv[2];assert.ok(root&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/corridas"));
const here=path.dirname(fileURLToPath(import.meta.url)),dest=p=>path.join(root,"src",p),changes=new Map();
const read=p=>fs.readFileSync(path.join(here,p),"utf8");
function once(s,a,b){assert.equal(s.split(a).length,2,"reverse anchor drift: "+a);return s.replace(a,b);}
function edit(p,fn,hash){const s=fs.readFileSync(dest(p),"utf8");if(hash)assert.equal(createHash("sha256").update(s).digest("hex"),hash,p);const n=fn(s);assert.notEqual(s,n,p);changes.set(p,n);}
assert.ok(!fs.existsSync(dest("lib/hml-regional-reverse-client.ts")));changes.set("lib/hml-regional-reverse-client.ts",read("hml-regional-reverse-client.ts"));
edit("services/geocoding/geocoding-service.ts",()=>read("regional-geocoding-service.ts"),"1a58b253b966730ad2f2da28d166f2c8929ea84a802ff897d7d2a1342c9bc173");
edit("hooks/use-pickup-address.tsx",()=>read("regional-pickup-address.tsx"),"90a6e756269724a8cd611a96b37df714c27e14aa366ab7ace0334519af7978f3");
edit("lib/geocoding.ts",()=>read("regional-legacy-geocoding.ts"),"6a0b0af21ec64155e48a3a49921eff4446fe38580b1b9edb53ebd99da04e9330");
edit("routes/_authenticated.buscar-destino.tsx",s=>{
 s=once(s,'import { usePickupAddress } from "@/hooks/use-pickup-address";','import { usePickupAddress } from "@/hooks/use-pickup-address";\nimport { useAuth } from "@/hooks/use-auth";');
 s=once(s,'  const { pickupLabel } = usePickupAddress();','  const { pickupLabel } = usePickupAddress();\n  const {user}=useAuth();\n  const ownerRef=useRef(user?.id);ownerRef.current=user?.id;');
 s=once(s,'  const mapRequestSequenceRef = useRef(0);','  const mapRequestSequenceRef = useRef(0);\n  const reverseController=useRef<AbortController|null>(null);\n  const [preview,setPreview]=useState<{owner:string;point:{lat:number;lng:number};details:DestinationAddress;at:number}|null>(null);');
 s=once(s,'  useEffect(() => () => { mapRequestSequenceRef.current += 1; }, []);','  useEffect(() => () => { mapRequestSequenceRef.current += 1; reverseController.current?.abort(); }, []);\n  useEffect(()=>{mapRequestSequenceRef.current++;reverseController.current?.abort();setPreview(null);},[user?.id,isPickingOnMap]);');
 s=once(s,'    selectionCenterRef.current = point;','    const old=selectionCenterRef.current;\n    if(old?.lat!==point?.lat||old?.lng!==point?.lng){mapRequestSequenceRef.current++;reverseController.current?.abort();setPreview(null);}\n    selectionCenterRef.current = point;');
 s=once(s,'    const requestId = ++mapRequestSequenceRef.current;','    const owner=ownerRef.current;\n    if(!owner){toast.error("Entre novamente para consultar o endereço.");return;}\n    if(preview&&preview.owner===owner&&preview.point.lat===point.lat&&preview.point.lng===point.lng&&Date.now()-preview.at<120000){\n      if(saveTarget){if(saveAddress(preview.details,saveTarget)){setIsPickingOnMap(false);setIsBottomSheetOpen(true);}}\n      else if(completeAddressSelection(preview.details))toast.info("Ponto aproximado selecionado para prévia.");\n      setPreview(null);return;\n    }\n    setPreview(null);\n    const controller=new AbortController();reverseController.current=controller;\n    const requestId = ++mapRequestSequenceRef.current;');
 s=once(s,'      // Reuse the existing authenticated reverse-geocoding service; no new provider.\n      const address = await geocodingService.resolvePickupAddress(point);','      const address = await geocodingService.resolvePickupAddress(point,controller.signal,owner);');
 s=once(s,'      if (requestId !== mapRequestSequenceRef.current || !stillCurrent ||','      if (controller.signal.aborted || ownerRef.current!==owner || requestId !== mapRequestSequenceRef.current || !stillCurrent ||');
 s=once(s,'        source: "map_selection",','        source: "osm_regional", eligibleForRide:false,');
 const a=s.indexOf("      if (saveTarget) {",s.indexOf("const details: DestinationAddress = {")),b=s.indexOf("    } catch (error)",a);assert.ok(a>0&&b>a);
 s=s.slice(0,a)+'      setPreview({owner,point,details,at:Date.now()});\n      toast.info("Endereço aproximado. Confira o pin antes de confirmar a prévia.");\n'+s.slice(b);
 s=once(s,'      toast.error(error instanceof Error ? error.message : "Não foi possível confirmar o ponto escolhido.");','      if(!controller.signal.aborted)toast.error(geocodingService.normalizeError(error instanceof Error?error.message:"geocode_unknown").message);');
 s=once(s,'      mapConfirmBusyRef.current = false;','      if(reverseController.current===controller)reverseController.current=null;\n      mapConfirmBusyRef.current = false;');
 s=once(s,'        <div className="fixed bottom-10 left-5 right-5 z-50">\n          <Button','        <div className="fixed bottom-10 left-5 right-5 z-50">\n          {preview&&preview.owner===user?.id&&mapSelectionCenter?.lat===preview.point.lat&&mapSelectionCenter?.lng===preview.point.lng&&<div role="status" className="mb-2 rounded-xl bg-white p-3 text-sm shadow-md">{preview.details.formattedAddress}<p className="text-xs text-[#666B73]">Local aproximado — confira o pin. Somente prévia.</p></div>}\n          <Button');
 s=once(s,'{isResolvingMapSelection ? "Identificando endereço..." : isStopSelection ? "Confirmar parada" : "Confirmar destino"}','{isResolvingMapSelection ? "Identificando endereço..." : preview ? "Confirmar ponto aproximado" : "Identificar endereço do pin"}');
 return s;
});
// Creation is not enabled in HML. Never treat an OSM candidate or legacy cached
// destination as an authorized ride. Keep checkout price/payment logic unchanged.
edit("hooks/use-checkout-preparation.tsx",s=>once(s,'    const blockingReasons: string[] = [];','    const blockingReasons: string[] = ["hml_address_and_ride_creation_not_authorized"];'));
for(const [p,s] of changes)fs.writeFileSync(dest(p),s);
console.log("PASSENGER_REVERSE_PREVIEW_SOURCE_ONLY_CREATION_DISABLED");
