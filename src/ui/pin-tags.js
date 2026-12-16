// ---------- pin names on the circuit. The parts' and the board's own print is only 4-5 px at the usual zoom, so the names are shown as tags:
//  - the pin the pointer is pressed on (mouse button or finger held down on it): one highlighted tag, its name and what it is; it goes as
//    soon as the pointer moves or lets go (user, 17 Dec 2026: only while held, nothing on a plain hover);
//  - every pin of the selected part, or of the board after a click on it (a click, not a drag of the view): a tag beside each pin, pointing
//    the way its wire leaves (a pin in a row gets an upright tag).
// The tags are a layer of their own over the drawing (#cvt), sized in screen pixels whatever the zoom, and never catch the pointer.
const PT={hold:null,board:false,down:null};
const ptEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const ptName=k=>k.replace(/\.(?:[lr]|\d+)$/,'');   // two legs or copies of one pin: Pushbutton 1.l / 1.r -> 1, GND.2 -> GND, COM.1 -> COM
// a pin's name, and a second line for the highlighted tag: the board pin's jobs, or the part's name
function ptLabel(n){const i=n.indexOf(':'),id=n.slice(0,i),k=n.slice(i+1);
 if(id==BID){const b=BN.find(q=>q.id==k);if(!b)return{name:ptName(k),sub:''};const tp=b.tip||'',m=tp.match(/^\S+ · (.*)$/)||tp.match(/^\S+ \((.*)\)$/);return{name:b.l||ptName(k),sub:m?m[1]:''}}
 const t=part(id),c=t&&CAT.find(x=>x[0]==t.type);return{name:ptName(k),sub:c?c[1]:''}}
// screen pixels per circuit unit (1 where the page cannot tell, e.g. jsdom)
const ptScale=()=>{let m=null;try{m=cv.getScreenCTM()}catch(e){}return m&&m.a?m.a:1};
// one tag beside a pin, F = font size in circuit units. A pin in a row (its wire leaves up or down) gets an upright tag, read from the bottom.
function ptTag(n,g,F){const t=ptLabel(n).name,w=t.length*F*.62+F*.7,hh=F*1.22,off=Math.max(6,F*.45),[x,y]=g.p,[dx,dy]=g.d;
 const up=Math.abs(dy)>Math.abs(dx),out=up?(dy<0?1:-1):(dx<0?-1:1),x0=out>0?off:-(off+w);
 return`<g transform="translate(${+x.toFixed(1)} ${+y.toFixed(1)})${up?' rotate(-90)':''}"><rect x="${+x0.toFixed(2)}" y="${+(-hh/2).toFixed(2)}" width="${+w.toFixed(2)}" height="${+hh.toFixed(2)}" rx="${+(F*.28).toFixed(2)}"/>`
  +`<text x="${+(x0+w/2).toFixed(2)}" y="0" font-size="${+F.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${ptEsc(t)}</text></g>`}
// the highlighted tag: always level, out from the pin the way its wire leaves, the name and under it what the pin is
function ptBig(n,g,F){const L=ptLabel(n),f2=F*.8,w=Math.max(L.name.length*F*.62,L.sub.length*f2*.56)+F*1.1,hh=L.sub?F*2.5:F*1.5,off=Math.max(8,F*.7),[x,y]=g.p,[dx,dy]=g.d;
 const up=Math.abs(dy)>Math.abs(dx);let x0,y0;
 if(up){x0=x-w/2;y0=dy<0?y-off-hh:y+off}else{y0=y-hh/2;x0=dx<0?x-off-w:x+off}
 const r=v=>+v.toFixed(2);
 return`<g class="pt-hi"><rect x="${r(x0)}" y="${r(y0)}" width="${r(w)}" height="${r(hh)}" rx="${r(F*.35)}"/><text x="${r(x0+F*.55)}" y="${r(y0+F*.75)}" font-size="${r(F)}" dominant-baseline="central">${ptEsc(L.name)}</text>`
  +(L.sub?`<text class="pt-sub" x="${r(x0+F*.55)}" y="${r(y0+F*1.75)}" font-size="${r(f2)}" dominant-baseline="central">${ptEsc(L.sub)}</text>`:'')+'</g>'}
function ptDraw(){const g=$('cvt');if(!g)return;const s=ptScale();let h='';
 const t=sel&&sel.k=='p'&&part(sel.id),ids=t?Object.keys(D[t.type].pins).map(k=>t.id+':'+k):PT.board?BN.map(b=>BID+':'+b.id):[];
 if(ids.length){const P=ids.map(n=>({n,g:pinGeo(n)})).filter(x=>x.g);
  // the tags of neighbouring pins on the same side must not touch: the font follows the smallest pin spacing there
  let gap=1/0;for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){const a=P[i].g,b=P[j].g;if(a.d[0]!=b.d[0]||a.d[1]!=b.d[1])continue;const d=Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);if(d>0&&d<gap)gap=d}
  const F=Math.min(11/s,gap*.78);P.forEach(x=>h+=ptTag(x.n,x.g,F))}
 if(PT.hold){const q=pinGeo(PT.hold.n);if(q)h+=ptBig(PT.hold.n,q,12/s)}
 g.innerHTML=h}
POSTDRAW.push(ptDraw);
// zoom, pan and a resized window change the screen size of a circuit unit: the tags are drawn again
czApply=(o=>function(){const r=o.apply(this,arguments);ptDraw();return r})(czApply);
addEventListener('resize',()=>requestAnimationFrame(ptDraw));
// a pin held down: its tag shows until the pointer moves (more than a few pixels: a finger always trembles a little) or lets go
const ptLet=()=>{if(PT.hold){PT.hold=null;ptDraw()}};
addEventListener('pointermove',e=>{const h=PT.hold;if(h&&Math.abs(e.clientX-h.x)+Math.abs(e.clientY-h.y)>(e.pointerType=='mouse'?3:8))ptLet()});
addEventListener('pointercancel',ptLet);
// a click on the board (not on one of its pins, not while drawing a wire, not a drag of the view) shows all its pin names; a click anywhere else hides them
// (on the LPC1768 the board's picture is a layer that lets the pointer through, so "on the board" is told by the board's outline)
function ptOnBoard(e){const g=e.target;if(pend||(g.dataset&&Object.keys(g.dataset).length)||(g.closest&&g.closest('[data-p]')))return false;
 const p=pt(e);return[$('cvb'),document.querySelector('#cvd [data-board]')].some(el=>{let r=null;try{r=el&&el.getBBox()}catch(x){}return!!r&&r.width>0&&p[0]>=r.x&&p[0]<=r.x+r.width&&p[1]>=r.y&&p[1]<=r.y+r.height})}
cv.addEventListener('pointerdown',e=>{const n=e.target&&e.target.dataset&&e.target.dataset.n,onBoard=ptOnBoard(e);
 PT.hold=n&&e.button<1?{n,x:e.clientX,y:e.clientY}:null;
 PT.down=onBoard?{x:e.clientX,y:e.clientY}:null;if(!onBoard&&PT.board)PT.board=false;ptDraw()});
addEventListener('pointerup',e=>{PT.hold=null;
 const d=PT.down;PT.down=null;if(d&&Math.abs(e.clientX-d.x)+Math.abs(e.clientY-d.y)<=4)PT.board=!PT.board;ptDraw()});
addEventListener('keydown',e=>{if(e.key=='Escape'&&PT.board){PT.board=false;ptDraw()}});
