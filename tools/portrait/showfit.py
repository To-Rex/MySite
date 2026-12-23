import sys; from show import *
F=np.load('w/faces.npz'); SHAPES=list(F['shapes']); rows=[]
def face(v,bend=1.):
    X=G+np.tensordot(F['w_'+v],np.stack([D[NM.index(n)] for n in SHAPES]),1); X[:9409]+=bend*F['bend_'+v]; return X
if __name__=='__main__':
    for v in sys.argv[1].split(','):
        q=F['cam_'+v]; X=balls(face(v)); r=Ro.from_rotvec(q[:3]).as_matrix(); Y=X@r.T+q[3:6]; z=-Y[:,2]; k=.25; P=np.stack([3024/2+q[6]*1000*Y[:,0]/z,4032/2-q[6]*1000*Y[:,1]/z],-1)*k; im=draw(X,P,z,756,1008,r,(.1,.25,.95)); ph=np.array(ImageOps.exif_transpose(Image.open(f'raw/{v}.jpg')).convert('RGB').resize((756,1008)))
        c=P[L68[33]]; x0=int(np.clip(c[0]-250,0,256)); y0=int(np.clip(c[1]-260,0,1008-560)); rows.append(np.concatenate([ph[y0:y0+560,x0:x0+500],im[y0:y0+560,x0:x0+500]],1))
    n=2; Image.fromarray(np.concatenate([np.concatenate(rows[i:i+n]+[np.zeros_like(rows[0])]*(n-len(rows[i:i+n])),1) for i in range(0,len(rows),n)])).save('w/show.png')
