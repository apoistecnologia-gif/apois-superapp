#!/usr/bin/env python3
"""Encrypted transfer of public aggregate data only; no database credential."""
import base64, hashlib, json, os, pathlib, subprocess, sys
src=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(mode=0o700,exist_ok=False)
pub=pathlib.Path(__file__).with_name("transfer-recipient.pem")
key=os.urandom(32)
wrapped=subprocess.run(["openssl","pkeyutl","-encrypt","-pubin","-inkey",str(pub),"-pkeyopt","rsa_padding_mode:pkcs1"],input=key,stdout=subprocess.PIPE,check=True).stdout
manifest=json.loads((src/"manifest.json").read_text())
nonces=set()
for e in manifest["files"]:
    data=(src/e["name"]).read_bytes()
    assert hashlib.sha256(data).hexdigest()==e["sha256"]
    iv=b"\0"*8+os.urandom(8)
    assert iv not in nonces;nonces.add(iv)
    cipher=subprocess.run(["openssl","enc","-chacha20","-K",key.hex(),"-iv",iv.hex()],input=data,stdout=subprocess.PIPE,check=True).stdout
    filename=e["name"]+".enc"
    (out/filename).write_text(base64.b64encode(cipher).decode("ascii"),encoding="ascii")
    e.update(cipher=filename,iv=iv.hex(),cipher_sha256=hashlib.sha256(cipher).hexdigest())
manifest.update(wrapped_key=wrapped.hex(),algorithm="RSA-PKCS1-2048+ChaCha20-256",recipient_sha256=hashlib.sha256(pub.read_bytes()).hexdigest())
(out/"manifest.json").write_text(json.dumps(manifest,sort_keys=True,separators=(",",":")),encoding="utf-8")
print("CNEFE_ENCRYPTED_AGGREGATE_PACKAGE_READY")
