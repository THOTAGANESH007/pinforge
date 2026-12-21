// ===== Drawing kit for realistic module artwork (20 Dec 2026, parts group 6, redrawn after the user's photos: "not like the photo, too flat").
// Top-down views of real boards at the real size (1 mm = 7.874 px: mm6), one scale for width and height. Depth comes from the board's edge and
// shadow, metal and plastic gradients, tinned leads, screw heads, solder pads and silkscreen. Every helper draws in the part's own coordinates;
// u is the part's id (gradient ids must be unique on the page): a part's drawing starts with a6defs(u).
const A6B={blue:['#2f78dc','#1b4f9f','#0c2c5c'],green:['#2f9e4c','#1b7232','#0c4119'],red:['#dc3a40','#a9171e','#5a0a0e'],black:['#2c2e33','#121316','#040405'],
 wblue:['#3d7fd0','#2459a8','#123264'],dkgreen:['#1f7a3a','#125526','#082e13'],sfred:['#f0532c','#d93b17','#7c1d08'],lgreen:['#4fbf45','#2f9330','#155214'],olive:['#7fa86a','#5b8a4f','#2f4a28']};
function a6defs(u){
 const lg=(id,x2,y2,st)=>`<linearGradient id="${id}${u}" x1="0" y1="0" x2="${x2}" y2="${y2}">${st.map(([o,c,a])=>`<stop offset="${o}" stop-color="${c}"${a!=null?` stop-opacity="${a}"`:''}/>`).join('')}</linearGradient>`;
 const rg=(id,st,cx,cy)=>`<radialGradient id="${id}${u}" cx="${cx||.38}" cy="${cy||.35}" r=".7">${st.map(([o,c])=>`<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
 return '<defs>'+Object.entries(A6B).map(([k,c])=>lg('a6b'+k,1,1,[[0,c[0]],[1,c[1]]])).join('')
  +lg('a6tin',0,1,[[0,'#f1f3f5'],[.45,'#c4c9ce'],[1,'#8b9198']])+lg('a6tinh',1,0,[[0,'#8b9198'],[.5,'#eef1f3'],[1,'#8b9198']])
  +lg('a6au',0,1,[[0,'#fbe6a0'],[.5,'#d9b04e'],[1,'#a77a22']])+lg('a6auh',1,0,[[0,'#a77a22'],[.5,'#f6dc8e'],[1,'#a77a22']])
  +lg('a6ic',0,1,[[0,'#3a3c42'],[.12,'#26282c'],[1,'#141518']])
  +lg('a6tg',0,1,[[0,'#43c873'],[.55,'#22a052'],[1,'#147238']])+lg('a6tb',0,1,[[0,'#3f8fe6'],[.55,'#2367c4'],[1,'#163f86']])
  +lg('a6wh',0,1,[[0,'#ffffff'],[.6,'#eceee9'],[1,'#c9ccc4']])+lg('a6yel',0,1,[[0,'#ffe46a'],[1,'#d8a90f']])
  +lg('a6blk',0,1,[[0,'#3b3d42'],[1,'#111214']])+lg('a6cyl',0,1,[[0,'#6f757c'],[.18,'#dfe4e8'],[.36,'#f8fafb'],[.62,'#aeb5bc'],[.86,'#d7dce0'],[1,'#7a8188']])
  +lg('a6cylk',0,1,[[0,'#0c0d0f'],[.25,'#3a3d43'],[.45,'#55595f'],[.75,'#1f2125'],[1,'#08090a']])
  +lg('a6glass',1,1,[[0,'#3c4a5a'],[.35,'#141b24'],[.6,'#0b0f15'],[.62,'#2b3644'],[1,'#0a0d12']])
  +lg('a7metal',1,0,[[0,'#7a8188'],[.2,'#d7dce0'],[.45,'#fafbfc'],[.7,'#b4bac0'],[1,'#6f767d']])+lg('a7rod',1,0,[[0,'#060708'],[.22,'#2b2e33'],[.42,'#55595f'],[.6,'#2a2d32'],[1,'#050607']])+lg('a7auh',1,0,[[0,'#8a6418'],[.35,'#f3d27a'],[.55,'#fbe9b0'],[1,'#8a6418']])
  +rg('a6scr',[[0,'#ffffff'],[.45,'#d3d8dd'],[1,'#7f878f']])+rg('a6alu',[[0,'#fbfcfd'],[.6,'#c9ced3'],[1,'#8c939a']],.45,.4)
  +rg('a6dome',[[0,'#5c5f66'],[.5,'#2a2c31'],[1,'#0d0e10']],.4,.35)
  +'</defs>'}
