// Blank lines separate blocks, except inside fenced programs and their input.
export function splitBlocks(source) {
  const blocks = [];
  let lines = [],
    fence = "";
  function flush() {
    if (lines.length) blocks.push(lines.join("\n"));
    lines = [];
  }
  for (const line of source.replace(/\r\n?/g, "\n").split("\n")) {
    if (fence) {
      lines.push(line);
      if (line.trim() === fence) fence = "";
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const open = line.match(/^(`{3,})/);
    if (open) fence = open[1];
    lines.push(line);
  }
  flush();
  return blocks;
}
const escapeText = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const pad = (n) => String(n).padStart(2, "0");
export const program =
  /^(`{3,})python(?: (\d+))?\n([\s\S]*?)\n\1(?:\n`{3}stdin ?([^\n]*)\n([\s\S]*?)\n`{3})?$/;
function editor(match, index) {
  const [, , id, code, hint, input] = match;
  const number = id === undefined ? index : Number(id) + 1;
  return `<div class="editor" data-example="${number - 1}">
 <div class="code-head"><span><b>PYTHON 3</b> <span class="muted">· пример ${pad(number)}</span></span><span class="code-actions"><button class="small reset">Сбросить</button><button class="small copy">Копировать</button></span></div>
 <textarea aria-label="Редактор Python, пример ${number}" autocapitalize="off" autocomplete="off" class="code-input" rows="${Math.max(3, Math.min(18, code.split("\n").length + 1))}" spellcheck="false">${escapeText(code)}</textarea>
 ${input === undefined ? "" : `<div class="stdin"><label for="in${index}">Входные данные (по одному значению на строку)</label><textarea id="in${index}" rows="${input.split("\n").length}" spellcheck="false">${escapeText(input)}</textarea><small>${escapeText(hint)}</small></div>`}
 <div class="runbar"><button class="run">▶ Выполнить код</button><button class="small stop" disabled>Остановить</button><span aria-live="polite" class="runstate"></span></div><pre aria-live="polite" class="output" hidden></pre></div>`;
}
function markdown(source) {
  // Keep MathML and TeX annotations out of the inline Markdown parser.
  const formulas = [];
  const raw = source.replace(
    /<math\b[\s\S]*?<\/math>/g,
    (m) => "MATHMLTOKEN" + (formulas.push(m) - 1) + "END",
  );
  const html = marked
    .parse(raw)
    .replace(/MATHMLTOKEN(\d+)END/g, (token, n) => formulas[n] ?? token);
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ["annotation", "semantics"],
    ADD_ATTR: ["encoding"],
    FORBID_TAGS: ["style", "form", "img", "video", "audio", "svg"],
    FORBID_ATTR: ["style"],
  });
}
export function render(blocks, main, nav, selectedSection = null) {
  main.replaceChildren();
  nav.replaceChildren();
  let sectionIndex = -1;
  let body,
    count = 0,
    index = 0,
    lastGroup = "";
  for (const block of blocks) {
    const heading = block.match(/^## (.+?)(?:\n<!-- (.*?) -->)?$/);
    if (heading) {
      sectionIndex++;
      const [, title, meta = ""] = heading;
      const special = ["intro", "resources"].includes(meta);
      const [group, duration] = special
        ? ["МАТЕРИАЛЫ ЛЕКЦИИ"]
        : meta.split(" | ");
      const id = special ? meta : "s" + ++count;
      const number = special ? "·" : pad(count);
      if (!special && group && group !== lastGroup) {
        const label = document.createElement("div");
        label.className = "nav-group";
        label.textContent = group;
        nav.append(label);
        lastGroup = group;
      }
      nav.insertAdjacentHTML(
        "beforeend",
        `<a class="nav-link" data-target="${id}" href="#${id}"><span>${number}</span>${escapeText(title)}</a>`,
      );
      main.insertAdjacentHTML(
        "beforeend",
        `<section class="lesson-panel" id="${id}" data-number="${special ? 0 : count}" aria-labelledby="title-${id}">
 <header class="panel-title"><div class="panel-meta"><span class="eyebrow">${escapeText(group)}</span>${duration ? `<span class="duration">${escapeText(duration)}</span>` : ""}</div><h2 id="title-${id}">${special ? "" : '<span class="big-num">' + number + "</span>"}${escapeText(title)}</h2><div class="yellow-rule"></div></header><div class="panel-body"></div></section>`,
      );
      body = main.lastElementChild.lastElementChild;
      continue;
    }
    if (!body)
      throw Error(
        "Начните материал с заголовка ## и отделите его пустой строкой.",
      );
    const code = block.match(program);
    if (selectedSection !== null && sectionIndex !== selectedSection) {
      if (code) index++;
      continue;
    }
    const note = block.match(/^> \[!(NOTE|QUESTION)\]\n([\s\S]*)/);
    let html;
    if (code) html = editor(code, ++index);
    else if (note) {
      const summary = note[1] === "NOTE";
      html =
        (summary
          ? '<div class="slide-summary"><span class="eyebrow">КЛЮЧЕВАЯ МЫСЛЬ</span>'
          : '<div class="question"><div class="eyebrow">ВОПРОС АУДИТОРИИ</div>') +
        markdown(note[2].replace(/^> ?/gm, "")) +
        "</div>";
    } else html = markdown(block);
    if (html.startsWith("<table>"))
      html = '<div class="table-scroll">' + html + "</div>";
    body.insertAdjacentHTML("beforeend", html);
  }
  if (!count)
    throw Error("Добавьте хотя бы один нумеруемый раздел с заголовком ##.");
  return count;
}
