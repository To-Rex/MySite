# The BYD Song Plus (Seal U in Europe): the same features marked in three photographs, in pixels, and what is known of the real car.
at=lambda x0,y0,k:(lambda d:{n:(x0+v[0]/k,y0+v[1]/k,*v[2:]) for n,v in d.items()})
s1,s2,s3=at(2180,1250,2),at(1220,580,1.7308),at(1950,680,1.6364); q1,q2=at(1080,230,2.4931),at(80,240,1.7647); r1,r2=at(220,300,2.093),at(960,300,2.4324)
S={}
S['130']=dict(W=3840,H=2520,q=[38,25,0,3.6,1.63,0,.7],marks={**s1(dict(hl_out_R=(48,322),hl_in_R=(758,440),hl_in_L=(1425,262),hood_lampo_R=(628,378),hood_lampo_L=(1450,148),drl_low_R=(190,512),drl_in_R=(560,512),emb_f=(1110,335),plf_t_R=(955,650),plf_b_R=(960,765),plf_t_L=(1395,533),plf_b_L=(1405,640),bump_f_R=(130,920))),
 **s2(dict(hub_f_R=(1568,1900),hub_r_R=(374,1352),crease_f_R=(1288,1222),door_low_R=(1325,1765,.5),crease_m_R=(808,985),belt_m_R=(850,870),low_m_R=(828,1435,.5),belt_r_R=(450,605),crease_r_R=(322,710),hf_f_R=(928,1120),hf_r_R=(828,1068),hr_f_R=(448,862),hr_r_R=(342,810),dlo_r_R=(328,480),dlo_b_R=(925,510),dlo_c_R=(578,398),dlo_f_R=(1355,1118),
  wsl_R=(1438,1130),wst_R=(1195,617),rail_f_R=(1180,575,.6),rail_r_R=(470,272),ant=(820,97),tl_out_R=(160,660),fuel_R=(198,767),strip_d_R=(388,417),bf_arch_R=(1645,1590),bf_lamp_R=(1745,1510),sill_r_R=(555,1410),bump_r_R=(150,1172),strip_f_R=(1298,1752),strip_r_R=(597,1437))),**s3(dict(wsl_L=(1212,622),wst_L=(748,200)))})
S['139']=dict(W=1920,H=1281,q=[78,30,0,3.3,1.63,0,.7],marks={**q1(dict(hub_f_R=(693,1743),hl_out_R=(1018,1254),hl_in_R=(1540,1185),hood_lampo_R=(1452,1165),drl_low_R=(1215,1378),drl_in_R=(1470,1293),crease_f_R=(257,1172),door_low_R=(240,1700),dlo_f_R=(258,1047),wsl_R=(368,1040),wsl_L=(575,458),emb_f=(1627,1018),bf_arch_R=(942,1432),bf_lamp_R=(1092,1310),bump_f_R=(1112,1745),strip_f_R=(170,1700))),
 **q2(dict(hub_r_R=(570,1117),crease_m_R=(1267,745),belt_m_R=(1262,655),low_m_R=(1292,1118),belt_r_R=(637,572),crease_r_R=(552,665),arch_g_R=(635,865),hf_f_R=(1452,822),hf_r_R=(1303,795),hr_f_R=(755,745),hr_r_R=(600,722),dlo_r_R=(423,497),dlo_b_R=(1233,388),dlo_c_R=(733,385),wst_R=(1580,410),wst_L=(1722,100),rail_f_R=(1543,385),rail_r_R=(467,322),ant=(540,125),tl_out_R=(298,662),fuel_R=(385,735),gate_R=(370,403),strip_d_R=(490,437),
  bg_arch_R=(350,880),bg_lamp_R=(262,705),sill_r_R=(855,1118),bump_r_R=(270,1050),strip_r_R=(922,1127)))})
S['136']=dict(W=1920,H=1268,q=[-118,5,0,1.65,-.36,0,.7],marks={**r1(dict(hub_f_L=(425,935),hl_out_L=(245,524,.5),crease_f_L=(607,495),door_low_L=(637,937),crease_m_L=(1157,490),belt_m_L=(1205,402),low_m_L=(1160,955),hf_f_L=(988,552),hf_r_L=(1120,540),dlo_b_L=(1313,118),sill_r_L=(1567,1028),bump_f_L=(223,885),strip_f_L=(675,947),strip_r_L=(1498,1028))),
 **r2(dict(hub_r_L=(377,1262),belt_r_L=(322,402),crease_r_L=(353,540),arch_g_L=(240,805),hr_f_L=(102,617),hr_r_L=(287,605),dlo_r_L=(622,323),dlo_c_L=(275,155),rail_r_L=(690,115),ant=(920,28),tl_out_L=(695,555),plr_t_L=(1443,797),plr_t_R=(1630,757),plr_b_L=(1484,890),plr_b_R=(1655,850),gate_L=(735,212),strip_d_L=(555,245),bg_arch_L=(597,885),bg_lamp_L=(740,635),bump_r_L=(765,1213)))})
X2=1.3825; Y=.355
g=lambda n,p:{k:p for k in n.split()}
car=dict(photos=S,fixed=dict(hub_f=[X2,Y,None],hub_r=[-X2,Y,None],plf_t=[None,None,.26],plf_b=[None,None,.26],plr_t=[None,None,.26],plr_b=[None,None,.26]),centre=['emb_f','ant'],
 start={**g('hl_out hl_in hood_lampo drl_low drl_in emb_f plf_t plf_b bump_f bf_arch bf_lamp',[2.1,.75,.6]),**g('crease_f door_low crease_m belt_m low_m hf_f hf_r dlo_b dlo_f wsl wst rail_f strip_f',[.3,.9,.8]),**g('belt_r crease_r arch_g hr_f hr_r dlo_c dlo_r rail_r ant strip_d sill_r strip_r fuel',[-1.1,1.0,.8]),**g('tl_out gate bg_arch bg_lamp bump_r plr_t plr_b',[-2,.8,.6]),'hub_f':[X2,Y,.9],'hub_r':[-X2,Y,.9]},
 apart=[('plf_t','plf_b',[0,.11,0],[.04,.006,1]),('plr_t','plr_b',[0,.11,0],[.04,.006,1])])
if __name__=='__main__':
    import json
    from solve import solve
    c,p=solve(car); json.dump({'cams':c,'points':p},open('byd-solved.json','w'))
