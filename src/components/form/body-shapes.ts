/**
 * Tap areas drawn over the two muscle pictures (assets/images/body-front.png, body-back.png).
 * Coordinates are in the pictures' own pixels: 740 wide, 1380 tall.
 * Only the viewer's LEFT half is written; the right half is mirrored around the body's centre line.
 * To nudge a tap area, change its numbers here. Nothing else in the app knows about them.
 */
export const BODY_IMAGE_SIZE = { width: 740, height: 1380 } as const;

type Point = [number, number];
export type Polygon = Point[];

/** x of the body's centre line in the pictures. */
const CENTRE_X = 368;

const mirror = (poly: Polygon): Polygon => poly.map(([x, y]) => [2 * CENTRE_X - x, y]);
/** A muscle that exists on both sides: the written half and its mirror image. */
const pair = (left: Polygon): Polygon[] => [left, mirror(left)];
/** A muscle that crosses the centre line: the written half joined to its mirror image. */
const across = (left: Polygon): Polygon[] => [[...left, ...mirror(left).reverse()]];

export type BodyView = 'front' | 'back';

/** Which zone id each polygon belongs to, per view. */
export const BODY_AREAS: Record<BodyView, Record<string, Polygon[]>> = {
  front: {
    shoulders: pair([[250, 258], [218, 250], [188, 270], [170, 310], [172, 355], [192, 385], [228, 375], [244, 340], [252, 295]]),
    chest: pair([[250, 290], [300, 282], [352, 300], [360, 330], [360, 395], [330, 415], [285, 415], [250, 385], [240, 335]]),
    arms: pair([[190, 385], [235, 375], [245, 420], [240, 490], [215, 545], [175, 640], [130, 665], [95, 670], [100, 630], [125, 540], [155, 470], [165, 410]]),
    core: across([[252, 420], [300, 405], [368, 410], [368, 655], [296, 625], [256, 590], [246, 500]]),
    quads: pair([[232, 640], [300, 630], [350, 650], [364, 720], [358, 820], [345, 905], [335, 935], [255, 935], [240, 880], [226, 780], [224, 700]]),
  },
  back: {
    back: across([[368, 200], [322, 205], [285, 225], [250, 248], [240, 290], [240, 350], [245, 400], [255, 470], [262, 520], [275, 570], [300, 600], [335, 625], [368, 640]]),
    shoulders: pair([[250, 250], [215, 252], [185, 272], [170, 310], [172, 350], [195, 375], [232, 368], [245, 335], [246, 290]]),
    arms: pair([[195, 375], [235, 365], [246, 400], [242, 470], [225, 540], [190, 560], [160, 590], [125, 650], [95, 668], [100, 630], [125, 540], [148, 480], [160, 410]]),
    glutes: pair([[248, 610], [300, 598], [368, 625], [368, 730], [340, 765], [300, 775], [262, 760], [244, 700]]),
    hamstrings: pair([[242, 770], [290, 765], [350, 770], [362, 820], [350, 900], [335, 940], [300, 960], [262, 940], [245, 860], [235, 800]]),
    calves: pair([[262, 985], [300, 985], [332, 1000], [335, 1060], [322, 1130], [300, 1175], [270, 1170], [250, 1130], [240, 1060], [248, 1010]]),
  },
};

/** SVG "points" text for a polygon. */
export const polygonPoints = (poly: Polygon): string => poly.map(([x, y]) => `${x},${y}`).join(' ');

/** SVG path text for several polygons at once. One combined shape works as a clip area on Android; many shapes don't. */
export const polygonsPath = (polys: Polygon[]): string =>
  polys.map((poly) => `M${poly.map(([x, y]) => `${x} ${y}`).join(' L')} Z`).join(' ');
