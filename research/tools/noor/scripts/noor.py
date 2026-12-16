#!/usr/bin/env python3
"""Public read-only Noor API requests. Python standard library; no account keys."""
import argparse
import copy
import datetime as dt
import hashlib
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
REFERENCES = ROOT / 'references'
PRESETS = json.loads((REFERENCES / 'requests.json').read_text(encoding='utf-8'))
BASES = {'quran': 'https://apiquran.inoor.ir/api/',
         'hadith': 'https://hadith.inoor.ir/service/api/',
         'history': 'https://tarikh.inoor.ir/api/',
         'qamus': 'https://qamus-api.inoor.ir/',
         'imamali': 'https://imamali.inoor.ir/', 'ai': 'https://ai.inoor.ir/'}
HOSTS = {urllib.parse.urlsplit(u).hostname for u in BASES.values()}
MAX_BYTES = 12 * 1024 * 1024

class PublicRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u = urllib.parse.urlsplit(newurl)
        if u.scheme != 'https' or u.hostname not in HOSTS:
            raise ValueError('Redirect outside public Noor API hosts blocked')
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def decoded(raw):
    """Decode double-encoded JSON, preserving HTML/error strings as data."""
    try:
        value = json.loads(raw)
    except (ValueError, TypeError):
        return raw
    for _ in range(2):
        if not isinstance(value, str) or not value.lstrip().startswith(('{', '[')):
            break
        try:
            value = json.loads(value)
        except ValueError:
            break
    return value

def inspect_payload(value):
    issues = []
    def visit(v, path='', depth=0, payload=False):
        if depth > 9:
            return
        if payload and isinstance(v, str) and re.search(r'<(?:!doctype|html|title)\b', v, re.I):
            issues.append(path + ': HTML returned in place of structured API data')
        if isinstance(v, list):
            for i, item in enumerate(v[:50]):
                if isinstance(item, (dict, list)):
                    visit(item, path + '[' + str(i) + ']', depth + 1)
            return
        if not isinstance(v, dict):
            return
        for k in ('isSuccess', 'IsSuccess', 'successful'):
            if v.get(k) is False:
                issues.append(path + '.' + k + '=false')
        if v.get('errors'):
            issues.append(path + ': GraphQL errors')
        for k in ('exception', 'Exception'):
            if v.get(k):
                issues.append(path + '.' + k + ': exception returned')
        for k in ('statusCode', 'StatusCode'):
            n = v.get(k)
            if isinstance(n, (str, int)) and str(n).isdigit() and int(n) >= 400:
                issues.append(path + '.' + k + '=' + str(n))
        for k, item in v.items():
            if k in ('data', 'Data') and (item is None or item == ''):
                issues.append(path + '.' + k + ': empty/null payload')
            if isinstance(item, (dict, list)) or k in ('data', 'Data'):
                visit(item, path + '.' + k, depth + 1, k in ('data', 'Data'))
    visit(value, payload=True)
    if value is None or value == '':
        issues.append('Empty/null response')
    if isinstance(value, dict) and isinstance(value.get('data'), dict):
        data = value['data']
        if data and all(v is None for v in data.values()):
            issues.append('All root data fields are null')
    return list(dict.fromkeys(issues))

def guard_query(query):
    # Queries can have fragments and aliases. Never execute mutations or subscriptions.
    code = re.sub(r'"(?:[^"\\]|\\.)*"', '""', query)
    code = re.sub(r'#[^\n]*', '', code)
    if re.search(r'\b(mutation|subscription)\b', code):
        raise ValueError('Only read-only GraphQL queries are supported')
    if re.search(r'\b(currentUser|updateUser|__schema|__type)\b', code):
        raise ValueError('Account and introspection operations are outside this tool')
    if not re.search(r'\bquery\b', code):
        raise ValueError('Use an explicit query operation')

