import sys; from cloth import *; from tosee import *; from PIL import Image
HEAD=np.load('../w/built.npz')
V3=[WHOLE[0],WHOLE[1],WHOLE[3],dict(**{'from':[10,-20,130]},at=[0,-36,0],fov=33),dict(**{'from':[-110,-10,70]},at=[0,-40,0],fov=33)]
def meshes(name):
    out=[mesh('head',HEAD['P'],HEAD['idx'],nor=HEAD['NN'],color='#b08a74')]
    for q in np.load(f'w/{name}.npz',allow_pickle=True)['parts']:
        tx={}; n=q['name']; c='#ffffff'
        if n in('hands','neck'): c='#b08a74'
        else:
            for a,b in (('diffuseTexture','map'),('normalmapTexture','normalMap')):
                f=q['mat'].get(a); f=f and glob.glob(q['dir']+os.path.basename(f))
                if f:
                    p=f'{n}_{b}.jpg'; tx[b]=p
                    if not os.path.exists('see/'+p): Image.open(f[0]).convert('RGB').save('see/'+p,quality=92)
        o=np.repeat((.25+.75*q['O'])[:,None],3,1); out.append(mesh(name+n,q['P'],q['F'],uv=q['U'],nor=q['N'],col=o,color=c,**tx))
    return out
if __name__=='__main__':
    for n in sys.argv[1:]: show(f'w/o-{n}.jpg',meshes(n),floor=float(FLOOR),views=V3)
    from PIL import Image
    I=[Image.open(f'w/o-{n}.jpg') for n in sys.argv[1:]]; w,h=I[0].size; W=Image.new('RGB',(w,len(I)*h)); [W.paste(i,(0,k*h)) for k,i in enumerate(I)]; W=W.resize((1700,1700*W.size[1]//W.size[0])); W.save('w/o.jpg',quality=90); print(W.size)
