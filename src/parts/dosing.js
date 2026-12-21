// ===== Parts group 7 (21 Dec 2026): dosing and motion. G928 peristaltic pump, 12 V linear actuator, HW 30A brushless ESC, A2212/13T 1000KV
// brushless motor, Sunrom 1289 digital AC dimmer.
// SCALE: one scale for width and height in each drawing: the ESC, the motor and the dimmer board at their real size (1 mm = 7.874 px); the pump at
// half size (3.94 px a mm); the actuator at a quarter (1.97 px a mm). Each part says its scale at its top.

// ================= G928 peristaltic pump =================
// ---------- G928 peristaltic pump, 12 V (the user's photo: the clear head with three rollers, four steel posts, the black mounting plate, the silver
// gear motor can, the label "Model No.: G928, U: 12V, Tube: 6.4mm*9.6mm", two white barbs). Head about 48 x 48 mm, 95 mm high: drawn at half size,
// with a small supply bottle on its inlet and a measuring cylinder on its outlet.
// CHECKED 21 Dec 2026 against the sellers' sheets for the G928 (no maker data sheet): 12 V DC brushed gear motor, three rollers (small pulsation),
//   500 ml/min, silicone tube 6.4 x 9.6 mm, self-priming, lift 5 m; peristaltic pumps run backwards when the motor's polarity is swapped.
//   Assumed: 300 rpm at 12 V (1.67 ml a turn), the flow in proportion to (V - 2) / 10 (none below 2 V), 0.25 A + 0.03 A a 100 ml/min at 12 V
//   (0.4 A), 1.5 A while it starts; it overheats above 15 V.
const PPG={ml:500/300,rpm:300};
const ppV=(p,st)=>{const v=loadV(p,st,'+','-','the pump needs about 0.4 A at 12 V');return v==null?0:v};
regSensor('g928',{name:'G928 peristaltic pump 12 V',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[300,480],
 attrs:{bottle:'500'},
 state:()=>({t:null,va:0,s:0,ang:0,vol:0,i:0,src:null}),
 amps:(p,st)=>['+','-',(st.va<0?-1:1)*(st.burnt?0:st.i)],
 tick(p,st,t){const v=ppV(p,st);if(st.t!=null&&t>st.t){const dt=t-st.t;st.va=v+(st.va-v)*Math.exp(-dt/0.02);const a=Math.abs(st.va),tgt=st.burnt||a<2?0:Math.sign(st.va)*Math.min(1.3,(a-2)/10);
   st.s=tgt+(st.s-tgt)*Math.exp(-dt/0.08);const left=sv(p,'bottle',500)-st.vol,q=st.s*PPG.rpm/60*PPG.ml*dt;
   const dq=q>0?Math.min(q,Math.max(0,left)):Math.max(q,-Math.max(0,st.vol));st.vol+=dq;st.ang+=st.s*PPG.rpm/60*2*Math.PI*dt;if(st.s>0&&left<=0)mwarn(p,st,'dry','the supply bottle is empty: the pump runs dry (a peristaltic pump does not mind for a while, but nothing is dosed).')}
  st.t=t;const a=Math.abs(st.va);st.i=st.burnt||a<0.2?0:(Math.abs(st.s)>0.02?(0.25+0.03*Math.abs(st.s)*500/100)*Math.min(1.3,a/12):0)+Math.max(0,a-12*Math.abs(st.s)-2)/8;
  if(!run||!M||!g6every(st,'chk',t,0.1))return;
  if(a>15)mwarn(p,st,'over',fmtV(a)+' V on a 12 V pump: its motor overheats.');if(M&&!st.burnt&&stress(st,'heat',a>15?a/12-1.25:0,t)>=40)partFail(p,st,'its motor burnt out after running at '+fmtV(a)+' V (a 12 V pump).')},
 moving:(p,st)=>Math.abs(st.s)>0.01,
 ins:p=>{const st=devOf(p);return numIn(p,'bottle','liquid in the supply bottle',0,2000,10,500,'ml')+`<span>A 12 V pump (about 0.4 A): + to a 12 V supply's +, - to an IRLZ44N MOSFET's drain (or use a motor driver to run it both ways: swapping + and - pumps backwards). 500 ml/min at 12 V; PWM on the MOSFET sets the flow; dose by time (1 ml takes 0.12 s at full speed). Dosed so far: ${st.vol.toFixed(1)} ml.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,G=mm6(1)/2,tt=devNow(),run1=run&&M&&Math.abs(st.s)>0.01,cx=0,cy=-G*85,hr=G*24,flow=st.s,B=Math.max(1,sv(p,'bottle',500));
  // half size, seen a little from above as in the photo: the silver motor can (27.6 mm across, the gearbox on top, the vents and the label), the black
  // mounting plate, the clear round head (axis upright) with the tube loop and the three rollers seen through it, the four steel posts, two white barbs
  const hy=-G*74,P4=[[-G*22,-G*57],[G*22,-G*57],[-G*17,-G*65],[G*17,-G*65]],post=([x,y],k)=>{const t=k?-G*94:-G*90,h=y-t;return `<rect x="${x-G*2.2}" y="${t}" width="${G*4.4}" height="${h}" fill="url(#a7metal${u})"${k?' opacity=".9"':''}/>`
    +[...Array(Math.floor(h/(G*3.2)))].map((_,i)=>`<path d="M${x-G*2.2} ${(t+G*4+i*G*3.2).toFixed(1)}h${G*4.4}" stroke="#7a8188" stroke-width=".7" opacity=".55"/>`).join('')
    +`<ellipse cx="${x}" cy="${t}" rx="${G*2.5}" ry="${G*1.1}" fill="#e9edf0" stroke="#8b9198" stroke-width=".7"/><ellipse cx="${x}" cy="${t}" rx="${G*1.1}" ry="${G*.5}" fill="#2a2c30"/>`};
  let s=a6defs(u)+`<defs><linearGradient id="ppc${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfe2ee" stop-opacity=".85"/><stop offset=".25" stop-color="#f4fafd" stop-opacity=".55"/><stop offset=".6" stop-color="#bcd3e2" stop-opacity=".4"/><stop offset=".85" stop-color="#f2f8fb" stop-opacity=".7"/><stop offset="1" stop-color="#a9c0cf" stop-opacity=".85"/></linearGradient></defs>`
   // the motor can and its gearbox
   +`<ellipse cx="0" cy="${-G*3}" rx="${G*13.8}" ry="${G*3.4}" fill="#8f969d"/><rect x="${-G*13.8}" y="${-G*30}" width="${G*27.6}" height="${G*27}" fill="url(#a7metal${u})"/>`
   +`<rect x="${-G*13.8}" y="${-G*55}" width="${G*27.6}" height="${G*25}" fill="url(#a7metal${u})" opacity=".92"/><rect x="${-G*13.8}" y="${-G*55}" width="${G*27.6}" height="${G*25}" fill="#8a9096" opacity=".22"/><path d="M${-G*13.8} ${-G*30}h${G*27.6}" stroke="#7a8188" stroke-width="1.2"/>`
   +[-11.5,-8].map(x=>`<path d="M${G*x} ${-G*24}v${G*14}" stroke="#4a4f55" stroke-width="${G*1.3}" stroke-linecap="round"/>`).join('')
   +`<path d="M${-G*5} ${-G*25}h${G*18.8}v${G*17}h${-G*18.8}z" fill="#fbfbf8" stroke="#d2d2cb" stroke-width=".8"/>`+[['Model No. : G928',-G*20.5],['U: 12V',-G*15.5],['Tube:6.4mm*9.6mm',-G*10.5]].map(([t,y])=>`<text x="${-G*4}" y="${y}" fill="#222" font-size="5.6" font-family="Arial, sans-serif">${t}</text>`).join('')
   // the plate (48 x 48 mm, seen from above: its top face foreshortened)
   +`<path d="M${-G*26} ${-G*55}L${G*26} ${-G*55}L${G*21} ${-G*68}L${-G*21} ${-G*68}Z" fill="#26282c"/><path d="M${-G*26} ${-G*55}L${G*26} ${-G*55}V${-G*51}H${-G*26}Z" fill="#0d0e10"/>`
   +[[-23,-57.5],[23,-57.5],[-19,-66],[19,-66]].map(([x,y])=>`<ellipse cx="${G*x}" cy="${G*y}" rx="${G*1.6}" ry="${G*.7}" fill="#0a0a0b"/>`).join('')
   +post(P4[2],1)+post(P4[3],1);
  // the moving parts: the head's back wall, the tube loop and the rollers inside it, the head's front, the front posts, the barbs; the cylinder filling
  s+='<!--~-->';const wt=st.vol>0||run1;
  s+=`<rect x="${-G*20}" y="${hy-G*12}" width="${G*40}" height="${G*24}" fill="url(#ppc${u})"/><ellipse cx="0" cy="${hy+G*12}" rx="${G*20}" ry="${G*6}" fill="#c9dbe6" opacity=".55"/>`
   +`<ellipse cx="0" cy="${hy}" rx="${G*15}" ry="${G*5}" fill="none" stroke="${wt?'#6cb8ee':'#e8f0f5'}" stroke-width="${G*5}" stroke-opacity=".75"/>`
   +[0,1,2].map(i=>{const a=st.ang+i*2*Math.PI/3;return {x:G*11*Math.cos(a),y:hy+G*3.4*Math.sin(a),d:Math.sin(a)}}).sort((a,b)=>a.d-b.d).map(r=>`<rect x="${(r.x-G*3.4).toFixed(1)}" y="${(r.y-G*7).toFixed(1)}" width="${G*6.8}" height="${G*14}" rx="${G*1.5}" fill="url(#a7metal${u})" opacity="${r.d<0?.45:.8}"/>`).join('')
   +`<rect x="${-G*2.2}" y="${hy-G*9}" width="${G*4.4}" height="${G*18}" fill="url(#a7metal${u})" opacity=".7"/>`
   +`<rect x="${-G*20}" y="${hy-G*12}" width="${G*40}" height="${G*24}" fill="url(#ppc${u})" opacity=".55"/><path d="M${-G*20} ${hy-G*12}V${hy+G*12}M${G*20} ${hy-G*12}V${hy+G*12}" stroke="#9fb6c6" stroke-width="1.2"/>`
   +`<path d="M${-G*20} ${hy-G*2}h${G*40}" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/><ellipse cx="0" cy="${hy-G*12}" rx="${G*20}" ry="${G*6}" fill="#e7f1f7" fill-opacity=".75" stroke="#9fb6c6" stroke-width="1.2"/><ellipse cx="0" cy="${hy-G*12}" rx="${G*11}" ry="${G*3.2}" fill="none" stroke="#b6cbd8" stroke-width="1.4"/><ellipse cx="0" cy="${hy-G*12}" rx="${G*3}" ry="${G*1.2}" fill="#9aaab5"/>`
   +post(P4[0])+post(P4[1])
   +[[-62,-71],[-70,-77]].map(([y0,y1],k)=>`<path d="M${G*16} ${G*y0}L${G*38} ${G*(y0+2)}" stroke="#f7f7f4" stroke-width="${G*7}" stroke-linecap="round"/><path d="M${G*16} ${G*y0}L${G*38} ${G*(y0+2)}" stroke="#d8dad5" stroke-width="${G*7}" stroke-linecap="round" stroke-dasharray="${G*3} ${G*4}" opacity=".6"/><path d="M${G*18} ${G*(y0-1.6)}L${G*37} ${G*(y0+.4)}" stroke="#fff" stroke-width="${G*1.4}" stroke-linecap="round" opacity=".9"/>`).join('');
  // the tubes: from the bottle to the lower barb, from the upper barb to the cylinder; dashes move with the flow
  const bx=190,cxl=320,inP=`M${G*40} ${-G*60}C${G*60} ${-G*58} ${bx+40} ${-G*90} ${bx+40} -110L${bx+40} -24`,outP=`M${G*40} ${-G*68}C${G*70} ${-G*76} ${cxl+25} ${-G*110} ${cxl+25} -170`;
  const wet=st.vol>0||run1,ph=(-st.ang*6)%40;
  s+=[inP,outP].map(d=>`<path d="${d}" fill="none" stroke="#dfe7ec" stroke-width="${G*9.6}" stroke-opacity=".75" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${wet?'#5fb0ea':'#eef3f6'}" stroke-width="${G*6.4}" stroke-linecap="round"/>`+(run1?`<path d="${d}" fill="none" stroke="#e9f7ff" stroke-width="${G*2.4}" stroke-dasharray="6 14" stroke-dashoffset="${(flow>0?ph:-ph).toFixed(1)}"/>`:'')).join('');
  // the bottle and its liquid; the measuring cylinder (0-250 ml) and its level; drops while dosing
  const left=clamp(1-st.vol/B,0,1),lv=clamp(st.vol/250,0,1);
  s+=`<rect x="${bx}" y="-150" width="84" height="146" rx="12" fill="#e6eef3" stroke="#8a9aa6" stroke-width="1.4" opacity=".85"/><rect x="${bx+22}" y="-166" width="40" height="18" rx="3" fill="#2b6fc2"/>`
   +`<rect x="${bx+2}" y="${(-6-140*left).toFixed(1)}" width="80" height="${(140*left).toFixed(1)}" rx="10" fill="#5fb0ea" opacity=".7"/>`+a6silk(bx+42,10,Math.round(Math.max(0,B-st.vol))+' ml',7,'middle','#3a4650')
   +`<rect x="${cxl}" y="-160" width="50" height="156" rx="4" fill="#eef4f8" stroke="#8a9aa6" stroke-width="1.4" opacity=".9"/><rect x="${cxl+2}" y="${(-6-150*lv).toFixed(1)}" width="46" height="${(150*lv).toFixed(1)}" fill="#5fb0ea" opacity=".75"/>`
   +[0,1,2,3,4,5].map(i=>`<path d="M${cxl+36} ${-6-i*30}h14" stroke="#5a6874" stroke-width=".8"/><text x="${cxl+33}" y="${-3-i*30}" fill="#40505c" font-size="5.5" text-anchor="end" font-family="Arial, sans-serif">${i*50}</text>`).join('')
   +(run1&&flow>0?`<circle cx="${cxl+25}" cy="${(-160+((tt*4)%1)*(150*(1-lv))).toFixed(1)}" r="3.4" fill="#5fb0ea"/>`:'');
  // the motor's wires to the pins
  s+=a6wire(`M${-G*6} ${-G*2}C${-G*6} 10 0 -20 0 -8`,'#d72d2d',2.6)+a6wire(`M${G*6} ${-G*2}C${G*6} 10 20 -20 20 -8`,'#1d1d1f',2.6)
   +[['+',0],['-',20]].map(([n,x])=>`<rect x="${x-3}" y="-10" width="6" height="8" fill="url(#a6tin${u})"/>`+upright(p,x,10,svTag(x,10,n,'middle'))).join('');
  if(run&&M)s+=svState(p,60,-G*112,st.vol.toFixed(1)+' ml dosed'+(run1?' · '+Math.round(Math.abs(st.s)*500)+' ml/min':''));
  return s},
 box:[-80,-420,480,440],pins:{'+':[0,0],'-':[20,0]},cat:'G928 peristaltic dosing pump 12 V (500 ml/min)',wk:'board-g928'});

