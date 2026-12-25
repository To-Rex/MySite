# Fetches what is worn, out of the packs of the MakeHuman community: the shape the clothes are cut for and only the garments used, each into a folder of its own. Run with `python3 -I`.
import io,os,re,sys,urllib.request,zipfile
OUT=sys.argv[1]; PACKS='https://files.makehumancommunity.org/asset_packs/'; BASE='https://raw.githubusercontent.com/makehumancommunity/makehuman/HEAD/makehuman/data/'
SHAPE=['3dobjs/base.obj','rigs/default.mhskel','rigs/default_weights.mhw']+['targets/macrodetails/'+n+'.target' for n in ('caucasian-male-young','asian-male-young','universal-male-young-averagemuscle-averageweight')]
WORN={'makehuman_system_assets/makehuman_system_assets_cc0':['male_casualsuit01','male_casualsuit02','male_casualsuit03','male_casualsuit05','male_casualsuit06','male_elegantsuit01','male_worksuit01','shoes01','shoes03','shoes04','shoes06','young_asian_male'],
 'shirts01/shirts01_cc0':['toigo_fisherman_sweater','namuhekam_male_polo_shirt'],'shirts02/shirts02_ccby':['mindfront_knitted_sweater_01','mindfront_knitted_sweater_02'],
 'pants01/pants01_cc0':['toigo_wool_pants'],'pants02/pants02_ccby':['punkduck_male_classic_jeans','mindfront_male_trousers_1','mindfront_male_trousers_2'],
 'suits01/suits01_cc0':['toigo_suit_with_dinner_jacket','toigo_male_double-breasted_suit'],'suits03/suits03_cc-by':['elvs_male_coveralls_1'],
 'shoes02/shoes02_ccby':['punkduck_running_shoes_01','mindfront_shoes_oxford_male','mindfront_shoes_monk_strap_male'],'shoes03/shoes03_ccby':['mindfront_shoes_biker_boots_male','punkduck_riding_boots']}
class Far(io.RawIOBase):
    """A file on a server, read in pieces, so that a pack is not fetched for one shirt."""
    def __init__(s,url): s.url,s.at,s.have=url,0,{}; s.size=int(urllib.request.urlopen(urllib.request.Request(url,method='HEAD'),timeout=30).headers['Content-Length'])
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.at
    def seek(s,o,w=0): s.at=[o,s.at+o,s.size+o][w]; return s.at
    def readinto(s,buf):
        n=min(len(buf),s.size-s.at); K=1<<18
        if n<=0: return 0
        a,b=s.at//K,(s.at+n-1)//K; gone=[i for i in range(a,b+1) if i not in s.have]
        if gone:
            d=urllib.request.urlopen(urllib.request.Request(s.url,headers={'Range':f'bytes={gone[0]*K}-{min((gone[-1]+1)*K,s.size)-1}'}),timeout=60).read()
            for i in range(gone[0],gone[-1]+1): s.have[i]=d[(i-gone[0])*K:(i-gone[0]+1)*K]
        d=b''.join(s.have[i] for i in range(a,b+1)); o=s.at-a*K; buf[:n]=d[o:o+n]; s.at+=n; return n
os.makedirs(OUT+'/base',exist_ok=True)
for n in SHAPE: open(OUT+'/base/'+n.split('/')[-1],'wb').write(urllib.request.urlopen(BASE+n,timeout=60).read())
for pack,names in WORN.items():
    z=zipfile.ZipFile(io.BufferedReader(Far(PACKS+pack+'.zip'),1<<16))
    for i in z.infolist():
        q=i.filename.split('/')
        if len(q)==3 and q[2] and q[1] in names and re.fullmatch(r'[\w. ()&+,-]+',q[1]+q[2]) and '..' not in q[1:] and i.file_size<9e7:
            d=OUT+'/cl/'+('skin_' if q[0]=='skins' else '')+q[1]; os.makedirs(d,exist_ok=True); open(d+'/'+q[2],'wb').write(z.read(i))
    print(pack,flush=True)
