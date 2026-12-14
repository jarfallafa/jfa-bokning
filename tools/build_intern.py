# Krypterar interna rollbeskrivningar. Koden anges via env JFA_KOD, sparas aldrig i repot.
import os,sys,json,secrets,hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
src,out=sys.argv[1],'roller/intern'
docs=json.load(open(sys.argv[2],encoding='utf8'))  # [{t,g,f}]
code=os.environ['JFA_KOD'].strip().upper()
salt=secrets.token_bytes(16); it=600000
key=hashlib.pbkdf2_hmac('sha256',code.encode(),salt,it,32); a=AESGCM(key)
enc=lambda b:(lambda iv:iv+a.encrypt(iv,b,None))(secrets.token_bytes(12))
os.makedirs(out,exist_ok=True)
for f in os.listdir(out): os.remove(os.path.join(out,f))
idx=[]
for i,d in enumerate(docs):
    n=f'd{i:02d}-{secrets.token_hex(4)}.bin'
    open(f'{out}/{n}','wb').write(enc(open(os.path.join(src,d['f']),'rb').read()))
    idx.append(dict(t=d['t'],g=d['g'],d=d.get('d',''),n=n,f=d['f']))
open(f'{out}/index.bin','wb').write(enc(json.dumps(idx,ensure_ascii=False).encode()))
json.dump(dict(salt=salt.hex(),it=it),open(f'{out}/meta.json','w'))
print(len(idx),'dokument krypterade')
