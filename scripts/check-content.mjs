// Validates content/**/*.mdx against the authoring contract (docs/AUTHORING.md).
// Compiles each file on its own, so it is safe to run while others are writing
// and while the dev server is up.
//
//   pnpm check:content                       every file
//   pnpm check:content content/lessons/data  one folder or file
//   pnpm check:content --links               also request every external link
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The registries are TypeScript; transpile them in memory rather than depend on the Node build. */
async function loadTs(path) {
  const js = ts.transpileModule(readFileSync(join(root, path), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
}
const geo = await loadTs("src/components/diagram/geometry.ts");
const { tracks, paths } = await loadTs("src/content/curriculum.ts");
const buildTracks = new Set(tracks.filter((t) => paths.find((p) => p.id === t.path)?.anatomy === "build").map((t) => t.id));
const { caseStudies, exercises, labs, sheets } = await loadTs("src/content/catalog.ts");
const contentDir = join(root, "content");
const args = process.argv.slice(2);
const checkLinks = args.includes("--links");
const targets = args.filter((a) => !a.startsWith("--"));

const NODE_KINDS = new Set(["service", "client", "database", "cache", "queue", "balancer", "storage", "external", "worker", "model", "gateway"]);
const CALLOUT_KINDS = new Set(["production", "failure", "rule", "decision", "ai", "note"]);
const LAB_IDS = new Set(labs.map((lab) => lab.id));

const REQUIRED = {
  lessons: ["Failure modes", "Checklist", "Check yourself", "Further reading"],
  build: ["Hands-on", "Common mistakes", "Checklist", "Check yourself", "Further reading"],
  "case-studies": ["Requirements", "Estimates", "Interface", "Data model", "Architecture", "Deep dives", "Failure modes", "Growing the system", "What to monitor", "Further reading"],
  practice: ["The brief", "Your design", "Rubric", "Model answer"],
  reference: [],
};
const WORDS = { lessons: [1300, 2800], "case-studies": [1800, 3600], practice: [500, 2200], reference: [300, 2600] };

const internalRoutes = new Set([
  "/", "/learn", "/case-studies", "/labs", "/practice", "/reference", "/dashboard", "/sign-in", "/sign-up",
  ...tracks.map((t) => `/learn/${t.id}`),
  ...tracks.flatMap((t) => t.lessons.map((l) => `/learn/${t.id}/${l.slug}`)),
  ...caseStudies.map((c) => `/case-studies/${c.slug}`),
  ...labs.map((l) => `/labs/${l.id}`),
  ...exercises.map((e) => `/practice/${e.slug}`),
  ...sheets.map((s) => `/reference/${s.slug}`),
]);

const known = {
  lessons: new Set(tracks.flatMap((t) => t.lessons.map((l) => `${t.id}/${l.slug}`))),
  "case-studies": new Set(caseStudies.map((c) => c.slug)),
  practice: new Set(exercises.map((e) => e.slug)),
  reference: new Set(sheets.map((s) => s.slug)),
};

function walk(path) {
  if (statSync(path).isFile()) return path.endsWith(".mdx") ? [path] : [];
  return readdirSync(path).flatMap((name) => walk(join(path, name))).sort();
}

/** Geometric lint of a drawing as it will actually be routed: lines through boxes, chained lines sharing a run, labels with no clear spot. */
function checkLayout(props, where, warnings) {
  const nodes = props.nodes ?? [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const routed = [];
  for (const edge of props.edges ?? []) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;
    const points = geo.route(from, to, edge.via);
    const name = `${edge.from} to ${edge.to}`;
    const segments = [];
    for (let i = 0; i < points.length - 1; i++) segments.push({ x0: Math.min(points[i].x, points[i + 1].x), x1: Math.max(points[i].x, points[i + 1].x), y0: Math.min(points[i].y, points[i + 1].y), y1: Math.max(points[i].y, points[i + 1].y) });
    for (const node of nodes) {
      if (node === from || node === to) continue;
      const b = geo.nodeRect(node);
      const inner = { x0: b.x0 + 2, x1: b.x1 - 2, y0: b.y0 + 2, y1: b.y1 - 2 };
      if (segments.some((g) => geo.rectsOverlap({ x0: g.x0 - 0.5, x1: g.x1 + 0.5, y0: g.y0 - 0.5, y1: g.y1 + 0.5 }, inner))) warnings.push(`${where}: the line ${name} is drawn through the box "${node.id}"; move a node or set via on the edge`);
    }
    routed.push({ name, segments, points, edge });
  }
  for (let i = 0; i < routed.length; i++) {
    for (let j = i + 1; j < routed.length; j++) {
      const a = routed[i];
      const b = routed[j];
      // Two lines out of one box, or into one box, may share their first run: that reads as a fork.
      const fork = a.edge.from === b.edge.from || a.edge.to === b.edge.to;
      const samePair = (a.edge.from === b.edge.from && a.edge.to === b.edge.to) || (a.edge.from === b.edge.to && a.edge.to === b.edge.from);
      let shared = 0;
      for (const g of a.segments) for (const h of b.segments) {
        if (g.y0 === g.y1 && h.y0 === h.y1 && g.y0 === h.y0) shared = Math.max(shared, Math.min(g.x1, h.x1) - Math.max(g.x0, h.x0));
        if (g.x0 === g.x1 && h.x0 === h.x1 && g.x0 === h.x0) shared = Math.max(shared, Math.min(g.y1, h.y1) - Math.max(g.y0, h.y0));
      }
      if (samePair) warnings.push(`${where}: two edges join ${a.edge.from} and ${a.edge.to}; use one edge with both: true`);
      else if (shared > 14 && !fork) warnings.push(`${where}: the lines ${a.name} and ${b.name} run on top of each other for ${Math.round(shared)}px; set via "v" on one of them or move a node`);
    }
  }
  const labels = geo.placeLabels(routed.map((r) => ({ points: r.points, label: r.edge.label })), nodes);
  labels.forEach((label, i) => {
    if (label?.collides) warnings.push(`${where}: no clear spot for the label "${routed[i].edge.label}" on ${routed[i].name}; shorten it, reroute the edge or leave an empty cell`);
  });
}

function checkDiagram(props, problems, warnings) {
  const where = `ArchDiagram "${props.title ?? "untitled"}"`;
  if (!props.title) problems.push(`${where}: missing title`);
  const nodes = props.nodes ?? [];
  const edges = props.edges ?? [];
  const ids = new Set();
  const cells = new Set();
  for (const node of nodes) {
    if (ids.has(node.id)) problems.push(`${where}: duplicate node id "${node.id}"`);
    ids.add(node.id);
    const cell = `${node.col},${node.row}`;
    if (cells.has(cell)) problems.push(`${where}: two nodes share cell ${cell}`);
    cells.add(cell);
    if (!(node.col >= 1 && node.row >= 1)) problems.push(`${where}: node "${node.id}" needs col and row from 1`);
    if (node.col > 5) problems.push(`${where}: node "${node.id}" is in column ${node.col}; five columns is the limit, use another row`);
    if (node.row > 5) problems.push(`${where}: node "${node.id}" is in row ${node.row}; five rows is the limit`);
    if (node.kind && !NODE_KINDS.has(node.kind)) problems.push(`${where}: unknown node kind "${node.kind}"`);
    if ((node.label ?? "").length > 28) problems.push(`${where}: label "${node.label}" is over 28 characters`);
    if ((node.note ?? "").length > 22) problems.push(`${where}: note "${node.note}" is over 22 characters`);
  }
  if (nodes.length < 2) problems.push(`${where}: needs at least two nodes`);
  if (nodes.length > 12) problems.push(`${where}: ${nodes.length} nodes; split a drawing with more than 12`);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const edge of edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) {
      problems.push(`${where}: edge ${edge.from} to ${edge.to} refers to a missing node`);
      continue;
    }
    const adjacent = from.row === to.row && Math.abs(from.col - to.col) === 1;
    if (adjacent && (edge.label ?? "").length > 8) problems.push(`${where}: edge label "${edge.label}" is over 8 characters between neighbouring boxes; shorten it, or leave an empty cell between them`);
    if ((edge.label ?? "").length > 18) problems.push(`${where}: edge label "${edge.label}" is over 18 characters`);
    // A straight edge must not pass through a third box.
    for (const other of nodes) {
      if (other === from || other === to) continue;
      const between = (a, b, x) => x > Math.min(a, b) && x < Math.max(a, b);
      if (from.row === to.row && other.row === from.row && between(from.col, to.col, other.col)) problems.push(`${where}: edge ${edge.from} to ${edge.to} runs through "${other.id}"`);
      if (from.col === to.col && other.col === from.col && between(from.row, to.row, other.row)) problems.push(`${where}: edge ${edge.from} to ${edge.to} runs through "${other.id}"`);
    }
  }
  if (warnings) checkLayout(props, where, warnings);
  const linked = (a, b) => edges.some((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a));
  for (const step of props.steps ?? []) {
    if (!step.title || !step.text) problems.push(`${where}: a step is missing its title or text`);
    for (let i = 0; i < (step.path ?? []).length - 1; i++) {
      if (!linked(step.path[i], step.path[i + 1])) problems.push(`${where}: step "${step.title}" goes ${step.path[i]} to ${step.path[i + 1]} but no edge joins them`);
    }
  }
}

