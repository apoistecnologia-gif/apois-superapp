"""Only modifies generated QA workspace; no production or Entregas changes."""
from pathlib import Path
import sys,shutil
stage=Path(sys.argv[1]).resolve()
src=Path(__file__).resolve().parent
android=stage/'superapp/partner-shell/android'
assert android.is_dir() and stage.name=='apois-qa290-web'
def once(p,a,b):
    s=p.read_text();assert s.count(a)==1,(p,a);p.write_text(s.replace(a,b))
def append(p,s):
    p.write_text(p.read_text()+s)
module=android/'esri-preview'
assert not module.exists()
k=module/'src/main/java/br/com/apois/esri/preview'
k.mkdir(parents=True)
shutil.copyfile(src/'EsriPreviewActivity.kt',k/'EsriPreviewActivity.kt')
(module/'src/main/AndroidManifest.xml').write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application><activity android:name="br.com.apois.esri.preview.EsriPreviewActivity" android:exported="false" /></application></manifest>')
(module/'build.gradle').write_text("""plugins {
 id 'com.android.library'
 id 'org.jetbrains.kotlin.android' version '2.3.20'
}
android {
 namespace 'br.com.apois.esri.preview'
 compileSdk = 36
 defaultConfig { minSdk = 29 }
 compileOptions { sourceCompatibility JavaVersion.VERSION_17; targetCompatibility JavaVersion.VERSION_17 }
}
kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
dependencies {
 implementation 'com.esri:arcgis-maps-kotlin:200.8.3'
 implementation 'androidx.activity:activity-ktx:1.10.1'
}
""")
append(android/'settings.gradle',"\ninclude ':esri-preview'\n")
p=android/'build.gradle';s=p.read_text();i=s.index('allprojects {');j=s.index('repositories {',i);s=s[:j]+s[j:].replace('repositories {','repositories {\n        maven { url "https://esri.jfrog.io/artifactory/arcgis"; content { includeGroup("com.esri") } }',1);p.write_text(s)
p=android/'app/build.gradle';s=p.read_text();assert s.count('minSdkVersion rootProject.ext.minSdkVersion')==1
p.write_text(s.replace('minSdkVersion rootProject.ext.minSdkVersion','minSdkVersion 29')+"\ndependencies { implementation project(':esri-preview') }\n")
j=android/'app/src/main/java/br/com/apois/parceiro'
shutil.copyfile(src/'EsriPreviewPlugin.java',j/'EsriPreviewPlugin.java')
once(j/'MainActivity.java','registerPlugin(DriverVoicePlugin.class);','registerPlugin(DriverVoicePlugin.class);\n        registerPlugin(EsriPreviewPlugin.class);')
# Debug-only entry in the original welcome; does not replace the login.
for p in [stage/'superapp/partner-shell/dist/index.html',stage/'superapp/partner-shell/dist/motorista-welcome.html']:
    if not p.is_file():raise ValueError(str(p))
    html=p.read_text()
    assert html.count('</body>')==1
    button="""<button type="button" id="apois-esri-hml-preview" style="position:fixed;bottom:calc(8px + env(safe-area-inset-bottom));right:8px;z-index:9999;padding:10px;background:#fff;color:#9c121a;border:2px solid #e51b23;border-radius:12px;font-size:13px">Testar Esri offline (simulação)</button><script>document.getElementById('apois-esri-hml-preview').addEventListener('click',async()=>{try{if(localStorage.getItem('apois-parceiro:operational-role')){alert('Finalize a atividade antes de testar a simulação.');return;}const p=window.Capacitor?.Plugins?.EsriPreview;if(!p)throw Error('unavailable');await p.open();}catch(e){alert('Tela Esri de teste indisponível.');}});</script>"""
    p.write_text(html.replace('</body>',button+'</body>'))
# Copy the changed HTML into the already synced native asset directory.
assets=android/'app/src/main/assets/public'
for name in ('index.html','motorista-welcome.html'):
    shutil.copyfile(stage/'superapp/partner-shell/dist'/name,assets/name)
assert not (assets/'modules/entregador').exists()
print('ESRI_NATIVE_PREVIEW_STAGED_OFFLINE_ONLY_NO_REAL_ROUTING')
