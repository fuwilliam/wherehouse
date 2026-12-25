import { chromium } from 'playwright-core'; const S=new URL('./shots/',import.meta.url).pathname; const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}); const p=await b.newPage({viewport:{width:1512,height:860}}); p.on('pageerror',e=>console.log('PAGEERROR',e.message)); const free=async()=>{await p.waitForTimeout(150);await p.waitForFunction(()=>document.body.classList.contains('ready')&&!window.wherehouse.busy(),null,{timeout:30000});await p.waitForTimeout(250);}, run=async q=>{await p.locator('textarea').fill(q);await p.waitForTimeout(400);const pre=await p.textContent('.sr');await p.keyboard.press('Meta+Enter');await free();console.log(q.slice(0,50).replace(/\n/g,' '),'|',pre,'->',await p.textContent('.sr'),await p.innerText('.day'));};
await p.goto(process.argv[2]??'http://localhost:4600/?test'); await free(); await run('select * from stock'); await p.screenshot({path:S+'n-shelf.png'}); await run('select * from stock where shelf = 1'); await p.screenshot({path:S+'n-red.png'}); await p.click('.skip'); await free(); await p.screenshot({path:S+'n-mon.png'});
const q=`with wanted as (
  select slip, customer, item, qty
  from orders
),

numbered as (
  select
    stock.tag,
    stock.item,
    row_number() over (
      partition by stock.item
      order by stock.tag
    ) as place
  from stock
),

matched as (
  select
    numbered.tag,
    wanted.slip,
    wanted.customer
  from numbered
  inner join wanted
    on numbered.item = wanted.item
    and numbered.place <= wanted.qty
)

select tag, slip, customer
from matched`;
await p.locator('textarea').fill(q); await p.waitForTimeout(700); console.log(await p.textContent('.sr')); await p.screenshot({path:S+'n-cte.png'}); const c=await p.evaluate(()=>window.wherehouse.cost()); console.log('ms',c); await p.mouse.move(1150,500); await p.mouse.wheel(0,-600); await p.waitForTimeout(400); await p.screenshot({path:S+'n-scroll.png'}); const [x,y]=await p.evaluate(()=>window.wherehouse.at('RUN')); await p.mouse.click(x,y); await free(); console.log('RUN by mouse',await p.innerText('.cash')); await p.screenshot({path:S+'n-paid.png'}); await b.close();
