"""Verify the owner's public request PLUS a separate private approval. Read-only APIs only."""
import base64
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

PUBLIC = 'apoistecnologia-gif/apois-superapp'
PRIVATE = 'apoistecnologia-gif/apois-build-center'
BRANCH = 'hml/vps-cartography-apps-20261201'
PRIVATE_BRANCH = 'hml/bho953-address-presentation-20261217'
PUSH = 'release/passenger-production-request.json'
APPROVAL = 'approvals/passenger-production-private/active.json'
BASE = 'c96395de164e78109c0153d33b1276560a506771'
QA = '.github/workflows/passenger-production-qa-v1.yml'
OLD = '434264780'  # Immutable Actions workflow ID for the historical Passenger release recipe.
OWNER = 341550645
RID, BID = 1338599783, 1487144629


def need(ok):
    if not ok:
        raise ValueError('REJECTED')


def wire(data):
    return (json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=True) + '\n').encode('ascii')


def sha(value, n):
    return isinstance(value, str) and bool(re.fullmatch('[a-f0-9]{' + str(n) + '}', value))


def parse(raw):
    need(len(raw) <= 4096)
    data = json.loads(raw)
    need(type(data) is dict and raw == wire(data))
    return data


def commit_request(req):
    need(set(req) == {'schema','role','channel','source_commit','recipe_commit','nonce','version_name','version_code','request_id'})
    need(type(req['schema']) is int and req['schema'] == 1 and req['role'] == 'passenger' and req['channel'] == 'production-private')
    need(req['source_commit'] == BASE and sha(req['recipe_commit'], 40) and sha(req['nonce'], 32))
    need(isinstance(req['version_name'], str) and re.fullmatch(r'(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})', req['version_name']))
    need(type(req['version_code']) is int and 12267 < req['version_code'] <= 2100000000)
    digest = hashlib.sha256(wire({k:v for k,v in req.items() if k != 'request_id'})).hexdigest()
    need(req['request_id'] == 'passenger-prod-' + digest)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class ReadOnly:
    def __init__(self, repo, token):
        self.repo, self.token = repo, token
        self.client = urllib.request.build_opener(NoRedirect())

    def get(self, path):
        need(path == '' or path.startswith('/') and not path.startswith('//') and '..' not in path)
        need(self.repo in (PUBLIC, PRIVATE) and self.token)
        h = {'Authorization':'Bearer ' + self.token, 'Accept':'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28'}
        request = urllib.request.Request('https://api.github.com/repos/' + self.repo + path, headers=h, method='GET')
        with self.client.open(request, timeout=25) as res:
            need(res.status == 200)
            raw = res.read(2 * 1024 * 1024 + 1)
            need(len(raw) <= 2 * 1024 * 1024)
            return json.loads(raw)


def git(*args):
    return subprocess.check_output(['git', *args], stderr=subprocess.DEVNULL, text=True).strip()


def read_request():
    event = json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_bytes())
    sha_now = os.environ['GITHUB_SHA']
    rep = event['repository']
    need(os.environ['GITHUB_ACTIONS'] == 'true' and os.environ['RUNNER_ENVIRONMENT'] == 'github-hosted' and
         os.environ['GITHUB_EVENT_NAME'] == 'push' and os.environ['GITHUB_RUN_ATTEMPT'] == '1' and
         os.environ['GITHUB_REPOSITORY'] == PUBLIC and os.environ['GITHUB_REF'] == 'refs/heads/' + BRANCH and
         os.environ['GITHUB_ACTOR_ID'] == str(OWNER) and sha(sha_now, 40))
    need(rep['id'] == RID and rep['full_name'] == PUBLIC and rep['private'] is False and event['sender']['id'] == OWNER)
    need(event['forced'] is False and event['deleted'] is False and event['created'] is False and
         event['after'] == event['head_commit']['id'] == sha_now == git('rev-parse', 'HEAD'))
    path = Path(PUSH)
    need(path.resolve(strict=True) == path.absolute() and path.is_file() and path.stat().st_nlink == 1)
    req = parse(path.read_bytes()); commit_request(req)
    parent = req['recipe_commit']
    need(event['before'] == parent and git('rev-list', '--parents', '-n', '1', 'HEAD').split() == [sha_now, parent])
    need(git('diff-tree', '--no-commit-id', '--name-status', '-r', parent, sha_now) == 'A\t' + PUSH)
    need(event['head_commit']['message'].splitlines()[0] == 'APOIS private production Passenger request ' + req['request_id'])
    return req, sha_now


