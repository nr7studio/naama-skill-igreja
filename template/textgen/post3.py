import json, numpy as np
from PIL import Image, ImageFilter
import sys
OUT=(sys.argv[1] if len(sys.argv)>1 else '../public/t/')
K=2
man=json.load(open('let/manifest.json'))
lines=json.load(open('lines.json')); LD={l['id']:l for l in lines}
def arr(im): return np.asarray(im).astype(np.float32)/255
def img(a): return Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8),'RGBA')
def blur(a,r): return arr(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8),'L').filter(ImageFilter.GaussianBlur(r)))
def over(top,bot):
    a=top[...,3:4]; b=bot[...,3:4]; oa=a+b*(1-a)
    return np.concatenate([(top[...,:3]*a+bot[...,:3]*b*(1-a))/np.maximum(oa,1e-6),oa],-1)
def glow(x,strength=0.6,r=22*K,col=(0x78/255,0xDC/255,0xDC/255)):
    g=blur(x[...,3],r)*strength*1.6
    gl=np.zeros_like(x); gl[...,:3]=col; gl[...,3]=np.clip(g,0,strength); return over(x,gl)
def defocus(x,amt=1.0):
    a=x[...,3]; rgb=x[...,:3]*a[...,None]
    R=blur(np.roll(rgb[...,0],int(-5*K*amt),1),7*K*amt); G=blur(rgb[...,1],6*K*amt); B=blur(np.roll(rgb[...,2],int(5*K*amt),1),7*K*amt)
    A=np.maximum(np.maximum(R,G),B); o=np.zeros_like(x); o[...,3]=A
    for i,c in enumerate((R,G,B)): o[...,i]=c/np.maximum(A,1e-6)
    return o
def softv(x,r):
    A=blur(x[...,3],r); P=np.stack([blur(x[...,c]*x[...,3],r) for c in range(3)],-1)
    return np.concatenate([P/np.maximum(A,1e-6)[...,None],A[...,None]],-1)
stops=[(0,(0x3F,0xE6,0xF2)),(0.48,(0x78,0xDC,0xDC)),(1,(255,255,255))]
def hero(x,cropLeft,wl,wr):
    H,W,_=x.shape; lx=cropLeft+np.arange(W)/K; t=np.clip((lx-wl)/(wr-wl),0,1)
    o=x.copy()
    for c in range(3): o[...,c]=np.interp(t,[s[0] for s in stops],[s[1][c]/255 for s in stops])[None,:]
    return o
def pack(items,maxw=4096):
    x=y=rowh=0; rects={}
    for n,im in items:
        h,w=im.shape[:2]
        if x+w>maxw: x=0; y+=rowh+2; rowh=0
        rects[n]=(x,y,w,h); x+=w+2; rowh=max(rowh,h)
    H=y+rowh; W=maxw if y>0 else x
    A=np.zeros((H,W,4),np.float32)
    for n,im in items:
        x0,y0,w,h=rects[n]; A[y0:y0+h,x0:x0+w]=im
    return A,rects
outman={}
for lid,d in man.items():
    L=LD[lid]; impact=L.get('impact',False); heroW=L.get('hero',[])
    n=len(d['chars']); S=[]; B=[]; meta=[]
    for k,c in enumerate(d['chars']):
        a=arr(Image.open(f"let/{c['id']}.png").convert('RGBA'))
        if c['w'] in heroW:
            w=d['words'][c['w']]; a=hero(a,c['x']-c['bw']/2,w['l'],w['r'])
        edge=None
        if impact and (k==0 or k==n-1) and c['ch'].strip():
            edge='left' if k==0 else 'right'
        full=glow(a) if impact else a
        sm=softv(full,13*K); sm=np.asarray(img(sm).resize((sm.shape[1]//2,sm.shape[0]//2),Image.LANCZOS)).astype(np.float32)/255
        B.append((c['id'],sm))
        if edge:
            H_,W_,_=a.shape; cols=np.nonzero(a[...,3].max(0)>0.05)[0]; x0,x1=cols.min(),cols.max(); lw=x1-x0; xs=np.arange(W_)
            m=np.clip((x0+lw*0.42-xs)/(lw*0.42),0,1) if edge=='left' else np.clip((xs-(x1-lw*0.42))/(lw*0.42),0,1)
            m=(m*m*(3-2*m))[None,:]
            sh=a.copy(); sh[...,3]*=(1-m)
            dd=defocus(a); dd[...,3]*=m
            if impact: sh=glow(sh); dd=glow(dd,0.3)
            S.append((c['id'],sh)); S.append((c['id']+'_e',dd))
        else:
            S.append((c['id'],full))
        if not c['ch'].strip(): continue
        meta.append({**{k2:c[k2] for k2 in ('id','w','x','y','bw','bh')},'edge':edge})
    As,rs=pack(S); Ab,rb=pack(B)
    img(As).save(OUT+f'atlas_{lid}_s.png',optimize=True); img(Ab).save(OUT+f'atlas_{lid}_b.png',optimize=True)
    Hs,Ws=As.shape[:2]; Hb,Wb=Ab.shape[:2]
    uv=lambda r,W,H:[r[0]/W,1-(r[1]+r[3])/H,(r[0]+r[2])/W,1-r[1]/H]
    for m_ in meta:
        m_['uvS']=uv(rs[m_['id']],Ws,Hs); m_['uvB']=uv(rb[m_['id']],Wb,Hb)
        if m_['edge']: m_['uvE']=uv(rs[m_['id']+'_e'],Ws,Hs)
    outman[lid]={'words':d['words'],'chars':meta}
    print(lid,As.shape,Ab.shape)
json.dump(outman,open('../src/letters.json','w'))
# palavra-herói desenhada no flyer (opcional): public/gloria_group.png
import os
if not os.path.exists('../public/gloria_group.png'): print('ok'); sys.exit()
g=arr(Image.open('../public/gloria_group.png').convert('RGBA')); H,W,_=g.shape; x=np.arange(W)/W
def sm_(v): return v*v*(3-2*v)
mL=sm_(np.clip((0.115-x)/0.08,0,1))[None,:]; mR=sm_(np.clip((x-0.875)/0.08,0,1))[None,:]
s=g.copy(); s[...,3]*=(1-np.maximum(mL,mR)[0]); img(s).save(OUT+'gloria_s.png',optimize=True)
dd=defocus(g,0.55)
l=dd.copy(); l[...,3]*=mL[0]; img(l).save(OUT+'gloria_dl.png',optimize=True)
r=dd.copy(); r[...,3]*=mR[0]; img(r).save(OUT+'gloria_dr.png',optimize=True)
img(softv(g,26)).save(OUT+'gloria_b.png',optimize=True)
print('ok')
