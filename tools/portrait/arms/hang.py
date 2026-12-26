# The sculpt's left arm, hung as the page's arms hang: its own bones, its fingers let go. -> posed_<side>.npz
import bpy, numpy as np, sys, math, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix, Vector, Quaternion
B='../../dl/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
l=np.load('lines.npz'); src=np.load('src.npz')['P2']
n_=lambda v:np.asarray(v,float)/np.linalg.norm(v)
back=n_([.887,.454,.091]); up=n_(np.array([-.437,.886,-.155])-back*(np.array([-.437,.886,-.155])@back)); rt=np.cross(up,back)
def mid(x,y,deep=.5):   # the middle of the hand under a place of its back, `deep` of the way from the back
    q=src[(abs(src@rt-x)<.22)&(abs(src@up-y)<.22)&(src[:,1]<92)]; b=q@back; return x*rt+y*up+(b.max()+(b.min()-b.max())*deep)*back
at=lambda n,i:l[n][int(i)]*(1-i%1)+l[n][min(int(i)+1,len(l[n])-1)]*(i%1)
def tip(n): t=l['tips'][['thumb','index','middle','ring','little'].index(n)]; return l[n][0]*.4+t*.6
J={'shoulder':np.array([19.,133,-1.5]),'elbow':np.array([28.4,110.2,-.9]),'wrist':np.array([37.5,87.5,6.4])}
F={'index':(mid(-14.1,52.4,.42),at('index',10.8),at('index',5.8),tip('index')),'middle':(mid(-12.05,52.2,.42),at('middle',12.3),at('middle',6.8),tip('middle')),
   'ring':(mid(-10.0,52.0,.42),at('ring',12.3),at('ring',6.8),tip('ring')),'little':(mid(-8.2,51.7,.42),at('little',10),at('little',5.8),tip('little')),
   'thumb':(mid(-12.6,58.3,.55),mid(-15.9,56.9,.5),at('thumb',7.2),tip('thumb'))}
side=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'left'
from relaxed import *   # HANG (shoulder, elbow, wrist), PALM, CURL, SPREAD, THUMB for each side
want=HANG[side]
# lengths first: along the straight arm, before anything turns
def stretch(P):
    P=P.copy(); a,b,c=J['shoulder'],J['elbow'],J['wrist']; k1=np.linalg.norm(want[1]-want[0])/np.linalg.norm(b-a); k2=np.linalg.norm(want[2]-want[1])/np.linalg.norm(c-b); u1,u2=n_(b-a),n_(c-b); L1,L2=np.linalg.norm(b-a),np.linalg.norm(c-b)
    arm=np.clip((P[:,0]-14)/6,0,1); t1=np.clip((P-a)@u1,0,L1); t2=np.clip((P-b)@u2,0,L2); t2=np.where((P-b)@n_(u1+u2)>0,t2,0); out=P+arm[:,None]*(t1[:,None]*(k1-1)*u1+t2[:,None]*(k2-1)*u2)
    g=np.clip(((P-c)@u2+3)/4,0,1); g=(g*g*(3-2*g)*arm)[:,None]; w=c+L1*(k1-1)*u1+L2*(k2-1)*u2; return out+g*(HAND-1)*(out-w)
for k in ('elbow','wrist'): J[k+'0']=J[k]
J2={k:stretch(J[k][None])[0] for k in ('shoulder','elbow','wrist')}; F={n:[stretch(p[None])[0] for p in q] for n,q in F.items()}
bl=lambda p:Vector((p[0]/100,-p[2]/100,p[1]/100)); pg=lambda V:np.stack([V[:,0],V[:,2],-V[:,1]],1)*100
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(B) as (a,b): b.objects=['GEO-body_male_realistic']
o=b.objects[0]; sc=bpy.context.scene; sc.collection.objects.link(o); o.matrix_world=Matrix(); mr=next(m for m in o.modifiers if m.type=='MULTIRES')
V=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',V); P=stretch(pg(V.reshape(-1,3))); o.data.vertices.foreach_set('co',(np.stack([P[:,0],-P[:,2],P[:,1]],1)/100).ravel())
ad=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ad); sc.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
order=[]
def bone(n,a,b,parent=None): e=ad.edit_bones.new(n); e.head=bl(a); e.tail=bl(b); e.parent=ad.edit_bones[parent] if parent else None; order.append((n,np.array(a,float),np.array(b,float),parent))
bone('spine',(0,95,-1),(0,148,-2)); bone('head',(0,148,-2),(0,168,2),'spine')
for s,m in (('l',1),('r',-1)): bone('leg'+s,(9*m,92,-1),(13*m,48,-2),'spine'); bone('shin'+s,(13*m,48,-2),(15*m,5,-4),'leg'+s); bone('rib'+s,(3*m,140,-3),(9*m,110,-2),'spine')
bone('clav',(3,139,-1),J2['shoulder'],'spine'); bone('clavr',(-3,139,-1),(-19,133,-1.5),'spine'); bone('armr',(-19,133,-1.5),(-28.4,110.2,-.9),'clavr'); bone('forer',(-28.4,110.2,-.9),(-42,72,12),'armr')
bone('upper',J2['shoulder'],J2['elbow'],'clav'); e,w=J2['elbow'],J2['wrist']
for i in range(4): bone(f'fore{i}',e+(w-e)*i/4,e+(w-e)*(i+1)/4,f'fore{i-1}' if i else 'upper')
bone('hand',w,w+(F['middle'][0]-w)*.35,'fore3')
for n,q in F.items():
    if n!='thumb': bone('m_'+n,w+(q[0]-w)*.3,q[0],'hand')
    for i in range(3): bone(f'{n}{i}',q[i],q[i+1],f'{n}{i-1}' if i else ('hand' if n=='thumb' else 'm_'+n))