def qa_passed(remote, recipe, number):
    need(type(number) is int and number > 0)
    job = remote.get('/actions/runs/' + str(number))
    need(job['head_sha'] == recipe and job['head_branch'] == BRANCH and job['path'] == QA and job['run_attempt'] == 1)
    need(job['event'] == 'push' and job['status'] == 'completed' and job['conclusion'] == 'success' and
         job['actor']['id'] == job['triggering_actor']['id'] == OWNER and job['repository']['id'] == RID and job['head_repository']['id'] == RID)
    jobs = remote.get('/actions/runs/' + str(number) + '/jobs?per_page=100')
    need(jobs['total_count'] == 2 and len(jobs['jobs']) == 2 and
         {s['name'] for s in jobs['jobs']} == {'offline-contract','release-preflight'} and
         all(s['status'] == 'completed' and s['conclusion'] == 'success' for s in jobs['jobs']))
    artifacts = remote.get('/actions/runs/' + str(number) + '/artifacts?per_page=1')
    need(artifacts['total_count'] == 0)


def release_floor(public):
    listing = public.get('/actions/workflows/' + OLD + '/runs?per_page=1&branch=' + BRANCH + '&event=push')
    runs = listing['workflow_runs']
    need(runs and type(runs[0]['run_number']) is int and runs[0]['run_number'] >= 308 and runs[0]['workflow_id'] == int(OLD) and
         runs[0]['head_branch'] == BRANCH and runs[0]['repository']['id'] == RID)
    # Conservatively count every previous HML invocation, including checks which did not issue.
    return max(12308, 12000 + runs[0]['run_number'])



def signed_merge(bc, at):
    # A private PR may be invisible to a read-only Contents token. The GitHub-signed merge itself
    # must bind the repo owner, the entire tree and two parents regardless of review API access.
    meta = bc.get('')
    need(meta['id'] == BID and meta['full_name'] == PRIVATE and meta['private'] is True and
         meta['owner']['type'] == 'User' and meta['owner']['id'] == OWNER)
    need(sha(at, 40))
    item = bc.get('/commits/' + at)
    print('BHO1116_PRIVATE_COMMIT_READ_OK', flush=True)
    need(item['sha'] == at and item['author']['id'] == OWNER and item['author']['login'] == meta['owner']['login'])
    need(item['committer']['id'] == 19864447 and item['committer']['login'] == 'web-flow')
    commit = item['commit']; attestation = commit['verification']
    need(attestation['verified'] is True and attestation['reason'] == 'valid' and attestation['signature'] and attestation['verified_at'])
    need(commit['committer']['email'] == 'noreply@github.com' and sha(commit['tree']['sha'], 40))
    parents = [p['sha'] for p in item['parents']]
    need(len(parents) == len(set(parents)) == 2 and all(sha(p, 40) for p in parents))
    prefix = 'tree ' + commit['tree']['sha'] + '\n' + ''.join('parent ' + p + '\n' for p in parents)
    need(attestation['payload'].startswith(prefix + 'author ') and '\ncommitter ' in attestation['payload'] and
         '<noreply@github.com>' in attestation['payload'].split('\n\n', 1)[0])
    return item['files'], parents[0]


def owner_activity(bc, at, first_parent):
    # One server-side, repository-scoped window. A signed commit alone never identifies the merger.
    ref = 'refs/heads/' + PRIVATE_BRANCH
    need(sha(at, 40) and sha(first_parent, 40) and first_parent != at)
    rows = bc.get('/activity?ref=' + urllib.parse.quote(ref, safe='') + '&per_page=20')
    need(isinstance(rows, list) and 1 <= len(rows) <= 20)
    need(all(isinstance(row, dict) and row.get('ref') == ref for row in rows))
    # The approved merge must be the current transition on this ref, not an older replay.
    matches = [row for row in rows if row.get('after') == at]
    need(len(matches) == 1 and matches[0] is rows[0])
    event = matches[0]
    need(event.get('activity_type') == 'pr_merge' and event.get('before') == first_parent)
    actor = event.get('actor')
    need(isinstance(actor, dict) and type(actor.get('id')) is int and actor['id'] == OWNER)
    print('BHO1128_PRIVATE_MERGE_ACTIVITY_ACTOR_OK', flush=True)


