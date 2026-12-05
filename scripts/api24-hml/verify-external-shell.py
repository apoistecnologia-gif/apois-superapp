import pathlib,re,sys,xml.etree.ElementTree as ET
root=pathlib.Path(sys.argv[1])
deps=pathlib.Path(sys.argv[2]).read_text()
assert 'BUILD SUCCESSFUL' in deps
assert not re.search(r'ferrostar|maplibre|navigation-probe',deps,re.I)
assert not (root/'navigation-probe').exists()
assert not list(root.rglob('*.apk')) and not list(root.rglob('*.aab'))
manifests=list((root/'app/build/intermediates/merged_manifest').rglob('AndroidManifest.xml'))
assert manifests,'no merged main manifest'
ns='{http://schemas.android.com/apk/res/android}'
for p in manifests:
    e=ET.parse(p).getroot()
    assert e.find('uses-sdk').get(ns+'minSdkVersion')=='24'
    text=p.read_text()
    assert 'overrideLibrary' not in text
    assert 'CourierLocationService' in text and 'DriverLocationService' in text
    assert 'ApoisConfirmedNavigation' not in text and 'LabNavigationActivity' not in text
print('QA307_API24_MERGED_MANIFEST_24_NO_INTERNAL_DEPENDENCY_NO_APK')
