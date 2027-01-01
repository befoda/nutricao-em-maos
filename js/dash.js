
/* dash-entrada nutrios-v70 abertura melhorada + dashboard compacto */
(()=>{const APP="nutrios";const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function nums(){let out=[];
 if(APP==='nutrios'){document.querySelectorAll('.stat').forEach(s=>{const l=s.querySelector('.stat-head span')?.textContent.trim();const v=parseFloat((s.querySelector('.stat-value')?.textContent||'').replace(',','.'));if(l&&isFinite(v))out.push([l,v])})}
 else{[['Prioridades','todoCount'],['Cuidados','careCount'],['Água','waterCount'],['Decisões','decisionCount']].forEach(([l,id])=>{const t=document.getElementById(id)?.textContent||'';const m=t.match(/(\d+)(?:\/(\d+))?/);if(m)out.push([l,+m[1],m[2]?+m[2]:null])})}
 return out.slice(0,4)}
function pct(n){let d=0,t=0;n.forEach(x=>{if(x[2]){d+=x[1];t+=x[2]}});return t?Math.round(d/t*100):0}
function count(el,to){if(reduced){el.textContent=to;return}const t0=performance.now();const f=t=>{const p=Math.min(1,(t-t0)/700);el.textContent=Math.round(to*p);if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
function cobrancas(){if(APP!=='nutrios')return'';let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}
 const open=list.filter(x=>!x.paid),total=open.reduce((s,x)=>s+(+x.value||0),0);
 return `<details class="bz-cob"><summary>Cobranças · ${open.length} aberta(s) · R$ ${total.toFixed(2).replace('.',',')}</summary>
 <ul>${list.map((x,i)=>`<li>${x.name} — R$ ${(+x.value).toFixed(2).replace('.',',')} ${x.paid?'· paga':`<button data-bz-pay="${i}">Marcar paga</button>`}</li>`).join('')||'<li>Nenhuma cobrança registrada.</li>'}</ul>
 <div class="row"><input id="bz-cob-name" placeholder="Paciente/pacote" aria-label="Paciente ou pacote"><input id="bz-cob-val" type="number" min="0" step="0.01" placeholder="Valor" aria-label="Valor"><button id="bz-cob-add">Adicionar</button></div></details>`}
function render(){const host=APP==='nutrios'?document.querySelector('.dash'):document.querySelector('#panel-hoje');
 if(!host||host.querySelector('.bz-dash'))return;const n=nums();if(!n.length)return;
 const max=Math.max(1,...n.map(x=>x[1]));const p=pct(n);
 const el=document.createElement('section');el.className='bz-dash';el.setAttribute('aria-label','Dashboard');
 el.innerHTML=`<div class="top"><div><div class="label">${APP==='nutrios'?'nutriOS':'LifeOS'} · hoje</div><div class="bz-hero-num" data-bz-hero>0</div><div class="label">${n[0][0]}</div></div>
 <div class="gauge" style="--p:${p}"><span>${p}%</span></div></div>
 <div class="grid">${n.map(x=>`<div class="cell"><span class="label">${x[0]}</span><b data-bz-n="${x[1]}">0</b></div>`).join('')}</div>
${cobrancas()}`;
 host.prepend(el);count(el.querySelector('[data-bz-hero]'),n[0][1]);
 el.querySelectorAll('[data-bz-n]').forEach(e=>count(e,+e.dataset.bzN));
 el.querySelector('#bz-cob-add')?.addEventListener('click',()=>{const name=el.querySelector('#bz-cob-name').value.trim(),value=parseFloat(el.querySelector('#bz-cob-val').value);if(!name||!(value>0))return;let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}list.push({name,value,paid:false});localStorage.setItem('nutrios-cobrancas',JSON.stringify(list));el.remove();render();el.querySelector('details')?.setAttribute('open','')});
 el.querySelectorAll('[data-bz-pay]').forEach(b=>b.addEventListener('click',()=>{let list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]');list[+b.dataset.bzPay].paid=true;localStorage.setItem('nutrios-cobrancas',JSON.stringify(list));el.remove();render()}));
}
function entry(){try{if(sessionStorage.getItem(APP+"-entered"))return;sessionStorage.setItem(APP+"-entered","1")}catch(e){}
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const now=new Date(new Date().toLocaleString("en-US",{timeZone:"America/Bahia"}));const h=now.getHours();
const greet=h<5?"Boa madrugada":h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
const date=["DOMINGO","SEGUNDA","TERÇA","QUARTA","QUINTA","SEXTA","SÁBADO"][now.getDay()]+" · "+now.toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"}).replace(/\./g,"").replace(/ de /g," ").toUpperCase();
const e=document.createElement("div");e.className="bz-entry bz-tipo-entry";e.setAttribute("role","status");e.setAttribute("aria-label","nutriOS");
e.innerHTML=`<div class="bz-tipo"><p class="bz-tipo-app">nutriOS</p><div class="bz-tipo-main"><div class="bz-tipo-num" aria-hidden="true"><span>1</span><span>%</span></div><div class="bz-tipo-melhor">MELHOR</div><div class="bz-tipo-dias">TODOS OS DIAS</div><div class="bz-tipo-line" aria-hidden="true"></div><p class="bz-tipo-greet">${greet}, Bernardo</p></div><p class="bz-tipo-date">${date}</p></div>`;
const show=()=>{if(!document.body)return setTimeout(show,30);document.body.appendChild(e);
 const close=()=>{e.classList.add("out");setTimeout(()=>e.remove(),reduced?0:580)};
 e.addEventListener("click",close,{once:true});setTimeout(close,reduced?500:2150)};
show();}
entry();render();new MutationObserver(()=>render()).observe(document.documentElement,{childList:true,subtree:true});
})();