def review(bc, latest):
    # A signed merge is necessary, never sufficient: require a GitHub-authenticated actor as well.
    # Do not rely on claimed e-mail, a string in the message, copies of a signature or a public nonce.
    files, first_parent = signed_merge(bc, latest)
    print('BHO1116_VERIFIED_OWNER_TWO_PARENT_MERGE_OK', flush=True)
    try:
        pulls = bc.get('/commits/' + latest + '/pulls?per_page=100')
    except urllib.error.HTTPError as exc:
        # Require the matching actor at the private ref if PRs are forbidden. Fail on rate limiting,
        # redirects, service errors and all other HTTP failures. The signed merge did verify above.
        need(exc.code == 403 and exc.headers.get('X-RateLimit-Remaining') != '0')
        body = json.loads(exc.read(4096))
        need(body.get('message') in {'Resource not accessible by integration', 'Resource not accessible by personal access token'})
        print('BHO1128_PR_READ_FORBIDDEN_CHECK_MERGE_ACTIVITY', flush=True)
        owner_activity(bc, latest, first_parent)
        return files
    print('BHO1116_PRIVATE_PR_READ_OK', flush=True)
    eligible = [pr for pr in pulls if pr['merged_at'] and pr['merge_commit_sha'] == latest and pr['base']['ref'] == PRIVATE_BRANCH and pr['base']['repo']['id'] == BID]
    need(len(eligible) == 1)
    approval_pr = bc.get('/pulls/' + str(eligible[0]['number']))
    need(approval_pr['merged'] is True and approval_pr['merged_by']['id'] == OWNER and approval_pr['merge_commit_sha'] == latest)
    changed = bc.get('/pulls/' + str(approval_pr['number']) + '/files?per_page=100')
    need(approval_pr['changed_files'] == len(files) == len(changed))
    need(sorted((i['filename'], i['sha'], i['status']) for i in files) == sorted((i['filename'], i['sha'], i['status']) for i in changed))
    print('BHO1116_GITHUB_VERIFIED_OWNER_MERGE_AND_REVIEW')
    return files


