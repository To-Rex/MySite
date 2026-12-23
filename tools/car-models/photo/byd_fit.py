# The BYD's panels, fitted to its marks and to its outlines.
import numpy as np
from PIL import Image,ImageDraw
from sedan import panels,fit
from byd_marks import s1,s2,s3,r2
px=lambda f,P:[v[:2] for v in f({i:p for i,p in enumerate(P)}).values()]
SPEC=panels(hood=(1.6,.6),screen=(.65,.4),roof=(-.7,.9),back=(-2.0,.3),lid=(-2.2,.15),guess=dict(hood=1.13,screen=1.38,roof=1.64,back=1.38,lid=1.2,front=2.36,rear=-2.36,belt=1.17,floor=.25,low=.92,up=.75))
SPEC['low']['norm']=((0,2),(.75,.4)); SPEC['up']['norm']=((-.3,1.5),(1.3,.4)); SPEC['belt']['norm']=((0,1.2),(0,.8))
SPEC['front']['norm']=((.65,.35),(0,.85)); SPEC['rear']['norm']=((.75,.4),(0,.85))
SPEC['low']['pow']+=[(1.3825,.355,.47,.10),(-1.3825,.355,.47,.10)]; SPEC['low']['guess']+=[.02,.02]
SPEC['hood']['pow']+=[(3,0)]; SPEC['hood']['guess']+=[0]; SPEC['hood']['free']=(.95,-1); SPEC['lid']['free']=(-1.95,1); SPEC['back']['guess'][1]=.48
GROUPS=[['low','belt','hood','lid','front','rear','floor'],['low','up','roof','screen','back','floor','front','rear']]
F={'130':'photos/130.jpg','139':'photos/139.jpg','136':'photos/136.jpg'}
USE=dict(belt=[(.9,1.14,.86),(-.2,1.175,.86),(-1.3,1.24,.84),(1.4,1.4,.6),(-1.9,1.32,.7)],
 low='crease_f crease_m crease_r door_low low_m strip_f strip_r sill_r hf_f hf_r hr_f hr_r fuel arch_g bf_arch bg_arch bump_f bump_r tl_out hl_out bf_lamp bg_lamp'.split(),
 up='belt_m belt_r dlo_b dlo_c dlo_r dlo_f gate strip_d'.split(),hood='wsl hood_lampo hl_out'.split()+[(1.1,1.2,0),(1.6,1.13,0),(2.1,1.0,0)],
 screen='wsl wst'.split(),roof='wst'.split()+[(-.3,1.655,0),(-1.6,1.63,0),(-2.0,1.575,0),(-1.86,1.565,.5),(.2,1.585,.58),(-1.57,1.585,.53)],back=[(-1.884,1.554,.563),(-2.051,1.289,.637),(-2.05,1.55,0),(-2.22,1.27,0),(-2.0,1.545,.3),(-2.17,1.28,.35)],lid=[(-2.14,1.2,.81),(-2.33,1.195,0),(-2.2,1.215,.6)],
 front='plf_t plf_b emb_f hl_in drl_in hood_lampo drl_low bump_f'.split()+[(2.36,.33,0)],rear='plr_t plr_b tl_out bg_lamp'.split()+[(-2.37,1.1,0),(-2.36,.45,0),(-2.15,1.12,.81)],
 floor=[(2.3,.25,0),(1.95,.26,.6),(0,.24,0),(.6,.235,.7),(-.6,.235,.7),(-2.2,.33,0),(-1.95,.31,.6)])
SKIP={'130':[(2600,900,2730,1040),(1950,700,2170,840),(1690,625,1750,680),(1240,1180,1540,1560),(1960,1500,2260,1800)],'139':[(1180,300,1260,390),(990,290,1060,400),(370,250,440,340),(220,760,560,1010),(1210,790,1500,1060)],'136':[(1290,300,1350,340),(520,440,610,500),(320,620,560,870),(990,650,1270,960)]}
def clean():
    """Other cars that came through with the BYD's outline."""
    for k,P in (('130',px(s2,[(240,300),(313,270),(450,195),(650,130),(830,90),(1010,70),(1200,70),(1430,125),(1800,235)])+px(s3,[(500,50),(650,125),(740,190),(900,305),(1000,400),(1100,500),(1205,600),(1215,610)])+[(3400,1080),(3400,0),(0,0),(0,700)]),
                ('136',px(r2,[(1640,425),(1645,500),(1680,560),(1690,640),(1685,720),(1700,850),(1730,980),(1720,1060),(1660,1120)])+[(1700,900),(1900,900),(1900,430),(1660,430)])):
        im=Image.open(f'cut/{k}.png'); a=im.getchannel('A'); d=ImageDraw.Draw(a); d.polygon([tuple(p) for p in P],fill=0); im.putalpha(a); im.save(f'cut/{k}.png')
if __name__=='__main__':
    clean()
    fit('byd',SPEC,USE,F,SKIP,GROUPS,zmax=1.1)
