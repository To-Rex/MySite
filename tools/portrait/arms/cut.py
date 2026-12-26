# The left arm of the CC0 sculpt, from the shoulder down, at three finenesses, in centimetres: y up, z to the front, as the page has it.
import bpy, numpy as np
from mathutils import Matrix
B='../../dl/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(B) as (a,b): b.objects=['GEO-body_male_realistic']
o=b.objects[0]; bpy.context.scene.collection.objects.link(o); o.matrix_world=Matrix(); m=next(m for m in o.modifiers if m.type=='MULTIRES'); out={}
for lv in (1,2,3):
    m.levels=lv; bpy.context.view_layer.update(); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=e.to_mesh()
    V=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); L=np.empty(len(me.loops),np.int64); me.loops.foreach_get('vertex_index',L); U=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',U); e.to_mesh_clear()
    P=np.stack([V[:,0],V[:,2],-V[:,1]],1)*100; Q=L.reshape(-1,4); UQ=U.reshape(-1,4,2); c=P[Q].mean(1)
    # beyond a plane across the shoulder, square to the upper arm
    k=(c[:,0]>15)&((c-np.array([20.,140,0]))@np.array([.55,-.83,0])>-4)&(c[:,1]>60); Q,UQ=Q[k],UQ[k]
    # only what hangs together with the hand
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n,l=connected_components(coo_matrix((np.ones(len(Q)*3),(np.repeat(Q[:,0],3),Q[:,1:].ravel())),shape=(len(P),)*2)); top=l[np.argmax(np.where(np.isin(np.arange(len(P)),Q),P[:,0],-1))]; k=l[Q[:,0]]==top; Q,UQ=Q[k],UQ[k]
    u=np.unique(Q); r=np.full(len(P),-1); r[u]=np.arange(len(u)); out[f'P{lv}']=P[u]; out[f'Q{lv}']=r[Q]; out[f'U{lv}']=UQ; print(lv,len(u),len(Q),P[u].min(0).round(1),P[u].max(0).round(1),'uv',UQ.reshape(-1,2).min(0).round(3),UQ.reshape(-1,2).max(0).round(3))
np.savez('src.npz',**out)
