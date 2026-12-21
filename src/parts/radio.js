// ===== Parts group 7 (21 Dec 2026): the radio parts. A7670C 4G (LTE Cat 1) modem board, Ra-02 LoRa module (SX1278) on its adapter board.
// SCALE: the boards at their real size, 1 mm = 7.874 px (mm6), one scale both ways. The rubber antennas point up towards you, so they are drawn
// shorter than they are (a 110 mm whip would be 860 px long).

// bytes out of a part's TX pin one after the other (partSerial starts at once: a second call while the first is still going would overlap)
function g7send(p,st,pin,bytes,baud,fmt){if(!M||!bytes.length)return;const t=simNow(),len=10/baud,s0=Math.max(t,st._txf||0);st._txf=s0+bytes.length*len;
 if(s0<=t+1e-9)partSerial(p,st,pin,bytes,baud,fmt);else{const tok=st._txk=(st._txk||0)+1;sAt((s0-t)*1e6,()=>{partSerial(p,st,pin,bytes,baud,fmt)})}}
const g7str=s=>[...s].map(c=>c.charCodeAt(0)&255);

// ================= A7670C 4G modem =================
// ---------- SIMCom A7670C LTE Cat 1 modem on a development board (the user's photo: the blue "SIMCOM A767X" board, the A7670C module with its white
// label, the SIM holder, a buck regulator, the POWER and NET lamps, MAIN / GPS / BT antenna connectors, a 0.1 in header, the rubber antenna).
// About 56 x 48 mm (from the photo), drawn 1:1; the antenna is drawn shortened.
// CHECKED 21 Dec 2026 against the A7670 series AT command manual and hardware design (SIMCom), standard 3GPP TS 27.005 / 27.007 commands:
//   UART 115200 8N1 by default, commands end with CR, the echo is on (ATE0 / ATE1); answers "\r\nOK\r\n" / "\r\nERROR\r\n"; after start-up the module
//   reports *ATREADY: 1, +CPIN: READY, SMS DONE, PB DONE; AT+CPIN? (SIM), AT+CSQ (rssi 0-31, 99 = unknown), AT+CREG? / AT+CEREG? (stat 1 = home,
//   5 = roaming, 2 = searching, 0 = not searching), AT+COPS?; SMS in text mode: AT+CMGF=1 (0 = PDU after reset), AT+CSCS="GSM", AT+CMGS="number",
//   the prompt "> ", the text, Ctrl-Z (1Ah) sends (ESC (1Bh) cancels), the answer +CMGS: <mr> then OK (several seconds later), errors +CMS ERROR;
//   new SMS: +CMTI: "SM",<index> (AT+CNMI=2,1 after reset), read with AT+CMGR=<index>, delete with AT+CMGD; AT+CCLK? (network time), AT+IPR (rate);
//   module supply 3.4-4.2 V with 2 A peaks while transmitting; NETLIGHT: 64 ms on / 800 ms off while searching, 64 ms on / 3000 ms off when
//   registered; PWRKEY low turns it on (at least 50 ms) and off (at least 2.5 s).
//   Assumed: the board's regulator takes 5-12 V on VIN and gives the module its 3.8 V; the board turns the module on by itself at power-up (PWRKEY
//   on the header is then only needed to switch it off and on again); TXD / RXD are 3.3 V; the times: *ATREADY 5 s after power, registration 3 s
//   later; an SMS takes 2 s to go; the network time starts at 21 Dec 2026 10:00:00 (+05:30 = +22 quarter hours) at power-up; one command per line.
const A76={ready:5,reg:8,sms:2};
const a76V=p=>g6sup(p,'VIN','GND');
function a76Say(p,st,s){g7send(p,st,'TXD',g7str(s),st.baud)}
function a76Time(st){const s=Math.floor(simNow()-(st.t0||0)),h=10+Math.floor(s/3600),m=Math.floor(s/60)%60,ss=s%60,z=n=>String(n).padStart(2,'0');return '26/12/21,'+z(h%24)+':'+z(m)+':'+z(ss)+'+22'}
function a76Reg(p,st){const a=p.attrs||{};if(!st.ready||a.sim=='none'||st.cfun===0)return 0;if(simNow()-st.t0<A76.reg)return 2;return a.net=='none'?2:a.net=='roaming'?5:1}
function a76On(p,st){st.on=true;st.t0=simNow();st.ready=false;st.echo=1;st.cmgf=0;st.cnmi=1;st.line='';st.prompt=null;st.cfun=1;st.baud=115200;st.tok++;const tok=st.tok;
 sAt(A76.ready*1e6,()=>{if(st.tok!==tok||!st.on)return;st.ready=true;a76Say(p,st,'\r\n*ATREADY: 1\r\n');
  if((p.attrs||{}).sim!='none'){sAt(200e3,()=>{if(st.tok===tok)a76Say(p,st,'\r\n+CPIN: READY\r\n')});sAt(1.5e6,()=>{if(st.tok===tok)a76Say(p,st,'\r\nSMS DONE\r\n')});sAt(2e6,()=>{if(st.tok===tok)a76Say(p,st,'\r\nPB DONE\r\n')})}
  else sAt(200e3,()=>{if(st.tok===tok)a76Say(p,st,'\r\n+CPIN: SIM REMOVED\r\n')});
  sAt((A76.reg-A76.ready)*1e6+1000,()=>{if(st.tok!==tok)return;const r=a76Reg(p,st);if(st.creg&&r)a76Say(p,st,'\r\n+CREG: '+r+'\r\n');ver++})})}
