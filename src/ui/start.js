// ---------- start-up
let EXCUR=0;   // the example in use (index into EXS; -1: a blank project, a lab or a loaded file). Examples are opened from the Community page (?example=id).
const e0=EXS[0];FW={name:e0.id+'.bin',bytes:b64(e0.b64),src:e0.src,dirty:false,used:b64(e0.b64).length};
setCode(FW.src);setView(matchMedia('(max-width:900px)').matches?'circuit':'split');showFile('c');setDock('serial');initS();draw();chips();
fetch(API+'/health').then(r=>r.json()).then(j=>{if(j&&j.ok){CAN=true;chips();noteUpdate()}}).catch(()=>{});
