# in: npz with a,b (gray float, 0..1) and m (where a is known). out: flow a->b, and how sure
import sys,numpy as np,cv2
z=np.load(sys.argv[1]); out={}
cv2.setNumThreads(4)
def even(x,m,s):
    m=m.astype(np.float32); g=lambda q:cv2.GaussianBlur(q,(0,0),s); d=np.maximum(g(m),1e-3); mu=g(x*m)/d; v=np.sqrt(np.maximum(g((x-mu)**2*m)/d,1e-7)); return np.where(m>0,np.clip((x-mu)/(v+.004)*.22+.5,0,1),.5).astype(np.float32)
for k in [f[2:] for f in z.files if f.startswith('a_')]:
    a,b,m,mb=z['a_'+k].astype(np.float32),z['b_'+k].astype(np.float32),z['m_'+k],z['n_'+k]; s=float(z['s_'+k])
    a=even(a,m,s); b=even(b,mb,s); u8=lambda x:(x*255).astype(np.uint8)
    d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(0); d.setPatchSize(12); d.setPatchStride(4); d.setGradientDescentIterations(40); d.setVariationalRefinementIterations(8); d.setVariationalRefinementAlpha(30.)
    f=d.calc(u8(a),u8(b),None); g=d.calc(u8(b),u8(a),None); h,w=a.shape; y,x=np.mgrid[:h,:w].astype(np.float32)
    back=cv2.remap(g,x+f[...,0],y+f[...,1],cv2.INTER_LINEAR); fb=np.hypot(*(f+back).transpose(2,0,1)); bw=cv2.remap(b,x+f[...,0],y+f[...,1],cv2.INTER_LINEAR)
    G=lambda q:cv2.GaussianBlur(q,(0,0),7); ma,mb_=G(a),G(bw); cc=(G(a*bw)-ma*mb_)/np.sqrt(np.maximum((G(a*a)-ma**2)*(G(bw*bw)-mb_**2),1e-7)); cc=np.where(m>0,cc,0); cc[cv2.erode(m.astype(np.uint8),np.ones((15,15)))==0]=0
    out['f_'+k]=f.astype(np.float32); out['c_'+k]=cc.astype(np.float32); out['e_'+k]=fb.astype(np.float32)
np.savez(sys.argv[2],**out)
