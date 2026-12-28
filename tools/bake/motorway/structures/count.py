# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "shapely>=2", "mapbox-earcut"]
# ///
"""What stands in the driving space of a baked stretch, all layers, and which bridges leave less than 4.6 m over a road. Reads files only.

  uv run tools/bake/motorway/structures/count.py <stretch folder> <out.json> [square,square,...]

The rails' solid is made here as src/world/motorway/guard.ts makes it: from 0.45 m under its line, or from the line itself between the points
that the square's roadside file names in `raised` ([run, first point, last point]). Single rail posts are not counted, so `short` changes nothing.
Compare places, `at` and `lowest` between two bakes, not `points`: the sampling grid moves with the height of the solid, so a raised rail beside
the road gives more points, not fewer."""
import sys,json
from pathlib import Path
from collections import defaultdict
import numpy as np
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import check,time
from lines import Stretch
D=Path(sys.argv[1]); st=Stretch(D)
L={l['id']:l for l in json.loads((D/'alignment.json').read_text())['lines']}
def way(i,s):
    w=[w for w in L[i]['ways'] if w.get('from',0)-3<=s<=w.get('to',1e9)+3]
    return (w or L[i]['ways'])[0]['id']
out={}
W={}
for w in json.loads((D/'roadside-lines.json').read_text())['works']: W.setdefault(w['line'],[]).append((w['taperFrom']-20,w['openAt']+20,w['id']))
def smooth_bodies(t):
    for kind,key in (('roadside','guard'),('structures','slide')):
        f=D/kind/f'{t}.json'
        if not f.exists(): continue
        doc=json.loads(f.read_text())
        for at,g in enumerate(doc.get(key,[])):
            line,low,high=(g['line'],g['low'],g['high']) if key=='slide' else (g,-.45,1.05)
            q=np.array(line[2:],float).reshape(-1,5)
            if len(q)<2: continue
            low=np.full(len(q),float(low))
            if key=='guard':
                for run,first,last in doc.get('raised') or []:
                    if run==at: low[first:last+1]=0.0
            l=q[:,:3]+np.stack([q[:,3]*.08,0*q[:,3],q[:,4]*.08],1); a,b=l+np.outer(low,[0,1,0]),l+[0,high,0]
            yield kind,'body '+key,np.concatenate([np.stack([a[:-1],a[1:],b[:-1]],1),np.stack([b[:-1],a[1:],b[1:]],1)])
def layers(t):
    for f in (D/'parts'/t).glob('*.npz'):
        with np.load(f) as z:
            for k in z.files: yield f.stem,k,z[k]
    yield from smooth_bodies(t)
t0=time.time()
for nt,t in enumerate(sys.argv[3].split(',') if len(sys.argv)>3 else st.tiles):
    if nt%40==0: print(nt,round(time.time()-t0),flush=True)
    for stem,k,A in layers(t):
                if not len(A) or k.startswith('draw:road') or k=='draw:mark_line': continue
                a=A[:,:,:3].astype(float)
                n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
                a=a[(np.abs(n[:,1])<.7)|(k=='draw:bank_grass')|(stem=='structures')]
                if not len(a): continue
                def each(c,p,dy,ins,bad):
                    b=bad&(dy>0.35)&(ins>0.3)
                    if not b.any(): return
                    s=c.local(p[b][:,[0,2]])[0]
                    for q in np.unique(s//60):  # one place per 60 m of the line
                        m=s//60==q; e=p[b][m]; h=dy[b][m]
                        o=out.setdefault((c.i,int(q)),dict(line=c.i,kind=c.kind,way=way(c.i,float(s[m][0])),ref=L[c.i].get('ref'),works=next((w[2] for w in W.get(c.i,[]) if w[0]<=s[m].min() and s[m].max()<=w[1]),None),at=[1e9,-1e9],x=round(float(e[0,0])),z=round(float(e[0,2])),lowest=99,inside=0,points=0,what=defaultdict(int)))
                        o['at']=[round(min(o['at'][0],float(s[m].min()))),round(max(o['at'][1],float(s[m].max())))]
                        o['lowest']=round(min(o['lowest'],float(h.min())),2); o['inside']=round(max(o['inside'],float(ins[b][m].max())),2)
                        o['points']+=int(m.sum()); o['what'][stem+' '+k]+=int(m.sum())
                check.driving(st,check.points(a),each)
low={}
for b in json.loads((D/'structures.json').read_text())['bridges']:
    if b.get('headroom') is not None and b['headroom']<4.6:
        u=L[b['under']]; k=min(range(len(u['x'])),key=lambda i:(u['x'][i]-b['x'])**2+(u['z'][i]-b['z'])**2)
        low.setdefault((b['way'],b['under']),dict(way=b['way'],kind=b['kind'],headroom=b['headroom'],length=b['length'],under=u['kind'],underRef=u.get('ref'),underWay=way(b['under'],k*u['step']),x=round(b['x']),z=round(b['z'])))
build=json.loads((D/'manifest.json').read_text()).get('motorwayBuild')
json.dump(dict(stretch=D.name,build=build,bridges=len(json.loads((D/'structures.json').read_text())['bridges']),low=sorted(low.values(),key=lambda v:v['headroom']),space=sorted(out.values(),key=lambda v:-v['points'])),open(sys.argv[2],'w'))
print(D.name,build[:8],'low',len(low),'places',len(out))
