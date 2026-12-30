// ---------- pin names on the circuit. The boards' and parts' own print is only 3-5 px at the usual zoom, so the names are drawn here:
//  - every board pin's name, always, as plain small text with no box (user, 24 Dec 2026: readable at 100 % zoom, clean): in a layer above
//    the wires and under the parts (#cvl, inside #cvd), in the board's ink where it sits on the board (white on the Blue Pill and the
//    LPC1768, the silkscreen blue on the white NUCLEO) and in the page's text colour on the canvas, each with a thin halo of what is
//    behind it. A board with BRD.print shows what the real board prints there instead (user, 25 Dec 2026: as on the real board): the
//    NUCLEO's Arduino headers read SCK/D13, A0, +3V3 ...; its Morpho headers print nothing (the real board doesn't).
//    The board's own tiny printed names are hidden meanwhile (#cv.pn-on .pn-art). A board with BRD.ownPrint (the LPC1768; user, 27 Dec 2026:
//    the big names on it looked awkward) keeps its own print and gets none of these names: only the pin under the mouse shows its tag. Where they go, board by board, without touching another
//    name or a pin:
//      * a column of pins with nothing on its inner side (the Blue Pill's): on the inner side, where the board prints them, clear of the
//        wires, which leave the other way;
//      * otherwise the way the wires leave; a double row whose two columns face the same way gets two columns of names outside it,
//        in the same left-to-right order as its pins;
//    a pin in a row (its wire leaves up or down) gets an upright name, read from the bottom. Below 6 px they are left out (zoomed far out).
//  - the pin under the mouse: its name grows into a highlighted tag (accent colour, 12 px; a printed name adds the chip's pin, "SCK/D13 · PA5")
//    and a ring marks the pin; a pin with no printed name, or a part's pin, shows its name the same way (user, 24 Dec 2026);
//  - the pin the pointer is pressed on (mouse button or finger held down on it): one big tag, its name and what it is; it goes as soon as
//    the pointer moves or lets go;
//  - every pin of the selected part: a tag beside each pin, pointing the way its wire leaves.
// Tags are sized in screen pixels whatever the zoom and never catch the pointer.
const PT={hold:null,hover:null,key:'',lay:null};
const ptEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const ptName=k=>k.replace(/\.(?:[lr]|\d+)$/,'');   // two legs or copies of one pin: Pushbutton 1.l / 1.r -> 1, GND.2 -> GND, COM.1 -> COM
// a pin's name, and a second line for the big tag: the board pin's jobs, or the part's name
function ptLabel(n){const i=n.indexOf(':'),id=n.slice(0,i),k=n.slice(i+1);
 if(id==BID){const b=BN.find(q=>q.id==k);if(!b)return{name:ptName(k),sub:''};const tp=b.tip||'',m=tp.match(/^\S+ (?:\(([^)]*)\) )?· (.*)$/),m2=!m&&tp.match(/^\S+ \((.*)\)$/);   // "PA5 (D13) · GPIO, ..." on the NUCLEO
 return{name:b.l||ptName(k),sub:m?(m[1]?m[1]+' · ':'')+m[2]:m2?m2[1]:''}}
 const t=part(id),c=t&&CAT.find(x=>x[0]==t.type);return{name:ptName(k),sub:c?c[1]:''}}
// screen pixels per circuit unit (1 where the page cannot tell, e.g. jsdom)
const ptScale=()=>{let m=null;try{m=cv.getScreenCTM()}catch(e){}return m&&m.a?m.a:1};
const r2=v=>+(+v).toFixed(2);
// one tag beside a pin, F = font size in circuit units. A pin in a row (its wire leaves up or down) gets an upright tag, read from the bottom.
function ptTag(n,g,F,cls){const t=ptLabel(n).name,w=t.length*F*.62+F*.7,hh=F*1.22,off=Math.max(6,F*.45),[x,y]=g.p,[dx,dy]=g.d;
 const up=Math.abs(dy)>Math.abs(dx),out=up?(dy<0?1:-1):(dx<0?-1:1),x0=out>0?off:-(off+w);
 return`<g${cls?` class="${cls}"`:''} transform="translate(${r2(x)} ${r2(y)})${up?' rotate(-90)':''}"><rect x="${r2(x0)}" y="${r2(-hh/2)}" width="${r2(w)}" height="${r2(hh)}" rx="${r2(F*.28)}"/>`
  +`<text x="${r2(x0+w/2)}" y="0" font-size="${r2(F)}" text-anchor="middle" dominant-baseline="central">${ptEsc(t)}</text></g>`}
