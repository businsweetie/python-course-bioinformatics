import { render, splitBlocks, program } from "./material.js";
const get = (id) => document.getElementById(id);
const select = get("sections"),
  fields = get("fields"),
  preview = get("preview");
let blocks = [],
  starts = [],
  dirty = false;
const initial = "## Новый раздел\n\nТекст занятия";
const message =
  "Изменения остаются в браузере до закрытия страницы. Скачайте файл перед выходом.";
function load(source, name) {
  blocks = splitBlocks(source);
  get("name").value = name;
  dirty = false;
  show(0);
}
function update() {
  try {
    render(
      blocks,
      preview,
      document.createElement("nav"),
      select.selectedIndex,
    );
    Array.from(preview.children).forEach(
      (el, i) => (el.hidden = i !== select.selectedIndex),
    );
    get("status").textContent = message;
    return true;
  } catch (e) {
    get("status").textContent = e.message;
    return false;
  }
}
function show(index) {
  starts = blocks.flatMap((b, i) => (b.startsWith("## ") ? [i] : []));
  if (starts[0] !== 0) starts.unshift(0);
  select.replaceChildren(
    ...starts.map(
      (i) =>
        new Option(
          blocks[i]?.split("\n")[0].replace(/^## /, "") || "Без заголовка",
          i,
        ),
    ),
  );
  select.selectedIndex = Math.min(index, starts.length - 1);
  const start = +select.value,
    end = starts[select.selectedIndex + 1] ?? blocks.length;
  fields.replaceChildren();
  for (let i = start; i < end; i++) {
    const article = document.createElement("article");
    const match = blocks[i].match(program);
    function field(label, value, change, python = false) {
      const wrap = document.createElement("label");
      wrap.textContent = label;
      const area = document.createElement("textarea");
      area.value = value;
      area.rows = Math.min(
        15,
        Math.max(2, value.split("\n").length + Math.floor(value.length / 50)),
      );
      if (python) area.className = "python";
      area.oninput = () => {
        dirty = true;
        change(area.value);
        update();
      };
      wrap.append(area);
      article.append(wrap);
    }
    if (match) {
      const rebuild = () => {
        const fence = "`".repeat(
          Math.max(
            3,
            ...(match[3].match(/`+/g) || []).map((s) => s.length + 1),
          ),
        );
        blocks[i] =
          fence +
          "python" +
          (match[2] ? " " + match[2] : "") +
          "\n" +
          match[3] +
          "\n" +
          fence;
        if (match[5] !== undefined)
          blocks[i] += "\n```stdin " + match[4] + "\n" + match[5] + "\n```";
      };
      field(
        "Python",
        match[3],
        (v) => {
          match[3] = v;
          rebuild();
        },
        true,
      );
      field("Входные данные для input()", match[5] ?? "", (v) => {
        match[5] = v || undefined;
        match[4] ??= "";
        rebuild();
      });
      if (match[4])
        field("Подсказка", match[4], (v) => {
          match[4] = v.replaceAll("\n", " ");
          rebuild();
        });
    } else if (blocks[i].startsWith("## ")) {
      const [title, ...meta] = blocks[i].split("\n");
      field("Заголовок", title.slice(3), (v) => {
        const name = v.replaceAll("\n", " ");
        blocks[i] = ["## " + name, ...meta].join("\n");
        select.selectedOptions[0].textContent = name;
      });
    } else if (/^> \[!(NOTE|QUESTION)\]\n> /.test(blocks[i])) {
      const prefix = blocks[i].split("\n")[0];
      field(
        prefix.includes("NOTE") ? "Ключевая мысль" : "Вопрос аудитории",
        blocks[i].slice(prefix.length + 1).replace(/^> /gm, ""),
        (v) => (blocks[i] = prefix + "\n" + v.replace(/^/gm, "> ")),
      );
    } else field("Текст / Markdown", blocks[i], (v) => (blocks[i] = v));
    if (i !== start) {
      const remove = document.createElement("button");
      remove.textContent = "Удалить блок";
      remove.onclick = () => {
        if (confirm("Удалить этот блок?")) {
          blocks.splice(i, 1);
          dirty = true;
          show(select.selectedIndex);
        }
      };
      article.append(remove);
    }
    fields.append(article);
  }
  update();
  preview.parentElement.scrollTop = 0;
}
select.onchange = () => show(select.selectedIndex);
function add(value, section = false) {
  const idx = select.selectedIndex;
  blocks.splice(starts[idx + 1] ?? blocks.length, 0, value);
  dirty = true;
  show(idx + Number(section));
  fields.lastElementChild.querySelector("textarea").focus();
}
get("section").onclick = () => add("## Новый раздел", true);
get("text").onclick = () => add("Новый текст");
get("code").onclick = () => add("```python\nprint(42)\n```");
const replace = () =>
  !dirty ||
  confirm("Заменить текущий материал? Несохранённые изменения пропадут.");
get("new").onclick = () => {
  if (replace()) load(initial, "lesson.md");
};
get("open").onclick = () => get("file").click();
get("file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file && replace()) load(await file.text(), file.name);
};
get("save").onclick = () => {
  if (!update()) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([blocks.join("\n\n") + "\n"], {
      type: "text/markdown;charset=utf-8",
    }),
  );
  link.download =
    (get("name").value.trim() || "lesson").replace(/\.md$/i, "") + ".md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  dirty = false;
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
try {
  const response = await fetch("lectures/lecture_01.md");
  if (!response.ok) throw Error(response.status);
  const source = await response.text();
  if (!blocks.length) load(source, "lecture_01.md");
} catch {
  load(initial, "lesson.md");
  get("status").textContent =
    "Лекция не загрузилась. Откройте файл .md с компьютера.";
}