function a76Off(p,st,why){st.on=false;st.ready=false;st.tok++;st.prompt=null;if(why)a76Say(p,st,'\r\nNORMAL POWER DOWN\r\n');ver++}
const A76OK='\r\nOK\r\n',A76ERR='\r\nERROR\r\n';
function a76Cmd(p,st,line){const a=p.attrs||{},L=line.trim(),U=L.toUpperCase();if(!U)return;
 if(!U.startsWith('AT')){a76Say(p,st,A76ERR);return}
 const c=U.slice(2),say=s=>a76Say(p,st,s),ok=info=>say((info?'\r\n'+info+'\r\n':'')+A76OK),sim=a.sim!='none',r=a76Reg(p,st);
 const m=(re)=>re.exec(c);let x;
 if(c==='')return ok();
 if((x=m(/^E([01]?)$/))){st.echo=x[1]==='0'?0:1;return ok()}
 if(c==='I'||c==='+CGMM'||c==='+CGMI'||c==='+GMI'||c==='+GMM')return ok(c==='I'?'Manufacturer: SIMCOM INCORPORATED\r\nModel: A7670C-LASE\r\nIMEI: 860000000000007':c.endsWith('I')?'SIMCOM INCORPORATED':'A7670C-LASE');
 if(c==='+CGSN'||c==='+GSN')return ok('860000000000007');
 if(c==='&W'||/^\+CMEE=\d$/.test(c)||/^V1$/.test(c)||/^\+CSCS=/.test(c)||/^\+CSMP=/.test(c)||c==='H'||c==='A')return ok();
 if(c==='+CPIN?')return sim?ok('+CPIN: READY'):say('\r\n+CME ERROR: SIM not inserted\r\n');
 if(c==='+CSQ')return ok('+CSQ: '+(sim&&r?clamp(Math.round(sv(p,'csq',20)),0,31):99)+',99');
 if((x=m(/^\+C(E?)REG\?$/)))return ok('+C'+x[1]+'REG: '+(st.creg||0)+','+r);
 if((x=m(/^\+CREG=(\d)$/))){st.creg=+x[1];return ok()}
 if(/^\+CEREG=\d$/.test(c))return ok();
 if(c==='+COPS?')return ok(r==1||r==5?'+COPS: 0,0,"OPERATOR",7':'+COPS: 0');
 if((x=m(/^\+CFUN=(\d)/))){st.cfun=+x[1];ver++;return ok()}
 if(c==='+CFUN?')return ok('+CFUN: '+st.cfun);
 if((x=m(/^\+CMGF=([01])$/))){st.cmgf=+x[1];return ok()}
 if(c==='+CMGF?')return ok('+CMGF: '+st.cmgf);
 if((x=m(/^\+CNMI=(\d)(?:,(\d))?/))){st.cnmi=x[2]!=null?+x[2]:st.cnmi;return ok()}
 if(c==='+CCLK?')return ok('+CCLK: "'+a76Time(st)+'"');
 if(c==='+IPR?')return ok('+IPR: '+st.baud);
 if((x=m(/^\+IPR=(\d+)$/))){const b=+x[1];if(![9600,19200,38400,57600,115200,230400,460800,921600].includes(b))return say(A76ERR);say(A76OK);sAt(2000,()=>{st.baud=b;ver++});return}
 if((x=m(/^\+CMGS=(.*)$/))){if(st.cmgf!==1){mwarn(p,st,'pdu','AT+CMGS with a number while the modem is in PDU mode (AT+CMGF=0, the default): send AT+CMGF=1 first for text messages.');return say('\r\n+CMS ERROR: 304\r\n')}
  const num=/^"([+\d]+)"/.exec(L.slice(L.indexOf('=')+1));if(!num)return say('\r\n+CMS ERROR: 304\r\n');st.prompt={to:num[1],text:''};say('\r\n> ');return}
 if((x=m(/^\+CMGR=(\d+)$/))){const s=st.inbox[+x[1]];if(!s)return ok();const was=s.read;s.read=true;return ok('+CMGR: "'+(was?'REC READ':'REC UNREAD')+'","'+s.from+'","","'+s.time+'"\r\n'+s.text)}
 if((x=m(/^\+CMGD=(\d+)/))){delete st.inbox[+x[1]];return ok()}
 if(/^\+CMGL/.test(c)){const L2=Object.entries(st.inbox).map(([i,s])=>'+CMGL: '+i+',"'+(s.read?'REC READ':'REC UNREAD')+'","'+s.from+'","","'+s.time+'"\r\n'+s.text);return ok(L2.join('\r\n'))}
 if((x=m(/^D([+\d]+);$/))){if(!r||r==2)return say('\r\nNO CARRIER\r\n');st.calls++;return ok()}
 mwarn(p,st,'cmd','"'+L.slice(0,30)+'" is not a command this model knows (AT, ATE0/1, ATI, +CPIN?, +CSQ, +CREG?, +CEREG?, +COPS?, +CMGF, +CSCS, +CNMI, +CMGS, +CMGR, +CMGD, +CMGL, +CCLK?, +IPR, +CFUN, ATD, ATH): ERROR.');
 say(A76ERR)}
function a76Sms(p,st){const m=st.prompt;st.prompt=null;const r=a76Reg(p,st),tok=st.tok;
 if(r!==1&&r!==5){sAt(500e3,()=>{if(st.tok===tok)a76Say(p,st,'\r\n+CMS ERROR: 331\r\n')});mwarn(p,st,'nonet','an SMS was sent before the modem was registered on the network (AT+CREG? gives 0,2 while it searches): +CMS ERROR: 331 (no network service). Wait for +CREG: 0,1 (or 0,5).');return}
 st.mr=(st.mr+1)&255;const mr=st.mr;st.sending={to:m.to,text:m.text,t:simNow()};ver++;
 sAt(A76.sms*1e6,()=>{if(st.tok!==tok)return;st.out.push({to:m.to,text:m.text,t:simNow()});if(st.out.length>20)st.out.shift();st.sending=null;st.sent=simNow();ver++;a76Say(p,st,'\r\n+CMGS: '+mr+'\r\n'+A76OK)})}
