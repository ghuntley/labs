import {always} from "@antithesishq/bombadil";
import {ui} from "./cells.ts";
export const home_links_lab=always(()=>!ui.current.home||ui.current.linked===1);
export const ready_has_both_results=always(()=>{
 const s=ui.current;
 return !s.error && (!s.ready || (s.figures===3 && s.rows===5 &&
     [s.once,s.twice].every(label=>["PASS","FAIL"].includes(label))));
});
export const identity_is_an_involution=always(()=>{
 const s=ui.current;
 return !s.ready || (s.choice!==0 && s.choice!==4) ||
    (s.twice==="PASS" && (s.choice===4 || s.once==="PASS"));
});
export const independent_evaluators_agree=always(()=>
 !/disagree|Could not run|does not match|exhausted/.test(ui.current.status));