// the board: shadow, its 1.6 mm edge, the solder mask with a sheen, a light rim
const a6board=(u,x,y,w,h,col,r)=>{r=r??6;const c=A6B[col];
 return `<rect x="${x+4}" y="${y+6}" width="${w}" height="${h}" rx="${r}" fill="#000" opacity=".12"/><rect x="${x+2}" y="${y+3.5}" width="${w}" height="${h}" rx="${r}" fill="#000" opacity=".16"/>`
  +`<rect x="${x}" y="${y+2.6}" width="${w}" height="${h}" rx="${r}" fill="${c[2]}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#a6b${col}${u})"/>`
  +`<rect x="${x+1}" y="${y+1}" width="${w-2}" height="${h-2}" rx="${Math.max(0,r-1)}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.2"/>`};
// copper traces under the solder mask (a lighter line of the board's colour)
const a6trace=(d,col,w)=>`<path d="${d}" fill="none" stroke="${col||'#fff'}" stroke-opacity=".13" stroke-width="${w||2.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
// silkscreen text and outlines
const a6silk=(x,y,t,sz,anc,col,rot)=>`<text x="${x}" y="${y}" fill="${col||'#f4f7fb'}" font-size="${sz||6}" text-anchor="${anc||'middle'}" font-family="Arial, Helvetica, sans-serif" font-weight="700"${rot?` transform="rotate(${rot} ${x} ${y})"`:''}>${t}</text>`;
// group 7 (21 Dec, after "I didn't like the artwork"): silkscreen in the boards' own thin, even-width printing, traces that show through the mask, larger tinned pads
const a7silk=(x,y,t,sz,anc,col,rot)=>`<text x="${x}" y="${y}" fill="${col||'#f4f7fb'}" font-size="${sz||6}" text-anchor="${anc||'middle'}" font-family="Consolas, 'DejaVu Sans Mono', Menlo, 'Courier New', monospace" font-weight="700"${rot?` transform="rotate(${rot} ${x} ${y})"`:''}>${t}</text>`;
const a7trace=(d,col,op,w)=>`<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${op||.5}" stroke-width="${w||2.4}" stroke-linecap="round" stroke-linejoin="round"/>`;
const a7pad=(u,x,y,r,sq)=>(sq?`<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}" rx="1.2" fill="url(#a6tin${u})"/>`:`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#a6tin${u})"/>`)
 +`<circle cx="${x}" cy="${y}" r="${(r*.94).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/><circle cx="${x}" cy="${y}" r="${(r*.5).toFixed(1)}" fill="#1a1b1e"/><circle cx="${x-r*.12}" cy="${y-r*.12}" r="${(r*.3).toFixed(1)}" fill="#33363c"/>`;