function checkSequence(props, problems) {
  const where = `SequenceDiagram "${props.title ?? "untitled"}"`;
  if (!props.title) problems.push(`${where}: missing title`);
  const actors = props.actors ?? [];
  if (actors.length < 2 || actors.length > 5) problems.push(`${where}: use two to five actors (has ${actors.length})`);
  for (const actor of actors) if (actor.length > 18) problems.push(`${where}: actor "${actor}" is over 18 characters`);
  for (const message of props.messages ?? []) {
    if ("note" in message) continue;
    if (!actors.includes(message.from) || !actors.includes(message.to)) problems.push(`${where}: message "${message.label}" names an actor that is not in the list`);
    if ((message.label ?? "").length > 34) problems.push(`${where}: message "${message.label}" is over 34 characters`);
  }
  if ((props.messages ?? []).length > 16) problems.push(`${where}: over 16 rows; split it`);
}

function checkQuiz(props, problems) {
  const questions = props.questions ?? [];
  if (questions.length < 4 || questions.length > 5) problems.push(`Quiz: needs 4 or 5 questions (has ${questions.length})`);
  questions.forEach((question, i) => {
    const n = i + 1;
    if (!question.q) problems.push(`Quiz question ${n}: missing q`);
    if (!Array.isArray(question.options) || question.options.length < 3 || question.options.length > 4) problems.push(`Quiz question ${n}: needs 3 or 4 options`);
    else if (!(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length)) problems.push(`Quiz question ${n}: answer index out of range`);
    if (!question.why || question.why.length < 40) problems.push(`Quiz question ${n}: "why" must explain the answer in a full sentence`);
  });
  const answers = questions.map((q) => q.answer);
  if (questions.length >= 4 && new Set(answers).size === 1) problems.push("Quiz: every correct answer is in the same position; vary them");
}

