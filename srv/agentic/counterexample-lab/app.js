const get=id=>document.getElementById(id);
let seed=844; function random(){seed=seed*16807%2147483647;return seed/2147483647}
let paths='',circles='',focus='',target;
function branch(x,y,a,l,d,pick){
 let r=a*Math.PI/180,X=x+Math.cos(r)*l,Y=y-Math.sin(r)*l;
 let line='<path d="M'+x+' '+y+' L'+X+' '+Y+'" stroke="'+(pick?'#f15324':'#2055eb')+'" stroke-width="'+(pick?2.8:0.9+d*.31)+'" fill="none"/>';
 let dot='<circle cx="'+X+'" cy="'+Y+'" r="'+(pick?4.6:d?2.2+d*.33:2.65)+'" fill="'+(pick?'#f15324':'#164ee9')+'"/>';
 if(pick)focus+=line+dot;else{paths+=line;circles+=dot}
 if(!d){if(pick)target=[X,Y];return}
 let shift=[0,26,25,25,26,26,27,34][d];
 for(let k of [-1,1]){
 let turn=(a-90)*.71+90+k*(shift+random()*12-6);
 branch(X,Y,turn,l*(.75+random()*.075),d-1,pick&&k===[0,1,-1,1,1,1,-1,-1][d])
 }
}
branch(285,400,90,84,7,true);
get('tree').innerHTML=paths+circles+focus+'<circle cx="285" cy="400" r="6" fill="#f15324"/><g transform="translate('+target.join(' ')+')" stroke="#ef5223"><circle r="19" fill="#ff5524" fill-opacity=".10"/><circle r="10" fill="white"/><circle r="5" fill="#f15324"/></g>';
let cases=[
['echo(value : Tree)','paint value','Mismatch detected','Type mismatch','Reuses the old caller','The global paint now needs two inputs. The old caller supplies one. Removing the check hides a real type error.'],
['echo(paint : Tree)','paint','Same result','Rechecks the caller','Reuses the old caller','Here paint is a local parameter. The global edit has no effect. Reuse saves a check and reproduces the clean intermediate code.'],
['main(value : Tree)','paint value','Mismatch preserved','Type mismatch','Reuses the old caller','Just two functions still expose the error. The unrelated helper is gone and main calls paint directly. This reduction makes no claim of global minimality.']];
function tabs(el,fn){let buttons=[...el.querySelectorAll('button')];buttons.forEach((b,i)=>b.onclick=()=>{buttons.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));fn(i)});buttons[0].click()}
tabs(get('cases'),i=>{
 const [name,body,v,c,m,w]=cases[i];
 get('code').innerHTML='<div class="old">− fn paint(x : Tree) -> Tree { x }</div><div class="new">+ fn paint(x : Tree, y : Tree) -> Tree { x }</div>\n  <b>fn</b> '+name+' -> Tree {\n      '+body+'\n  }'+(i===2?'':'\n\n  <b>fn</b> main(s : Tree) -> Tree {\n      echo (independent s)\n  }\n  <span style="color:#b8c9e4">-- independent helper omitted</span>');
 get('verdict').style.color=i===1?'#127452':'#c0390d';get('verdict').textContent=v;get('clean').textContent=c;get('mutant').textContent=m;get('why').textContent=w;
});
const records=[
[1,'A reader accepted an extra line','Navigate.main reads a single query about a program. It should reject extra input. A valid query for ResultOps.bindResult followed by an extra line still produced an answer. The defect belonged to the reader. The queried function supplied the test input.','A tab followed by a line feed was enough after the valid request. A line feed alone was refused, establishing minimum length within this suffix domain.','The old reader returned success. The repaired reader returned “invalid nested query” with no answer or completion.','navigate'],
[1,'Two matching copies were both wrong','A history checker compared two copies of the same test record, agentsc.probes. Appending the same bytes to both left them equal, so the old reader accepted changed evidence.','One extra line feed on both copies. This is the shortest nonempty byte suffix.','The repaired check used independently fixed controls. It refused with “different bytes” and produced no observations or completion.','history'],
[2,'An unchanged caller hid a type error','A deliberately altered incremental compiler ignored changed dependencies. It appeared safe when a local parameter shadowed a global function.','Change paint from one argument to two and leave main calling it with one. The mutant marks the caller for reuse.','Clean and ordinary incremental compilation refused. Returning to the explicitly selected last good revision reproduced clean output. Automatic recovery remains open.','stdlw'],
[2,'Generic calls shared too much or too little','An identity function returns its input. Each call can use a different type, but within a call the input and result types must agree. One mutant shared across calls. A second split the variable inside a call.','Use identity once with a data value (a Tree in Seed) and once with a function. For the split variant, just one use can falsely allow a Tree to act as a function.','Both mixed orders exposed the shared variable. Two invalid casts exposed the split. A traditional repeated-parameter test missed both faults.','genw'],
[2,'Filtering too early hid malformed offers','A tool chooses among competing implementations. A modified version discarded ineligible offers before validating the full list. All 65 well-formed cases passed.','M alone exposed unexpected success. Keeping AM preserved the stronger observation that the faulty version actually selected A in the presence of a malformed offer. A is a valid candidate and M is a malformed one.','Across 80 trials the early filter turned five refusals into successes and changed the first error in two more.','calw'],
[2,'Skipped definitions changed a name','The compiler assigns each definition a name based on its position. A modified version counted only definitions selected for output. Skipped slots still occupy positions.','Mask 01 skips the first slot and emits the second. The correct name is g+ and the mutant emits g. Reducing 0010 to 01 preserves this positional disagreement.','32 of 60 generated layouts distinguished the mutant. These checks cover fragment generation. Complete linking and physical restart require their own evidence.','masks']];
tabs(document.querySelector('.filters'),i=>{get('records').innerHTML=records.filter(r=>!i||r[0]===i).map(([type,title,what,witness,result,path],j)=>'<details '+(j?'':'open')+'><summary><span class="badge '+(type===1?'defect':'')+'">'+(type===1?'Development defect':'Deliberate mutation')+'</span>'+title+'</summary><div><p>'+what+'</p><p><b>Witness.</b> '+witness+'</p><p><b>Finding.</b> '+result+'</p><a href="evidence/'+path+'.txt">Read the evidence</a></div></details>').join('')})

const copyButton = get("copy");
copyButton.onclick = async () => {
  try {
    await navigator.clipboard.writeText(get("prompt").innerText);
    copyButton.textContent = "Prompt copied";
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(get("prompt"));
    selection.removeAllRanges();
    selection.addRange(range);
    copyButton.textContent = "Selected for copying";
  }
};
