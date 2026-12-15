// Blue Pill page controls added for the course (15 Dec 2026): the "chip temperature" slider in the bar under the board sets the die
// temperature that the STM32F103's ADC temperature sensor (channel 16) measures. It works while running; it is not shown on the LPC1768.
const {load}=require('./harness');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
(async()=>{
 const T=await load();T.ev('HTMLCanvasElement.prototype.getContext=function(){return null}');
 T.ev('setBoard("bluepill")');T.ev('sel=null;draw()');
 ck('Blue Pill: the bar under the board shows a "chip temperature" slider (-40 to 105 C, 25 C at first)',T.ev('!!document.querySelector("#insp input[data-ct]")')&&T.ev('document.querySelector("#insp input[data-ct]").min')=='-40'&&T.ev('document.querySelector("#insp input[data-ct]").max')=='105'&&T.ev('$("ctv").textContent')=='25 °C',T.ev('$("insp").innerHTML'));
 ck('the chip reads 25 C by default (HOST.dieTemp)',T.ev('HOST.dieTemp()')===25,T.ev('HOST.dieTemp()'));
 T.ev('(g=>{g.value="60";g.dispatchEvent(new Event("input",{bubbles:true}))})(document.querySelector("#insp input[data-ct]"))');
 ck('moving the slider to 60 sets the chip temperature and its label',T.ev('HOST.dieTemp()')===60&&T.ev('$("ctv").textContent')=='60 °C',T.ev('HOST.dieTemp()')+' '+T.ev('$("ctv").textContent'));
 T.ev('sel={k:"p",id:parts[0].id};draw();sel=null;draw()');
 ck('the slider keeps its value when the bar is drawn again',T.ev('document.querySelector("#insp input[data-ct]").value')=='60',T.ev('document.querySelector("#insp input[data-ct]")&&document.querySelector("#insp input[data-ct]").value'));
 T.ev('run=true;barKey="";bar()');
 T.ev('(g=>{g.value="-10";g.dispatchEvent(new Event("input",{bubbles:true}))})(document.querySelector("#insp input[data-ct]"))');
 ck('while running (circuit locked) the slider is still there and still works',/locked/.test(T.ev('$("insp").textContent'))&&T.ev('HOST.dieTemp()')===-10,T.ev('HOST.dieTemp()'));
 T.ev('run=false;barKey="";bar()');
 T.ev('setBoard("lpc1768")');T.ev('sel=null;draw()');
 ck('LPC1768: no chip temperature slider (its ADC has no temperature sensor)',!T.ev('!!document.querySelector("#insp input[data-ct]")'),T.ev('$("insp").innerHTML'));
 console.log(`${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
