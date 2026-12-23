import { always, extract } from "@antithesishq/bombadil";

const listed = extract(({ document: d }) => {
  if (d.querySelector("h1")?.textContent !== "labs-ghuntley-com") return true;
  const links = d.querySelectorAll('a[href="/plt/last-light/"]');
  return links.length === 1 && links[0].textContent === "last light";
});
export const homepage_lists_last_light_once = always(() => listed.current);