bpy.ops.object.mode_set(mode='OBJECT')
mr.levels=0; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
am=next(m for m in o.modifiers if m.type=='ARMATURE'); am.use_deform_preserve_volume=True
bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_move_to_index(modifier=am.name,index=0); print([m.type for m in o.modifiers],'weightless',sum(len(v.groups)==0 for v in o.data.vertices))
# --- turns, each about its joint as it lies at rest
def rot(axis,deg): return np.array(Quaternion(Vector(n_(axis)),math.radians(deg)).to_matrix())
def between(a,b): return np.array(Vector(n_(a)).rotation_difference(Vector(n_(b))).to_matrix())
R={}   # turn of each bone by itself, in the rest frame of the page
Ru=between(J2['elbow']-J2['shoulder'],want[1]-want[0]); Ru=Ru@rot(J2['elbow']-J2['shoulder'],ROLL)
fo=Ru.T@(want[2]-want[1]); Rf=between(J2['wrist']-J2['elbow'],fo); R['upper'],R['fore0']=Ru,Rf
# the forearm turns about itself until the hand's back looks where it should, and that is shared out along it
axis=n_(w-e); G=Ru@Rf; knuckle=n_(F['middle'][0]-w); have=G@back; ax=G@axis; f=lambda v:n_(v-ax*(v@ax)); a,b=f(have),f(np.array(PALM[side],float)); turn=math.degrees(math.atan2(np.cross(a,b)@ax,a@b)); print('forearm turns',round(turn,1))
for i in range(1,4): R[f'fore{i}']=rot(axis,turn*[0,.3,.35,.35][i])
G=Ru@Rf@rot(axis,turn); d=G.T@np.array(HANDWAY[side],float); d=n_(d); R['hand']=between(knuckle,d)
for n,q in F.items():
    if n=='thumb':
        for i,(a_,b_,c_) in enumerate(THUMB[side]):  # about the hand's back, across the palm's width, about itself
            along=n_(q[i+1]-q[i]); R[f'thumb{i}']=rot(back,a_)@rot(np.cross(back,along),b_)@rot(along,c_)
        continue
    side_=np.cross(back,n_(q[1]-q[0]))   # bending about this shuts the hand
    have=[0,0,0]; prev=n_(q[0]-w); prev=n_(prev-side_*(prev@n_(side_)))
    for i in range(3):
        dd=n_(q[i+1]-q[i]); s=n_(side_); x=n_(dd-s*(dd@s)); have[i]=math.degrees(math.atan2(np.cross(prev,x)@s,prev@x)); prev=x
    print(n,'bends at rest',np.round(have),'wanted',CURL[side][n])
    for i in range(3): R[f'{n}{i}']=rot(side_,CURL[side][n][i]-have[i])@(rot(back,SPREAD[side][n]) if i==0 else np.eye(3))
def meshes(tag,off=0):
    for lv in (1,3):
        mr.levels=lv; bpy.context.view_layer.update(); e_=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=e_.to_mesh(); V=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',V); L=np.empty(len(me.loops),np.int64); me.loops.foreach_get('vertex_index',L); U=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',U); e_.to_mesh_clear()
        out[f'{tag}{lv}']=pg(V.reshape(-1,3))+off; out[f'Q{lv}']=L.reshape(-1,4); out[f'U{lv}']=U.reshape(-1,4,2)
out={'rest':np.array([J2[k] for k in ('shoulder','elbow','wrist')]),'restbones':np.array([q for q in F.values()])}; meshes('R')
M=lambda r:Matrix(np.array([[1,0,0],[0,0,-1],[0,1,0]])@r@np.array([[1,0,0],[0,0,1],[0,-1,0]])).to_4x4()
for n,a_,b_,p in order:
    if n in R: m=ad.bones[n].matrix_local; h=bl(a_); L=Matrix.Translation(h)@M(R[n])@Matrix.Translation(-h); ao.pose.bones[n].matrix_basis=m.inverted()@L@m
bpy.context.view_layer.update()
Z={n:np.array(ao.pose.bones[n].head) for n,*_ in order}; T={n:np.array(ao.pose.bones[n].tail) for n,*_ in order}
off=want[0]-pg(Z['upper'][None])[0]; out['joints']=np.array([pg(Z[n][None])[0]+off for n in ('upper','fore0','hand')])
out['bones']=np.array([[pg(Z[f'{n}{i}'][None])[0]+off for i in range(3)]+[pg(T[f'{n}2'][None])[0]+off] for n in F]); meshes('P',off)
np.savez(f'posed_{side}.npz',**out)
