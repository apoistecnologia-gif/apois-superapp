#!/usr/bin/env python3
"""Return only fixed identifiers from a private Gradle log, never raw text."""
import pathlib,re,sys
TASKS=(":app:checkDebugAarMetadata",":app:processDebugMainManifest",":app:compileDebugJavaWithJavac",":navigation-probe:testDebugUnitTest",":app:mergeDebugAssets",":app:processDebugGoogleServices",":app:assembleDebug",":navigation-probe:compileDebugKotlin",":navigation-probe:compileDebugJavaWithJavac")
TASKS += tuple(task.replace('Debug', 'Release') for task in TASKS) + (':app:processReleaseManifest',)
KINDS={"dependency_resolution":r"could not resolve|could not (?:get|download|find)|could not determine the dependencies","network":r"connection (?:timed out|reset|refused)|read timed out|sockettimeout|temporary failure in name resolution|HTTP (?:429|5[0-9]{2})","manifest":r"manifest merger failed|manifest merger error","java_compile":r"compilation failed|cannot find symbol|error: (?:incompatible types|package .* does not exist|method .* cannot be applied)","android_resource":r"android resource linking failed|aapt2.*error","test_failure":r"there were failing tests|tests completed, [1-9][0-9]* failed","daemon":r"gradle build daemon disappeared|daemon disappeared unexpectedly|outofmemoryerror","aar_metadata":r"issues? (?:was|were) found when checking aar metadata|requires.*compileSdk"}
def classify(s):
    out=[]
    for t in TASKS:
        if re.search(r"(?:Task "+re.escape(t)+r" FAILED|Execution failed for task '"+re.escape(t)+r"')",s): out.append("BHO956_GRADLE_TASK="+t)
    for k,v in KINDS.items():
        if re.search(v,s,re.I): out.append("BHO956_GRADLE_CAUSE="+k)
    for f in ("MainActivity.java","OfflineInstallationWire.java","OfflineInstallationKeyStore.java"):
        for n in sorted(set(re.findall(re.escape(f)+r":([0-9]{1,5}): error:",s)))[:8]: out.append("BHO956_GRADLE_LOCATION="+f+":"+n)
    return out or ["BHO956_GRADLE_CAUSE=unclassified"]
if __name__=="__main__":
    if sys.argv[1]=="--self-test":
        raw="> Task :app:compileDebugJavaWithJavac FAILED\nprivate/token/Foo.java:14: error: SECRET\n/private/MainActivity.java:42: error: cannot find symbol SECRET"
        assert classify(raw)==["BHO956_GRADLE_TASK=:app:compileDebugJavaWithJavac","BHO956_GRADLE_CAUSE=java_compile","BHO956_GRADLE_LOCATION=MainActivity.java:42"]
        assert classify("> Task :app:processReleaseManifest FAILED\nprivate") == ["BHO956_GRADLE_TASK=:app:processReleaseManifest"]
        assert classify(raw.replace('Debug', 'Release'))[0] == 'BHO956_GRADLE_TASK=:app:compileReleaseJavaWithJavac'
        assert classify("secret token") == ["BHO956_GRADLE_CAUSE=unclassified"]
        assert classify("Could not resolve dependency; Connection timed out")==["BHO956_GRADLE_CAUSE=dependency_resolution","BHO956_GRADLE_CAUSE=network"]
        print("BHO956_GRADLE_DIAGNOSTIC_SELFTEST_OK")
    else:
        with pathlib.Path(sys.argv[1]).open("rb") as f:
            f.seek(max(0,f.seek(0,2)-8*1024*1024))
            print("\n".join(classify(f.read().decode("utf-8","replace"))))
