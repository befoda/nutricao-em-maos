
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
const date=now.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
const e=document.createElement("div");e.className="bz-entry";e.setAttribute("role","status");e.setAttribute("aria-label","nutriOS");
e.innerHTML=`<div class="bz-in"><div class="bz-logo" aria-hidden="true"><svg viewBox="0 0 512 512"><rect width="512" height="512" rx="128" fill="#111"/><circle cx="256" cy="256" r="132" fill="none" stroke="#fff" stroke-width="52" stroke-linecap="round" stroke-dasharray="700 130" transform="rotate(-55 256 256)"/><circle cx="372" cy="150" r="34" fill="#f5a623"/></svg></div><p class="bz-app">nutriOS</p><h1>${greet}, Bernardo</h1><p>${date} · 1% melhor hoje</p><div class="bz-bar" aria-hidden="true"><i></i></div></div>`;
const show=()=>{if(!document.body)return setTimeout(show,30);document.body.appendChild(e);
 const close=()=>{e.classList.add("out");setTimeout(()=>e.remove(),reduced?0:480)};
 e.addEventListener("click",close,{once:true});setTimeout(close,reduced?500:1650)};
show();}
entry();render();new MutationObserver(()=>render()).observe(document.documentElement,{childList:true,subtree:true});
})();