// the big tag: always level, out from the pin the way its wire leaves, the name and under it what the pin is
function ptBig(n,g,F){const L=ptLabel(n),f2=F*.8,w=Math.max(L.name.length*F*.62,L.sub.length*f2*.56)+F*1.1,hh=L.sub?F*2.5:F*1.5,off=Math.max(8,F*.7),[x,y]=g.p,[dx,dy]=g.d;
 const up=Math.abs(dy)>Math.abs(dx);let x0,y0;
 if(up){x0=x-w/2;y0=dy<0?y-off-hh:y+off}else{y0=y-hh/2;x0=dx<0?x-off-w:x+off}
 return`<g class="pt-hi"><rect x="${r2(x0)}" y="${r2(y0)}" width="${r2(w)}" height="${r2(hh)}" rx="${r2(F*.35)}"/><text x="${r2(x0+F*.55)}" y="${r2(y0+F*.75)}" font-size="${r2(F)}" dominant-baseline="central">${ptEsc(L.name)}</text>`
  +(L.sub?`<text class="pt-sub" x="${r2(x0+F*.55)}" y="${r2(y0+F*1.75)}" font-size="${r2(f2)}" dominant-baseline="central">${ptEsc(L.sub)}</text>`:'')+'</g>'}
// ---- where the board's tags go, at s screen pixels per circuit unit. Returns {F, tags:[{n,text,a,x0,y0,w,h}]}: a box in circuit units;
// a = 0 for a tag that runs along x (level), 1 along y (upright).
function ptBoardLayout(s){
 const P=BN.map(b=>{const d=b.d||[1,0],a=Math.abs(d[1])>Math.abs(d[0])?1:0;return{n:BID+':'+b.id,id:b.id,text:BRD.print?BRD.print(b.id):b.l||ptName(b.id),p:[b.x,b.y],a,sg:(a?d[1]:d[0])<0?-1:1}}).filter(q=>q.text);
 // the font: 11 px, less where the pins of one column are closer than that
 let gap=1/0;const byCol=new Map();
 P.forEach(q=>{const k=q.a+':'+q.sg+':'+Math.round(q.p[q.a]);if(!byCol.has(k))byCol.set(k,[]);byCol.get(k).push(q)});
 byCol.forEach(c=>{const v=c.map(q=>q.p[1-q.a]).sort((x,y)=>x-y);for(let i=1;i<v.length;i++)if(v[i]-v[i-1]>0)gap=Math.min(gap,v[i]-v[i-1])});
 // a name starts clear of its header's plastic body (about 10 units either side of the pins); a board's own font (Arial, bold) runs wider
 const cw=BRD.inkFont?.68:.6,F=Math.min(10/s,(isFinite(gap)?gap:20)*.7),hh=F*1.15,off=Math.max(11.5,F*.5),cg=F*.9,wOf=t=>t.length*F*cw+F*.25;
 // columns side by side that face the same way (a double row): one stack, its tags outside it
 const cols=[...byCol.values()].map(c=>({pins:c,a:c[0].a,sg:c[0].sg,pos:c[0].p[c[0].a],lo:Math.min(...c.map(q=>q.p[1-q.a])),hi:Math.max(...c.map(q=>q.p[1-q.a])),W:Math.max(...c.map(q=>wOf(q.text)))}));
 const stacks=[];cols.slice().sort((x,y)=>x.pos-y.pos).forEach(c=>{const st=stacks.find(S=>S.a==c.a&&S.sg==c.sg&&S.cols.some(o=>Math.abs(o.pos-c.pos)<=24&&o.lo<=c.hi+1&&c.lo<=o.hi+1));if(st)st.cols.push(c);else stacks.push({a:c.a,sg:c.sg,cols:[c]})});
 const pinBox=q=>[q.p[0]-6,q.p[1]-6,q.p[0]+6,q.p[1]+6],hit=(A,B)=>A[0]<B[2]&&B[0]<A[2]&&A[1]<B[3]&&B[1]<A[3];
 const all=BN.map(b=>pinBox({p:[b.x,b.y]})),placed=[];   // every pin is in the way, also those with no name printed
 // the tag of pin q along its axis from u0 to u1 (circuit units), as a box [x0,y0,x1,y1]
 const box=(q,u0,u1)=>q.a==0?[u0,q.p[1]-hh/2,u1,q.p[1]+hh/2]:[q.p[0]-hh/2,u0,q.p[0]+hh/2,u1];
 // the stack's tags on side sg: column by column outwards from the outermost pins, the column nearest the pins being the innermost
 // pins' (so the tags read in the same order as the pins); each tag hugs the pins' side of its column
 function lay(S,sg){const cs=S.cols.slice().sort((x,y)=>sg<0?y.pos-x.pos:x.pos-y.pos);const edge=sg<0?Math.min(...cs.map(c=>c.pos)):Math.max(...cs.map(c=>c.pos));
  let cur=edge+sg*off;const out=[],pc=BRD.pcb;
  // names the way the wires leave, with the board's edge just beyond the pins (the NUCLEO's Morpho headers, the LPC1768's outer rows):
  // start them past the edge, all on the canvas, not half on the board
  if(pc&&sg==S.sg){const e=sg<0?pc[S.a]:pc[S.a+2];if(edge*sg<e*sg&&Math.abs(e-edge)<=40)cur=e+sg*Math.max(4,F*.4)}
  (sg==S.sg?cs:[cs[0]]).forEach(c=>{c.pins.forEach(q=>{const w=wOf(q.text),u0=sg<0?cur-w:cur;out.push({q,b:box(q,u0,u0+w),w})});cur+=sg*(c.W+cg)});
  return out}
 const take=L=>L.forEach(t=>placed.push(t));
 const free=L=>L.every(t=>!all.some(B=>hit(t.b,B))&&!placed.some(o=>hit(t.b,o.b)));
 // double rows first (they have only the outside), then single columns: the inner side if it is free, else the way the wires leave
 stacks.filter(S=>S.cols.length>1).forEach(S=>take(lay(S,S.sg)));
 stacks.filter(S=>S.cols.length==1).forEach(S=>{const inner=lay(S,-S.sg);take(free(inner)?inner:lay(S,S.sg))});
 return{F,s,tags:placed.map(t=>({n:t.q.n,text:t.q.text,a:t.q.a,px:t.q.p[0],py:t.q.p[1],f:t.f||F,x0:t.b[0],y0:t.b[1],w:t.b[2]-t.b[0],h:t.b[3]-t.b[1]}))}}
