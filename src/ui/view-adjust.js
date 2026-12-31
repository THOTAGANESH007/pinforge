// ---------- adjustable layout: drag the code / circuit divider (Split view) and the top edge of the bottom panel; zoom the code text, the circuit and the panel text separately.
// The sizes are kept in this browser (localStorage, ignored where it is not allowed). Double-click a divider or click a percentage to go back to the default.
const UI=(()=>{try{const v=JSON.parse(localStorage.getItem('pf.ui')||'{}');return v&&typeof v=='object'?v:{}}catch(e){return{}}})();
function uiSave(){try{localStorage.setItem('pf.ui',JSON.stringify(UI))}catch(e){}}
const uiClamp=(v,a,b)=>Math.min(b,Math.max(a,v));
// canvases (logic analyzer, scope) are drawn for their size: redraw them once the dragging pauses
function relayout(){clearTimeout(relayout.t);relayout.t=setTimeout(()=>{try{laDraw()}catch(e){}try{if(dkOn('scope'))scDraw(true)}catch(e){}},40)}
// a drag handle: down(e) returns the start state, move(e, state) applies, the end saves
function uiGrip(g,down,move,reset,key){let st=null;
 g.addEventListener('pointerdown',e=>{if(e.button>0)return;st=down(e);g.classList.add('on');try{g.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});
 g.addEventListener('pointermove',e=>{if(st){move(e,st);relayout()}});
 const end=()=>{if(!st)return;st=null;g.classList.remove('on');uiSave();relayout()};
 g.addEventListener('pointerup',end);g.addEventListener('pointercancel',end);g.addEventListener('lostpointercapture',end);
 g.addEventListener('dblclick',()=>{reset();uiSave();relayout()});
 g.addEventListener('keydown',e=>{const d=key(e.key);if(d){e.preventDefault();d();uiSave();relayout()}})}

// --- code / circuit divider: width of the code pane in % of the work area (15-85)
function setCodeW(p){p=+(+p).toFixed(1);if(!isFinite(p))return;p=uiClamp(p,15,85);UI.codew=p;$('work').style.setProperty('--codew',p+'%')}
function codeWNow(){const w=$('work').getBoundingClientRect().width,c=$('codePane').getBoundingClientRect().width;return w>0?c/w*100:(UI.codew||42)}
uiGrip($('sgrip'),()=>({}),e=>{const r=$('work').getBoundingClientRect();if(r.width>0)setCodeW((e.clientX-r.left)/r.width*100)},
 ()=>{delete UI.codew;$('work').style.removeProperty('--codew')},
 k=>k=='ArrowLeft'?()=>setCodeW(codeWNow()-2):k=='ArrowRight'?()=>setCodeW(codeWNow()+2):null);

// --- bottom panel height in px (80 px up to the window height minus 120 px); the collapse button still works
function setDockH(h){const d=$('dock');h=Math.round(uiClamp(+h,80,Math.max(120,innerHeight-120)));if(!isFinite(h))return;UI.dockh=h;d.style.setProperty('--dockh',h+'px');d.classList.add('sized');
 if(d.classList.contains('min')){d.classList.remove('min');$('dmin').innerHTML='&#9662;'}}
uiGrip($('dgrip'),e=>({y:e.clientY,h:$('dock').getBoundingClientRect().height}),(e,s)=>setDockH(s.h+(s.y-e.clientY)),
 ()=>{delete UI.dockh;const d=$('dock');d.classList.remove('sized');d.style.removeProperty('--dockh')},
 k=>{const h=()=>$('dock').getBoundingClientRect().height;return k=='ArrowUp'?()=>setDockH(h()+20):k=='ArrowDown'?()=>setDockH(h()-20):null});

// --- text zoom of the code editor and of the bottom panel (font size in px, shown as % of the default)
const ZF={code:{min:9,max:28,def:13,el:'codePane',lab:'zmCodeV'},dock:{min:9,max:24,def:12,el:'dock',lab:'zmDockV'}};
function setFont(k,px){const z=ZF[k];px=Math.round(uiClamp(+px||z.def,z.min,z.max));UI[k+'fs']=px;const el=$(z.el);el.style.setProperty(k=='code'?'--edfs':'--dkfs',px+'px');
 if(k=='code'){el.style.setProperty('--edlh',Math.round(px*20/13)+'px');const c=$('code');if(c)c.dispatchEvent(new Event('scroll'))}
 $(z.lab).textContent=Math.round(px/z.def*100)+'%'}
const fontNow=k=>UI[k+'fs']||ZF[k].def;
for(const [k,box] of [['code','zmCode'],['dock','zmDock']]){
 $(box).addEventListener('click',e=>{const b=e.target.closest('button');if(b){setFont(k,fontNow(k)+(+b.dataset.z));uiSave()}else if(e.target.tagName=='OUTPUT'){setFont(k,ZF[k].def);uiSave()}});
 $(ZF[k].el).addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();setFont(k,fontNow(k)+(e.deltaY<0?1:-1));uiSave()},{passive:false})}

