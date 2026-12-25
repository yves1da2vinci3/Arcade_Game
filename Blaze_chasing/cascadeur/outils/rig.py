import json, csc, pycsc
import rig_mode.off as rm_off, rig_mode.on as rm_on
from prototypes.rigs.qrt.biped import Biped, BipedData, BipedSettings
from prototypes.rigs.qrt.biped.constants import NodeName
R="/Applications/Cascadeur.app/Contents/Resources/resources/autorig_templates/Mixamo_No_Namespace_Template_New.qrigcasc"
rm_on.run_raw(scene,[0.0,0.5,0.0])
ps=pycsc.wrap(scene)
J={j.object.name.split(':')[-1]:j.object for j in ps.get_behaviours("Joint")}
nj={}; miss=[]
for tab in json.load(open(R))["Document"]:
    if tab["Title"] != "Body": continue
    for sec in tab["Sections"]:
        for b in sec["Names"]:
            if b["Joint name"] in J: nj[NodeName(b["Bone name"])]=J[b["Joint name"]]
            elif b["Joint name"]: miss.append(b["Joint name"])
print("noeuds",len(nj),"manquants",miss)
rig=Biped("",ps,BipedData(BipedSettings(create_layers=True,replace_existing=True,align_pelvis=False,spline_ik=False),nj),10.0,3.0,[0,0,0.5])
rig.pre_process()
print("err",rig.get_preprocess_errors(),"warn",[str(w) for w in rig.get_preprocess_warnings()])
import prototypes.rigs.qrt.layers as QL
def mk(p):
    ig=QL.create_default_layers_struct(p.handle,p.me.handle,p.sess.handle,rig)
    rig.process(); rig.post_process()
    if ig is not None: QL._remove_excess_layers(p.handle,p.me.handle,ig)
print("edit",ps.edit("Create quick rig",mk))
rm_off.run(scene,True)
bv=scene.model_viewer().behaviour_viewer()
result={"riginfo":len(bv.get_behaviours("RigInfo")),"rigmode":bool(bv.get_behaviours("AnimationInfo")),"frames":scene.data_viewer().get_animation_size()}

lv=scene.layers_viewer(); print([(lv.layer(x).header.name,len(lv.layer(x).obj_ids),len(list(lv.layer(x).key_frame_indices()))) for x in lv.all_layer_ids()])
