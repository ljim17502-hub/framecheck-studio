"""Original demo artwork and media. Requires Python/Pillow, FFmpeg and Noto Sans CJK SC."""
from pathlib import Path
import random, math, subprocess
from PIL import Image, ImageDraw, ImageFilter

OUT=Path(__file__).resolve().parent
W,H=1280,720
rng=random.Random(17421)
def blend(a,b,t):
    return tuple(int(x+(y-x)*t) for x,y in zip(a,b))
def radial(x,y,cx,cy,rx,ry):
    return math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2)*1.4)

base=Image.new('RGB',(W,H))
pixels=base.load()
for y in range(H):
    for x in range(W):
        road=y>402
        if road:
            c=blend((15,32,46),(5,10,20),((y-402)/(H-402))**.55)
        else:
            c=blend((9,15,32),(44,75,90),(y/402)**2)
        a=radial(x,y,860,368,500,320)
        b=radial(x,y,220,390,345,275)
        v=1-.39*(((x-660)/850)**2+((y-335)/650)**2)
        pixels[x,y]=tuple(max(0,min(255,int((c[k]+a*(12,42,55)[k]+b*(46,8,30)[k])*v))) for k in range(3))

d=ImageDraw.Draw(base)
glow=Image.new('RGB',(W,H))
gd=ImageDraw.Draw(glow)
# Skyline, stations, layers of soft blue lit windows around the vanishing point.
for layer in range(3):
    for i in range(15):
        x=125+i*77+rng.randint(-30,30)
        bottom=418+layer*7
        h=rng.randint(45,175)+(abs(x-710)//8 if layer==2 else 0)
        w=rng.randint(38,88)
        y=bottom-h
        sh=(14+layer*3,28+layer*3,41+layer*3)
        d.rectangle((x,y,x+w,bottom),fill=sh)
        d.line((x,y,x+w,y),fill=(32,66,80),width=1)
        for yy in range(y+8,bottom-7,8):
            for xx in range(x+5,x+w-4,8):
                if rng.random()<(.48 if layer==2 else .29):
                    color=rng.choice([(51,100,110),(49,75,91),(139,105,90),(38,79,95)])
                    d.rectangle((xx,yy,xx+3,yy+1),fill=color)

# Converging roofs and street edges painted over the depth skyline.
left=[(0,112),(185,160),(320,218),(476,296),(584,354),(623,404),(0,494)]
right=[(1280,74),(1092,113),(981,182),(863,249),(815,321),(741,405),(1280,470)]
d.polygon(left,fill=(10,18,31)); d.polygon(right,fill=(9,20,30))
for off,c in [(0,(65,34,72)),(11,(30,37,53)),(29,(30,42,62)),(47,(24,40,56))]:
    d.line([(x,y+off) for x,y in left[:-1]],fill=c,width=2)
    d.line([(x,y+off) for x,y in right[:-1]],fill=blend(c,(22,95,105),.48),width=2)
for side in [-1,1]:
    for i in range(12):
        q=(i+1)/12
        x=680+side*int(645*q**1.8)
        y=int(415-262*q**1.15)
        length=int(26+130*q)
        col=(224,88,165) if side<0 else (80,220,220)
        d.line((x,y,x,y+length),fill=blend(col,(20,31,45),.64),width=2)
        if i%3!=0:
            ya=y+int(16+37*q)
            yb=ya+int(5+37*q*q)
            gd.line((x,ya,x,yb),fill=col,width=max(2,int(12*q)))
            d.line((x,ya,x,yb),fill=blend(col,(225,255,252),.27),width=max(1,int(3*q)))

# Embedded area of roadway and irregular wet reflecting light strips.
d.polygon([(628,411),(741,411),(1279,720),(0,720)],fill=(12,23,36))
for t in range(12):
    y=int(423+297*(t/12)**1.9)
    extent=(y-385)*1.65
    d.line((675-extent,y,675+extent,y),fill=blend((33,57,70),(9,15,25),t/13),width=1)
for x,c in [(120,(186,42,109)),(282,(148,51,110)),(1064,(49,142,152)),(1155,(33,119,142)),(828,(30,115,133)),(512,(99,64,117))]:
    for i in range(37):
        y=rng.randint(463,710)
        scale=(y-440)/270
        xx=int(680+(x-680)*scale)+rng.randint(-80,80)
        line_color=blend((16,28,43),c,rng.uniform(.04,.5))
        wd=rng.randint(9,81)
        d.line((xx,y,xx+wd,y),fill=line_color,width=rng.choice([1,1,2,3]))
        if i%3==0:
            gd.line((xx,y,xx+wd,y),fill=line_color,width=3)

# Railings and linework in perspective.
for xs,xa in [(0,623),(1280,748)]:
    for y0 in [542,577,682]:
        d.line((xs,y0,xa,408),fill=(46,63,76),width=2)
    for q in [0,.17,.31,.46,.58,.68,.75,.81,.87,.92,.96]:
        x=int(xs+(xa-xs)*q)
        y=int(540+(408-540)*q)
        d.line((x,y,x,y+int(46*(1-q))),fill=(39,57,73),width=3)
# A small human silhouette at a station light anchors the visual.
d.ellipse((664,413,676,428),fill=(6,12,20))
d.polygon([(663,425),(677,425),(685,465),(660,470),(655,452)],fill=(6,12,20))
d.line((670,459,667,491),fill=(6,12,20),width=6)
d.line((675,461,681,489),fill=(6,12,20),width=5)
d.arc((637,406,699,433),185,355,fill=(121,202,205),width=1)
d.pieslice((636,407,700,437),181,357,fill=(8,19,27))
d.line((668,422,670,439),fill=(126,143,146),width=1)
gd.ellipse((623,370,758,428),fill=(42,114,123))
gd.line((561,404,791,404),fill=(38,115,135),width=6)

from PIL import ImageChops
base=ImageChops.screen(base,glow.filter(ImageFilter.GaussianBlur(28)))
base=ImageChops.screen(base,glow.filter(ImageFilter.GaussianBlur(4)).point(lambda x:int(x*.49)))
rain=Image.new('RGBA',(W,H)); rd=ImageDraw.Draw(rain)
for i in range(270):
    x=rng.randrange(W); y=rng.randrange(H); v=rng.randint(5,32)
    rd.line((x,y,x-3,y+v),fill=(156,198,216,rng.randint(10,54)),width=rng.choice([1,1,1,2]))
base=Image.alpha_composite(base.convert('RGBA'),rain.filter(ImageFilter.GaussianBlur(.34))).convert('RGB')
base.save(OUT/'poster.jpg',quality=88,optimize=True)
base.resize((960,540),Image.Resampling.LANCZOS).save(OUT/'scene.jpg',quality=95,optimize=True)

cues=[
('00:00:00,750','00:00:03,000','天黑后，城市才真正醒来。','天黑后，城市才真正醒来。'),
('00:00:03,200','00:00:06,100','末班列车已经离站。','未班列车已经离站。'),
('00:00:06,300','00:00:09,200','雨声把脚步藏了起来。','雨声把脚歩藏了起来。'),
('00:00:09,400','00:00:11,800','我们在天桥下见。','我们在天桥下见。')]
for name,index,dims in [('original',2,'768x432'),('enhanced',3,'960x540')]:
    (OUT/f'{name}.srt').write_text(''.join(f'{i}\n{start} --> {end}\n{row[index]}\n\n' for i,row in enumerate(cues,1) for start,end in [row[:2]]),encoding='utf-8')
    style="FontName=Noto Sans CJK SC,FontSize=18,Bold=1,Outline=2.5,Shadow=0,MarginV=28"
    filt=("zoompan=z='1+on*0.00020':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':"
          f"d=288:s={dims}:fps=24,scale=out_range=tv,format=yuv420p,subtitles={name}.srt:force_style='{style}'")
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i','scene.jpg','-vf',filt,'-t','12','-an','-c:v','libx264','-pix_fmt','yuv420p','-color_range','tv','-crf','22' if index==2 else '20','-preset','fast','-threads','2','-movflags','+faststart',f'{name}.mp4'],cwd=OUT,check=True)
(OUT/'scene.jpg').unlink()
