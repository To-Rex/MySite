# Packs whole numbers so that gzip has something to find: what is written is how far each differs from the one before.
import numpy as np
def zig(d): d=d.astype(np.int32); return ((d<<1)^(d>>31)).astype(np.uint32)&0xffff
def planes(z): z=z.astype('<u2').reshape(-1); return (z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes()
def rows(a,shift=0,delta=True):
    """a: (n, stride) of 16-bit numbers. Component by component, low bytes first, then the high ones."""
    q=np.asarray(a).astype(np.int64); q=q>>shift; d=np.diff(q,axis=0,prepend=q[:1]*0) if delta else q; return planes(zig(d.T.reshape(-1)))
def index(i):
    """Each corner by how long ago it was new: 0 is the next new one."""
    top=0; out=np.empty(len(i),np.uint16)
    for k,v in enumerate(i.tolist()):
        out[k]=top-v; top+=v==top
    return planes(out)
def order(tri,n):
    """Triangles so that each uses the corners just used, and corners in the order they are first met."""
    tri=np.asarray(tri); at=[[] for _ in range(n)]
    for t,(a,b,c) in enumerate(tri.tolist()): at[a].append(t); at[b].append(t); at[c].append(t)
    done=np.zeros(len(tri),bool); when=np.full(n,-10**9); left=np.array([len(a) for a in at]); T=tri.tolist(); out=[]; nxt=0; now=0; recent=[]
    while len(out)<len(T):
        best=None
        for v in reversed(recent[-24:]):
            for t in at[v]:
                if done[t]: continue
                s=sum((when[u]>=0)*(3+max(0,16-(now-when[u]))/16)+(2/(left[u])**.5) for u in T[t])
                if best is None or s>best[0]: best=(s,t)
            if best is not None and best[0]>10: break
        if best is None:
            while done[nxt]: nxt+=1
            best=(0,nxt)
        t=best[1]; done[t]=True; tr=T[t]; new=[when[u]<0 for u in tr]
        # the new corner last, which keeps the way round
        r=(max(range(3),key=lambda k:new[k]*4+k*.1)+1)%3 if any(new) and not all(new) else 0; tr=tr[r:]+tr[:r]; out.append(tr)
        for u in tr: left[u]-=1; when[u]=now; now+=1; recent.append(u)
        if len(recent)>400: recent=recent[-64:]
    out=np.array(out); u,first=np.unique(out.reshape(-1),return_index=True); old=u[np.argsort(first)]; new=np.full(n,-1); new[old]=np.arange(len(old)); return new[out],old
def octa(n):
    n=n/np.abs(n).sum(1,keepdims=True); u=n[:,:2].copy(); f=n[:,2]<0; s=np.where(u>=0,1,-1); u[f]=(1-np.abs(n[f][:,[1,0]]))*s[f]; return np.round((u*.5+.5)*65535).clip(0,65535).astype(np.int64)
def morton(p,cell):
    q=np.floor((p-p.min(0))/cell).astype(np.int64); k=np.zeros(len(p),np.int64)
    for b in range(10):
        for c in range(3): k|=((q[:,c]>>b)&1)<<(3*b+c)
    return np.argsort(k,kind='stable')
