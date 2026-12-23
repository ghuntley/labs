import {actions} from "@antithesishq/bombadil";
import {ui} from "./cells.ts";
export * from "./properties.ts";
export const demonstrate=actions(()=>{
 const s=ui.current;
 if(!s.ready || s.busy || s.full)return ["Wait"];
 const target=s.choice!==4?"break":!s.number.includes("rank 185")?"shrink":
   !s.status.includes("Trace digest matches")?"all":"expand";
 return [{PressKey:{code:s.focus===target?13:9}}];
});
