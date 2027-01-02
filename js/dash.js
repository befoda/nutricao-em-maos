
/* dash-entrada nutrios-v73 abertura melhorada + dashboard compacto */
(()=>{if(String(location.hash||'').startsWith('#habitos'))return;const APP="nutrios";const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function cobrancas(){if(APP!=='nutrios')return'';let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}
 const open=list.filter(x=>!x.paid),total=open.reduce((s,x)=>s+(+x.value||0),0);
 return `<details class="bz-cob"><summary>Cobranças · ${open.length} aberta(s) · R$ ${total.toFixed(2).replace('.',',')}</summary>
 <ul>${list.map((x,i)=>`<li>${String(x.name||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))} — R$ ${(+x.value||0).toFixed(2).replace('.',',')} ${x.paid?'· paga':`<button data-bz-pay="${i}">Marcar paga</button>`} <button data-bz-del="${i}" aria-label="Remover cobrança">Remover</button></li>`).join('')||'<li>Nenhuma cobrança registrada.</li>'}</ul>
 <div class="row"><input id="bz-cob-name" placeholder="Paciente/pacote" aria-label="Paciente ou pacote"><input id="bz-cob-val" type="number" min="0" step="0.01" placeholder="Valor" aria-label="Valor"><button id="bz-cob-add">Adicionar</button></div></details>`}
function render(){const host=document.querySelector('.dash');
 if(!host||host.querySelector('.bz-dash'))return;
 const el=document.createElement('section');el.className='bz-dash';el.setAttribute('aria-label','Dashboard');
 el.innerHTML=cobrancas();
 host.appendChild(el);
 el.querySelector('#bz-cob-add')?.addEventListener('click',()=>{const name=el.querySelector('#bz-cob-name').value.trim(),value=parseFloat(el.querySelector('#bz-cob-val').value);if(!name||!(value>0))return;let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}list.push({name,value,paid:false});localStorage.setItem('nutrios-cobrancas',JSON.stringify(list));el.remove();render();document.querySelector('.bz-dash details')?.setAttribute('open','')});
 el.querySelectorAll('[data-bz-pay]').forEach(b=>b.addEventListener('click',()=>{let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}if(list[+b.dataset.bzPay])list[+b.dataset.bzPay].paid=true;localStorage.setItem('nutrios-cobrancas',JSON.stringify(list));el.remove();render();document.querySelector('.bz-dash details')?.setAttribute('open','')}));
 el.querySelectorAll('[data-bz-del]').forEach(b=>b.addEventListener('click',()=>{let list=[];try{list=JSON.parse(localStorage.getItem('nutrios-cobrancas')||'[]')}catch(e){}list.splice(+b.dataset.bzDel,1);localStorage.setItem('nutrios-cobrancas',JSON.stringify(list));el.remove();render();document.querySelector('.bz-dash details')?.setAttribute('open','')}));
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
entry();render();let _t;new MutationObserver(()=>{clearTimeout(_t);_t=setTimeout(render,250)}).observe(document.documentElement,{childList:true,subtree:true});
})();