// a rubber "duck" antenna on its SMA connector, seen from the side: the gold hex nut and thread at (x, y), the knurled base, the hinge, the rubber body
// (len long, th thick) leaning rot degrees from straight up
const a7ant=(u,x,y,rot,len,th)=>{const h=th/2,b=th*.36;let s=`<g transform="translate(${x} ${y}) rotate(${rot})">`
 +`<rect x="${-b*1.1}" y="${-th*.5}" width="${b*2.2}" height="${th*.5}" rx="1" fill="url(#a7auh${u})"/><path d="M${-b*1.3} 0h${b*2.6}l-${b*.25} ${-th*.2}h-${b*2.1}z" fill="url(#a7auh${u})" opacity=".9"/>`
 +`<rect x="${-b}" y="${-th*1.35}" width="${b*2}" height="${th*.9}" rx="1.5" fill="url(#a7rod${u})"/>`+[...Array(5)].map((_,i)=>`<path d="M${-b} ${(-th*1.25+i*th*.17).toFixed(1)}h${b*2}" stroke="#000" stroke-opacity=".5" stroke-width="1"/>`).join('')
 +`<circle cx="0" cy="${-th*1.55}" r="${b*1.15}" fill="url(#a7rod${u})"/><circle cx="0" cy="${-th*1.55}" r="${b*.45}" fill="#111" stroke="#55595f" stroke-width=".8"/>`
 +`<path d="M${-h*.86} ${-th*1.8}L${-h} ${-len+h}A${h} ${h} 0 0 1 ${h} ${-len+h}L${h*.86} ${-th*1.8}Q0 ${-th*1.62} ${-h*.86} ${-th*1.8}z" fill="url(#a7rod${u})"/>`
 +[...Array(4)].map((_,i)=>`<path d="M${(-h*.88).toFixed(1)} ${(-th*2.1-i*th*.22).toFixed(1)}h${(h*1.76).toFixed(1)}" stroke="#000" stroke-opacity=".55" stroke-width="1.4"/>`).join('')
 +`<path d="M${(-h*.35).toFixed(1)} ${-th*2.6}V${-len+h*1.4}" stroke="#fff" stroke-opacity=".1" stroke-width="${(h*.25).toFixed(1)}" stroke-linecap="round"/>`;return s+'</g>'};
const a6box=(x,y,w,h,col)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${col||'#f4f7fb'}" stroke-opacity=".85" stroke-width=".9"/>`;
// a plated mounting hole
const a6hole=(u,x,y,r,gold,k)=>{r=r||mm6(1.5);k=k||1.55;return `<circle cx="${x}" cy="${y}" r="${(r*k).toFixed(1)}" fill="url(#${gold===false?'a6tin':'a6au'}${u})"/><circle cx="${x}" cy="${y}" r="${(r*k).toFixed(1)}" fill="none" stroke="#000" stroke-opacity=".25"/>`
 +`<circle cx="${x}" cy="${y}" r="${r}" fill="#0b0d10"/><circle cx="${x-r*.25}" cy="${y-r*.25}" r="${(r*.62).toFixed(1)}" fill="#1c2026"/>`};
// a through-hole pad, seen from the top with a header pin in it (pin = false: an empty plated hole); sq: the square pin-1 pad
const a6pad=(u,x,y,pin,sq,gold)=>{const g=gold===false?'a6tin':'a6au';return (sq?`<rect x="${x-6}" y="${y-6}" width="12" height="12" rx="1" fill="url(#${g}${u})"/>`:`<circle cx="${x}" cy="${y}" r="6" fill="url(#${g}${u})"/>`)
 +`<circle cx="${x}" cy="${y}" r="${sq?5.6:5.6}" fill="none" stroke="#000" stroke-opacity=".22"/>`
 +(pin===false?`<circle cx="${x}" cy="${y}" r="3.4" fill="#0b0d10"/>`:`<circle cx="${x}" cy="${y}" r="4" fill="#c7ccd1" opacity=".9"/><rect x="${x-2.6}" y="${y-2.6}" width="5.2" height="5.2" rx=".6" fill="url(#a6au${u})"/><rect x="${x-2.6}" y="${y-2.6}" width="5.2" height="1.4" fill="#fff" opacity=".45"/>`)};
// a header pin standing up from the board: its plastic spacer (2.54 mm square) and the gold pin end
const a6hdr=(u,x,y,base)=>`<rect x="${x-9.6}" y="${y-9.6}" width="19.2" height="19.2" rx="1.2" fill="${base||'#17181b'}"/><rect x="${x-9.6}" y="${y-9.6}" width="19.2" height="3" rx="1.2" fill="#fff" opacity=".12"/><rect x="${x-9.6}" y="${y+7}" width="19.2" height="2.6" fill="#000" opacity=".25"/>`
 +`<rect x="${x-3.4}" y="${y-3.4}" width="6.8" height="6.8" rx=".5" fill="#8a6418"/><rect x="${x-2.6}" y="${y-2.6}" width="5.2" height="5.2" rx=".4" fill="url(#a6au${u})"/><rect x="${x-2.6}" y="${y-2.6}" width="5.2" height="1.5" fill="#fff" opacity=".5"/>`;
