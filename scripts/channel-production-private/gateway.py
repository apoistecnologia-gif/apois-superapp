"""Unauthenticated HTTPS boundary checks. No user, token, device registration or ride."""
from http.client import HTTPSConnection
import ssl
from sys import exit

HOST = 'cartografia.apoisbrasil.com.br'
APP = 'https://localhost'
BAD = 'https://invalid.example'
PROFILE = 'corridas-prod-v1'
ARCHIVE = '/maps/v1/nordeste.pmtiles'


def check(status, headers, expected, *, preflight=False):
    if status != expected or headers.get('location') is not None:
        raise ValueError('STATUS')
    if expected != 404 and headers.get('x-apois-map-profile') != PROFILE:
        raise ValueError('PROFILE')
    if expected == 403 and 'access-control-allow-origin' in headers:
        raise ValueError('ORIGIN')
    if preflight:
        if headers.get('access-control-allow-origin') != APP:
            raise ValueError('CORS')
        allowed = {item.strip().lower() for item in headers.get('access-control-allow-headers', '').split(',')}
        if not {'range', 'authorization'} <= allowed:
            raise ValueError('CORS_HEADERS')


def probe(method, path, expected, origin=APP):
    conn = HTTPSConnection(HOST, 443, timeout=12, context=ssl.create_default_context())
    headers = {'Origin': origin, 'User-Agent': 'APOIS-mobile-production-gate/1'}
    if method == 'OPTIONS':
        headers.update({'Access-Control-Request-Method': 'GET',
                        'Access-Control-Request-Headers': 'authorization, range'})
    elif path == ARCHIVE:
        headers['Range'] = 'bytes=0-0'
    try:
        conn.request(method, path, headers=headers)
        response = conn.getresponse()
        data = {k.lower(): v for k, v in response.getheaders()}
        check(response.status, data, expected, preflight=method == 'OPTIONS')
    finally:
        conn.close()


def main():
    for case in [('GET', ARCHIVE, 401), ('HEAD', ARCHIVE, 401), ('OPTIONS', ARCHIVE, 204),
                 ('GET', '/maps/v3/reverse', 401), ('GET', '/maps/v3/reverse', 403, BAD),
                 ('POST', '/maps/v4/address-point', 401), ('GET', '/navigation/v1/route', 404)]:
        probe(*case)
    print('BHO1114_HTTPS_GATE_PASS_UNAUTHENTICATED_BOUNDARY_ONLY')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        exit('BHO1114_HTTPS_GATE_REJECTED')
