// ---------- debugger, tools (Keil's Debug menu and Toolbox): the Memory Map (what answers where on this chip, from the chip model itself),
// the Toolbox (buttons that run debugger commands: DEFINE BUTTON "label", "command" / KILL BUTTON n) and the Debug Settings dialog.
// ---- Memory Map
function dxMmapHtml(){if(!M)return'<p class="dbe">Start debugging to see the memory map.</p>';const c=M.cfg,j=hwSvd(),R=[];
 const add=(lo,size,what,acc)=>R.push({lo:lo>>>0,hi:(lo+size-1)>>>0,size,what,acc});
 add(c.flashBase,c.flashSize,'Flash: the program',M.flashWr?'read · run · writes go to the flash controller':'read · run · writes are ignored');
 if(c.flashAlias!=null&&c.flashAlias>=0&&c.flashAlias!==c.flashBase)add(c.flashAlias,c.flashSize,'The flash again (the chip boots from here)','read · run');
 add(c.ramBase,c.ramSize,'SRAM','read · write · run');for(const b of M.banks)add(b.base,b.size,'SRAM','read · write · run');
 if(c.bitband!==false){add(0x22000000,0x2000000,'Bit-band alias of 0x20000000-0x200FFFFF: one word per bit','read · write');add(0x42000000,0x2000000,'Bit-band alias of the peripherals 0x40000000-0x400FFFFF: one word per bit','read · write')}
 // blocks the SVD file does not name: the STM32s' system memory (flash-f1.js, flash-f4.js)
 const SYSM={0x1FFFF000:'System memory and option bytes (flash size, unique ID)',0x1FFF7800:'System memory: OTP, unique ID, flash size',0x1FFFC000:'Option bytes'};
 for(const g of M.regions){const ps=j?j.p.filter(p=>p.b>=g.lo&&p.b<g.hi):[];add(g.lo,g.hi-g.lo,ps.length?ps.map(p=>p.n).join(', ')+(ps.length===1?' · '+ps[0].d:''):SYSM[g.lo]||'registers of the chip',SYSM[g.lo]&&!ps.length?'read · writes are ignored':'read · write')}
 for(const [lo,hi,n] of c.unmodelled||[])add(lo,hi-lo,n+': not simulated (reads 0, writes are ignored)','—');
 add(0xE0000000,0x1000,'ITM: instrumentation trace (Debug (printf))','read · write');add(0xE0001000,0x1000,'DWT: the cycle counter','read · write');add(0xE000E000,0x1000,'System Control Space: NVIC, SysTick, SCB, MPU','read · write (privileged code)');
 for(const [lo,hi] of c.busErr||[])add(lo,hi-lo,'Nothing here on this chip','a BusFault');
 R.sort((a,b)=>a.lo-b.lo);const sz=n=>n>=1048576&&n%1048576===0?n/1048576+' MB':n>=1024&&n%1024===0?n/1024+' KB':n+' B';
 return'<div class="hwbar"><span class="mu">'+escH(BRD.status.split(' · ')[0])+': what answers where, from the simulated chip itself</span></div><table class="vt mmap"><thead><tr><th>Start</th><th>End</th><th>Size</th><th>What</th><th>Access</th></tr></thead><tbody>'
  +R.map(r=>'<tr><td class="mono">'+hwH(r.lo)+'</td><td class="mono">'+hwH(r.hi)+'</td><td>'+sz(r.size)+'</td><td>'+escH(r.what)+'</td><td>'+escH(r.acc)+'</td></tr>').join('')+'</tbody></table>'
  +'<p class="rgn">Below 0x40000000, an address not listed has nothing behind it: a read there is a BusFault at once (the address in BFAR), a write a BusFault a little later (imprecise, through the write buffer). '
  +'From 0x40000000 up, an address not listed '+(c.periphBusErr?'is a BusFault too.':'reads 0 and ignores writes'+((c.busErr||[]).length?', except the range marked "a BusFault".':'.'))+' An instruction fetch from 0x40000000-0x5FFFFFFF or from 0xE0000000 up is a MemManage fault (execute never). When the MPU is on, it can forbid more (Peripherals › Memory Protection Unit).</p>'}