// SMD resistor (0603 / 0805): tinned ends, black body, value code; vert = turned 90 degrees
const a6res=(u,x,y,w,h,code,vert)=>{if(vert){const s=a6res(u,0,0,w,h,code);return `<g transform="translate(${x+h} ${y}) rotate(90)">${s}</g>`}const e=Math.max(2,w*.2);
 return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".8" fill="url(#a6tin${u})"/><rect x="${x+e}" y="${y}" width="${w-2*e}" height="${h}" fill="#1b1c1f"/><rect x="${x+e}" y="${y}" width="${w-2*e}" height="${h*.3}" fill="#fff" opacity=".1"/>`
  +(code?`<text x="${x+w/2}" y="${y+h*.72}" fill="#e9eaec" font-size="${(h*.62).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">${code}</text>`:'')};
// SMD ceramic capacitor: tinned ends, tan body
const a6cap=(u,x,y,w,h,vert,col)=>{if(vert)return `<g transform="translate(${x+h} ${y}) rotate(90)">${a6cap(u,0,0,w,h,false,col)}</g>`;const e=Math.max(2,w*.22);
 return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".8" fill="url(#a6tin${u})"/><rect x="${x+e}" y="${y}" width="${w-2*e}" height="${h}" fill="${col||'#b98f57'}"/><rect x="${x+e}" y="${y}" width="${w-2*e}" height="${h*.35}" fill="#fff" opacity=".18"/>`};
// an IC in an SO / SSOP / TSSOP package: n leads on each long side (horizontal body, leads up and down); dot = pin 1
const a6ic=(u,x,y,w,h,n,lab,sub,lw)=>{const pitch=w/n,lw2=lw||Math.min(pitch*.55,4.2),L=Math.max(3,h*.18);let s='';
 for(let i=0;i<n;i++){const cx=x+pitch*(i+.5);s+=`<rect x="${(cx-lw2/2).toFixed(1)}" y="${(y-L).toFixed(1)}" width="${lw2.toFixed(1)}" height="${(L+1).toFixed(1)}" fill="url(#a6tin${u})"/><rect x="${(cx-lw2/2).toFixed(1)}" y="${(y+h-1).toFixed(1)}" width="${lw2.toFixed(1)}" height="${(L+1).toFixed(1)}" fill="url(#a6tin${u})"/>`}
 return s+`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="url(#a6ic${u})"/><rect x="${x}" y="${y+h-2}" width="${w}" height="2" fill="#000" opacity=".35"/><circle cx="${x+h*.22+2}" cy="${y+h-h*.22-2}" r="${Math.max(1.2,h*.08).toFixed(1)}" fill="#0c0d0f" stroke="#4a4d53" stroke-width=".5"/>`
  +(lab?`<text x="${x+w/2}" y="${y+h/2+(sub?-1:2)}" fill="#a9adb4" font-size="${Math.min(6,h*.24).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">${lab}</text>`:'')
  +(sub?`<text x="${x+w/2}" y="${y+h/2+6}" fill="#7d8188" font-size="${Math.min(4.6,h*.19).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">${sub}</text>`:'')};
// a QFN / small square chip with leads on all four sides
const a6qfn=(u,x,y,s,n,lab)=>{let o='';const p=s/(n+1);for(let i=1;i<=n;i++){const k=(x+p*i).toFixed(1),l=(y+p*i).toFixed(1);o+=`<rect x="${k-.9}" y="${y-1.6}" width="1.8" height="2.4" fill="url(#a6tin${u})"/><rect x="${k-.9}" y="${y+s-.8}" width="1.8" height="2.4" fill="url(#a6tin${u})"/><rect x="${x-1.6}" y="${l-.9}" width="2.4" height="1.8" fill="url(#a6tin${u})"/><rect x="${x+s-.8}" y="${l-.9}" width="2.4" height="1.8" fill="url(#a6tin${u})"/>`}
 return o+`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="1" fill="url(#a6ic${u})"/><circle cx="${x+3.2}" cy="${y+3.2}" r="1.2" fill="#0b0c0e"/>`+(lab?`<text x="${x+s/2}" y="${y+s/2+2}" fill="#9ea2a9" font-size="${(s*.17).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">${lab}</text>`:'')};
