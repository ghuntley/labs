// Where each piece of lettering sits on the baked sheet signs.webp: [x, y, w, h] in pixels of a 1024 x 1024 sheet.
export const SIGNS = {
  blade: [0, 0, 160, 1024],
  soon: [160, 0, 864, 128], dreams: [160, 128, 864, 128], night: [160, 256, 864, 128],
  route: [160, 384, 640, 128], stop: [800, 384, 224, 224],
  tickets: [160, 512, 640, 96], name: [160, 608, 320, 128], closed: [480, 608, 320, 128],
  fare: [160, 736, 384, 288], prices: [544, 736, 256, 288], ads: [800, 608, 224, 416],
};
// The same as a crop for card().
export const crop = n => { const [x, y, w, h] = SIGNS[n]; return [x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024]; };