def private_approval(req, head):
    pub = ReadOnly(PUBLIC, os.environ.pop('GITHUB_READ'))
    bc = ReadOnly(PRIVATE, os.environ.pop('QA_READ'))
    for api, rid, private in [(bc, BID, True), (pub, RID, False)]:
        meta = api.get('')
        need(meta['id'] == rid and meta['full_name'] == api.repo and meta['private'] is private)
    refpath = '/git/ref/heads/' + PRIVATE_BRANCH
    at = bc.get(refpath)['object']['sha']; need(sha(at, 40))
    prefix = 'approvals/passenger-production-private/'
    # New approval must itself be the private technical head, not merely an ancestor.
    files = review(bc, at)
    required = {APPROVAL, prefix + str(req['version_code']) + '.json'}
    need(len(files) == 2 and {i['filename'] for i in files} == required and
         all(i['status'] in ('added','modified') for i in files) and
         all(i['status'] == 'added' for i in files if i['filename'] != APPROVAL))
    obj = None
    for path in sorted(required):
        content = bc.get('/contents/' + path + '?ref=' + at)
        need(content['encoding'] == 'base64' and content['type'] == 'file' and 0 < content['size'] < 4096)
        data = base64.b64decode(''.join(content['content'].split()), validate=True)
        need(len(data) == content['size'] and content['sha'] == next(i['sha'] for i in files if i['filename'] == path))
        parsed = parse(data)
        need(obj is None or obj == parsed)
        obj = parsed
    need(set(obj) == {'schema','scope','request','executor_commit','qa_run_id','expires_at'} and
         type(obj['schema']) is int and obj['schema'] == 1 and obj['scope'] == 'passenger-production-private-approval' and
         obj['request'] == req and obj['executor_commit'] == head)
    expires = dt.datetime.strptime(obj['expires_at'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=dt.timezone.utc)
    now = dt.datetime.now(dt.timezone.utc)
    need(now < expires <= now + dt.timedelta(days=7))
    directory = bc.get('/contents/' + prefix.rstrip('/') + '?ref=' + at)
    need(0 < len(directory) < 1000 and all(i['type'] == 'file' and (i['path'] == APPROVAL or re.fullmatch(r'[1-9][0-9]{0,9}\.json', i['name'])) for i in directory))
    codes = [int(i['name'][:-5]) for i in directory if i['path'] != APPROVAL]
    need(codes and max(codes) == req['version_code'] and req['version_code'] > release_floor(pub))
    qa_passed(pub, req['recipe_commit'], obj['qa_run_id'])
    need(at == bc.get(refpath)['object']['sha'])




def preflight():
    # Existing closed evidence, not an approval. No request, allocation, Android key, or user data.
    pub = ReadOnly(PUBLIC, os.environ.pop('GITHUB_READ'))
    bc = ReadOnly(PRIVATE, os.environ.pop('QA_READ'))
    floor = release_floor(pub)
    need(floor >= 12308)
    qa_passed(pub, 'bba8d32b9d960c86f8c6837e645f0f933ddd7856', 50442287545)
    print('BHO1116_PUBLIC_QA_METADATA_OK', flush=True)
    meta = bc.get('')
    need(meta['id'] == BID and meta['private'] is True and meta['full_name'] == PRIVATE)
    need(sha(bc.get('/git/ref/heads/' + PRIVATE_BRANCH)['object']['sha'], 40))
    print('BHO1116_PRIVATE_REF_READ_OK', flush=True)
    checked = bc.get('/git/ref/heads/' + PRIVATE_BRANCH)['object']['sha']
    # This diagnostic cannot produce a release proof or export version metadata.
    # An inaccessible event blocks issue; functional QA still exercises Java and Firebase.
    try:
        files = review(bc, checked)
        need(len(files) > 0)
    except urllib.error.HTTPError as error:
        code = error.code if error.code in (401,403,404,429,500,502,503,504) else 0
        print('BHO1116_ISSUE_BLOCKED_ACTOR_HTTP_' + str(code))
        return
    except (KeyError, TypeError, ValueError):
        print('BHO1116_ISSUE_BLOCKED_ACTOR_NOT_ATTESTED')
        return
    print('BHO1116_PRIVATE_REVIEW_READ_OK_NO_NEW_APPROVAL')


def main():
    if sys.argv[1:] == ['preflight']:
        preflight(); return
    if sys.argv[1:] == ['stamp']:
        p = Path('superapp/shell/android/app/build.gradle')
        need(p.resolve(strict=True) == p.absolute() and p.is_file())
        code, version = os.environ['PRIVATE_VERSION_CODE'], os.environ['PRIVATE_VERSION_NAME']
        need(re.fullmatch(r'[1-9][0-9]{0,9}', code) and re.fullmatch(r'[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}', version))
        data, a = re.subn(r'(versionCode\s+)\d+', lambda m:m[1]+code, p.read_text())
        data, b = re.subn(r'(versionName\s+)"[^"]*"', lambda m:m[1]+'"'+version+'"', data)
        need(a == b == 1); p.write_text(data); return
    need(sys.argv[1:] == ['verify'])
    req, head = read_request(); private_approval(req, head)
    with Path(os.environ['GITHUB_ENV']).open('a', encoding='ascii') as out:
        for name, field in [('PRIVATE_VERSION_CODE','version_code'),('PRIVATE_VERSION_NAME','version_name'),('PRIVATE_RECIPE','recipe_commit'),('PRIVATE_REQUEST','request_id')]:
            out.write(name + '=' + str(req[field]) + '\n')
    print('BHO1116_PRIVATE_APPROVAL_VERIFIED_READ_ONLY')


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as error:
        status = error.code if error.code in (401, 403, 404, 429, 500, 502, 503, 504) else 0
        sys.exit('BHO1116_PASSENGER_REVIEW_HTTP_' + str(status))
    except Exception:
        sys.exit('BHO1116_PASSENGER_APPROVAL_REJECTED')
