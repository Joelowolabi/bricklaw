/* Bricklaw system script: icon sprite, isometric illustrations, small behaviours.
   No dependencies. Load at the end of <body>. */
(function(){
  /* ---------- icon sprite (16px grid, 1.5 stroke, rounded) ---------- */
  /* Icons: Lucide (lucide.dev, ISC licence), v0.460.0, 24px grid. Stroke width is set by .bl-icon. */
  const I={
    pass:'<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    fail:'<rect fill="currentColor" width="18" height="18" x="3" y="3" rx="2" ry="2"/><path stroke="var(--color-surface)" d="m15 9-6 6"/><path stroke="var(--color-surface)" d="m9 9 6 6"/>',
    warn:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    ai:'<path fill="currentColor" d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
    off:'<path d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    right:'<path d="m9 18 6-6-6-6"/>',
    left:'<path d="m15 18-6-6 6-6"/>',
    up:'<path d="m18 15-6-6-6 6"/>',
    x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
    link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    minus:'<path d="M5 12h14"/>',
    undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
    redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
    pointer:'<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
    hand:'<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
    camera:'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    camoff:'<line x1="2" x2="22" y1="2" y2="22"/><path d="M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16"/><path d="M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5"/><path d="M14.121 15.121A3 3 0 1 1 9.88 10.88"/>',
    export:'<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/>',
    retry:'<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    edit:'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    key:'<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
    panel:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    net:'<path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/>',
    user:'<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    grip:'<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
    kebab:'<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
    move:'<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/>',
    send:'<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    play:'<polygon points="6 3 20 12 6 21 6 3"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    fit:'<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    layers:'<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    arrow:'<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    count:'<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
    part:'<path d="M15.536 11.293a1 1 0 0 0 0 1.414l2.376 2.377a1 1 0 0 0 1.414 0l2.377-2.377a1 1 0 0 0 0-1.414l-2.377-2.377a1 1 0 0 0-1.414 0z"/><path d="M2.297 11.293a1 1 0 0 0 0 1.414l2.377 2.377a1 1 0 0 0 1.414 0l2.377-2.377a1 1 0 0 0 0-1.414L6.088 8.916a1 1 0 0 0-1.414 0z"/><path d="M8.916 17.912a1 1 0 0 0 0 1.415l2.377 2.376a1 1 0 0 0 1.414 0l2.377-2.376a1 1 0 0 0 0-1.415l-2.377-2.376a1 1 0 0 0-1.414 0z"/><path d="M8.916 4.674a1 1 0 0 0 0 1.414l2.377 2.376a1 1 0 0 0 1.414 0l2.377-2.376a1 1 0 0 0 0-1.414l-2.377-2.377a1 1 0 0 0-1.414 0z"/>',
    values:'<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
    order:'<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/>'
  };
  const C={
    idle:'<circle class="bl-c-ul" cx="24" cy="24" r="12"/><circle class="bl-c-rg" cx="24" cy="24" r="12"/><circle class="bl-c-dot" cx="24" cy="24" r="3"/>',
    hover:'<circle class="bl-c-ul" cx="24" cy="24" r="18"/><circle class="bl-c-rg" cx="24" cy="24" r="18" fill="var(--color-accent)" fill-opacity=".16"/><circle class="bl-c-ul" cx="24" cy="24" r="10.5" stroke-width="3.5" stroke-dasharray="1.5 4.5"/><circle class="bl-c-rg" cx="24" cy="24" r="10.5" stroke-width="1.5" stroke-dasharray="1.5 4.5"/><circle class="bl-c-dot" cx="24" cy="24" r="3"/>',
    grab:'<path class="bl-c-ul" d="M9.500 9.500l4 4M38.500 9.500l-4 4M9.500 38.500l4-4M38.500 38.500l-4-4"/><path class="bl-c-rg" d="M9.500 9.500l4 4M38.500 9.500l-4 4M9.500 38.500l4-4M38.500 38.500l-4-4"/><circle class="bl-c-dot" cx="24" cy="24" r="10.5"/><circle cx="24" cy="24" r="4" fill="none" stroke="var(--color-ink)" stroke-width="1.75"/>',
    resize:'<path class="bl-c-ul" d="M13 35L35 13"/><path class="bl-c-rg" d="M13 35L35 13"/><circle class="bl-c-dot" cx="13" cy="35" r="5"/><circle class="bl-c-dot" cx="35" cy="13" r="5"/><path class="bl-c-ul" stroke-width="3.5" d="M32 5h11v11M16 43H5V32"/><path class="bl-c-rg" stroke-width="1.5" d="M32 5h11v11M16 43H5V32"/>',
    lost:'<circle class="bl-c-ul" cx="24" cy="24" r="12" stroke-dasharray="3 5"/><circle cx="24" cy="24" r="12" fill="none" stroke="#B5B0AA" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 5"/><path class="bl-c-ul" stroke-width="4" d="M20.500 20.500l7 7m0-7l-7 7"/><path d="M20.500 20.500l7 7m0-7l-7 7" stroke="#B5B0AA" stroke-width="1.75" stroke-linecap="round" fill="none"/>',
    hold:'<circle class="bl-c-ul" cx="24" cy="24" r="17" stroke-width="5"/><circle cx="24" cy="24" r="17" fill="none" stroke="#5F5A57" stroke-width="2.5"/><circle cx="24" cy="24" r="17" fill="none" stroke="#B9A6FF" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="69 107" transform="rotate(-90 24 24)"/><circle cx="24" cy="24" r="9" fill="var(--color-ink)"/><path transform="translate(17.500 17.500) scale(.8125)" d="M8 1.500c.6 3.600 2.900 5.900 6.500 6.500-3.600.6-5.900 2.900-6.500 6.500-.6-3.600-2.900-5.900-6.500-6.500 3.600-.6 5.900-2.900 6.500-6.500z" fill="#B9A6FF"/>'
  };
  let sprite='<svg width="0" height="0" style="position:absolute" aria-hidden="true">';
  for(const k in I) sprite+=`<symbol id="i-${k}" viewBox="0 0 24 24">${I[k]}</symbol>`;
  for(const k in C) sprite+=`<symbol id="c-${k}" viewBox="0 0 48 48">${C[k]}</symbol>`;
  document.body.insertAdjacentHTML('afterbegin',sprite+'</svg>');

  /* ---------- isometric engine ---------- */
  const mkP=(cx,cy)=>(x,y,z=0)=>[+(cx+(x-y)*0.866).toFixed(1),+(cy+(x+y)*0.5-z).toFixed(1)];
  const str=a=>a.map(p=>p.join(',')).join(' ');
  function rrect(P,x0,y0,w,h,r,z){const o=[];
    [[x0+w-r,y0+r,-90],[x0+w-r,y0+h-r,0],[x0+r,y0+h-r,90],[x0+r,y0+r,180]].forEach(([a,b,s])=>{
      for(let i=0;i<=8;i++){const t=(s+i*11.25)*Math.PI/180;o.push(P(a+r*Math.cos(t),b+r*Math.sin(t),z))}});return o}
  function disc(P,x,y,rad,z,cls){const o=[];for(let i=0;i<16;i++){const t=i*Math.PI/8;o.push(P(x+rad*Math.cos(t),y+rad*Math.sin(t),z))}return `<polygon class="${cls}" points="${str(o)}"/>`}
  function slab(P,x0,y0,w,h,r,z,t,cls,o={}){
    const top=rrect(P,x0,y0,w,h,r,z),bot=rrect(P,x0,y0,w,h,r,z-t);let L=0,R=0;
    top.forEach((p,i)=>{if(p[0]<top[L][0])L=i;if(p[0]>top[R][0])R=i});
    let s=`<g class="${cls}"><polygon class="side" points="${str(bot)}"/><polygon class="side nos" points="${str([top[L],top[R],bot[R],bot[L]])}"/>`+
      `<line class="side" x1="${top[L][0]}" y1="${top[L][1]}" x2="${bot[L][0]}" y2="${bot[L][1]}"/><line class="side" x1="${top[R][0]}" y1="${top[R][1]}" x2="${bot[R][0]}" y2="${bot[R][1]}"/>`+
      `<polygon class="top" points="${str(top)}"/>`;
    if(o.holes){const d=o.holes;[[x0+d,y0+d],[x0+w-d,y0+d],[x0+w-d,y0+h-d],[x0+d,y0+h-d]].forEach(([a,b])=>s+=disc(P,a,b,o.hr||3,z,'hole'))}
    if(o.inner){const d=o.inner;s+=`<polygon class="inner" points="${str(rrect(P,x0+d,y0+d,w-2*d,h-2*d,Math.max(r-d,1),z))}"/>`}
    return s+'</g>'}
  const box=(P,x0,y0,x1,y1,z0,z1,cls='m')=>`<g class="${cls}"><polygon class="m-a" points="${str([P(x1,y0,z1),P(x1,y1,z1),P(x1,y1,z0),P(x1,y0,z0)])}"/><polygon class="m-b" points="${str([P(x0,y1,z1),P(x1,y1,z1),P(x1,y1,z0),P(x0,y1,z0)])}"/><polygon class="m-top" points="${str([P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1)])}"/></g>`;
  const wire=(P,pts,z,cls='wire')=>`<polyline class="${cls}" points="${str(pts.map(([x,y])=>P(x,y,z)))}"/>`;
  const bricks=(P,k,cls)=>box(P,29*k,38*k,47.5*k,62*k,0,7*k,cls)+box(P,52.5*k,38*k,71*k,62*k,0,7*k,cls)+box(P,40.5*k,38*k,59.5*k,62*k,7*k,14*k,cls);

  /* State illustrations. Add a new one by composing plates and boxes here. */
  function ill(kind){
    const P=mkP(110,22),S=100,pl=(z,cls)=>slab(P,0,0,S,S,17,z,4.5,cls,{holes:11,hr:2.6});let g='';
    if(kind==='pass')   g=pl(-12,'und')+pl(0,'acc')+bricks(P,1);
    if(kind==='empty')  g=pl(0,'dsh')+box(P,40,38,60,62,0,7,'m dm');
    if(kind==='reject') g=pl(-12,'und')+pl(0,'acc')+box(P,56,22,76,46,0,7,'m gh')+box(P,26,52,46,76,0,7);
    if(kind==='export') g=`<g class="refl">${pl(-14,'acc')}</g>`+pl(0,'acc')+box(P,26,26,74,36,0,4)+box(P,26,45,74,55,0,4)+box(P,26,64,58,74,0,4);
    if(kind==='loading')g=pl(-24,'dsh')+pl(-12,'und')+pl(0,'acc')+box(P,40,38,60,62,0,7,'m dm');
    if(kind==='error')  g=pl(-12,'und')+pl(0,'und')+box(P,36,36,64,64,0,7,'m pk');
    if(kind==='camera') g=pl(-12,'und')+pl(0,'acc')+disc(P,50,50,22,0,'ri')+disc(P,50,50,13,0,'ri')+disc(P,50,50,5,0,'rd');
    if(kind==='nocam')  g=pl(0,'dsh')+disc(P,50,50,22,0,'hole')+disc(P,50,50,5,0,'hole');
    return `<svg viewBox="14 0 192 146" aria-hidden="true">${g}</svg>`}

  /* Hero diagram: three sources pass through the rule plate. */
  function hero(){
    const P=mkP(600,128),S=200;let g='<g class="grid">';
    for(let v=-500;v<=700;v+=50){const a=P(v,-500,-49),b=P(v,700,-49),c=P(-500,v,-49),d=P(700,v,-49);
      g+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line x1="${c[0]}" y1="${c[1]}" x2="${d[0]}" y2="${d[1]}"/>`}
    g+='</g>';
    g+=wire(P,[[-55,300],[-55,262],[40,262],[40,198]],-46)+wire(P,[[65,300],[65,198]],-46)+wire(P,[[185,300],[185,262],[150,262],[150,198]],-46);
    g+=wire(P,[[-8,262],[14,262]],-46,'spark')+wire(P,[[65,256],[65,236]],-46,'spark')+wire(P,[[150,246],[150,226]],-46,'spark');
    const outs=[[40,'PASS OR FAIL'],[100,'REASON NAMED'],[160,'VALID APPLIED']];
    outs.forEach(([x])=>{g+=wire(P,[[x,2],[x,-60]],-5)+wire(P,[[x,-22],[x,-40]],-5,'spark')});
    outs.forEach(([x,t])=>{g+=slab(P,x-20,-215,40,155,14,8,13,'und',{inner:5})+disc(P,x,-76,6.5,8,'ri')+disc(P,x,-76,2.4,8,'rd');
      const [e,f]=P(x+3.5,-90,8);g+=`<text transform="matrix(.866,-.5,.866,.5,${e},${f})">${t}</text>`});
    g+=slab(P,0,0,S,S,34,-40,9,'und',{holes:22,hr:5})+slab(P,0,0,S,S,34,-20,9,'und',{holes:22,hr:5})+slab(P,0,0,S,S,34,0,9,'acc',{holes:22,hr:5})+bricks(P,2);
    [[-110,'CODE'],[10,'AI MODEL'],[130,'HAND EDIT']].forEach(([x,t])=>{g+=slab(P,x,300,110,45,14,-32,14,'und',{inner:5});
      const [e,f]=P(x+16,326,-32);g+=`<text transform="matrix(.866,.5,-.866,.5,${e},${f})">${t}</text>`});
    return `<svg viewBox="150 0 840 480" role="img" aria-label="Code, an AI model and hand edits pass through the rule plate, which returns a verdict, a reason and the applied layout">${g}</svg>`}

  function paint(root=document){
    root.querySelectorAll('[data-ill]').forEach(el=>{el.classList.add('bl-iso');el.innerHTML=el.dataset.ill==='hero'?hero():ill(el.dataset.ill)});
  }
  paint();

  /* ---------- behaviours ---------- */
  const html=document.documentElement;
  document.addEventListener('click',e=>{
    const t=e.target.closest('[data-theme-toggle],[role=switch],[data-dismiss],[data-collapse],.bl-seg button');if(!t)return;
    if(t.matches('[data-theme-toggle]')){
      const dark=html.dataset.theme?html.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
      html.dataset.theme=dark?'light':'dark';return}
    if(t.matches('[role=switch]')&&!t.disabled){t.setAttribute('aria-checked',t.getAttribute('aria-checked')!=='true');t.dispatchEvent(new CustomEvent('bl-change',{bubbles:true}));return}
    if(t.matches('[data-dismiss]')){leave(t.closest(t.dataset.dismiss||'.bl-msg'));return}
    if(t.matches('[data-collapse]')){const sh=t.closest('.bl-shell'),k=t.dataset.collapse;
      sh.dataset[k]=sh.dataset[k]==='collapsed'?'':'collapsed';t.setAttribute('aria-expanded',sh.dataset[k]!=='collapsed');return}
    if(t.matches('.bl-seg button')&&!t.disabled){t.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',b===t));
      t.dispatchEvent(new CustomEvent('bl-change',{bubbles:true,detail:t.dataset.value}))}
  });
  /* resizable panels: drag, or focus the handle and use the arrow keys */
  document.querySelectorAll('.bl-resizer').forEach(h=>{
    const sh=h.closest('.bl-shell'),side=h.dataset.side,v='--panel-'+side,dir=side==='left'?1:-1;
    const lim=k=>parseInt(getComputedStyle(sh).getPropertyValue(v+'-'+k));
    const set=w=>{w=Math.max(lim('min'),Math.min(lim('max'),w));sh.style.setProperty(v,w+'px');h.setAttribute('aria-valuenow',w)};
    const cur=()=>parseInt(getComputedStyle(sh).getPropertyValue(v));
    h.addEventListener('pointerdown',e=>{h.setPointerCapture(e.pointerId);const x0=e.clientX,w0=cur();
      const mv=ev=>set(w0+dir*(ev.clientX-x0));h.addEventListener('pointermove',mv);
      h.addEventListener('pointerup',()=>h.removeEventListener('pointermove',mv),{once:true})});
    h.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')set(cur()-16*dir);if(e.key==='ArrowRight')set(cur()+16*dir)});
  });
  /* accordion: the head is a button that shows or hides the next element */
  document.addEventListener('click',e=>{
    const h=e.target.closest('.bl-acc__head');if(!h)return;
    const open=h.getAttribute('aria-expanded')!=='true';h.setAttribute('aria-expanded',open);
    const b=h.nextElementSibling;if(b){b.toggleAttribute('data-closed',!open);b.inert=!open}
  });
  /* range track: the real <input type=range> drives the fill and the readout */
  function syncRange(r){const i=r.querySelector('input');if(!i)return;
    const v=(i.value-i.min)/(i.max-i.min)*100;r.style.setProperty("--v",`clamp(56px, ${v}%, calc(100% - 44px))`);
    const o=r.closest('.bl-acc')?.querySelector('.bl-acc__head small [data-out]')||r.querySelector('[data-out]');if(o)o.textContent=i.value}
  document.querySelectorAll('.bl-range').forEach(syncRange);
  document.addEventListener('input',e=>{const r=e.target.closest('.bl-range');if(r)syncRange(r)});
  /* pick tiles and swatches: one selected per group */
  document.addEventListener('click',e=>{
    const p=e.target.closest('.bl-pick');
    if(p&&!p.disabled){p.closest('[role=radiogroup]').querySelectorAll('.bl-pick').forEach(x=>x.setAttribute('aria-checked',x===p));
      p.dispatchEvent(new CustomEvent('bl-change',{bubbles:true,detail:p.dataset.value}));return}
    const s=e.target.closest('.bl-swatch');
    if(s&&s.closest('[data-single]'))s.parentElement.querySelectorAll('.bl-swatch').forEach(x=>x.setAttribute('aria-pressed',x===s));
    else if(s)s.setAttribute('aria-pressed',s.getAttribute('aria-pressed')!=='true');
  });
  /* dot patterns: data-dots="x,y x,y ..." in a 56 by 44 box. One dot per element of a layout. */
  function dots(root=document){root.querySelectorAll('[data-dots]').forEach(el=>{
    el.innerHTML=`<svg class="bl-dots" viewBox="0 0 56 44" aria-hidden="true">${el.dataset.dots.trim().split(/\s+/).map(p=>{const [x,y]=p.split(',');return `<circle cx="${x}" cy="${y}" r="2" fill="currentColor"/>`}).join('')}</svg>`;
    el.removeAttribute('data-dots')})}
  dots();
  /* history dots: p pass, f fail, a AI suggestion, s small pass (older) */
  const HD={p:'<circle cx="5" cy="5" r="3" fill="var(--color-text)"/>',s:'<circle cx="5" cy="5" r="1.500" fill="var(--color-line-strong)"/>',
    f:'<path d="M2 2l6 6M8 2L2 8" stroke="var(--color-fail)" stroke-width="2" stroke-linecap="round"/>',
    a:'<path d="M5 0c.4 2.400 2.100 4.200 5 5-2.900.8-4.600 2.600-5 5-.4-2.400-2.100-4.200-5-5 2.900-.8 4.600-2.600 5-5z" fill="var(--color-ai)"/>'};
  const HL={p:'Passed',s:'Passed',f:'Failed, edit reverted',a:'AI suggestion'};
  function hist(el,list,now){
    const ks=list.trim().split(/\s+/);
    const compact=el.classList.contains('bl-hist--compact');
    el.querySelector('.bl-hist__track').innerHTML=ks.map((k,i)=>`<button class="bl-hist__dot" type="button" aria-label="Check ${i+1}: ${HL[k]}"${i===ks.length-1?' aria-current="true"':''}><svg viewBox="0 0 10 10" aria-hidden="true">${HD[k]}</svg></button>`).join('')
      +(now&&!compact?`<div class="bl-hist__now" aria-live="polite">${now}</div>`:'');
    if(compact&&now){let o=el.querySelector(':scope>.bl-hist__now');if(!o){o=document.createElement('div');o.className='bl-hist__now';o.setAttribute('aria-live','polite');el.appendChild(o)}o.innerHTML=now}
    const out=el.querySelector('.bl-hist__out');if(out&&now)out.innerHTML=now;
  }
  document.querySelectorAll('[data-hist]').forEach(el=>hist(el,el.dataset.hist,el.dataset.now));
  /* spark bars: data-spark="h,h,h" data-fail="i,i"; the last bar is "now" */
  function spark(el){const v=el.dataset.spark.split(',').map(Number),f=(el.dataset.fail||'').split(',').map(Number);
    el.innerHTML=v.map((h,i)=>`<i style="height:${h}%" class="${i===v.length-1?'is-now':f.includes(i)?'is-fail':''}"></i>`).join('')}
  document.querySelectorAll('[data-spark]').forEach(spark);
  /* gauge: data-gauge="used/budget" */
  function gauge(el,used,max){
    const f=Math.max(0,Math.min(1,used/max)),a=Math.PI*(1-f),x=(100+80*Math.cos(a)).toFixed(1),y=(108-80*Math.sin(a)).toFixed(1);
    el.innerHTML=`<svg viewBox="0 0 200 118" aria-hidden="true"><path d="M20 108 A80 80 0 1 1 180 108" fill="none" stroke="var(--color-line)" stroke-width="3" stroke-linecap="round"/>`+
      (f>0?`<path d="M20 108 A80 80 0 0 1 ${x} ${y}" fill="none" stroke="var(--color-text)" stroke-width="5" stroke-linecap="round"/>`:'')+
      `<line x1="100" y1="108" x2="${x}" y2="${y}" stroke="var(--color-text)" stroke-width="1.200"/><circle cx="${x}" cy="${y}" r="4" fill="var(--color-surface)" stroke="var(--color-text)" stroke-width="1.500"/><circle cx="100" cy="108" r="3" fill="var(--color-text)"/></svg>`;
    el.setAttribute('role','img');el.setAttribute('aria-label',`${used} of ${max} kilobytes`)}
  document.querySelectorAll('[data-gauge]').forEach(el=>{const [u,m]=el.dataset.gauge.split('/').map(Number);gauge(el,u,m)});
  /* spacing-scale picker: data-scale="2,4,8" data-on="4,8" */
  function scale(el){
    const V=el.dataset.scale.split(',').map(Number),on=new Set(el.dataset.on.split(',').map(Number)),sum=el.parentElement.querySelector('.bl-scale__sum');
    const draw=focus=>{el.innerHTML=V.map(v=>`<button type="button" aria-pressed="${on.has(v)}" aria-label="${v} pixels, ${on.has(v)?'allowed':'not allowed'}" data-v="${v}"><i style="height:${Math.round(10+Math.sqrt(v)*7)}px"></i><span>${v}</span></button>`).join('');
      if(sum)sum.innerHTML=`<b>${on.size} allowed:</b> ${[...on].sort((a,b)=>a-b).join(', ')} px`;
      if(focus!=null)el.querySelector(`[data-v="${focus}"]`).focus()};
    el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const v=+b.dataset.v;on.has(v)?on.delete(v):on.add(v);draw(v)});
    el.addEventListener('keydown',e=>{const bs=[...el.querySelectorAll('button')],i=bs.indexOf(document.activeElement);if(i<0)return;
      if(e.key==='ArrowRight'){e.preventDefault();bs[Math.min(i+1,bs.length-1)].focus()}if(e.key==='ArrowLeft'){e.preventDefault();bs[Math.max(i-1,0)].focus()}});
    draw()}
  document.querySelectorAll('[data-scale]').forEach(scale);
  /* range with an <output>: keep the readout in step */
  document.addEventListener('input',e=>{const r=e.target.closest('.bl-range');const o=r&&r.querySelector('output');if(o)o.textContent=e.target.value});
  /* ================= Micro-interaction helpers ================= */
  const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  /* one polite live region for loading and result announcements */
  const live=document.createElement('div');live.id='bl-live';live.setAttribute('role','status');live.setAttribute('aria-live','polite');document.body.appendChild(live);
  const say=m=>{live.textContent='';setTimeout(()=>live.textContent=m,30)};
  /* animate an element out, then remove it */
  function leave(el){if(!el)return;if(reduced()){el.remove();return}
    el.classList.add('is-leaving');let done=false;const end=()=>{if(!done){done=true;el.remove()}};
    el.addEventListener('transitionend',end,{once:true});setTimeout(end,400)}
  /* loading button: label stays, width is held, spinner pops in, status is announced */
  function busy(btn,on,msg){
    if(on){btn.style.minWidth=btn.offsetWidth+'px';btn.disabled=true;btn.setAttribute('aria-busy','true');
      const ic=btn.querySelector('.bl-icon');if(ic)ic.style.display='none';btn.insertAdjacentHTML('afterbegin','<span class="bl-spin" aria-hidden="true"></span>')}
    else{btn.disabled=false;btn.removeAttribute('aria-busy');btn.querySelector('.bl-spin')?.remove();
      const ic=btn.querySelector('.bl-icon');if(ic)ic.style.display='';btn.style.minWidth=''}
    if(msg)say(msg)}
  /* segmented control: sliding indicator + roving focus with arrow keys */
  function placeInd(seg,instant){const on=seg.querySelector('[aria-checked=true]'),ind=seg.querySelector(':scope>.bl-seg__ind');if(!ind)return;
    if(!on||!on.offsetWidth){ind.style.opacity=on?'':'0';return}ind.style.opacity='';
    if(instant)seg.classList.add('is-placing');
    seg.style.setProperty('--x',on.offsetLeft+'px');seg.style.setProperty('--w',on.offsetWidth+'px');
    if(instant)requestAnimationFrame(()=>requestAnimationFrame(()=>seg.classList.remove('is-placing')));
    seg.querySelectorAll('button').forEach(b=>b.tabIndex=b===on?0:-1)}
  const ro=new ResizeObserver(es=>es.forEach(e=>placeInd(e.target,true)));
  document.querySelectorAll('.bl-seg').forEach(seg=>{
    seg.insertAdjacentHTML('afterbegin','<span class="bl-seg__ind" aria-hidden="true"></span>');seg.classList.add('has-ind');placeInd(seg,true);ro.observe(seg)});
  document.addEventListener('bl-change',e=>{const seg=e.target.closest&&e.target.closest('.bl-seg');if(seg)placeInd(seg)});
  document.addEventListener('keydown',e=>{const b=e.target.closest&&e.target.closest('.bl-seg button');if(!b)return;
    const k={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!k)return;e.preventDefault();
    const bs=[...b.parentElement.querySelectorAll('button:not(:disabled)')],n=bs[(bs.indexOf(b)+k+bs.length)%bs.length];n.focus();n.click()});
  /* accordion bodies start closed when marked hidden in the markup */
  /* The height animation needs one inner wrapper, so contents with a fixed height still collapse. */
  document.querySelectorAll('.bl-acc__body').forEach(b=>{if(!b.querySelector(':scope>.bl-acc__inner')){const w=document.createElement('div');w.className='bl-acc__inner';while(b.firstChild)w.appendChild(b.firstChild);b.appendChild(w)}
    if(b.hidden){b.hidden=false;b.setAttribute('data-closed','');b.inert=true}});
  /* dialogs: native <dialog>, so Escape, focus trapping and focus return come from the browser */
  document.addEventListener('click',e=>{
    const o=e.target.closest('[data-open-dialog]');if(o){document.getElementById(o.dataset.openDialog).showModal();return}
    const c=e.target.closest('[data-close-dialog]');if(c)c.closest('dialog').close();
  });
  window.BL={ill,hero,paint,dots,hist,gauge,busy,leave,say,placeInd,scale};
})();
