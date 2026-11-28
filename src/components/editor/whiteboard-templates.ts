export type BoardTemplate = "flow" | "mind" | "timeline";

function box(x: number, y: number, text: string, color: string) {
  return {
    type: "rectangle",
    x,
    y,
    width: 170,
    height: 64,
    backgroundColor: color,
    fillStyle: "solid",
    label: { text },
  };
}

function arrow(x: number, y: number, height: number) {
  return {
    type: "arrow",
    x,
    y,
    width: 0,
    height,
    points: [
      [0, 0],
      [0, height],
    ],
    endArrowhead: "arrow",
  };
}

/** Minimal Excalidraw element skeletons used by the board template picker. */
export function boardTemplate(kind: BoardTemplate): unknown[] {
  if (kind === "flow") {
    return [
      box(0, 0, "开始", "#d3f9d8"),
      arrow(85, 64, 60),
      box(0, 124, "处理", "#e7f5ff"),
      arrow(85, 188, 60),
      box(0, 248, "结束", "#ffe3e3"),
    ];
  }

  if (kind === "mind") {
    return [
      {
        type: "ellipse",
        x: 240,
        y: 120,
        width: 180,
        height: 80,
        backgroundColor: "#e7f5ff",
        fillStyle: "solid",
        label: { text: "主题" },
      },
      box(0, 0, "分支一", "#fff3bf"),
      box(480, 0, "分支二", "#fff3bf"),
      box(0, 260, "分支三", "#fff3bf"),
      box(480, 260, "分支四", "#fff3bf"),
      { type: "line", x: 170, y: 50, width: 90, height: 90, points: [[0, 0], [90, 90]] },
      { type: "line", x: 420, y: 50, width: 80, height: 90, points: [[0, 0], [80, 90]] },
      { type: "line", x: 170, y: 290, width: 90, height: -90, points: [[0, 0], [90, -90]] },
      { type: "line", x: 420, y: 290, width: 80, height: -90, points: [[0, 0], [80, -90]] },
    ];
  }

  return [
    { type: "line", x: 20, y: 150, width: 700, height: 0, points: [[0, 0], [700, 0]] },
    { type: "ellipse", x: 80, y: 140, width: 20, height: 20, backgroundColor: "#e7f5ff", fillStyle: "solid" },
    { type: "text", x: 35, y: 60, width: 120, height: 25, text: "阶段一" },
    { type: "ellipse", x: 330, y: 140, width: 20, height: 20, backgroundColor: "#fff3bf", fillStyle: "solid" },
    { type: "text", x: 285, y: 60, width: 120, height: 25, text: "阶段二" },
    { type: "ellipse", x: 580, y: 140, width: 20, height: 20, backgroundColor: "#ffe3e3", fillStyle: "solid" },
    { type: "text", x: 535, y: 60, width: 120, height: 25, text: "阶段三" },
  ];
}
