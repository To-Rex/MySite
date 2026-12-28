# The music of the Andijon polka and of the lazgi, cut out of two recordings, and when its beats are. -> src/assets/men/dance/{polka,lazgi}.mp3
# usage: sound.py <dir> <ffmpeg>   (<dir>/<film>.m4a: the sound of each film below, as measure.py names them)
# Both were given to everybody by those who played them (CC BY, public/men-licence.txt). Of the films the dancers are in only
# the pulse is found, for folk.py; their sound is not used. What this prints as PLAYED goes into src/features/sound/drummer.ts.
import sys,os,re,subprocess,numpy as np
from scipy.signal import stft
from scipy.ndimage import gaussian_filter1d as soft
DIR,FF=sys.argv[1:3]; OUT=os.path.dirname(os.path.abspath(__file__))+'/../../../src/assets/men/dance/'; SR=22050
# name: (film, from, to, shortest and longest beat, the first beat of those found, how many beats, silence before the first, seconds after the last)
MUSIC={'polka':('3oWgnahyk-Y',2.8,60,.3,.42,0,116,.12,1.6),'lazgi':('NGXwDID0NEI',40,90,.38,.6,-1,72,.1,1.4)}
FILMS={'b5q7P7Xekj8':(26,91,.33,.48),'qOcnAXgcg4I':(215,282,.3,.8),'NGXwDID0NEI':(84,140,.38,.6)}
def heard(path,a=0,b=1e4): return np.frombuffer(subprocess.run([FF,'-loglevel','error','-ss',str(a),'-t',str(b-a),'-i',path,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,'f4').astype(float)
def onset(y,hop=256):
    f,t,Z=stft(y,SR,nperseg=1024,noverlap=1024-hop); m=np.log1p(200*np.abs(Z)); d=np.maximum(np.diff(m,axis=1,prepend=m[:,:1]),0)[f<7000].mean(0); d=d-soft(d,20); return np.maximum(d/d.std(),0)
def pulse(y,lo,hi):
    """Beats that are as even as somebody plays, each on a stroke (Ellis)."""
    o=onset(y); rate=SR/256; a=np.correlate(o-o.mean(),o-o.mean(),'full')[len(o)-1:]; l=np.arange(int(lo*rate),int(hi*rate)); k=l[(a[l]+.5*a[2*l]+.33*a[3*l]).argmax()]; n=np.arange(len(a)); near=np.linspace(k*.97,k*1.03,121); p=near[int(np.argmax([np.interp(8*q,n,a)+np.interp(4*q,n,a) for q in near]))]
    S=soft(o,1.2); C=S.copy(); B=np.full(len(o),-1); l=np.arange(int(p*.6),int(p*1.6)); uneven=-30*np.log(l/p)**2
    for i in range(len(o)):
        j=i-l; ok=j>=0
        if ok.any():
            v=C[j[ok]]+uneven[ok]; q=v.argmax()
            if v[q]>0: C[i]=S[i]+v[q]; B[i]=j[ok][q]
    i=len(o)-int(p)+C[-int(p):].argmax(); out=[]
    while i>=0: out.append(i); i=B[i]
    return np.array(out[::-1])/rate
for film,(a,b,lo,hi) in FILMS.items(): beats=pulse(heard(f'{DIR}/{film}.m4a',a,b),lo,hi)+a; np.save(f'{DIR}/bt-{film}.npy',beats); print(film,len(beats),'beats of',np.diff(beats).mean().round(3))
for name,(film,a,b,lo,hi,first,n,lead,tail) in MUSIC.items():
    src=f'{DIR}/{film}.m4a'; beats=pulse(heard(src,a,b),lo,hi)+a; beats=np.r_[2*beats[0]-beats[1],beats] if first<0 else beats[first:]; beats=beats[:n+1]
    # A hand is never so uneven as the finding of its strokes is: a line through every four of them.
    k=np.arange(n+1); knots=np.arange(0,n+1,4); at=np.linalg.lstsq(np.array([np.maximum(0,1-np.abs(k-q)/4) for q in knots]).T,beats,rcond=None)[0]; start=at[0]-lead; long=at[-1]+tail-start
    said=subprocess.run([FF,'-hide_banner','-ss',f'{start:.4f}','-t',f'{long:.4f}','-i',src,'-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr; loud,peak=(float(re.search(rf'"{w}" : "([-\d.]+)"',said)[1]) for w in ('input_i','input_tp'))
    subprocess.run([FF,'-y','-loglevel','error','-ss',f'{start:.4f}','-t',f'{long:.4f}','-i',src,'-map_metadata','-1','-af',f'volume={min(-16-loud,2.8-peak):.2f}dB,alimiter=limit=0.89:level=false,afade=t=in:d=0.02,afade=t=out:st={long-1.5:.3f}:d=1.5','-ac','1','-ar','32000','-c:a','libmp3lame','-b:a','72k',OUT+name+'.mp3'],check=True)
    # From where it is first loud, as drummer.ts finds it.
    y=np.abs(heard(OUT+name+'.mp3')); begins=np.argmax(y>.2*y[:int(.5*SR)].max())/SR; times=at-start-begins; np.save(f'{DIR}/{name}-beats.npy',np.interp(k,knots,times)); print(f'    {name}:',str(times.round(3).tolist())+',',' // long',round(long,1),'first loud at',round(begins,3))
