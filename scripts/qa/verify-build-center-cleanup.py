import json, pathlib, subprocess
P=pathlib.Path
m=json.loads(P('docs/build-center-workflow-inventory.json').read_text())
def req(ok,msg):
    if not ok:raise SystemExit(msg)
def git(*args):return subprocess.check_output(['git',*args],text=True).strip()
req(m['schema']==1 and m['releaseApproved'] is False,'release must remain blocked')
req(m['mode']=='cleanup_candidate_only','candidate scope')
expected={x['path']:x['blob'] for x in m['retained']}
actual={str(p) for p in P('.github/workflows').glob('*.y*ml')}
req(actual==set(expected)|{'.github/workflows/build-center-cleanup-contract.yml'},'unexpected workflow set')
for p,sha in expected.items():
    req(git('hash-object',p)==sha,'unexpected change in preserved workflow: '+p)
for x in m['retired']:
    req(not P(x['path']).exists(),'retired workflow returned: '+x['path'])
for x in m['pinnedReferenceWorkflows']:
    req(expected[x['path']]==x['blob'],'pinned reference mismatch')
# Compare entire tracked file tree against immutable HML baseline; only explicitly
# authorized workflow removals and three candidate QA files may differ.
changed=set(git('diff','--no-renames','--name-only',m['baseline'],'HEAD').splitlines())
allowed={x['path'] for x in m['retired']}|{'docs/build-center-workflow-inventory.json','scripts/qa/verify-build-center-cleanup.py','.github/workflows/build-center-cleanup-contract.yml'}
allowed.update(m['migrationPaths'])
req(changed==allowed,'unexpected source changes: '+repr(sorted(changed^allowed)))
print('HML_CLEANUP_WORKFLOW_INVENTORY_OK_RETIRED='+str(len(m['retired']))+' PRESERVED='+str(len(expected))+' BUILD_CONTROL_ONLY_NO_APP_RUNTIME_OR_APK_CHANGES')
