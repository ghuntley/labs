import {extract} from "@antithesishq/bombadil";
export const ui=extract(({document:d})=>{
 const text=(id:string)=>d.getElementById(id)?.textContent??"";
 return {
   home:d.querySelector("h1")?.textContent==="labs-ghuntley-com",
   linked:d.querySelectorAll('a[href="/plt/verification/"]').length,
   ready:!!text("id"),error:text("error"),status:text("status"),
   focus:d.activeElement?.id,choice:(d.getElementById("variant") as HTMLSelectElement)?.selectedIndex,
   once:text("once"),twice:text("twice"),number:text("number"),
   figures:d.querySelectorAll("#stage svg").length,
   rows:d.querySelectorAll("#rows tr").length,
   busy:d.getElementById("progress")?.hidden===false,
   full:text("lean").includes("theorem program_twice"),
 };
});