async function checkFile(file) {
  const rel = relative(contentDir, file).replaceAll("\\", "/");
  const [group, ...rest] = rel.split("/");
  const key = rest.join("/").replace(/\.mdx$/, "");
  const problems = [];
  const warnings = [];
  const source = readFileSync(file, "utf8");

  if (!(group in known)) return { rel, problems: [`not in a known content folder`], warnings, links: [] };
  if (!known[group].has(key)) problems.push(`no registry entry for "${key}"; slugs are fixed in src/content, do not invent files`);

  const seen = { ArchDiagram: 0, SequenceDiagram: 0, Quiz: 0, Callout: 0, Lab: 0, Rubric: 0, ModelAnswer: 0, AnswerPad: 0, table: 0 };
  const headings = [];
  const links = [];
  const text = (node) => (node == null || node === false ? "" : typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(text).join("") : node.props ? text(node.props.children) : "");
  const pass = (tag) => (props) => createElement(tag, null, props.children);
  const components = {
    ArchDiagram: (props) => (seen.ArchDiagram++, checkDiagram(props, problems, warnings), null),
    SequenceDiagram: (props) => (seen.SequenceDiagram++, checkSequence(props, problems), null),
    Quiz: (props) => (seen.Quiz++, checkQuiz(props, problems), null),
    Callout: (props) => {
      seen.Callout++;
      if (props.kind && !CALLOUT_KINDS.has(props.kind)) problems.push(`Callout: unknown kind "${props.kind}"`);
      return createElement("aside", null, props.children);
    },
    Lab: (props) => {
      seen.Lab++;
      if (!LAB_IDS.has(props.id)) problems.push(`Lab: unknown id "${props.id}"`);
      return createElement("aside", null, props.children);
    },
    Rubric: (props) => {
      seen.Rubric++;
      const items = props.items ?? [];
      if (items.length < 6 || items.length > 12) problems.push(`Rubric: needs 6 to 12 items (has ${items.length})`);
      if (new Set(items.map((item) => item.id)).size !== items.length) problems.push("Rubric: item ids must be unique");
      return null;
    },
    ModelAnswer: (props) => (seen.ModelAnswer++, createElement("section", null, props.children)),
    AnswerPad: () => (seen.AnswerPad++, null),
    table: (props) => (seen.table++, createElement("table", null, props.children)),
    h1: (props) => (problems.push(`"# ${text(props.children)}": do not use a level-one heading; the page supplies the title`), null),
    h2: (props) => (headings.push(text(props.children).trim()), createElement("h2", null, props.children)),
    h3: pass("h3"),
    a: (props) => (links.push(props.href ?? ""), createElement("a", null, props.children)),
  };

  let html = "";
  let mod;
  try {
    mod = await evaluate(source, { ...runtime, remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug], baseUrl: import.meta.url });
    html = renderToStaticMarkup(createElement(mod.default, { components }));
  } catch (error) {
    problems.push(`does not compile or render: ${String(error.message ?? error).split("\n")[0]}`);
    return { rel, problems, warnings, links: [] };
  }

  if (group !== "practice" && !/^\d{4}-\d{2}$/.test(mod.reviewed ?? "")) problems.push('missing `export const reviewed = "YYYY-MM";` on the first line');

  const build = group === "lessons" && buildTracks.has(rest[0]);
  for (const heading of REQUIRED[build ? "build" : group]) if (!headings.includes(heading)) problems.push(`missing required section "## ${heading}"`);
  const repeated = headings.find((h, i) => headings.indexOf(h) !== i);
  if (repeated) problems.push(`section "## ${repeated}" appears twice`);

  if (group === "lessons") {
    if (seen.ArchDiagram + seen.SequenceDiagram < 1) problems.push("needs at least one ArchDiagram or SequenceDiagram");
    if (seen.Quiz !== 1) problems.push(`needs exactly one Quiz (has ${seen.Quiz})`);
    if (seen.table < 1) problems.push("needs at least one table (a trade-off or comparison)");
    if (seen.Callout > 5) warnings.push(`${seen.Callout} callouts; more than four stops reading as emphasis`);
    if (!/\[ \]/.test(source)) problems.push('the Checklist must be a task list ("- [ ] ...")');
    const fences = (source.match(/^```\w+/gm) ?? []).length;
    if (build && fences < 3) problems.push(`a hands-on lesson needs at least three code or command blocks with a language (has ${fences})`);
    for (const block of source.match(/```[\s\S]*?```/g) ?? []) {
      const lines = block.split("\n").length - 2;
      if (lines > (build ? 45 : 28)) warnings.push(`a code block runs ${lines} lines; trim it to what the point needs`);
    }
    if (/^```\s*$/m.test(source.replace(/```\w+[\s\S]*?```/g, ""))) problems.push("a code fence has no language");
  }
  if (group === "case-studies") {
    if (seen.ArchDiagram < 1) problems.push("needs at least one ArchDiagram");
    if (seen.table < 2) problems.push("needs at least two tables (estimates, and a comparison or schema)");
  }
  if (group === "practice") {
    for (const name of ["AnswerPad", "Rubric", "ModelAnswer"]) if (seen[name] !== 1) problems.push(`needs exactly one <${name}> (has ${seen[name]})`);
  }

  const plain = html.replace(/<pre[\s\S]*?<\/pre>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");
  const words = plain.split(/\s+/).filter(Boolean).length;
  const [min, max] = WORDS[group];
  if (words < min) problems.push(`${words} words; the minimum for this kind is ${min}`);
  if (words > max) warnings.push(`${words} words; over ${max}, consider cutting`);

  const prose = source.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  if (/[—–]/.test(prose)) problems.push("contains an em or en dash; use a comma, colon, full stop or parentheses");
  if (/\p{Extended_Pictographic}/u.test(prose)) problems.push("contains an emoji or pictograph");
  if (/\b(delve|game-chang|seamless|robust solution|in today's|ever-evolving|unlock the power|at the end of the day)\b/i.test(prose)) warnings.push("contains a stock phrase (delve, seamless, in today's ...); rewrite it plainly");
  if (/\bTODO\b|\bTBD\b|lorem ipsum/i.test(source)) problems.push("contains a placeholder (TODO, TBD or lorem ipsum)");

  const external = [];
  for (const href of links) {
    if (href.startsWith("/")) {
      const path = href.split("#")[0].replace(/\/$/, "") || "/";
      if (!internalRoutes.has(path)) problems.push(`internal link ${href} does not match any route`);
    } else if (/^https?:\/\//.test(href)) external.push(href);
    else if (!href.startsWith("#") && !href.startsWith("mailto:")) problems.push(`link "${href}" is neither internal, external nor an anchor`);
  }
  if ((group === "lessons" || group === "case-studies") && external.length < 3) problems.push(`Further reading needs at least three real external sources (has ${external.length})`);

  return { rel, problems, warnings, links: external };
}

async function headOk(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let response = await fetch(url, { method: "HEAD", redirect: "follow", signal: controller.signal, headers: { "user-agent": "content-link-check" } });
    if (response.status === 405 || response.status === 403 || response.status === 404) response = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal, headers: { "user-agent": "Mozilla/5.0 content-link-check" } });
    clearTimeout(timer);
    return response.status;
  } catch (error) {
    return String(error.name ?? error);
  }
}