// SOT-23 (3 leads) / SOT-23-6, real size: body 2.9 x 1.6 mm, leads 0.4 mm wide at 0.95 mm
const a6sot=(u,x,y,six,lab)=>{const w=22.8,h=12.6,L=4.6;let s='';const B=six?[3.9,11.4,18.9]:[3.9,18.9],T=six?[3.9,11.4,18.9]:[11.4];
 for(const cx of B)s+=`<rect x="${x+cx-1.6}" y="${y+h-1}" width="3.2" height="${L+1}" fill="url(#a6tin${u})"/>`;
 for(const cx of T)s+=`<rect x="${x+cx-1.6}" y="${y-L}" width="3.2" height="${L+1}" fill="url(#a6tin${u})"/>`;
 return s+`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="url(#a6ic${u})"/><rect x="${x}" y="${y+h-1.6}" width="${w}" height="1.6" fill="#000" opacity=".35"/>`+(lab?`<text x="${x+w/2}" y="${y+h/2+2}" fill="#a2a6ad" font-size="5" text-anchor="middle" font-family="Arial, sans-serif">${lab}</text>`:'')};
// a big package with a tab (SOT-223, TO-252 D-PAK): the tab and the leads
const a6dpak=(u,x,y,w,h,lab,leads)=>{let s=`<rect x="${x+w*.18}" y="${y-h*.28}" width="${w*.64}" height="${h*.34}" rx="1" fill="url(#a6tin${u})"/>`;const n=leads||3;
 for(let i=0;i<n;i++){if(n==3&&i==1&&w>40)continue;const cx=x+w*(i+.5)/n;s+=`<rect x="${cx-2}" y="${y+h-1}" width="4" height="${h*.36}" fill="url(#a6tin${u})"/>`}
 return s+`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="url(#a6ic${u})"/>`+(lab?`<text x="${x+w/2}" y="${y+h/2+2}" fill="#9ea2a9" font-size="${Math.min(5,h*.2).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">${lab}</text>`:'')};
// SMD LED (0603 / 0805): tinned ends, the clear lens tinted, a glow when lit
const a6led=(u,x,y,w,h,col,on)=>`${on?`<circle cx="${x+w/2}" cy="${y+h/2}" r="${w*1.3}" fill="${col}" opacity=".35"/><circle cx="${x+w/2}" cy="${y+h/2}" r="${w*.7}" fill="${col}" opacity=".45"/>`:''}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".8" fill="url(#a6tin${u})"/>`
 +`<rect x="${x+w*.22}" y="${y}" width="${w*.56}" height="${h}" fill="${on?col:'#e8e6dc'}" opacity="${on?1:.95}"/><rect x="${x+w*.38}" y="${y+h*.3}" width="${w*.24}" height="${h*.4}" fill="${on?'#fff':col}" opacity="${on?.9:.55}"/>`;
// a screw terminal seen from the top: n positions at pitch P; side = where the wires go in ('down' or 'up' or 'left' / 'right' for a turned one)
function a6term(u,x,y,n,P,col,side){const W=n*P,H=P*1.55,g=col=='blue'?'a6tb':'a6tg',edge=col=='blue'?'#0f3270':'#0d5a2b';let s=`<rect x="${x+2}" y="${y+3}" width="${W}" height="${H}" rx="2" fill="#000" opacity=".2"/><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="2" fill="url(#${g}${u})" stroke="${edge}" stroke-width="1"/>`;
 for(let i=0;i<n;i++){const cx=x+P*(i+.5),cy=y+H*.42,r=P*.3;
  s+=(i?`<path d="M${x+P*i} ${y+1}v${H-2}" stroke="${edge}" stroke-width="1.2" opacity=".7"/>`:'')
   +`<rect x="${cx-P*.4}" y="${cy-P*.4}" width="${P*.8}" height="${P*.8}" rx="1.5" fill="#000" opacity=".28"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#a6scr${u})" stroke="#6b737b" stroke-width=".8"/>`
   +`<path d="M${(cx-r*.75).toFixed(1)} ${(cy+r*.35).toFixed(1)}L${(cx+r*.75).toFixed(1)} ${(cy-r*.35).toFixed(1)}" stroke="#4f565d" stroke-width="${(r*.28).toFixed(1)}" stroke-linecap="round"/>`
   +`<rect x="${cx-P*.32}" y="${side=='up'?y-1:y+H-P*.28}" width="${P*.64}" height="${P*.3}" rx="1" fill="#0b0d0f"/><rect x="${cx-P*.32}" y="${side=='up'?y-1:y+H-P*.28}" width="${P*.64}" height="${P*.08}" fill="#8d959c" opacity=".7"/>`}
 return s+`<rect x="${x}" y="${y}" width="${W}" height="${H*.12}" rx="2" fill="#fff" opacity=".18"/>`}
