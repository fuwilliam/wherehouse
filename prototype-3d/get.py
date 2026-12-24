import json,os,urllib.request as u,concurrent.futures as cf
H={'User-Agent':'asset-browser/1.0'}
def get(url): return u.urlopen(u.Request(url,headers=H),timeout=40).read()
def save(url,p):
    os.makedirs(os.path.dirname(p),exist_ok=True); d=get(url); open(p,'wb').write(d); return len(d)
def model(n):
    f=json.loads(get('https://api.polyhaven.com/files/'+n))['gltf']['1k']['gltf']; t=save(f['url'],f'pub/m/{n}/{n}.gltf')
    for rel,x in f['include'].items():
        if '..' in rel or rel.startswith('/'): raise ValueError(rel)
        t+=save(x['url'],f'pub/m/{n}/{rel}')
    g=json.load(open(f'pub/m/{n}/{n}.gltf')); lo=[a['min'] for m in g['meshes'] for p in m['primitives'] for a in [g['accessors'][p['attributes']['POSITION']]]]; hi=[a['max'] for m in g['meshes'] for p in m['primitives'] for a in [g['accessors'][p['attributes']['POSITION']]]]
    tri=sum(g['accessors'][p['indices']]['count'] for m in g['meshes'] for p in m['primitives'])//3
    return f"{n}: {t/1e6:.1f} MB, {tri} tris, nodes {[x.get('name') for x in g['nodes']][:5]}, size {[round(max(h[i] for h in hi)-min(l[i] for l in lo),2) for i in range(3)]}"
def tex(n):
    f=json.loads(get('https://api.polyhaven.com/files/'+n)); t=0
    for k,o in (('Diffuse','d'),('nor_gl','n'),('Rough','r')): t+=save(f[k]['1k']['jpg']['url'],f'pub/t/{n}_{o}.jpg')
    return f'{n}: {t/1e6:.1f} MB'
def hdri(n): return f"{n}: {save(json.loads(get('https://api.polyhaven.com/files/'+n))['hdri']['1k']['hdr']['url'],f'pub/h/{n}.hdr')/1e6:.1f} MB"
M='rubber_duck_toy garden_gnome boombox Camera_01 alarm_clock_01 potted_plant_04 Television_01 cardboard_box_01 steel_frame_shelves_01 steel_frame_shelves_02 steel_frame_shelves_03 desk_lamp_arm_01'.split()
with cf.ThreadPoolExecutor(8) as e:
    fs=[e.submit(model,n) for n in M]+[e.submit(tex,n) for n in ('hangar_concrete_floor','factory_brick','painted_metal_shutter')]+[e.submit(hdri,n) for n in ('empty_warehouse_01','autoshop_01')]
    for f in fs:
        try: print(f.result())
        except Exception as x: print('FAILED',repr(x)[:160])