def build_request(spec):
    service = spec['service']
    path = spec['path']
    if service not in BASES or '://' in path or '..' in path or path.startswith('/'):
        raise ValueError('Invalid public API service/path')
    method = spec.get('method', 'GET').upper()
    if method not in ('GET', 'POST'):
        raise ValueError('Only catalogued GET/read-only POST requests are supported')
    url = BASES[service] + path
    params = spec.get('params', {})
    def scalar(v):
        return str(v).lower() if isinstance(v, bool) else v
    params = {k: [scalar(x) for x in v] if isinstance(v, list) else scalar(v)
              for k, v in params.items() if v is not None}
    if params:
        url += '?' + urllib.parse.urlencode(params, doseq=True)
    headers = {'User-Agent': 'NoorResearchSkill/1.0', 'Accept': 'application/json'}
    if service == 'history':
        headers.update({'X-Requested-With': 'XMLHttpRequest', 'Referer': 'https://tarikh.inoor.ir/'})
    elif service == 'quran':
        headers['Referer'] = 'https://quran.inoor.ir/'
    if spec.get('version'):
        headers['X-Api-Version'] = str(spec['version'])
    body = spec.get('body')
    if spec.get('query_file'):
        source = (REFERENCES / spec['query_file']).resolve()
        if not source.is_relative_to(REFERENCES.resolve()):
            raise ValueError('Query path must be within bundled references')
        query = source.read_text(encoding='utf-8')
        guard_query(query)
        body = {'query': query, 'variables': spec.get('variables', {})}
    data = None
    if body is not None:
        if spec.get('encoding') == 'form':
            data = urllib.parse.urlencode(body).encode('utf-8')
            headers['Content-Type'] = 'application/x-www-form-urlencoded'
        else:
            data = json.dumps(body, ensure_ascii=False).encode('utf-8')
            headers['Content-Type'] = 'application/json'
    if method == 'GET' and data is not None:
        raise ValueError('GET body is not allowed')
    return urllib.request.Request(url, data=data, headers=headers, method=method), body

def request(spec, timeout=25):
    req, body = build_request(spec)
    result = {'retrieved_at': dt.datetime.now(dt.timezone.utc).isoformat(),
              'request': {'method': req.method, 'url': req.full_url, 'body': body},
              'http_status': None, 'ok': False, 'issues': []}
    opener = urllib.request.build_opener(PublicRedirect())
    for attempt in range(3):
        try:
            with opener.open(req, timeout=timeout) as r:
                raw = r.read(MAX_BYTES + 1)
                result['http_status'] = r.status
                result['final_url'] = r.url
            if len(raw) > MAX_BYTES:
                raise ValueError('Response exceeds bounded read limit; use a smaller page')
            result['sha256'] = hashlib.sha256(raw).hexdigest()
            result['response'] = decoded(raw.decode('utf-8-sig'))
            result['issues'] = inspect_payload(result['response'])
            result['ok'] = not result['issues']
            return result
        except urllib.error.HTTPError as e:
            if e.code in (408, 500, 502, 503, 504) and attempt < 2 and not e.headers.get("Retry-After"):
                time.sleep(2 ** (attempt + 1))
                continue
            result['http_status'] = e.code
            result['response'] = decoded(e.read(65536).decode('utf-8', errors='replace'))
            result['issues'] = ['HTTP ' + str(e.code)] + inspect_payload(result['response'])
            return result
        except (TimeoutError, urllib.error.URLError) as e:
            if attempt < 2:
                time.sleep(2 ** (attempt + 1))
                continue
            result['issues'] = [str(e)]
            return result
        except (ValueError, UnicodeError) as e:
            result['issues'] = [str(e)]
            return result
    return result

def set_value(obj, key, value):
    parts = key.split('.')
    cur = obj
    for part in parts[:-1]:
        cur = cur.setdefault(part, {})
        if not isinstance(cur, dict):
            raise ValueError('Set path crosses non-object: ' + key)
    cur[parts[-1]] = value