// --- circuit zoom and pan: the SVG viewBox is the "fit box" scaled by 1/k around the centre (cx, cy); k = 0.5 ... 5.
// The fit box frames everything drawn (board, parts, wires) in the clear part of the canvas (the zoom buttons sit at the top, the hint line
// and the + button at the bottom). It is redone by itself when the canvas changes size, the board changes or a circuit is loaded, until the
// user zooms or pans (CZ.user); the fit button (or a click on the percentage) goes back to it. Where nothing can be measured (a hidden canvas,
// jsdom) the fit box is the board's own viewBox.
const CZ={k:1,cx:null,cy:null,base:null,board:null,user:false};
const czBoardBox=()=>CZ.board||(CZ.board=(cv.getAttribute('viewBox')||'0 0 760 520').split(/[\s,]+/).map(Number));
function czApply(){if(!CZ.base)CZ.base=czBoardBox().slice();const b=CZ.base,w=b[2]/CZ.k,h=b[3]/CZ.k;
 if(CZ.cx==null){CZ.cx=b[0]+b[2]/2;CZ.cy=b[1]+b[3]/2}
 CZ.cx=uiClamp(CZ.cx,b[0]-b[2]/2,b[0]+b[2]*1.5);CZ.cy=uiClamp(CZ.cy,b[1]-b[3]/2,b[1]+b[3]*1.5);   // the view stays near the board
 cv.setAttribute('viewBox',[CZ.cx-w/2,CZ.cy-h/2,w,h].map(v=>+v.toFixed(2)).join(' '));$('zmCircV').textContent=Math.round(CZ.k*100)+'%'}
// the box of the board, its pins, parts, wires and part labels in SVG units (not the selection marks or a wire being drawn), from their places on screen
function czContentBox(){const m=typeof cv.getScreenCTM=='function'&&cv.getScreenCTM();if(!m||typeof DOMPoint!='function')return null;const inv=m.inverse();let x0=1/0,y0=1/0,x1=-1/0,y1=-1/0;
 const add=el=>{const r=el.getBoundingClientRect();if(!r.width&&!r.height)return;for(const [px,py] of [[r.left,r.top],[r.right,r.bottom]]){const q=new DOMPoint(px,py).matrixTransform(inv);x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y)}};
 add($('cvb'));cv.querySelectorAll('#cvd [data-board],#cvd [data-p],#cvd [data-w],#cvd .plbl,#cvd .pin').forEach(add);
 return x1>x0&&y1>y0?{x:x0,y:y0,width:x1-x0,height:y1-y0}:null}
function czFitBox(){const W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return null;
 let bb;try{bb=czContentBox()}catch(e){return null}if(!bb)return null;
 const locked=$('circPane').classList.contains('locked'),top=46,bot=locked?10:(W<520?64:50),side=10,pad=6;   // screen px kept clear
 const s=Math.min((W-2*side)/(bb.width+2*pad),(H-top-bot)/(bb.height+2*pad));if(!(s>0)||!isFinite(s))return null;
 const vw=W/s,vh=H/s,cx=bb.x+bb.width/2,cy=bb.y+bb.height/2-(top-bot)/2/s;
 return[cx-vw/2,cy-vh/2,vw,vh]}