// the names shown at this zoom: 6 px or more on screen
const ptShown=L=>L.tags.filter(t=>t.f*L.s>=6-1e-6);
// the names as plain text, hugging the pin's side of their place; on the board in its ink, elsewhere in the page's text colour
function ptBoardSvg(L){let h='';const pc=BRD.pcb;
 ptShown(L).forEach(t=>{if(t.n==PT.hover)return;const hw=r2(t.f*.24);const cx=t.x0+t.w/2,cy=t.y0+t.h/2,on=pc&&cx>pc[0]&&cx<pc[2]&&cy>pc[1]&&cy<pc[3];
  const near=t.a==0?(t.px>cx?'end':'start'):(t.py>cy?'start':'end'),u=t.a==0?(near=='end'?t.x0+t.w:t.x0):(near=='start'?t.y0+t.h:t.y0);
  const x=t.a==0?u:cx,y=t.a==0?cy:u;
  h+=`<text${on?` fill="${BRD.ink}" stroke="${BRD.inkHalo}"`:' class="pn-out"'} stroke-width="${hw}" x="${r2(x)}" y="${r2(y)}" font-size="${r2(t.f)}"${on&&BRD.inkFont?` style="font-family:${BRD.inkFont}"`:''} text-anchor="${near}" dominant-baseline="central"${t.a?` transform="rotate(-90 ${r2(x)} ${r2(y)})"`:''}>${ptEsc(t.text)}</text>`});
 return h}
// the hovered board pin's name: a highlighted tag at 12 px, from the same spot outwards
function ptHot(t0,s){const b=BN.find(q=>BID+':'+q.id==t0.n),chip=b&&/^P[A-Z]?\d/.test(b.l)&&b.l!=t0.text?b.l:'',t=chip?{...t0,text:t0.text+' · '+chip}:t0;
 const F=12/s,w=t.text.length*F*.62+F*.7,hh=F*1.3;let x0,y0;
 if(t.a==0){const left=t.px>t.x0+t.w/2;x0=left?t.x0+t.w-w:t.x0;y0=t.py-hh/2;
  return`<g class="pt-on"><rect x="${r2(x0)}" y="${r2(y0)}" width="${r2(w)}" height="${r2(hh)}" rx="${r2(F*.28)}"/><text x="${r2(x0+w/2)}" y="${r2(t.py)}" font-size="${r2(F)}" text-anchor="middle" dominant-baseline="central">${ptEsc(t.text)}</text></g>`}
 const up=t.py>t.y0+t.h/2;y0=up?t.y0+t.h-w:t.y0;x0=t.px-hh/2;const cx=t.px,cy=y0+w/2;
 return`<g class="pt-on"><rect x="${r2(x0)}" y="${r2(y0)}" width="${r2(hh)}" height="${r2(w)}" rx="${r2(F*.28)}"/><text x="${r2(cx)}" y="${r2(cy)}" font-size="${r2(F)}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${r2(cx)} ${r2(cy)})">${ptEsc(t.text)}</text></g>`}