def get_value(obj, key):
    if not key:
        return obj
    for part in key.split('.'):
        obj = obj[part]
    return obj

def specification(args):
    s = copy.deepcopy(PRESETS[args.name])
    target = s.get('set_target') or ('variables' if s.get('query_file') else
                                   'body' if 'body' in s else 'params')
    for item in args.set:
        key, separator, raw = item.partition('=')
        if not separator or not key:
            raise ValueError('--set requires key=value; JSON values are supported')
        set_value(s.setdefault(target, {}), key, decoded(raw))
    return s

def pages(spec, args):
    items, ids, logs = [], set(), []
    total = None
    complete = False
    issues = []
    target = spec.get('set_target') or ('variables' if spec.get('query_file') else
                                      'body' if 'body' in spec else 'params')
    for number in range(1, args.max_pages + 1):
        set_value(spec.setdefault(target, {}), args.page_key, number)
        r = request(spec, args.timeout)
        logs.append({k: v for k, v in r.items() if k != 'response'})
        if not r['ok']:
            issues += r['issues']
            break
        try:
            rows = get_value(r['response'], args.items_path)
            if not isinstance(rows, list):
                raise ValueError('items-path is not a list')
            if args.count_path:
                total = int(get_value(r['response'], args.count_path))
            added = 0
            for row in rows:
                identity = json.dumps(get_value(row, args.id_path), ensure_ascii=False, sort_keys=True)
                if identity == 'null':
                    raise ValueError('Null identity; choose a valid id-path')
                if identity not in ids:
                    ids.add(identity)
                    items.append(row)
                    added += 1
            if total is not None and len(items) >= total:
                complete = True
                break
            if not rows:
                complete = total is None
                if total is not None:
                    issues.append('Empty page before advertised count was reached')
                break
            if added == 0:
                issues.append('Repeated page; pagination may be ignored')
                break
        except (KeyError, TypeError, ValueError) as e:
            issues.append(str(e))
            break
    if not complete and not issues:
        issues.append('Page limit reached; result is incomplete')
    return {'complete': complete, 'advertised_count': total, 'unique_count': len(items),
            'pages_received': len(logs), 'issues': issues, 'items': items, 'requests': logs}

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest='command', required=True)
    sub.add_parser('list')
    for command in ('preset', 'pages'):
        parser = sub.add_parser(command)
        parser.add_argument('name', choices=sorted(PRESETS))
        parser.add_argument('--set', action='append', default=[])
        parser.add_argument('--timeout', type=int, default=25, choices=range(1, 61))
        parser.add_argument('--output', type=pathlib.Path)
        if command == 'preset':
            parser.add_argument('--request-only', action='store_true')
        else:
            parser.add_argument('--page-key', required=True)
            parser.add_argument('--items-path', required=True)
            parser.add_argument('--id-path', required=True)
            parser.add_argument('--count-path')
            parser.add_argument('--max-pages', type=int, default=20, choices=range(1, 101))
    args = ap.parse_args()
    try:
        if args.command == 'list':
            value = {n: {'service': s['service'], 'method': s['method'], 'path': s['path']}
                     for n, s in PRESETS.items()}
        else:
            spec = specification(args)
            if args.command == 'pages':
                value = pages(spec, args)
            elif args.request_only:
                req, body = build_request(spec)
                value = {'method': req.method, 'url': req.full_url, 'headers': dict(req.headers), 'body': body}
            else:
                value = request(spec, args.timeout)
        output = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
        if getattr(args, 'output', None):
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(output, encoding='utf-8')
            print(str(args.output.resolve()))
        else:
            print(output, end='')
        if isinstance(value, dict) and (value.get('ok') is False or value.get('complete') is False):
            return 2
        return 0
    except (ValueError, KeyError, TypeError, OSError) as e:
        print(json.dumps({'ok': False, 'issues': [str(e)]}, ensure_ascii=False), file=sys.stderr)
        return 2

if __name__ == '__main__':
    raise SystemExit(main())