// called by the board switch after it set the board's viewBox
function czReset(){CZ.board=null;czBoardBox();CZ.user=false;czFit();setTimeout(czAuto,0)}   // again once the new board art is drawn
function czFit(){czBoardBox();CZ.base=czFitBox()||CZ.board.slice();CZ.k=1;CZ.cx=CZ.cy=null;czApply()}
// refit unless the user has zoomed or panned
function czAuto(){if(!CZ.user)czFit()}
// the whole circuit pane, not the canvas: the edit bar under the canvas changes height with the selection, and that must not move the drawing
if(typeof ResizeObserver=='function'){let t=0;const ro=new ResizeObserver(()=>{cancelAnimationFrame(t);t=requestAnimationFrame(czAuto)});ro.observe($('circPane'))}
// a newly loaded circuit (an example, a lab, a file) is framed again
applyCircuit=(orig=>function(){const r=orig.apply(this,arguments);CZ.user=false;setTimeout(czAuto,0);return r})(applyCircuit);
// zoom by f, keeping the SVG point `at` (default: the centre) on the same spot of the screen
function czZoom(f,at){if(!CZ.base)czApply();CZ.user=true;const k=uiClamp(CZ.k*f,0.5,5);if(k===CZ.k)return;if(at){CZ.cx=at[0]-(at[0]-CZ.cx)*CZ.k/k;CZ.cy=at[1]-(at[1]-CZ.cy)*CZ.k/k}CZ.k=k;czApply()}
$('czm').addEventListener('click',e=>{const b=e.target.closest('button');if(b){const z=+b.dataset.z;if(z)czZoom(z>0?1.25:0.8);else{CZ.user=false;czFit()}}else if(e.target.tagName=='OUTPUT'){CZ.user=false;czFit()}});
$('czm').addEventListener('pointerdown',e=>e.stopPropagation());
cv.addEventListener('wheel',e=>{e.preventDefault();czZoom(Math.pow(1.0015,-e.deltaY*(e.deltaMode==1?16:1)),pt(e))},{passive:false});
// pan: drag an empty spot (inspector.js starts it with czPanStart); pinch: two fingers on the canvas
let czPan=null;const czPtr=new Map();let czPinch=null;
function czPanStart(e){const m=cv.getScreenCTM();czPan={x:e.clientX,y:e.clientY,cx:CZ.cx,cy:CZ.cy,s:m&&m.a?m.a:1,moved:false};try{cv.setPointerCapture(e.pointerId)}catch(_){}}
cv.addEventListener('pointerdown',e=>{czPtr.set(e.pointerId,[e.clientX,e.clientY]);
 if(czPtr.size==2){const [a,b]=[...czPtr.values()],mid={clientX:(a[0]+b[0])/2,clientY:(a[1]+b[1])/2};czPinch={d:Math.hypot(a[0]-b[0],a[1]-b[1])||1,k:CZ.k,at:pt(mid)};czPan=null;drag=null;dragH=null;dragFrom=null;bendTry=null;if(!pendPts.length)pend=null}});
cv.addEventListener('pointermove',e=>{if(czPtr.has(e.pointerId))czPtr.set(e.pointerId,[e.clientX,e.clientY]);
 if(czPinch&&czPtr.size>=2){const [a,b]=[...czPtr.values()];czZoom(czPinch.k*(Math.hypot(a[0]-b[0],a[1]-b[1])||1)/czPinch.d/CZ.k,czPinch.at);return}
 if(czPan){const dx=e.clientX-czPan.x,dy=e.clientY-czPan.y;if(Math.abs(dx)+Math.abs(dy)>3)czPan.moved=true;if(czPan.moved){CZ.user=true;CZ.cx=czPan.cx-dx/czPan.s;CZ.cy=czPan.cy-dy/czPan.s;czApply()}}});
const czUp=e=>{czPtr.delete(e.pointerId);if(czPtr.size<2)czPinch=null;if(czPtr.size==0)czPan=null};
addEventListener('pointerup',czUp);addEventListener('pointercancel',czUp);   // on the window: a finger lifted outside the canvas must not stay counted (the next tap would look like a pinch)

// restore what this browser had
if(UI.codew)setCodeW(UI.codew);if(UI.dockh)setDockH(UI.dockh);setFont('code',fontNow('code'));setFont('dock',fontNow('dock'));
