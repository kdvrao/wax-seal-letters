/** Short, friendly words that are easy to read off a card and type on a phone. There must be exactly 256. */
export const words: readonly string[] = `
acorn alder almond amber anchor apple apron arbor aspen autumn badge baker balloon bamboo banjo barley
basil basket beacon bell berry birch biscuit blanket blossom bluebird bonnet bottle bramble breeze bridge brook
bucket bugle butter button cabin cactus camel candle canoe canyon carrot castle cedar cello chalk cherry
chestnut cider cinnamon circus clover cobbler cocoa comet compass copper coral cottage cotton cradle cricket crocus
crystal curtain daisy dancer dolphin donkey dragon drummer eagle easel ember engine falcon feather fern ferry
fiddle finch flannel flute forest fossil fountain fox galaxy garden garnet gazebo ginger glacier goose grape
gravel guitar hammock harbor harvest hazel heron hickory hollow honey horizon hornet iceberg igloo indigo iris
island ivory ivy jacket jasmine jelly jigsaw juniper kettle kitten ladder lagoon lantern lark laurel lavender
lemon lentil lilac lily linen lobster locket lotus lumber magnet mango maple marble marigold market meadow
melon mermaid mint mirror mitten monkey moss mountain muffin mustard nectar needle nutmeg oak oasis oatmeal
ocean olive onion orchard orchid otter owl paddle painter palm panda paper parrot peach peanut pearl
pebble pepper picnic pigeon pillow pine planet plum pocket pony poppy potter prairie puddle pumpkin puzzle
quilt rabbit raccoon radish rainbow raisin raven ribbon river robin rocket rose saddle saffron sailor salmon
sandal scarf seashell shadow shepherd silver slipper snow sparrow spinach spruce squash squirrel starling stone sugar
summer sunset swan teapot thimble thistle thunder tiger timber tomato trumpet tulip tunnel turnip turtle twig
umbrella valley vanilla velvet village violet violin wagon walnut waterfall whistle willow window winter wren yarn`
  .trim()
  .split(/\s+/);

/** Three words, picked with secure random numbers. One byte picks one of 256 words, so none is favoured. */
export function newPassword(): string {
  return [...crypto.getRandomValues(new Uint8Array(3))].map((n) => words[n]).join(' ');
}

/** Capitals, dashes and extra spaces never matter. */
export const plainPassword = (typed: string): string => typed.toLowerCase().split(/[^a-z]+/).filter(Boolean).join(' ');
