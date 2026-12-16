export function activate() {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const sections = $$(".lesson-panel[data-number]").filter(
    (e) => Number(e.dataset.number) > 0,
  );
  let current = 1,
    present = false;
  function mark(n) {
    current = Math.min(sections.length, Math.max(1, n));
    $("#progress-label").textContent = `${current} / ${sections.length}`;
    $("#progress-fill").style.width = `${(current / sections.length) * 100}%`;
    $("#page-count").textContent = `${current} / ${sections.length}`;
    $("#prev").disabled = current === 1;
    $("#next").disabled = current === sections.length;
    $$(".nav-link").forEach((e) =>
      e.classList.toggle("active", e.dataset.target === "s" + current),
    );
  }
  function goto(n) {
    mark(n);
    sections.forEach((e) =>
      e.classList.toggle("current", Number(e.dataset.number) === current),
    );
    const e = $("#s" + current);
    if (present) {
      window.scrollTo(0, 0);
      history.replaceState(null, "", "#s" + current);
    } else e.scrollIntoView({ behavior: "smooth", block: "start" });
    document.body.classList.remove("sidebar-open");
  }
  $("#start").onclick = () => goto(1);
  $("#menu").onclick = () => document.body.classList.toggle("sidebar-open");
  $("#presentation").onclick = () => {
    present = !present;
    document.body.classList.toggle("present", present);
    $("#presentation").setAttribute("aria-pressed", String(present));
    $("#presentation").textContent = present ? "Вся лекция" : "Режим лекции";
    goto(current);
  };
  $("#fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      toast("Полноэкранный режим недоступен. Используйте F11.");
    }
  };
  $("#prev").onclick = () => goto(current - 1);
  $("#next").onclick = () => goto(current + 1);
  $$(".nav-link").forEach((a) =>
    a.addEventListener("click", (e) => {
      const m = a.dataset.target.match(/^s(\d+)$/);
      if (m) {
        e.preventDefault();
        goto(+m[1]);
      } else if (present) {
        present = false;
        document.body.classList.remove("present");
        $("#presentation").setAttribute("aria-pressed", "false");
        $("#presentation").textContent = "Режим лекции";
      }
      document.body.classList.remove("sidebar-open");
    }),
  );
  window.addEventListener("keydown", (e) => {
    if (
      !present ||
      ["INPUT", "TEXTAREA", "BUTTON", "SUMMARY"].includes(
        document.activeElement.tagName,
      )
    )
      return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goto(current + 1);
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goto(current - 1);
    }
  });
  let scrollFrame = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (present || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        let hit = 1;
        for (const e of sections)
          if (e.getBoundingClientRect().top <= 150) hit = +e.dataset.number;
        mark(hit);
      });
    },
    { passive: true },
  );
  mark(1);
  const hash = location.hash.match(/^#s(\d+)$/);
  if (hash && +hash[1] <= sections.length)
    setTimeout(() => goto(+hash[1]), 100);
  let toastTimer;
  function toast(t) {
    const e = $("#toast");
    e.textContent = t;
    e.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (e.hidden = true), 3200);
  }
  // Genuine Python runtime, isolated from the document in a Web Worker. Network is needed to load the pinned runtime.
  const workerSource = `let pyPromise;async function runtime(){if(!pyPromise){pyPromise=(async()=>{importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');return await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'})})();}return pyPromise}self.onmessage=async(e)=>{const {code,lines}=e.data;let py;try{py=await runtime();}catch(err){postMessage({kind:'loaderror',text:String(err)});return;}postMessage({kind:'running'});let out='',overflow=false;function append(s){if(out.length<60000)out+=s+'\\n';else overflow=true;}py.setStdout({batched:append});py.setStderr({batched:append});const env=py.toPy({});try{py.globals.set('_lecture_code',code);py.globals.set('_lecture_lines',JSON.stringify(lines));py.globals.set('_lecture_env',env);await py.runPythonAsync(\`import builtins, json\n_lecture_iter = iter(json.loads(_lecture_lines))\ndef _lecture_input(prompt=''):\n    try:\n        value = next(_lecture_iter)\n    except StopIteration:\n        raise EOFError('Недостаточно входных данных: добавьте значения в поле ввода.') from None\n    print(str(prompt) + value)\n    return value\n_lecture_builtins = dict(vars(builtins))\n_lecture_builtins['input'] = _lecture_input\n_lecture_env['__builtins__'] = _lecture_builtins\n_lecture_env['__name__'] = '__main__'\nexec(compile(_lecture_code, 'example.py', 'exec'), _lecture_env)\`);postMessage({kind:'done',text:out+(overflow?'\\n[Вывод ограничен]':''),error:false})}catch(err){postMessage({kind:'done',text:out+String(err),error:true})}finally{env.destroy();for(const n of ['_lecture_code','_lecture_lines','_lecture_env','_lecture_iter','_lecture_input','_lecture_builtins']){try{py.globals.delete(n)}catch{}}}};`;
  let worker = null,
    active = null,
    watchdog = null;
  function finish(text, error = false) {
    if (!active) return;
    const { box, out } = active;
    clearTimeout(watchdog);
    out.hidden = false;
    out.textContent = text || "(Программа выполнена. Нет вывода на экран.)";
    out.classList.toggle("error", error);
    box.querySelector(".runstate").textContent = error ? "Ошибка" : "Выполнено";
    box.querySelector(".stop").disabled = true;
    $$(".run").forEach((e) => (e.disabled = false));
    active = null;
  }
  function kill(message) {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    finish(message, true);
  }
  function getWorker() {
    if (worker) return worker;
    const blob = new Blob([workerSource], { type: "text/javascript" }),
      url = URL.createObjectURL(blob);
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (e) => {
      if (!active) return;
      const d = e.data;
      if (d.kind === "running") {
        clearTimeout(watchdog);
        active.box.querySelector(".runstate").textContent = "Выполнение…";
        watchdog = setTimeout(
          () => kill("Выполнение остановлено: превышен лимит 15 секунд."),
          15000,
        );
      } else if (d.kind === "loaderror") {
        kill(
          "Не удалось загрузить Python. Проверьте интернет или доступ к cdn.jsdelivr.net и повторите запуск. " +
            d.text,
        );
      } else if (d.kind === "done") finish(d.text, d.error);
    };
    worker.onerror = (e) => kill("Ошибка среды Python: " + e.message);
    return worker;
  }
  $$(".editor").forEach((box) => {
    const code = box.querySelector(".code-input"),
      input = box.querySelector(".stdin textarea"),
      original = code.value,
      originalInput = input?.value,
      out = box.querySelector(".output");
    box.querySelector(".reset").onclick = () => {
      code.value = original;
      if (input) input.value = originalInput;
      out.hidden = true;
      box.querySelector(".runstate").textContent = "";
    };
    box.querySelector(".copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.value);
        toast("Код скопирован");
      } catch {
        code.focus();
        code.select();
        toast("Код выделен: нажмите Ctrl+C");
      }
    };
    box.querySelector(".stop").onclick = () => {
      if (active?.box === box) kill("Выполнение остановлено пользователем.");
    };
    box.querySelector(".run").onclick = () => {
      if (active) return;
      active = { box, out };
      $$(".run").forEach((b) => (b.disabled = true));
      box.querySelector(".stop").disabled = false;
      out.hidden = false;
      out.classList.remove("error");
      out.textContent = "Подготовка Python…";
      box.querySelector(".runstate").textContent = "Загрузка среды / запуск…";
      watchdog = setTimeout(
        () =>
          kill(
            "Загрузка Python не завершилась. Проверьте подключение к интернету и повторите запуск.",
          ),
        90000,
      );
      try {
        getWorker().postMessage({
          code: code.value,
          lines: input ? input.value.replace(/\r/g, "").split("\n") : [],
        });
      } catch (e) {
        kill(String(e));
      }
    };
    code.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const start = code.selectionStart,
          end = code.selectionEnd;
        code.setRangeText("    ", start, end, "end");
      }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        box.querySelector(".run").click();
      }
    });
  });
  $$(".quiz").forEach((box) => {
    const buttons = [...box.querySelectorAll("[data-choice]")],
      result = box.querySelector(".quiz-result");
    buttons.forEach(
      (b) =>
        (b.onclick = () => {
          const ok = b.dataset.choice === box.dataset.correct;
          buttons.forEach((x) => {
            x.classList.toggle("chosen", x === b);
            x.setAttribute("aria-pressed", String(x === b));
          });
          result.textContent = ok
            ? "Верно. " + result.dataset.feedback
            : "Пока неверно. Попробуйте ещё раз.";
          result.classList.toggle("correct", ok);
        }),
    );
  });
  if ($("#trace")) {
    const lines = ["a = 10", "b = a", "a = 20", "print(a)", "print(b)"],
      states = [
        ["10", "—", "Имя a связано с числом 10.", ""],
        ["10", "10", "Имя b связано с тем же числом.", ""],
        ["20", "10", "Имя a связано с новым числом. b не изменяется.", ""],
        ["20", "10", "Выводим a.", "20"],
        ["20", "10", "Выводим b.", "20\n10"],
      ];
    let step = 0;
    function trace() {
      const pre = $("#trace-code");
      pre.replaceChildren(
        ...lines.map((l, i) => {
          const s = document.createElement("span");
          s.textContent = l;
          s.classList.toggle("active", i === step);
          return s;
        }),
      );
      $("#trace-a").textContent = states[step][0];
      $("#trace-b").textContent = states[step][1];
      $("#trace-desc").textContent = states[step][2];
      $("#trace-output").textContent = states[step][3];
      $("#trace-output").style.whiteSpace = "pre-wrap";
      $("#trace-count").textContent = `${step + 1} / 5`;
      $("#trace-prev").disabled = step === 0;
      $("#trace-next").disabled = step === 4;
    }
    $("#trace-prev").onclick = () => {
      step = Math.max(0, step - 1);
      trace();
    };
    $("#trace-next").onclick = () => {
      step = Math.min(4, step + 1);
      trace();
    };
    trace();
  }
  if ($("#seed-results")) {
    function seed() {
      const fields = ["ct", "cg", "et", "eg"].map((i) => $("#" + i)),
        [ct, cg, et, eg] = fields.map((e) => Number(e.value));
      const el = $("#seed-results");
      if (
        fields.some((e) => !e.value.trim()) ||
        ![ct, cg, et, eg].every(Number.isSafeInteger) ||
        ct <= 0 ||
        et <= 0 ||
        cg < 0 ||
        eg < 0 ||
        cg > ct ||
        eg > et
      ) {
        el.textContent = "Некорректные исходные данные.";
        return;
      }
      const cp = (cg / ct) * 100,
        ep = (eg / et) * 100,
        d = ep - cp;
      const f = (x) => x.toFixed(2).replace(".", ",");
      el.innerHTML = `<div class="seed-row"><span>Контрольная группа</span><b>${f(cp)}%</b></div><div class="seed-bar"><span style="width:${cp}%"></span></div><div class="seed-row"><span>Экспериментальная группа</span><b>${f(ep)}%</b></div><div class="seed-bar"><span style="width:${ep}%"></span></div><div class="seed-metrics"><div>Разница<b>${f(d)} п. п.</b></div><div>Относительное изменение<b>${cp ? f((d / cp) * 100) + "%" : "Не определено"}</b></div></div>`;
    }
    ["ct", "cg", "et", "eg"].forEach((i) =>
      $("#" + i).addEventListener("input", seed),
    );
    seed();
  }
}