// ---- Toolbox: "Update Windows", then the buttons made with DEFINE BUTTON (kept in this browser)
let DXB=[];try{DXB=JSON.parse(localStorage.getItem('pf-dbg-tools')||'[]').filter(b=>b&&typeof b.l=='string'&&typeof b.c=='string')}catch(e){DXB=[]}
const dxBtnSave=()=>{try{localStorage.setItem('pf-dbg-tools',JSON.stringify(DXB))}catch(e){}};
function dxTboxHtml(){return'<div class="tbox"><button type="button" class="gh" data-tb="0" title="Read every window again from the chip">Update Windows</button>'
 +DXB.map((b,i)=>'<button type="button" class="gh" data-tb="'+(i+1)+'" title="Button '+(i+1)+': '+escH(b.c)+'">'+escH(b.l)+'</button>').join('')+'</div>'
 +'<p class="rgn">A button runs Command-window commands (several: separate them with ;). Add one: <b>DEFINE BUTTON "label", "command"</b>, for example DEFINE BUTTON "Step 10", "T 10". Remove one: <b>KILL BUTTON n</b>. Your buttons are kept in this browser.</p>'}
function dxTboxShow(){if(dwVis('tbox'))$('p-tbox').innerHTML=dxTboxHtml()}
$('p-tbox').addEventListener('click',e=>{const b=e.target.closest('button[data-tb]');if(!b)return;const i=+b.dataset.tb;
 if(i===0){dxCmdLog('(Update Windows)');if(DBG.on){dbgShow();dxShow()}return}const B=DXB[i-1];if(!B)return;for(const c of B.c.split(';').map(x=>x.trim()).filter(Boolean))dxCmd(c)});
// the two commands (called by dxCmd): DEFINE BUTTON "label", "command" and KILL BUTTON n
function dxBtnCmd(line){let m=line.match(/^DEFINE\s+BUTTON\s+"([^"]+)"\s*,\s*"([^"]*)"\s*$/i);
 if(m){if(!m[2].trim())throw Error('the command is empty');DXB.push({l:m[1],c:m[2]});dxBtnSave();dxTboxShow();return'Button '+DXB.length+' "'+m[1]+'" added to the Toolbox.'}
 m=line.match(/^KILL\s+BUTTON\s+(\d+)\s*$/i);if(m){const i=+m[1];if(i<1||i>DXB.length)throw Error('there is no button '+i+(DXB.length?' (1 to '+DXB.length+')':' (none defined)'));const b=DXB.splice(i-1,1)[0];dxBtnSave();dxTboxShow();return'Button "'+b.l+'" removed.'}
 return null}
// ---- Debug Settings
let dbgToMain=true;try{dbgToMain=localStorage.getItem('pf-dbg-main')!=='0'}catch(e){}
function dwSettings(){const bld=!!(FW&&FW.src!=null&&CAN);
 dwDlg('Debug Settings','<div class="dwset"><label><input type="checkbox" id="dsMain"'+(dbgToMain?' checked':'')+'> Run to main() when debugging starts (off: stay on the first instruction after reset)</label>'
  +'<fieldset'+(bld?'':' disabled')+'><legend>Debug build (a change builds again and starts the session again)</legend><label><input type="radio" name="dsOpt" value="O0"'+(DBG.opt==='O0'?' checked':'')+'> All variables (-O0): every variable can be seen</label><label><input type="radio" name="dsOpt" value="Os"'+(DBG.opt==='Os'?' checked':'')+'> Like Run (-Os): the same program as Run</label></fieldset>'
  +'<label><input type="checkbox" id="dsPwu"'+(DW.pwu?' checked':'')+'> Periodic Window Update: the windows follow the running program</label>'
  +'<label><input type="checkbox" id="dsProf"'+(DX.prof?' checked':'')+'> Execution Profiling: time and count in the code margin</label></div><p>Run to main(), the debug build and Periodic Window Update are kept in this browser; Execution Profiling is for this session.</p>','⚙');
 const d=document.querySelector('.dwdlg');d.addEventListener('change',e=>{const t=e.target;
  if(t.id==='dsMain'){dbgToMain=t.checked;try{localStorage.setItem('pf-dbg-main',t.checked?'1':'0')}catch(x){}}
  else if(t.id==='dsPwu'){DW.pwu=t.checked?1:0;dwRender();if(DW.pwu&&DBG.on)dbgShow()}
  else if(t.id==='dsProf'){if(!!DX.prof!==t.checked)dxProfToggle()}
  else if(t.name==='dsOpt'){d.querySelector('.dwx').click();srcSetOpt(t.value)}})}
