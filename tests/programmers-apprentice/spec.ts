import { always, extract } from "@antithesishq/bombadil";
export * from "@antithesishq/bombadil/browser/defaults";

const ui = extract((state) => {
  const d = state.document;
  return {
    title: d.title,
    svgs: d.querySelectorAll("svg").length,
    deleteCode: d.querySelector("#delete-code")?.textContent ?? "",
    loopResult: d.querySelector("#stream-res")?.textContent ?? "",
    buckets: d.querySelectorAll(".bucket-row").length,
  };
});

export const plan_graphs_render = always(() => ui.current.svgs >= 2);
export const delete_coder_always_emits = always(() => ui.current.deleteCode.length > 20);
export const loop_result_non_empty = always(() => ui.current.loopResult.length > 0);
export const four_hash_buckets_present = always(() => ui.current.buckets === 4);