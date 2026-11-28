const { chromium } = require('playwright');
const fs=require('fs');
const L=JSON.parse(fs.readFileSync('lines.json'));
const esc=s=>s.replace(/&/g,'&amp;');
const PAD=40;
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({deviceScaleFactor:2,viewport:{width:2600,height:900}});
 await p.goto('file://'+process.cwd()+'/words3.html'); await p.evaluate(()=>document.fonts.ready);
 const man={}; fs.rmSync('let',{recursive:true,force:true}); fs.mkdirSync('let');
 for(const ln of L){
  const html=ln.words.map((w,wi)=>`<span class="in" style="margin-left:${wi?ln.gap:0}px">`+[...w].map((c,ci)=>`<span class="ch" data-w="${wi}" data-c="${ci}">${esc(c)}</span>`).join('')+`</span>`).join('');
  await p.evaluate(([cls,html])=>{document.getElementById('L').innerHTML=`<span class="line ${cls}" id="ln" style="left:300px;top:300px">${html}</span>`},[ln.cls,html]);
  await p.waitForTimeout(150);
  const info=await p.evaluate(()=>{const l=document.getElementById('ln').getBoundingClientRect();const cx=l.left+l.width/2, cy=l.top+l.height/2;
    const words=[...document.querySelectorAll('#ln .in')].map(e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2-cx,l:r.left-cx,r:r.right-cx}});
    const chars=[...document.querySelectorAll('#ln .ch')].map(e=>{const r=e.getBoundingClientRect();return {w:+e.dataset.w,c:+e.dataset.c,ch:e.textContent,left:r.left,top:r.top,width:r.width,height:r.height,x:r.left+r.width/2-cx,y:r.top+r.height/2-cy}});
    return {words,chars}});
  const out={words:info.words.map((w,i)=>({...w,text:ln.words[i]})),chars:[]};
  for(let k=0;k<info.chars.length;k++){
    const c=info.chars[k];
    await p.evaluate((k)=>{document.querySelectorAll('#ln .ch').forEach((e,i)=>e.style.opacity=(i===k?1:0))},k);
    const id=`${ln.id}_${k}`;
    await p.screenshot({path:`let/${id}.png`,omitBackground:true,clip:{x:c.left-PAD,y:c.top-PAD,width:c.width+PAD*2,height:c.height+PAD*2}});
    out.chars.push({id,w:c.w,c:c.c,ch:c.ch,x:c.x,y:c.y,bw:c.width+PAD*2,bh:c.height+PAD*2});
  }
  man[ln.id]=out;
 }
 fs.writeFileSync('let/manifest.json',JSON.stringify(man)); await b.close(); console.log('ok');
})();