// an electrolytic capacitor seen from the top: the sleeve, the aluminium top with its K vent, the minus stripe
const a6ecap=(u,x,y,r,sleeve,stripe)=>`<circle cx="${x+2}" cy="${y+3}" r="${r}" fill="#000" opacity=".2"/><circle cx="${x}" cy="${y}" r="${r}" fill="${sleeve||'#2a3fbf'}"/>`
 +`<path d="M${(x-r*.5).toFixed(1)} ${(y-r*.78).toFixed(1)}A${(r*.91).toFixed(1)} ${(r*.91).toFixed(1)} 0 0 0 ${(x-r*.5).toFixed(1)} ${(y+r*.78).toFixed(1)}" fill="none" stroke="${stripe||'#c9d0ff'}" stroke-width="${(r*.17).toFixed(1)}" opacity=".75"/>`
 +`<circle cx="${x}" cy="${y}" r="${(r*.8).toFixed(1)}" fill="url(#a6alu${u})"/><path d="M${x-r*.42} ${y}H${x+r*.42}M${x} ${y-r*.42}V${y+r*.42}" stroke="#7d848b" stroke-width="1.1"/>`;
// a SMD aluminium capacitor (the can on its black base)
const a6smdcap=(u,x,y,s,txt)=>`<rect x="${x-s/2}" y="${y-s/2}" width="${s}" height="${s}" rx="1" fill="#1c1d20"/><path d="M${x-s/2} ${y-s/2+s*.25}L${x-s/2+s*.25} ${y-s/2}" stroke="#1c1d20"/>`
 +`<circle cx="${x}" cy="${y}" r="${s*.46}" fill="url(#a6alu${u})"/><path d="M${x-s*.46} ${y}A${s*.46} ${s*.46} 0 0 1 ${x} ${y-s*.46}L${x} ${y}Z" fill="#1d1f24" opacity=".9"/>`
 +(txt?txt.map((t,i)=>`<text x="${x+s*.08}" y="${(y-s*.14+i*s*.21).toFixed(1)}" fill="#25282d" font-size="${(s*.19).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${t}</text>`).join(''):'');
// a shielded SMD power inductor (black, round core) with its marking
const a6ind=(u,x,y,s,lab)=>`<rect x="${x-s/2+1.5}" y="${y-s/2+2.5}" width="${s}" height="${s}" rx="${s*.18}" fill="#000" opacity=".22"/><rect x="${x-s/2}" y="${y-s/2}" width="${s}" height="${s}" rx="${s*.18}" fill="url(#a6blk${u})"/>`
 +`<circle cx="${x}" cy="${y}" r="${s*.38}" fill="#2b2d31" stroke="#4b4e55" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="${s*.3}" fill="url(#a6dome${u})"/>`+(lab?`<text x="${x}" y="${y+3}" fill="#c9ccd1" font-size="${(s*.22).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${lab}</text>`:'');
