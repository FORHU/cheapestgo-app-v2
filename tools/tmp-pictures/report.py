# usage: analyse.py DIR BRAND
import json,sys,re,glob,os,colorsys
from PIL import Image,ImageChops
d,brand=sys.argv[1],sys.argv[2]
P=['color','bg','bgimg','bt','bb','bl','shadow','fill','stroke','outline','filter','accent','caret']
def norm(s): # numbers only, tolerate alpha rounding
    return re.sub(r'(\d+\.\d+)',lambda m:str(round(float(m[1]),2)),str(s))
def blue(s):
    for m in re.finditer(r'rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)',str(s)):
        r,g,b=map(int,m.groups()[:3]); a=float(m[4] or 1)
        if a<.05: continue
        h,l,sat=colorsys.rgb_to_hls(r/255,g/255,b/255)
        if 185<=h*360<=235 and sat>.55 and .25<l<.9: return m[0]
tot=diff=0; left={}
for f in sorted(glob.glob(f'{d}/before/*.json')):
    n=os.path.basename(f)[:-5]; a=json.load(open(f)); g=f.replace('/before/','/after/')
    if not os.path.exists(g): print('missing',n); continue
    b=json.load(open(g))
    ia=Image.open(f[:-4]+'png').convert('RGB'); ib=Image.open(g[:-4]+'png').convert('RGB')
    px='size' if ia.size!=ib.size else None
    if not px:
        h=ImageChops.difference(ia,ib).convert('L').point(lambda v:255 if v>2 else 0); px=f"{h.histogram()[255]} px, box {h.getbbox()}"
    k=f.replace('/before/','/control/')
    if os.path.exists(k):
        ic=Image.open(k[:-4]+'png').convert('RGB'); ck='size' if ia.size!=ic.size else None
        if not ck: h=ImageChops.difference(ia,ic).convert('L').point(lambda v:255 if v>2 else 0); ck=f"{h.histogram()[255]} px, box {h.getbbox()}"
        kk=json.load(open(k)); print('control (old build twice)',n,'| pixels:',ck,'| elements',len(a),len(kk),len(b))
    c=0;ex=[]
    if len(a)==len(b):
        for x,y in zip(a,b):
            for i,p in enumerate(P):
                if norm(x[4+i])!=norm(y[4+i]): c+=1; ex.append((x[0],x[1][:50],p,x[4+i][:70],y[4+i][:70]))
    else: c=f'elements {len(a)} vs {len(b)}'
    if brand=='CheapestGo': print(n,'| pixels:',px,'| style diffs:',c, ex[:2])
    for y in b:
        for i,p in enumerate(P):
            if y[3] and p not in('outline','caret','accent') and not(p in('bt','bb','bl') ) :
                q=blue(y[4+i])
                if q: left.setdefault((y[0],y[1][:90],p,q),set()).add(n)
if brand=='AirangGo':
    for k,v in sorted(left.items(),key=lambda t:-len(t[1]))[:60]: print(len(v),k,sorted(v)[:2])
# Hand the pictures back through the log, small: the log is what can be read from where this is checked.
import base64,io
want=os.environ.get('EMIT','')
if want and re.search(want,brand):
    for when in ('before','after'):
        for f in sorted(glob.glob(f'{d}/{when}/*.png')):
            im=Image.open(f).convert('RGB'); k=.6 if im.width>600 else .9
            im=im.crop((0,0,im.width,min(im.height,6000))).resize((int(im.width*k),int(min(im.height,6000)*k)),Image.LANCZOS)
            o=io.BytesIO(); im.save(o,'WEBP',quality=62); s=base64.b64encode(o.getvalue()).decode()
            print(f'@@PIC {brand}/{when}/{os.path.basename(f)[:-4]}')
            for i in range(0,len(s),6000): print('@@'+s[i:i+6000])