const files = (targets.length ? targets.map((t) => join(root, t)) : [contentDir]).flatMap(walk);
let failed = 0;
let warned = 0;
const allLinks = new Map();
for (const file of files) {
  const result = await checkFile(file);
  for (const link of result.links) allLinks.set(link, [...(allLinks.get(link) ?? []), result.rel]);
  if (result.problems.length || result.warnings.length) {
    console.log(`\n${result.rel}`);
    for (const problem of result.problems) console.log(`  FAIL  ${problem}`);
    for (const warning of result.warnings) console.log(`  warn  ${warning}`);
  }
  if (result.problems.length) failed++;
  warned += result.warnings.length;
}

if (checkLinks) {
  console.log(`\nchecking ${allLinks.size} external links ...`);
  const entries = [...allLinks.entries()];
  for (let i = 0; i < entries.length; i += 8) {
    await Promise.all(
      entries.slice(i, i + 8).map(async ([url, where]) => {
        const status = await headOk(url);
        if (!(typeof status === "number" && status < 400)) console.log(`  link  ${status}  ${url}  (${where.join(", ")})`);
      }),
    );
  }
  console.log("link check done; a 403 or 429 often means the site blocks scripts, so open those by hand");
}

// Coverage: which registry entries have no file yet (only reported on a full run).
if (!targets.length) {
  const present = new Set(files.map((file) => relative(contentDir, file).replaceAll("\\", "/").replace(/\.mdx$/, "")));
  const missing = Object.entries(known).flatMap(([group, keys]) => [...keys].filter((key) => !present.has(`${group}/${key}`)).map((key) => `${group}/${key}`));
  console.log(`\ncoverage: ${present.size} files, ${missing.length} registry entries without a file`);
  if (missing.length && missing.length <= 20) for (const item of missing) console.log(`  todo  ${item}`);
}

console.log(`\n${files.length} files checked, ${failed} failing, ${warned} warnings`);
process.exit(failed ? 1 : 0);
