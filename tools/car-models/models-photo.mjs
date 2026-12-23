// The cars measured and pictured from photographs (photo/, README → Cars made from photographs).
// photo/ has already given every part its role by its material's name, and the skin its mask of where the paint is.
const made = (over) => ({
  masked: true,
  textureSize: () => 1024,
  webpQuality: 80,
  // Already as light as it should be close up.
  near: 9000,
  role: ({ part }) => part.material,
  ...over,
})

export const MODELS_PHOTO = {
  cobalt: made({
    file: 'cobalt.glb',
    length: 4.479,
    plates: { front: [2.29, 0.476, 0, 0.52, 0.112], rear: [-2.2, 0.494, 0, 0.52, 0.112] },
    credit: { title: '2017 Ravon R4 front', author: 'Throwawayacc222', url: 'https://commons.wikimedia.org/wiki/File:2017_Ravon_R4_front.jpg', license: 'CC0 1.0' },
  }),
  gentra: made({
    file: 'gentra.glb',
    length: 4.515,
    plates: { front: [2.3, 0.484, 0, 0.52, 0.112], rear: [-2.19, 0.76, 0, 0.52, 0.112] },
    credit: { title: 'Daewoo Gentra J200 beige rear', author: 'ddgek', url: 'https://commons.wikimedia.org/wiki/File:Daewoo_Gentra_J200_beige_rear.jpg', license: 'CC BY 4.0' },
  }),
  byd: made({
    file: 'byd.glb',
    length: 4.775,
    plates: { front: [2.42, 0.6, 0, 0.52, 0.112], rear: [-2.4, 0.8, 0, 0.52, 0.112] },
    credit: { title: 'BYD Seal U DM-i (2025)', author: 'Charles from Port Chester', url: 'https://commons.wikimedia.org/wiki/File:BYD_Seal_U_DM-i_(2025)_(54725601813).jpg', license: 'CC0 1.0' },
  }),
  bus: made({
    file: 'bus.glb',
    // With the mirrors, which stand out ahead of it.
    length: 12.6,
    // Twelve metres of side to a car's four and a half.
    textureSize: () => 2048,
    keepShape: true,
    lit: true,
    plates: { front: [5.72, 0.52, 0, 0.52, 0.112], rear: [-6.66, 0.56, 0, 0.52, 0.112] },
    credit: { title: 'Yutong ZK6126BEVG. Tashkent. Chimkent str. 02', author: 'Jamshid Nurkulov', url: 'https://commons.wikimedia.org/wiki/File:Yutong_ZK6126BEVG._Tashkent._Chimkent_str._02.jpg', license: 'CC BY 4.0' },
  }),
}
