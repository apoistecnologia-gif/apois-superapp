// BHO423 photo candidate: generated Motorista only.
import {readFileSync,writeFileSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchPhoto(uploader,profile){
 const one=(s,a,b,k)=>{if(s.split(a).length!==2)throw Error("BHO423_PHOTO_"+k);return s.replace(a,()=>b)};
 if(uploader.includes("APOIS_BHO423_PHOTO_PREVIEW"))throw Error("BHO423_PHOTO_REPEAT");
 uploader=one(uploader,'import { Avatar } from "./Avatar";','import { Avatar } from "./Avatar";\nimport {probeProfileImage} from "@/lib/driver-photo-preview-bho423.mjs";',"IMPORT");
 uploader=one(uploader,'  }, []);\n\n  useEffect(() => {\n    const sequence = ++loadSequenceRef.current;',`  }, []);

  // APOIS_BHO423_PHOTO_PREVIEW: release local bytes only after the new preview commits.
  useEffect(()=>{
    const local=localPreviewRef.current;
    if(!uploading&&!removing&&local&&preview!==local){
      URL.revokeObjectURL(local);localPreviewRef.current=null;
    }
  },[preview,uploading,removing]);

  useEffect(() => {
    const sequence = ++loadSequenceRef.current;`,"RELEASE");
 uploader=one(uploader,'      const result = await uploadProfilePhoto(safeUserId, compressed);','      if(!mountedRef.current)return;\n      const result = await uploadProfilePhoto(safeUserId, compressed);\n      if(!mountedRef.current)return;',"MOUNT");
 uploader=one(uploader,'      setResolvedCurrentUrl(signedUrl);\n      setPreview(signedUrl);\n      try {\n        await onUploaded({ ...result, signedUrl });\n        if (mountedRef.current) setStatusMessage("Foto atualizada com sucesso.");',`      // Keep the local selected photo while the private signed URL is being loaded.
      setResolvedCurrentUrl(signedUrl);
      const remoteReady=probeProfileImage(signedUrl,{makeImage:()=>new Image(),schedule:(fn,ms)=>window.setTimeout(fn,ms),cancel:id=>window.clearTimeout(id)});
      try {
        await onUploaded({ ...result, signedUrl });
        if (mountedRef.current) setStatusMessage("Foto atualizada com sucesso.");`,"SWAP");
 uploader=one(uploader,'      }\n    } catch (uploadError) {',`      }
      const ready=await remoteReady;
      if(mountedRef.current){
        if(ready)setPreview(signedUrl);
        else setStatusMessage("Foto enviada. A visualização online ainda não está disponível; reabra o perfil para conferir.");
      }
    } catch (uploadError) {`,"REMOTE");
 uploader=one(uploader,'      if (localPreviewRef.current === localPreview) {\n        URL.revokeObjectURL(localPreview);\n        localPreviewRef.current = null;\n      }\n      if (mountedRef.current) setUploading(false);','      // The committed preview effect or unmount owns URL revocation.\n      if (mountedRef.current) setUploading(false);',"FINALLY");
 uploader=one(uploader,'<Avatar src={shown} name={name?.trim() || "Motorista"} size={safeSize} />','<Avatar key={shown??"empty"} src={shown} name={name?.trim() || "Motorista"} size={safeSize} />',"AVATAR");
 profile=one(profile,'<ProfilePhotoUploader userId={userId}','<ProfilePhotoUploader key={userId} userId={userId}',"SCOPE");
 return {uploader,profile};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO423_WORKSPACE');
 const paths=['src/components/ProfilePhotoUploader.tsx','src/routes/motorista.perfil.tsx'].map(p=>join(root,p));
 for(const p of paths){const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||!realpathSync(p).startsWith(root+'/')||st.size>4*1024*1024)throw Error('BHO423_INPUT');}
 const names=['driver-photo-preview-bho423.mjs','driver-photo-preview-bho423.d.mts'],targets=names.map(n=>join(root,'src/lib',n));
 if(targets.some(t=>existsSync(t)))throw Error('BHO423_DUPLICATE');
 let result;try{result=patchPhoto(...paths.map(p=>readFileSync(p,'utf8')));}catch(e){console.error(e instanceof Error&&/^BHO423_PHOTO_[A-Z_]+$/.test(e.message)?e.message:'BHO423_PHOTO_UNKNOWN');process.exit(1);}
 for(let i=0;i<names.length;i++)writeFileSync(targets[i],readFileSync(join(here,names[i]),'utf8'),{flag:'wx'});
 writeFileSync(paths[0],result.uploader);writeFileSync(paths[1],result.profile);console.log('BHO423_PHOTO_PREVIEW_CANDIDATE_APPLIED_NO_APK');
}