function ptDraw(){const g=$('cvt');if(!g)return;const s=ptScale();let h='';
 // the board's tags (#cvl, under the parts): drawn again only when the zoom, the board or the pin under the mouse changed
 const l=$('cvl'),own=BRD&&BRD.ownPrint;   // a board that keeps its own print (the LPC1768, user 27 Dec 2026): no plain names over it, only the tag of the pin under the mouse
 if(l&&own){if(l.firstChild)l.innerHTML='';cv.classList.remove('pn-on');PT.lay=null;PT.key=''}
 else if(l){const lk=BID+'|'+BN.length+'|'+s.toFixed(4);if(!PT.lay||PT.lay.k!==lk)PT.lay={k:lk,L:ptBoardLayout(s)};const L=PT.lay.L,show=L.F*s>=6,key=BID+'|'+BN.length+'|'+L.F.toFixed(3)+'|'+(show?'1':'0')+'|'+(PT.hover||'');
  if(PT.key!==key||(show&&!l.firstChild)){PT.key=key;l.innerHTML=show?ptBoardSvg(L):''}
  cv.classList.toggle('pn-on',show);
  const ht=PT.hover&&PT.hover.startsWith(BID+':')&&L.tags.find(t=>t.n==PT.hover);if(ht)h+=ptHot(ht,s)}
 const hb=PT.hover&&PT.hover.startsWith(BID+':')&&!(PT.lay&&PT.lay.L.tags.some(t=>t.n==PT.hover));   // a board pin with no printed name
 const t=sel&&sel.k=='p'&&part(sel.id),ids=t?Object.keys(D[t.type].pins).map(k=>t.id+':'+k):[];
 if(ids.length){const P=ids.map(n=>({n,g:pinGeo(n)})).filter(x=>x.g);
  // the tags of neighbouring pins on the same side must not touch: the font follows the smallest pin spacing there
  let gap=1/0;for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){const a=P[i].g,b=P[j].g;if(a.d[0]!=b.d[0]||a.d[1]!=b.d[1])continue;const d=Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);if(d>0&&d<gap)gap=d}
  const F=Math.min(11/s,gap*.78);P.forEach(x=>h+=ptTag(x.n,x.g,F,x.n==PT.hover?'pt-on':''))}
 // the pin under the mouse: a ring round it; a part's pin also its tag (a board pin's tag lit up above)
 if(PT.hover){const q=pinGeo(PT.hover);if(q){const r=6.5;   // just round the 9-unit pin, clear of its tag (which starts 6 or more units out)
 h+=`<rect class="pt-ring" x="${r2(q.p[0]-r)}" y="${r2(q.p[1]-r)}" width="${r2(2*r)}" height="${r2(2*r)}" rx="${r2(r*.3)}"/>`;
  if((hb||!PT.hover.startsWith(BID+':'))&&!ids.includes(PT.hover))h+=ptTag(PT.hover,q,12/s,'pt-on')}}
 if(PT.hold){const q=pinGeo(PT.hold.n);if(q)h+=ptBig(PT.hold.n,q,12/s)}
 g.innerHTML=h}
POSTDRAW.push(ptDraw);
// zoom, pan and a resized window change the screen size of a circuit unit: the tags are drawn again
czApply=(o=>function(){const r=o.apply(this,arguments);ptDraw();return r})(czApply);
addEventListener('resize',()=>requestAnimationFrame(ptDraw));
// the mouse over a pin (a finger has no hover: it holds the pin instead)
const ptHover=n=>{if(n!==PT.hover){PT.hover=n;ptDraw()}};
cv.addEventListener('pointermove',e=>{if(e.pointerType&&e.pointerType!='mouse'&&e.pointerType!='pen')return;const d=e.target&&e.target.dataset;ptHover(d&&d.n||null)});
cv.addEventListener('pointerleave',()=>ptHover(null));
// a pin held down: its big tag shows until the pointer moves (more than a few pixels: a finger always trembles a little) or lets go
const ptLet=()=>{if(PT.hold){PT.hold=null;ptDraw()}};
addEventListener('pointermove',e=>{const h=PT.hold;if(h&&Math.abs(e.clientX-h.x)+Math.abs(e.clientY-h.y)>(e.pointerType=='mouse'?3:8))ptLet()});
addEventListener('pointercancel',ptLet);
cv.addEventListener('pointerdown',e=>{const n=e.target&&e.target.dataset&&e.target.dataset.n;PT.hold=n&&e.button<1?{n,x:e.clientX,y:e.clientY}:null;ptDraw()});
addEventListener('pointerup',()=>{if(PT.hold){PT.hold=null;ptDraw()}});
