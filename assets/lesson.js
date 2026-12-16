import { render, splitBlocks } from "./material.js";
import { activate } from "./interactive.js";
const container = document.createElement("div");
document.querySelector("main footer").before(container);
try {
  const url = new URL(location.href);
  url.pathname = url.pathname.replace(/\.html$/, ".md");
  const response = await fetch(url);
  if (!response.ok) throw Error("HTTP " + response.status);
  const count = render(
    splitBlocks(await response.text()),
    container,
    document.querySelector("#sidebar nav"),
  );
  document.querySelector(".hero-meta span").textContent =
    count +
    " " +
    (count % 10 === 1 && count % 100 !== 11
      ? "раздел"
      : count % 10 >= 2 &&
          count % 10 <= 4 &&
          !(count % 100 >= 12 && count % 100 <= 14)
        ? "раздела"
        : "разделов");
  activate();
  if (location.hash === "#resources" || location.hash === "#intro")
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (error) {
  container.textContent =
    "Не удалось открыть материал. Проверьте файл Markdown и запуск через HTTP. " +
    error.message;
  console.error(error);
}
