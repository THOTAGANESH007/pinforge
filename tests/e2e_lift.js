// The lift block (src/parts/lift.js) and its Community example lift_4floor, run in the page as a user would:
// the car follows the hoist motor's turns, the floor switches are pressed by the car, the door follows the servo, the program answers calls.
const {boot,ck}=require('./e2e_i2c');
const con=T=>T.ev('$("con").textContent');
const S=(T,js)=>JSON.parse(T.ev(`JSON.stringify((()=>{${js}})())`));
const st=T=>S(T,`const L=parts.find(p=>p.type=="lift"),s=devOf(L),sw=["sG","s1","s2","s3"].map(id=>lsDist(parts.find(q=>q.id==id))<=0?1:0).join("");
 const D=devOf(parts.find(p=>p.id=="lcd1")),row=r=>Array.from(D.dd.slice(r?0x40:0,(r?0x40:0)+16)).map(c=>String.fromCharCode(c)).join("");
 return {t:simT,car:liftCar(L),door:liftDoor(L),sw,w:Object.keys(s.w||{}),l0:row(0),l1:row(1)}`);
const tick=(T,secs,f)=>{const t=T.ev('simT')+secs;let i=0;for(;i<400000&&T.ev('simT')<t;i++){T.ev('fwTick()');if(f&&f(i))break}};
const press=(T,id,on)=>T.ev(`(()=>{const p=parts.find(q=>q.id=="${id}");p.down=${on};ver++})()`);
// send the car to floor f (0 = G) with its call button; the door must stay shut while the car moves
function trip(T,b,until){press(T,b,true);tick(T,0.25);press(T,b,false);let openMoving=0,last=st(T),n=0;
 tick(T,12,i=>{if(i%40)return false;const s=st(T);if(Math.abs(s.car-last.car)>5&&last.door>0.5&&s.door>0.5)openMoving++;last=s;n++;return until.test(con(T))});   // moved between two samples with the door open at both
 tick(T,0.6);return {s:st(T),openMoving,n}}
(async()=>{
 {const T=await boot('lift_4floor',0.6);let s=st(T);
  ck('lift_4floor: the program starts, sees the car at the ground floor and opens the door',/Lift ready at floor G/.test(con(T))&&Math.abs(s.car)<0.01&&s.sw=='1000'&&s.door>0.99,JSON.stringify(s)+con(T));
  ck('  the LCD shows "Floor G" and "Door open"',/^Floor G\s*$/.test(s.l0)&&/^Door open\s*$/.test(s.l1),JSON.stringify([s.l0,s.l1]));
  let r=trip(T,'b3',/arrived at floor 3/);s=r.s;
  ck('call on floor 3: the car goes up, passes floors 1 and 2 and stops at floor 3 (750 mm) with its switch pressed',/call at floor 3[\s\S]*going up[\s\S]*passing floor 1[\s\S]*passing floor 2[\s\S]*arrived at floor 3, door open/.test(con(T))&&Math.abs(s.car-750)<2&&s.sw=='0001',JSON.stringify(s)+con(T));
  ck('  the door was shut the whole way (no door warning from the lift) and opens at floor 3; the LCD shows "Floor 3"',s.w.length==0&&r.openMoving==0&&r.n>20&&s.door>0.99&&/^Floor 3/.test(s.l0)&&/^Door open/.test(s.l1),r.openMoving+' '+r.n+' '+JSON.stringify(s));
  T.ev('$("con").textContent=""');r=trip(T,'b1',/arrived at floor 1/);s=r.s;
  ck('call on floor 1: the car goes down past floor 2 and stops at floor 1 (250 mm)',/going down[\s\S]*passing floor 2[\s\S]*arrived at floor 1/.test(con(T))&&Math.abs(s.car-250)<2&&s.sw=='0100'&&r.openMoving==0,JSON.stringify(s)+con(T));
  T.ev('$("con").textContent=""');r=trip(T,'bG',/arrived at floor G/);s=r.s;
  ck('call on G: back to the ground floor, door open, no warnings from the lift (no pit, no overhead, no moving with the door open)',Math.abs(s.car)<2&&s.sw=='1000'&&s.door>0.99&&s.w.length==0&&r.openMoving==0,JSON.stringify(s)+con(T));}
 // the block itself: what turns the drum, the drawing and the box for 2 to 8 floors, the warnings
 {const T=await boot('lift_4floor',0.05);T.ev('stopSim()');
  const r=S(T,`const out={};for(const [mt,set] of [["dcmotor",s=>{s.deg=720}],["jgb37",s=>{s.deg=720}],["stepper",s=>{s.pos=8192}],["nema17",s=>{s.pos=6400}]]){
    applyCircuit({parts:[{id:"L",type:"lift",x:400,y:400,attrs:{floors:"8"}},{id:"m",type:mt,x:800,y:400}],wires:[]});const s=devOf(parts.find(p=>p.id=="m"));set(s);s.t=devNow();out[mt]=+liftCar(parts[0]).toFixed(2)}
   applyCircuit({parts:[{id:"L",type:"lift",x:400,y:400,attrs:{floors:"8",reverse:"yes"}},{id:"m",type:"nema17",x:800,y:400}],wires:[]});devOf(parts[1]).pos=3200;out.rev=+liftCar(parts[0]).toFixed(2);out.pit=devOf(parts[0]).hit;
   devOf(parts[1]).pos=-60000;out.top=+liftCar(parts[0]).toFixed(1);out.hit=devOf(parts[0]).hit;
   for(const n of ["2","5","8","9"]){parts[0].attrs.floors=n;out["n"+n]=[liftN(parts[0]),D.lift.boxOf(parts[0])[1],liftSvg(parts[0]).length>5000]}draw();return out`);
  ck('the block: 2 drum turns lift the car 2 x pi x 40 mm = 251.33 mm with a DC motor, the JGB37, the 28BYJ-48 and the NEMA 17',['dcmotor','jgb37','stepper','nema17'].every(k=>Math.abs(r[k]-251.33)<0.01),JSON.stringify(r));
  ck('  "motor forwards = car down" reverses it; below G the car rests on the pit buffer (-25 mm), above the top floor on the overhead stop (1775 mm)',r.rev==-25&&r.pit=='pit'&&r.top==1775&&r.hit=='top',JSON.stringify(r));
  ck('  2 to 8 floors (9 is held at 8); the part box grows with the floors so the whole building is the part',r.n2[0]==2&&r.n5[0]==5&&r.n8[0]==8&&r.n9[0]==8&&r.n8[1]<r.n5[1]&&r.n5[1]<r.n2[1]&&r.n2[2]&&r.n8[2],JSON.stringify(r));}
 process.exit(require('./e2e_i2c').fails?1:0)})();
