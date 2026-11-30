#!/usr/bin/env python3
"""Public IBGE CNEFE feasibility probe; aggregate evidence only, no address DB.
No individual house numbers, coordinates, complements or resident data in output.
"""
import argparse, collections, csv, hashlib, html.parser, io, json, math, pathlib, re, unicodedata, urllib.parse, urllib.request, zipfile
BASE="https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/"
CITIES={"2611101":("26_PE","Petrolina"),"2918407":("29_BA","Juazeiro"),"2208007":("22_PI","Picos"),"2205003":("22_PI","Itainópolis")}
MAX_ZIP=32*1024*1024
MAX_CSV=256*1024*1024
FIELDS={"COD_MUNICIPIO","NOM_TIPO_SEGLOGR","NOM_TITULO_SEGLOGR","NOM_SEGLOGR","DSC_LOCALIDADE","CEP","LATITUDE","LONGITUDE","NV_GEO_COORD"}
def require(v,m):
    if not v:raise ValueError(m)
def norm(v):
    return " ".join("".join(c for c in unicodedata.normalize("NFD",(v or "").casefold()) if not unicodedata.combining(c)).split())
class Links(html.parser.HTMLParser):
    def __init__(self):super().__init__();self.href=[]
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            href=dict(attrs).get("href","")
            if href:self.href.append(href)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
def read_url(url,limit):
    # Redirects must remain on the official IBGE HTTPS origin.
    require(urllib.parse.urlsplit(url).scheme=="https" and urllib.parse.urlsplit(url).hostname=="ftp.ibge.gov.br","unexpected source")
    with urllib.request.build_opener(NoRedirect()).open(urllib.request.Request(url,headers={"User-Agent":"APOIS-HML-CNEFE-coverage-probe/1.0"}),timeout=25) as r:
        require(urllib.parse.urlsplit(r.geturl()).scheme=="https" and urllib.parse.urlsplit(r.geturl()).hostname=="ftp.ibge.gov.br","unexpected source")
        data=r.read(limit+1)
        require(len(data)<=limit,"download bound")
        return data
def url_for(code):
    folder,name=CITIES[code];directory=BASE+folder+"/"
    parser=Links();parser.feed(read_url(directory,2*1024*1024).decode("utf-8",errors="replace"))
    matches=[h for h in parser.href if re.fullmatch(code+r"_[^/\\?]+\.zip",urllib.parse.unquote(h),re.I)]
    require(len(matches)==1,"municipality ZIP not uniquely listed: "+code)
    return urllib.parse.urljoin(directory,matches[0])