// ================= linear actuator =================
// ---------- 12 V linear actuator (the user's photo: the aluminium tube, the motor beside it, the gearbox with the rear mounting eye, the rod with
// its front eye, two wires). Stroke 100 mm, 210 mm long when closed: drawn at a quarter of its size, lying down (the rod goes out to the right).
// CHECKED 21 Dec 2026 against the sellers' sheets for the common 12 V 1500 N actuators (no maker data sheet): 12 V DC, push / pull up to 1500 N,
//   about 10 mm/s without a load, up to 3 A at full load, built-in limit switches at both ends, the direction set by the polarity (two wires).
//   Assumed: red + / black - extends it; the speed in proportion to the voltage and 40 % lower at full load; current 0.6 A without a load + 2.4 A at
//   1500 N; above 1800 N it stalls (warned); closed length = stroke + 110 mm.
const LACT={v0:10,stroke:100,fmax:1500};
regSensor('lact12',{name:'Linear actuator 12 V',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[300,500],
 attrs:{stroke:'100',force:'200'},
 state:()=>({t:null,va:0,x:0,v:0,i:0,lim:0}),
 amps:(p,st)=>['+','-',(st.va<0?-1:1)*(st.burnt?0:st.i)],
 tick(p,st,t){const v0=loadV(p,st,'+','-','the actuator needs up to 3 A'),vin=v0==null?0:v0,L=+((p.attrs||{}).stroke)||100,F=Math.max(0,sv(p,'force',200));
  if(st.t!=null&&t>st.t){const dt=t-st.t;st.va=vin+(st.va-vin)*Math.exp(-dt/0.02);
   const stall=F>LACT.fmax*1.2,dir=Math.sign(st.va),blocked=(dir>0&&st.x>=L)||(dir<0&&st.x<=0),sp=stall||blocked||Math.abs(st.va)<1?0:dir*LACT.v0*Math.abs(st.va)/12*(1-0.4*Math.min(1,F/LACT.fmax));
   st.v=sp;st.x=clamp(st.x+sp*dt,0,L);st.lim=st.x>=L?1:st.x<=0?-1:0}
  st.t=t;const a=Math.abs(st.va),dir=Math.sign(st.va),atEnd=(dir>0&&st.x>=L)||(dir<0&&st.x<=0);
  st.i=st.burnt||a<0.5||atEnd?0:(0.6+2.4*Math.min(1.2,F/LACT.fmax))*Math.min(1.3,a/12);
  if(!run||!M||!g6every(st,'chk',t,0.1))return;
  if(F>LACT.fmax*1.2&&a>1)mwarn(p,st,'stall','the load ('+F+' N) is above what it can move (1500 N): it stalls and draws its full current. Lighten the load.');
  if(a>15)mwarn(p,st,'over',fmtV(a)+' V on a 12 V actuator: it runs too fast and overheats.')},
 moving:(p,st)=>Math.abs(st.v)>0.01,
 ins:p=>{const st=devOf(p);return `<span>stroke</span>${svSel(p,'stroke',[['50','50 mm'],['100','100 mm'],['150','150 mm'],['200','200 mm']],'100')}`+numIn(p,'force','load on the rod',0,2000,10,200,'N')
  +`<span>Two wires: + (red) and - (black). + positive extends it, swapped it pulls back: use an H-bridge (BTS7960) or two relays, from a 12 V supply that gives 3 A. It stops by itself at both ends (built-in limit switches). About 10 mm/s: time the moves. Now ${st.x.toFixed(1)} mm out${st.lim?' (at its '+(st.lim>0?'outer':'inner')+' end)':''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,G=mm6(1)/4,L=+((p.attrs||{}).stroke)||100,x=st.x,len=L+110;
  // quarter size, standing up as in the photo: the aluminium gearbox at the bottom with the rear eye under it, the tall outer tube with its black end
  // cap, the motor beside the tube, the steel rod coming out of the top with its front eye, the cable from the gearbox to the pins
  const tx=-40,yb=-50,gt=yb-G*40,yt=yb+G*6-G*len+G*25,mx=tx+G*35;
  let s=a6defs(u)
   +`<ellipse cx="${tx+G*18}" cy="${yb+G*3}" rx="${G*44}" ry="${G*5}" fill="#000" opacity=".12"/>`
   // the rear eye and the gearbox
   +`<rect x="${tx-G*8}" y="${yb-G*4}" width="${G*16}" height="${G*14}" rx="${G*3}" fill="url(#a7metal${u})" stroke="#7d848b" stroke-width=".8"/><circle cx="${tx}" cy="${yb+G*4}" r="${G*3.2}" fill="#2a2c30"/><circle cx="${tx}" cy="${yb+G*4}" r="${G*1.6}" fill="#55595f"/>`
   +`<rect x="${tx-G*17}" y="${gt}" width="${G*72}" height="${G*40}" rx="${G*4}" fill="url(#a7metal${u})" stroke="#7d848b" stroke-width=".9"/><path d="M${tx-G*17} ${gt+G*9}h${G*72}" stroke="#9aa1a8" stroke-width="1"/><path d="M${tx-G*15} ${gt+G*38}h${G*68}" stroke="#7d848b" stroke-width="1"/>`
   // the motor beside the tube
   +`<rect x="${mx-G*17}" y="${gt-G*72}" width="${G*34}" height="${G*72}" fill="url(#a7metal${u})" stroke="#7d848b" stroke-width=".8"/><rect x="${mx-G*17}" y="${gt-G*72}" width="${G*34}" height="${G*8}" fill="url(#a7rod${u})" opacity=".55"/><ellipse cx="${mx}" cy="${gt-G*72}" rx="${G*17}" ry="${G*3.4}" fill="#c9ced3" stroke="#7d848b" stroke-width=".8"/>`
   +`<path d="M${mx-G*17} ${gt-G*14}h${G*34}" stroke="#a03a3a" stroke-width="1.4"/>`
   // the outer tube and its cap
   +`<rect x="${tx-G*14}" y="${yt}" width="${G*28}" height="${gt-yt}" fill="url(#a7metal${u})" stroke="#7d848b" stroke-width=".8"/><rect x="${tx-G*14}" y="${yt}" width="${G*28}" height="${G*9}" fill="url(#a7rod${u})"/><ellipse cx="${tx}" cy="${yt}" rx="${G*14}" ry="${G*2.6}" fill="#2a2c30"/>`
   +`<text x="${tx}" y="${(yt+gt)/2}" fill="#5a6168" font-size="6" text-anchor="middle" font-family="Arial, sans-serif" transform="rotate(-90 ${tx} ${(yt+gt)/2})">12V DC · 1500N · ${L}mm</text>`;
  // the rod (moves) and its front eye
  const top=yt-G*(x+15);
  s+='<!--~-->'+`<rect x="${tx-G*6}" y="${top}" width="${G*12}" height="${yt-top+2}" fill="url(#a6tinh${u})" stroke="#80878e" stroke-width=".8"/><ellipse cx="${tx}" cy="${yt}" rx="${G*8}" ry="${G*1.8}" fill="#111"/>`
   +`<rect x="${tx-G*7}" y="${top-G*14}" width="${G*14}" height="${G*16}" rx="${G*2}" fill="url(#a7metal${u})" stroke="#80878e" stroke-width=".8"/><circle cx="${tx}" cy="${top-G*7}" r="${G*2.8}" fill="#2a2c30"/>`
   +(run&&M?svState(p,tx+G*60,gt-G*110,x.toFixed(1)+' mm'+(st.v>0.01?' ▲':st.v<-0.01?' ▼':'')+(st.i?' · '+st.i.toFixed(2)+' A':'')):'');
  // the cable out of the gearbox, a loop, the two wires to the pins
  s+=`<path d="M${tx+G*55} ${gt+G*24}C${tx+G*75} ${gt+G*24} ${tx+G*82} ${yb+G*10} ${tx+G*66} ${yb+G*12}C${tx+G*50} ${yb+G*14} ${tx+G*52} ${yb-G*4} ${tx+G*66} ${yb-G*2}C${tx+G*76} ${yb} ${tx+G*60} ${-14} ${10} -16" fill="none" stroke="#111214" stroke-width="4.5" stroke-linecap="round"/>`
   +a6wire(`M10 -16C4 -16 0 -14 0 -8`,'#d72d2d',2.6)+a6wire(`M10 -16C16 -16 20 -14 20 -8`,'#1d1d1f',2.6)
   +[['+',0],['-',20]].map(([n,x])=>`<rect x="${x-3}" y="-10" width="6" height="8" fill="url(#a6tin${u})"/>`+upright(p,x,10,svTag(x,10,n,'middle'))).join('');
  return s},
 box:[-90,-720,220,730],pins:{'+':[0,0],'-':[20,0]},cat:'Linear actuator 12 V, 100 mm, 1500 N',wk:'board-linear-actuator'});

// ================= brushless ESC and motor =================
// ---------- HW 30A brushless ESC (the user's photos: the yellow shrink-wrapped body "HW 30A", the red / black battery leads to a T plug, the servo
// lead (white signal, red 5 V, black GND), three blue motor wires with gold bullets). 45 x 24 x 9 mm, drawn 1:1 (the wires shortened).
// CHECKED 21 Dec 2026 against the HW30A / Hobbywing-style user manuals (30 A brushless ESC): 30 A continuous, 40 A for 10 s; 2-3 LiPo cells
//   (5.6-12.6 V); linear BEC 5 V / 2 A on the servo lead's red wire; throttle signal 50-490 Hz, 1-2 ms pulses; start: with the throttle at the
//   bottom it plays the power-up tune, beeps once for each cell, then a long beep = armed; with the throttle at the top at power-up it enters
//   throttle-range calibration (two beeps: the top is stored; move to the bottom within 2 s: beeps for the cells, a long beep = the bottom stored);
//   no signal: a warning beep and the motor does not start; swapping any two motor wires reverses the motor.
//   Assumed: the stored range is 1.000-2.000 ms until calibrated; it arms when the throttle is below 5 % of the range; the motor stops when the signal
//   is lost for 0.25 s and needs the throttle at the bottom again; below 3.0 V a cell the power is halved (soft cut-off); the beeps are shown, not
//   played.
const ESC={lo:1e-3,hi:2e-3};
const escBat=p=>g6sup(p,'BAT+','BAT-');
function escBeep(st,s){st.beep={s,t:simNow()};ver++}
regSensor('esc30a',{name:'HW 30A brushless ESC',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[380,420],vhigh:5,
 attrs:{},
 state:()=>({on:false,t0:null,ph:'off',rise:null,pw:null,last:null,lo:ESC.lo,hi:ESC.hi,thr:0,cells:0,beep:null,cal:null,lv:null,duty:0,lost:false}),
 derived:1,rail:(p,pin)=>{if(pin!=='5V'||devOf(p).burnt)return 0;const v=supV(p,'BAT+','BAT-',true);return v>=5.6&&v<=17?5:0},railNeg:()=>'GND',
 links:()=>[['BAT-','GND']],
 tick(p,st,t){const v=escBat(p);if(v>17)partFail(p,st,fmtV(v)+' V on the battery leads: it is a 2-3 cell (12.6 V) ESC; its FETs are destroyed.');
  const on=v>=5.6&&!st.burnt;if(!on){if(st.on){st.on=false;st.ph='off';st.duty=0;ver++}return}
  if(!st.on){st.on=true;st.t0=t;st.ph='tune';st.cells=v>8.7?3:2;st.cal=null;escBeep(st,'♪ 1 2 3')}
  // the throttle pulse: its width from the rising and falling edges
  const l=g6lv(p.id+':SIG');if(l!==st.lv){if(l===1)st.rise=t;else if(l===0&&st.rise!=null){const w=t-st.rise;if(w>0.5e-3&&w<2.6e-3){st.pw=w;st.last=t}}st.lv=l}
  const sig=st.last!=null&&t-st.last<0.25,f=sig?clamp((st.pw-st.lo)/(st.hi-st.lo),0,1):0;st.thr=f;
  const age=t-st.t0;
  if(st.ph==='tune'&&age>0.6){if(!sig){st.ph='nosig';escBeep(st,'beep (no signal)')}else if(st.pw>1.8e-3){st.ph='cal';st.cal={top:st.pw,t};escBeep(st,'beep-beep (top stored)')}else if(f<0.05){st.ph='cells';st.tc=t;escBeep(st,'beep x '+st.cells)}else{st.ph='wait';escBeep(st,'beep (throttle not at the bottom)')}}
  else if(st.ph==='nosig'||st.ph==='wait'){if(sig&&f<0.05){st.ph='cells';st.tc=t;escBeep(st,'beep x '+st.cells)}else if(st.ph==='nosig'&&sig&&st.pw>1.8e-3){st.ph='cal';st.cal={top:st.pw,t};escBeep(st,'beep-beep (top stored)')}}
  else if(st.ph==='cal'){if(sig&&st.pw<1.3e-3){st.hi=st.cal.top;st.lo=st.pw;st.ph='cells';st.tc=t;escBeep(st,'beep x '+st.cells+' (range '+Math.round(st.lo*1e6)+'-'+Math.round(st.hi*1e6)+' µs)')}}
  else if(st.ph==='cells'&&t-st.tc>0.4+0.25*st.cells){st.ph='armed';escBeep(st,'beeeep (armed)')}
  else if(st.ph==='armed'){if(!sig){st.ph='lost';st.lost=true;mwarn(p,st,'lost','the throttle signal stopped while armed: the motor is stopped (fail-safe). Keep sending pulses every 20 ms (50 Hz) or faster.')}}
  else if(st.ph==='lost'){if(sig&&f<0.05){st.ph='armed';escBeep(st,'beep (armed again)')}}
  const want=st.ph==='armed'?(f<0.03?0:f):0,cut=v<3.0*st.cells?0.5:1;if(Math.abs(want*cut-st.duty)>1e-4){st.duty=want*cut;ver++}
  if(!run||!M||!g6every(st,'chk',t,0.2))return;
  if(v<3.0*st.cells)mwarn(p,st,'lvc','the battery is at '+fmtV(v)+' V, below 3.0 V a cell for '+st.cells+' cells: the ESC halves the power (low-voltage cut-off).');
  const m=parts.find(q=>q.type=='a2212'&&['A','B','C'].some(k=>netf()(q.id+':'+k)===netf()(p.id+':A')));if(m&&devOf(m).i>30)mwarn(p,st,'amp','the motor draws '+devOf(m).i.toFixed(1)+' A, above the ESC\'s 30 A.')},
 drive:(p,st,pin)=>pin==='5V'&&escBat(p)>=5.6&&!st.burnt?1:pin==='GND'?0:null,
 amps:(p,st)=>{const m=parts.find(q=>q.type=='a2212'&&devOf(q).esc===p.id);return ['BAT+','BAT-',m?devOf(m).ib||0:0.05]},
 moving:(p,st)=>st.on,
 ins:p=>{const st=devOf(p);return `<span>Battery leads: BAT+ / BAT- to a 2-3 cell LiPo (7.4 or 11.1 V; a bench supply here). Servo lead: SIG to a timer's PWM pin (50 Hz, 1-2 ms pulses), GND to the board's GND; its red 5V wire is the ESC's 5 V output (BEC), leave it free or use it to power the board. Motor wires A B C to the motor (swap two to reverse it). Arming: start with 1.0 ms pulses (throttle at the bottom) and wait for the long beep. Now: ${({off:'no battery',tune:'power-up tune',nosig:'waiting for a signal',wait:'waiting for the throttle at the bottom',cal:'calibrating: move to the bottom',cells:'counting cells',armed:'armed',lost:'signal lost'})[st.ph]}${st.pw?', pulse '+Math.round(st.pw*1e6)+' µs = '+Math.round(st.thr*100)+' %':''}${st.beep?'; last sound: '+st.beep.s:''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(45),H=mm6(24),x0=60,y0=-250,tt=devNow();
  let s=a6defs(u)
   // battery leads to the T plug (left), the servo lead (down), the motor wires with bullets (right), the yellow body
   +a6wire(`M${x0+6} ${y0+H*0.3}C${x0-40} ${y0+H*0.3} 0 ${y0+10} -20 ${y0+10}`,'#d72d2d',5)+a6wire(`M${x0+6} ${y0+H*0.6}C${x0-40} ${y0+H*0.6} 0 ${y0+50} -20 ${y0+50}`,'#1d1d1f',5)
   +`<rect x="-62" y="${y0-4}" width="44" height="72" rx="6" fill="#c3271f" stroke="#7a1410"/><rect x="-70" y="${y0+4}" width="10" height="16" fill="url(#a6au${u})"/><rect x="-70" y="${y0+40}" width="16" height="10" fill="url(#a6au${u})"/>`
   +a6silk(-40,y0+80,'T plug',6,'middle','#40454c')
   // the servo lead leaves the same end as the battery leads (as in the photo), then down to its 3-pin plug
   +['#f2f2ee','#d72d2d','#1d1d1f'].map((c,i)=>a6wire(`M${x0+8} ${y0+H*0.72+i*4}C${x0-36} ${y0+H*0.8+i*4} ${70+i*20} ${-96+i*6} ${100+i*20} -18`,c,2.4)).join('')
   +`<rect x="88" y="-26" width="64" height="20" rx="2" fill="url(#a6blk${u})"/>`+['SIG','5V','GND'].map((n,i)=>`<rect x="${100+i*20-3}" y="-10" width="6" height="8" fill="url(#a6tin${u})"/>`+upright(p,100+i*20,10,svTag(100+i*20,10,n,'middle'))).join('')
   +[0,1,2].map(i=>a6wire(`M${x0+W-6} ${y0+H*(0.3+i*0.2)}C${x0+W+30} ${y0+H*(0.3+i*0.2)} ${x0+W+20} ${y0+10+i*30} ${x0+W+50} ${y0+10+i*30}`,'#2f6fd6',4.4)).join('')
   +[0,1,2].map(i=>`<rect x="${x0+W+48}" y="${y0+4+i*30}" width="26" height="12" rx="3" fill="url(#a6blk${u})"/><rect x="${x0+W+72}" y="${y0+5+i*30}" width="14" height="10" rx="2" fill="url(#a6au${u})"/>`).join('')
   // the yellow heat-shrink body: rounded, pinched where the wires go in at both ends, shaded top to bottom, a few creases
   +`<defs><linearGradient id="escy${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset=".25" stop-color="#ffd92a"/><stop offset=".75" stop-color="#e8b80c"/><stop offset="1" stop-color="#b88a06"/></linearGradient></defs>`
   +`<path d="M${x0+14} ${y0+8}Q${x0} ${y0+H/2} ${x0+14} ${y0+H-8}L${x0+30} ${y0+H}H${x0+W-30}L${x0+W-14} ${y0+H-8}Q${x0+W} ${y0+H/2} ${x0+W-14} ${y0+8}L${x0+W-30} ${y0}H${x0+30}Z" fill="#000" opacity=".16" transform="translate(5 8)"/>`
   +`<path d="M${x0+14} ${y0+8}Q${x0} ${y0+H/2} ${x0+14} ${y0+H-8}L${x0+30} ${y0+H}H${x0+W-30}L${x0+W-14} ${y0+H-8}Q${x0+W} ${y0+H/2} ${x0+W-14} ${y0+8}L${x0+W-30} ${y0}H${x0+30}Z" fill="url(#escy${u})" stroke="#b08a0a" stroke-width="1.2"/>`
   +`<path d="M${x0+34} ${y0+10}h${W-68}" stroke="#fffbd6" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M${x0+40} ${y0+H*0.4}q20 -8 40 -6M${x0+W-90} ${y0+H*0.72}q24 6 50 2M${x0+70} ${y0+H*0.8}q16 -4 30 0M${x0+W-70} ${y0+H*0.3}q14 -6 28 -4" fill="none" stroke="#b8900a" stroke-width="1.6" opacity=".55"/>`
   +`<circle cx="${x0+W*0.55}" cy="${y0+H*0.5}" r="26" fill="#f5f5f0" stroke="#d4d4cc"/><text x="${x0+W*0.55}" y="${y0+H*0.5-3}" fill="#222" font-size="11" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">HW</text><text x="${x0+W*0.55}" y="${y0+H*0.5+10}" fill="#222" font-size="11" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">30A</text>`;
  s+='<!--~-->';if(st.beep&&tt-st.beep.t<1.6&&run&&M)s+=`<g><rect x="${x0+20}" y="${y0-34}" width="${Math.min(260,30+st.beep.s.length*5.2)}" height="22" rx="10" fill="#fff8d6" stroke="#c99f10"/><text x="${x0+30}" y="${y0-19}" fill="#4a3a06" font-size="9" font-family="Arial, sans-serif">♪ ${st.beep.s}</text></g>`;
  if(run&&M&&st.on)s+=svState(p,x0+W/2,y0+H+20,st.ph==='armed'?'armed · '+Math.round(st.duty*100)+' %':({tune:'starting',nosig:'no signal',wait:'throttle not low',cal:'calibrating',cells:'arming',lost:'signal lost'})[st.ph]||'');
  return s},
 box:[-80,-300,600,320],pins:{'BAT+':[-66,-238],'BAT-':[-62,-205],SIG:[100,0],'5V':[120,0],GND:[140,0],A:[+(60+mm6(45)+84).toFixed(1),-240],B:[+(60+mm6(45)+84).toFixed(1),-210],C:[+(60+mm6(45)+84).toFixed(1),-180]},cat:'HW 30A brushless ESC (2-3S, 5 V BEC)',wk:'board-esc30a'});

