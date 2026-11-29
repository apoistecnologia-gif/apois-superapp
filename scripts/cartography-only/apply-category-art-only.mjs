// HML visual-only category art fix for the original generated workspace.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
export function correctCategoryArt(source){
 assert.ok(source.includes('APOIS_CATEGORY_VEHICLE_SPRITE_V6')&&source.includes('validated-sprite-v6'),'unexpected original selector');
 // Generated baseline may be formatted by the original build scripts. Accept
 // whitespace and quoting differences, but verify every original sprite slot.
 const mapPattern=/const\s+servicePosition\s*:\s*Record<[^;\n]+>\s*=\s*\{([^}]+)\};/g;
 const matches=[...source.matchAll(mapPattern)];
 assert.equal(matches.length,1,'category sprite map not found');
 const entries=Object.fromEntries([...matches[0][1].matchAll(/["']?([a-z]+)["']?\s*:\s*["'](\d+%)["']/g)].map(m=>[m[1],m[2]]));
 assert.equal(Object.keys(entries).length,5,'unexpected sprite keys');
 assert.equal(entries.carro??entries.carros,'0%');
 assert.equal(entries.moto??entries.motos,'25%');
 assert.equal(entries.fretes,'50%');
 assert.equal(entries.guincho,'75%');
 assert.equal(entries.envios,'100%');
 const next='const servicePosition: Record<string, string | undefined> = { carro: "0%", carros: "0%", moto: "25%", motos: "25%", fretes: "50%", guincho: "75%", envios: "100%" };';
 let result=source.replace(matches[0][0],next);
 result=result.replace(/^import\s*\{\s*RideCategoryCode\s*\}\s*from\s*["']@\/types\/pricing["'];\s*$/m,'');
 const fallback=/const\s+spritePosition\s*=\s*servicePosition\[cat\.key\]\s*\?\?\s*servicePosition\.(?:carros|carro)\s*;/g;
 assert.equal([...result.matchAll(fallback)].length,1,'category sprite fallback drift');
 result=result.replace(fallback,'const spritePosition = servicePosition[cat.key]; // APOIS_CATEGORY_ART_CANONICAL_KEYS_V1');
 const img=/backgroundImage:\s*["']url\(["']\s*\+\s*vehicleSprite\s*\+\s*["']\)["']\s*,/g;
 const pos=/backgroundPosition:\s*spritePosition\s*\+\s*["'] center["']\s*,/g;
 assert.equal([...result.matchAll(img)].length,1,'category image expression drift');
 assert.equal([...result.matchAll(pos)].length,1,'category position expression drift');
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
