// HML visual-only category art fix for the original generated workspace.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
export function correctCategoryArt(source){
 assert.ok(source.includes('APOIS_CATEGORY_VEHICLE_SPRITE_V6')&&source.includes('validated-sprite-v6'),'unexpected original selector');
 const old='const servicePosition: Record<RideCategoryCode, string> = {\n  carros: "0%",\n  motos: "25%",\n  fretes: "50%",\n  guincho: "75%",\n  envios: "100%",\n};';
 const next='const servicePosition: Record<RideCategoryCode, string> = {\n  carro: "0%",\n  moto: "25%",\n  fretes: "50%",\n  guincho: "75%",\n  envios: "100%",\n};';
 const oldFallback='const spritePosition = servicePosition[cat.key] ?? servicePosition.carros;';
 const newFallback='const spritePosition = servicePosition[cat.key]; // APOIS_CATEGORY_ART_CANONICAL_KEYS_V1';
 assert.equal(source.split(old).length,2,'category sprite keys drift');
 assert.equal(source.split(oldFallback).length,2,'category sprite fallback drift');
 let result=source.replace(old,next).replace(oldFallback,newFallback);
 // Unknown categories must not silently be presented as a car.
 const img='backgroundImage: "url(" + vehicleSprite + ")",';
 const pos='backgroundPosition: spritePosition + " center",';
 assert.equal(result.split(img).length,2);
 assert.equal(result.split(pos).length,2);
 result=result.replace(img,'backgroundImage: spritePosition == null ? "none" : "url(" + vehicleSprite + ")",').replace(pos,'backgroundPosition: spritePosition == null ? "center" : spritePosition + " center",');
 return result;
}
if(process.argv[2]){
 const root=realpathSync(process.argv[2]);
 assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
 const path=resolve(root,'src/components/pricing/CategorySelector.tsx');
 writeFileSync(path,correctCategoryArt(readFileSync(path,'utf8')));
 console.log('APOIS_CATEGORY_ART_CANONICAL_KEYS_VERIFIED');
}
