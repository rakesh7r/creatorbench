import { createHotspot, createStep, type DemoStep } from "./model";

const VIEWS = [
  { name: "Overview", title: "Plan your week", description: "Start a project from your workspace overview.", cta: "Create a project", x: 0.884, y: 0.159 },
  { name: "New project", title: "Give it a name", description: "Keep the brief, milestones, and your team together.", cta: "Open the board", x: 0.644, y: 0.677 },
  { name: "Project board", title: "Move work forward", description: "Track progress as cards move through your board.", cta: "See the activity", x: 0.560, y: 0.406 },
  { name: "Activity", title: "Catch up in seconds", description: "See what changed across your workspace in one place.", cta: "Replay tour", x: 0.489, y: 0.385 },
] as const;

const W = 1000;
const H = 600;
const INK = "#252a43";
const MUTED = "#677089";
const ACCENT = "#5545d4";

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, radius = 10) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function label(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, fill = INK, weight = 500) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = fill;
  ctx.fillText(value, x, y);
}

function workspace(ctx: CanvasRenderingContext2D, index: number) {
  box(ctx, 0, 0, W, H, "#f5f6fb", 0);
  box(ctx, 0, 0, 192, H, "#20203c", 0);
  box(ctx, 23, 24, 31, 31, "#8274f5");
  label(ctx, "F", 33, 46, 18, "#ffffff", 750);
  label(ctx, "Fieldwork", 65, 46, 20, "#ffffff", 700);
  label(ctx, "WORKSPACE", 25, 102, 11, "#aaaac6", 750);
  ["Overview", "Projects", "Activity", "Team"].forEach((name, i) => {
    const active = i === [0, 0, 1, 2][index];
    if (active) box(ctx, 14, 118 + i * 44, 164, 37, "#37355c", 7);
    box(ctx, 27, 130 + i * 44, 12, 12, active ? "#a99fff" : "#70708f", 3);
    label(ctx, name, 52, 142 + i * 44, 14, active ? "#ffffff" : "#c7c7db");
  });
  box(ctx, 24, 526, 34, 34, "#d9beff", 17);
  label(ctx, "SK", 31, 548, 13, "#37294e", 750);
  label(ctx, "Sam Kim", 69, 548, 13, "#ffffff", 650);
  box(ctx, 192, 0, 808, 56, "#ffffff", 0);
  label(ctx, "Studio workspace  /  " + (index < 2 ? "Overview" : VIEWS[index].name), 220, 35, 14, MUTED);
  label(ctx, ["Good morning, Sam", "Good morning, Sam", "Website refresh", "Workspace activity"][index], 222, 106, 29, INK, 750);
  label(ctx, ["Here’s what’s happening with your projects.", "Here’s what’s happening with your projects.", "Design and launch the new marketing site.", "Recent changes from across your team."][index], 224, 136, 14, MUTED);
}

function overview(ctx: CanvasRenderingContext2D) {
  box(ctx, 809, 77, 150, 38, ACCENT);
  label(ctx, "+ New project", 831, 101, 14, "#ffffff", 650);
  ["Active projects", "Due this week", "Completed"].forEach((name, i) => {
    const x = 222 + 251 * i;
    box(ctx, x, 176, 235, 100, "#ffffff");
    label(ctx, name, x + 18, 204, 13, MUTED);
    label(ctx, ["08", "12", "24"][i], x + 18, 249, 33, INK, 700);
  });
  box(ctx, 222, 303, 736, 247, "#ffffff");
  label(ctx, "Your projects", 245, 341, 18, INK, 700);
  ["Brand guidelines", "Customer stories", "Mobile onboarding"].forEach((name, i) => {
    const y = 362 + 57 * i;
    box(ctx, 245, y, 680, 1, "#e8eaf3", 0);
    box(ctx, 245, y + 13, 27, 27, ["#e8e3ff", "#d7f3ed", "#ffeddb"][i], 6);
    label(ctx, name, 286, y + 32, 14, INK, 650);
    label(ctx, ["In progress", "In review", "Planned"][i], 790, y + 32, 12, MUTED);
  });
}

function modal(ctx: CanvasRenderingContext2D) {
  box(ctx, 0, 0, W, H, "#19183466", 0);
  box(ctx, 286, 137, 428, 311, "#ffffff", 15);
  label(ctx, "Create a project", 314, 181, 23, INK, 750);
  label(ctx, "Choose a name for your team’s new project.", 314, 207, 13, MUTED);
  label(ctx, "Project name", 314, 248, 13, INK, 650);
  box(ctx, 314, 262, 372, 43, "#f0edff", 7);
  label(ctx, "Website refresh", 327, 290, 14);
  label(ctx, "Visibility", 314, 333, 13, INK, 650);
  label(ctx, "Everyone in Studio workspace", 314, 359, 14, MUTED);
  box(ctx, 585, 386, 101, 38, ACCENT, 7);
  label(ctx, "Create", 611, 410, 14, "#ffffff", 650);
}

function board(ctx: CanvasRenderingContext2D) {
  const cards = [["Write project brief", "Outline site map"], ["Design home page", "Draft launch copy"], ["Kickoff meeting"]];
  ["To do", "In progress", "Done"].forEach((name, i) => {
    const x = 222 + 247 * i;
    box(ctx, x, 174, 231, 366, "#eaeaf5");
    label(ctx, name, x + 15, 203, 14, INK, 750);
    cards[i].forEach((item, j) => {
      const y = 218 + j * 119;
      box(ctx, x + 12, y, 207, 105, "#ffffff", 8);
      box(ctx, x + 24, y + 12, 49, 17, ["#fbe7cc", "#e9e3ff", "#dcf4e8"][i], 5);
      label(ctx, ["Plan", "Design", "Team"][i], x + 32, y + 24, 10, MUTED, 650);
      label(ctx, item, x + 24, y + 54, 14, INK, 675);
      label(ctx, "Dec " + (12 + i + j), x + 24, y + 83, 11, MUTED);
    });
  });
}

function activity(ctx: CanvasRenderingContext2D) {
  box(ctx, 222, 173, 736, 368, "#ffffff");
  label(ctx, "Today", 245, 207, 17, INK, 750);
  ["Maya moved Design home page to In progress", "Sam created Website refresh", "Alex completed Kickoff meeting", "Maya added Draft launch copy"].forEach((item, i) => {
    const y = 224 + 73 * i;
    box(ctx, 245, y, 685, 1, "#e8eaf3", 0);
    box(ctx, 245, y + 14, 36, 36, ["#e9e3ff", "#ffe7d1", "#d7f3ed", "#e9e3ff"][i], 18);
    label(ctx, item, 294, y + 34, 14, INK, 650);
    label(ctx, ["2 min ago", "9 min ago", "35 min ago", "1 hour ago"][i], 294, y + 52, 12, MUTED);
  });
}

export function makeSampleTour(): DemoStep[] {
  const canvas = document.createElement("canvas");
  canvas.width = W * 2;
  canvas.height = H * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the sample tour.");
  ctx.scale(2, 2);
  return VIEWS.map((view, index) => {
    workspace(ctx, index);
    if (index < 2) overview(ctx);
    if (index === 1) modal(ctx);
    if (index === 2) board(ctx);
    if (index === 3) activity(ctx);
    return {
      ...createStep(view.name, canvas.toDataURL("image/png"), canvas.width, canvas.height),
      hotspot: {
        ...createHotspot({ x: view.x, y: view.y }),
        title: view.title,
        description: view.description,
        cta: view.cta,
      },
    };
  });
}