// ---------- A2212/13T 1000KV brushless outrunner (the user's photo: the orange bell and base, the silver can with the label "A2212/13T 1000KV", the
// prop adapter on the shaft, yellow / red / black wires). 27.5 mm across, 30 mm high (body), drawn 1:1 from the side; the 1045 propeller (254 mm)
// is drawn cut short.
// CHECKED 21 Dec 2026 against the A2212/13T 1000KV sellers' sheets (several agree): KV 1000 rpm a volt, 2-3 LiPo cells, 12 A for 60 s at most,
//   no-load current 0.5 A at 10 V, about 0.09 ohm, 47-50 g, 3.17 mm shaft; with a 1045 propeller on 3 cells about 10 A and 800-900 g of thrust.
//   Assumed: the propeller's torque and thrust go with the square of the speed, set so that 11.1 V at full throttle gives 10 A, 10200 rpm and 860 g;
//   the speed follows with a 0.15 s time constant (with the propeller; 0.05 s without); above 15 A it overheats.
const BL={kv:1000,r:0.09,i0:0.5,cq:8.72e-10,ct:8.26e-9};
function blFind(p){const f=netf(),k=['A','B','C'].map(n=>f(p.id+':'+n));for(const q of parts)if(q.type=='esc30a'){const e=['A','B','C'].map(n=>f(q.id+':'+n));if(k.every(x=>e.includes(x))){const perm=k.map(x=>e.indexOf(x)),inv=(perm[0]>perm[1])+(perm[0]>perm[2])+(perm[1]>perm[2]);return {q,dir:inv%2?-1:1}}}return null}
regSensor('a2212',{name:'A2212 1000KV brushless motor',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[600,420],
 attrs:{prop:'1045'},
 state:()=>({t:null,rpm:0,ang:0,i:0,ib:0,thrust:0,esc:null}),
 tick(p,st,t){const e=blFind(p);st.esc=e?e.q.id:null;const prop=(p.attrs||{}).prop!=='none';
  let tgt=0,I=0;if(e&&!st.burnt){const es=devOf(e.q),veff=escBat(e.q)*es.duty;if(es.duty>0.001){const kt=9.549/BL.kv,a=prop?BL.cq:1e-14,b=kt/(BL.kv*BL.r),c=kt*(veff/BL.r-BL.i0);tgt=c>0?(-b+Math.sqrt(b*b+4*a*c))/(2*a):0;I=Math.max(BL.i0,(veff-tgt/BL.kv)/BL.r)}tgt*=e.dir}
  if(st.t!=null&&t>st.t){const dt=t-st.t,tau=prop?0.15:0.05;st.rpm=tgt+(st.rpm-tgt)*Math.exp(-dt/tau);st.ang+=st.rpm/60*2*Math.PI*dt}st.t=t;
  st.i=Math.abs(tgt)>1?I:0;const es=e?devOf(e.q):null;st.ib=es?st.i*es.duty+0.05:0;st.thrust=prop?BL.ct*st.rpm*st.rpm:0;
  if(!run||!M||!g6every(st,'chk',t,0.2))return;
  if(!e&&parts.some(q=>q.type=='esc30a'))mwarn(p,st,'wires','its three wires are not all on the ESC\'s A, B and C: a brushless motor only turns from an ESC (any order; swapping two reverses it).');
  if(M&&!st.burnt&&stress(st,'heat',st.i>15?st.i/12-1:st.i>12?0.05:0,t)>=30)partFail(p,st,'its windings burnt after drawing '+st.i.toFixed(1)+' A (12 A for 60 s at most): use a smaller propeller or less throttle.');
  if(st.i>12)mwarn(p,st,'amp','it draws '+st.i.toFixed(1)+' A: the A2212/13T takes 12 A for 60 s at most.')},
 moving:(p,st)=>Math.abs(st.rpm)>5,
 ins:p=>{const st=devOf(p);return `<span>propeller</span>${svSel(p,'prop',[['1045','10 x 4.5 in (1045)'],['none','none (bare motor)']],'1045')}<span>Its three wires (A, B, C) go to the ESC's three motor wires, in any order (swap two to reverse it). 1000 rpm a volt: on 11.1 V a bare motor reaches about 11 000 rpm; with the 1045 propeller about 10 200 rpm, 10 A and 860 g of thrust at full throttle. Now ${Math.round(Math.abs(st.rpm))} rpm${st.rpm<0?' (reversed)':''}, ${st.i.toFixed(1)} A${st.thrust?', '+Math.round(st.thrust*1000)+' g thrust':''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,R=mm6(13.75),Hb=mm6(30),cx=0,yb=-60,tt=devNow(),prop=(p.attrs||{}).prop!=='none';
  // side view 1:1 as in the photo: the orange mount at the bottom, the silver can with its label, the orange bell top with its windows (turning), the
  // collet and the threaded shaft, the propeller (if fitted), the silver bullet nut; the yellow, red and black wires out of the side to A B C
  const m=mm6;
  let s=a6defs(u)+`<defs><linearGradient id="blo${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a8460f"/><stop offset=".3" stop-color="#ff9e45"/><stop offset=".55" stop-color="#f38426"/><stop offset="1" stop-color="#9c400c"/></linearGradient></defs>`
   +['#f0c419','#d72d2d','#1d1d1f'].map((c,i)=>a6wire(`M${-R+6} ${yb-m(8)+i*7}C${-R-60} ${yb-m(8)+i*7} ${i*20} -46 ${i*20} -8`,c,3.4)).join('')
   +['A','B','C'].map((n,i)=>`<rect x="${i*20-3}" y="-10" width="6" height="8" fill="url(#a6au${u})"/>`+upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('')
   +`<ellipse cx="0" cy="${yb}" rx="${R+3}" ry="5" fill="#7a3209"/><rect x="${-R-3}" y="${yb-m(3.5)}" width="${2*R+6}" height="${m(3.5)}" fill="url(#blo${u})"/>`
   +`<rect x="${-R}" y="${yb-m(16.5)}" width="${2*R}" height="${m(13)}" fill="url(#a7metal${u})"/>`
   +`<rect x="${-R+16}" y="${yb-m(14.8)}" width="${2*R-32}" height="${m(9.6)}" fill="#fbfbf6" stroke="#d8d8cf" stroke-width=".8"/><text x="0" y="${yb-m(10.4)}" fill="#1b1b1b" font-size="17" text-anchor="middle" font-family="'Times New Roman', Georgia, serif">A2212/13T</text><text x="0" y="${yb-m(6.4)}" fill="#1b1b1b" font-size="15" text-anchor="middle" font-family="'Times New Roman', Georgia, serif">1000KV</text>`;
  // the turning parts
  s+='<!--~-->';const sp=Math.abs(st.rpm),ph=st.ang%(Math.PI*2),top=yb-m(30.5);
  s+=`<rect x="${-R}" y="${yb-m(28)}" width="${2*R}" height="${m(11.5)}" fill="url(#blo${u})"/><path d="M${-R} ${yb-m(28)}Q${-R} ${top} ${-R*0.8} ${top}H${R*0.8}Q${R} ${top} ${R} ${yb-m(28)}Z" fill="url(#blo${u})"/><path d="M${-R} ${yb-m(16.5)}h${2*R}" stroke="#6a2a06" stroke-width="1.2"/>`
   +[0,1,2,3,4,5].map(i=>{const a=ph+i*Math.PI/3,c=Math.cos(a),x=Math.sin(a)*R*0.86,w=Math.max(1,26*c);return c>0.05?`<rect x="${(x-w/2).toFixed(1)}" y="${yb-m(26)}" width="${w.toFixed(1)}" height="${m(6.5)}" rx="${Math.min(6,w/2).toFixed(1)}" fill="#2a1206" opacity=".9"/>`:''}).join('')
   +`<rect x="${-m(4)}" y="${top-m(4.5)}" width="${m(8)}" height="${m(4.5)}" fill="url(#a7metal${u})"/><rect x="${-m(2.4)}" y="${top-m(10)}" width="${m(4.8)}" height="${m(5.5)}" fill="url(#a7metal${u})"/>`
   +[...Array(6)].map((_,i)=>`<path d="M${-m(2.4)} ${(top-m(5)-i*m(0.9)).toFixed(1)}h${m(4.8)}" stroke="#7a8188" stroke-width="1"/>`).join('');
  const ny=top-m(10);
  if(prop){const py=ny+m(1.5);if(sp>300)s+=`<ellipse cx="0" cy="${py}" rx="150" ry="8" fill="#1d1f22" opacity="${clamp(0.12+sp/40000,0.12,0.35).toFixed(2)}"/><ellipse cx="0" cy="${py}" rx="150" ry="8" fill="none" stroke="#1d1f22" stroke-opacity=".3"/>`;
   else{const k=Math.cos(ph);s+=`<path d="M0 ${py-4}L${(150*k).toFixed(1)} ${py-2}L${(150*k).toFixed(1)} ${py+2}L0 ${py+4}L${(-150*k).toFixed(1)} ${py+2}L${(-150*k).toFixed(1)} ${py-2}Z" fill="#1d1f22"/>`}
   s+=`<rect x="-16" y="${py-6}" width="32" height="12" rx="3" fill="#1d1f22"/>`;
   if(sp>300&&run&&M)for(let i=0;i<4;i++){const a=((tt*3)+i/4)%1;s+=`<path d="M${-110+i*70} ${py+20+a*60}v18" stroke="#9fd6ff" stroke-width="2" opacity="${(1-a).toFixed(2)}" stroke-linecap="round"/>`}}
  // the bullet nut: a short round body and the long rounded point, a cross hole for the tool
  s+=`<rect x="${-m(5.5)}" y="${ny-m(8)}" width="${m(11)}" height="${m(8)}" fill="url(#a7metal${u})"/><path d="M${-m(5.5)} ${ny-m(8)}C${-m(5.5)} ${ny-m(16)} ${-m(2)} ${ny-m(21)} 0 ${ny-m(22)}C${m(2)} ${ny-m(21)} ${m(5.5)} ${ny-m(16)} ${m(5.5)} ${ny-m(8)}Z" fill="url(#a7metal${u})"/>`
   +`<path d="M${-m(5.5)} ${ny-m(8)}h${m(11)}" stroke="#8b9198" stroke-width="1"/><ellipse cx="${-m(1)}" cy="${ny-m(12)}" rx="${m(1.6)}" ry="${m(1.6)}" fill="#2a2c30"/>`;
  if(run&&M&&sp>5)s+=svState(p,0,ny-m(26),Math.round(sp)+' rpm'+(st.rpm<0?' ↺':' ↻')+(st.thrust?' · '+Math.round(st.thrust*1000)+' g':''));
  return s},
 box:[-160,-520,320,540],pins:{A:[0,0],B:[20,0],C:[40,0]},cat:'A2212/13T 1000KV brushless motor (with 1045 propeller)',wk:'board-a2212'});

// ================= Sunrom 1289 AC dimmer =================
// ---------- Sunrom 1289 "Dimmer module, digital control, 256 steps" (the user's photo: the green board "AC DIMMER SUNROM.COM 1289", the triac in TO-220
// (Q1), MOC3021 (U2), PC817 (U3), the controller in SO-28 (U1), the AC-OUT and AC-IN headers, CN1 with D7-D0, RX-I, GND, +5V, the ISP header).
// 47 x 26.5 mm, drawn 1:1, with its mains lead and a lamp on AC-OUT.
// CHECKED 21 Dec 2026 against Sunrom's product page and comparison page: AC phase-angle control with a triac, 256 levels from off (0 %) to fully on;
//   80-250 V AC, 50 / 60 Hz (detected by itself); resistive loads up to 1000 W (bulbs) or light inductive ones up to 100 W (fans; not motors,
//   halogen, transformers); control side isolated by optocouplers, 5 V; parallel input D0-D7 with internal pull-ups and inverted (open = FFh = off,
//   all low = 00h = full); serial input RX-I: one byte, 00h = off, FFh = full, 9600 baud; when any parallel pin is held low the serial input is
//   ignored (leave D0-D7 open for serial).
//   Assumed: the level sets the firing delay in a straight line (level 255 = fired at the zero crossing, 1 = just before the next one); the lamp's
//   power follows the RMS voltage squared; the board answers nothing on the serial line.
const acdV=p=>g6sup(p,'5V','GND');
function acdLevel(p,st){let raw=0,any=false;for(let i=0;i<8;i++){const l=g6lv(p.id+':D'+i);if(l===0)any=true;if(l!==0)raw|=1<<i}return any?{lv:255-raw,par:true}:{lv:st.ser,par:false}}
const acdRms=lv=>{if(lv<=0)return 0;const a=Math.PI*(1-lv/255);return Math.sqrt(Math.max(0,1-a/Math.PI+Math.sin(2*a)/(2*Math.PI)))};
regSensor('acdim',{name:'AC dimmer module (Sunrom 1289)',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[360,320],serPin:'RXI',
 attrs:{volts:'230',hz:'50',load:'lamp100'},
 state:()=>({ser:0,lv:0,par:false,n:0}),
 serOn:p=>acdV(p)>=4.5,serBaud:()=>9600,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad)return;st.n++;const L=acdLevel(p,st);if(L.par){mwarn(p,st,'par','a byte came on RX-I while a parallel pin (D0-D7) is held low: the board ignores the serial input then. Leave D0-D7 open for serial control.');return}st.ser=v;ver++},
 tick(p,st,t){const v=acdV(p);if(v>6)partFail(p,st,fmtV(v)+' V on +5V: the control side takes 5 V; it is destroyed.');if(v<4.5||st.burnt){if(st.lv){st.lv=0;ver++}return}
  const L=acdLevel(p,st);if(L.lv!==st.lv||L.par!==st.par){st.lv=L.lv;st.par=L.par;ver++}
  if(!run||!M||!g6every(st,'chk',t,0.3))return;const ld=(p.attrs||{}).load;if(ld==='fan'&&st.lv>0&&st.lv<60)mwarn(p,st,'fan','a fan at a low level hums and may not start: keep a fan above about a quarter.')},
 moving:(p,st)=>st.lv>0&&acdV(p)>=4.5,
 ins:p=>{const st=devOf(p),r=acdRms(st.lv),V=sv(p,'volts',230);return `<span>mains</span>${svSel(p,'volts',[['230','230 V'],['120','120 V']],'230')}${svSel(p,'hz',[['50','50 Hz'],['60','60 Hz']],'50')}<span>load on AC-OUT</span>${svSel(p,'load',[['lamp100','100 W bulb'],['lamp60','60 W bulb'],['fan','ceiling fan (75 W)']],'lamp100')}`
  +`<span>+5V and GND from the board. Serial: RX-I to the board's TX, 9600 8N1, one byte per change: 0 = off, 255 = full (leave D0-D7 open). Parallel: D0-D7 from GPIO pins, inverted (all high or open = off, all low = full). The mains side is wired by the board's maker (never touch it). Now level ${st.lv} (${st.par?'parallel':'serial'}): ${Math.round(r*V)} V RMS on the load.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(47),H=mm6(26.5),x0=-162,y0=-H+14,on=acdV(p)>=4.5,V=sv(p,'volts',230),r=acdRms(on?st.lv:0),ld=(p.attrs||{}).load||'lamp100',tt=devNow();
  // the board (x -140..222, y -195..14), CN1 along the bottom (D7 ... +5V at x 0..200), AC-OUT / AC-IN at the bottom left
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'olive',6)
   +a7trace('M0 0V-40H20M20 0V-44M40 0V-48M60 0V-52M80 0V-56M100 0V-60M120 0V-64M140 0V-68M160 -10V-40M180 -10V-70H120M200 0V-30H160','#cfe6b8',.35)
   +['D7','D6','D5','D4','D3','D2','D1','D0','RX-I','GND','+5V'].map((n,i)=>a6hdr(u,i*20,0)+a7silk(i*20+3,-14,n,7,'start','#f4f8ee',-90)).join('')
   +[[x0+12,'AC-OUT'],[x0+78,'AC-IN']].map(([x,n])=>a6hdr(u,x,0)+a6hdr(u,x+40,0)+`<rect x="${x+12}" y="-8" width="16" height="16" fill="#17181b"/>`+a7silk(x+20,-16,n,7.4)).join('')
   +a7silk(-40,y0+18,'AC DIMMER',9.5,'start','#f4f8ee')+a7silk(-40,y0+30,'SUNROM.COM',9.5,'start','#f4f8ee')+a7silk(-40,y0+42,'1289',9.5,'start','#f4f8ee')
   // Q1 (the triac in TO-220 lying down), U2 MOC3021, U3 PC817, U1 the controller, the ISP header, the resistors, D1
   +`<rect x="${x0+10}" y="${y0+8}" width="${mm6(10)}" height="${mm6(6)}" rx="1" fill="url(#a6tin${u})"/><circle cx="${x0+10+mm6(5)}" cy="${y0+8+mm6(3)}" r="${mm6(1.8)}" fill="#0b0d10"/>`
   +`<rect x="${x0+8}" y="${y0+8+mm6(6)}" width="${mm6(10.4)}" height="${mm6(9)}" rx="1.5" fill="url(#a6ic${u})"/>`+[0,1,2].map(i=>`<rect x="${x0+20+i*mm6(2.54)}" y="${y0+8+mm6(15)}" width="7" height="${mm6(5)}" fill="url(#a6tin${u})"/>`).join('')+a7silk(x0+8+mm6(10.4)+10,y0+8+mm6(15),'Q1',6,'start')
   +`<rect x="${x0+150}" y="${y0+48}" width="${mm6(7)}" height="${mm6(9)}" rx="2" fill="#f1efe6" stroke="#bdb9a8"/>`+[0,1,2].map(i=>`<rect x="${x0+142}" y="${y0+56+i*20}" width="9" height="8" fill="url(#a6tin${u})"/><rect x="${x0+150+mm6(7)}" y="${y0+56+i*20}" width="9" height="8" fill="url(#a6tin${u})"/>`).join('')
   +`<text x="${x0+150+mm6(3.5)}" y="${y0+84}" fill="#c9a24a" font-size="8" text-anchor="middle" font-family="Arial, sans-serif" transform="rotate(-90 ${x0+150+mm6(3.5)} ${y0+84})">MOC3021</text>`
   +`<rect x="${x0+150}" y="${y0+128}" width="${mm6(6.5)}" height="${mm6(4.6)}" rx="1.5" fill="url(#a6ic${u})"/><text x="${x0+150+mm6(3.25)}" y="${y0+150}" fill="#a9adb4" font-size="7" text-anchor="middle" font-family="Arial, sans-serif">PC817</text>`
   +a6ic(u,x0+226,y0+74,mm6(17.9),mm6(7.5),14,'','',3)+a7silk(x0+226+mm6(9),y0+74+mm6(7.5)+24,'U1',6)
   +[0,1,2,3,4].map(i=>a7pad(u,x0+238+i*20,y0+18,7.4,i==4)).join('')+a7silk(x0+222,y0+22,'ISP',6,'end')
   +a6res(u,x0+250,y0+44,18,9,'1002')+a6cap(u,x0+284,y0+44,18,9)+a6res(u,x0+318,y0+44,18,9,'1002')+a6res(u,x0+110,y0+60,9,18,'',false)
   +`<rect x="${x0+112}" y="${y0+120}" width="8" height="22" rx="3" fill="#d7462a"/><rect x="${x0+112}" y="${y0+128}" width="8" height="3" fill="#222"/>`
   +`<rect x="${x0+216}" y="${y0+150}" width="70" height="20" fill="#f2f8f0"/><text x="${x0+222}" y="${y0+165}" fill="#155a2a" font-size="13" font-family="Arial, sans-serif" font-weight="700">ETOK</text>`;
  // the mains lead to AC-IN and the lamp (or the fan) on AC-OUT, drawn above the board
  s+=a6wire(`M${x0+78} 8V34H${x0-70}V${y0-40}`,'#2b2b2b',4)+a6wire(`M${x0+118} 8V40H${x0-62}V${y0-40}`,'#2a62c9',4)
   +`<rect x="${x0-86}" y="${y0-78}" width="40" height="38" rx="6" fill="#f3f3ee" stroke="#a9aca4"/><rect x="${x0-78}" y="${y0-94}" width="6" height="18" fill="url(#a6tin${u})"/><rect x="${x0-60}" y="${y0-94}" width="6" height="18" fill="url(#a6tin${u})"/>`+a6silk(x0-66,y0-100,V+' V AC',7,'middle','#3a3f46')
   +a6wire(`M${x0+12} 8V20H${x0-28}V${y0-30}H${x0+14}V${y0-52}`,'#7a4a22',3.4)+a6wire(`M${x0+52} 8V26H${x0-20}V${y0-22}H${x0+30}V${y0-52}`,'#2a62c9',3.4);
  s+='<!--~-->';const P=r*r;
  if(ld==='fan'){const a=(tt*P*12)%(Math.PI*2);s+=`<circle cx="${x0+22}" cy="${y0-96}" r="12" fill="#d8dadd" stroke="#8a9198"/>`+[0,1,2].map(i=>{const b=a+i*2.094;return `<path d="M${x0+22} ${y0-96}L${(x0+22+Math.cos(b)*70).toFixed(1)} ${(y0-96+Math.sin(b)*18).toFixed(1)}" stroke="#8b6a3c" stroke-width="9" stroke-linecap="round" opacity="${P>0.05?0.5:1}"/>`}).join('')}
  else{const g=P*(ld==='lamp60'?0.7:1);s+=(g>0.02?`<circle cx="${x0+22}" cy="${y0-112}" r="${(30+40*g).toFixed(1)}" fill="#ffd36a" opacity="${(0.15+0.45*g).toFixed(2)}"/>`:'')
   +`<path d="M${x0+10} ${y0-66}h24v-8a26 26 0 1 0 -24 0z" fill="${g>0.02?'#fff3c4':'#eef0f2'}" stroke="#a9adb2" opacity=".95"/><rect x="${x0+10}" y="${y0-66}" width="24" height="14" fill="url(#a6tinh${u})"/>`
   +`<path d="M${x0+16} ${y0-90}q6 -14 12 0" fill="none" stroke="${g>0.02?'#ff9a1a':'#6a6f75'}" stroke-width="${g>0.02?2.4:1.2}"/>`}
  // the voltage on the load: the cut sine wave of the last few half-cycles, moving
  if(run&&M&&on){const a=Math.PI*(1-st.lv/255);let d='';for(let k=0;k<=120;k++){const th=(k/120)*4*Math.PI+tt*2*Math.PI*sv(p,'hz',50)/50*0.5,h=th%Math.PI,v=h>=a&&st.lv>0?Math.sin(th):0;d+=(k?'L':'M')+(x0+120+k*1.2).toFixed(1)+' '+(y0-90-v*20).toFixed(1)}
   s+=`<rect x="${x0+114}" y="${y0-116}" width="156" height="52" rx="5" fill="#0f1a12" stroke="#39573f"/><path d="M${x0+120} ${y0-90}h144" stroke="#2c4732" stroke-width=".8"/><path d="${d}" fill="none" stroke="#6fe08a" stroke-width="1.6"/>`
    +svState(p,x0+200,y0-128,'level '+st.lv+' · '+Math.round(r*V)+' V RMS')}
  return s},
 box:[-260,-340,480,390],pins:{D7:[0,0],D6:[20,0],D5:[40,0],D4:[60,0],D3:[80,0],D2:[100,0],D1:[120,0],D0:[140,0],RXI:[160,0],GND:[180,0],'5V':[200,0]},cat:'AC dimmer module, 256 steps (Sunrom 1289: serial or 8-bit)',wk:'board-ac-dimmer'});
