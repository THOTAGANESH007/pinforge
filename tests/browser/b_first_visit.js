// A new student's first visit in real Chrome (laptop and phone): the guest card, Google-only sign-in, the lessons, a blank project,
// Run building the code by itself, and a build error explained in plain words with its line marked.
// Not part of run-all.sh (needs Chrome, playwright-core and the ARM toolchain).   node tests/browser/b_first_visit.js
const {chromium}=require('playwright-core');const path=require('path');const cp=require('child_process');
const PORT=3700+Math.floor(Math.random()*200),BASE='http://localhost:'+PORT;
(async()=>{const srv=cp.spawn('node',['server.js'],{cwd:path.join(__dirname,'../..'),env:{...process.env,PORT:String(PORT),PF_ADMIN:'off'},stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1500));let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' got '+String(x).slice(0,300)));if(!c)fails++};
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
 const me=signed=>JSON.stringify(signed?{ok:true,on:true,google:true,email:false,user:{email:'asha@example.com',name:'Asha'}}:{ok:true,on:true,google:true,email:false,user:null});
 for(const size of ['laptop','phone']){const vp=size==='phone'?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1366,height:768}};
  const page=async signed=>{const ctx=await b.newContext(vp);await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());await ctx.route('**/api/account/me',r=>r.fulfill({contentType:'application/json',body:me(signed)}));
   const pg=await ctx.newPage();pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));return pg};
  try{let pg=await page(false);
   await pg.goto(BASE+'/');await pg.locator('a:has-text("Open the simulator"):visible').first().click();await pg.waitForSelector('#pf-gate',{timeout:8000});
   ck(size+': a guest who opens the simulator gets the sign-in card',/Sign in to use the simulator/.test(await pg.textContent('#pf-gate')));
   await pg.click('#pf-gate a:has-text("Sign in")');await pg.waitForTimeout(500);
   ck(size+': sign-in is Google only (no email form, no tabs) while the email codes are off',await pg.evaluate(()=>{const v=s=>{const e=document.querySelector(s);return!!e&&e.getClientRects().length>0};
    return v('[data-acc-google]')&&!v('[data-form="signin"]')&&!v('[data-acc-tabs]')&&!v('[data-acc-or]')}));
   ck(size+': the page text has a sans-serif font everywhere (the header was in Times)',await pg.evaluate(()=>!/Times/.test(getComputedStyle(document.body).fontFamily)&&!/Times/.test(getComputedStyle(document.querySelector('header a')).fontFamily)));
   await pg.goto(BASE+'/signin/?mode=signup');await pg.waitForTimeout(300);ck(size+': "Create a free account" says Google makes the account',/account is made for you/.test(await pg.textContent('#pf-signin')));
   await pg.goto(BASE+'/courses/lpc1768/before-the-chip/0-1/');ck(size+': a lesson reads without signing in',/What a microcontroller is/.test(await pg.textContent('h1')));
   ck(size+': no page errors as a guest',!pg.errs.length,pg.errs.join(' | '));
   pg=await page(true);await pg.goto(BASE+'/simulator/new/');await pg.waitForTimeout(600);await pg.click('text=NXP LPC1768');await pg.click('text=Create project');
   await pg.waitForFunction(()=>typeof FW!=='undefined'&&FW&&FW.src!=null,null,{timeout:15000});
   await pg.evaluate(()=>{const ta=$('code');ta.value='#include "lpc17xx.h"\n\nint main(void) {\n    LPC_GPIO1->FIODIR |= (1u << 18);\n    while (1) {\n        LPC_GPIO1->FIOPIN ^= (1u << 18);\n        for (volatile int i = 0; i < 40000; i++);\n    }\n}\n';ta.dispatchEvent(new Event('input',{bubbles:true}))});
   await pg.click('#bRun');await pg.waitForFunction(()=>run,null,{timeout:30000}).catch(()=>{});
   ck(size+': in a new project, Run builds the code and starts it (no Build first)',await pg.evaluate(()=>run&&!FW.dirty&&/Built/.test($('chipBuild').textContent)));
   await pg.click('#bStop');await pg.evaluate(()=>{const ta=$('code');ta.value=ta.value.replace('(1u << 18);\n    while','(1u << 18)\n    while');ta.dispatchEvent(new Event('input',{bubbles:true}))});
   await pg.click('#bRun');await pg.waitForFunction(()=>/Build failed/.test($('chipBuild').textContent),null,{timeout:30000}).catch(()=>{});
   const e=await pg.evaluate(()=>({run,chip:$('chipBuild').textContent,first:$('blog').textContent.split('\n')[0],marks:[...document.querySelectorAll('#gut .gerr')].map(x=>x.textContent),view}));
   ck(size+': a missing ; : Run does not start, the chip says the line, the log starts in plain words',!e.run&&e.chip==='Build failed · line 4'&&/^Build failed · line 4: A ; is missing/.test(e.first),JSON.stringify(e));
   ck(size+': the line is marked in the code'+(size==='phone'?', and the phone shows the code':''),e.marks.join()==='4'&&(size!=='phone'||e.view==='code'),JSON.stringify(e));
   ck(size+': the compiler output has no toolchain paths or temporary file names',await pg.evaluate(()=>!/\/usr\/|cc\w+\.o|collect2/.test($('blog').textContent)));
   await pg.evaluate(()=>{const ta=$('code');ta.value=ta.value.replace('(1u << 18)\n    while','(1u << 18);\n    while');ta.dispatchEvent(new Event('input',{bubbles:true}))});await pg.click('#bRun');
   await pg.waitForFunction(()=>run,null,{timeout:30000}).catch(()=>{});ck(size+': fixed, Run builds and starts it, the mark gone',await pg.evaluate(()=>run&&!document.querySelector('#gut .gerr')));
   ck(size+': no page errors signed in',!pg.errs.length,pg.errs.join(' | '));
  }catch(x){ck(size+': no exception',false,x.message)}}
 await b.close();srv.kill();console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})();
