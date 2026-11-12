/* Design-system audit. Paste into the console, or run via a test harness:
   returns spacing, radius, type, contrast and labelling findings for the
   current page in the current theme. Page-only "doc-" layout is skipped. */
(function(){
  const SCALE=new Set([0,1,2,4,8,12,16,24,32,48,64,96]);
  const inSystem=e=>[...e.classList].some(c=>c.startsWith('bl-')||c.startsWith('dc'));
  const els=[...document.querySelectorAll('body *')].filter(e=>e.offsetParent!==null||getComputedStyle(e).position==='fixed');
  const name=e=>e.tagName.toLowerCase()+'.'+[...e.classList].filter(c=>!c.startsWith('is-')).join('.');

  /* 1 spacing */
  const spacing={};
  els.filter(inSystem).forEach(e=>{const cs=getComputedStyle(e);
    ['paddingTop','paddingRight','paddingBottom','paddingLeft','marginTop','marginRight','marginBottom','marginLeft','rowGap','columnGap'].forEach(p=>{
      const v=parseFloat(cs[p]);if(isNaN(v)||e.closest('.dc'))return;const r=Math.abs(Math.round(v*10)/10);
      if(!SCALE.has(r)){const k=name(e)+' '+p+' '+r;spacing[k]=(spacing[k]||0)+1}})});

  /* 2 radius of one-line controls */
  const radius={};
  document.querySelectorAll('.bl-btn,.bl-input:not(textarea),.bl-select select,.bl-seg,.bl-tile,.bl-range,.bl-iconbtn,.bl-runpill__go,.bl-acc__caret').forEach(e=>{
    const h=e.offsetHeight,r=getComputedStyle(e).borderTopLeftRadius;radius[`${name(e).split('.').slice(0,2).join('.')} h${h} r${r}`]=1});

  /* 3 type */
  const thin=[];
  els.forEach(e=>{if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;const cs=getComputedStyle(e);
    if(+cs.fontWeight<400&&parseFloat(cs.fontSize)<28)thin.push(name(e)+' '+cs.fontSize+'/'+cs.fontWeight);
    if(/mono|Consolas/i.test(cs.fontFamily))thin.push('MONO '+name(e))});

  /* 4 contrast (solid backgrounds only; disabled controls are exempt) */
  const rgb=s=>{const m=s.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0]};
  const lum=([r,g,b])=>[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  const bgOf=e=>{
    /* a chosen segment sits on the sliding indicator (a sibling), not on its parent */
    const segOn=e.closest('.bl-seg.has-ind button[aria-checked=true]');
    if(segOn){const ind=segOn.parentElement.querySelector('.bl-seg__ind');if(ind)return rgb(getComputedStyle(ind).backgroundColor).slice(0,3)}
    let c=[255,255,255];const st=[];for(let n=e;n;n=n.parentElement){const b=rgb(getComputedStyle(n).backgroundColor);if(b[3]===undefined)b[3]=1;
      if(getComputedStyle(n).backgroundImage!=='none'&&!n.matches('.bl-canvas,.bl-shell,.doc-well,.bl-stage,body,.bl-range'))return null;
      if(b[3]>0)st.push(b);if(b[3]>=1)break}
    st.reverse().forEach(b=>{const a=b[3];c=c.map((v,i)=>v*(1-a)+b[i]*a)});return c};
  const low=[];
  els.forEach(e=>{if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;
    if(e.closest('[disabled],[aria-disabled=true],.bl-verdict--off,.bl-rule--off,.is-off,.bl-iso,svg'))return;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity<1)return;
    let op=1;for(let n=e;n;n=n.parentElement)op*=+getComputedStyle(n).opacity;if(op<1)return;
    const bg=bgOf(e);if(!bg)return;const fg=rgb(cs.color);const a=fg[3]===undefined?1:fg[3];const f=fg.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a));
    const L1=lum(f),L2=lum(bg),ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    const size=parseFloat(cs.fontSize),large=size>=24||(size>=18.66&&+cs.fontWeight>=700);
    if(ratio<(large?3:4.5))low.push(`${ratio.toFixed(2)} ${name(e)} "${e.textContent.trim().slice(0,28)}"`)});

  /* 5 labels */
  const unnamed=[...document.querySelectorAll('button,a,input,select,textarea,[role=switch],[role=radio]')].filter(e=>e.offsetParent!==null&&
    !(e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.textContent.trim()||e.closest('label')||e.title||e.placeholder)).map(name);

  return {theme:document.documentElement.dataset.theme||'os',spacing,radius:Object.keys(radius),thinSmall:[...new Set(thin)],lowContrast:[...new Set(low)],unnamed:[...new Set(unnamed)]};
})();
