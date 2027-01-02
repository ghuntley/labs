"""Copy the text part of every source file, dropping embedded sprite data."""
import os,sys
src,dst=sys.argv[1],sys.argv[2]
tot=0
for r,ds,fs in os.walk(src):
    ds[:]=[d for d in ds if d!='.git']
    for f in fs:
        p=os.path.join(r,f)
        if f.endswith(('.DATA','.BIN','.C','.GR','.LOG','.log','.MAP')) or f in('TOSZ','Bible.TXT','PCIDevices.DD'): continue
        b=open(p,'rb').read()
        t=b.split(b'\0')[0].decode('cp437').replace('\r','')
        t=''.join(c if c>=' ' or c in '\n\t' else (' ' if c=='\x1f' else '') for c in t)
        o=os.path.join(dst,os.path.relpath(p,src))
        os.makedirs(os.path.dirname(o),exist_ok=True)
        open(o,'w').write(t); tot+=len(t)
print(tot)
