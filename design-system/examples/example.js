/* Shared by the two workflow examples. Builds rule and verdict rows from the
   system's own classes; nothing here adds styling. */
const icon=n=>`<svg class="bl-icon"><use href="#i-${n}"/></svg>`;
const RULES=[
  ['One primary action','At most 1 per view','count',true],['Dish has a price','Required part','part',true],
  ['Spacing scale only','6 allowed gaps','values',true],['No heavy media','When network is slow','net',true],
  ['Total before checkout','Ordering','order',true],['Square-ish corners','Radius 0 or 2','values',true],
  ['Big enough to tap','At least 32px','count',true],['One promo','At most 1 per view','count',true]];
function renderRules(el){
  el.innerHTML=RULES.map(([n,d,ic,on])=>`<li class="bl-ritem${on?'':' is-off'}"><span class="bl-ritem__icon">${icon(ic)}</span><span><b>${n}</b><small>${d}</small></span><button class="bl-toggle" role="switch" aria-checked="${on}" aria-label="${n}, rule ${on?'on':'off'}"></button></li>`).join('');
}
/* v = [state, id, message, element, detail?]  state: pass | fail | off | checking */
function renderVerdicts(el,list){
  const W={pass:'PASS',fail:'FAIL',off:'OFF',checking:'WAIT'};
  el.innerHTML=list.map(([s,id,msg,ref,detail])=>{
    const lead=s==='checking'?'<span class="bl-spin"></span>':icon(s);
    const inner=`${lead}<span class="bl-verdict__id">${id}</span><span class="bl-verdict__msg">${msg}</span>${ref?`<span class="bl-ref" data-el="${ref}">${ref}</span>`:'<span></span>'}<span class="bl-verdict__st">${W[s]}</span>`;
    return detail?`<li><button class="bl-verdict bl-verdict--${s}" aria-expanded="true">${inner}</button><div class="bl-verdict__detail">${detail}</div></li>`
                 :`<li><div class="bl-verdict bl-verdict--${s}">${inner}</div></li>`}).join('');
}
function setSummary(pass,total){
  document.getElementById('sum').innerHTML=`${pass}<small>/ ${total}</small>`;
  const r=document.getElementById('ruler');r.style.setProperty('--v',(pass/total*100)+'%');r.setAttribute('aria-label',`${pass} of ${total} rules pass`);
}
/* clicking an element reference points at that element on the canvas */
document.addEventListener('click',e=>{
  const r=e.target.closest('.bl-ref[data-el]');if(!r)return;
  const t=[...document.querySelectorAll('[data-id="'+r.dataset.el.slice(1)+'"]')].find(n=>n.offsetParent);if(!t)return;
  t.scrollIntoView({block:'nearest'});
  const s=document.createElement('span');s.className='bl-sel bl-sel--hover';t.appendChild(s);setTimeout(()=>s.remove(),1600);
});