function a76In(p,st,v){if(st.prompt){if(v===0x1A){if(st.echo)g7send(p,st,'TXD',[v],st.baud);a76Sms(p,st);return}if(v===0x1B){st.prompt=null;a76Say(p,st,A76OK);return}
  if(st.echo)g7send(p,st,'TXD',[v],st.baud);if(v===13)st.prompt.text+='\n';else if(v!==10)st.prompt.text+=String.fromCharCode(v);return}
 if(st.echo)g7send(p,st,'TXD',[v],st.baud);
 if(v===13){const l=st.line;st.line='';a76Cmd(p,st,l);return}if(v===10)return;if(v===8){st.line=st.line.slice(0,-1);return}st.line+=String.fromCharCode(v);if(st.line.length>500)st.line=''}
regSensor('a7670c',{name:'A7670C 4G modem',vmin:0,vmax:99,evt:1,group:'Communication',pos:[420,200],serPin:'RXD',vhigh:3.3,rhigh:100,
 attrs:{sim:'inserted',net:'home',csq:'20',smsIn:'none',from:'+919876543210'},
 state:()=>({on:false,t0:null,ready:false,echo:1,cmgf:0,cnmi:1,creg:0,cfun:1,line:'',prompt:null,baud:115200,tok:0,mr:0,out:[],inbox:{},next:1,smsKey:'none',sending:null,sent:null,calls:0,pkLow:null}),
 serOn:(p,st)=>st.on&&st.ready,serBaud:(p,st)=>st.baud,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.line='';return}a76In(p,st,v)},
 tick(p,st,t){const v=a76V(p),pk=g6lv(p.id+':PWRKEY');
  if(v>14)partFail(p,st,fmtV(v)+' V on VIN: the board\'s regulator takes 5-12 V; it is destroyed.');
  const pwr=v>=4.5&&!st.burnt;if(!pwr){if(st.on)a76Off(p,st);st.boot=false;return}
  if(!st.boot){st.boot=true;if(pk!==0)a76On(p,st)}
  if(pk===0){if(st.pkLow==null)st.pkLow=t;if(st.on&&t-st.pkLow>=2.5&&!st.pkDone){st.pkDone=1;a76Off(p,st,true)}}
  else{if(st.pkLow!=null&&!st.on&&!st.pkDone&&t-st.pkLow>=0.05)a76On(p,st);st.pkLow=null;st.pkDone=0}
  // a new SMS from the phone in the inspector
  const k=(p.attrs||{}).smsIn||'none';if(k!==st.smsKey){st.smsKey=k;if(k!='none'&&st.on&&a76Reg(p,st)&&[1,5].includes(a76Reg(p,st))){const i=st.next++;st.inbox[i]={from:(p.attrs||{}).from||'+919876543210',text:k,time:a76Time(st),read:false};
    if(st.cnmi===2)a76Say(p,st,'\r\n+CMT: "'+st.inbox[i].from+'","","'+st.inbox[i].time+'"\r\n'+k+'\r\n');else a76Say(p,st,'\r\n+CMTI: "SM",'+i+'\r\n');ver++}}
  if(!run||!M||!g6every(st,'chk',t,0.2))return;
  if(v<4.5&&v>0)mwarn(p,st,'vin','VIN is '+fmtV(v)+' V: the board needs 5-12 V (the modem draws 2 A peaks when it transmits).')},
 drive:(p,st,pin)=>{if(pin=='TXD')return st.on?1:null;if(pin=='RI')return st.on?1:null;return null},
 moving:(p,st)=>st.on,
 ins:p=>{const st=devOf(p),r=a76Reg(p,st);return `<span>SIM card</span>${svSel(p,'sim',[['inserted','inserted'],['none','none']],'inserted')}<span>network</span>${svSel(p,'net',[['home','home network'],['roaming','roaming'],['none','no coverage']],'home')}`
  +numIn(p,'csq','signal (CSQ)',0,31,1,20,'')+`<span>SMS from the phone</span>${svSel(p,'smsIn',['none','STATUS','PUMP ON','PUMP OFF','RESET ALARM'],'none')}<span>phone number</span><input type="text" data-sv="from" value="${(p.attrs||{}).from||'+919876543210'}" style="width:110px">`
  +`<span>VIN 5-12 V and GND; TXD to the board's RX, RXD to its TX (115200 8N1). Wait for *ATREADY: 1, then AT+CREG? until 0,1. SMS: AT+CMGF=1, AT+CMGS="+91...", the text, then Ctrl-Z (1Ah). Now: ${st.on?(st.ready?(r==1?'registered (home)':r==5?'registered (roaming)':'searching'):'starting'):'off'}${st.out.length?'. Sent: '+st.out.slice(-3).map(m=>m.to+' "'+m.text.slice(0,40)+'"').join('; '):''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=st.on,W=mm6(56),H=mm6(48),r=on?a76Reg(p,st):0,tt=devNow();
  // the blue board (x -26..415, y -60..318): the header on the left, the regulator, the SIM holder, the module, the antenna connectors, the lamps
  let s=a6defs(u)+a6board(u,-26,-60,W,H,'wblue',8)
   +a6trace('M0 0H40V-20H120M0 20H60V40H150M0 40H70V60H150M0 60H80V140H150M0 80H44V200M0 100H50V210M0 120H56V220M200 -30V40M300 -30V40M380 -20V60')
   +['VIN','GND','TXD','RXD','PWRKEY','DTR','RI','GND'].map((n,i)=>a6hdr(u,0,i*20)+a6silk(14,i*20+3,n,6.6,'start','#eaf2ff')).join('')
   +a6ind(u,90,190,44,'4R7')+a6dpak(u,46,236,44,30,'MP2307',3)+a6ecap(u,28,288,mm6(2.5),'#1d1f24','#c8cbd0')+a6smdcap(u,142,252,26,['220','10V'])
   // the nano SIM holder (metal, hinged)
   +`<rect x="96" y="-44" width="${mm6(14)}" height="${mm6(16)}" rx="3" fill="url(#a6tin${u})" stroke="#7b838b"/><rect x="104" y="-36" width="${mm6(14)-16}" height="${mm6(16)-26}" rx="2" fill="none" stroke="#8d959c" stroke-dasharray="3 2"/>`
   +a6silk(96+mm6(7),-44+mm6(8),'SIM',9,'middle','#59616a')+a6silk(96+mm6(7),-44+mm6(8)+12,'nano',6,'middle','#59616a')
   // the A7670C (24 x 24 mm LCC): its edge pads, the can, the white label with the red logo, the model, a QR code
   +`<g transform="translate(200 90)">`+[...Array(14)].map((_,i)=>`<rect x="${6+i*13}" y="-4" width="6" height="7" fill="url(#a6au${u})"/><rect x="${6+i*13}" y="${mm6(24)-3}" width="6" height="7" fill="url(#a6au${u})"/><rect x="-4" y="${6+i*13}" width="7" height="6" fill="url(#a6au${u})"/><rect x="${mm6(24)-3}" y="${6+i*13}" width="7" height="6" fill="url(#a6au${u})"/>`).join('')
   +`<rect x="0" y="0" width="${mm6(24)}" height="${mm6(24)}" rx="3" fill="url(#a6tin${u})" stroke="#6f777f"/><rect x="10" y="10" width="${mm6(24)-20}" height="${mm6(24)-20}" rx="2" fill="#f6f5f0"/>`
   +`<rect x="18" y="18" width="34" height="20" fill="#d22630"/><text x="35" y="32" fill="#fff" font-size="8.5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">SIM</text><text x="58" y="32" fill="#d22630" font-size="10" font-family="Arial, sans-serif" font-weight="700">Com</text>`
   +`<text x="18" y="62" fill="#222" font-size="15" font-family="Arial, sans-serif" font-weight="700">A7670C</text>`
   +[0,1,2,3,4].map(i=>`<rect x="18" y="${74+i*11}" width="${[110,96,118,88,100][i]}" height="3.4" fill="#5a5d62" opacity=".75"/>`).join('')
   +`<rect x="126" y="112" width="40" height="40" fill="#fff" stroke="#333" stroke-width=".8"/>`+[...Array(36)].map((_,k)=>g5r(k,3)>.5?`<rect x="${128+(k%6)*6}" y="${114+Math.floor(k/6)*6}" width="6" height="6" fill="#222"/>`:'').join('')
   +`<text x="18" y="170" fill="#555" font-size="7" font-family="Arial, sans-serif">CE</text></g>`
   // MAIN antenna SMA (gold hex nut, rubber antenna pointing up and back), the GPS and BT U.FL connectors, labels
   +`<polygon points="372,-22 386,-30 400,-22 400,-6 386,2 372,-6" fill="url(#a6au${u})" stroke="#8a6a20"/><circle cx="386" cy="-14" r="6" fill="#d8b85a" stroke="#8a6a20"/>`
   +`<path d="M386 -20L420 -230" stroke="#101113" stroke-width="22" stroke-linecap="round"/><path d="M386 -20L420 -230" stroke="#3a3d42" stroke-width="10" stroke-linecap="round" opacity=".6" transform="translate(-4 0)"/>`
   +[0,1,2,3].map(i=>`<path d="M${389+i*1.4} ${-60-i*8}l12 -2" stroke="#2b2e33" stroke-width="2"/>`).join('')
   +[[300,26,'GPS_ANT'],[300,58,'BT_ANT']].map(([x,y,n])=>`<circle cx="${x}" cy="${y}" r="7" fill="url(#a6au${u})" stroke="#7a5a18"/><circle cx="${x}" cy="${y}" r="2.4" fill="#e9d38a"/>`+a6silk(x+12,y+3,n,6,'start','#eaf2ff')).join('')
   +a6silk(380,12,'MAIN_ANT',6,'middle','#eaf2ff')
   +a6silk(402,150,'SIMCOM A767X',10,'middle','#eaf2ff',90)
   +[0,1,2,3,4,5].map(i=>(i%2?a6cap(u,158,104+i*26,18,9):a6res(u,158,104+i*26,18,9,['102','472','103'][i>>1]))).join('')+[0,1,2,3].map(i=>a6res(u,92+i*24,52,18,9,['000','222','103','10K'][i])).join('')
   +[0,1,2].map(i=>a6cap(u,236+i*26,52,18,9)).join('')+a6sot(u,250,20,false,'')+a6sot(u,206,22,true,'')+a6res(u,100,148,9,18,'',false)+a6cap(u,116,148,9,18,false)
   +a6led(u,40,170,13,7,'#ff3a2a',st.on||a76V(p)>=4.5)+a6silk(58,176,'POWER',6,'start','#eaf2ff');
  // the NET lamp blinks as the data sheet says (searching / registered); radio waves while an SMS goes out; the last SMS
  const per=r==1||r==5?3.064:0.864,netOn=on&&((tt-(st.t0||0))%per)<0.064;
  s+='<!--~-->'+a6led(u,40,148,13,7,'#3aa0ff',netOn)+a6silk(58,154,'NET',6,'start','#eaf2ff');
  if(st.sending){const k=(tt*2)%1;for(let i=0;i<3;i++){const a=(k+i/3)%1;s+=`<path d="M${420-30*a} ${-246-40*a}a${36+60*a} ${36+60*a} 0 0 1 ${60+120*a} 0" fill="none" stroke="#7fe6ff" stroke-width="2.4" opacity="${(1-a).toFixed(2)}"/>`}}
  const last=st.out[st.out.length-1];if(last&&tt-last.t<4)s+=`<g><rect x="150" y="-128" width="200" height="40" rx="10" fill="#e9fbe9" stroke="#3a9a4a"/><text x="160" y="-112" fill="#1d5a28" font-size="8" font-family="Arial, sans-serif" font-weight="700">SMS to ${last.to}</text><text x="160" y="-98" fill="#20262c" font-size="8" font-family="Arial, sans-serif">${last.text.slice(0,38).replace(/[<&]/g,'')}</text></g>`;
  if(run&&M&&st.on)s+=svState(p,200,-74,st.ready?(r==1?'registered':r==5?'roaming':'searching')+' · CSQ '+(r==1||r==5?sv(p,'csq',20):99):'starting');
  return s},
 box:[-28,-260,470,580],pins:{VIN:[0,0],GND:[0,20],TXD:[0,40],RXD:[0,60],PWRKEY:[0,80],DTR:[0,100],RI:[0,120],'GND.2':[0,140]},
 links:()=>[['GND','GND.2']],
 cat:'A7670C 4G LTE modem (UART, AT commands, SMS)',wk:'board-a7670c'});

// ================= Ra-02 LoRa =================
// ---------- Ai-Thinker Ra-02 (Semtech SX1278, 410-525 MHz) on its adapter board (the user's photo: the blue board with two rows of eight pins, the
// metal can with the IPEX socket, the antenna on a pigtail). 28 x 23 mm (from the photo), drawn 1:1; the antenna shortened.
// CHECKED 21 Dec 2026 against the SX1276/77/78/79 data sheet (Semtech rev. 7) and the Ra-02 specification (Ai-Thinker): VDD 1.8-3.7 V (3.9 V
//   absolute); SPI mode 0, up to 10 MHz, NSS low for each access, first byte = wnr (bit 7) + address, then data, the address steps on (the FIFO at 00h
//   does not); RegOpMode 01h: bit 7 LongRangeMode (LoRa; changed only in SLEEP: here also by the write that selects SLEEP, as the common libraries do), mode 0 SLEEP, 1 STDBY, 3 TX, 5 RXCONTINUOUS, 6 RXSINGLE, 7 CAD (reset
//   09h); RegFrf 06h-08h (6C8000h = 434 MHz, F = Frf x 32 MHz / 2^19); RegPaConfig 09h (bit 7 PaSelect: the Ra-02 only has PA_BOOST wired);
//   RegFifoAddrPtr 0Dh, RegFifoTxBaseAddr 0Eh (80h), RegFifoRxBaseAddr 0Fh (00h), RegFifoRxCurrentAddr 10h, RegIrqFlagsMask 11h, RegIrqFlags 12h
//   (7 RxTimeout, 6 RxDone, 5 PayloadCrcError, 4 ValidHeader, 3 TxDone, 2 CadDone, 0 CadDetected; write 1 to clear), RegRxNbBytes 13h,
//   RegPktSnrValue 19h (SNR x 4, signed), RegPktRssiValue 1Ah (RSSI = -164 + value on the 433 MHz port), RegModemConfig1 1Dh (BW in bits 7-4: 7 =
//   125 kHz, CR in 3-1, implicit header in 0; reset 72h), RegModemConfig2 1Eh (SF in 7-4, reset 70h = SF7; bit 2 RxPayloadCrcOn), RegPreamble 20h-21h
//   (8), RegPayloadLength 22h, RegModemConfig3 26h (bit 3 LowDataRateOptimize), RegSyncWord 39h (12h), RegDioMapping1 40h (DIO0 bits 7-6: 00 RxDone,
//   01 TxDone, 10 CadDone), RegVersion 42h = 12h; TX sends RegPayloadLength bytes from FifoTxBaseAddr, then TxDone and back to STDBY; the FIFO is
//   cleared in SLEEP; the time on air from the formula in section 4.1.1.7; RESET low for 100 us resets the chip (ready 5 ms later).
//   Assumed: the other end is either another Ra-02 in the circuit (with the same frequency, SF, bandwidth and sync word) or the far node of the
//   inspector (a gateway that answers "ACK <n>" 300 ms after each packet, or a sensor node that sends a reading every 5 s); received packets come
//   with the RSSI and SNR set there; the channel is free (no collisions); CAD sees a packet only while one is on the air.
const RA_BW=[7.8e3,10.4e3,15.6e3,20.8e3,31.25e3,41.7e3,62.5e3,125e3,250e3,500e3];
function raReset(st){const r=new Uint8Array(128);r[1]=0x09;r[6]=0x6C;r[7]=0x80;r[9]=0x4F;r[0x0A]=0x09;r[0x0B]=0x2B;r[0x0C]=0x20;r[0x0E]=0x80;r[0x1D]=0x72;r[0x1E]=0x70;r[0x1F]=0x64;r[0x21]=0x08;r[0x22]=0x01;r[0x23]=0xFF;r[0x26]=0x04;r[0x39]=0x12;r[0x42]=0x12;
 st.r=r;st.fifo=new Uint8Array(256);st.ptr=0;st.mode=1;st.txEnd=null;st.air=null;st.tok=(st.tok||0)+1}
const raCfg=st=>{const r=st.r;return{lora:!!(r[1]&0x80),f:((r[6]<<16)|(r[7]<<8)|r[8])*32e6/524288,bw:RA_BW[(r[0x1D]>>4)&15]||125e3,cr:(r[0x1D]>>1)&7,ih:r[0x1D]&1,sf:Math.max(6,Math.min(12,r[0x1E]>>4)),crc:(r[0x1E]>>2)&1,pre:(r[0x20]<<8)|r[0x21],sync:r[0x39],ldro:(r[0x26]>>3)&1,boost:r[9]>>7}};
// time on air of a LoRa packet of n bytes (Semtech section 4.1.1.7)
function raToa(c,n){const ts=Math.pow(2,c.sf)/c.bw,de=c.ldro||ts>0.016?1:0,cr=Math.max(1,c.cr),sym=8+Math.max(Math.ceil((8*n-4*c.sf+28+16*c.crc-20*c.ih)/(4*(c.sf-2*de)))*(cr+4),0);return (c.pre+4.25)*ts+sym*ts}
const raSame=(a,b)=>Math.abs(a.f-b.f)<a.bw*0.25&&a.sf===b.sf&&a.bw===b.bw&&a.sync===b.sync&&a.ih===b.ih;
function raDio(p,st){drvDirty();g7kick(p,'DIO0',simNow())}
// a packet arrives at a listening module
function raRecv(p,st,bytes,rssi,snr){const r=st.r;if(!(r[1]&0x80)||(st.mode!==5&&st.mode!==6))return false;const base=r[0x0F];
 bytes.forEach((b,i)=>st.fifo[(base+i)&255]=b);r[0x10]=base;r[0x13]=bytes.length;r[0x19]=(Math.round(snr*4))&255;r[0x1A]=clamp(Math.round(rssi+164),0,255);
 r[0x12]|=0x50;st.rx++;st.last={dir:'in',txt:String.fromCharCode(...bytes).replace(/[^\x20-\x7e]/g,'.'),t:simNow()};if(st.mode===6){st.mode=1;r[1]=(r[1]&0xF8)|1;st.tok++}raDio(p,st);ver++;return true}
// the far node of the inspector: what it does when it hears a packet, and the sensor node's own packets
function raFar(p,st,bytes){const k=(p.attrs||{}).peer||'gateway';st.heard.push({t:simNow(),txt:String.fromCharCode(...bytes).replace(/[^\x20-\x7e]/g,'.')});if(st.heard.length>20)st.heard.shift();
 if(k=='gateway'){st.acks++;const ack=g7str('ACK '+st.acks),c=raCfg(st),air=raToa(c,ack.length);sAt((0.3+air)*1e6,()=>{raRecv(p,st,ack,sv(p,'rssi',-70),sv(p,'snr',9))})}}
function raSensorNode(p,st,tok){if(st.ptok!==tok||!M||!run)return;if((p.attrs||{}).peer==='sensor'&&devPower(p).on){st.nseq++;const t=(24+2*Math.sin(simNow()/20)).toFixed(1),m=g7str('N2,'+st.nseq+',T='+t+',H='+Math.round(55+5*Math.sin(simNow()/30)));
  sAt(raToa(raCfg(st),m.length)*1e6,()=>{if(st.ptok===tok)raRecv(p,st,m,sv(p,'rssi',-70),sv(p,'snr',9))})}
 sAt(5e6,()=>raSensorNode(p,st,tok))}
function raMode(p,st,v){const r=st.r,old=r[1],t=simNow();
 if((v&0x80)!==(old&0x80)&&(old&7)!==0&&(v&7)!==0){   // allowed in SLEEP, or by the write that puts the chip to sleep (80h: what the libraries do)
 mwarn(p,st,'lrm','LongRangeMode (RegOpMode bit 7) was changed outside SLEEP: the chip ignores it. Write 80h (LoRa + SLEEP) first, then 81h (STDBY).');v=(v&0x7F)|(old&0x80)}
 r[1]=v;const m=v&7;if(m===st.mode)return;st.mode=m;st.tok++;const tok=st.tok;
 if(m===0)st.fifo.fill(0);
 if(m===3){const c=raCfg(st);if(!c.lora){mwarn(p,st,'fsk','TX in FSK mode: this model speaks LoRa only. Set LongRangeMode (RegOpMode = 80h in SLEEP) first.');return}
  const n=r[0x22]||1,base=r[0x0E],bytes=[...Array(n)].map((_,i)=>st.fifo[(base+i)&255]),air=raToa(c,n);st.air={t,end:t+air,n};st.tx++;st.last={dir:'out',txt:String.fromCharCode(...bytes).replace(/[^\x20-\x7e]/g,'.'),t};ver++;
  if(!c.boost)mwarn(p,st,'rfo','RegPaConfig bit 7 (PaSelect) is 0: the Ra-02 only has the PA_BOOST output connected to its antenna, so almost nothing is sent (the far node does not hear it). Write 8Fh (or more) to RegPaConfig (09h).');
  if(c.f<410e6||c.f>525e6)mwarn(p,st,'band','the frequency is '+(c.f/1e6).toFixed(3)+' MHz: the Ra-02 works from 410 to 525 MHz (433 MHz in India: 433.05-434.79 MHz).');
  sAt(air*1e6,()=>{if(st.tok!==tok)return;r[0x12]|=0x08;st.mode=1;r[1]=(r[1]&0xF8)|1;st.air=null;raDio(p,st);ver++;
   for(const q of parts)if(q!==p&&q.type=='ra02'&&devPower(q).on){const qs=devOf(q);if(raSame(raCfg(qs),c))raRecv(q,qs,bytes,-40,10)}
   if(c.boost&&(p.attrs||{}).peer!=='none'&&raSame(c,raCfg(st)))raFar(p,st,bytes)})}
 if(m===6){const c=raCfg(st),to=(((r[0x1E]&3)<<8)|r[0x1F])*Math.pow(2,c.sf)/c.bw;sAt(to*1e6,()=>{if(st.tok!==tok||st.mode!==6)return;r[0x12]|=0x80;st.mode=1;r[1]=(r[1]&0xF8)|1;raDio(p,st);ver++})}
 if(m===7){const c=raCfg(st),busy=parts.some(q=>q.type=='ra02'&&q!==p&&devOf(q).air&&raSame(raCfg(devOf(q)),c));sAt(2*Math.pow(2,c.sf)/c.bw*1e6,()=>{if(st.tok!==tok)return;r[0x12]|=0x04|(busy?1:0);st.mode=1;r[1]=(r[1]&0xF8)|1;raDio(p,st);ver++})}
 ver++}
function raWrite(p,st,a,v){const r=st.r;
 if(a===0){st.fifo[st.ptr]=v;st.ptr=(st.ptr+1)&255;return}
 if(a===1)return raMode(p,st,v);
 if(a===0x12){r[0x12]&=~v;raDio(p,st);return}
 if(a===0x0D){st.ptr=v;return}
 if(a===0x42||a===0x10||a===0x13||(a>=0x14&&a<=0x1C))return;   // read-only
 if((a===6||a===7||a===8)&&st.mode!==0&&st.mode!==1)mwarn(p,st,'frf','the frequency (RegFrf) was written while the radio is receiving or sending: write it in SLEEP or STDBY.');
 r[a]=v;if(a===0x40)raDio(p,st)}
function raRead(st,a){if(a===0)return st.fifo[st.ptr];if(a===0x0D)return st.ptr;if(a===0x1B)return 164-120;return st.r[a]}
regSpi('ra02',{drives:1,name:'Ra-02 LoRa module (SX1278)',vmin:1.8,vmax:3.7,vabs:3.9,vccPin:'3V3',attrs:{peer:'gateway',rssi:'-70',snr:'9'},group:'Communication',pos:[420,240],
 spi:{sck:'SCK',mosi:'MOSI',miso:'MISO',cs:'NSS',csActive:0,modes:[0],maxHz:()=>10e6},
 state:()=>{const st={tx:0,rx:0,heard:[],acks:0,nseq:0,ptok:0,last:null,byte:0,addr:0,wr:0,rst:false};raReset(st);return st},
 csOn:(p,st)=>{st.byte=0},
 reply(p,st,o){if(o.bits!==8){mwarn(p,st,'bits','the SPI frames are '+o.bits+' bits: the SX1278 takes 8-bit frames (address, then data bytes).');return null}if(st.rst)return 0;return st.byte===0?0:st.wr?0:raRead(st,st.addr)},
 recv(p,st,w,o){if(o.bits!==8||st.rst)return;if(st.byte===0){st.addr=w&0x7F;st.wr=w>>7}else{if(st.wr)raWrite(p,st,st.addr,w);else if(st.addr===0)st.ptr=(st.ptr+1)&255;if(st.addr!==0)st.addr=(st.addr+1)&0x7F}st.byte++},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on){st.on=false;raReset(st)}return}if(!st.on){st.on=true;raReset(st);st.ptok++;raSensorNode(p,st,st.ptok)}
  const rs=lvl(p.id+':RST');if(rs===0&&!st.rst){st.rst=true;raReset(st);drvDirty()}else if(rs!==0&&st.rst){st.rst=false}
  if((p.attrs||{}).peer!==st.peerK){st.peerK=(p.attrs||{}).peer;st.ptok++;raSensorNode(p,st,st.ptok)}},
 drive:(p,st,pin)=>{if(!devPower(p).on)return null;if(pin==='DIO0'){const m=st.r[0x40]>>6,f=st.r[0x12]&~st.r[0x11],b=[0x40,0x08,0x04,0][m];return b&&(f&b)?1:0}if(pin.startsWith('DIO'))return 0;return null},
 links:()=>[['GND','GND.2'],['GND','GND.3'],['GND','GND.4']],
 moving:(p,st)=>!!st.air||st.mode===5,
 ins:p=>{const st=devOf(p),c=raCfg(st);return `<span>the far node</span>${svSel(p,'peer',[['gateway','a gateway: answers ACK n'],['sensor','a sensor node: sends every 5 s'],['none','nobody']],'gateway')}`+numIn(p,'rssi','RSSI there',-140,-20,1,-70,'dBm')+numIn(p,'snr','SNR',-20,15,0.5,9,'dB')
  +`<span>3V3 (3.3 V only: 5 V destroys it) and GND; SCK, MISO, MOSI to the SPI pins, NSS to a GPIO (low while talking), RST to a GPIO (high), DIO0 to an input (RxDone / TxDone). Check RegVersion (42h) = 12h. Set up in SLEEP: 80h to RegOpMode, the frequency (433 MHz: 6C 40 00 in 06h-08h), RegPaConfig = 8Fh (PA_BOOST), then STDBY (81h). Send: the bytes to the FIFO from 80h, RegPayloadLength, RegOpMode = 83h, wait for TxDone. Now ${(c.f/1e6).toFixed(3)} MHz, SF${c.sf}, ${c.bw/1e3} kHz, ${st.tx} sent, ${st.rx} received${st.heard.length?'; the far node heard "'+st.heard[st.heard.length-1].txt+'"':''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,tt=devNow(),c=raCfg(st),X=100-mm6(8.5),Y=70-mm6(8);
  // the blue 28 x 23 mm adapter board (x -12..208, y -16..165): two rows of 8 pads, the module's can (17 x 16 mm) with its castellated edges and IPEX
  // socket, the pigtail to the antenna
  let s=a6defs(u)+a6board(u,-12,-16,mm6(28),mm6(23),'blue',6)
   +a6trace('M0 20H30M0 40H30M0 60H30M0 80H30M0 100H30M0 120H30M200 20H170M200 40H170M200 60H170M200 80H170M200 100H170M200 120H170')
   +['GND','3.3V','RST','DIO0','DIO1','DIO2','DIO3','GND'].map((n,i)=>a6pad(u,0,i*20,true,i==0,false)+a6silk(9,i*20+2.5,n,5.6,'start','#eaf2ff')).join('')
   +['GND','NSS','MOSI','MISO','SCK','DIO4','DIO5','GND'].map((n,i)=>a6pad(u,200,i*20,true,i==0,false)+a6silk(191,i*20+2.5,n,5.6,'end','#eaf2ff')).join('')
   +`<rect x="${X+2}" y="${Y+3}" width="${mm6(17)}" height="${mm6(16)}" rx="3" fill="#000" opacity=".25"/><rect x="${X}" y="${Y}" width="${mm6(17)}" height="${mm6(16)}" rx="3" fill="url(#a6tin${u})" stroke="#6f777f"/>`
   +`<rect x="${X+6}" y="${Y+6}" width="${mm6(17)-12}" height="${mm6(16)-12}" rx="2" fill="none" stroke="#fff" stroke-opacity=".45"/>`
   +[...Array(8)].map((_,i)=>`<rect x="${X-4}" y="${Y+6+i*15.5}" width="8" height="7" fill="url(#a6au${u})"/><rect x="${X+mm6(17)-4}" y="${Y+6+i*15.5}" width="8" height="7" fill="url(#a6au${u})"/>`).join('')
   +`<text x="104" y="58" fill="#7d858d" font-size="9" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">Ai-Thinker</text><text x="104" y="76" fill="#6f777f" font-size="13" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">Ra-02</text><text x="104" y="90" fill="#7d858d" font-size="7" text-anchor="middle" font-family="Arial, sans-serif">LoRa SX1278</text>`
   +`<circle cx="140" cy="24" r="14" fill="#9aa2aa" opacity=".35"/>`
   +`<rect x="42" y="11" width="14" height="14" rx="2" fill="url(#a6au${u})" stroke="#7a5a18"/><circle cx="49" cy="18" r="3.4" fill="#e9d38a" stroke="#7a5a18"/>`
   +a6wire('M49 18C49 -18 -4 -30 -30 -52',"#1b1c1e",3.4)+`<g transform="translate(-36 -56) rotate(-35)"><rect x="-10" y="-8" width="20" height="16" rx="2" fill="url(#a6au${u})" stroke="#7a5a18"/><rect x="-7" y="-80" width="14" height="74" rx="7" fill="url(#a6cylk${u})"/></g>`
   +[[40,152],[156,152]].map(([x,y])=>`<rect x="${x}" y="${y-4}" width="${14}" height="8" fill="url(#a6tin${u})"/>`).join('')+a6res(u,70,148,16,8,'103')+a6cap(u,98,148,16,8)+a6res(u,126,148,16,8,'103');
  s+='<!--~-->';
  if(run&&M&&on){if(st.air){const k=(tt*3)%1;for(let i=0;i<3;i++){const a=(k+i/3)%1;s+=`<path d="M${-70-20*a} ${-110-14*a}a${22+40*a} ${22+40*a} 0 0 1 ${44+80*a} 0" fill="none" stroke="#ffb547" stroke-width="2.2" opacity="${(1-a).toFixed(2)}" transform="rotate(-35 -40 -100)"/>`}}
   if(st.last&&tt-st.last.t<1.5)s+=`<g><rect x="10" y="-60" width="170" height="20" rx="8" fill="${st.last.dir=='out'?'#fff4e0':'#e6f6ff'}" stroke="${st.last.dir=='out'?'#d08a1a':'#2a8ad0'}"/><text x="18" y="-47" fill="#222" font-size="7.5" font-family="Arial, sans-serif">${st.last.dir=='out'?'sent':'got'}: ${st.last.txt.slice(0,28).replace(/[<&]/g,'')}</text></g>`;
   s+=svState(p,96,-24,['sleep','standby','FS TX','TX','FS RX','listening','RX single','CAD'][st.mode]+' · SF'+c.sf+' '+(c.f/1e6).toFixed(1)+' MHz')}
  return s},
 box:[-80,-180,302,350],pins:{GND:[0,0],'3V3':[0,20],RST:[0,40],DIO0:[0,60],DIO1:[0,80],DIO2:[0,100],DIO3:[0,120],'GND.3':[0,140],'GND.2':[200,0],NSS:[200,20],MOSI:[200,40],MISO:[200,60],SCK:[200,80],DIO4:[200,100],DIO5:[200,120],'GND.4':[200,140]},
 cat:'Ra-02 LoRa module 433 MHz (SX1278, SPI)',wk:'board-ra02'});
