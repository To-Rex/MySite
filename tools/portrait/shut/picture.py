# the picture of the lids when they are shut, one eye over the other: most of that skin is folded away in the open eye, and what the head's own picture has there is a crease drawn wide.
# Its broad colour is from the photograph with the flash (38), what is fine in it from the one by the lamp (36), and what shines from none; as light as the head's own skin beside it. Writes lids.webp
from flat import *
def blur(a,m,s): return np.stack([gaussian_filter(np.where(m,a[...,k],0),s) for k in range(a.shape[-1])],-1)/np.maximum(gaussian_filter(m.astype(float),s),1e-3)[...,None]
SK=lin(np.asarray(Image.open('../../src/assets/men/skin.webp').convert('RGB')).astype(np.float32)/255)
def pic(s):
    F_=flat(s); on,pos,n,uv=F_; h,w=on.shape; uv=np.nan_to_num(uv); base=np.stack([map_coordinates(SK[...,k],[(1-uv[...,1])*SK.shape[0]-.5,uv[...,0]*.8*SK.shape[1]-.5],order=1,mode='nearest') for k in range(3)],-1)
    got={v:look(v,s,F_) for v in (38,36,37)}; line,fold=got[38][3]; ee=(E1_-(np.arange(h)+.5)/PX)[:,None]; aa=(SPAN[s][0]+(np.arange(w)+.5)/PX)[None]; out=-1 if s==0 else 1; lid=on&(ee>line+.3)&(ee<42)
    lg={v:np.log(np.nan_to_num(g[0])+.004) for v,g in got.items()}
    # what is broad: by the flash, whose own light is known; without what shines and without hairs
    c38=np.nan_to_num(got[38][0]); f=np.clip(np.nan_to_num(got[38][1]),.25,1); al=c38/np.stack([gaussian_filter(f,PX*1.5)]*3,-1)**.8; y=al@np.float32([.3,.55,.15]); ref=np.stack([gaussian_filter(np.where(lid,y,0),PX*4)],0)[0]/np.maximum(gaussian_filter(lid.astype(float),PX*4),1e-3); ok=lid&(y<ref*1.12)&(y>ref*.72)&(ee<38)
    al=np.log(al+1e-4); plate=ok&(ee<fold); up=ok&(ee>=fold); lo_=blur(al,plate,PX*3.); hi_=blur(al,up,PX*3.5); u=np.clip((ee-fold)/2.2+.5,0,1)[...,None]; broad=lo_*(1-u)+hi_*u
    # what is fine: from the lamp's photograph, and where that shines from whichever shines least
    fine={v:np.clip((lg[v]-blur(lg[v],on&(ee>line-1),PX*3.))@np.float32([.3,.55,.15]),-1.2,1) for v in lg}; d=fine[36]; top=np.maximum(np.minimum(np.minimum(fine[36],fine[37]),fine[38]),-.02); d=np.where(d>.035,np.minimum(d,np.maximum(top,.035)),d)*.9
    al=broad+d[...,None]*np.float32([.85,1.,1.1])
    # as light as the skin over the fold is in the head's own picture
    q=on&(ee>fold+4)&(ee<fold+16)&(np.abs(aa)<40); g=np.median(np.log(base[q]+1e-4),0)-np.median(al[q],0); al=np.exp(al+g); print('RL'[s],'gain',np.exp(g).round(2)); return np.clip(al,0,1),base,got,ee,line,fold
if __name__=='__main__':
    R=[]; k=3.6/PX
    for s in (0,1):
        al,base,got,ee,line,fold=pic(s); h,w=al.shape[:2]; on=flat(s)[0]; inner=(SPAN[s][0]+(np.arange(w)+.5)/PX)*(1 if s==0 else -1); ok=on&(ee>line-.6)&(inner<53)[None]; soft=blur(al,ok&(ee>line+2),PX*4); far=gaussian_filter((ok&(ee>line+2)).astype(float),PX*4)[...,None]; soft=soft*np.clip(far*30,0,1)+np.median(al[ok],0)*(1-np.clip(far*30,0,1)); al=np.where(ok[...,None],al,soft)
        R.append(np.asarray(Image.fromarray((un(np.clip(al,0,1))*255+.5).astype(np.uint8)).resize((int(w*k),int(h*k)),Image.LANCZOS)))
    im=Image.fromarray(np.concatenate(R,0)); im.save('../../src/assets/men/lids.webp',quality=84,method=6); print(im.size)
