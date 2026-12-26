# The page's table files: read whole, changed, and written as they were (tools/portrait/pack.py, menWear.ts).
import gzip, struct, json, numpy as np
def raw(b,o,s):
    al=s['count']*s.get('stride',1); d=np.frombuffer(b,np.uint8,al*2,o+s['at']); return d[:al].astype(np.int64)|(d[al:].astype(np.int64)<<8)
def read(f):
    b=gzip.open(f).read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); out={}
    for k,s in h['arrays'].items():
        w=raw(b,4+n,s)
        if k.endswith('Index'):
            top=0; i=np.empty(len(w),np.int64)
            for j,v in enumerate(w.tolist()): i[j]=top-v; top+=v==0
            out[k]=i.reshape(-1,3); continue
        w=(w>>1)^-(w&1); w=w.reshape(s.get('stride',1),s['count']); w=w if s.get('plain') else np.cumsum(w,1); out[k]=((w<<s.get('shift',0))&65535).T
    return h,out
planes=lambda u:np.concatenate([(u&255).astype(np.uint8),(u>>8).astype(np.uint8)]).tobytes()
def places(h,A,i): return np.array(h['low'])+A[f'{i}Position']/65535*h['span']
def normals(A,k):
    q=A[k]/65535*2-1; n=np.c_[q,1-np.abs(q).sum(1)]; f=n[:,2]<0; s=np.where(n[:,:2]>=0,1,-1); n[f,:2]=(1-np.abs(n[f][:,[1,0]]))*s[f]; return n/np.linalg.norm(n,axis=1,keepdims=True)