// a white JST connector seen from the top (n pins at pitch P along x): housing, the slots with their contacts, the latch ridge
const a6jst=(u,x,y,n,P,h,latchUp)=>{const W=n*P+P*.6;let s=`<rect x="${x+1.5}" y="${y+2.5}" width="${W}" height="${h}" rx="1.5" fill="#000" opacity=".2"/><rect x="${x}" y="${y}" width="${W}" height="${h}" rx="1.5" fill="url(#a6wh${u})" stroke="#b9bcb4" stroke-width=".8"/>`;
 for(let i=0;i<n;i++){const cx=x+P*.3+P*(i+.5);s+=`<rect x="${cx-P*.32}" y="${y+h*.3}" width="${P*.64}" height="${h*.48}" rx=".6" fill="#d9dbd4" stroke="#a9ada4" stroke-width=".6"/><rect x="${cx-P*.12}" y="${y+h*.38}" width="${P*.24}" height="${h*.3}" fill="url(#a6au${u})"/>`}
 return s+`<rect x="${x+W*.2}" y="${latchUp?y+1:y+h-h*.16}" width="${W*.6}" height="${h*.12}" fill="#c4c7bf"/>`};
// a wire: dark outline, its colour, a highlight
const a6wire=(d,col,w)=>{w=w||4;return `<path d="${d}" fill="none" stroke="#1b1c1e" stroke-width="${w+1.4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="${(w*.28).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.6 -.6)"/>`};
// a trimmer: the square multi-turn 3296 (blue, brass screw) or the round single-turn one
const a6trim=(u,x,y,s,round)=>round?`<circle cx="${x+1.5}" cy="${y+2.5}" r="${s/2}" fill="#000" opacity=".2"/><circle cx="${x}" cy="${y}" r="${s/2}" fill="url(#a6wh${u})" stroke="#a8aba3"/><circle cx="${x}" cy="${y}" r="${s*.3}" fill="url(#a6scr${u})" stroke="#8b929a"/><path d="M${x-s*.2} ${y}H${x+s*.2}M${x} ${y-s*.2}V${y+s*.2}" stroke="#59606a" stroke-width="1.6"/>`
 :`<rect x="${x+1.5}" y="${y+2.5}" width="${s}" height="${s}" rx="1.2" fill="#000" opacity=".2"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="1.2" fill="url(#a6tb${u})" stroke="#103a80"/><circle cx="${x+s*.28}" cy="${y+s*.28}" r="${s*.17}" fill="url(#a6au${u})" stroke="#7a5a18" stroke-width=".7"/><path d="M${x+s*.16} ${y+s*.28}H${x+s*.4}" stroke="#6a4c12" stroke-width="1.2"/>`
 +`<text x="${x+s*.6}" y="${y+s*.82}" fill="#d9e6ff" font-size="${(s*.16).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif">103</text>`;
// a 7-segment readout (digits '0'-'9', '-', ' ', with '.' after a digit), drawn with real segments: x, y = top left, h = digit height
function a6seg(x,y,str,h,col,dim){const w=h*.55,t=h*.13,M={'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg','7':'abc','8':'abcdefg','9':'abcdfg','-':'g',E:'adefg',r:'eg',P:'abefg',C:'adef',O:'abcdef',U:'bcdef',L:'def',n:'ceg',A:'abcefg',F:'aefg',H:'bcefg'};
 const seg={a:[t,0,w-2*t,t,0],b:[w-t,t,t,h/2-t*1.5,1],c:[w-t,h/2+t*.5,t,h/2-t*1.5,1],d:[t,h-t,w-2*t,t,0],e:[0,h/2+t*.5,t,h/2-t*1.5,1],f:[0,t,t,h/2-t*1.5,1],g:[t,h/2-t/2,w-2*t,t,0]};
 let s='',cx=x;for(let i=0;i<str.length;i++){const c=str[i];if(c=='.'){continue}const on=M[c]||'';
  for(const k of 'abcdefg'){const [sx,sy,sw,sh]=seg[k],lit=on.includes(k);s+=`<rect x="${(cx+sx+(1-(sy+sh/2)/h)*t*.6).toFixed(1)}" y="${(y+sy).toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" rx="${(t*.35).toFixed(1)}" fill="${lit?col:(dim||'#2a1d1d')}"${lit?'':' opacity=".55"'}/>`}
  if(str[i+1]=='.')s+=`<rect x="${(cx+w+t*.25).toFixed(1)}" y="${(y+h-t).toFixed(1)}" width="${t.toFixed(1)}" height="${t.toFixed(1)}" rx="${(t*.3).toFixed(1)}" fill="${col}"/>`;
  cx+=w+t*2.2}return s}
