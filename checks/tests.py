# Every rules test, in separate processes, six at a time, or as many as JOBS says. About a minute: python3 checks/tests.py
import os, subprocess as sp, tempfile, re, time, concurrent.futures as cf
E='src/shop/engine.test.ts'; G='src/shop/growth.test.ts'; S='^slips, on real DuckDB '; W='src/shop/workshop.test.ts'; Q='src/shop/questions.test.ts'; V='src/shop/variety.test.ts'; U='src/shop/surprises.test.ts'
jobs=[([G],'career: average'),([G],'career: expert'),([G],'career: exact'),([G],'career: literals'),([G],'^(?!career)'),(['src/shop/sizes.test.ts'],'with (8|16) '),(['src/shop/sizes.test.ts'],'with (1|2|4) '),(['src/shop/bots.test.ts'],'coin toss'),(['src/shop/bots.test.ts'],'expert'),([E],S+'(every|a week|nothing)'),([E],S+'(yesterday|the receipt|no order|one order)'),([E],S+'(?!every|a week|nothing|yesterday|the receipt|no order|one order)'),([E],'^(?!slips)'),([W],'^(?!machine: )'),([W],'machine: simple'),([W],'machine: exact'),([W],'machine: average'),([W],'machine: expert'),([Q],'^the best query.*week [12]'),([Q],'^the best query.*week [34]'),([Q],"^(there.s work|a wrong answer)"),([Q],"^(?!the best|bots|there.s work|a wrong answer)"),([V],'part 1'),([V],'part 2'),([V],'part 3'),([V],'^(?!.*part [123])'),(['src/shop/combined.test.ts'],'.'),(['src/shop/newkinds.test.ts'],'part'),(['src/shop/newkinds.test.ts'],'^(?!right)'),([Q],'^bots with two machines: average'),([Q],'^bots with two machines: expert'),*[([U],x) for x in ['spot, part 1','spot, part 2','spot, part 3','crates, part 1','crates, part 2','crates, part 3','second: part 1','second: part 2','second: part 3','fails: average','fails: expert','^(?!every slip|two machines|share)']],(['src/shop/turns.test.ts','src/shop/mistakes.test.ts','src/sql.test.ts','src/game'],'.')]
d=tempfile.mkdtemp()
def go(j):
    t=time.time(); r=sp.run(['npx','vitest','run',*j[0],'-t',j[1]],capture_output=True,text=True,cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); o=re.sub(r'\x1b\[\d+m','',r.stdout+r.stderr); open(f'{d}/{jobs.index(j)}.log','w').write(o)
    m=re.search(r'Tests .*',o); out=f"exit {r.returncode} {j[0][0]} {j[1]} | {m and m[0]} {time.time()-t:.0f}s"
    if r.returncode: out+='\n'+'\n'.join([l for l in o.split('\n') if re.match(r'\+ |.*Error',l)][:12])
    return out
with cf.ThreadPoolExecutor(int(os.environ.get('JOBS',6))) as e:
    for x in e.map(go,jobs): print(x,flush=True)
print(d)
